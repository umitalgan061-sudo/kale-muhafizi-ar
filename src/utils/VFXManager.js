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
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.5 + Math.random() * 1.5;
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
      lifetime: lifetime,
      initialLifetime: lifetime,
      velocity: new THREE.Vector3(
        (Math.random() - 0.5) * 2,
        0.5 + Math.random(),
        (Math.random() - 0.5) * 2
      ),
      startTime: performance.now()
    };
    this.scene.add(points);
    this.effects.set(points.uuid, points);
  }

  update(dt) {
    const now = performance.now();
    for (const [uuid, points] of this.effects.entries()) {
      const elapsed = now - points.userData.startTime;
      const lifeRatio = 1.0 - (elapsed / points.userData.lifetime);

      if (lifeRatio <= 0) {
        this.scene.remove(points);
        this.effects.delete(uuid);
        continue;
      }

      // Simple gravity/drag simulation
      points.position.add(points.userData.velocity.clone().multiplyScalar(dt));
      points.userData.velocity.y -= dt * 9.8 * 0.1; // Reduced gravity for game feel
      points.material.opacity = lifeRatio;
      points.material.size = 0.1 * lifeRatio;
    }
  }
}