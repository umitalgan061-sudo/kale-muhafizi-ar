import { inFrame } from '../ui/TableGuide.js';
const el = (id) => document.getElementById(id);
const TIMEOUT = 950;

// Keep at most one camera frame in flight. No reference image leaves this tab.
export class TableLock {
  constructor(game) {
    this.game = game;
    this.canvas = el('snapshot');
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true, alpha: false });
    this.epoch = 0;
  }
  begin() {
    this.clear();
    if (this.worker) return;
    try {
      const worker = (this.worker = new Worker(new URL('table-worker.js', document.baseURI)));
      worker.onerror = () => {
        if (this.worker === worker) this.fail();
      };
      worker.onmessage = ({ data }) => {
        if (this.worker !== worker) return;
        if (data.type === 'ready') {
          clearTimeout(this.timer);
          this.ready = true;
          if (this.pending) this.send(this.pending);
          return;
        }
        if (data.epoch !== undefined && data.epoch !== this.epoch) return;
        this.busy = false;
        if (data.type === 'error') {
          this.fail();
          return;
        }
        this.receive(data);
      };
      const runtime = import.meta.env.DEV
        ? 'node_modules/@techstark/opencv-js/dist/opencv.js'
        : 'opencv-4.12.js';
      worker.postMessage({ runtime: new URL(runtime, document.baseURI).href });
      this.timer = setTimeout(() => this.fail(), 45000);
    } catch {
      this.fail();
    }
  }
  clear() {
    this.epoch++;
    this.pending = null;
    this.active = this.busy = false;
    this.lastTime = -1;
    this.lastSent = this.confirmed = this.streak = 0;
    this.canvas.hidden = true;
    this.canvas.width = 1;
    this.canvas.height = 1;
    if (this.ready) this.worker.postMessage({ reset: true });
  }
  dispose() {
    clearTimeout(this.timer);
    this.worker?.terminate();
    this.worker = null;
    this.ready = false;
    this.clear();
  }
  fail() {
    this.dispose();
    this.game.lockLost(true);
  }
  capture() {
    const video = this.game.arManager.videoElement;
    if (!video.videoWidth || !video.videoHeight || video.readyState < 2) return false;
    const scale = 640 / Math.max(innerWidth, innerHeight);
    const w = Math.round(innerWidth * scale),
      h = Math.round(innerHeight * scale);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    const s = Math.max(w / video.videoWidth, h / video.videoHeight);
    const dw = video.videoWidth * s,
      dh = video.videoHeight * s;
    this.ctx.drawImage(video, (w - dw) / 2, (h - dh) / 2, dw, dh);
    return true;
  }
  freeze() {
    try {
      if (!this.capture()) return false;
      this.canvas.hidden = false;
      return true;
    } catch {
      this.fail();
      return false;
    }
  }
  register(points) {
    this.canvas.hidden = true;
    this.pending = points;
    this.game.gameState = 'locating';
    el('tracking-message').textContent = 'Masa ayrıntıları eşleştiriliyor…';
    if (this.ready) this.send(points);
  }
  send(points) {
    try {
      const { width, height } = this.canvas;
      const rgba = this.ctx.getImageData(0, 0, width, height).data.buffer;
      this.busy = true;
      this.pending = null;
      this.lastSent = performance.now();
      this.worker.postMessage({ width, height, rgba, points, epoch: this.epoch }, [rgba]);
    } catch {
      this.fail();
    }
  }
  receive(data) {
    const g = this.game;
    if (data.type === 'weak') {
      g.beginCalibration(g.restoring);
      el('calibration-instruction').textContent = 'Yüzey çok düz. Desenli bir alan seç.';
      return;
    }
    if (data.type === 'registered') {
      this.active = true;
      this.lastSent = 0;
      el('tracking-message').textContent = 'Masayı kamerada tut.';
      return;
    }
    if (!this.active || !['playing', 'framing', 'locating'].includes(g.gameState) || document.hidden)
      return;
    if (
      data.type !== 'pose' ||
      performance.now() - this.lastSent > TIMEOUT ||
      !g.surfaceTracker.updatePose(data.points, this.streak > 0)
    ) {
      this.streak = 0;
      if (g.gameState !== 'locating') g.lockLost();
      else el('tracking-message').textContent = 'Aynı masayı yeniden kadraja al.';
      return;
    }
    this.confirmed = performance.now();
    this.streak++;
    if (!inFrame(g.surfaceTracker.trackingCenter, g.gameState === 'framing')) {
      if (g.gameState === 'locating' && (!g.restoring || this.streak < 2))
        el('tracking-message').textContent = 'Masa bulundu. Merkezi kadraja al.';
      else g.guideToCastle();
    } else if (this.streak >= 2 && g.gameState !== 'playing') g.lockFound();
  }
  reacquire() {
    this.streak = 0;
    this.confirmed = 0;
    this.lastTime = -1;
    this.lastSent = 0;
    this.epoch++;
    this.busy = false;
  }
  update(now) {
    if (this.busy && performance.now() - this.lastSent > 6000) {
      this.fail();
      return;
    }
    if (!this.active) return;
    const g = this.game,
      video = g.arManager.videoElement;
    if (
      g.gameState !== 'locating' &&
      (now - this.confirmed > TIMEOUT || video.paused || video.readyState < 2)
    ) {
      this.reacquire();
      g.lockLost();
    }
    if (
      this.busy ||
      now - this.lastSent < (g.gameState === 'locating' ? 105 : 45) ||
      video.paused ||
      video.currentTime === this.lastTime
    )
      return;
    try {
      if (!this.capture()) return;
      this.lastTime = video.currentTime;
      this.send();
    } catch {
      this.fail();
    }
  }
}
