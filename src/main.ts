import './style.css';
import * as THREE from 'three';
import {
  buildPalace, buildWorld, makeArrow, makeElf, makeOrc, makeUnicorn, ELF_SPOTS, RAINBOW,
  type ElfModel, type OrcKind, type OrcModel, type UnicornModel,
} from './models';
import { Particles, Snow, popText } from './fx';
import { initAudio, isMuted, setMuted, sfx } from './audio';

// ---------------------------------------------------------------- page

const app = document.querySelector<HTMLElement>('#app');
if (app === null) throw new Error('Missing #app in index.html');
app.innerHTML = `
  <canvas id="c"></canvas>
  <div id="pops"></div>
  <div id="hud" class="hidden">
    <div class="stat"><span class="label">Score</span><b id="score">0</b></div>
    <div class="stat"><span class="label">Wave</span><b id="wave">1</b></div>
    <div class="stat wide"><span class="label">Palace</span><div class="bar"><div id="hp"></div></div></div>
    <div class="stat"><span class="label">🦄 Freed</span><b id="freed">0</b></div>
    <div class="stat"><span class="label">💔 Oops</span><b id="harmed">0</b></div>
  </div>
  <div id="banner"></div>
  <div id="overlay">
    <div class="card" id="card"></div>
  </div>
  <button id="mute" title="Sound on or off"></button>
`;
const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('c');
const pops = $('pops');
const banner = $('banner');
const overlay = $('overlay');
const card = $('card');
const muteBtn = $('mute');
const hud = $('hud');

// ---------------------------------------------------------------- scene

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = (() => {
  const c = document.createElement('canvas');
  c.width = 2;
  c.height = 256;
  const g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#4a6fc4');
  gr.addColorStop(0.55, '#a8b8ec');
  gr.addColorStop(1, '#ffd6c2');
  g.fillStyle = gr;
  g.fillRect(0, 0, 2, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
scene.fog = new THREE.Fog('#f3dccf', 140, 300);

const camera = new THREE.PerspectiveCamera(50, 1, 1, 800);
const camBase = new THREE.Vector3();
const camLook = new THREE.Vector3(0, 18, 4);

scene.add(new THREE.HemisphereLight('#dfe9ff', '#b9a48a', 1.6));
const sun = new THREE.DirectionalLight('#fff1dc', 2.2);
sun.position.set(-50, 90, 60);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
const sc = sun.shadow.camera;
sc.left = -85;
sc.right = 85;
sc.top = 85;
sc.bottom = -85;
sc.near = 10;
sc.far = 260;
sun.shadow.bias = -0.0005;
scene.add(sun);

buildWorld(scene);
const palace = buildPalace();
scene.add(palace);
const particles = new Particles();
scene.add(particles.mesh);
const snow = new Snow();
scene.add(snow.points);

// Aim marker on the ground.
const reticle = new THREE.Group();
const ringMat = new THREE.MeshBasicMaterial({ color: '#ff4d6d', transparent: true, opacity: 0.9, depthWrite: false });
const ring = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.7, 40), ringMat);
ring.rotation.x = -Math.PI / 2;
reticle.add(ring);
const dot = new THREE.Mesh(new THREE.CircleGeometry(0.45, 16), ringMat);
dot.rotation.x = -Math.PI / 2;
reticle.add(dot);
for (let i = 0; i < 4; i++) {
  const tick = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 1.2), ringMat);
  tick.rotation.x = -Math.PI / 2;
  tick.rotation.z = (i * Math.PI) / 2;
  tick.position.set(Math.sin((i * Math.PI) / 2) * 3.3, 0, Math.cos((i * Math.PI) / 2) * 3.3);
  reticle.add(tick);
}
reticle.position.y = 0.15;
reticle.renderOrder = 2;
scene.add(reticle);

function resize(): void {
  const w = innerWidth;
  const h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // Narrow screens need the camera further back to see the whole square.
  const k = Math.max(1, 1.45 / camera.aspect);
  camBase.set(0, 50 * k, 105 * k);
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---------------------------------------------------------------- game state

interface Elf { m: ElfModel; cd: number; recoil: number; muzzle: THREE.Vector3 }
interface Orc {
  m: OrcModel; kind: OrcKind; hp: number; speed: number; state: 'walk' | 'attack' | 'fall';
  vy: number; t: number; hitT: number; wobble: number; flash: number; angry: boolean;
}
interface Unicorn { m: UnicornModel; kind: OrcKind; t: number; dir: THREE.Vector3; y: number; fast: number }
interface Arrow { g: THREE.Group; vel: THREE.Vector3; stuck: number }

const STATS: Record<OrcKind, { hp: number; speed: number; dps: number; points: number; r: number }> = {
  grunt: { hp: 1, speed: 3.8, dps: 1.6, points: 10, r: 2.0 },
  goblin: { hp: 1, speed: 6.5, dps: 1.0, points: 15, r: 1.6 },
  brute: { hp: 3, speed: 2.4, dps: 4.0, points: 40, r: 2.9 },
};
const WALL = { x: 21, z: 10.5 };
const MAX_HP = 100;
/** Seconds a fresh unicorn cannot be hit: arrows already in the air would be unfair. */
const GRACE = 0.9;

const elves: Elf[] = [];
let orcs: Orc[] = [];
let unicorns: Unicorn[] = [];
let arrows: Arrow[] = [];

type Mode = 'title' | 'play' | 'over';
let mode: Mode = 'title';
let score = 0;
let wave = 0;
let palaceHp = MAX_HP;
let freed = 0;
let harmed = 0;
let toSpawn: OrcKind[] = [];
let spawnT = 0;
let pauseT = 0; // time until the next wave starts
let combo = 0;
let comboT = -9;
let shake = 0;
let clock = 0;
let best = Number(localStorage.getItem('elves-best') ?? 0);

const aim = new THREE.Vector3(0, 0, 30);
const debug = { auto: false };
let aiming = false;

// ---------------------------------------------------------------- helpers

const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const rand = (a: number, b: number): number => a + Math.random() * (b - a);
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)]!;

function screenPop(text: string, pos: THREE.Vector3, cls = ''): void {
  if (mode === 'title') return;
  tmp.copy(pos).project(camera);
  if (tmp.z > 1) return;
  popText(pops, text, (tmp.x * 0.5 + 0.5) * innerWidth, (-tmp.y * 0.5 + 0.5) * innerHeight, cls);
}

function showBanner(html: string, seconds = 3): void {
  banner.innerHTML = html;
  banner.classList.remove('show');
  void banner.offsetWidth;
  banner.classList.add('show');
  banner.style.animationDuration = `${seconds}s`;
}

/** Distance squared from point c to the segment a-b. */
function segDist2(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): number {
  tmp.subVectors(b, a);
  const len2 = tmp.lengthSq();
  const t = len2 > 0 ? Math.min(1, Math.max(0, tmp2.subVectors(c, a).dot(tmp) / len2)) : 0;
  return tmp.multiplyScalar(t).add(a).distanceToSquared(c);
}

function insideWall(x: number, z: number, pad = 0): boolean {
  return Math.abs(x) < WALL.x + pad && Math.abs(z) < WALL.z + pad;
}

// ---------------------------------------------------------------- spawning

function addElf(): void {
  const i = elves.length;
  const spot = ELF_SPOTS[i];
  if (!spot) return;
  const m = makeElf(i);
  m.group.position.set(...spot);
  scene.add(m.group);
  elves.push({ m, cd: rand(0, 1), recoil: 0, muzzle: new THREE.Vector3(spot[0], spot[1] + 2, spot[2] + 0.8) });
  particles.burst(m.group.position.clone().add(new THREE.Vector3(0, 1.5, 0)), 30, 8, RAINBOW, 0.3);
}

function spawnOrc(kind: OrcKind, at?: THREE.Vector3, falling = false): Orc {
  const m = makeOrc(kind);
  if (at) {
    m.group.position.copy(at);
  } else {
    const a = rand(-2.0, 2.0);
    const r = rand(62, 72);
    m.group.position.set(Math.sin(a) * r, 0, Math.cos(a) * r);
  }
  scene.add(m.group);
  const o: Orc = {
    m, kind, hp: STATS[kind].hp, speed: STATS[kind].speed * rand(0.85, 1.15), state: falling ? 'fall' : 'walk',
    vy: 0, t: rand(0, 10), hitT: rand(0.2, 0.8), wobble: rand(-0.3, 0.3), flash: 0, angry: falling,
  };
  if (falling) {
    o.speed *= 1.3;
    for (const b of m.brows) b.scale.set(1.3, 1.6, 1);
    m.skin.color.offsetHSL(0, 0, -0.08);
  }
  orcs.push(o);
  return o;
}

function waveList(n: number): OrcKind[] {
  const list: OrcKind[] = [];
  const grunts = 14 + n * 8;
  const goblins = n >= 2 ? (n - 1) * 5 : 0;
  const brutes = n >= 3 ? (n - 2) * 3 : 0;
  for (let i = 0; i < grunts; i++) list.push('grunt');
  for (let i = 0; i < goblins; i++) list.push('goblin');
  for (let i = 0; i < brutes; i++) list.push('brute');
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}

const CAPTIONS = [
  'A few orcs got lost on the way to Złote Tarasy.',
  'They heard about the free view from the 30th floor.',
  'Goblins! Small, fast and they brought kiełbasa.',
  'Brutes. They want to file a complaint about the queue.',
  'The whole horde. Someone posted the address on the orc forum.',
  'They read the reviews. Four stars, “too many stairs”.',
  'More orcs. Of course more orcs.',
];

function startWave(): void {
  wave++;
  toSpawn = waveList(wave);
  spawnT = 0.5;
  if (mode === 'play') {
    showBanner(`<b>Wave ${wave}</b><span>${CAPTIONS[Math.min(wave - 1, CAPTIONS.length - 1)]}</span>`, 3.6);
    sfx.fanfare();
  }
}

// ---------------------------------------------------------------- shooting

function fire(e: Elf): void {
  const from = e.muzzle;
  // Elves are good, not perfect.
  const spread = 1.6 * Math.sqrt(Math.random());
  const sa = Math.random() * Math.PI * 2;
  const target = new THREE.Vector3(aim.x + Math.cos(sa) * spread, 0, aim.z + Math.sin(sa) * spread);
  const dist = Math.hypot(target.x - from.x, target.z - from.z);
  const T = Math.min(1.5, Math.max(0.55, dist / 42));
  const g = 30;
  const vel = new THREE.Vector3(
    (target.x - from.x) / T,
    (target.y - from.y + 0.5 * g * T * T) / T,
    (target.z - from.z) / T,
  );
  const a = makeArrow();
  a.position.copy(from);
  scene.add(a);
  arrows.push({ g: a, vel, stuck: 0 });
  e.recoil = 1;
  sfx.twang();
}

function unicornify(o: Orc): void {
  removeOrc(o);
  const pos = o.m.group.position.clone();
  const st = STATS[o.kind];
  const now = clock;
  combo = now - comboT < 1.2 ? combo + 1 : 1;
  comboT = now;
  const mult = Math.min(combo, 5);
  if (mode === 'play') {
    score += st.points * mult;
    freed++;
  }
  particles.burst(pos.clone().setY(1.5), 50, 12, RAINBOW, 0.45, 1.1, 8);
  particles.burst(pos.clone().setY(1), 14, 5, ['#ffffff'], 0.8, 0.7, 0);
  sfx.poof();
  const label = mult > 1 ? `+${st.points * mult} combo ×${mult}` : `+${st.points}`;
  screenPop(label, pos.clone().setY(4), mult > 1 ? 'combo' : 'good');
  if (Math.random() < 0.3) {
    screenPop(pick(['Unicornified!', 'Fabulous!', 'Free hugs!', 'Magia!', 'Super!', 'So sparkly!']), pos.clone().setY(7), 'word');
  }
  const m = makeUnicorn();
  m.group.position.copy(pos);
  const dir = new THREE.Vector3(pos.x, 0, pos.z).normalize();
  dir.applyAxisAngle(UP, rand(-0.6, 0.6));
  m.group.rotation.y = Math.atan2(dir.x, dir.z);
  scene.add(m.group);
  unicorns.push({ m, kind: o.kind, t: 0, dir, y: 0, fast: rand(0.9, 1.2) });
}

function hurtOrc(o: Orc, dmg: number): void {
  o.hp -= dmg;
  if (o.hp <= 0) {
    unicornify(o);
  } else {
    o.flash = 0.2;
    sfx.splat();
    particles.burst(o.m.group.position.clone().setY(2.5), 12, 6, RAINBOW, 0.3);
    screenPop(o.hp === 1 ? 'Almost!' : 'Ouch!', o.m.group.position.clone().setY(5), 'word');
  }
}

function hitUnicorn(u: Unicorn): void {
  scene.remove(u.m.group);
  unicorns = unicorns.filter((x) => x !== u);
  const pos = u.m.group.position.clone();
  if (mode === 'play') {
    score -= 50;
    harmed++;
  }
  sfx.sad();
  particles.burst(pos.clone().setY(pos.y + 1.5), 30, 7, ['#4a4e69', '#22223b', '#9a8c98'], 0.5, 1.0, 4);
  screenPop('-50', pos.clone().setY(pos.y + 3), 'bad');
  screenPop(pick(['NOT THE UNICORN!', 'Why would you do that?', 'The unicorn is now sad. And an orc.', 'Unicorn abuse!', 'Shame!']), pos.clone().setY(pos.y + 6), 'badword');
  if (mode === 'play' && harmed === 5) showBanner('<b>The Elf Council is watching you.</b><span>Please stop shooting unicorns.</span>', 3);
  spawnOrc(u.kind, pos, true);
}

function removeOrc(o: Orc): void {
  scene.remove(o.m.group);
  orcs = orcs.filter((x) => x !== o);
}

/** A rainbow splash where an arrow lands: it catches everyone near the ground. */
function splash(p: THREE.Vector3): void {
  particles.burst(p.clone().setY(0.4), 12, 6, RAINBOW, 0.25, 0.6, 10);
  for (const o of [...orcs]) {
    if (o.state === 'fall') continue;
    const r = STATS[o.kind].r + 0.8;
    const d2 = (o.m.group.position.x - p.x) ** 2 + (o.m.group.position.z - p.z) ** 2;
    if (d2 < r * r) hurtOrc(o, 1);
  }
  for (const u of [...unicorns]) {
    const q = u.m.group.position;
    if (u.t >= GRACE && q.y < 3 && (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < 2.8 * 2.8) hitUnicorn(u);
  }
}

// ---------------------------------------------------------------- input

const ndc = new THREE.Vector2();
let pointerOn = false;
let lastPointer: string = 'mouse';
const raycaster = new THREE.Raycaster();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const wallBox = new THREE.Box3(new THREE.Vector3(-WALL.x, 0, -WALL.z), new THREE.Vector3(WALL.x, 10, WALL.z));

canvas.addEventListener('pointermove', (e) => {
  ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  pointerOn = true;
  lastPointer = e.pointerType;
});
canvas.addEventListener('pointerdown', (e) => {
  ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  pointerOn = true;
  lastPointer = e.pointerType;
  initAudio();
});
canvas.addEventListener('pointerleave', () => {
  if (lastPointer === 'mouse') pointerOn = false;
});

function updateAim(): void {
  if (mode === 'title' || debug.auto) {
    autoAim();
    return;
  }
  if (!pointerOn) {
    aiming = false;
    return;
  }
  raycaster.setFromCamera(ndc, camera);
  const hit = raycaster.ray.intersectPlane(groundPlane, tmp);
  if (!hit) {
    aiming = false;
    return;
  }
  if (insideWall(hit.x, hit.z)) {
    // The pointer is on the palace wall: aim at its foot, where the orcs bang on it.
    const entry = raycaster.ray.intersectBox(wallBox, tmp2);
    if (!entry || entry.y > 9.5) {
      aiming = false;
      return;
    }
    hit.set(entry.x, 0, entry.z);
    if (Math.abs(Math.abs(hit.x) - WALL.x) < 0.01) hit.x += Math.sign(hit.x) * 1;
    else hit.z += Math.sign(hit.z) * 1;
  }
  const r = Math.hypot(hit.x, hit.z);
  if (r > 85) hit.multiplyScalar(85 / r);
  aim.set(hit.x, 0, hit.z);
  aiming = true;
}

/** On the title screen the elves play by themselves. */
function autoAim(): void {
  let bestO: Orc | null = null;
  let bestD = Infinity;
  for (const o of orcs) {
    if (o.state === 'fall') continue;
    const d = o.m.group.position.length();
    if (d < bestD) {
      bestD = d;
      bestO = o;
    }
  }
  if (!bestO) {
    aiming = false;
    return;
  }
  const p = bestO.m.group.position;
  const lead = bestO.state === 'walk' ? bestO.speed * 1.0 : 0;
  tmp.set(-p.x, 0, -p.z).normalize().multiplyScalar(lead).add(p);
  aim.lerp(tmp, 0.1);
  aiming = true;
}

// ---------------------------------------------------------------- update

function update(dt: number): void {
  clock += dt;
  updateAim();

  // Waves.
  if (mode !== 'over') {
    if (toSpawn.length > 0) {
      spawnT -= dt;
      if (spawnT <= 0) {
        // Orcs come in packs.
        const a = rand(-2.0, 2.0);
        const pack = Math.min(toSpawn.length, 2 + Math.floor(Math.random() * (2 + wave / 2)));
        for (let i = 0; i < pack; i++) {
          const r = rand(62, 72);
          const b = a + rand(-0.12, 0.12);
          spawnOrc(toSpawn.pop()!, new THREE.Vector3(Math.sin(b) * r, 0, Math.cos(b) * r));
        }
        spawnT = Math.max(0.5, 2.0 - wave * 0.15) * rand(0.6, 1.4);
      }
    } else if (orcs.length === 0) {
      if (pauseT <= 0) {
        pauseT = 3.2;
        if (mode === 'play' && wave > 0) {
          showBanner(`<b>Wave ${wave} cleared!</b><span>${elves.length < ELF_SPOTS.length ? 'Two new elves have arrived from Kraków.' : 'The elves had coffee. They shoot faster.'}</span>`, 3);
          sfx.fanfare();
          score += 50 * wave;
        }
      }
      pauseT -= dt;
      if (pauseT <= 0) {
        if (wave > 0) {
          addElf();
          addElf();
        }
        startWave();
      }
    }
  }

  // Elves.
  const interval = Math.max(0.28, 0.6 * Math.pow(0.93, wave - 1));
  for (const e of elves) {
    const p = e.m.group.position;
    const want = Math.atan2(aim.x - p.x, aim.z - p.z);
    let diff = want - e.m.group.rotation.y;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    e.m.group.rotation.y += diff * Math.min(1, dt * 8);
    const dist = Math.hypot(aim.x - p.x, aim.z - p.z);
    e.m.aim.rotation.x = -Math.min(0.9, 0.2 + dist / 90);
    e.recoil = Math.max(0, e.recoil - dt * 4);
    e.m.body.position.z = -e.recoil * 0.12;
    e.m.hat.rotation.z = Math.sin(clock * 3 + p.x) * 0.15;
    e.m.body.position.y = aiming ? 0 : Math.abs(Math.sin(clock * 4 + p.x)) * 0.1;
    if (mode === 'over') continue;
    e.cd -= dt;
    if (aiming && e.cd <= 0) {
      e.muzzle.set(p.x + Math.sin(want) * 1.3, p.y + 2.6, p.z + Math.cos(want) * 1.3);
      fire(e);
      e.cd = interval * rand(0.85, 1.15);
    }
  }

  // Arrows.
  const prev = new THREE.Vector3();
  for (const a of [...arrows]) {
    if (a.stuck > 0) {
      a.stuck -= dt;
      if (a.stuck <= 0) {
        scene.remove(a.g);
        arrows = arrows.filter((x) => x !== a);
      }
      continue;
    }
    prev.copy(a.g.position);
    a.vel.y -= 30 * dt;
    a.g.position.addScaledVector(a.vel, dt);
    a.g.quaternion.setFromUnitVectors(UP, tmp.copy(a.vel).normalize());
    if (Math.random() < 0.7) {
      particles.spawn(a.g.position.x, a.g.position.y, a.g.position.z, 0, 0, 0, RAINBOW[Math.floor(clock * 20) % 6]!, 0.35, 0.22);
    }
    let gone = false;
    for (const u of unicorns) {
      if (u.t < GRACE) continue;
      const c = tmp2.copy(u.m.group.position).setY(u.m.group.position.y + 2.3);
      if (segDist2(prev, a.g.position, c) < 2.0 * 2.0) {
        hitUnicorn(u);
        gone = true;
        break;
      }
    }
    if (!gone) {
      for (const o of orcs) {
        if (o.state === 'fall') continue;
        const r = STATS[o.kind].r;
        const c = tmp2.copy(o.m.group.position).setY(r * 1.1);
        if (segDist2(prev, a.g.position, c) < r * r) {
          hurtOrc(o, 1);
          gone = true;
          break;
        }
      }
    }
    if (gone) {
      scene.remove(a.g);
      arrows = arrows.filter((x) => x !== a);
      continue;
    }
    if (a.g.position.y <= 0.3) {
      a.g.position.y = 0.3;
      a.stuck = 1.2;
      splash(a.g.position);
    }
  }

  // Orcs.
  for (const o of [...orcs]) {
    const g = o.m.group;
    const st = STATS[o.kind];
    o.t += dt;
    if (o.flash > 0) {
      o.flash -= dt;
      o.m.skin.emissive.set(o.flash > 0 ? '#ffffff' : '#000000');
      o.m.skin.emissiveIntensity = 0.8;
    }
    if (o.state === 'fall') {
      o.vy -= 30 * dt;
      g.position.y += o.vy * dt;
      g.rotation.z = Math.sin(o.t * 12) * 0.3;
      if (g.position.y <= 0) {
        g.position.y = 0;
        g.rotation.z = 0;
        o.state = insideWall(g.position.x, g.position.z, 0.5) ? 'attack' : 'walk';
        particles.burst(g.position.clone().setY(0.3), 16, 6, ['#ffffff', '#d8e2ef'], 0.5, 0.6, 4);
        sfx.bonk();
        screenPop(pick(['GRRR!', 'I WAS HAPPY!', 'Rude.', 'Now I am angry.']), g.position.clone().setY(5), 'orc');
      }
      continue;
    }
    if (o.state === 'walk') {
      const d = Math.hypot(g.position.x, g.position.z);
      const dir = tmp.set(-g.position.x / d, 0, -g.position.z / d).applyAxisAngle(UP, o.wobble * Math.sin(o.t * 0.7));
      g.position.addScaledVector(dir, o.speed * dt);
      g.rotation.y = Math.atan2(dir.x, dir.z);
      const sw = Math.sin(o.t * o.speed * 2.2);
      o.m.legL.rotation.x = sw * 0.7;
      o.m.legR.rotation.x = -sw * 0.7;
      o.m.armL.rotation.x = -sw * 0.5;
      o.m.armR.rotation.x = sw * 0.3;
      g.position.y = Math.abs(sw) * 0.15;
      if (insideWall(g.position.x, g.position.z)) {
        o.state = 'attack';
        g.position.y = 0;
        if (mode === 'play' && Math.random() < 0.5) {
          screenPop(pick(['OI! OPEN UP!', 'Two tickets to the top!', 'Is this the Pałac?', 'WAAAGH!', 'We want the view!']), g.position.clone().setY(6), 'orc');
          sfx.grunt();
        }
      }
    } else {
      // Bang on the palace.
      o.m.legL.rotation.x = 0;
      o.m.legR.rotation.x = 0;
      o.hitT -= dt;
      const ph = Math.max(0, o.hitT) / 0.8;
      o.m.armR.rotation.x = -2.4 * Math.sin(ph * Math.PI);
      if (o.hitT <= 0) {
        o.hitT = 0.8;
        if (mode === 'play') {
          palaceHp -= st.dps * 0.8;
          shake = Math.min(1.2, shake + (o.kind === 'brute' ? 0.6 : 0.25));
        }
        particles.burst(g.position.clone().setY(2).addScaledVector(g.position.clone().normalize(), -1.2), 6, 4, ['#e6d8b8', '#bfae8a'], 0.35, 0.5, 10);
        if (Math.random() < 0.3) sfx.bonk();
      }
    }
  }

  // Unicorns fly away, happy.
  for (const u of [...unicorns]) {
    const g = u.m.group;
    u.t += dt;
    if (u.t < 0.25) {
      g.position.y = Math.sin((u.t / 0.25) * Math.PI) * 0.6;
      u.m.body.rotation.z = Math.sin(u.t * 30) * 0.1;
    } else {
      const ft = u.t - 0.25;
      const sp = 8 * u.fast;
      g.position.addScaledVector(u.dir, sp * dt);
      const vy = Math.min(14, 4 + ft * 6) * u.fast;
      g.position.y += vy * dt;
      u.m.body.rotation.x = -Math.atan2(vy, sp) * 0.6;
      u.m.body.rotation.z = 0;
      const gal = Math.sin(u.t * 14);
      u.m.legs.forEach((l, i) => (l.rotation.x = (i < 2 ? gal : -gal) * 0.8));
      u.m.wings.forEach((w, i) => (w.rotation.z = (i === 0 ? -1 : 1) * (Math.sin(u.t * 20) * 0.7 + 0.2)));
      u.m.tail.rotation.x = Math.sin(u.t * 10) * 0.3;
      if (Math.random() < 0.8) {
        const tp = tmp.set(0, 1.8, -1.3).applyQuaternion(g.quaternion).add(g.position);
        particles.spawn(tp.x, tp.y, tp.z, rand(-0.5, 0.5), rand(-0.5, 0.5), rand(-0.5, 0.5), RAINBOW[Math.floor(u.t * 12) % 6]!, 1.0, 0.45);
      }
    }
    if (g.position.y > 55 || u.t > 9) {
      particles.burst(g.position.clone(), 14, 5, ['#ffffff', '#ffe14d'], 0.35, 0.8, 0);
      scene.remove(g);
      unicorns = unicorns.filter((x) => x !== u);
    }
  }

  // Reticle.
  reticle.visible = aiming && mode === 'play';
  reticle.position.x = aim.x;
  reticle.position.z = aim.z;
  reticle.rotation.y += dt * 1.5;
  ringMat.color.setHSL((clock * 0.4) % 1, 0.9, 0.6);
  const pulse = 1 + Math.sin(clock * 6) * 0.06;
  reticle.scale.set(pulse, 1, pulse);

  particles.update(dt);
  snow.update(dt, clock);

  // Camera with a little shake when the palace gets hit.
  shake = Math.max(0, shake - dt * 2.5);
  camera.position.copy(camBase);
  if (mode === 'title') {
    camera.position.applyAxisAngle(UP, Math.sin(clock * 0.15) * 0.35);
  }
  camera.position.x += (Math.random() - 0.5) * shake;
  camera.position.y += (Math.random() - 0.5) * shake;
  camera.lookAt(camLook);

  if (mode === 'play') {
    palaceHp = Math.max(0, palaceHp);
    hudUpdate();
    if (palaceHp <= 0) gameOver();
  }
}

// ---------------------------------------------------------------- UI

const elScore = $('score');
const elWave = $('wave');
const elHp = $('hp');
const elFreed = $('freed');
const elHarmed = $('harmed');
function hudUpdate(): void {
  elScore.textContent = String(score);
  elWave.textContent = String(wave);
  elFreed.textContent = String(freed);
  elHarmed.textContent = String(harmed);
  const f = palaceHp / MAX_HP;
  elHp.style.width = `${f * 100}%`;
  elHp.style.background = f > 0.5 ? '#4dd96b' : f > 0.25 ? '#ffb020' : '#ff4d6d';
}

function clearBattlefield(): void {
  for (const o of orcs) scene.remove(o.m.group);
  for (const u of unicorns) scene.remove(u.m.group);
  for (const a of arrows) scene.remove(a.g);
  for (const e of elves) scene.remove(e.m.group);
  orcs = [];
  unicorns = [];
  arrows = [];
  elves.length = 0;
}

function reset(newMode: Mode): void {
  clearBattlefield();
  mode = newMode;
  score = 0;
  wave = 0;
  palaceHp = MAX_HP;
  freed = 0;
  harmed = 0;
  toSpawn = [];
  pauseT = 0;
  for (let i = 0; i < (newMode === 'title' ? 12 : 6); i++) addElf();
  if (newMode === 'play') {
    pauseT = 0.01;
  }
}

function startGame(): void {
  initAudio();
  overlay.classList.add('hidden');
  hud.classList.remove('hidden');
  reset('play');
  hudUpdate();
}

const intro = `
  <h1>Elves vs Orcs</h1>
  <h2>Defend the Palace of Culture and Science!</h2>
  <p class="lead">Warsaw, 18 December. A horde of orcs is marching on the Pałac.
  The elves have bows and rainbow arrows.</p>
  <ul>
    <li><span>🎯</span> Point at the horde. The elves shoot by themselves.</li>
    <li><span>🌈</span> A rainbow arrow turns an orc into a unicorn. It flies away, happy.</li>
    <li><span>💔</span> Do not hit the unicorns. They turn back into very angry orcs, and it costs 50 points.</li>
    <li><span>🏛️</span> Keep the orcs away from the walls.</li>
  </ul>
  <button id="go">Defend!</button>
  ${best > 0 ? `<p class="best">Best score: ${best}</p>` : ''}
`;

const ENDINGS = [
  'The orcs now run the cinema. Every film is about clubs.',
  'The orcs have taken the observation deck. They are taking selfies.',
  'The Pałac is now the Palace of Culture, Science and Grunting.',
  'The orcs turned the congress hall into a mud spa.',
];

function gameOver(): void {
  mode = 'over';
  sfx.lose();
  const newBest = score > best;
  if (newBest) {
    best = score;
    localStorage.setItem('elves-best', String(best));
  }
  hud.classList.add('hidden');
  card.innerHTML = `
    <h1>The Palace has fallen</h1>
    <p class="lead">${pick(ENDINGS)}</p>
    <div class="final">
      <div><b>${score}</b><span>score${newBest ? ' · new best!' : ''}</span></div>
      <div><b>${wave}</b><span>wave</span></div>
      <div><b>${freed}</b><span>unicorns freed</span></div>
      <div><b>${harmed}</b><span>unicorns harmed</span></div>
    </div>
    ${harmed === 0 && freed > 0 ? '<p class="note">Not a single unicorn harmed. The Elf Council is proud of you.</p>' : ''}
    ${harmed >= 10 ? '<p class="note">The Elf Council has questions about the unicorns.</p>' : ''}
    <button id="go">Again!</button>
  `;
  overlay.classList.remove('hidden');
  $('go').addEventListener('click', startGame);
}

card.innerHTML = intro;
$('go').addEventListener('click', startGame);

function muteLabel(): void {
  muteBtn.textContent = isMuted() ? '🔇' : '🔊';
}
muteBtn.addEventListener('click', () => {
  initAudio();
  setMuted(!isMuted());
  muteLabel();
});
muteLabel();

// ---------------------------------------------------------------- loop

reset('title');
pauseT = 0.01;
// ?shot: play by itself, for the preview picture.
if (new URLSearchParams(location.search).has('shot')) {
  debug.auto = true;
  startGame();
}

let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// For testing in the browser console.
(window as unknown as Record<string, unknown>).__elves = { debug, get state() { return { mode, score, wave, palaceHp, orcs: orcs.length, unicorns: unicorns.length, freed, harmed }; } };
