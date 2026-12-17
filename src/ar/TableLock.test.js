import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TableLock } from './TableLock.js';

// Exercise the real lifecycle methods without camera, DOM or OpenCV.
function fixture() {
  const messages = [], poses = [];
  const lock = Object.assign(Object.create(TableLock.prototype), {
    epoch: 1, busy: false, ready: true, active: true, pending: null,
    canvas: { width: 4, height: 4 },
    ctx: { getImageData: () => ({ data: new Uint8Array(64) }) },
    worker: { postMessage: (message) => messages.push(message) },
    receive: (data) => poses.push(data),
  });
  return { lock, messages, poses };
}

test('reacquire keeps the outstanding frame slot until the stale response arrives', () => {
  const { lock, messages, poses } = fixture();
  lock.send();
  lock.reacquire();
  lock.reacquire();
  lock.send();
  assert.equal(messages.length, 1);
  assert.equal(lock.busy, true);
  lock.handleMessage({ type: 'pose', epoch: 1 });
  assert.equal(lock.busy, false);
  assert.equal(poses.length, 0);
  lock.send();
  assert.equal(messages.length, 2);
  assert.equal(messages[1].epoch, 3);
  lock.handleMessage({ type: 'pose', epoch: 1 });
  assert.equal(lock.busy, true);
  lock.handleMessage({ type: 'pose', epoch: 3 });
  assert.equal(poses.length, 1);
  assert.equal(lock.busy, false);
});

test('new registration is deferred until the old frame and queued reset complete', () => {
  const { lock, messages, poses } = fixture();
  lock.send();
  lock.clear();
  const points = [{ x: 0.2, y: 0.2 }];
  lock.pending = points;
  lock.flushRegistration();
  assert.equal(messages.length, 2);
  assert.equal(messages[1].reset, true);
  lock.handleMessage({ type: 'lost', epoch: 1 });
  assert.equal(messages.length, 3);
  assert.equal(messages[2].points, points);
  assert.equal(messages[2].epoch, 2);
  assert.equal(poses.length, 0);
  assert.equal(lock.busy, true);
  lock.handleMessage({ type: 'registered', epoch: 2 });
  assert.equal(poses.length, 1);
  assert.equal(lock.busy, false);
});

test('reacquisition does not reset the worker timeout clock', () => {
  const { lock } = fixture();
  lock.send();
  lock.inFlightAt = performance.now() - 7000;
  const sent = lock.inFlightAt;
  lock.reacquire();
  assert.equal(lock.inFlightAt, sent);
  let failed = false;
  lock.fail = () => { failed = true; };
  lock.update(performance.now());
  assert.equal(failed, true);
});

test('old errors cannot discard a newer registration', () => {
  const { lock, messages } = fixture();
  lock.send();
  lock.clear();
  lock.pending = [{ x: 0.3, y: 0.4 }];
  lock.fail = () => assert.fail('stale error must not fail new session');
  lock.handleMessage({ type: 'error', epoch: 1 });
  assert.equal(messages.at(-1).epoch, 2);
  assert.equal(lock.busy, true);
});
