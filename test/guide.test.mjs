import test from 'node:test';
import assert from 'node:assert/strict';
import { advise, guideLayout, guideShape } from '../js/guide.js';

const LIGHT = { room: 120, face: 150 };
/** A face as a cross of five landmarks; size 1 fills the oval as intended. */
function face({ oval }, { size = 1, dx = 0, turn = 0, tilt = 0 } = {}) {
  const h = oval.ry * 0.76 * size;
  const w = h * 0.75;
  const at = (x, y) => ({
    x: oval.cx + dx + x * Math.cos(tilt) - y * Math.sin(tilt),
    y: oval.cy + 0.12 * oval.ry + x * Math.sin(tilt) + y * Math.cos(tilt),
  });
  return { 10: at(0, -h), 152: at(0, h), 234: at(-w, 0), 454: at(w, 0), 1: at(turn * w, 0) };
}

test('oval and paper stay inside the picture and never overlap', () => {
  for (const [w, h] of [[1280, 720], [640, 480], [1920, 1440], [1440, 1920], [720, 1280], [480, 640]]) {
    for (const withPaper of [false, true]) {
      const { oval, paper } = guideLayout(w, h, withPaper);
      assert.ok(oval.cx - oval.rx >= 0 && oval.cy - oval.ry >= 0 && oval.cy + oval.ry <= h);
      assert.ok(!/NaN|undefined/.test(Object.values(guideShape(oval, h)).join()));
      assert.equal(Boolean(paper), withPaper);
      if (paper) assert.ok(paper.y > oval.cy + oval.ry && paper.x >= 0 && paper.x + paper.w <= w && paper.y + paper.h <= h && paper.h > 0.1 * h);
    }
  }
});

test('names the one thing to fix', () => {
  const g = guideLayout(1280, 720);
  const say = (options, light = LIGHT) => advise(face(g, options), light, g).text;
  assert.equal(advise(face(g), LIGHT, g).ok, true);
  assert.match(advise(null, LIGHT, g).text, /inside the outline/);
  assert.match(say({ size: 0.5 }), /closer/);
  assert.match(say({ size: 1.4 }), /back/);
  assert.match(say({ dx: 100 }), /Center/);
  assert.match(say({ turn: 0.4 }), /straight/);
  assert.match(say({ tilt: 0.3 }), /upright/);
  assert.match(say({}, { room: 30, face: 40 }), /dark/);
  assert.match(say({}, { room: 200, face: 250 }), /bright/);
});

test('deep skin in good light is not called dark', () => {
  const g = guideLayout(1280, 720);
  assert.equal(advise(face(g), { room: 110, face: 50 }, g).ok, true);
});
