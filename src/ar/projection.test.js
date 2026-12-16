import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { tableProjection } from './projection.js';
import { mapQuad, SurfaceTracker } from './SurfaceTracker.js';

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
