import * as THREE from 'three';

// One fixed-size particle buffer for every burst: a single draw call, no
// per-effect geometry or material, nothing allocated during play. A ring
// cursor recycles the oldest particles when bursts overlap.
const MAX = 480;
const HIDDEN_Y = -50;
const color = new THREE.Color();

export class VFXManager {
  constructor(game) {
    this.game = game;
    this.cursor = 0;
    this.shake = 0;
    this.shakeStrength = 0;
  }

  init() {
    this.positions = new Float32Array(MAX * 3);
    this.colors = new Float32Array(MAX * 3);
    this.velocities = new Float32Array(MAX * 3);
    this.life = new Float32Array(MAX);
    for (let i = 0; i < MAX; i++) this.positions[i * 3 + 1] = HIDDEN_Y;
    this.geometry = new THREE.BufferGeometry();
    this.positionAttribute = new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage);
    this.colorAttribute = new THREE.BufferAttribute(this.colors, 3).setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', this.positionAttribute);
    this.geometry.setAttribute('color', this.colorAttribute);
    this.material = new THREE.PointsMaterial({size: .024, vertexColors: true, transparent: true, opacity: .95, depthWrite: false, sizeAttenuation: true});
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    this.game.scene.add(this.points);
    this.alive = 0;
  }

  /** Spray `count` particles from `position` in `hex` color. `power` scales speed. */
  burst(position, hex, count = 16, power = 1) {
    if (!this.positions) return;
    color.set(hex);
    for (let n = 0; n < count; n++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % MAX;
      const a = Math.random() * Math.PI * 2, up = .35 + Math.random() * .9, out = (.25 + Math.random() * .75) * power;
      this.positions[i * 3] = position.x;
      this.positions[i * 3 + 1] = Math.max(.01, position.y + .08);
      this.positions[i * 3 + 2] = position.z;
      this.velocities[i * 3] = Math.cos(a) * out;
      this.velocities[i * 3 + 1] = up * power;
      this.velocities[i * 3 + 2] = Math.sin(a) * out;
      const shade = .75 + Math.random() * .25;
      this.colors[i * 3] = color.r * shade;
      this.colors[i * 3 + 1] = color.g * shade;
      this.colors[i * 3 + 2] = color.b * shade;
      if (this.life[i] <= 0) this.alive++;
      this.life[i] = .45 + Math.random() * .4;
    }
    this.positionAttribute.needsUpdate = true;
    this.colorAttribute.needsUpdate = true;
  }

  /** Brief castle shake on impact; strongest hit wins. */
  shakeCastle(strength = .012, duration = .28) {
    if (this.game.mode !== 'practice') {
      this.game.castle.flash();
      return;
    }
    this.shake = Math.max(this.shake, duration);
    this.shakeStrength = Math.max(this.shakeStrength, strength);
  }

  update(dt) {
    if (this.alive > 0) {
      for (let i = 0; i < MAX; i++) {
        if (this.life[i] <= 0) continue;
        this.life[i] -= dt;
        if (this.life[i] <= 0) { this.positions[i * 3 + 1] = HIDDEN_Y; this.alive--; continue; }
        this.velocities[i * 3 + 1] -= 2.4 * dt;
        this.positions[i * 3] += this.velocities[i * 3] * dt;
        this.positions[i * 3 + 1] = Math.max(0, this.positions[i * 3 + 1] + this.velocities[i * 3 + 1] * dt);
        this.positions[i * 3 + 2] += this.velocities[i * 3 + 2] * dt;
      }
      this.positionAttribute.needsUpdate = true;
    }
    const castle = this.game.castle?.mesh;
    if (!castle) return;
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      const k = this.shakeStrength * (this.shake > 0 ? 1 : 0);
      castle.position.set((Math.random() - .5) * 2 * k, 0, (Math.random() - .5) * 2 * k);
      if (this.shake === 0) this.shakeStrength = 0;
    } else if (castle.position.x !== 0 || castle.position.z !== 0) castle.position.set(0, 0, 0);
  }

  reset() {
    if (!this.positions) return;
    this.life.fill(0);
    for (let i = 0; i < MAX; i++) this.positions[i * 3 + 1] = HIDDEN_Y;
    this.positionAttribute.needsUpdate = true;
    this.alive = 0;
    this.shake = 0;
    this.shakeStrength = 0;
    this.game.castle?.mesh?.position.set(0, 0, 0);
  }

  cleanup() {
    if (!this.points) return;
    this.game.scene.remove(this.points);
    this.geometry.dispose();
    this.material.dispose();
    this.points = null;
    this.positions = null;
  }
}
