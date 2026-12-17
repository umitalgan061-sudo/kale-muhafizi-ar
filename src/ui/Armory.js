import * as THREE from 'three';
import { roster, roles, byRole } from '../game/roster.js';
import { combatProfile } from '../game/combatProfiles.js';
import { tacticLabel } from '../game/TacticalDirector.js';
import { bossPatterns } from '../game/BossDirector.js';
import { period } from '../game/Warriors.js';

const kinds = Object.keys(roster);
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
    this.manager = game.enemyManager;
    this.version = 0;
    const picker = el('unit-picker');
    for (const [role, ids] of Object.entries(byRole)) {
      const group = document.createElement('optgroup');
      group.label = roles[role].name + ' · ' + ids.length;
      for (const id of ids) group.append(new Option(roster[id].name, id));
      picker.append(group);
    }
    on(picker, 'change', () => this.select(kinds.indexOf(picker.value)));
    on(el('unit-retry'), 'click', () => this.select(this.index));
    on(el('unit-pick'), 'click', () => {
      if (!this.actor) return;
      const { first } = this.manager.formation;
      if (first[this.role] === this.kind) delete first[this.role];
      else first[this.role] = this.kind;
      this.manager.warriors.anticipate(Object.values(first));
      this.showChoice();
    });
    on(el('armory-btn'), 'click', () => this.open());
    on(this.dialog, 'close', () => this.close());
    on(el('unit-next'), 'click', () => this.select(this.index + 1));
    on(el('unit-prev'), 'click', () => this.select(this.index - 1));
    on(el('unit-zoom'), 'click', () => {
      this.zoom = !this.zoom;
      this.resize();
    });
    on(this.dialog, 'keydown', (e) => {
      if (e.target === picker) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
        this.select(this.index + (e.key === 'ArrowRight' ? 1 : -1));
    });
    on(this.stage, 'pointerdown', (e) => {
      if (!this.actor || e.target.closest('button')) return;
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
    this.select(this.index ?? 0);
  }
  showChoice() {
    const picked = this.manager.formation.first[this.role];
    el('unit-pick').setAttribute('aria-pressed', String(picked === this.kind));
    el('unit-pick').textContent =
      picked === this.kind ? '✓ Seçildi · Seçimi kaldır' : 'Sınıfında ilk saldıran olsun';
    el('unit-tip').textContent = picked
      ? 'Sonraki oyunda bu sınıftan ilk gelen ' + roster[picked].name + ' olacak.'
      : (combatProfile(this.kind).tip ?? roles[this.role].tip) + ' · ' +
        (bossPatterns[this.kind]?.map(a=>a.label).join(', ') ?? tacticLabel(this.kind));
  }
  async select(index) {
    this.clear();
    const token = this.version;
    this.index = (index + kinds.length) % kinds.length;
    this.kind = kinds[this.index];
    this.role = roster[this.kind].role;
    this.angle = 0.32;
    this.time = 0;
    this.resize();
    const { name, wave } = roles[this.role];
    el('unit-picker').value = this.kind;
    el('unit-number').textContent =
      name + ' · ' + wave + '. dalga  ·  ' + (this.index + 1) + ' / ' + kinds.length;
    this.showChoice();
    const status = el('unit-status'),
      retry = el('unit-retry'),
      pick = el('unit-pick');
    const assets = this.manager.warriors;
    retry.hidden = true;
    pick.disabled = true;
    if (!assets.models.has(this.kind)) {
      status.textContent = 'Savaşçı hazırlanıyor…';
      // Skip downloads for characters passed over while tapping the arrows.
      await new Promise((resolve) => setTimeout(resolve, 95));
      if (token !== this.version || !this.dialog.open) return;
      await assets.request(this.kind);
      if (token !== this.version || !this.dialog.open) return;
    }
    this.actor = assets.create(this.kind);
    if (!this.actor) {
      status.textContent = 'Model yüklenemedi.';
      retry.hidden = false;
      return;
    }
    pick.disabled = false;
    status.textContent = '';
    this.scene.add(this.actor.root);
  }
  resize() {
    const w = this.stage.clientWidth,
      h = this.stage.clientHeight;
    const s = Math.min(2, devicePixelRatio, 1024 / Math.max(w, h));
    this.game.renderer.setSize(Math.round(w * s), Math.round(h * s), false);
    const ratio = w / h;
    const wide = ['troll', 'ogre', 'greenwood', 'inferno', 'wolf', 'countess', 'bonebow'].includes(
      this.kind,
    );
    this.camera.aspect = ratio;
    this.camera.position.set(
      0,
      this.zoom ? 0.86 : 0.65,
      this.zoom ? 1.06 * Math.max(1, 0.78 / ratio) : Math.max(2.1, (wide ? 2.08 : 1.61) / ratio),
    );
    this.camera.lookAt(0, this.zoom ? 0.765 : 0.5, 0);
    this.camera.updateProjectionMatrix();
    el('unit-zoom').textContent = this.zoom ? 'Tam boy' : 'Yakınlaş';
  }
  update(t) {
    const dt = Math.min(0.05, (t - (this.last ?? t)) * 0.001);
    this.last = t;

    if (this.actor) {
      this.time += dt;
      const l = period(this.role),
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
    this.version++;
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
