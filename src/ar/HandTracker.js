// MediaPipe Hands publishes a classic browser runtime. Load it without
// bundler-dependent CommonJS named-export inference.
let runtimePromise;
function loadHandsRuntime(base) {
  if (runtimePromise) return runtimePromise;
  runtimePromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL(base + 'hands.js', document.baseURI).href;
    script.async = true;
    let timer;
    const finish = (error) => {
      clearTimeout(timer);
      script.onload = null;
      script.onerror = null;
      if (error) {
        script.remove();
        reject(error);
      } else if (typeof globalThis.Hands === 'function') resolve(globalThis.Hands);
      else {
        script.remove();
        reject(Error('MediaPipe Hands constructor missing'));
      }
    };
    script.onload = () => finish();
    script.onerror = () => finish(Error('Local MediaPipe runtime load failed'));
    timer = setTimeout(() => finish(Error('Local MediaPipe runtime load timeout')), 15000);
    document.head.append(script);
  }).catch((error) => {
    runtimePromise = undefined;
    throw error;
  });
  return runtimePromise;
}
export class HandTracker {
  constructor(game) {
    this.game = game;
    this.samples = new Map();
    this.tracking = false;
    this.busy = false;
    this.generation = 0;
    this.lastFrame = 0;
    this.completedFrames = 0;
    this.nextInference = 0;
    this.lastError = null;
    this.inFlightGeneration = null;
  }
  async init() {
    const base = import.meta.env.DEV ? '/node_modules/@mediapipe/hands/' : 'mediapipe-hands/';
    const Hands = await loadHandsRuntime(base);
    this.hands = new Hands({
      locateFile: (file) => {
        const url = new URL(base + file, document.baseURI);
        if (!import.meta.env.DEV && location.protocol === 'https:' && url.protocol !== 'https:')
          url.protocol = 'https:';
        return url.href;
      },
    });
    this.hands.setOptions({
      maxNumHands: 2,
      modelComplexity: 0,
      minDetectionConfidence: 0.65,
      minTrackingConfidence: 0.65,
      selfieMode: false,
    });
    this.hands.onResults((r) => this.onResults(r));
    await this.hands.initialize();
  }
  startTracking(video) {
    this.video = video;
    this.tracking = true;
    this.generation++;
    this.lastFrame = 0;
    this.completedFrames = 0;
    this.lastError = null;
    this.samples.clear();
  }
  stopTracking() {
    this.tracking = false;
    this.generation++;
    this.samples.clear();
    document.getElementById('hands').replaceChildren();
  }
  onResults(results) {
    if (!this.tracking || this.inFlightGeneration !== this.generation) return;
    const now = performance.now(),
      seen = new Set();
    const markers = document.getElementById('hands');
    const visible = [];
    (results.multiHandLandmarks ?? []).forEach((p, i) => {
      const id = results.multiHandedness?.[i]?.label ?? String(i);
      seen.add(id);
      const aspect = this.video.videoWidth / this.video.videoHeight;
      const distance = (a, b) => Math.hypot((p[a].x - p[b].x) * aspect, p[a].y - p[b].y);
      const ratio = distance(4, 8) / Math.max(0.025, distance(0, 9));
      const screen = this.game.arManager.screenPoint((p[4].x + p[8].x) / 2, (p[4].y + p[8].y) / 2);
      const world = screen && this.game.surfaceTracker.screenToTableWorld(screen.x, screen.y);
      if (!world) {
        this.samples.delete(id);
        return;
      }
      const old = this.samples.get(id),
        dt = old ? Math.max(0.02, (now - old.at) / 1000) : 0.04;
      if (old) world.lerp(old.position, 0.3);
      const velocity = old
        ? world.clone().sub(old.position).divideScalar(dt).clampLength(0, 4)
        : world.clone().set(0, 0, 0);
      const pinch = old?.pinch ? ratio < 0.42 : ratio < 0.26;
      const open = [8, 12, 16, 20].every(
        (tip, j) => distance(0, tip) > distance(0, [6, 10, 14, 18][j]) * 1.12,
      );
      this.samples.set(id, { id, position: world, velocity, pinch, open, at: now });
      const cursor = markers.children[visible.length] ?? document.createElement('i');
      cursor.className = pinch ? 'pinch' : '';
      cursor.style.transform = 'translate(' + screen.x + 'px,' + screen.y + 'px)';
      visible.push(cursor);
    });
    if (markers.children.length !== visible.length) markers.replaceChildren(...visible);
    for (const id of this.samples.keys()) if (!seen.has(id)) this.samples.delete(id);
  }
  update() {
    const now = performance.now();
    if (
      !this.tracking ||
      this.busy ||
      now < this.nextInference ||
      now - this.lastFrame < 75 ||
      !this.video ||
      !this.video.videoWidth
    )
      return;
    this.lastFrame = now;
    this.busy = true;
    const generation = this.generation;
    this.inFlightGeneration = generation;
    Promise.resolve()
      .then(() => this.hands.send({ image: this.video }))
      .then(() => {
        if (generation === this.generation && this.tracking) this.completedFrames++;
      })
      .catch((error) => {
        if (generation === this.generation) {
          this.lastError = String(error?.name ?? 'Error');
          this.stopTracking();
          this.game.touchFallback();
        }
      })
      .finally(() => {
        // Leave rendering and table tracking a time slice even on a slow GPU.
        const cost = performance.now() - now;
        this.nextInference = performance.now() + Math.min(1200, cost > 110 ? 1.8 * cost : cost * 0.45);
        this.inFlightGeneration = null;
        this.busy = false;
      });
  }
  getSamples() {
    const now = performance.now();
    return [...this.samples.values()].filter((s) => now - s.at < 250);
  }
  cleanup() {
    this.stopTracking();
    this.hands?.close?.();
  }
}
