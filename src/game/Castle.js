import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Bake the keep, battlements and gate together. One draw call for the stonework.
export class Castle {
  constructor(game) {
    this.game = game;
    this.health = this.maxHealth = 100;
  }
  async init() {
    this.mesh = new THREE.Group();
    this.mesh.matrixAutoUpdate = false;
    this.game.scene.add(this.mesh);
    const parts = [];
    const part = (geometry, color, x, y, z, angle = 0) => {
      const g = geometry.index ? geometry.toNonIndexed() : geometry;
      const tint = new THREE.Color(color);
      const colors = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      g.rotateY(angle).translate(x, y, z);
      parts.push(g);
    };
    const box = (x, y, z, w, h, d, color) => part(new THREE.BoxGeometry(w, h, d), color, x, y, z);
    const tower = (x, z, h, r) => {
      part(new THREE.CylinderGeometry(r, r * 1.14, h, 8), 0xe2c4a1, x, h / 2, z);
      part(new THREE.CylinderGeometry(r * 1.24, r, 0.026, 8), 0xe6ad59, x, h, z);
      part(new THREE.ConeGeometry(r * 1.32, r * 1.85, 8), 0x22649c, x, h + 0.91 * r + 0.012, z);
      part(new THREE.SphereGeometry(0.01, 6, 4), 0xffb33d, x, h + 1.85 * r + 0.01, z);
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        part(
          new THREE.BoxGeometry(0.014, h * 0.18, 0.008),
          0x382f45,
          x + r * Math.sin(a),
          h * 0.76,
          z + r * Math.cos(a),
          a,
        );
        part(
          new THREE.BoxGeometry(0.008, h * 0.11, 0.01),
          0xffac37,
          x + r * Math.sin(a),
          h * 0.75,
          z + r * Math.cos(a),
          a,
        );
      }
    };
    box(0, 0.065, 0, 0.3, 0.13, 0.208, 0xc1a388);
    box(0, 0.128, 0, 0.307, 0.018, 0.215, 0xe7ce99);
    for (let side of [-1, 1]) {
      for (let i = -3; i <= 3; i++) box(i * 0.033, 0.148, side * 0.098, 0.019, 0.03, 0.02, 0xe1c8a4);
      for (let i = -2; i <= 2; i++) box(side * 0.142, 0.148, i * 0.028, 0.02, 0.03, 0.018, 0xe1c8a4);
      for (let x of [-0.143, 0.143]) tower(x, 0.097 * side, side === 1 ? 0.167 : 0.204, 0.044);
    }
    tower(0, -0.016, 0.263, 0.069);
    box(0, 0.043, 0.11, 0.077, 0.088, 0.016, 0x3f2e36);
    box(0, 0.036, 0.122, 0.054, 0.073, 0.009, 0x925136);
    for (let y of [0.02, 0.056]) box(0, y, 0.128, 0.057, 0.006, 0.005, 0xe3ac51);
    box(0, 0.422, -0.016, 0.006, 0.087, 0.006, 0x613f30);
    box(0.045, 0.444, -0.016, 0.09, 0.042, 0.006, 0xd61d36);
    box(0.035, 0.444, -0.012, 0.014, 0.014, 0.004, 0xffd665);
    this.stone = new THREE.Mesh(
      mergeGeometries(parts),
      new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true }),
    );
    parts.forEach((g) => g.dispose());
    this.mesh.add(this.stone);
    this.mesh.add(makeContactShadow());
    this.archery = new THREE.Group();
    const timber = new THREE.MeshStandardMaterial({color:0x765038,roughness:.9});
    const iron = new THREE.MeshStandardMaterial({color:0x626a73,metalness:.6,roughness:.55});
    for(const x of [-.18,.18]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(.038,.25,.038),timber);
      post.position.set(x,.125,.02);this.archery.add(post);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(.075,.025,.075),timber);
      deck.position.set(x,.25,.02);this.archery.add(deck);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(.044,.06,4),iron);
      cap.position.set(x,.31,.02);this.archery.add(cap);
    }
    this.archery.visible=false;this.mesh.add(this.archery);
    this.shieldMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: 0x56e4ff,
        transparent: true,
        opacity: 0.34,
        wireframe: true,
        depthWrite: false,
      }),
    );
    this.mesh.add(this.shieldMesh);
    this.setShield(false);
    this.board = makeBoard();
    this.game.scene.add(this.board);
    this.mesh.visible = this.board.visible = false;
  }
  show(visible) {
    this.mesh.visible = this.board.visible = visible;
    this.board.material.opacity = this.game.mode === 'camera' ? 0.32 : 1;
  }
  update(dt) {
    if (this.game.mode === 'camera') {
      this.mesh.matrix.copy(this.game.surfaceTracker.modelCorrection);
      this.mesh.matrixWorldNeedsUpdate = true;
    } else this.mesh.updateMatrix();
    this.archery.visible = (this.game.defense?.levels.archery ?? 0)>0;
    this.stone.material.emissive.multiplyScalar(Math.exp(-dt * 12));
  }
  flash() {
    this.stone.material.emissive.setHex(0xd84616);
  }
  setShield(active) {
    this.shieldMesh.visible = Boolean(active);
  }
  updateVisualDamage() {
    this.stone.material.color.setRGB(
      1,
      0.38 + (0.62 * this.health) / 100,
      0.32 + (0.68 * this.health) / 100,
    );
  }
  reset() {
    this.health = this.maxHealth;
    this.setShield(false);
    this.archery.visible=false;
    this.stone.material.emissive.setHex(0);
    this.mesh.matrix.identity();
    this.updateVisualDamage();
  }
}

// A soft contact shadow follows the rigid base, even on a non-3:2 tabletop.
// Bake once so this does not require real-time shadow maps on phones.
function makeContactShadow() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 204;
  const c = canvas.getContext('2d');
  c.fillStyle = '#110e19';
  c.shadowColor = '#110e19';
  c.shadowBlur = 18;
  c.fillRect(53, 50, 150, 104);
  for (const x of [56, 200])
    for (const y of [54, 150]) {
      c.beginPath();
      c.arc(x, y, 23, 0, Math.PI * 2);
      c.fill();
    }
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.512, 0.408),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(canvas),
      transparent: true,
      opacity: 0.49,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  return shadow;
}

function makeBoard() {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 800;
  const c = canvas.getContext('2d');
  const grass = c.createRadialGradient(600, 380, 20, 600, 400, 690);
  grass.addColorStop(0, '#649966');
  grass.addColorStop(1, '#17504e');
  c.fillStyle = grass;
  c.fillRect(0, 0, 1200, 800);
  c.fillStyle = '#13243848';
  for (let i = 0; i < 9; i++) {
    c.beginPath();
    c.moveTo(600, 400);
    c.lineTo(0, 0);
    c.lineTo(230, 0);
    c.fill();
    c.translate(600, 400);
    c.rotate((2 * Math.PI) / 9);
    c.translate(-600, -400);
  }
  c.fillStyle = '#d3ffb933';
  for (let i = 0; i < 1100; i++)
    c.fillRect(Math.random() * 1200, Math.random() * 800, Math.random() * 8 + 1, 4);
  c.strokeStyle = '#f9d990';
  c.lineWidth = 7;
  c.strokeRect(5, 5, 1190, 790);
  c.lineWidth = 2;
  c.strokeRect(18, 18, 1164, 764);
  for (const x of [30, 1170])
    for (const y of [30, 770]) {
      c.save();
      c.translate(x, y);
      c.rotate(Math.PI / 4);
      c.fillStyle = '#ffce63';
      c.fillRect(-12, -12, 24, 24);
      c.restore();
    }
  c.strokeStyle = '#ffe2aa80';
  c.lineWidth = 4;
  c.setLineDash([15, 11]);
  c.beginPath();
  c.arc(600, 400, 217, 0, Math.PI * 2);
  c.stroke();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 1),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
  );
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = 0;
  plane.renderOrder = -1;
  return plane;
}
