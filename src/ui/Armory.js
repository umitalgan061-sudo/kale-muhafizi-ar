import * as THREE from 'three';
import { units, period } from '../game/Warriors.js';

const el = (id) => document.getElementById(id);

// Share the existing renderer, textures and rig with the game. Only active
// in the menu, before starting a camera stream or a physics simulation.
export class Armory {
  constructor(game) {
    this.game = game;
    this.dialog = el('armory');
    this.stage = el('display-case');
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.05, 10);
    const light = (x, y, z, color, power) => {
      const l = new THREE.DirectionalLight(color, power);
      l.position.set(x, y, z);
      this.scene.add(l);
    };
    this.scene.add(new THREE.HemisphereLight(0xfff2db, 0x9eb9de, 1.56));
    light(-2, 3, 3, 0xffebca, 2.1);
    light(3, 2, -3, 0x96d7ff, 3.1);
    const on = (target, event, fn) => target.addEventListener(event, fn, { signal: game.events.signal });
    on(el('armory-btn'), 'click', () => this.open());
    on(this.dialog, 'close', () => this.close());
    on(el('unit-next'), 'click', () => this.select(this.index + 1));
    on(el('unit-prev'), 'click', () => this.select(this.index - 1));
    on(el('unit-zoom'), 'click', () => {
      this.zoom = !this.zoom;
      this.resize();
    });
    on(this.dialog, 'keydown', (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
        this.select(this.index + (e.key === 'ArrowRight' ? 1 : -1));
    });
    on(this.stage, 'pointerdown', (e) => {
      this.stage.setPointerCapture(e.pointerId);
      this.start = e.clientX;
      this.base = this.angle;
    });
    on(this.stage, 'pointermove', (e) => {
      if (this.stage.hasPointerCapture(e.pointerId))
        this.angle = this.base + (e.clientX - this.start) * 0.014;
    });
  }
  open() {
    this.dialog.showModal();
    this.stage.append(this.game.renderer.domElement);
    this.zoom = false;
    this.resize();
    this.select(0);
  }
  select(index) {
    this.clear();
    const kinds = Object.keys(units);
    this.index = (index + kinds.length) % kinds.length;
    this.kind = kinds[this.index];
    this.angle = 0.32;
    this.time = 0;
    const [name, wave, tip] = units[this.kind];
    el('unit-title').textContent = name;
    el('unit-number').textContent = wave + '  ·  ' + (this.index + 1) + ' / ' + kinds.length;
    this.actor = this.game.enemyManager.warriors.create(this.kind);
    el('unit-tip').textContent = this.actor
      ? tip
      : 'Model yüklenemedi. Bağlantını kontrol edip tekrar dene.';
    if (this.actor) this.scene.add(this.actor.root);
  }
  resize() {
    const w = this.stage.clientWidth,
      h = this.stage.clientHeight;
    const s = Math.min(2, devicePixelRatio, 1024 / Math.max(w, h));
    this.game.renderer.setSize(Math.round(w * s), Math.round(h * s), false);
    const ratio = w / h;
    this.camera.aspect = ratio;
    this.camera.position.set(
      0,
      this.zoom ? 0.86 : 0.65,
      (this.zoom ? 1.06 : 2.1) * Math.max(1, 0.78 / ratio),
    );
    this.camera.lookAt(0, this.zoom ? 0.765 : 0.5, 0);
    this.camera.updateProjectionMatrix();
    el('unit-zoom').textContent = this.zoom ? 'Tam boy' : 'Yakınlaş';
  }
  update(t) {
    const dt = Math.min(0.05, (t - (this.last ?? t)) * 0.001);
    this.last = t;
    if (!this.actor && this.game.enemyManager.warriors.models.has(this.kind)) this.select(this.index);
    if (this.actor) {
      this.time += dt;
      const k = this.kind,
        l = period(k),
        cycle = this.time % (3.6 + l);
      const attack = cycle > 3.6;
      this.actor.root.rotation.y = this.angle;
      this.actor.pose(
        attack ? 'attacking' : 'walking',
        this.time * 5,
        attack ? (4.35 - cycle + l) % l : 0,
      );
    }
    this.game.renderer.render(this.scene, this.camera);
  }
  clear() {
    if (!this.actor) return;
    this.scene.remove(this.actor.root);
    this.actor.dispose();
    this.actor = null;
  }
  close() {
    this.clear();
    el('canvas-container').append(this.game.renderer.domElement);
    this.game.sizeCanvas();
  }
}
