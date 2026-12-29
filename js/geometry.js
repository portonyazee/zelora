// Pixel geometry and masked averages shared by the measurements.
export function median(list) {
  if (!list.length) return NaN;
  const s = Float64Array.from(list).sort();
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function fillPolygon(points, width, height, visit) {
  const ys = points.map((p) => p.y);
  const y0 = Math.max(0, Math.ceil(Math.min(...ys)));
  const y1 = Math.min(height - 1, Math.floor(Math.max(...ys)));
  for (let y = y0; y <= y1; y++) {
    const cuts = [];
    points.forEach((p, i) => {
      const q = points[(i + 1) % points.length];
      if (p.y <= y !== q.y <= y) cuts.push(p.x + ((y - p.y) * (q.x - p.x)) / (q.y - p.y));
    });
    cuts.sort((a, b) => a - b);
    for (let k = 0; k + 1 < cuts.length; k += 2) {
      for (let x = Math.max(0, Math.ceil(cuts[k])); x <= Math.min(width - 1, cuts[k + 1]); x++) visit(y * width + x);
    }
  }
}

export function fillDisc(c, r, width, height, visit) {
  for (let y = Math.max(0, Math.ceil(c.y - r)); y <= Math.min(height - 1, c.y + r); y++) {
    for (let x = Math.max(0, Math.ceil(c.x - r)); x <= Math.min(width - 1, c.x + r); x++) {
      if ((x - c.x) ** 2 + (y - c.y) ** 2 <= r * r) visit(y * width + x);
    }
  }
}

/** Local mean over masked pixels in a square of radius r. Returns 0 where nothing is masked. */
export function boxMean(values, mask, width, height, r) {
  const W = width + 1;
  const sum = new Float64Array(W * (height + 1));
  const cnt = new Float64Array(W * (height + 1));
  for (let y = 0; y < height; y++) {
    let s = 0;
    let c = 0;
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (mask[i]) { s += values[i]; c++; }
      sum[(y + 1) * W + x + 1] = sum[y * W + x + 1] + s;
      cnt[(y + 1) * W + x + 1] = cnt[y * W + x + 1] + c;
    }
  }
  const out = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    const top = Math.max(0, y - r) * W;
    const low = Math.min(height, y + r + 1) * W;
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(width, x + r + 1);
      const n = cnt[low + x1] - cnt[top + x1] - cnt[low + x0] + cnt[top + x0];
      if (n) out[y * width + x] = (sum[low + x1] - sum[top + x1] - sum[low + x0] + sum[top + x0]) / n;
    }
  }
  return out;
}

/** Shrinks a mask by r pixels. */
export function erode(mask, width, height, r) {
  const share = boxMean(mask, new Uint8Array(mask.length).fill(1), width, height, r);
  return mask.map((v, i) => (v && share[i] > 0.999 ? 1 : 0));
}
