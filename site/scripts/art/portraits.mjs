// Render the picker from the actual player models. Run after people.mjs with Chrome installed.
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import sharp from "sharp";

const folder = new URL("../../public/drive/rocketbox/", import.meta.url);
mkdirSync(new URL("looks/", folder), { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: false });
try {
  const page = await browser.newPage();
  const three = new URL("../", import.meta.resolve("three"));
  await page.route("http://localhost/**", (route) => {
    const path = new URL(route.request().url()).pathname.slice(1);
    if (!path) return route.fulfill({ contentType: "text/html", body: `<script type="importmap">{"imports":{"three":"/build/three.module.js"}}</script>` });
    return route.fulfill({ path: fileURLToPath(new URL(path, path.endsWith(".glb") ? folder : three)) });
  });
  await page.goto("http://localhost/");
  const pictures = await page.evaluate(async () => {
    const THREE = await import("three");
    const { GLTFLoader } = await import("/examples/jsm/loaders/GLTFLoader.js");
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    document.body.append(renderer.domElement);
    renderer.setSize(720, 1200);
    const camera = new THREE.OrthographicCamera(-0.6, 0.6, 1, -1, 0.1, 10);
    camera.position.set(0, 0.95, 4);
    const scene = new THREE.Scene(), sun = new THREE.DirectionalLight(0xffffff, 2);
    sun.position.set(-3, 5, 4);
    scene.add(sun, new THREE.HemisphereLight(0xffffff, 0xffe9d9, 2));
    const pictures = {};
    for (const id of "abcdefghi") {
      const { scene: body, animations } = await new GLTFLoader().loadAsync(`${id}.glb`);
      const mixer = new THREE.AnimationMixer(body);
      mixer.clipAction(animations.find((clip) => clip.name === "idle")).play();
      mixer.update(0.2);
      scene.add(body);
      renderer.render(scene, camera);
      pictures[id] = renderer.domElement.toDataURL().split(",")[1];
      scene.remove(body);
    }
    return pictures;
  });
  for (const [id, png] of Object.entries(pictures)) {
    writeFileSync(new URL(`looks/${id}.webp`, folder), await sharp(Buffer.from(png, "base64")).resize(360).webp().toBuffer());
  }
  const crew = ["b", "g", "a"].map((id, i) => ({ input: Buffer.from(pictures[id], "base64"), left: [0, 680, 340][i], top: i === 2 ? 90 : 0 }));
  const image = await sharp({ create: { width: 1400, height: 1290, channels: 4, background: "transparent" } }).composite(crew).png().toBuffer();
  await sharp(image).trim().resize(300).webp().toFile(fileURLToPath(new URL("looks/crew.webp", folder)));
  await page.close();
} finally {
  await browser.close();
}
