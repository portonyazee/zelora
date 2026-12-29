import test from 'node:test';
import assert from 'node:assert/strict';
import { apply, deltaE, labToHex, linearToXyz, rgbToLab, samplePaper, whiteCorrection, xyzToLab } from '../js/color.js';
import { decide, rankSeasons, stability, toAxes } from '../js/analyze.js';
import { SEASONS, seasonById } from '../js/seasons.js';

const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} is far from ${b}`);
const lin = (hex) => [1, 3, 5].map((i) => {
  const c = parseInt(hex.slice(i, i + 2), 16) / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

test('sRGB to Lab matches reference values', () => {
  const red = rgbToLab(255, 0, 0);
  near(red[0], 53.24, 0.05); near(red[1], 80.09, 0.05); near(red[2], 67.2, 0.05);
  const white = rgbToLab(255, 255, 255);
  near(white[0], 100, 0.01); near(white[1], 0, 0.02); near(white[2], 0, 0.02);
});

test('Lab to hex round trips', () => {
  assert.equal(labToHex(rgbToLab(201, 129, 104)), '#c98168');
});

test('white paper removes the colour of the light', () => {
  const skin = lin('#c69478');
  const target = xyzToLab(linearToXyz(...skin));
  for (const light of [[1, 0.8, 0.55], [0.75, 0.88, 1]]) {
    const seen = skin.map((v, i) => v * light[i]);
    const fixed = xyzToLab(apply(whiteCorrection(light.map((v) => v * 0.85)), linearToXyz(...seen)));
    const before = deltaE(xyzToLab(linearToXyz(...seen)), target);
    assert.ok(deltaE(fixed, target) < before * 0.3, `before ${before}, after ${deltaE(fixed, target)}`);
  }
});

test('overexposed, dark, or colourful reference points are rejected', () => {
  const flat = (r, g, b) => ({ width: 40, height: 40, data: Uint8ClampedArray.from({ length: 6400 }, (_, i) => [r, g, b, 255][i % 4]) });
  assert.throws(() => samplePaper(flat(255, 255, 255), 20, 20), /overexposed/);
  assert.throws(() => samplePaper(flat(40, 40, 40), 20, 20), /too dark/);
  assert.throws(() => samplePaper(flat(220, 60, 40), 20, 20), /too strong/);
  assert.equal(samplePaper(flat(225, 215, 195), 20, 20).length, 3);
});

test('every season wins at its own centre and has full data', () => {
  assert.equal(SEASONS.length, 12);
  for (const s of SEASONS) {
    const [temp, value, clarity] = s.axes;
    assert.equal(rankSeasons({ temp, value, clarity })[0].id, s.id);
    assert.ok(seasonById(s.opposite));
    assert.equal(s.palette.length, 10);
    s.palette.forEach((c) => assert.match(c.hex, /^#[0-9A-F]{6}$/));
  }
});

test('every season is reachable from plausible skin colours', () => {
  const found = new Set();
  for (let L = 32; L <= 80; L += 3) for (let C = 12; C <= 32; C += 2) for (let h = 40; h <= 72; h += 2) {
    for (const hair of [16, 25, 38, 58]) found.add(rankSeasons(toAxes({ L, C, h }, hair, 25))[0].id);
  }
  assert.equal(found.size, 12, [...found].join(', '));
});

test('simulation is repeatable and drops as error grows', () => {
  const skin = { L: 62, C: 20, h: 66 };
  const small = stability(skin, 16, 25, { L: 1, C: 0.5, h: 1 });
  const large = stability(skin, 16, 25, { L: 8, C: 4, h: 10 });
  assert.deepEqual(small, stability(skin, 16, 25, { L: 1, C: 0.5, h: 1 }));
  assert.ok(small[0].share > large[0].share);
});

const photo = (lab, calibrated = true) => ({
  skin: { lab, L: lab[0], C: Math.hypot(lab[1], lab[2]), h: (Math.atan2(lab[2], lab[1]) * 180) / Math.PI },
  hairL: 16, eye: [18, 3, 3], calibrated, sigma: { L: 3, C: 1.5, h: 5 },
});

test('average measured skin (Xiao et al. 2017) reads as neutral undertone', () => {
  const { axes } = decide([photo([58.4, 11.35, 16.28])]);
  near(axes.temp, 0, 0.05);
});

test('agreeing photos steady the result, disagreeing photos do not', () => {
  const one = decide([photo([60, 10, 22])]);
  const three = decide([photo([60, 10, 22]), photo([60.5, 10, 22]), photo([59.5, 10, 22])]);
  const mixed = decide([photo([60, 10, 22]), photo([72, 18, 14]), photo([48, 10, 24])]);
  assert.ok(three.sigma.h < one.sigma.h);
  assert.ok(mixed.sigma.h > one.sigma.h);
});

test('photos with white paper outrank photos without it', () => {
  const r = decide([photo([60, 10, 22]), photo([60, 20, 10], false)]);
  assert.equal(r.used, 1);
  near(r.skin.lab[1], 10, 1e-9);
});
