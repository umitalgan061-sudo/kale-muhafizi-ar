import * as THREE from 'three';

const types = {
  arrow: { speed: 1.45, arc: .055, color: 0xf0d49c },
  fire: { speed: .85, arc: .04, color: 0xff652f },
  ice: { speed: 1.05, arc: .03, color: 0x8eeaff },
  arcane: { speed: .95, arc: .06, color: 0xd8a0ff },
};
const MAX = 32;
// Finite table-space flight with a fixed castle impact target. The existing
// castle shield/damage path owns damage reduction. No wall-clock timers.
export class ProjectileManager {
  constructor(game) {
    this.game = game; this.active = []; this.pool = {};
    this.geometry = new THREE.SphereGeometry(.022, 8, 6);
    this.arrowGeometry = new THREE.ConeGeometry(.012, .095, 5);
    this.materials = Object.fromEntries(Object.entries(types).map(([key, t]) =>
      [key, new THREE.MeshBasicMaterial({color: t.color})]));
  }
  launch(kind, origin, damage) {
    if (!types[kind] || this.active.length >= MAX || this.game.gameState !== 'playing') return false;
    if (![origin?.x, origin?.y, origin?.z, damage].every(Number.isFinite) || damage <= 0) return false;
    const type = types[kind], start = new THREE.Vector3(origin.x, Math.max(0,origin.y) + .13, origin.z);
    const target = new THREE.Vector3(0,.12,0);
    const mesh = (this.pool[kind] ??= []).pop() ??
      new THREE.Mesh(kind === 'arrow' ? this.arrowGeometry : this.geometry, this.materials[kind]);
    mesh.position.copy(start); mesh.visible = true;
    this.game.scene.add(mesh);
    this.active.push({kind, type, start, target, damage, mesh, age: 0,
      duration: Math.max(.12, start.distanceTo(target) / type.speed)});
    return true;
  }
  update(dt) {
    if (this.game.gameState !== 'playing' || !Number.isFinite(dt) || dt <= 0) return;
    for (let i = this.active.length - 1; i >= 0; i--) {
      const p = this.active[i]; p.age += dt;
      const t = Math.min(1,p.age / p.duration);
      const previous = p.mesh.position.clone();
      p.mesh.position.lerpVectors(p.start,p.target,t);
      p.mesh.position.y += Math.sin(t * Math.PI) * p.type.arc;
      if (p.kind === 'arrow') {
        const direction = p.mesh.position.clone().sub(previous);
        if (direction.lengthSq() > 1e-10) p.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),direction.normalize());
      }
      if (t === 1) {
        this.recycle(i);
        this.game.damageCastle(p.damage);
        this.game.audioManager.playCastleHit();
        this.game.vfx?.burst(p.target,p.type.color,8,.55);
        if (this.game.gameState !== 'playing') break;
      }
    }
  }
  recycle(i) {
    const [p] = this.active.splice(i,1);
    this.game.scene.remove(p.mesh); p.mesh.visible = false;
    (this.pool[p.kind] ??= []).push(p.mesh);
  }
  reset() { while (this.active.length) this.recycle(this.active.length - 1); }
  cleanup() {
    this.reset(); this.pool = {};
    this.geometry.dispose(); this.arrowGeometry.dispose();
    Object.values(this.materials).forEach(m=>m.dispose());
  }
}
