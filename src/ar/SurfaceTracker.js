import * as THREE from 'three';
import { tablePose, stabilize } from './projection.js';
export function mapQuad(points, u, v) {
  const [a, b, c, d] = points;
  const dx = b.x - c.x,
    dy = b.y - c.y,
    ex = d.x - c.x,
    ey = d.y - c.y;
  const sx = a.x - b.x + c.x - d.x,
    sy = a.y - b.y + c.y - d.y,
    det = dx * ey - dy * ex;
  if (Math.abs(det) < 1e-8) return null;
  const g = (sx * ey - sy * ex) / det,
    h = (dx * sy - dy * sx) / det;
  const w = 1 + g * u + h * v;
  if (Math.abs(w) < 1e-8) return null;
  return {
    x: (a.x + (b.x - a.x + g * b.x) * u + (d.x - a.x + h * d.x) * v) / w,
    y: (a.y + (b.y - a.y + g * b.y) * u + (d.y - a.y + h * d.y) * v) / w,
  };
}
export function validQuad(p) {
  if (p.length !== 4 || p.some((q) => !Number.isFinite(q.x) || !Number.isFinite(q.y))) return false;
  const cross = (a, b, c) => (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
  const turns = p.map((a, i) => cross(a, p[(i + 1) % 4], p[(i + 2) % 4]));
  const [a, b, c, d] = p;
  return (
    turns.every((t) => t > 0.01) &&
    a.x < b.x &&
    d.x < c.x &&
    a.y < d.y &&
    b.y < c.y &&
    turns.reduce((sum, t) => sum + t, 0) > 0.28
  );
}
export class SurfaceTracker {
  constructor(game) {
    this.game = game;
    this.tableBounds = { width: 1.5, height: 1 };
    this.trackedCamera = new THREE.Camera();
    this.modelCorrection = new THREE.Matrix4();
    this.tableCenter = new THREE.Vector3();
    this.tableNormal = new THREE.Vector3(0, 1, 0);
    this.points = [];
    this.isCalibrated = false;
  }
  async init() {}
  reset() {
    this.points = [];
    this.isCalibrated = false;
    this.modelCorrection.identity();
    this.trackingCenter = null;
    this.game.renderer.domElement.style.transform = '';
  }
  calibrate(points, manual = true) {
    if (manual && !validQuad(points)) return false;
    this.points = points.map((p) => ({ ...p }));
    this.isCalibrated = true;
    this.applyProjection();
    return true;
  }
  updatePose(raw, continuous = false) {
    const points = stabilize(continuous ? this.points : null, raw, innerWidth, innerHeight);
    const pose = tablePose(points, innerWidth, innerHeight);
    if (!pose) return false;
    this.tableNormal.copy(pose.normal);
    this.modelCorrection.copy(pose.correction);
    this.points = points;
    this.trackingCenter = mapQuad(points, 0.5, 0.5);
    this.game.scene.scale.y = 1;
    this.trackedCamera.projectionMatrix.copy(pose.projection);
    this.trackedCamera.projectionMatrixInverse.copy(pose.projection).invert();
    this.isCalibrated = true;
    return true;
  }
  // Warp the camera's projected arena quadrilateral onto the selected screen quad.
  applyProjection() {
    if (!this.isCalibrated) return;
    if (this.game.mode === 'camera') return this.updatePose(this.points);
    const camera = this.game.camera;
    const canvas = this.game.renderer.domElement;
    const w = parseFloat(canvas.style.width),
      h = parseFloat(canvas.style.height);
    // Keep the full board inside the WebGL frustum even on tall phones.
    const [tl, tr, br, bl] = this.points;
    const aspect =
      (innerWidth * (tr.x - tl.x + br.x - bl.x)) / (innerHeight * (br.y - tr.y + bl.y - tl.y));
    this.heightScale = THREE.MathUtils.clamp(aspect * 0.64, 0.46, 1.08);
    this.game.scene.scale.y = this.heightScale;
    camera.updateMatrixWorld(true);
    const a = this.tableBounds.width / 2,
      b = this.tableBounds.height / 2;
    const from = [
      [-a, -b],
      [a, -b],
      [a, b],
      [-a, b],
    ].map(([x, z]) => {
      const p = new THREE.Vector3(x, 0, z).project(camera);
      return { x: ((p.x + 1) * w) / 2, y: ((1 - p.y) * h) / 2 };
    });
    const to = this.points.map((p) => ({ x: p.x * innerWidth, y: p.y * innerHeight }));
    // Eight linear equations solve the homography from projected pixel coordinates.
    const M = from.flatMap((p, i) => {
      const q = to[i];
      return [
        [p.x, p.y, 1, 0, 0, 0, -q.x * p.x, -q.x * p.y, q.x],
        [0, 0, 0, p.x, p.y, 1, -q.y * p.x, -q.y * p.y, q.y],
      ];
    });
    for (let i = 0; i < 8; i++) {
      let k = i;
      for (let j = i + 1; j < 8; j++) if (Math.abs(M[j][i]) > Math.abs(M[k][i])) k = j;
      if (Math.abs(M[k][i]) < 1e-9) return;
      [M[i], M[k]] = [M[k], M[i]];
      const n = M[i][i];
      M[i] = M[i].map((v) => v / n);
      for (let j = 0; j < 8; j++)
        if (j !== i) {
          const n = M[j][i];
          M[j] = M[j].map((v, k) => v - n * M[i][k]);
        }
    }
    const [A, B, C, D, E, F, G, H] = M.map((r) => r[8]);
    canvas.style.transformOrigin = '0 0';
    canvas.style.transform =
      'matrix3d(' + [A, D, 0, G, B, E, 0, H, 0, 0, 1, 0, C, F, 0, 1].join(',') + ')';
  }
  // Project feet and head into the same plane as a finger or a detected pinch.
  // The head can be to either side of the feet when walking around the table.
  hitDistance(enemy, position) {
    const start = enemy.position;
    let end;
    if(this.game.mode==='xr'){
      const xr=this.game.xrWorld;
      const p=start.clone().add(new THREE.Vector3(0,.16*enemy.def.scale,0)).applyMatrix4(xr.arena).applyMatrix4(xr.viewProjection);
      end=this.screenToTableWorld((1+p.x)*innerWidth/2,(1-p.y)*innerHeight/2)??start;
    } else if (this.game.mode === 'camera') {
      const p = start.clone();
      p.y += 0.16 * enemy.def.scale;
      p.project(this.trackedCamera);
      end = this.screenToTableWorld(((1 + p.x) * innerWidth) / 2, ((1 - p.y) * innerHeight) / 2) ?? start;
    } else {
      end = start.clone();
      end.z -=
        (0.16 * enemy.def.scale * this.heightScale * (this.game.camera.position.z - start.z)) /
        this.game.camera.position.y;
    }
    const dx = end.x - start.x,
      dz = end.z - start.z;
    const x = position.x - start.x,
      z = position.z - start.z;
    const t = THREE.MathUtils.clamp((x * dx + z * dz) / (dx * dx + dz * dz || 1), 0, 1);
    return Math.hypot(x - t * dx, z - t * dz);
  }
  screenToTableWorld(x, y) {
    if (!this.isCalibrated) return null;
    if(this.game.mode==='xr')return this.game.xrWorld.screenPoint(x,y,innerWidth,innerHeight);
    if (this.game.mode === 'camera') {
      const m = this.trackedCamera.projectionMatrix.elements;
      const u = (2 * x) / innerWidth - 1,
        v = 1 - (2 * y) / innerHeight;
      const a = m[0] - u * m[3],
        b = m[8] - u * m[11],
        c = u * m[15] - m[12];
      const d = m[1] - v * m[3],
        e = m[9] - v * m[11],
        f = v * m[15] - m[13];
      const det = a * e - b * d;
      if (!Number.isFinite(det) || Math.abs(det) < 1e-9) return null;
      const px = (c * e - b * f) / det,
        pz = (a * f - c * d) / det;
      if (Math.abs(px) > 1.125 || Math.abs(pz) > 0.75 || m[3] * px + m[11] * pz + m[15] <= 0) return null;
      return new THREE.Vector3(px, 0, pz);
    }
    // Invert the same mapping by Newton iteration on the calibrated quad.
    const target = { x: x / innerWidth, y: y / innerHeight };
    let u = 0.5,
      v = 0.5;
    for (let i = 0; i < 12; i++) {
      const p = mapQuad(this.points, u, v),
        a = mapQuad(this.points, u + 0.0001, v),
        b = mapQuad(this.points, u, v + 0.0001);
      if (!p || !a || !b) return null;
      const dx = target.x - p.x,
        dy = target.y - p.y;
      const ax = (a.x - p.x) * 10000,
        ay = (a.y - p.y) * 10000,
        bx = (b.x - p.x) * 10000,
        by = (b.y - p.y) * 10000,
        det = ax * by - ay * bx;
      if (Math.abs(det) < 1e-8) return null;
      u += (dx * by - dy * bx) / det;
      v += (ax * dy - ay * dx) / det;
      if (Math.abs(dx) + Math.abs(dy) < 0.00001) break;
    }
    if (!Number.isFinite(u) || !Number.isFinite(v) || u < -0.25 || u > 1.25 || v < -0.25 || v > 1.25)
      return null;
    return new THREE.Vector3((u - 0.5) * this.tableBounds.width, 0, (v - 0.5) * this.tableBounds.height);
  }
  getRandomEdgeSpawnPosition() {
    const w = this.tableBounds.width / 2,
      h = this.tableBounds.height / 2,
      n = Math.random() * 2 - 1;
    return [
      new THREE.Vector3(n * w, -0.15, -h),
      new THREE.Vector3(w, -0.15, n * h),
      new THREE.Vector3(n * w, -0.15, h),
      new THREE.Vector3(-w, -0.15, n * h),
    ][Math.floor(Math.random() * 4)];
  }
  update() {}
  cleanup() {
    this.reset();
  }
}
