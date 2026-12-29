// Colour conversion. Everything is measured in CIELAB with a D65 white point.

export const D65 = [0.95047, 1, 1.08883];

const LINEAR = new Float64Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  LINEAR[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}
export const toLinear = (v) => LINEAR[v];

export function linearToXyz(r, g, b) {
  return [
    0.4124564 * r + 0.3575761 * g + 0.1804375 * b,
    0.2126729 * r + 0.7151522 * g + 0.072175 * b,
    0.0193339 * r + 0.119192 * g + 0.9503041 * b,
  ];
}

const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);

export function xyzToLab([x, y, z]) {
  const fx = f(x / D65[0]);
  const fy = f(y);
  const fz = f(z / D65[2]);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export const rgbToLab = (r, g, b) => xyzToLab(linearToXyz(LINEAR[r], LINEAR[g], LINEAR[b]));

export function labToHex([L, a, b]) {
  const fy = (L + 16) / 116;
  const inv = (t) => (t ** 3 > 216 / 24389 ? t ** 3 : (116 * t - 16) / (24389 / 27));
  const x = inv(fy + a / 500) * D65[0];
  const y = inv(fy);
  const z = inv(fy - b / 200) * D65[2];
  const rgb = [
    3.2404542 * x - 1.5371385 * y - 0.4985314 * z,
    -0.969266 * x + 1.8760108 * y + 0.041556 * z,
    0.0556434 * x - 0.2040259 * y + 1.0572252 * z,
  ];
  return '#' + rgb.map((c) => {
    const v = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.max(c, 0) ** (1 / 2.4) - 0.055;
    return Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0');
  }).join('');
}

export const chroma = ([, a, b]) => Math.hypot(a, b);
export const hue = ([, a, b]) => (Math.atan2(b, a) * 180) / Math.PI;
export const deltaE = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);

const multiply = (A, B) => A.map((row) => B[0].map((_, j) => row.reduce((s, v, k) => s + v * B[k][j], 0)));
export const apply = (M, v) => M.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]);

const BRADFORD = [
  [0.8951, 0.2664, -0.1614],
  [-0.7502, 1.7135, 0.0367],
  [0.0389, -0.0685, 1.0296],
];
const BRADFORD_INV = [
  [0.9869929, -0.1470543, 0.1599627],
  [0.4323053, 0.5183603, 0.0492912],
  [-0.0085287, 0.0400428, 0.9684867],
];

// Plain white office paper reflects roughly 85% of light; used to normalise exposure.
const PAPER_Y = 0.85;

/** Light correction matrix from the white paper colour (linear RGB) in the photo. */
export function whiteCorrection(paperLinear) {
  const xyz = linearToXyz(...paperLinear);
  const src = apply(BRADFORD, xyz.map((v) => v / xyz[1]));
  const dst = apply(BRADFORD, D65);
  const scale = [0, 1, 2].map((i) => [0, 1, 2].map((j) => (i === j ? dst[i] / src[i] : 0)));
  const gain = Math.min(2.5, Math.max(0.5, PAPER_Y / xyz[1]));
  return multiply(BRADFORD_INV, multiply(scale, BRADFORD)).map((row) => row.map((v) => v * gain));
}

const encode = (c) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

/** How tinted the light was: chroma of the paper at normal exposure. Daylight is near 0, warm bulbs reach 30 or more. */
export function lightCast(paperLinear) {
  const xyz = linearToXyz(...paperLinear);
  return chroma(xyzToLab(xyz.map((v) => (v / xyz[1]) * PAPER_Y)));
}

/** Applies the correction to RGBA pixels in place. */
export function correctPixels(data, matrix) {
  for (let i = 0; i < data.length; i += 4) {
    const [x, y, z] = apply(matrix, linearToXyz(LINEAR[data[i]], LINEAR[data[i + 1]], LINEAR[data[i + 2]]));
    data[i] = encode(Math.max(0, 3.2404542 * x - 1.5371385 * y - 0.4985314 * z));
    data[i + 1] = encode(Math.max(0, -0.969266 * x + 1.8760108 * y + 0.041556 * z));
    data[i + 2] = encode(Math.max(0, 0.0556434 * x - 0.2040259 * y + 1.0572252 * z));
  }
}

/** Samples white paper around (cx, cy). Throws an Error with a user-facing message. */
export function samplePaper({ data, width, height }, cx, cy) {
  const radius = Math.max(4, Math.round(width * 0.006));
  const sum = [0, 0, 0];
  const lum = [];
  let peak = 0;
  for (let y = Math.max(0, cy - radius); y <= Math.min(height - 1, cy + radius); y++) {
    for (let x = Math.max(0, cx - radius); x <= Math.min(width - 1, cx + radius); x++) {
      const i = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) sum[c] += LINEAR[data[i + c]];
      peak += Math.max(data[i], data[i + 1], data[i + 2]) >= 253 ? 1 : 0;
      lum.push(LINEAR[data[i + 1]]);
    }
  }
  const n = lum.length;
  const mean = sum.map((v) => v / n);
  const xyz = linearToXyz(...mean);
  const avg = lum.reduce((s, v) => s + v, 0) / n;
  const spread = Math.sqrt(lum.reduce((s, v) => s + (v - avg) ** 2, 0) / n) / (avg || 1);
  if (peak / n > 0.2) throw new Error('That spot is overexposed, so its color is lost. Pick a less shiny part of the paper.');
  if (xyz[1] < 0.12) throw new Error('That spot is too dark to be a white reference. Pick paper that is in the light.');
  if (spread > 0.15) throw new Error('That spot touches an edge or a pattern. Pick a plain part of the paper.');
  if (chroma(xyzToLab(xyz)) > 38) throw new Error('That color is too strong for white paper. Try another spot.');
  return mean;
}
