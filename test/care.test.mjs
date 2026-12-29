import test from 'node:test';
import assert from 'node:assert/strict';
import { careplan } from '../js/care.js';

const IDS = ['acne', 'marks', 'redness', 'shine', 'evenness', 'texture', 'undereye'];
const plan = (levels, opts) => careplan(IDS.map((id) => ({ id, level: levels[id] || 0 })), opts);
const ids = (p) => p.picks.map((g) => g.id);

test('clear skin only gets the basics', () => {
  const p = plan({});
  assert.deepEqual(ids(p), []);
  assert.deepEqual(p.evening, ['Cleanser', 'Moisturizer']);
});

test('main concerns lead to the matching ingredient', () => {
  assert.ok(ids(plan({ acne: 1 })).includes('benzoyl'));
  assert.equal(ids(plan({ marks: 2 }))[0], 'niacinamide');
  assert.equal(ids(plan({ redness: 1 }))[0], 'azelaic');
  assert.equal(ids(plan({ texture: 2 }))[0], 'retinoid');
});

test('safety rules hold for every combination of readings', () => {
  for (let n = 0; n < 3 ** IDS.length; n++) {
    const levels = Object.fromEntries(IDS.map((id, k) => [id, Math.floor(n / 3 ** k) % 3]));
    for (const opts of [{}, { sensitive: true }, { pregnant: true }, { sensitive: true, pregnant: true }]) {
      const p = plan(levels, opts);
      assert.ok(p.picks.length <= 3);
      assert.ok(p.picks.filter((g) => g.strong).length <= 1);
      if (opts.sensitive || levels.redness === 2) assert.ok(!p.picks.some((g) => g.strong));
      if (opts.pregnant) assert.ok(!ids(p).includes('retinoid') && !ids(p).includes('salicylic'));
      assert.equal(p.morning.at(-1), 'Sunscreen');
      p.picks.forEach((g) => assert.ok(g.reasons.length));
    }
  }
});
