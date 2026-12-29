// Ingredient suggestions from the skin readings. General skincare information, not treatment.
// Every entry lists the sources that were read for it. An ingredient without a usable source is not suggested.
// The `helps` weights only rank ingredients for this app; they are a judgment, not a number from the studies.

const pubmed = (id, label) => ({ label, url: `https://pubmed.ncbi.nlm.nih.gov/${id}/` });
const AAD = 'https://www.aad.org/public/';
const AAD_ACNE = pubmed(38300170, 'AAD acne guideline, 2024');
const AAD_SPOTS = { label: 'AAD on dark spots', url: `${AAD}everyday-care/skin-care-secrets/routine/fade-dark-spots` };
const AAD_RETINOID = { label: 'AAD on retinoids', url: `${AAD}everyday-care/skin-care-secrets/anti-aging/retinoid-retinol` };
const AAD_WASH = { label: 'AAD acne skin care tips', url: `${AAD}diseases/acne/skin-care/tips` };
const AAD_DRY = { label: 'AAD dry skin tips', url: `${AAD}everyday-care/skin-care-basics/dry/dermatologists-tips-relieve-dry-skin` };

export const ACOG = { label: 'ACOG on skin care in pregnancy', url: 'https://www.acog.org/womens-health/faqs/skin-conditions-during-pregnancy' };
const ACOG_LISTED = 'On the ACOG list of ingredients that can be used in pregnancy.';

export const BASICS = [
  {
    name: 'Sunscreen, SPF 30 or higher', why: 'Helps prevent new dark marks. Tinted ones with iron oxide protect best against marks.',
    sources: [AAD_SPOTS],
  },
  {
    name: 'Moisturizer with glycerin, panthenol, or ceramides', why: 'Glycerin and panthenol hydrate the skin and support its barrier. A moisturizer with ceramides and niacinamide also eased irritation from acne treatment in one trial.',
    sources: [pubmed(18510666, 'Glycerin review, 2008'), pubmed(10965426, 'Panthenol trial, 2000'), pubmed(38299457, 'Ceramide trial, 2024')],
  },
  {
    name: 'Gentle, fragrance-free cleanser', why: 'Up to twice a day, with your fingertips.',
    sources: [AAD_WASH, AAD_DRY],
  },
];

export const SAFETY_SOURCES = [
  { label: 'AAD on testing products', url: `${AAD}everyday-care/skin-care-secrets/prevent-skin-problems/test-skin-care-products` },
  AAD_WASH,
  AAD_DRY,
  { label: 'FDA on mercury in skin products', url: 'https://www.fda.gov/consumers/consumer-updates/mercury-poisoning-linked-skin-products' },
  AAD_RETINOID,
];

// ifPregnant, ifSensitive: shown when that box is ticked. An ingredient without one is never suggested in that case.
// helps: how well it suits each reading (0 to 3). strong: can irritate, so only one is suggested at a time.
export const INGREDIENTS = [
  {
    id: 'niacinamide', name: 'Niacinamide', dose: '4 to 5%', label: 'Niacinamide, Nicotinamide', time: 'am',
    helps: { marks: 3, shine: 2, redness: 2, texture: 1 },
    how: 'Once a day before moisturizer.',
    ifPregnant: 'Not on the ACOG pregnancy list, so ask your doctor or midwife before using it.',
    ifSensitive: 'Well tolerated in the 5% trial. Test it on your arm first anyway.',
    evidence: 'Small controlled trials for dark spots, blotchy redness, and texture. For shine, 2% gave mixed results',
    sources: [pubmed(18492135, '5% trial, 2004'), pubmed(21822427, '4% trial, 2011'), pubmed(16766489, 'Oil trial, 2006')],
  },
  {
    id: 'benzoyl', name: 'Benzoyl peroxide', dose: '2.5%', label: 'Benzoyl Peroxide', time: 'pm', strong: true,
    helps: { acne: 3 },
    how: 'A thin layer on areas with spots, every other night at first. It can bleach hair and colored fabric, including towels and hijabs.',
    ifPregnant: ACOG_LISTED,
    evidence: 'Strongly recommended for acne. 2.5% worked as well as 10% with less irritation',
    sources: [
      AAD_ACNE,
      pubmed(2948929, 'Strength comparison, 1986'),
      { label: 'MedlinePlus', url: 'https://medlineplus.gov/druginfo/meds/a601026.html' },
    ],
  },
  {
    id: 'azelaic', name: 'Azelaic acid', dose: '10 to 20%', label: 'Azelaic Acid', time: 'am',
    helps: { acne: 2, marks: 2, redness: 3 },
    how: 'Once a day before moisturizer. It can sting or itch at first.',
    ifPregnant: ACOG_LISTED,
    ifSensitive: 'Start every other day, because it can sting.',
    evidence: 'Better than the same cream without it for acne, rosacea, and melasma. Most studies used 15 to 20%, so 10% from a shop may do less',
    sources: [pubmed(37550898, 'Review of trials, 2023'), pubmed(38734843, '15% trial after acne, 2024'), AAD_ACNE],
  },
  {
    id: 'adapalene', name: 'Adapalene', dose: '0.1%', label: 'Adapalene', time: 'pm', strong: true, pregnancy: false,
    helps: { acne: 2, marks: 1 },
    how: 'A thin layer every other night at first, with sunscreen by day. It needs a prescription in some countries, so ask a pharmacist.',
    evidence: 'Its group, the topical retinoids, is strongly recommended for acne',
    sources: [AAD_ACNE, AAD_SPOTS, { label: 'MedlinePlus', url: 'https://medlineplus.gov/druginfo/meds/a604001.html' }],
  },
  {
    id: 'retinol', name: 'Retinol', dose: '0.1%', label: 'Retinol', time: 'pm', strong: true, pregnancy: false,
    helps: { texture: 3, marks: 1 },
    how: 'A thin layer every other night at first, with sunscreen by day.',
    evidence: 'One 9-month trial with 48 people found smoother fine lines and more even tone',
    sources: [pubmed(19648781, '0.1% trial, 2009'), AAD_RETINOID],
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
  if (picks.length > 1) notes.push('Add one new product at a time, so you can tell what helps and what irritates.');
  if (picks.length) notes.push('Test each product on your inner arm twice a day for 7 to 10 days first. Skip it if the skin turns red, itchy, or swollen.');
  if (picks.some((p) => p.strong)) notes.push(`${picks.find((p) => p.strong).name} can dry your skin at first. Use less often if it peels.`);
  if (pregnant) notes.push('Do not use retinoids such as retinol or adapalene while pregnant. Check every product with your doctor or midwife.');
  if (calm) notes.push(`Stronger ingredients are left out because ${sensitive ? 'your skin is sensitive' : 'a lot of redness was found'}.`);
  if (levels.acne === 2) notes.push('With this many red spots, see a dermatologist, especially if they hurt or leave scars.');
  const avoid = [];
  if (levels.redness > 0 || sensitive) avoid.push('fragrance', 'scrubs', 'products with alcohol');
  if (levels.acne > 0 || levels.shine === 2) avoid.push('products that are not labeled non-comedogenic');
  avoid.push('creams with no ingredient list', 'and anything that promises whitening in days (some contain hidden mercury or steroids)');
  return {
    picks, notes, avoid,
    morning: ['Cleanser', ...at('am'), 'Moisturizer', 'Sunscreen'],
    evening: ['Cleanser', ...at('pm'), 'Moisturizer'],
  };
}

/** One sentence per ticked box on what it did to the list, also when the answer is nothing. */
export function careChanges(metrics, { sensitive = false, pregnant = false } = {}) {
  const names = (opts) => careplan(metrics, opts).picks.map((p) => p.name);
  const before = names({});
  const tell = (label, opts, unchanged) => {
    const after = names(opts);
    const removed = before.filter((n) => !after.includes(n));
    const added = after.filter((n) => !before.includes(n));
    if (!before.length) return `${label}: no ingredient was suggested, so there is nothing to take out.`;
    if (!removed.length) return `${label}: your list stays the same, because ${unchanged}.`;
    return `${label}: ${removed.join(' and ')} taken out${added.length ? `, ${added.join(' and ')} added` : ''}.`;
  };
  return [
    sensitive && tell('Sensitive skin', { sensitive }, 'it has no strong ingredient in it'),
    pregnant && tell('Pregnancy', { pregnant }, 'it has no retinoid in it'),
  ].filter(Boolean);
}
