import * as THREE from 'three';

export class VFXManager {
  constructor(scene) {
    this.scene = scene;
    this.effects = new Map();
    this.particleGeometry = new THREE.BufferGeometry();
    this.particleMaterial = new THREE.PointsMaterial({ size: 0.1, transparent: true, opacity: 1 });
  }

  createParticleSystem(position, color, count, lifetime = 2.0) {
    const geometry = this.particleGeometry.clone();
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = position.x + (Math.random()-0.5)*0.1;
      positions[i * 3 + 1] = position.y + (Math.random()-0.5)*0.1;
      positions[i * 3 + 2] = position.z + (Math.random()-0.5)*0.1;
    }
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = this.particleMaterial.clone();
    material.color = color;
    material.size = 0.1 + Math.random() * 0.1;
    const points = new THREE.Points(geometry, material);
    points.position.copy(position);
    points.userData = {
      lifetime,
      startTime: performance.now(),
      velocity: new THREE.Vector3((Math.random()-0.5)*2, 0.5+Math.random(), (Math.random()-0.5)*2)
    };
    this.scene.add(points);
    this.effects.set(points.uuid, points);
  }

  update(dt) {
    const now = performance.now();
    for (const [uuid, points] of this.effects.entries()) {
      const lifeRatio = 1.0 - ((now - points.userData.startTime) / points.userData.lifetime);
      if (lifeRatio <= 0) {
        this.scene.remove(points);
        this.effects.delete(uuid);
        continue;
      }
      points.position.add(points.userData.velocity.clone().multiplyScalar(dt));
      points.userData.velocity.y -= dt * 0.98;
      points.material.opacity = lifeRatio;
      points.material.size = 0.1 * lifeRatio;
    }
  }

  cleanup() {
    for (const [uuid, points] of this.effects.entries()) {
      this.scene.remove(points);
    }
    this.effects.clear();
  }
}
