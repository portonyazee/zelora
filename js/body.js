// Body shape from tape measurements, based on the FFIT cut-offs (Simmons, Istook and Devarajan 2004), in inches.
// FFIT's "spoon" also needs a high-hip measurement, so here it falls under triangle or bottom hourglass.
export const CM_PER_INCH = 2.54;

export const SHAPES = {
  hourglass: {
    name: 'Hourglass', summary: 'Bust and hips are close in size, with a clearly narrower waist.',
    tips: ['Wrap tops, belts, and high-waisted cuts follow the waist you have.', 'Stretch or bias-cut fabric fits both bust and hips without gaping at the waist.', 'Boxy cuts work too. Tuck in the front if you want the waist to show.'],
  },
  topHourglass: {
    name: 'Top hourglass', summary: 'A defined waist, with the bust somewhat fuller than the hips.',
    tips: ['V-necks and open collars keep the upper half light.', 'Fit shirts to the bust, then have the waist taken in.', 'Wide-leg or A-line bottoms balance the two halves.'],
  },
  bottomHourglass: {
    name: 'Bottom hourglass', summary: 'A defined waist, with the hips somewhat fuller than the bust.',
    tips: ['Fit trousers to the hips, then have the waist taken in.', 'Boat necks, collars, and detailed sleeves add interest up top.', 'A-line skirts and straight-leg trousers skim the hips.'],
  },
  triangle: {
    name: 'Triangle', summary: 'Hips are the widest measurement, with a gentler curve at the waist.',
    tips: ['Structured shoulders, layers, or a statement scarf balance the hips.', 'Straight or wide-leg trousers fall cleanly from the hips.', 'Jackets that end above or below the widest point of the hips sit best.'],
  },
  invertedTriangle: {
    name: 'Inverted triangle', summary: 'The bust is the widest measurement, with narrower hips.',
    tips: ['Wide-leg trousers, pleats, and full skirts add volume below.', 'Soft shoulders and simple necklines keep the top half calm.', 'Longer open layers create a straight vertical line.'],
  },
  rectangle: {
    name: 'Rectangle', summary: 'Bust, waist, and hips are fairly close in size.',
    tips: ['Straight cuts, column dresses, and tailored sets fit with few alterations.', 'Belts, peplums, or a cropped jacket add a waistline if you want one.', 'Layers and texture add shape without extra tailoring.'],
  },
};

/** Measurements in inches. Always returns exactly one shape id. */
export function classify({ bust, waist, hips }) {
  const topHeavy = bust - hips;
  const defined = bust - waist >= 9 || hips - waist >= 10;
  if (topHeavy > 1 && bust - waist >= 9) return 'topHourglass';
  if (topHeavy >= 3.6) return 'invertedTriangle';
  if (-topHeavy >= 3.6) return hips - waist >= 9 ? 'bottomHourglass' : 'triangle';
  return defined && topHeavy <= 1 ? 'hourglass' : 'rectangle';
}

/** Classifies cm measurements and lists the other shapes reachable when each one is off by up to 1 cm. */
export function bodyShape(cm) {
  const toInches = (d) => Object.fromEntries(Object.entries(cm).map(([k, v]) => [k, (v + (d[k] || 0)) / CM_PER_INCH]));
  const shape = classify(toInches({}));
  const near = new Set();
  for (const bust of [-1, 0, 1]) for (const waist of [-1, 0, 1]) for (const hips of [-1, 0, 1]) near.add(classify(toInches({ bust, waist, hips })));
  near.delete(shape);
  return { shape, near: [...near] };
}

/** Returns an error message for the first implausible value, or null. */
export function checkMeasurements(cm) {
  for (const [key, label] of [['bust', 'bust'], ['waist', 'waist'], ['hips', 'hip']]) {
    if (!Number.isFinite(cm[key])) return { key, message: `Enter your ${label} measurement.` };
    if (cm[key] < 45 || cm[key] > 220) return { key, message: `Check your ${label} measurement and the unit. It should be between 45 and 220 cm (18 to 86 in).` };
  }
  return null;
}
