// Skin readings. Sizes are in millimetres, assuming an average adult pupil distance of 62 mm.
import { deltaE } from './color.js';
import { boxMean, erode, fillDisc, fillPolygon, median } from './geometry.js';

/** Working scale: pixels between the pupils. */
export const IOD = 220;
export const FACE_SKIN = 3;
export const ACCESSORY = 5;
const MM = IOD / 62;
const px = (mm) => Math.max(1, Math.round(mm * MM));

const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
// Parts that are red or dark by nature, with the margin in mm to keep clear around each.
const FEATURES = [
  { margin: 3.5, ids: [130, 25, 110, 24, 23, 22, 26, 112, 243, 190, 56, 28, 27, 29, 30, 247] },
  { margin: 3.5, ids: [359, 255, 339, 254, 253, 252, 256, 341, 463, 414, 286, 258, 257, 259, 260, 467] },
  { margin: 2, ids: [70, 63, 105, 66, 107, 55, 65, 52, 53, 46] },
  { margin: 2, ids: [300, 293, 334, 296, 336, 285, 295, 282, 283, 276] },
  { margin: 2.5, ids: [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185] },
  { margin: 2.5, ids: [64, 98, 97, 2, 326, 327, 294, 19] },
];
// Smile lines, crow's feet, inner eye corners, the crease under the lip, and the shiny nose.
// Shading and reflections here look like spots, so only clear ones count.
const CREASES = [
  [198, 129, 203, 206, 216, 212], [420, 358, 423, 426, 436, 432],
  [130, 226, 35, 143], [359, 446, 265, 372],
  [243, 244, 245, 188], [463, 464, 465, 412],
  [182, 18, 406], [61, 186], [291, 410],
  [168, 6, 197, 195, 5, 4], [131, 49], [360, 279],
];

function markNear(points, r, width, height, target) {
  for (let k = 0; k + 1 < points.length; k++) {
    const [p, q] = [points[k], points[k + 1]];
    const steps = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / (r / 2)));
    for (let t = 0; t <= steps; t++) {
      fillDisc({ x: p.x + ((q.x - p.x) * t) / steps, y: p.y + ((q.y - p.y) * t) / steps }, r, width, height, (i) => { target[i] = 1; });
    }
  }
}

/** Every visible patch of facial skin up to the hairline, minus eyes, brows, lips, nostrils, hair, and glasses. */
export function faceMask(pts, labels, width, height) {
  const mask = new Uint8Array(width * height);
  fillPolygon(OVAL.map((i) => pts[i]), width, height, (i) => { mask[i] = !labels || labels[i] === FACE_SKIN ? 1 : 0; });
  if (labels) {
    // The landmark model stops short of the hairline, so the segmentation fills in the upper forehead.
    const brow = Math.min(pts[105].y, pts[334].y);
    const [left, right] = [pts[54].x, pts[284].x].sort((a, b) => a - b);
    for (let y = 0; y < brow; y++) for (let x = Math.ceil(left); x < right; x++) if (labels[y * width + x] === FACE_SKIN) mask[y * width + x] = 1;
  }
  const off = new Uint8Array(width * height);
  for (const { ids, margin } of FEATURES) {
    const ring = ids.map((i) => pts[i]);
    fillPolygon(ring, width, height, (i) => { off[i] = 1; });
    markNear([...ring, ring[0]], margin * MM, width, height, off);
  }
  if (labels) {
    // Frames cast thin shadows, so keep well clear of glasses.
    const near = boxMean(labels.map((v) => (v === ACCESSORY ? 1 : 0)), new Uint8Array(labels.length).fill(1), width, height, px(3));
    near.forEach((v, i) => { if (v > 0) off[i] = 1; });
  }
  return erode(mask, width, height, px(2.2)).map((v, i) => (off[i] ? 0 : v));
}

/** True when glasses or another accessory covers a visible part of the face. */
export function hasAccessory(pts, labels, width, height) {
  let [all, covered] = [0, 0];
  fillPolygon(OVAL.map((i) => pts[i]), width, height, (i) => { all++; if (labels[i] === ACCESSORY) covered++; });
  return covered > all * 0.008;
}

export function creaseMask(pts, width, height) {
  const mask = new Uint8Array(width * height);
  CREASES.forEach((ids) => markNear(ids.map((i) => pts[i]), 4 * MM, width, height, mask));
  return mask;
}

const noise = (list) => { const m = median(list); return 1.4826 * median(list.map((v) => Math.abs(v - m))); };

/** Connected area around a peak that stays above `floor`, with its size in mm, elongation, and share cut off by the window. */
function grow(rise, mask, width, peak, floor) {
  const cx = peak % width;
  const cy = (peak / width) | 0;
  const reach = px(6);
  const seen = new Set([peak]);
  const queue = [peak];
  let [sx, sy, sxx, syy, sxy, edge] = [0, 0, 0, 0, 0, 0];
  while (queue.length) {
    const k = queue.pop();
    const dx = (k % width) - cx;
    const dy = ((k / width) | 0) - cy;
    sx += dx; sy += dy; sxx += dx * dx; syy += dy * dy; sxy += dx * dy;
    if (Math.abs(dx) >= reach || Math.abs(dy) >= reach) { edge++; continue; }
    for (const n of [k - 1, k + 1, k - width, k + width]) {
      if (mask[n] && !seen.has(n) && rise[n] > floor) { seen.add(n); queue.push(n); }
    }
  }
  const n = seen.size;
  const [mx, my] = [sx / n, sy / n];
  const [vx, vy, vxy] = [sxx / n - mx * mx, syy / n - my * my, sxy / n - mx * my];
  const root = Math.sqrt(((vx - vy) / 2) ** 2 + vxy * vxy);
  return {
    x: cx + mx, y: cy + my, seen, edge: edge / n,
    size: (2 * Math.sqrt(n / Math.PI)) / MM,
    long: Math.sqrt(((vx + vy) / 2 + root + 0.08) / Math.max(0.08, (vx + vy) / 2 - root + 0.08)),
  };
}

/**
 * Finds small round spots where `values` rise above the skin right around them.
 * The background is estimated twice, the second time without the spots, so clusters do not hide each other.
 */
function findSpots(values, mask, width, height, { min, sigmas, largest, split = false }, creases, glare) {
  const inside = [];
  mask.forEach((v, i) => { if (v) inside.push(i); });
  if (inside.length < 500) return [];
  const small = boxMean(values, mask, width, height, px(0.5));
  let around = boxMean(values, mask, width, height, px(8));
  // Glare washes out red, which would make the normal skin beside it look inflamed.
  const calm = mask.map((v, i) => (v && !glare?.[i] && small[i] - around[i] < min * 0.4 ? 1 : 0));
  around = boxMean(values, calm, width, height, px(8));
  const rise = new Float32Array(values.length);
  for (const i of inside) rise[i] = around[i] ? small[i] - around[i] : 0;
  const cut = Math.max(min, sigmas * noise(inside.filter((_, k) => k % 7 === 0).map((i) => rise[i])));

  const taken = new Uint8Array(values.length);
  const spots = [];
  for (const i of inside.filter((k) => rise[k] > cut).sort((a, b) => rise[b] - rise[a])) {
    if (taken[i]) continue;
    let shape = grow(rise, mask, width, i, rise[i] * 0.5);
    // In a cluster the half-height outline swallows the neighbours, so strong peaks get a second, tighter outline.
    if (split && !creases?.[i] && rise[i] > cut * 1.3 && (shape.size > largest || shape.long > 2.2 || shape.edge > 0.12)) {
      const tight = grow(rise, mask, width, i, rise[i] * 0.72);
      if (tight.size >= 1.5 && tight.long <= 1.8) shape = tight;
    }
    const { x, y, size, long, edge, seen } = shape;
    const r = Math.max(px(1.6), (size / 2) * MM * 1.35);
    // Everything under this spot belongs to it, whether or not it is kept.
    seen.forEach((k) => { taken[k] = 1; });
    fillDisc({ x, y }, r + px(0.8), width, height, (k) => { taken[k] = 1; });
    // Long thin shapes are creases or hairs; shapes that run off the window are shading.
    if (size < 0.9 || size > largest || long > 2.2 || edge > 0.12) continue;
    // Wide, faint patches are blush or shading rather than a spot.
    if (rise[i] < cut * (1 + 0.15 * Math.max(0, size - 3.5))) continue;
    if (spots.some((o) => Math.hypot(o.x - x, o.y - y) < Math.max(o.r, r * 0.6))) continue;
    if (creases?.[i] && (rise[i] < cut * 1.8 || long > 1.6)) continue;
    spots.push({ x, y, r, size, rise: rise[i] });
  }
  return spots;
}

/** Red bumps (likely acne) and dark marks (old marks, moles, freckles), without counting one spot twice. */
export function findBlemishes(lab, mask, width, height, creases = null) {
  const red = new Float32Array(width * height);
  const dark = new Float32Array(width * height);
  for (let i = 0; i < red.length; i++) { red[i] = lab[i * 3 + 1]; dark[i] = -lab[i * 3]; }
  const tone = median(Array.from(dark).filter((_, i) => mask[i]));
  const glare = dark.map((v, i) => (mask[i] && v < tone - 9 ? 1 : 0));
  const acne = findSpots(red, mask, width, height, { min: 4, sigmas: 3.2, largest: 11, split: true }, creases, glare);
  const marks = findSpots(dark, mask, width, height, { min: 6, sigmas: 3.2, largest: 6 }, creases, glare)
    .filter((m) => !acne.some((a) => Math.hypot(a.x - m.x, a.y - m.y) < a.r + px(1)));
  return { acne, marks };
}

const level = (v, [low, high]) => (v < low ? 0 : v < high ? 1 : 2);
const mean = (list) => list.reduce((s, v) => s + v, 0) / list.length;

/** Names the part of the face with the most spots, as seen in the photo. */
function busiestZone(spots, pts) {
  const count = {};
  for (const s of spots) {
    const zone = s.y < Math.min(pts[105].y, pts[334].y) ? 'forehead'
      : s.y > (pts[61].y + pts[291].y) / 2 ? 'chin and jaw'
        : s.x > pts[129].x && s.x < pts[358].x ? 'nose'
          : s.x <= pts[129].x ? 'left cheek in the photo' : 'right cheek in the photo';
    count[zone] = (count[zone] || 0) + 1;
  }
  const top = Object.entries(count).sort((a, b) => b[1] - a[1])[0];
  return top && spots.length >= 3 && top[1] >= spots.length * 0.4 ? top[0] : null;
}

export function skinMetrics({ lab, pts, labels, regions, color, baseNames, skin, width, height }) {
  const mask = faceMask(pts, labels, width, height);
  // Pixels far darker than skin are stubble, stray hair, or frames.
  const usable = [];
  mask.forEach((v, i) => { if (v && lab[i * 3] > skin.L - 30) usable.push(i); else mask[i] = 0; });
  const light = Float32Array.from({ length: width * height }, (_, i) => lab[i * 3]);
  const fine = boxMean(light, mask, width, height, px(0.8));
  const { acne, marks } = findBlemishes(lab, mask, width, height, creaseMask(pts, width, height));

  const redIdx = usable.filter((i) => lab[i * 3 + 1] > skin.lab[1] + 5 && lab[i * 3] < skin.L + 14);
  const shineIdx = usable.filter((i) => lab[i * 3] > skin.L + 13 && Math.hypot(lab[i * 3 + 1], lab[i * 3 + 2]) < skin.C * 0.9);
  const cheeks = [...regions.cheekA, ...regions.cheekB].filter((i) => mask[i]);
  const pct = (idx) => (idx.length / usable.length) * 100;
  const tone = median(baseNames.map((k) => deltaE(color[k], skin.lab)));
  const under = [['cheekA', 'underA'], ['cheekB', 'underB']].filter(([, u]) => color[u]).map(([c, u]) => color[c][0] - color[u][0]);

  const make = (id, value, unit, cuts, area) => ({ id, value, unit, cuts, level: level(value, cuts), ...area });
  const list = [
    make('acne', acne.length, 'found', [5, 15], { spots: acne, zone: busiestZone(acne, pts) }),
    make('marks', marks.length, 'found', [4, 15], { spots: marks, zone: busiestZone(marks, pts) }),
    make('redness', pct(redIdx), '% area', [8, 22], { idx: redIdx }),
    make('shine', pct(shineIdx), '% area', [4, 12], { idx: shineIdx }),
    make('evenness', tone, 'ΔE', [3, 6], { idx: baseNames.flatMap((k) => regions[k]) }),
    make('texture', mean(cheeks.map((i) => Math.abs(light[i] - fine[i]))), 'ΔL', [0.8, 1.6], { idx: cheeks }),
  ];
  if (under.length) list.push(make('undereye', Math.max(0, mean(under)), 'ΔL', [4, 9], { idx: [...regions.underA, ...regions.underB] }));
  return list;
}
