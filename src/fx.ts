import * as THREE from 'three';

/** Many small glowing bits: rainbow sparkles, dust, snow puffs. */
export class Particles {
  readonly mesh: THREE.InstancedMesh;
  private readonly n: number;
  private readonly p: Float32Array;
  private readonly v: Float32Array;
  private readonly life: Float32Array;
  private readonly max: Float32Array;
  private readonly size: Float32Array;
  private readonly grav: Float32Array;
  private next = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();
  private readonly t = new THREE.Vector3();
  private readonly c = new THREE.Color();
  private colorDirty = false;

  constructor(n = 2500) {
    this.n = n;
    this.p = new Float32Array(n * 3);
    this.v = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.max = new Float32Array(n);
    this.size = new Float32Array(n);
    this.grav = new Float32Array(n);
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial(), n);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < n; i++) {
      this.mesh.setMatrixAt(i, zero);
      this.mesh.setColorAt(i, this.c.set('#ffffff'));
    }
  }

  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, color: THREE.ColorRepresentation, life: number, size: number, grav = 0): void {
    const i = this.next;
    this.next = (this.next + 1) % this.n;
    this.p.set([x, y, z], i * 3);
    this.v.set([vx, vy, vz], i * 3);
    this.life[i] = life;
    this.max[i] = life;
    this.size[i] = size;
    this.grav[i] = grav;
    this.mesh.setColorAt(i, this.c.set(color));
    this.colorDirty = true;
  }

  burst(pos: THREE.Vector3, count: number, speed: number, colors: readonly string[], size = 0.3, life = 0.9, grav = 6): void {
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2;
      const u = Math.random() * 2 - 1;
      const r = Math.sqrt(1 - u * u);
      const sp = speed * (0.4 + Math.random() * 0.6);
      this.spawn(pos.x, pos.y, pos.z, Math.cos(a) * r * sp, Math.abs(u) * sp + speed * 0.3, Math.sin(a) * r * sp,
        colors[k % colors.length]!, life * (0.6 + Math.random() * 0.6), size * (0.6 + Math.random() * 0.8), grav);
    }
  }

  update(dt: number): void {
    for (let i = 0; i < this.n; i++) {
      const l = this.life[i]!;
      if (l <= 0) {
        if (l > -1) {
          this.life[i] = -2;
          this.m.makeScale(0, 0, 0);
          this.mesh.setMatrixAt(i, this.m);
        }
        continue;
      }
      const nl = l - dt;
      this.life[i] = nl <= 0 ? 0 : nl;
      const j = i * 3;
      this.v[j + 1]! -= this.grav[i]! * dt;
      const drag = 1 - 1.5 * dt;
      this.v[j]! *= drag;
      this.v[j + 2]! *= drag;
      this.p[j]! += this.v[j]! * dt;
      this.p[j + 1]! += this.v[j + 1]! * dt;
      this.p[j + 2]! += this.v[j + 2]! * dt;
      const sc = this.size[i]! * Math.max(0, nl / this.max[i]!);
      this.t.set(this.p[j]!, Math.max(0.05, this.p[j + 1]!), this.p[j + 2]!);
      this.s.setScalar(sc);
      this.m.compose(this.t, this.q, this.s);
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.colorDirty && this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
      this.colorDirty = false;
    }
  }
}

export class Snow {
  readonly points: THREE.Points;
  private readonly pos: Float32Array;
  private readonly n = 1800;

  constructor() {
    this.pos = new Float32Array(this.n * 3);
    for (let i = 0; i < this.n; i++) {
      this.pos[i * 3] = (Math.random() - 0.5) * 220;
      this.pos[i * 3 + 1] = Math.random() * 90;
      this.pos[i * 3 + 2] = (Math.random() - 0.5) * 220;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.45, transparent: true, opacity: 0.85 }));
    this.points.frustumCulled = false;
  }

  update(dt: number, time: number): void {
    for (let i = 0; i < this.n; i++) {
      const j = i * 3;
      this.pos[j + 1]! -= (3 + (i % 5)) * dt;
      this.pos[j]! += Math.sin(time * 0.7 + i) * dt * 0.8;
      if (this.pos[j + 1]! < 0) this.pos[j + 1] = 90;
    }
    this.points.geometry.attributes.position!.needsUpdate = true;
  }
}

/** A word that pops up over the battlefield and floats away. */
export function popText(layer: HTMLElement, text: string, x: number, y: number, cls = ''): void {
  const d = document.createElement('div');
  d.className = `pop ${cls}`;
  d.textContent = text;
  d.style.left = `${x}px`;
  d.style.top = `${y}px`;
  layer.appendChild(d);
  d.addEventListener('animationend', () => d.remove());
}
