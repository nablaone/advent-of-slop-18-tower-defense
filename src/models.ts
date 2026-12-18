import * as THREE from 'three';

// Cartoon look: toon shading with three flat bands.
const gradient = (() => {
  const t = new THREE.DataTexture(new Uint8Array([90, 170, 255]), 3, 1, THREE.RedFormat);
  t.minFilter = THREE.NearestFilter;
  t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();

const shared = new Map<string, THREE.MeshToonMaterial>();
export function toon(color: THREE.ColorRepresentation): THREE.MeshToonMaterial {
  const key = String(color);
  let m = shared.get(key);
  if (!m) {
    m = new THREE.MeshToonMaterial({ color, gradientMap: gradient });
    shared.set(key, m);
  }
  return m;
}
function toonNew(color: THREE.ColorRepresentation, map?: THREE.Texture): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({ color, gradientMap: gradient, map: map ?? null });
}

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, shadow = true): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = shadow;
  return m;
}

export const RAINBOW = ['#ff4d6d', '#ff9f1c', '#ffe14d', '#4dd96b', '#4da6ff', '#9b5de5'];

// ---------------------------------------------------------------- palace

function facadeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ead9b4';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#d6c091';
  for (let x = 0; x < 128; x += 32) g.fillRect(x, 0, 5, 128);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      g.fillStyle = Math.random() < 0.45 ? '#ffd166' : '#56647e';
      g.fillRect(col * 32 + 13, row * 32 + 7, 11, 18);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** The Palace of Culture and Science, in cartoon form. Front faces +z. Footprint about 40 x 18. */
export function buildPalace(): THREE.Group {
  const g = new THREE.Group();
  const facade = facadeTexture();
  const roof = toon('#d9c79f');
  const rimMat = toon('#f4ead2');
  const gold = toon('#f2c14e');
  const tile = 6;

  const sideMat = (w: number, h: number): THREE.Material => {
    const t = facade.clone();
    t.repeat.set(Math.max(1, Math.round(w / tile)), Math.max(1, Math.round(h / tile)));
    t.needsUpdate = true;
    return toonNew('#ffffff', t);
  };
  const pinGeo = new THREE.ConeGeometry(0.55, 2.4, 6);
  const knobGeo = new THREE.SphereGeometry(0.25, 8, 6);

  // [w, h, d, x, y0]
  const tiers: [number, number, number, number, number][] = [
    [10, 9, 16, -15, 0],
    [10, 9, 16, 15, 0],
    [20, 14, 18, 0, 0],
    [14, 10, 14, 0, 14],
    [11, 7, 11, 0, 24],
    [8.5, 6, 8.5, 0, 31],
    [6.5, 5, 6.5, 0, 37],
  ];
  for (const [w, h, d, x, y0] of tiers) {
    const sw = sideMat(w, h);
    const sd = sideMat(d, h);
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [sd, sd, roof, roof, sw, sw]);
    box.position.set(x, y0 + h / 2, 0);
    box.castShadow = true;
    box.receiveShadow = true;
    g.add(box);
    g.add(mesh(new THREE.BoxGeometry(w + 0.6, 0.6, d + 0.6), rimMat, x, y0 + h, 0));
    // The attic "crowns": little pinnacles on the corners and the middle of each side.
    const spots: [number, number][] = [
      [-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2],
    ];
    if (w > 9) spots.push([0, d / 2], [0, -d / 2]);
    if (d > 9) spots.push([w / 2, 0], [-w / 2, 0]);
    for (const [px, pz] of spots) {
      g.add(mesh(pinGeo, rimMat, x + px, y0 + h + 1.5, pz));
      g.add(mesh(knobGeo, gold, x + px, y0 + h + 2.8, pz));
    }
  }

  // Clock faces.
  const clockFace = toon('#fffdf5');
  const hand = toon('#2b2d42');
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const clock = new THREE.Group();
    clock.add(mesh(new THREE.CircleGeometry(1.7, 24), clockFace, 0, 0, 0, false));
    clock.add(mesh(new THREE.TorusGeometry(1.7, 0.15, 6, 24), gold, 0, 0, 0, false));
    const h1 = mesh(new THREE.BoxGeometry(0.16, 1.1, 0.05), hand, 0, 0.45, 0.03, false);
    const h2 = mesh(new THREE.BoxGeometry(0.16, 0.8, 0.05), hand, 0.3, -0.15, 0.03, false);
    h2.rotation.z = 2.1;
    clock.add(h1, h2);
    clock.position.set(Math.sin(a) * 3.27, 39.5, Math.cos(a) * 3.27);
    clock.rotation.y = a;
    g.add(clock);
  }

  // Lantern, dome and spire.
  g.add(mesh(new THREE.CylinderGeometry(2.3, 2.8, 4, 8), sideMat(6, 4), 0, 44, 0));
  g.add(mesh(new THREE.ConeGeometry(2.7, 3.8, 8), roof, 0, 47.9, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.45, 0.7, 3, 8), rimMat, 0, 51, 0));
  g.add(mesh(new THREE.ConeGeometry(0.45, 12, 8), gold, 0, 58.5, 0));
  g.add(mesh(new THREE.SphereGeometry(0.45, 10, 8), gold, 0, 53, 0));
  const star = mesh(new THREE.OctahedronGeometry(0.7, 0), toon('#ff4d6d'), 0, 64.8, 0);
  g.add(star);

  // Entrance with columns and steps.
  g.add(mesh(new THREE.BoxGeometry(9, 5.5, 0.6), toon('#3d405b'), 0, 2.75, 9.05));
  const colGeo = new THREE.CylinderGeometry(0.45, 0.5, 6.5, 10);
  for (let i = 0; i < 6; i++) g.add(mesh(colGeo, rimMat, -5 + i * 2, 3.25, 10.6));
  g.add(mesh(new THREE.BoxGeometry(12, 0.8, 2.4), rimMat, 0, 6.8, 10.6));
  for (let i = 0; i < 3; i++) g.add(mesh(new THREE.BoxGeometry(12 + i * 1.2, 0.35, 1.1), roof, 0, 0.18 + i * 0.0, 12.4 + i * 0.8 - 0.8));

  // A banner with a heart, for morale.
  const flag = mesh(new THREE.BoxGeometry(3.2, 2, 0.1), toon('#ff4d6d'), 0, 11, 9.4, false);
  g.add(flag);
  return g;
}

/** Where elves stand, in the order they join: on the terraces facing the front. */
export const ELF_SPOTS: [number, number, number][] = [
  [0, 14.3, 8.2],
  [-15, 9.3, 6.2],
  [15, 9.3, 6.2],
  [-6.5, 14.3, 8.2],
  [6.5, 14.3, 8.2],
  [-3, 24.3, 6.3],
  [3, 24.3, 6.3],
  [0, 31.3, 4.9],
  [-18, 9.3, -2],
  [18, 9.3, -2],
  [-3.2, 14.3, 8.2],
  [3.2, 14.3, 8.2],
  [-11.8, 9.3, 4],
  [11.8, 9.3, 4],
  [-8.6, 14.3, 3],
  [8.6, 14.3, 3],
  [-18.3, 9.3, 5.5],
  [18.3, 9.3, 5.5],
  [-6.3, 24.3, 2],
  [6.3, 24.3, 2],
  [-4.9, 31.3, 0],
  [4.9, 31.3, 0],
  [-12, 9.3, -4],
  [12, 9.3, -4],
];

// ---------------------------------------------------------------- world

function windowsTexture(base: string, lit: string, dark: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = base;
  g.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      g.fillStyle = Math.random() < 0.35 ? lit : dark;
      g.fillRect(x * 16 + 4, y * 16 + 4, 8, 9);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function buildWorld(scene: THREE.Scene): void {
  const ground = mesh(new THREE.CircleGeometry(320, 48), toon('#eef3fa'), 0, 0, 0, false);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  const plaza = mesh(new THREE.BoxGeometry(70, 0.1, 44), toon('#cfc6b6'), 0, 0.02, 2, false);
  plaza.receiveShadow = true;
  scene.add(plaza);

  // Trees with snow on top.
  const trunkGeo = new THREE.CylinderGeometry(0.3, 0.4, 1.4, 6);
  const leafGeo = new THREE.ConeGeometry(1.8, 3, 7);
  const snowGeo = new THREE.ConeGeometry(0.9, 1.3, 7);
  const trunk = toon('#7a5230');
  const leaf = toon('#2d6a4f');
  const snow = toon('#ffffff');
  const tree = (x: number, z: number, s: number): void => {
    const t = new THREE.Group();
    t.add(mesh(trunkGeo, trunk, 0, 0.7, 0));
    t.add(mesh(leafGeo, leaf, 0, 2.6, 0));
    const l2 = mesh(leafGeo, leaf, 0, 4.0, 0);
    l2.scale.setScalar(0.75);
    t.add(l2);
    t.add(mesh(snowGeo, snow, 0, 5.2, 0));
    t.position.set(x, 0, z);
    t.scale.setScalar(s);
    scene.add(t);
  };
  for (let i = 0; i < 70; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 68 + Math.random() * 45;
    tree(Math.sin(a) * r, Math.cos(a) * r, 1 + Math.random() * 0.8);
  }
  for (const [x, z] of [[-30, 14], [30, 14], [-32, -8], [32, -8], [-26, 20], [26, 20]] as const) tree(x, z, 1.1);

  // Warsaw around: blocks and a few glass towers.
  const blockMat = [
    toonNew('#ffffff', windowsTexture('#c9b8a6', '#ffd166', '#5c677d')),
    toonNew('#ffffff', windowsTexture('#a9b4c2', '#ffe8a3', '#3d4a5c')),
    toonNew('#ffffff', windowsTexture('#7fb7d9', '#e8f6ff', '#3b6f99')),
  ];
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2 + Math.random() * 0.05;
    if (Math.abs(Math.sin(a / 2)) < 0.42) continue; // keep the view towards the camera free
    const r = 160 + Math.random() * 45;
    const glass = Math.random() < 0.25;
    const h = glass ? 30 + Math.random() * 30 : 10 + Math.random() * 16;
    const w = 10 + Math.random() * 8;
    const mat = blockMat[glass ? 2 : i % 2]!.clone();
    mat.map = mat.map!.clone();
    mat.map.repeat.set(Math.round(w / 4), Math.round(h / 4));
    mat.map.needsUpdate = true;
    const b = mesh(new THREE.BoxGeometry(w, h, w), mat, Math.sin(a) * r, h / 2, Math.cos(a) * r, false);
    b.rotation.y = a;
    scene.add(b);
  }
}

// ---------------------------------------------------------------- elves

export interface ElfModel {
  group: THREE.Group;
  body: THREE.Group;
  aim: THREE.Group;
  hat: THREE.Group;
}

const G = {
  leg: new THREE.CylinderGeometry(0.1, 0.1, 0.6, 6),
  shoe: new THREE.SphereGeometry(0.13, 8, 6),
  tunic: new THREE.ConeGeometry(0.5, 1.0, 12),
  belt: new THREE.CylinderGeometry(0.34, 0.34, 0.12, 12),
  head: new THREE.SphereGeometry(0.36, 14, 10),
  ear: new THREE.ConeGeometry(0.08, 0.45, 6),
  eye: new THREE.SphereGeometry(0.05, 6, 6),
  cheek: new THREE.SphereGeometry(0.06, 6, 6),
  hat: new THREE.ConeGeometry(0.36, 0.95, 12),
  brim: new THREE.TorusGeometry(0.33, 0.08, 6, 14),
  pom: new THREE.SphereGeometry(0.12, 8, 6),
  bow: new THREE.TorusGeometry(0.62, 0.045, 6, 20, Math.PI),
  string: new THREE.CylinderGeometry(0.012, 0.012, 1.24, 4),
  arm: new THREE.CylinderGeometry(0.08, 0.08, 0.55, 6),
  hand: new THREE.SphereGeometry(0.09, 6, 6),
};

export function makeElf(i: number): ElfModel {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const tunic = toon(['#2f9e44', '#1c7ed6', '#e8590c', '#ae3ec9', '#0ca678'][i % 5]!);
  const skin = toon('#f7d1b0');
  const red = toon('#e03131');
  const white = toon('#ffffff');
  const black = toon('#212529');

  body.add(mesh(G.leg, red, -0.15, 0.3, 0), mesh(G.leg, white, 0.15, 0.3, 0));
  for (const x of [-0.15, 0.15]) {
    const s = mesh(G.shoe, toon('#8d5a2b'), x, 0.06, 0.08);
    s.scale.set(1, 0.6, 1.7);
    body.add(s);
  }
  body.add(mesh(G.tunic, tunic, 0, 1.0, 0));
  body.add(mesh(G.belt, toon('#5c3d1e'), 0, 0.85, 0));
  body.add(mesh(G.head, skin, 0, 1.75, 0));
  for (const s of [-1, 1]) {
    const ear = mesh(G.ear, skin, s * 0.38, 1.8, 0);
    ear.rotation.z = -s * 1.2;
    body.add(ear);
    body.add(mesh(G.eye, black, s * 0.12, 1.8, 0.32));
    body.add(mesh(G.cheek, toon('#ff8fa3'), s * 0.21, 1.68, 0.28));
  }
  const hat = new THREE.Group();
  hat.position.set(0, 1.98, 0);
  const brim = mesh(G.brim, white, 0, 0, 0);
  brim.rotation.x = Math.PI / 2;
  hat.add(brim);
  const cone = mesh(G.hat, red, 0, 0.45, 0);
  hat.add(cone);
  hat.add(mesh(G.pom, white, 0, 0.95, 0));
  hat.rotation.x = -0.3;
  body.add(hat);

  const aim = new THREE.Group();
  aim.position.set(0, 1.3, 0.35);
  const bow = new THREE.Group();
  bow.position.set(0, 0, 0.25);
  const arc = mesh(G.bow, toon('#f2c14e'), 0, 0, 0);
  arc.rotation.set(0, -Math.PI / 2, -Math.PI / 2);
  bow.add(arc);
  bow.add(mesh(G.string, white, 0, 0, 0, false));
  aim.add(bow);
  for (const s of [-1, 1]) {
    const arm = mesh(G.arm, tunic, s * 0.2, 0, 0.0);
    arm.rotation.x = Math.PI / 2;
    arm.rotation.z = s * 0.4;
    aim.add(arm);
    aim.add(mesh(G.hand, skin, s * 0.06, 0, s > 0 ? 0.25 : -0.2));
  }
  body.add(aim);
  group.scale.setScalar(1.9);
  return { group, body, aim, hat };
}

// ---------------------------------------------------------------- orcs

export type OrcKind = 'grunt' | 'goblin' | 'brute';

export interface OrcModel {
  group: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  armR: THREE.Group;
  armL: THREE.Group;
  skin: THREE.MeshToonMaterial;
  brows: THREE.Mesh[];
}

const O = {
  leg: new THREE.CylinderGeometry(0.19, 0.16, 0.8, 8),
  foot: new THREE.BoxGeometry(0.34, 0.18, 0.5),
  torso: new THREE.SphereGeometry(0.75, 14, 10),
  belly: new THREE.SphereGeometry(0.55, 12, 8),
  belt: new THREE.CylinderGeometry(0.74, 0.74, 0.18, 14),
  head: new THREE.SphereGeometry(0.5, 14, 10),
  jaw: new THREE.BoxGeometry(0.7, 0.3, 0.45),
  tusk: new THREE.ConeGeometry(0.065, 0.24, 6),
  eye: new THREE.SphereGeometry(0.1, 8, 6),
  pupil: new THREE.SphereGeometry(0.05, 6, 6),
  brow: new THREE.BoxGeometry(0.28, 0.07, 0.08),
  ear: new THREE.ConeGeometry(0.11, 0.4, 6),
  nose: new THREE.SphereGeometry(0.11, 8, 6),
  arm: new THREE.CylinderGeometry(0.14, 0.12, 0.8, 8),
  hand: new THREE.SphereGeometry(0.16, 8, 6),
  club: new THREE.CylinderGeometry(0.12, 0.24, 1.1, 8),
  spike: new THREE.ConeGeometry(0.06, 0.18, 5),
  helmet: new THREE.SphereGeometry(0.56, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2),
  horn: new THREE.ConeGeometry(0.1, 0.45, 6),
  pad: new THREE.SphereGeometry(0.3, 10, 8),
  sausage: new THREE.CapsuleGeometry(0.1, 0.6, 4, 8),
};

export function makeOrc(kind: OrcKind): OrcModel {
  const group = new THREE.Group();
  const skin = toonNew(kind === 'goblin' ? '#a9c94a' : kind === 'brute' ? '#4f8a3a' : '#6fb04f');
  const pants = toon('#6b4f3a');
  const white = toon('#fffbe6');
  const black = toon('#1b1b1b');

  const leg = (x: number): THREE.Group => {
    const p = new THREE.Group();
    p.position.set(x, 0.8, 0);
    p.add(mesh(O.leg, pants, 0, -0.4, 0));
    p.add(mesh(O.foot, toon('#3b2a1e'), 0, -0.75, 0.1));
    group.add(p);
    return p;
  };
  const legL = leg(-0.3);
  const legR = leg(0.3);

  const torso = mesh(O.torso, skin, 0, 1.45, 0);
  torso.scale.set(1.1, 1, 0.85);
  group.add(torso);
  const belly = mesh(O.belly, toon('#a7d98a'), 0, 1.35, 0.32);
  belly.scale.set(1, 1, 0.5);
  group.add(belly);
  const belt = mesh(O.belt, pants, 0, 1.0, 0);
  belt.scale.set(1, 1, 0.88);
  group.add(belt);

  group.add(mesh(O.head, skin, 0, 2.35, 0.1));
  group.add(mesh(O.jaw, skin, 0, 2.12, 0.3));
  group.add(mesh(O.nose, skin, 0, 2.32, 0.57));
  const brows: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const tusk = mesh(O.tusk, white, s * 0.22, 2.33, 0.5);
    tusk.rotation.z = -s * 0.2;
    group.add(tusk);
    group.add(mesh(O.eye, toon('#fff3a0'), s * 0.18, 2.46, 0.49));
    group.add(mesh(O.pupil, black, s * 0.18, 2.46, 0.58));
    const brow = mesh(O.brow, black, s * 0.18, 2.6, 0.52);
    brow.rotation.z = s * 0.45;
    brows.push(brow);
    group.add(brow);
    const ear = mesh(O.ear, skin, s * 0.52, 2.45, 0.05);
    ear.rotation.z = -s * 1.3;
    if (kind === 'goblin') ear.scale.set(1.6, 2.2, 1.6);
    group.add(ear);
  }

  const arm = (s: number): THREE.Group => {
    const p = new THREE.Group();
    p.position.set(s * 0.82, 1.8, 0);
    const a = mesh(O.arm, skin, 0, -0.4, 0);
    p.add(a);
    p.add(mesh(O.hand, skin, 0, -0.82, 0));
    p.rotation.z = s * 0.25;
    group.add(p);
    return p;
  };
  const armL = arm(-1);
  const armR = arm(1);
  if (kind === 'goblin') {
    const s = mesh(O.sausage, toon('#b5523b'), 0, -0.95, 0.25);
    s.rotation.x = Math.PI / 2;
    armR.add(s);
  } else {
    const club = new THREE.Group();
    club.position.set(0, -0.85, 0);
    club.rotation.x = 1.9;
    club.add(mesh(O.club, toon('#8a5a2b'), 0, -0.55, 0));
    for (let i = 0; i < 5; i++) {
      const sp = mesh(O.spike, toon('#d9d9d9'), Math.cos(i * 1.26) * 0.22, -0.85, Math.sin(i * 1.26) * 0.22);
      sp.rotation.z = Math.PI / 2;
      sp.rotation.y = -i * 1.26;
      club.add(sp);
    }
    armR.add(club);
  }

  if (kind === 'brute') {
    const steel = toon('#8d99ae');
    group.add(mesh(O.helmet, steel, 0, 2.45, 0.08));
    for (const s of [-1, 1]) {
      const h = mesh(O.horn, white, s * 0.55, 2.75, 0.05);
      h.rotation.z = -s * 0.7;
      group.add(h);
      group.add(mesh(O.pad, steel, s * 0.85, 1.9, 0));
    }
  }

  group.scale.setScalar(kind === 'goblin' ? 1.2 : kind === 'brute' ? 2.2 : 1.6);
  return { group, legL, legR, armL, armR, skin, brows };
}

// ---------------------------------------------------------------- unicorns

export interface UnicornModel {
  group: THREE.Group;
  body: THREE.Group;
  legs: THREE.Group[];
  wings: THREE.Group[];
  tail: THREE.Group;
}

const U = {
  body: new THREE.CapsuleGeometry(0.5, 1.2, 6, 12),
  leg: new THREE.CylinderGeometry(0.11, 0.09, 0.9, 6),
  hoof: new THREE.CylinderGeometry(0.11, 0.12, 0.12, 6),
  neck: new THREE.CylinderGeometry(0.25, 0.32, 0.95, 8),
  skull: new THREE.SphereGeometry(0.33, 12, 10),
  snout: new THREE.SphereGeometry(0.23, 10, 8),
  eye: new THREE.SphereGeometry(0.065, 6, 6),
  glint: new THREE.SphereGeometry(0.025, 4, 4),
  horn: new THREE.ConeGeometry(0.09, 0.75, 8),
  ear: new THREE.ConeGeometry(0.08, 0.22, 5),
  mane: new THREE.SphereGeometry(0.16, 8, 6),
  wing: new THREE.SphereGeometry(0.5, 10, 6),
};

export function makeUnicorn(): UnicornModel {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const coat = toon(['#ffffff', '#ffd6ec', '#e5dbff', '#d3f3ff'][Math.floor(Math.random() * 4)]!);
  const gold = toon('#f2c14e');
  const black = toon('#1b1b1b');

  const torso = mesh(U.body, coat, 0, 1.3, 0);
  torso.rotation.x = Math.PI / 2;
  body.add(torso);
  const legs: THREE.Group[] = [];
  for (const [x, z] of [[-0.28, 0.55], [0.28, 0.55], [-0.28, -0.55], [0.28, -0.55]] as const) {
    const p = new THREE.Group();
    p.position.set(x, 1.0, z);
    p.add(mesh(U.leg, coat, 0, -0.45, 0));
    p.add(mesh(U.hoof, gold, 0, -0.92, 0));
    body.add(p);
    legs.push(p);
  }
  const neck = mesh(U.neck, coat, 0, 1.85, 0.78);
  neck.rotation.x = 0.6;
  body.add(neck);
  const head = new THREE.Group();
  head.position.set(0, 2.3, 1.08);
  const skull = mesh(U.skull, coat, 0, 0, 0);
  skull.scale.set(0.9, 0.95, 1.3);
  head.add(skull);
  head.add(mesh(U.snout, toon('#ffc9de'), 0, -0.1, 0.36));
  for (const s of [-1, 1]) {
    head.add(mesh(U.eye, black, s * 0.21, 0.08, 0.17));
    head.add(mesh(U.glint, toon('#ffffff'), s * 0.24, 0.12, 0.21, false));
    const ear = mesh(U.ear, coat, s * 0.17, 0.33, -0.08);
    head.add(ear);
  }
  const horn = mesh(U.horn, gold, 0, 0.42, 0.14);
  horn.rotation.x = 0.5;
  head.add(horn);
  body.add(head);

  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    body.add(mesh(U.mane, toon(RAINBOW[i]!), 0, 2.55 - t * 0.75, 0.88 - t * 0.5));
  }
  const tail = new THREE.Group();
  tail.position.set(0, 1.45, -0.85);
  for (let i = 0; i < 6; i++) {
    const m = mesh(U.mane, toon(RAINBOW[i]!), 0, -i * 0.12, -i * 0.13);
    m.scale.setScalar(1.15 - i * 0.08);
    tail.add(m);
  }
  body.add(tail);

  const wings: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const p = new THREE.Group();
    p.position.set(s * 0.4, 1.65, 0.2);
    const w = mesh(U.wing, toon('#ffffff'), s * 0.6, 0, 0);
    w.scale.set(1.2, 0.12, 0.55);
    p.add(w);
    body.add(p);
    wings.push(p);
  }
  group.scale.setScalar(1.8);
  return { group, body, legs, wings, tail };
}

// ---------------------------------------------------------------- arrows

const rainbowTex = (() => {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 64;
  const g = c.getContext('2d')!;
  RAINBOW.forEach((col, i) => {
    g.fillStyle = col;
    g.fillRect(0, (i * 64) / 6, 4, 64 / 6 + 1);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
const A = {
  shaft: new THREE.CylinderGeometry(0.07, 0.07, 1.8, 6),
  tip: new THREE.ConeGeometry(0.15, 0.4, 6),
  fletch: new THREE.BoxGeometry(0.03, 0.4, 0.24),
  shaftMat: new THREE.MeshBasicMaterial({ map: rainbowTex }),
};

/** An arrow along +y, tip at the top. */
export function makeArrow(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(A.shaft, A.shaftMat, 0, 0, 0, false));
  g.add(mesh(A.tip, toon('#f2c14e'), 0, 1.05, 0, false));
  for (let i = 0; i < 3; i++) {
    const f = mesh(A.fletch, toon(i === 0 ? '#ff4d6d' : '#ffffff'), Math.sin(i * 2.09) * 0.08, -0.75, Math.cos(i * 2.09) * 0.08, false);
    f.rotation.y = i * 2.09;
    g.add(f);
  }
  g.scale.setScalar(1.6);
  return g;
}
