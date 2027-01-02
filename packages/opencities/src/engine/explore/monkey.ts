import * as THREE from "three";

// One body for every kind. Size, tail and colors change. The shape is ours, not traced from a photo.
type V = [number, number, number];

export type MonkeyKind = { size: number; tail: number; back: string; belly: string; face: string };

/** Kinds the sightings named. Size is a share of the rhesus body. Tail is a share of that body's length. */
export const MONKEYS: Record<string, MonkeyKind> = {
  rhesus: { size: 1, tail: 0.55, back: "#8a6a45", belly: "#c4b49a", face: "#c4a090" },
  bonnet: { size: 0.92, tail: 1.05, back: "#7a6248", belly: "#cbbba4", face: "#b08978" },
  longtailed: { size: 0.9, tail: 1.25, back: "#8d7a62", belly: "#d2c4b0", face: "#c4a898" },
  pigtailed: { size: 1.05, tail: 0.35, back: "#6e5840", belly: "#b7a48c", face: "#a88878" },
  assamese: { size: 1.08, tail: 0.7, back: "#6a5340", belly: "#b9a890", face: "#a78474" },
  langur: { size: 1.15, tail: 1.35, back: "#6d675c", belly: "#d8d2c6", face: "#2c2a28" },
  dusky: { size: 1.05, tail: 1.4, back: "#4a453e", belly: "#cfc8bc", face: "#2a2826" },
  marmoset: { size: 0.42, tail: 1.15, back: "#8a8478", belly: "#d5d0c6", face: "#c8b8a8" },
  capuchin: { size: 0.85, tail: 1.05, back: "#3f342c", belly: "#c4b49a", face: "#d8c8b4" },
  gibbon: { size: 0.95, tail: 0.05, back: "#2a2826", belly: "#3a3632", face: "#2a2826" },
  loris: { size: 0.38, tail: 0.08, back: "#8a6a48", belly: "#d2c4ae", face: "#c4b49a" },
};

export const KIND_OF: Record<string, keyof typeof MONKEYS> = {
  "Macaca mulatta": "rhesus",
  "Macaca radiata": "bonnet",
  "Macaca fascicularis": "longtailed",
  "Macaca leonina": "pigtailed",
  "Macaca assamensis": "assamese",
  "Semnopithecus entellus": "langur",
  "Semnopithecus schistaceus": "langur",
  "Semnopithecus hypoleucos": "langur",
  "Semnopithecus johnii": "langur",
  "Trachypithecus obscurus": "dusky",
  "Trachypithecus crepusculus": "dusky",
  "Trachypithecus selangorensis": "dusky",
  "Presbytis siamensis": "dusky",
  "Callithrix jacchus": "marmoset",
  "Callithrix penicillata": "marmoset",
  "Saguinus mystax": "marmoset",
  "Sapajus nigritus": "capuchin",
  "Sapajus apella": "capuchin",
  "Sapajus libidinosus": "capuchin",
  "Sapajus xanthosternos": "capuchin",
  "Macaca nemestrina": "pigtailed",
  "Aotus azarae": "marmoset",
  "Lagothrix lagothricha": "capuchin",
  "Hylobates lar": "gibbon",
  "Hylobates pileatus": "gibbon",
  "Nycticebus bengalensis": "loris",
};

/** A troop is three to six. The spot picks the number, so the same place gives the same troop. */
export function troopSize(seed: number) {
  return 3 + Math.floor(Math.abs(seed) * 4) % 4;
}

/** A monkey stands only on dry ground, off the road, and outside buildings. */
export function monkeyFits(x: number, z: number, wet: (x: number, z: number) => boolean, road: (x: number, z: number) => number, inside: (x: number, z: number) => boolean) {
  return !wet(x, z) && road(x, z) > 0.4 && !inside(x, z);
}

export function monkeyShape(kind: MonkeyKind) {
  const s = kind.size, tail = kind.tail;
  const back = new THREE.Color(kind.back), belly = new THREE.Color(kind.belly), face = new THREE.Color(kind.face);
  const positions: number[] = [], normals: number[] = [], colors: number[] = [], limbs: number[] = [], index: number[] = [];
  const add = (x: number, y: number, z: number, nx: number, ny: number, nz: number, color: THREE.Color, limb: number) => {
    positions.push(x * s, y * s, z * s); normals.push(nx, ny, nz); colors.push(color.r, color.g, color.b); limbs.push(limb);
  };
  // Body, head, limbs and tail as a few rings. Faces -z, like the squirrel.
  const rings: [number, number, number][] = [[0.16, 0.02, 0.07], [0.2, -0.04, 0.09], [0.18, -0.12, 0.08], [0.22, -0.18, 0.06]];
  const n = 8;
  rings.forEach(([y, z, r], j) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      add(Math.cos(a) * r, y, z + Math.sin(a) * r * 0.8, Math.cos(a), 0.2, Math.sin(a), Math.sin(a) < -0.2 ? belly : back, j === 3 ? 3 : 0);
    }
  });
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n; i++) {
    const a = j * n + i, b = j * n + (i + 1) % n, c = a + n, d = b + n;
    index.push(a, c, b, b, c, d);
  }
  const faceAt = positions.length / 3;
  add(0, 0.24 * 1, -0.2, 0, 0.2, -1, face, 3);
  // Tail rises behind, longer for a langur or a marmoset.
  const tail0 = positions.length / 3;
  for (let j = 0; j < 6; j++) {
    const t = j / 5, y = 0.18 + t * 0.22 * tail, z = 0.06 + t * 0.16 * tail;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2, r = 0.018 * (1 - t * 0.6);
      add(Math.cos(a) * r, y, z + Math.sin(a) * r, Math.cos(a), 0.3, Math.sin(a), back, 1);
    }
  }
  for (let j = 0; j < 5; j++) for (let i = 0; i < 6; i++) {
    const a = tail0 + j * 6 + i, b = tail0 + j * 6 + (i + 1) % 6;
    index.push(a, a + 6, b, b, a + 6, b + 6);
  }
  void faceAt;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute("aColor", new THREE.Float32BufferAttribute(colors, 3));
  g.setAttribute("aLimb", new THREE.Float32BufferAttribute(limbs, 1));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
