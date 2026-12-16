import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Vector3 } from 'three';
import { tableProjection, tablePose, stabilize } from './projection.js';
import { mapQuad, SurfaceTracker } from './SurfaceTracker.js';
import { inFrame, visibleArea } from '../ui/TableGuide.js';
import { VFXManager } from '../utils/VFXManager.js';

const reference = [
  { x: 0.16, y: 0.22 },
  { x: 0.82, y: 0.24 },
  { x: 0.97, y: 0.81 },
  { x: 0.06, y: 0.74 },
];
test('3D projection preserves the entire selected plane, including after 90° and 180° rotations', () => {
  for (const [w, h] of [
    [390, 844],
    [844, 390],
  ]) {
    for (let k = 0; k < 4; k++) {
      const points = reference.map((_, i) => reference[(i + k) % 4]);
      const m = tableProjection(points, w, h);
      for (const [u, v] of [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
        [0.36, 0.64],
        [0.5, 0.5],
      ]) {
        const actual = new Vector3((u - 0.5) * 1.5, 0, v - 0.5).applyMatrix4(m);
        const expected = mapQuad(points, u, v);
        assert.ok(Math.abs((1 + actual.x) / 2 - expected.x) < 1e-7);
        assert.ok(Math.abs((1 - actual.y) / 2 - expected.y) < 1e-7);
        assert.ok(Math.abs(actual.z) < 1);
      }
    }
  }
});
test('a collapsed or reflected plane cannot replace the last valid camera', () => {
  assert.equal(
    tableProjection(
      reference.map(() => reference[0]),
      360,
      800,
    ),
    null,
  );
  assert.equal(tableProjection([...reference].reverse(), 360, 800), null);
});
test('touch on a raised enemy projects back to its body after moving the camera', () => {
  globalThis.innerWidth = 390;
  globalThis.innerHeight = 844;
  try {
    const t = new SurfaceTracker({ scene: { scale: {} }, mode: 'camera' });
    for (let k = 0; k < 4; k++) {
      assert.equal(t.updatePose(reference.map((_, i) => reference[(i + k) % 4])), true);
      const e = { position: new Vector3(0.18, 0, -0.19), def: { scale: 1 } };
      const top = e.position.clone().setY(0.16).project(t.trackedCamera);
      const finger = t.screenToTableWorld((390 * (1 + top.x)) / 2, (844 * (1 - top.y)) / 2);
      assert.ok(t.hitDistance(e, finger) < 1e-5);
    }
  } finally {
    delete globalThis.innerWidth;
    delete globalThis.innerHeight;
  }
});

test('the keep stays rigid and upright on a skewed, cropped table at all four quarter turns', () => {
  for (const zoom of [1, 2.2, 4.5]) {
    const crop = reference.map((p) => ({ x: 0.5 + zoom * (p.x - 0.5), y: 0.5 + zoom * (p.y - 0.5) }));
    for (let i = 0; i < 4; i++) {
      const { axes, correction, normal } = tablePose(
        crop.map((_, k) => crop[(i + k) % 4]),
        390,
        844,
      );
      const model = axes.clone().multiply(correction);
      const [right, up, forward, base] = [0, 1, 2, 3].map((k) =>
        new Vector3().setFromMatrixColumn(model, k),
      );
      assert.ok(base.distanceTo(new Vector3().setFromMatrixPosition(axes)) < 1e-8);
      assert.ok(Math.abs(right.length() - forward.length()) < 1e-8);
      assert.ok(Math.abs(up.length() - forward.length()) < 1e-8);
      assert.ok(Math.abs(right.dot(forward)) < 1e-8);
      assert.ok(up.normalize().distanceTo(normal) < 1e-8);
      assert.ok(Math.abs(up.dot(new Vector3().setFromMatrixColumn(axes, 0))) < 1e-8);
      assert.ok(Math.abs(up.dot(new Vector3().setFromMatrixColumn(axes, 2))) < 1e-8);
    }
  }
});

test('subpixel jitter is damped but a pan or fresh acquisition takes effect immediately', () => {
  const move = (px) => reference.map(({ x, y }) => ({ x: x + px / 390, y }));
  const jitter = stabilize(reference, move(1), 390, 844);
  const displacement = (jitter[0].x - reference[0].x) * 390;
  assert.ok(displacement > 0 && displacement < 0.3);
  assert.deepEqual(stabilize(reference, move(32), 390, 844), move(32));
  assert.deepEqual(stabilize(null, move(1), 390, 844), move(1));
});

test('a touch still maps to the exact table position with no corners in view', () => {
  globalThis.innerWidth = 390;
  globalThis.innerHeight = 844;
  try {
    const t = new SurfaceTracker({ scene: { scale: {} }, mode: 'camera' });
    const crop = reference.map((p) => ({ x: (p.x - 0.5) * 4 + 0.5, y: (p.y - 0.5) * 4 + 0.5 }));
    assert.equal(t.updatePose(crop), true);
    assert.equal(
      t.points.some((p) => inFrame(p)),
      false,
    );
    for (const [u, v] of [
      [0.5, 0.5],
      [0.42, 0.47],
      [0.62, 0.63],
    ]) {
      const screen = mapQuad(crop, u, v);
      assert.ok(inFrame(screen));
      const hit = t.screenToTableWorld(390 * screen.x, 844 * screen.y);
      assert.ok(hit.distanceTo(new Vector3((u - 0.5) * 1.5, 0, v - 0.5)) < 1e-8);
    }
  } finally {
    delete globalThis.innerWidth;
    delete globalThis.innerHeight;
  }
});

test('overview clips the table to the camera and requires clearance before resuming', () => {
  const m = new Matrix4().makeBasis(new Vector3(4, 0, 0), new Vector3(0, 0, 1), new Vector3(0, -4, 0));
  const area = visibleArea(m.elements);
  assert.equal(area.length, 4);
  assert.ok(area.every(([x, z]) => Math.abs(x) === 0.25 && Math.abs(z) === 0.25));
  assert.equal(visibleArea(m.setPosition(5, 0, 0).elements).length, 0);
  assert.equal(inFrame({ x: 1.2, y: 0.5 }), false);
  assert.equal(inFrame({ x: 0.99, y: 0.5 }), true);
  assert.equal(inFrame({ x: 0.99, y: 0.5 }, true), false);
  assert.equal(inFrame({ x: 0.9, y: 0.5 }, true), true);
});

test('damage feedback leaves the camera anchor stationary', () => {
  let hits = 0;
  const game = { mode: 'camera', castle: { mesh: { position: new Vector3() }, flash: () => hits++ } };
  const effects = new VFXManager(game);
  effects.shakeCastle();
  effects.update(0.02);
  assert.equal(hits, 1);
  assert.equal(effects.shake, 0);
  assert.equal(game.castle.mesh.position.length(), 0);
});
