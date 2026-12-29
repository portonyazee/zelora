// Ingredient suggestions from the skin readings. General skincare information, not treatment.
// Acne: American Academy of Dermatology guideline 2024 (strong: benzoyl peroxide, topical retinoids; conditional:
// salicylic acid, azelaic acid; retinoids are not preferred in pregnancy). Pigment: trials of 4-5% niacinamide.

export const BASICS = [
  { name: 'Sunscreen, SPF 30 or higher', why: 'Every morning, for every skin type. It keeps marks and redness from getting darker.' },
  { name: 'Moisturizer with ceramides or glycerin', why: 'Supports the skin barrier, so the other ingredients sting less.' },
  { name: 'Gentle, fragrance-free cleanser', why: 'Twice a day is enough. Skin that feels tight afterwards means it is too harsh.' },
];

// helps: how well it suits each reading (0 to 3). strong: can irritate, so only one is suggested at a time.
export const INGREDIENTS = [
  {
    id: 'niacinamide', name: 'Niacinamide', dose: '4 to 5%', label: 'Niacinamide, Nicotinamide', time: 'am',
    helps: { marks: 3, shine: 3, redness: 2, acne: 1, texture: 1 },
    how: 'Once a day before moisturizer. Suits most skin and mixes well with other ingredients.',
    evidence: 'Good evidence for dark marks, limited for acne',
  },
  {
    id: 'benzoyl', name: 'Benzoyl peroxide', dose: '2.5%', label: 'Benzoyl Peroxide', time: 'pm', strong: true,
    helps: { acne: 3 },
    how: 'A thin layer on areas with spots, every other night at first. It bleaches towels, pillowcases, and hijabs.',
    evidence: 'Strongly recommended for acne',
  },
  {
    id: 'salicylic', name: 'Salicylic acid (BHA)', dose: '0.5 to 2%', label: 'Salicylic Acid', time: 'pm', strong: true, pregnancy: false,
    helps: { acne: 2, shine: 2, texture: 2 },
    how: 'Two or three nights a week. Skip it if you are allergic to aspirin.',
    evidence: 'Some evidence for acne',
  },
  {
    id: 'azelaic', name: 'Azelaic acid', dose: '10%', label: 'Azelaic Acid', time: 'am',
    helps: { acne: 2, marks: 2, redness: 3 },
    how: 'Once a day before moisturizer. A mild tingle at first is common.',
    evidence: 'Some evidence for acne, and often suits sensitive or darker skin',
  },
  {
    id: 'retinoid', name: 'Adapalene or retinol', dose: '0.1%', label: 'Adapalene, Retinol', time: 'pm', strong: true, pregnancy: false,
    helps: { texture: 3, acne: 2, marks: 1 },
    how: 'A pea-sized amount for the whole face, two nights a week at first. Adapalene needs a prescription in some countries, so ask a pharmacist.',
    evidence: 'Adapalene is strongly recommended for acne',
  },
  {
    id: 'vitaminc', name: 'Vitamin C', dose: '10 to 15%', label: 'Ascorbic Acid, 3-O-Ethyl Ascorbic Acid', time: 'am',
    helps: { marks: 2 },
    how: 'In the morning under sunscreen. Replace it once it turns dark orange.',
    evidence: 'Limited evidence for dark marks',
  },
  {
    id: 'panthenol', name: 'Panthenol or centella', dose: 'any', label: 'Panthenol, Centella Asiatica Extract, Madecassoside', time: 'pm',
    helps: { redness: 2 },
    how: 'Any time skin feels hot, dry, or tight.',
    evidence: 'Limited evidence, but gentle',
  },
  {
    id: 'caffeine', name: 'Caffeine eye product', dose: 'any', label: 'Caffeine', time: 'am',
    helps: { undereye: 1 },
    how: 'A small amount under the eyes in the morning. Expect a slight, temporary effect.',
    evidence: 'Limited evidence',
  },
];

const MAX_PICKS = 3;

/**
 * @param metrics readings from skinMetrics
 * @param opts {sensitive, pregnant}
 * @returns {picks, morning, evening, notes, avoid}; each pick lists the readings it was chosen for in `reasons`
 */
export function careplan(metrics, { sensitive = false, pregnant = false } = {}) {
  const levels = Object.fromEntries(metrics.map((m) => [m.id, m.level]));
  // Very red skin is calmed first; strong ingredients would make it worse.
  const calm = sensitive || levels.redness === 2;
  const picks = [];
  const ranked = INGREDIENTS
    .filter((g) => !(calm && g.strong) && !(pregnant && g.pregnancy === false))
    .map((g) => {
      const reasons = Object.keys(g.helps).filter((k) => levels[k] > 0).sort((a, b) => levels[b] * g.helps[b] - levels[a] * g.helps[a]);
      return { ...g, reasons, score: reasons.reduce((s, k) => s + levels[k] * g.helps[k], 0) };
    })
    .filter((g) => g.score > 0)
    .sort((a, b) => b.score - a.score);
  for (const g of ranked) {
    if (picks.length === MAX_PICKS) break;
    if (g.strong && picks.some((p) => p.strong)) continue;
    // Skip an ingredient when every reading it helps already has two others.
    if (g.reasons.every((r) => picks.filter((p) => p.reasons.includes(r)).length >= 2)) continue;
    picks.push(g);
  }

  const at = (time) => picks.filter((p) => p.time === time).map((p) => p.name);
  const notes = [];
  if (picks.length > 1) notes.push('Add one new product at a time, two weeks apart, so you can tell what helps and what irritates.');
  if (picks.length) notes.push('Test each product on your inner arm for a few days first. Stop if it burns, swells, or itches.');
  if (picks.some((p) => p.strong)) notes.push(`${picks.find((p) => p.strong).name} can dry your skin at first. Use less often if it peels.`);
  if (pregnant) notes.push('Retinoids and salicylic acid are left out. Check every product with your doctor or midwife.');
  if (calm) notes.push(`Stronger ingredients are left out because ${sensitive ? 'your skin is sensitive' : 'a lot of redness was found'}.`);
  if (levels.acne === 2) notes.push('With this many red spots, see a dermatologist, especially if they hurt or leave scars.');
  const avoid = [];
  if (levels.redness > 0 || sensitive) avoid.push('fragrance', 'physical scrubs', 'high-alcohol toners');
  if (levels.acne > 0 || levels.shine === 2) avoid.push('heavy oils such as coconut oil');
  avoid.push('creams with no ingredient list, or that promise whitening in days (they may contain mercury or steroids)');
  return {
    picks, notes, avoid,
    morning: ['Cleanser', ...at('am'), 'Moisturizer', 'Sunscreen'],
    evening: ['Cleanser', ...at('pm'), 'Moisturizer'],
  };
}
