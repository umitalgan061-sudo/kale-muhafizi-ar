import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { byRole, Formation, roles, roster } from './roster.js';
import { enemyKind, waveComposition } from '../engine/rules.js';

test('Every appearance has a compact local skin and a unique name', () => {
  const all = Object.values(roster);
  assert.equal(all.length, 44);
  assert.equal(new Set(all.map((m) => m.name)).size, all.length);
  assert.equal(Object.values(byRole).flat().length, all.length);
  for (const { id } of all) {
    const b = readFileSync(new URL('../../public/units/' + id + '.glb', import.meta.url));
    assert.ok(b.length <= 400 * 1024, id);
    assert.equal(b.readUInt32LE(8), b.length, id);
    const doc = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)));
    assert.equal(doc.skins[0].joints.length, 14, id);
    assert.ok(
      doc.images.every((img) => img.bufferView != null),
      id,
    );
  }
});
test('New appearances preserve all wave counts, roles and spawn order', () => {
  const f = new Formation(() => 0.47);
  for (let n = 1; n <= 40; n++) {
    const lineup = f.wave(n);
    assert.equal(lineup.length, waveComposition(n).total);
    lineup.forEach((id, i) => assert.equal(roster[id].role, enemyKind(n, i, lineup.length)));
  }
});
test('Exhaust each roster before repeating, including across bag boundaries', () => {
  for (const [role, ids] of Object.entries(byRole)) {
    const f = new Formation(() => 0.23);
    let last;
    for (let cycle = 0; cycle < 3; cycle++) {
      const batch = ids.map(() => f.draw(role));
      assert.notEqual(batch[0], last);
      assert.deepEqual(new Set(batch), new Set(ids));
      last = batch.at(-1);
    }
  }
});
test('A choice applies once for each class at its first eligible wave', () => {
  const f = new Formation(() => 0.25);
  for (const role in roles) f.first[role] = byRole[role].at(-1);
  for (let n = 1; n <= 5; n++) {
    const lineup = f.wave(n);
    for (const [role, { wave }] of Object.entries(roles)) {
      if (n === wave)
        assert.equal(
          lineup.find((id) => roster[id].role === role),
          byRole[role].at(-1),
        );
    }
  }
  assert.deepEqual(f.selected, {});
  assert.equal(f.wave(1)[0], 'grunt');
});
