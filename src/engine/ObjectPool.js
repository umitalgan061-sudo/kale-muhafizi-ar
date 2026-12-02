/**
 * Object pooling system to reduce GC pressure during gameplay.
 * Pre-allocates objects and reuses them instead of creating/destroying.
 */
export class ObjectPool {
  constructor(factory, resetFn, initialSize = 10, maxSize = 100) {
    this.factory = factory;
    this.resetFn = resetFn;
    this.maxSize = maxSize;
    this.available = [];
    this.inUse = new Set();
    this.stats = { created: 0, reused: 0, peak: 0 };

    // Pre-warm the pool
    for (let i = 0; i < initialSize; i++) {
      this.available.push(this.create());
    }
  }

  create() {
    const obj = this.factory();
    this.stats.created++;
    return obj;
  }

  /** Acquire an object from the pool. */
  acquire() {
    let obj;
    if (this.available.length > 0) {
      obj = this.available.pop();
      this.stats.reused++;
    } else if (this.inUse.size < this.maxSize) {
      obj = this.create();
    } else {
      // Pool exhausted, create temporary (will be discarded)
      obj = this.create();
      obj._overflow = true;
    }
    this.inUse.add(obj);
    this.stats.peak = Math.max(this.stats.peak, this.inUse.size);
    return obj;
  }

  /** Release an object back to the pool. */
  release(obj) {
    if (!this.inUse.has(obj)) return;
    this.inUse.delete(obj);
    if (obj._overflow) return; // Don't pool overflow objects

    if (this.resetFn) this.resetFn(obj);
    if (this.available.length < this.maxSize) {
      this.available.push(obj);
    }
  }

  /** Release all in-use objects. */
  releaseAll() {
    for (const obj of this.inUse) {
      if (this.resetFn) this.resetFn(obj);
      if (!obj._overflow && this.available.length < this.maxSize) {
        this.available.push(obj);
      }
    }
    this.inUse.clear();
  }

  /** Get pool statistics. */
  getStats() {
    return {
      ...this.stats,
      available: this.available.length,
      inUse: this.inUse.size,
      total: this.available.length + this.inUse.size,
    };
  }

  /** Clear the pool completely. */
  clear() {
    this.available = [];
    this.inUse.clear();
  }
}

/**
 * Specialized pools for common game objects.
 */

// Vector3 pool for temporary calculations
const VECTOR_POOL_SIZE = 50;
export const vectorPool = new ObjectPool(
  () => ({ x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } }),
  (v) => { v.x = 0; v.y = 0; v.z = 0; },
  VECTOR_POOL_SIZE,
  VECTOR_POOL_SIZE * 2
);

// Damage number pool for floating combat text
const DAMAGE_POOL_SIZE = 30;
export const damageNumberPool = new ObjectPool(
  () => ({ value: 0, x: 0, y: 0, life: 1, color: '#fff' }),
  (d) => { d.value = 0; d.life = 1; d.color = '#fff'; },
  DAMAGE_POOL_SIZE,
  DAMAGE_POOL_SIZE * 2
);

// Particle pool for visual effects
const PARTICLE_POOL_SIZE = 200;
export const particlePool = new ObjectPool(
  () => ({
    position: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
    velocity: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
    life: 0,
    maxLife: 1,
    size: 1,
    color: 0xffffff,
    gravity: 0,
  }),
  (p) => {
    p.life = 0;
    p.velocity.set(0, 0, 0);
    p.size = 1;
    p.gravity = 0;
  },
  PARTICLE_POOL_SIZE,
  PARTICLE_POOL_SIZE * 2
);