import * as THREE from "three";
import { companions } from "./companions.ts";

// Adapted from Jetpack City's people.ts. See site/public/drive/people-LICENSE.txt.
export const LIMIT = 16;
/** Closer than this many meters, people get the finer of their two meshes. */
const NEAR = 17;
type Slice = [offset: number, count: number];
type Figure = { stride: number } & Record<"pose" | "hand" | "position" | "normal" | "uv" | "joint" | "weight" | "near" | "far", Slice>;
type Header = { width: number; rows: number; clips: Record<string, { first: number; count: number; secs: number }>; cast: Figure[]; image: Slice };

/** Each column holds a pose. Linear filtering blends the two frames around the current step. */
const motion = `
  attribute vec4 joint, weight;
  attribute float frame;
  uniform sampler2D poses;
  mat4 bend() {
    vec2 size = vec2(textureSize(poses, 0));
    vec4 a = vec4(0.), b = vec4(0.), c = vec4(0.);
    for (int i = 0; i < 4; ++i) {
      if (weight[i] == 0.) continue;
      vec2 p = vec2(frame + .5, joint[i] * 3. + .5);
      a += weight[i] * texture2D(poses, p / size);
      b += weight[i] * texture2D(poses, (p + vec2(0., 1.)) / size);
      c += weight[i] * texture2D(poses, (p + vec2(0., 2.)) / size);
    }
    return transpose(mat4(a, b, c, vec4(0., 0., 0., 1.)));
  }
`;

export function readCrowd(data: ArrayBuffer) {
  const size = new DataView(data).getUint32(0, true), start = 4 + Math.ceil(size / 4) * 4;
  const head: Header = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, size)));
  const { width, rows, cast, image } = head;
  if (!cast.length || start + image[0] + image[1] !== data.byteLength) throw new Error("Incomplete pedestrian file");
  function read<T>(Type: new (data: ArrayBuffer, offset: number, count: number) => T, [offset, count]: Slice) {
    return new Type(data, start + offset, count);
  }
  const figures = cast.map((p) => {
    if (p.pose[1] !== width * rows * 4 || p.hand[1] !== width * 3) throw new Error("Invalid pedestrian poses");
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(Float32Array.from(read(Int16Array, p.position), (v) => v / 8192), 3));
    geometry.setAttribute("normal", new THREE.BufferAttribute(read(Int8Array, p.normal), 3, true));
    geometry.setAttribute("uv", new THREE.BufferAttribute(read(Uint16Array, p.uv), 2, true));
    geometry.setAttribute("joint", new THREE.BufferAttribute(read(Uint8Array, p.joint), 4));
    geometry.setAttribute("weight", new THREE.BufferAttribute(read(Uint8Array, p.weight), 4, true));
    const lods = [p.near, p.far].map((slice) => {
      const lod = new THREE.BufferGeometry(), frame = new THREE.InstancedBufferAttribute(new Float32Array(LIMIT), 1);
      for (const [name, attribute] of Object.entries(geometry.attributes)) lod.setAttribute(name, attribute);
      lod.setAttribute("frame", frame.setUsage(THREE.DynamicDrawUsage));
      lod.setIndex(new THREE.BufferAttribute(read(Uint16Array, slice), 1));
      return { geometry: lod, frame };
    });
    const poses = new THREE.DataTexture(read(Uint16Array, p.pose), width, rows, THREE.RGBAFormat, THREE.HalfFloatType);
    poses.minFilter = poses.magFilter = THREE.LinearFilter;
    poses.needsUpdate = true;
    return { geometry, lods, poses, hand: read(Int16Array, p.hand), stride: p.stride };
  });
  return { figures, clips: head.clips, image: new Blob([read(Uint8Array, image)], { type: "image/webp" }) };
}

export async function loadCrowd(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal });
  if (!response.ok || !response.body) throw new Error(`Could not load ${url} (${response.status})`);
  const data = await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const { figures, clips, image } = readCrowd(data);
  const picture = await createImageBitmap(image, { premultiplyAlpha: "none" }), map = new THREE.Texture(picture);
  map.needsUpdate = true;
  const group = new THREE.Group(), props = companions();
  const shadows = new THREE.InstancedMesh(new THREE.CircleGeometry(0.44, 12).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    vertexShader: `varying vec2 v;
      void main() { v = position.xz / .44; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec2 v;
      void main() { gl_FragColor = vec4(.05, .06, .1, .45 * (1. - smoothstep(.1, 1., length(v)))); }`,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
  }), LIMIT);
  shadows.frustumCulled = false;
  shadows.count = 0;
  group.add(props.group, shadows);
  const bodies = figures.map(({ lods, poses }) => {
    // Hair is loose sheets, seen from both sides and cut to its strands.
    const material = new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, alphaTest: 0.5 });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.poses = { value: poses };
      shader.vertexShader = motion + shader.vertexShader
        .replace("#include <beginnormal_vertex>", "mat4 pose = bend(); vec3 objectNormal = mat3(pose) * normal;")
        .replace("#include <begin_vertex>", "vec3 transformed = (pose * vec4(position, 1.)).xyz;");
    };
    return lods.map(({ geometry, frame }) => {
      const mesh = new THREE.InstancedMesh(geometry, material, LIMIT);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      group.add(mesh);
      return { mesh, frame };
    });
  });
  const hand = new THREE.Vector3(), next = new THREE.Vector3();
  return {
    group,
    count: figures.length,
    begin() {
      shadows.count = 0;
      props.begin();
      for (const { mesh } of bodies.flat()) mesh.count = 0;
    },
    put(who: number, pose: string, time: number, distance: number, origin: THREE.Matrix4, away: number) {
      const { mesh, frame: frames } = bodies[who][away < NEAR ? 0 : 1], figure = figures[who], clip = clips[pose];
      const phase = (clip.secs ? time / clip.secs : distance / (pose === "run" ? 2.03 : figure.stride)) % 1;
      const frame = clip.first + phase * clip.count, i = Math.floor(frame);
      frames.setX(mesh.count, frame);
      mesh.setMatrixAt(mesh.count++, origin);
      shadows.setMatrixAt(shadows.count++, origin);
      hand.fromArray(figure.hand, i * 3).lerp(next.fromArray(figure.hand, (i + 1) * 3), frame - i).multiplyScalar(0.001);
      props.add(pose, origin, hand, phase);
    },
    end() {
      shadows.instanceMatrix.needsUpdate = true;
      props.end();
      for (const { mesh, frame } of bodies.flat()) {
        mesh.visible = mesh.count > 0;
        if (mesh.visible) mesh.instanceMatrix.needsUpdate = frame.needsUpdate = true;
      }
    },
    dispose() {
      group.removeFromParent();
      props.dispose();
      shadows.dispose(); shadows.geometry.dispose(); shadows.material.dispose();
      for (const { mesh } of bodies.flat()) { mesh.dispose(); mesh.geometry.dispose(); mesh.material.dispose(); }
      for (const figure of figures) figure.poses.dispose();
      map.dispose();
      picture.close();
    },
  };
}
