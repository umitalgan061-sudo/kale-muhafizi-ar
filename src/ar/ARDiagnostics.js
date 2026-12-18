import { gameSpatialState } from './SpatialState.js';
// Local, bounded telemetry. Residual is a fit error in the worker image,
// not absolute world-space error. A support fraction is not a probability.
export class TrackingMetrics {
  constructor() { this.resetTracking(); }
  resetTracking() {
    this.features = null; this.sample = null; this.losses = 0; this.keyframes = 0;
    this.latencies = [];
    this.lostAt = null; this.reacquiredMs = null; this.locked = false;
  }
  registered(data) { this.features = data.features ?? null; }
  lost(now) {
    this.sample = null;
    if (!this.locked) return;
    this.locked = false; this.losses++; this.lostAt = now;
  }
  verified(data, now, latency, stable) {
    this.features = data.features ?? this.features;
    this.keyframes = data.keyframes ?? this.keyframes;
    if (Number.isFinite(latency)) { this.latencies.push(latency); if (this.latencies.length>120) this.latencies.shift(); }
    this.sample = { matches: data.matches ?? null, candidates: data.candidates ?? null,
      support: data.support ?? null, residualPx: data.residualPx ?? null, inlierRatio: data.inlierRatio ?? null,
      workerMs: data.workerMs ?? null, latency, mapCoverage:data.mapCoverage??null,verifiedTiles:data.verifiedTiles??null,agreementPx:data.agreementPx??null };
    if (stable) {
      if (this.lostAt !== null) { this.reacquiredMs = now - this.lostAt; this.lostAt = null; }
      this.locked = true;
    }
  }
}
const n = (v, digits = 1) => Number.isFinite(v) ? v.toFixed(digits) : '—';
export class ARDiagnostics extends TrackingMetrics {
  constructor(game) {
    super(); this.game = game; this.enabled = false; this.lastDraw = -Infinity;
    this.last = null; this.frameMs = null;
    this.panel = document.getElementById('ar-diagnostics');
    this.xr = 'bilinmiyor';
    if (typeof navigator.xr?.isSessionSupported === 'function') {
      Promise.resolve().then(() => navigator.xr.isSessionSupported('immersive-ar'))
        .then(supported => { this.xr = supported ? 'destekleniyor' : 'yok'; })
        .catch(() => { this.xr = 'sorgulanamadı'; });
    } else this.xr = 'yok';
  }
  toggle() {
    this.enabled = !this.enabled;
    for (const id of ['diagnostic-menu', 'diagnostic-pause']) {
      const b = document.getElementById(id);
      b.textContent = 'AR tanılama ' + (this.enabled ? 'açık' : 'kapalı');
      b.setAttribute('aria-pressed', String(this.enabled));
    }
    if (!this.enabled) this.panel.hidden = true;
    this.lastDraw = -Infinity;
  }
  frame(now) {
    if (this.last !== null && now > this.last && now - this.last < 1000) {
      const dt = now - this.last;
      this.frameMs = this.frameMs === null ? dt : this.frameMs * .9 + dt * .1;
    } else this.frameMs = null;
    this.last = now;
    const g = this.game;
    const visible = this.enabled && ['camera','xr'].includes(g.mode) &&
      ['playing', 'framing', 'locating', 'calibrating','xr-placing','xr-lost'].includes(g.gameState);
    this.panel.hidden = !visible;
    if (!visible || now - this.lastDraw < 500) return;
    this.lastDraw = now;
    const s = this.sample ?? {}, v = g.arManager.videoElement;
    this.panel.textContent = [
      (g.mode==='xr'?(g.xrWorld.native?g.xrWorld.label:'WebXR')+' · '+g.xrWorld.status:'OpenCV') + ' · ' + g.gameState,
      'WebXR: ' + this.xr,
      'Spatial: '+gameSpatialState(g).status+' · '+(gameSpatialState(g).metric?'metrik XR':'metrik ölçüm yok'),
      ...(g.mode==='camera'?['Yüzey eşleşmesi: '+(g.tableLock?.mapTracked?'doğrulandı':'bekliyor')+' · Görüntüleme: '+(g.tableLock?.projectionValid?'uygun':'bekliyor')]:[]),
      ...(g.mode==='xr'?['Düzlem: '+g.xrWorld.planeStatus+' · Dünya: '+(g.xrWorld.worldReady?'izleniyor':'bekliyor')+' · Kale: '+(g.xrWorld.castleVisible?'kadrajda':'dışarıda')+' · Anchor sapması: '+n(g.xrWorld.anchorShift==null?null:g.xrWorld.anchorShift*100,1)+' cm · '+n(g.xrWorld.anchorAngle,1)+'°']:[]),
      ...(g.mode==='xr'&&g.xrWorld.physicalSize?['XR alan: '+n(g.xrWorld.physicalSize.width*100,0)+'×'+n(g.xrWorld.physicalSize.depth*100,0)+' cm']:[]),
      ...(g.xrWorld?.native&&g.xrWorld.frameAges?.length?['Native paket yaşı (p95): '+n([...g.xrWorld.frameAges].sort((a,b)=>a-b)[Math.ceil(g.xrWorld.frameAges.length*.95)-1],1)+' ms · kamera-render gecikmesi değil']:[]),
      ...(g.xrWorld?.native?['Native derinlik: '+(g.xrWorld.depth?.active?'aktif':g.xrWorld.depthSupported?'destek var, kapalı/bekliyor':'destek yok')]:[]),
      'RAF: ' + n(this.frameMs ? 1000 / this.frameMs : null, 0) + ' FPS · ' + n(this.frameMs) + ' ms',
      'Kamera: ' + (v.videoWidth ? v.videoWidth + '×' + v.videoHeight : '—'),
      'Referans: ' + n(this.features,0) + ' nokta',
      'Doğrulanan: ' + n(s.matches,0) + '/' + n(s.candidates,0),
      'Görsel destek: ' + n(s.support == null ? null : s.support * 100,0) + '%',
      'Geometrik uyum: ' + n(s.inlierRatio == null ? null : s.inlierRatio * 100,0) + '% · Ek referans: ' + this.keyframes,
      ...(s.mapCoverage!=null?['Referans örnek kapsamı: '+n(s.mapCoverage*100,0)+'% · Bağımsız uyum: '+n(s.verifiedTiles,0)+' bölge · '+n(s.agreementPx,2)+' px']:[]),
      'Uyum hatası: ' + n(s.residualPx,2) + ' işçi px',
      'İşçi: ' + n(s.workerMs) + ' ms · gidiş/dönüş: ' + n(s.latency) + ' ms',
      'Gecikme ort./maks. (120): ' + n(this.latencies.length ? this.latencies.reduce((a,b)=>a+b,0)/this.latencies.length : null) + '/' + n(this.latencies.length ? Math.max(...this.latencies) : null) + ' ms',
      'Kayıp: ' + this.losses + ' · dönüş: ' + n(this.reacquiredMs) + ' ms',
      'Render: '+g.renderer.info.render.calls+' çağrı · '+g.renderer.info.render.triangles+' üçgen · '+g.renderer.info.memory.textures+' doku',
      'Mermi: ' + (g.projectiles?.active.length ?? 0) + ' · Birlik: ' + (g.enemyManager?.enemies.length ?? 0) + ' · Fizik: ' + (g.physicsWorld?.bodies.size ?? 0)
    ].join('\n');
  }
}
