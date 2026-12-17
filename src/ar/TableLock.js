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
    this.busy = false;
    this.inFlightEpoch = null;
    this.inFlightAt = 0;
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
        this.handleMessage(data);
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
  // Invalidating a pose must not release the worker's actual in-flight slot.
  // Otherwise repeated resize/reacquire events queue frames and increase latency.
  handleMessage(data) {
    if (data.type === 'ready') {
      clearTimeout(this.timer);
      this.ready = true;
      this.flushRegistration();
      return;
    }
    if (!this.busy || data.epoch !== this.inFlightEpoch) return;
    this.busy = false;
    this.inFlightEpoch = null;
    this.scanCommand=null;
    if (data.epoch === this.epoch) {
      if (data.type === 'error') {
        this.fail();
        return;
      }
      this.receive(data);
    }
    this.flushRegistration();
  }
  flushRegistration() {
    if (this.ready && !this.busy && this.pending) this.send(this.pending);
    else if(this.ready&&!this.busy&&this.scanPending)this.sendScan();
  }
  clear() {
    this.epoch++;
    this.pending = null;
    this.scanPending=null;this.scanning=false;this.scanCount=0;this.scanTiles=0;this.scanCommand=null;this.scanCandidate=[];
    this.active = false;
    this.game?.diagnostics?.resetTracking();
    this.lastTime = -1;
    this.lastSent = this.confirmed = this.streak = 0;
    this.mapStreak=0;this.mapTracked=false;this.projectionValid=false;this.everTracked=false;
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
    this.busy = false;
    this.inFlightEpoch = null;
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
  beginScan(){this.begin();this.scanning=true;}
  scanTap(point){
    if(!this.scanning||this.scanPending||['tap','start','auto'].includes(this.scanCommand))return false;
    return this.queueScan({action:this.scanCount?'tap':'start',point});
  }
  scanAccept(){
    if(!this.scanning||this.scanCount||this.scanPending||this.scanCandidate.length!==4||['tap','start','auto'].includes(this.scanCommand))return false;
    return this.queueScan({action:'auto',candidate:this.scanCandidate});
  }
  scanUndo(){
    if(!this.scanning||this.scanPending||!this.scanCount||['tap','start','auto'].includes(this.scanCommand))return false;
    return this.queueScan({action:'undo'});
  }
  queueScan(scan){
    try{
      if(!this.capture())return false;
      const {width,height}=this.canvas,rgba=this.ctx.getImageData(0,0,width,height).data.buffer;
      this.scanPending={width,height,rgba,scan,epoch:this.epoch};
      this.flushRegistration();return true;
    }catch{this.fail();return false;}
  }
  sendScan(){
    if(!this.ready||this.busy||!this.scanPending)return;
    const packet=this.scanPending;this.scanPending=null;
    this.scanCommand=packet.scan.action;
    this.busy=true;this.inFlightEpoch=packet.epoch;
    this.lastSent=this.inFlightAt=performance.now();
    this.worker.postMessage(packet,[packet.rgba]);
  }
  refreshScan(){this.lastTime=-1;if(!this.busy)this.lastSent=0;}
  updateScan(now){
    if(this.busy&&performance.now()-this.inFlightAt>6000){this.fail();return;}
    if(!this.scanning||!this.ready||this.busy||this.scanPending||now-this.lastSent<(this.scanCount?135:500))return;
    const v=this.game.arManager.videoElement;
    if(v.paused||v.currentTime===this.lastTime)return;
    this.lastTime=v.currentTime;this.queueScan({action:this.scanCount?'observe':'preview'});
  }
  register(points) {
    this.canvas.hidden = true;
    this.pending = points;
    this.game.gameState = 'locating';
    el('tracking-message').textContent = 'Masa ayrıntıları eşleştiriliyor…';
    this.flushRegistration();
  }
  send(points) {
    if (this.busy || !this.ready) return;
    try {
      const { width, height } = this.canvas;
      const rgba = this.ctx.getImageData(0, 0, width, height).data.buffer;
      this.busy = true;
      this.pending = null;
      this.lastSent = this.inFlightAt = performance.now();
      this.inFlightEpoch = this.epoch;
      this.worker.postMessage({ width, height, rgba, points, epoch: this.epoch }, [rgba]);
    } catch {
      this.fail();
    }
  }
  receive(data) {
    const g = this.game;
    if(data.type==='scan'||data.type==='scan-complete'){
      if(!this.scanning||g.gameState!=='calibrating')return;
      this.scanCount=data.count;this.scanTiles=data.tiles;this.scanCandidate=data.candidate??[];
      const ratio=innerWidth/innerHeight,frameRatio=data.width/data.height;
      const staleViewport=Number.isFinite(frameRatio)&&Math.abs(frameRatio/ratio-1)>.04;
      g.showScan(staleViewport?{...data,corners:[],candidate:[]}:data);
      if(data.type==='scan-complete'){
        this.scanning=false;this.active=true;this.lastSent=0;this.streak=0;
        g.gameState='locating';el('tracking-message').textContent='Taranan alan doğrulanıyor…';
      }
      return;
    }
    if (data.type === 'weak') {
      g.beginCalibration(g.restoring);
      el('calibration-instruction').textContent = 'Yüzey çok düz. Desenli bir alan seç.';
      return;
    }
    if (data.type === 'registered') {
      g.diagnostics?.registered(data);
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
      !Array.isArray(data.points) ||
      data.points.length !== 4 ||
      data.points.some(p=>!Number.isFinite(p?.x)||!Number.isFinite(p?.y))
    ) {
      this.streak = this.mapStreak = 0;this.mapTracked=this.projectionValid=false;
      g.diagnostics?.lost(performance.now());
      if (g.gameState !== 'locating') g.lockLost();
      else el('tracking-message').textContent = 'Aynı masayı yeniden kadraja al.';
      return;
    }
    this.confirmed = performance.now();
    this.mapStreak=(this.mapStreak??0)+1;this.mapTracked=this.mapStreak>=2;if(this.mapTracked)this.everTracked=true;
    this.projectionValid=g.surfaceTracker.updatePose(data.points,this.streak>0);
    g.diagnostics?.verified(data,this.confirmed,this.confirmed-this.inFlightAt,this.mapTracked);
    // A verified image match may still be unrenderable (e.g. part of the
    // arena behind the camera). Do not discard the map or resume gameplay.
    if(!this.projectionValid){
      this.streak=0;
      if(g.gameState!=='locating')g.lockLost();
      el('tracking-message').textContent='Masa haritası izleniyor. Kaleyi kadraja al.';
      return;
    }
    this.streak++;
    if (!g.surfaceTracker.trackingCenter || !inFrame(g.surfaceTracker.trackingCenter, g.gameState === 'framing')) {
      if (g.gameState === 'locating' && (!g.restoring || this.streak < 2))
        el('tracking-message').textContent = 'Masa bulundu. Merkezi kadraja al.';
      else g.guideToCastle();
    } else if (this.streak >= 2 && g.gameState !== 'playing') g.lockFound();
  }
  reacquire() {
    this.streak = this.mapStreak = 0;
    this.mapTracked=this.projectionValid=false;
    this.confirmed = 0;
    this.lastTime = -1;
    this.lastSent = 0;
    this.epoch++;
  }
  update(now) {
    if (this.busy && performance.now() - this.inFlightAt > 6000) {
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
      g.diagnostics?.lost(now);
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
