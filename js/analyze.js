// Measurement engine. Pure maths without the DOM, so Node can test it.
// Input is scaled so the pupils are IOD pixels apart, which keeps results independent of photo size.
import { apply, chroma, hue, linearToXyz, toLinear, xyzToLab } from './color.js';
import { fillDisc, fillPolygon, median } from './geometry.js';
import { FACE_SKIN, hasAccessory, IOD, skinMetrics } from './skin.js';
import { SEASONS, seasonById } from './seasons.js';

export { IOD };

// Classes of the MediaPipe selfie multiclass segmentation model.
export const HAIR = 1;

const REGIONS = {
  forehead: [67, 109, 10, 338, 297, 299, 337, 151, 108, 69],
  cheekA: [116, 117, 118, 101, 36, 205, 187, 123],
  cheekB: [345, 346, 347, 330, 266, 425, 411, 352],
  underA: [229, 230, 231, 120, 119],
  underB: [449, 450, 451, 349, 348],
};
const DISCS = { nose: [[195, 0.09], [5, 0.11]], chin: [[199, 0.15]] };

const clamp = (v, lo = -1, hi = 1) => Math.min(hi, Math.max(lo, v));
const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);

function collectRegions(pts, labels, width, height) {
  const out = {};
  for (const [name, ids] of Object.entries(REGIONS)) {
    out[name] = [];
    fillPolygon(ids.map((i) => pts[i]), width, height, (i) => out[name].push(i));
  }
  for (const [name, discs] of Object.entries(DISCS)) {
    const seen = new Set();
    discs.forEach(([id, r]) => fillDisc(pts[id], r * IOD, width, height, (i) => seen.add(i)));
    out[name] = [...seen];
  }
  // Drop hair, glasses, and fabric. A region that is mostly covered is not used at all.
  for (const name of Object.keys(out)) {
    const visible = labels ? out[name].filter((i) => labels[i] === FACE_SKIN) : out[name];
    out[name] = visible.length < Math.max(30, out[name].length * 0.3) ? [] : visible;
  }
  return out;
}

/** Median Lab after dropping shine, stray hair, and hard shadows. */
function skinColor(lab, idx) {
  const L = idx.map((i) => lab[i * 3]);
  const mid = median(L);
  const mad = Math.max(1.5, median(L.map((v) => Math.abs(v - mid))));
  const keep = idx.filter((_, k) => Math.abs(L[k] - mid) < 2.5 * mad);
  return [0, 1, 2].map((c) => median(keep.map((i) => lab[i * 3 + c])));
}

function irisColor(lab, pts, width, height) {
  const picks = [];
  for (const [center, edge, top, bottom] of [[468, 469, 159, 145], [473, 474, 386, 374]]) {
    const r = dist(pts[center], pts[edge]);
    fillDisc(pts[center], r * 0.85, width, height, (i) => {
      const x = i % width;
      const y = (i / width) | 0;
      const d = Math.hypot(x - pts[center].x, y - pts[center].y);
      if (d > r * 0.45 && y > pts[top].y + 2 && y < pts[bottom].y - 2 && lab[i * 3] < 75) picks.push(i);
    });
  }
  return picks.length < 20 ? null : [0, 1, 2].map((c) => median(picks.map((i) => lab[i * 3 + c])));
}

// hue and skinL: facial means of 960 people (187 Caucasian, 202 Chinese, 145 Kurdish, 426 Thai), forehead and cheek
// averaged and weighted by participants, from Xiao et al. 2017, Table 2: L* 58.4, a* 11.4, b* 16.3, so hue is 55.1.
// The hue span is about 1.5 standard deviations. The lightness span is wider because phone exposure varies.
// chroma, hairL, and contrast are heuristics: phones render skin more saturated than a spectrophotometer reads it.
export const AXES = {
  hue: { mid: 55.1, span: 10 },
  skinL: { mid: 58.4, span: 12 },
  hairL: { mid: 30, span: 25 },
  chroma: { mid: 23, span: 8 },
  contrast: { mid: 44, span: 18 },
};
const axis = (v, { mid, span }) => clamp((v - mid) / span);

export function toAxes(skin, hairL, eyeL) {
  const dark = eyeL == null ? hairL : hairL * 0.6 + eyeL * 0.4;
  return {
    temp: axis(skin.h, AXES.hue),
    value: 0.65 * axis(skin.L, AXES.skinL) + 0.35 * axis(hairL, AXES.hairL),
    clarity: 0.5 * axis(skin.C, AXES.chroma) + 0.5 * axis(skin.L - dark, AXES.contrast),
  };
}

export function rankSeasons({ temp, value, clarity }) {
  return SEASONS
    .map((s) => ({ id: s.id, d: 1.3 * (s.axes[0] - temp) ** 2 + (s.axes[1] - value) ** 2 + 0.6 * (s.axes[2] - clarity) ** 2 }))
    .sort((a, b) => a.d - b.d);
}

/**
 * Shifts the measurement randomly by its estimated error and counts how often each season wins.
 * The seed is fixed so the same photo always gives the same result.
 */
export function stability(skin, hairL, eyeL, sigma, runs = 600) {
  let seed = 20260101;
  const rand = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  const wins = {};
  for (let i = 0; i < runs; i++) {
    const s = { L: skin.L + gauss() * sigma.L, C: skin.C + gauss() * sigma.C, h: skin.h + gauss() * sigma.h };
    const top = rankSeasons(toAxes(s, hairL, eyeL))[0].id;
    wins[top] = (wins[top] || 0) + 1;
  }
  return Object.entries(wins).map(([id, n]) => ({ id, share: n / runs })).sort((a, b) => b.share - a.share);
}

/**
 * Measures one photo.
 * @param image {data,width,height} RGBA, scaled to IOD
 * @param pts 478 landmarks in pixels of this image
 * @param labels segmentation class per pixel, or null
 * @param opts {correction, cast, hairL, upscale} hairL null = read hair from the photo; upscale = enlargement from the original
 */
export function measure(image, pts, labels, { correction = null, cast = 0, hairL = null, upscale = 1 }) {
  const { data, width, height } = image;
  const lab = new Float32Array(width * height * 3);
  for (let i = 0; i < width * height; i++) {
    let xyz = linearToXyz(toLinear(data[i * 4]), toLinear(data[i * 4 + 1]), toLinear(data[i * 4 + 2]));
    if (correction) xyz = apply(correction, xyz);
    lab.set(xyzToLab(xyz), i * 3);
  }

  const regions = collectRegions(pts, labels, width, height);
  if (!regions.cheekA.length || !regions.cheekB.length) {
    throw new Error('Both cheeks need to be visible. Move hair, a mask, or hands away and try again.');
  }
  const color = {};
  for (const [name, idx] of Object.entries(regions)) if (idx.length) color[name] = skinColor(lab, idx);
  const baseNames = ['forehead', 'cheekA', 'cheekB', 'chin'].filter((k) => color[k]);
  const base = baseNames.map((k) => color[k]);
  const skinLab = [0, 1, 2].map((c) => median(base.map((v) => v[c])));
  const skin = describe(skinLab);
  const eye = irisColor(lab, pts, width, height);

  const warnings = [];
  let hair = null;
  if (hairL == null && labels) {
    const idx = [];
    labels.forEach((v, i) => { if (v === HAIR) idx.push(i); });
    if (idx.length > IOD * IOD * 0.12) hair = skinColor(lab, idx);
  }
  if (hairL == null && !hair) warnings.push('Your hair was not visible, so black was assumed. Choose your natural color on the start page if that is wrong.');
  const hairLight = hairL ?? hair?.[0] ?? 16;

  const all = [...regions.forehead, ...regions.cheekA, ...regions.cheekB, ...regions.chin, ...regions.nose];
  const clipped = all.filter((i) => Math.max(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) >= 253).length / all.length;
  const sideGap = Math.abs(color.cheekA[0] - color.cheekB[0]);
  const yaw = dist(pts[1], pts[234]) / dist(pts[1], pts[454]);
  const roll = Math.abs(Math.atan2(pts[473].y - pts[468].y, pts[473].x - pts[468].x) * 180) / Math.PI;

  let faults = 0;
  const fault = (bad, text) => { if (bad) { warnings.push(text); faults++; } };
  if (!correction) warnings.push('No white paper was used, so the color of your lighting is part of this result.');
  if (cast > 14) warnings.push('Your lighting was strongly tinted. The paper corrected most of it, but daylight gives a better reading.');
  fault(sideGap > 7, 'One side of your face is much brighter. Facing a window gives more even light.');
  fault(clipped > 0.03, 'Parts of your face are overexposed.');
  fault(skin.L < 28, 'Your face is very dark in this photo. Try somewhere brighter.');
  fault(skin.h > 74, 'This photo leans yellow, probably from warm lighting.');
  fault(skin.h < 36, 'This photo leans red, probably from blush, lighting, or a filter.');
  fault(yaw < 0.6 || yaw > 1.67, 'Your head is turned. A straight-on photo is more reliable.');
  fault(Math.min(roll, 180 - roll) > 15, 'Your head is tilted. Keep it upright for a better reading.');
  if (!regions.forehead.length) warnings.push('Your forehead is covered, so only cheeks and chin were measured.');
  if (labels && hasAccessory(pts, labels, width, height)) warnings.push('Glasses or another accessory was found. Take it off for the skin reading, because its edges can look like spots.');
  if (upscale > 2.2) warnings.push('Your face is small in this photo, so small blemishes may be missed. Move closer for the skin reading.');

  const hueGap = median(base.map((v) => Math.abs(hue(v) - skin.h)));
  const rough = 1 + 0.25 * faults;
  return {
    skin, hair, hairL: hairLight, eye, warnings, regions,
    calibrated: !!correction,
    sigma: {
      L: (correction ? 3 : 6) * rough,
      C: (correction ? 1.5 : 3) * rough,
      // Correcting strongly tinted light leaves a larger hue error behind.
      h: Math.hypot(correction ? 4.5 + cast * 0.15 : 7.5, hueGap) * rough,
    },
    metrics: skinMetrics({ lab, pts, labels, regions, color, baseNames, skin, width, height }),
  };
}

const describe = (lab) => ({ lab, L: lab[0], C: chroma(lab), h: hue(lab) });
const mean = (list) => list.reduce((s, v) => s + v, 0) / list.length;
const spread = (list) => { const m = mean(list); return Math.sqrt(mean(list.map((v) => (v - m) ** 2))); };

/** Combines one or more photos into a season. Paper-corrected photos win over uncorrected ones. */
export function decide(photos) {
  const trusted = photos.filter((p) => p.calibrated);
  const used = trusted.length ? trusted : photos;
  const skin = describe([0, 1, 2].map((c) => mean(used.map((p) => p.skin.lab[c]))));
  const hairL = mean(used.map((p) => p.hairL));
  const eyes = used.filter((p) => p.eye);
  const eyeL = eyes.length ? mean(eyes.map((p) => p.eye[0])) : null;
  // More photos shrink random error, but never below 60%: the camera's own bias stays. Disagreement widens it again.
  const shrink = Math.max(0.6, 1 / Math.sqrt(used.length));
  const sigma = Object.fromEntries(['L', 'C', 'h'].map((k) => [
    k, Math.max(mean(used.map((p) => p.sigma[k])) * shrink, spread(used.map((p) => p.skin[k]))),
  ]));

  const votes = stability(skin, hairL, eyeL, sigma);
  const families = {};
  for (const v of votes) {
    const family = seasonById(v.id).family;
    families[family] = (families[family] || 0) + v.share;
  }
  const ranked = Object.entries(families).map(([name, share]) => ({ name, share })).sort((a, b) => b.share - a.share);
  return {
    skin, used: used.length, calibrated: trusted.length > 0, axes: toAxes(skin, hairL, eyeL), votes, sigma,
    family: ranked[0],
    second: ranked[1] ?? null,
    season: votes.find((v) => seasonById(v.id).family === ranked[0].name).id,
  };
}
