import test from 'node:test';
import assert from 'node:assert/strict';
import { TrackingMetrics } from './ARDiagnostics.js';
test('tracking loss counts once, clears stale metrics and measures stable reacquisition', () => {
  const m = new TrackingMetrics();
  m.registered({features: 100});
  m.verified({matches: 30, support: .8}, 10, 9, true);
  m.lost(20); m.lost(30);
  assert.equal(m.losses, 1); assert.equal(m.sample, null);
  m.verified({matches: 25}, 40, 7, false);
  assert.equal(m.reacquiredMs, null);
  m.verified({matches: 26}, 50, 8, true);
  assert.equal(m.reacquiredMs, 30);
  m.resetTracking(); assert.equal(m.losses, 0); assert.equal(m.features, null);
});
test('missing worker measurements stay unknown rather than being fabricated', () => {
  const m = new TrackingMetrics();
  m.verified({}, 1, 1, false);
  assert.equal(m.sample.support, null); assert.equal(m.sample.residualPx, null);
  assert.equal(m.sample.latency, 1);
});
