import * as THREE from 'three';

interface ParticleSlot {
  active: boolean;
  life: number;
  maxLife: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  gravity: number;
  r: number;
  g: number;
  b: number;
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

export class PooledParticleSystem {
  public readonly mesh: THREE.InstancedMesh;
  private readonly slots: ParticleSlot[];
  private cursor = 0;
  private readonly capacity: number;

  constructor(capacity = 260) {
    this.capacity = capacity;
    const geo = new THREE.DodecahedronGeometry(0.28, 0);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.mesh = new THREE.InstancedMesh(geo, mat, capacity);
    this.mesh.frustumCulled = false;

    this.slots = [];
    for (let i = 0; i < capacity; i++) {
      this.slots.push({
        active: false,
        life: 0,
        maxLife: 1,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 0,
        gravity: 9,
        r: 1,
        g: 1,
        b: 1,
      });
      _dummy.position.set(0, -100, 0);
      _dummy.scale.set(0.0001, 0.0001, 0.0001);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
      this.mesh.setColorAt(i, _color.setRGB(1, 1, 1));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public spawn(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    hexColor: number,
    size = 0.8,
    maxLife = 0.45,
    gravity = 10,
  ): void {
    const slot = this.slots[this.cursor];
    this.cursor = (this.cursor + 1) % this.capacity;

    slot.active = true;
    slot.life = maxLife;
    slot.maxLife = maxLife;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.size = size;
    slot.gravity = gravity;

    _color.setHex(hexColor);
    slot.r = _color.r;
    slot.g = _color.g;
    slot.b = _color.b;
  }

  public burst(
    x: number,
    y: number,
    z: number,
    count: number,
    hexColor: number,
    speed = 7,
    size = 1.0,
    maxLife = 0.55,
  ): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.8);
      this.spawn(
        x + (Math.random() - 0.5) * 0.6,
        y + Math.random() * 0.5,
        z + (Math.random() - 0.5) * 0.6,
        Math.cos(a) * spd,
        2.5 + Math.random() * speed * 0.7,
        Math.sin(a) * spd,
        hexColor,
        size * (0.65 + Math.random() * 0.6),
        maxLife * (0.7 + Math.random() * 0.5),
        14,
      );
    }
  }

  public update(dt: number): void {
    let dirty = false;
    for (let i = 0; i < this.capacity; i++) {
      const s = this.slots[i];
      if (!s.active) continue;
      dirty = true;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        _dummy.position.set(0, -100, 0);
        _dummy.scale.set(0.0001, 0.0001, 0.0001);
        _dummy.updateMatrix();
        this.mesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      s.vy -= s.gravity * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;

      const t = s.life / s.maxLife;
      const sc = Math.max(0.01, s.size * t);
      _dummy.position.set(s.x, s.y, s.z);
      _dummy.rotation.set(t * 4, t * 3, 0);
      _dummy.scale.set(sc, sc, sc);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
      this.mesh.setColorAt(i, _color.setRGB(s.r, s.g, s.b));
    }

    if (dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
