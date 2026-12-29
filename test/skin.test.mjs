import test from 'node:test';
import assert from 'node:assert/strict';
import { findBlemishes, IOD } from '../js/skin.js';

const W = 420;
const H = 420;
const MM = IOD / 62;
/** Plain skin with camera noise and a left-to-right light falloff, plus the given spots {x, y, mm, L, a, stretch}. */
function skin(spots = []) {
  let seed = 7;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  const lab = new Float32Array(W * H * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let [L, a] = [66 + (x / W) * 8 + rand() * 3, 13 + rand() * 2];
    for (const s of spots) {
      const d = Math.hypot((x - s.x) / (s.stretch || 1), y - s.y) / ((s.mm / 2) * MM);
      const k = Math.max(0, Math.min(1, 1.5 - d));
      L += (s.L || 0) * k; a += (s.a || 0) * k;
    }
    lab.set([L, a, 18], (y * W + x) * 3);
  }
  return lab;
}
const mask = new Uint8Array(W * H);
for (let y = 10; y < H - 10; y++) for (let x = 10; x < W - 10; x++) mask[y * W + x] = 1;
const find = (spots) => findBlemishes(skin(spots), mask, W, H);

test('clear skin has no spots', () => {
  const { acne, marks } = find();
  assert.equal(acne.length + marks.length, 0);
});

test('red spots of different sizes are found once each, in the right place', () => {
  const spots = [{ x: 80, y: 90, mm: 2 }, { x: 210, y: 120, mm: 4 }, { x: 330, y: 300, mm: 6 }].map((s) => ({ ...s, a: 11, L: -4 }));
  const { acne, marks } = find(spots);
  assert.equal(acne.length, 3);
  assert.equal(marks.length, 0);
  for (const s of spots) assert.ok(acne.some((f) => Math.hypot(f.x - s.x, f.y - s.y) < 4));
});

test('neighbouring red spots are counted separately', () => {
  const spots = [0, 1, 2, 3].map((k) => ({ x: 170 + (k % 2) * 22, y: 170 + (k >> 1) * 22, mm: 3, a: 12 }));
  assert.equal(find(spots).acne.length, 4);
});

test('a brown mole is a dark mark, not acne', () => {
  const { acne, marks } = find([{ x: 200, y: 200, mm: 3, L: -18, a: 1 }]);
  assert.deepEqual([acne.length, marks.length], [0, 1]);
});

test('blush and creases are ignored', () => {
  assert.equal(find([{ x: 210, y: 210, mm: 26, a: 7 }]).acne.length, 0);
  assert.equal(find([{ x: 210, y: 210, mm: 1.5, a: 9, L: -9, stretch: 12 }]).acne.length, 0);
});
