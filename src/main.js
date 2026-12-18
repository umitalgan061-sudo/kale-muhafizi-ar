import * as THREE from 'three';
import {createGraphicsRenderer} from './utils/GraphicsStartup.js';
import { Armory } from './ui/Armory.js';
import { GameEngine } from './engine/GameEngine.js';
import { TableGuide } from './ui/TableGuide.js';
import { TableLock } from './ar/TableLock.js';
import { ARManager } from './ar/ARManager.js';
import { XRWorldTracker } from './ar/XRWorldTracker.js';
import { NativeWorldTracker } from './ar/NativeWorldTracker.js';
import { HandTracker } from './ar/HandTracker.js';
import { SurfaceTracker, validQuad } from './ar/SurfaceTracker.js';
import { EnemyManager } from './game/EnemyManager.js';
import { Castle } from './game/Castle.js';
import { PhysicsWorld } from './physics/PhysicsWorld.js';
import { InputManager } from './input/InputManager.js';
import { UIManager } from './ui/UIManager.js';
import { AudioManager } from './audio/AudioManager.js';
import { VFXManager } from './utils/VFXManager.js';
import { ComboTracker, loadBest, saveBest } from './engine/rules.js';
import { Defense } from './engine/defense.js';
import { ARDiagnostics } from './ar/ARDiagnostics.js';
import { ProjectileManager } from './game/ProjectileManager.js';
import './ui/landscape.js';

const el = (id) => document.getElementById(id);
const corners = ['uzak sol', 'uzak sağ', 'yakın sağ', 'yakın sol'];

export class KaleMuhafiziAR {
  constructor() {
    this.gameState = 'loading';
    this.mode = 'camera';
    this.events = new AbortController();
    this.generation = 0;
    this.combo = new ComboTracker();
    this.best = loadBest();
    this.shield = false;
  }
  set gameState(value) {
    this.state = value;
    document.body.classList.toggle(
      'anchored',
      this.mode === 'camera' && ['playing', 'framing'].includes(value),
    );
    document.body.dataset.state = value;
  }
  get gameState() {
    return this.state;
  }
  async init() {
    try {
      const graphics = createGraphicsRenderer(options => new THREE.WebGLRenderer(options), {
        lowPower: new URLSearchParams(location.search).get('graphics') === 'low'
      });
      this.renderer = graphics.renderer;
      this.lowPowerGraphics = graphics.lowPower;
      this.renderer.setClearColor(0, 0);
      el('canvas-container').append(this.renderer.domElement);
      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(43, 1.25, 0.01, 30);
      this.camera.position.set(0, 2.08, 1.55);
      this.camera.lookAt(0, 0, 0);
      this.sizeCanvas();
      this.scene.add(new THREE.HemisphereLight(0xfff4ec, 0x617098, 1.8));
      const sun = new THREE.DirectionalLight(0xffe2b8, 2.1);
      sun.position.set(2, 4, 2);
      this.scene.add(sun);
      for (const [key, Manager] of Object.entries({
        arManager: ARManager,
        surfaceTracker: SurfaceTracker,
        physicsWorld: PhysicsWorld,
        castle: Castle,
        vfx: VFXManager,
        audioManager: AudioManager,
        uiManager: UIManager,
        enemyManager: EnemyManager,
        gameEngine: GameEngine,
        inputManager: InputManager,
      })) {
        this[key] = new Manager(this);
        await this[key].init();
      }
      this.diagnostics = new ARDiagnostics(this);
      this.projectiles = new ProjectileManager(this);
      this.tableLock = new TableLock(this);
      this.tableGuide = new TableGuide(this);
      this.armory = new Armory(this);
      this.handTracker = new HandTracker(this);
      this.xrWorld = typeof globalThis.KaleNative?.start==='function'?new NativeWorldTracker(this):new XRWorldTracker(this);
      if(this.xrWorld.native){globalThis.__kaleNativeFrame=p=>this.xrWorld.receive(p);el('xr-start').textContent=this.xrWorld.label+' ile oyna (deneysel)';el('camera-allow-btn').hidden=true;}
      this.setupEvents();
      void this.xrWorld.supported().then(ok=>{el('xr-start').hidden=!ok;});
      this.uiManager.updateBest(this.best);
      this.gameState = 'permission';
      this.raf = requestAnimationFrame((t) => this.animate(t));
    } catch (error) {
      console.error(error);
      this.showError(this.renderer ? 'Oyun kaynakları başlatılamadı. Yeniden dene.' : 'WebGL 2 başlatılamadı. Donanım hızlandırmayı kontrol et veya desteklenen güncel bir tarayıcı kullan.');
    }
  }
  sizeCanvas() {
    if (this.mode === 'camera'||(this.mode==='xr'&&this.xrWorld?.native)) {
      const s = Math.min(this.lowPowerGraphics?1:1.5, devicePixelRatio, (this.lowPowerGraphics?960:1440) / Math.max(innerWidth, innerHeight));
      this.renderer.setSize(Math.round(innerWidth * s), Math.round(innerHeight * s), false);
      const style = this.renderer.domElement.style;
      style.width = '100%';
      style.height = '100%';
      style.transform = '';
      return;
    }
    const width = this.lowPowerGraphics ? Math.min(900, Math.max(480, innerWidth)) : Math.min(1500, Math.max(720, innerWidth * devicePixelRatio * 1.3, innerHeight * 1.2));
    this.renderer.setSize(Math.round(width), Math.round(width / 1.25));
  }
  setupEvents() {
    const signal = this.events.signal;
    const bind = (id, fn) => el(id).addEventListener('click', fn, { signal });
    bind('camera-allow-btn', () => this.requestCamera());
    bind('xr-start',()=>this.requestXR());
    bind('xr-place',()=>this.xrWorld.requestPlacement());
    bind('xr-mode-toggle',()=>this.xrWorld.toggleCornerMode());
    bind('xr-undo',()=>this.xrWorld.undoCorner());
    bind('xr-exit',()=>this.returnToMenu());
    bind('xr-profiles',()=>this.xrWorld.manageProfiles?.());
    bind('xr-save-profile',()=>this.xrWorld.saveProfile?.());
    bind('xr-depth-toggle',()=>{const on=this.xrWorld.toggleDepth?.();el('xr-depth-toggle').textContent='Deneysel derinlik '+(on?'açık':'kapalı');el('xr-depth-toggle').setAttribute('aria-pressed',String(!!on));});
    bind('practice-btn', () => this.practice());
    bind('guide-btn', () => el('guide').showModal());
    for (const id of ['diagnostic-menu', 'diagnostic-pause'])
      bind(id, () => this.diagnostics.toggle());
    bind('restart-btn', () => this.startGame());
    bind('menu-btn', () => this.returnToMenu());
    bind('game-menu-btn', () => this.returnToMenu());
    bind('frame-pause', () => this.pause());
    bind('overview-toggle', () => {
      const guide = this.tableGuide;
      guide.enabled = !guide.enabled;
      el('overview-toggle').textContent = guide.enabled ? 'Mini harita açık' : 'Mini harita kapalı';
      el('overview-toggle').setAttribute('aria-pressed', String(guide.enabled));
    });
    bind('board-toggle', () => {
      this.castle.showBoard=!this.castle.showBoard;this.castle.refreshBoard();
      el('board-toggle').textContent=this.castle.showBoard?'AR zemin açık':'AR zemin kapalı';
      el('board-toggle').setAttribute('aria-pressed',String(this.castle.showBoard));
    });
    bind('calibration-accept',()=>{this.tableLock.scanAccept();});
    bind('calibration-legacy',()=>{this.legacyCalibration=!this.legacyCalibration;this.beginCalibration(this.restoring);});
    bind('calibration-undo', () => {
      if(!this.legacyCalibration){this.tableLock.scanUndo();return;}
      if (!this.corners.length) return;
      this.corners.pop();
      if (!this.corners.length) return this.beginCalibration(this.restoring);
      el('calibration-marks').lastElementChild.remove();
      this.showCorners();
    });
    bind('keep-playing', () => this.continueWithoutCamera());
    bind('pause-practice', () => this.continueWithoutCamera());
    bind('tracking-back', () => this.returnToMenu());
    bind('tracking-reset', () => this.beginCalibration(this.restoring));
    bind('calibration-reset', () => this.beginCalibration(this.restoring));
    bind('calibration-back', () => this.returnToMenu());
    bind('recalibrate-btn', () => this.beginCalibration(true));
    bind('pause-btn', () => this.pause());
    bind('wave-ready', () => this.gameEngine.ready());
    el('preparation-seconds').addEventListener('change', e => this.gameEngine.setPreparationSeconds(Number(e.target.value)), { signal });
    bind('resume-btn', () => this.resume());
    bind('endless', () => {
      if (this.gameState === 'victory') this.nextWave();
    });
    bind('blast', () => {
      if (!this.defense.cast(this))
        this.uiManager.showToast('Düşmanın masaya çıkmasını bekle.', 'info', 1200);
    });
    for (const id of ['sound', 'mute-btn'])
      bind(id, () => {
        this.audioManager.toggleMute();
        for (const key of ['sound', 'mute-btn'])
          el(key).textContent = this.audioManager.muted ? 'Ses kapalı' : 'Ses açık';
      });
    window.addEventListener(
      'pointerdown',
      (e) => {
        if (
          this.gameState !== 'calibrating' ||
          !e.isPrimary ||
          e.target.closest('button,a,#calibration-panel')
        )
          return;
        this.selectCorner(e.clientX / innerWidth, e.clientY / innerHeight);
      },
      { signal },
    );
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape') {
          if (['playing', 'framing'].includes(this.gameState)) this.pause();
          else if (this.gameState === 'paused') this.resume();
        }
      },
      { signal },
    );
    window.addEventListener('resize', () => this.onResize(), { signal });
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) {
          this.xrWorld?.suspendEvidence?.();
          this.pause();
        }
      },
      { signal },
    );
    window.addEventListener(
      'pagehide',
      (e) => {
        if (e.persisted) this.returnToMenu();
        else this.cleanup();
      },
      { signal },
    );
    this.renderer.domElement.addEventListener(
      'webglcontextlost',
      (event) => {
        event.preventDefault();
        this.returnToMenu();
        this.showError('Grafik bağlantısı kesildi. Güvenli yeniden deneme için oyun oturumu sonlandırıldı.');
      },
      { signal },
    );
  }
  async requestXR(){
    if(this.gameState!=='permission'||this.xrWorld.busy)return;
    const epoch=++this.generation;
    this.mode='xr';this.gameState='requesting';
    if(this.xrWorld.native)document.documentElement.classList.add('native-ar');
    this.tableLock.dispose();this.arManager.stop();this.handTracker.stopTracking();this.surfaceTracker.reset();
    this.audioManager.resumeAll();document.body.classList.add('xr-mode');
    el('camera-status').textContent=(this.xrWorld.native?this.xrWorld.label:'WebXR')+' oturumu açılıyor…';
    if(!await this.xrWorld.start(document.body,{corners:true})){
      if(epoch!==this.generation)return;
      this.returnToMenu();
      el('camera-status').textContent='WebXR açılamadı. Kamerayla oyna seçeneğini kullanabilirsin.';
    }
  }
  xrStatus(message,canPlace){
    el('xr-panel').hidden=!message;
    el('xr-message').textContent=message;
    el('xr-place').hidden=this.gameState!=='xr-placing';
    el('xr-place').disabled=!canPlace;
    const placing=this.gameState==='xr-placing'&&!this.xrWorld.placed&&!this.xrWorld.restoringMap;
    el('xr-profiles').hidden=!(placing&&this.xrWorld.platform==='arkit');
    el('xr-place').hidden=!placing;
    el('xr-place').textContent=this.xrWorld.cornerMode?'Köşeyi seç':'Bu noktaya kur';
    el('xr-mode-toggle').hidden=!placing;
    el('xr-mode-toggle').textContent=this.xrWorld.cornerMode?'Hızlı yerleştirme':'Dört köşe seç';
    el('xr-undo').hidden=!placing||!this.xrWorld.cornerMode||!this.xrWorld.corners.length;
  }
  xrEnded(){
    if(this.gameState==='disposed')return;
    this.renderer.xr.enabled=false;
    this.returnToMenu();
    el('camera-status').textContent='WebXR oturumu sona erdi. Yeniden yerleştirebilir veya kamera modunu kullanabilirsin.';
  }
  ensureRAF(){if(this.raf==null&&this.gameState!=='disposed')this.raf=requestAnimationFrame(t=>this.animate(t));}
  async requestCamera() {
    if (this.gameState !== 'permission' || this.xrWorld.busy) return;
    this.gameState = 'requesting';
    this.mode = 'camera';
    this.legacyCalibration=false;
    const epoch = ++this.generation;
    el('camera-allow-btn').disabled = true;
    el('camera-status').textContent = 'Kamera izni bekleniyor…';
    this.audioManager.resumeAll();
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw Error('Camera unavailable');
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      if (epoch !== this.generation) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.getVideoTracks()[0].addEventListener(
        'ended',
        () => {
          if (this.arManager.stream !== stream) return;
          this.returnToMenu();
          el('camera-status').textContent = 'Kamera bağlantısı kesildi. Yeniden açabilirsin.';
        },
        { once: true },
      );
      await this.arManager.setVideoStream(stream);
      if (epoch !== this.generation) return;
      this.beginCalibration(false);
      this.prepareHands();
    } catch (error) {
      if (epoch !== this.generation) return;
      this.returnToMenu();
      el('camera-status').textContent =
        error.name === 'NotAllowedError'
          ? 'Kamera izni verilmedi. Site ayarlarından izin ver veya kamerasız oyna.'
          : 'Kamera açılamadı. Başka bir uygulama kullanıyorsa kapat veya kamerasız oyna.';
    } finally {
      if (epoch === this.generation) el('camera-allow-btn').disabled = false;
    }
  }
  async prepareHands() {
    if (this.handAvailable || this.preparingHands) return;
    this.preparingHands = true;
    try {
      await this.handTracker.init();
      this.handAvailable = true;
      if (this.gameState === 'disposed') this.handTracker.cleanup();
      else if (this.mode === 'camera' && this.gameState === 'playing') this.startTracking();
    } catch (error) {
      this.handTracker.lastError = String(error?.message ?? error);
      this.handAvailable = false;
      if (this.mode === 'camera' && this.gameState === 'playing') this.touchFallback();
    } finally {
      this.preparingHands = false;
    }
  }
  touchFallback() {
    el('control-mode').textContent = 'Dokunmatik kontrol';
    this.uiManager.showToast('El takibi açılamadı. Dokunarak devam edebilirsin.', 'warning');
  }
  startTracking() {
    if (this.mode === 'practice' || this.mode==='xr') {
      el('control-mode').textContent = this.mode==='xr'?'WebXR · Dokunmatik kontrol':'Dokunmatik kontrol';
    } else if (this.handAvailable) {
      this.handTracker.startTracking(this.arManager.videoElement);
      el('control-mode').textContent = 'El takibi ve dokunma';
    } else if (this.preparingHands) el('control-mode').textContent = 'El takibi yükleniyor…';
    else this.touchFallback();
  }
  practice() {
    if(this.xrWorld.busy)return;
    ++this.generation;
    this.mode = 'practice';
    this.tableLock.dispose();
    this.sizeCanvas();
    this.arManager.stop();
    this.handTracker.stopTracking();
    document.body.classList.add('practice');
    this.practiceSurface();
    this.startGame();
  }
  continueWithoutCamera() {
    if (!this.restoring) return this.practice();
    ++this.generation;
    this.mode = 'practice';
    this.tableLock.dispose();
    this.arManager.stop();
    this.handTracker.stopTracking();
    this.surfaceTracker.reset();
    this.sizeCanvas();
    document.body.classList.add('practice');
    this.practiceSurface();
    this.castle.show(true);
    this.resume();
  }
  practiceSurface() {
    const width = Math.min(
      innerWidth * 0.92,
      (innerHeight - 150) * 1.88,
      Math.max(1050, innerWidth * 0.6),
    );
    const height = Math.min(innerHeight - 158, width * 0.94, Math.max(660, innerHeight * 0.56));
    const x = width / innerWidth / 2,
      y = height / innerHeight / 2;
    this.surfaceTracker.calibrate(
      [
        { x: 0.5 - x * 0.88, y: 0.5 - y * 0.87 },
        { x: 0.5 + x * 0.88, y: 0.5 - y * 0.87 },
        { x: 0.5 + x, y: 0.5 + y },
        { x: 0.5 - x, y: 0.5 + y },
      ],
      false,
    );
  }
  beginCalibration(restore) {
    this.restoring = restore;
    this.sizeCanvas();
    el('calibration-tip').textContent = this.legacyCalibration?'Düz, desenli bir yüzey veya baskılı bir kâğıt seç.':'Masaya bakarak telefonu hareket ettir. Her köşeyi ayrı ayrı seç; kamera canlı kalır.';
    el('calibration-legacy').textContent=this.legacyCalibration?'Canlı tarama':'Tek kare modu';
    this.gameState = 'calibrating';
    this.inputManager.reset();
    this.handTracker.stopTracking();
    this.surfaceTracker.reset();
    this.corners = [];
    el('calibration-undo').disabled = true;
    el('calibration-accept').hidden=true;
    el('corner-preview').classList.remove('scan-suggestion');
    el('corner-lines').setAttribute('points', '');
    el('keep-playing').textContent = restore ? 'Kamerasız devam et' : 'Kamerasız oyna';
    el('tracking-tip').textContent = 'Oyun bekliyor. Yüzeyin desenli bir bölümünü göster.';
    el('calibration-marks').replaceChildren();
    el('calibration-instruction').textContent = '1/4 · Uzak sol köşeye dokun';
    if(this.legacyCalibration)this.tableLock.begin();else this.tableLock.beginScan();
  }
  showScan(data){
    this.corners=Array.from({length:data.count},(_,i)=>data.corners[i]??null);
    const marks=el('calibration-marks');marks.replaceChildren();
    for(const [i,p] of data.corners.entries())if(p&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1){
      const mark=document.createElement('span');mark.textContent=String(i+1);mark.style.left=p.x*100+'%';mark.style.top=p.y*100+'%';marks.append(mark);
    }
    const candidate=data.candidate??[];
    const suggested=!data.count&&candidate.length===4;
    el('calibration-accept').hidden=!suggested;
    el('corner-preview').classList.toggle('scan-suggestion',suggested);
    const outline=suggested?[...candidate,candidate[0]]:data.corners;
    el('corner-lines').setAttribute('points',outline.map(p=>[p.x*100,p.y*100].join(',')).join(' '));
    el('calibration-undo').disabled=!data.count;
    const status={suggested:'Yüzey sınırı adayı bulundu. Onayla veya köşeleri elle seç.',searching:'Yüzey aranıyor · Sol üst köşeye dokunabilirsin.',moved:'Sınır değişti. Telefonu kısa süre sabit tut.',weak:'Desen yetersiz. Sol üst köşeyi ve masa içini göster.',lost:'Önceki taranan alana dön; yeni köşe doğrulanmadı.',duplicate:'Bu köşe zaten seçildi.',invalid:'Köşe sırası veya alan geçersiz. Başka konum seç.',empty:'Sol üst köşeye dokun.',complete:'Alan doğrulanıyor…'};
    el('calibration-instruction').textContent=status[data.status]??(data.count+1)+'/4 · '+corners[data.count]+' köşeye dokun';
    el('calibration-tip').textContent=(suggested?'Önerilen sınırın aynı masaya ait olduğunu kontrol et. ':'')+'Canlı tarama · '+data.count+'/4 köşe · '+data.tiles+' doğrulanan referans. Telefonu aynı yüzey üzerinde gezdir.';
  }
  showCorners() {
    const n = this.corners.length;
    el('calibration-undo').disabled = !n;
    el('corner-lines').setAttribute(
      'points',
      this.corners.map((p) => [p.x * 100, p.y * 100].join(',')).join(' '),
    );
    el('calibration-instruction').textContent = n + 1 + '/4 · ' + corners[n] + ' köşeye dokun';
  }
  selectCorner(x, y) {
    if(!this.legacyCalibration){
      if(!this.tableLock.scanTap({x,y}))el('calibration-instruction').textContent='Önceki gözlem işleniyor. Köşeyi tekrar seç.';
      return;
    }
    const previous = this.corners.at(-1);
    if (previous && Math.hypot((previous.x - x) * innerWidth, (previous.y - y) * innerHeight) < 24)
      return;
    if (!this.corners.length) {
      if (!this.tableLock.freeze()) return;
      el('calibration-tip').textContent = 'Görüntü donduruldu. Diğer köşeleri seç.';
    }
    this.corners.push({ x, y });
    const mark = document.createElement('span');
    mark.textContent = String(this.corners.length);
    mark.style.left = x * 100 + '%';
    mark.style.top = y * 100 + '%';
    el('calibration-marks').append(mark);
    const count = this.corners.length;
    if (count < 4) {
      this.showCorners();
      return;
    }
    if (!validQuad(this.corners)) {
      this.beginCalibration(this.restoring);
      el('calibration-instruction').textContent = 'Alan geçersiz. Uzak soldan tekrar başla.';
      return;
    }
    el('calibration-marks').replaceChildren();
    this.tableLock.register(this.corners);
  }
  guideToCastle() {
    if (this.gameState === 'locating' && this.restoring) this.gameState = 'framing';
    if (this.gameState === 'playing') {
      this.inputManager.reset();
      this.handTracker.stopTracking();
      this.audioManager.pauseAll();
      this.gameState = 'framing';
    }
  }
  lockLost(error = false) {
    if (this.gameState === 'playing') {
      this.restoring = true;
      this.inputManager.reset();
      this.handTracker.stopTracking();
      this.audioManager.pauseAll();
    }
    this.gameState = 'locating';
    el('tracking-message').textContent = error
      ? 'Masa takibi açılamadı. Tekrar dene.'
      : 'Masa görüş dışında';
    el('tracking-tip').textContent = error
      ? 'Bağlantıyı kontrol et veya kamerasız oyna.'
      : 'Oyun bekliyor. Net bir desen göster veya biraz uzaklaş.';
  }
  lockFound() {
    const restore = this.restoring;
    this.restoring = true;
    if (restore) this.resume(true);
    else this.startGame(true);
  }
  findTable(restore) {
    this.restoring = restore;
    this.tableLock.reacquire();
    this.gameState = 'locating';
    el('tracking-message').textContent = 'Masa aranıyor…';
  }
  startGame(verified = false) {
    if (this.mode === 'camera' && !verified) return this.findTable(false);
    if(this.mode==='xr'&&!this.xrWorld.ready)return;
    if (!this.surfaceTracker.isCalibrated) return;
    this.inputManager.reset();
    this.enemyManager.reset();
    this.projectiles.reset();
    this.physicsWorld.reset();
    this.castle.reset();
    this.castle.show(true);
    this.vfx.reset();
    this.combo.reset();
    this.defense = new Defense();
    this.score = this.enemiesKilled = 0;
    this.castleHealth = this.handPower = 100;
    this.gameEngine.reset();
    this.uiManager.clear();
    this.uiManager.updateScore(0);
    this.uiManager.updateCastleHealth(100, 100);
    this.uiManager.updateHandPower(100, 100);
    this.audioManager.resumeAll();
    this.gameEngine.prepareWave(1);
    this.resume(verified);
  }
  pause() {
    if (!['playing', 'framing'].includes(this.gameState)) return;
    this.gameState = 'paused';
    this.inputManager.reset();
    this.handTracker.stopTracking();
    this.audioManager.pauseAll();
    el('xr-depth-toggle').hidden=!(this.mode==='xr'&&this.xrWorld.native&&this.xrWorld.depthSupported);
    el('xr-depth-toggle').textContent='Deneysel derinlik '+(this.xrWorld.depthEnabled?'açık':'kapalı');
    el('xr-depth-toggle').setAttribute('aria-pressed',String(!!this.xrWorld.depthEnabled));
    el('xr-save-profile').hidden=!(this.mode==='xr'&&this.xrWorld.platform==='arkit'&&this.xrWorld.ready);
    for (const id of ['recalibrate-btn', 'pause-practice', 'overview-toggle', 'board-toggle'])
      el(id).hidden = this.mode !== 'camera';
  }
  resume(verified = false) {
    if (this.mode === 'camera' && !verified) return this.findTable(true);
    if(this.mode==='xr'&&!this.xrWorld.ready){this.gameState='xr-lost';return;}
    this.audioManager.resumeAll();
    this.gameState = 'playing';
    this.uiManager.updateEnemyCount(
      this.enemyManager.total - this.enemyManager.spawned + this.enemyManager.enemies.length,
    );
    this.lastFrame = performance.now();
    this.startTracking();
    if (document.hidden) this.pause();
  }
  offerUpgrade(bonus, perfect) {
    this.gameState = 'upgrade';
    this.inputManager.reset();
    this.handTracker.stopTracking();
    el('reward').textContent =
      (perfect ? 'Kusursuz dalga' : 'Dalga ' + this.currentWave + ' bitti') + ' · +' + bonus;
  }
  chooseUpgrade(key) {
    if (this.gameState === 'upgrade' && this.defense.upgrade(key)) this.nextWave();
  }
  nextWave() {
    this.uiManager.clear();
    this.gameEngine.prepareWave(this.currentWave + 1);
    this.resume();
  }
  animate(t) {
    if (this.gameState === 'disposed') return;
    this.raf = requestAnimationFrame((n) => this.animate(n));
    if (document.hidden) return;
    if(this.mode==='xr'){if(this.xrWorld.native&&this.xrWorld.busy){this.diagnostics.frame(t);this.xrWorld.tick(t);}return;}
    this.diagnostics.frame(t);
    if (this.armory.dialog.open) return this.armory.update(t);
    if(this.mode==='camera'&&this.gameState==='calibrating'&&!this.legacyCalibration)this.tableLock.updateScan(t);
    if (this.mode === 'camera' && ['playing', 'framing', 'locating'].includes(this.gameState)) {
      this.tableLock.update(t);
      if (['playing', 'framing'].includes(this.gameState)) this.tableGuide.update(t);
      if (this.gameState === 'framing') {
        this.castle.update(0);
        for (const e of this.enemyManager.enemies) e.placeModel();
        this.renderer.render(this.scene, this.surfaceTracker.trackedCamera);
        return;
      }
    }
    if (this.gameState !== 'playing') return;
    this.simulate(t);
    this.renderer.render(this.scene,this.mode==='camera'?this.surfaceTracker.trackedCamera:this.camera);
  }
  simulate(t){
    if(this.gameState!=='playing')return;
    const dt = Math.min(0.06, Math.max(0, (t - this.lastFrame) / 1000));
    this.lastFrame = t;
    if (this.gameEngine.preparation) {
      this.gameEngine.update(dt);
      this.castle.update(dt);
      return;
    }
    this.defense.tick(dt);
    this.handTracker.update();
    this.inputManager.update(dt);
    this.enemyManager.beforePhysics(dt);
    if (this.gameState !== 'playing') return;
    this.physicsWorld.update(dt);
    this.enemyManager.update(dt);
    this.defense.defend(this,dt);
    this.projectiles.update(dt);
    if (this.gameState !== 'playing') return;
    this.castle.elemental.tick(dt,(damage,region)=>this.damageCastle(damage,region));
    if (this.gameState !== 'playing') return;
    this.gameEngine.update(dt);
    this.handPower = Math.min(100, this.handPower + dt * (this.shield ? 2 : this.defense.recharge) * this.castle.elemental.rechargeFactor);
    this.uiManager.updateHandPower(this.handPower, 100);
    this.vfx.update(dt);
    this.castle.update(dt);
  }
  onResize() {
    if(this.mode==='xr'){if(this.xrWorld.native)this.sizeCanvas();return;}
    if (this.armory.dialog.open) return this.armory.resize();
    this.sizeCanvas();
    if (this.mode === 'practice' && this.surfaceTracker.isCalibrated) {
      this.practiceSurface();
      this.renderer.render(this.scene, this.camera);
    } else if(this.gameState==='calibrating'&&!this.legacyCalibration){
      // The atlas uses its own seed coordinates, not the current viewport.
      // Keep previous selections when the phone changes orientation.
      el('calibration-marks').replaceChildren();el('corner-lines').setAttribute('points','');
      el('calibration-accept').hidden=true;this.tableLock.refreshScan();
    } else if (this.gameState === 'calibrating' && this.corners.length) {
      this.beginCalibration(this.restoring);
    } else if (this.mode === 'camera' && this.tableLock.active) {
      if (['playing', 'framing'].includes(this.gameState)) this.lockLost();
      this.tableLock.reacquire();
    }
  }
  addScore(n) {
    this.score += n;
    this.uiManager.updateScore(this.score);
  }
  damageCastle(n,region) {
    if (this.gameState !== 'playing' || !Number.isFinite(n) || n<=0) return;
    const damage = n * (this.shield ? 0.2 : 1) * this.defense.damageFactor;
    this.setHealth(Math.max(0, this.castleHealth - damage),region);
    if (this.castleHealth <= 0) this.finish(false);
  }
  setHealth(health,region) {
    this.castle.setHealth(health,region);
    this.castleHealth=this.castle.health;
    health=this.castleHealth;
    this.uiManager.updateCastleHealth(health, 100);
  }
  finish(won) {
    this.gameState = won ? 'victory' : 'gameOver';
    this.projectiles.reset();
    this.castle.elemental.clear();
    this.inputManager.reset();
    this.handTracker.stopTracking();
    if (!won) this.audioManager.playGameOver();
    const record = this.score > this.best;
    this.best = Math.max(this.best, saveBest(this.score).best);
    el('game-over-title').textContent = won ? 'Kale kurtuldu!' : 'Kale düştü';
    el('endless').hidden = !won;
    this.uiManager.showGameOver(this.score, this.currentWave, {
      best: this.best,
      record,
      kills: this.enemiesKilled,
      bestCombo: this.combo.best,
      perfectWaves: this.gameEngine.perfectWaves,
    });
  }
  repairCastle(health) {
    if (this.gameState !== 'playing' || health <= this.castleHealth) return;
    this.setHealth(health);
    this.vfx.burst({ x: 0, y: 0.35, z: 0 }, 0x7ee08a, 24, 0.7);
  }
  useHandPower(n) {
    this.handPower = Math.max(0, this.handPower - n);
  }
  returnToMenu() {
    ++this.generation;
    if(this.mode==='xr'){
      void this.xrWorld.stop().finally(()=>this.ensureRAF());
      this.mode='camera';document.body.classList.remove('xr-mode');document.documentElement.classList.remove('native-ar');
      this.xrStatus('',false);
    }
    this.gameState = 'permission';
    this.gameEngine.reset();
    this.tableLock.dispose();
    this.inputManager.reset();
    this.handTracker.stopTracking();
    this.arManager.stop();
    this.enemyManager.reset();
    this.projectiles.reset();
    this.vfx.reset();
    this.surfaceTracker.reset();
    this.castle.show(false);
    this.uiManager.clear();
    document.body.classList.remove('practice');
    el('camera-allow-btn').disabled = false;
    el('camera-status').textContent = '';
    if(!this.xrWorld.busy)this.ensureRAF();
    el('calibration-marks').replaceChildren();
  }
  showError(message) {
    this.gameState = 'permission';
    el('camera-status').textContent = message;
    for(const id of ['camera-allow-btn','practice-btn','armory-btn','xr-start'])el(id).disabled=true;
    el('graphics-retry').hidden=false;
  }
  cleanup() {
    this.gameState = 'disposed';
    ++this.generation;
    cancelAnimationFrame(this.raf);this.raf=null;
    if(this.xrWorld?.busy)void this.xrWorld.stop();
    this.events.abort();
    this.tableLock.dispose();
    this.inputManager.cleanup();
    this.handTracker.cleanup();
    this.arManager.cleanup();
    this.enemyManager.reset();
    this.armory.clear();
    this.enemyManager.warriors.dispose();
    this.vfx.cleanup();
    this.projectiles.cleanup();
    this.castle.cleanup();
    this.physicsWorld.cleanup();
    this.audioManager.cleanup();
    this.renderer.dispose();
  }
}

el('graphics-retry').addEventListener('click',()=>{
  const url=new URL(location.href);url.searchParams.set('graphics','low');location.replace(url);
});
window.game = new KaleMuhafiziAR();
void window.game.init();
