import { correctPixels, labToHex, lightCast, rgbToLab, samplePaper, whiteCorrection } from './color.js';
import { decide, IOD, measure } from './analyze.js';
import { bodyShape, checkMeasurements, CM_PER_INCH, SHAPES } from './body.js';
import { ACOG, BASICS, careChanges, careplan, SAFETY_SOURCES } from './care.js';
import { advise, guideLayout, guideShape } from './guide.js';
import { FAMILIES, seasonById, SEASONS } from './seasons.js';

const $ = (id) => document.getElementById(id);
const VIEWS = ['home', 'calibrate', 'loading', 'result', 'body'];
const MAX_SIDE = 2400;
const MAX_PHOTOS = 5;
const BACKGROUND = 0; // Class of the segmentation model.

const state = { photo: null, point: null, paper: null, photos: [], result: null, scaled: null, portrait: null, stream: null, colorView: 'home' };

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function show(name) {
  VIEWS.forEach((v) => { $(`view-${v}`).hidden = v !== name; });
  const body = name === 'body';
  if (!body) state.colorView = name;
  $('tab-color').toggleAttribute('aria-current', !body);
  $('tab-body').toggleAttribute('aria-current', body);
  $('tab-color').disabled = $('tab-body').disabled = name === 'loading';
  $('restart').hidden = body || name === 'loading' || (name === 'home' && !state.photos.length);
  $('home-error').hidden ||= name !== 'home';
  document.querySelector('.method').hidden = body || name === 'calibrate' || name === 'loading';
  $('back-row').hidden = !state.photos.length;
  renderRack(name);
  window.scrollTo(0, 0);
  $(`view-${name}`).querySelector('h1').focus({ preventScroll: true });
}

function setError(id, message) {
  $(id).textContent = message || '';
  $(id).hidden = !message;
}

/** All seasons on the start page, a thin strip while working, and the user's own palette on the result. */
function renderRack(view) {
  const own = view === 'result' || (view === 'body' && state.photos.length) ? seasonById(state.result.season).palette : null;
  const strips = own ?? SEASONS.flatMap((s) => [1, 3, 5, 7].map((i) => s.palette[i]));
  $('rack').classList.toggle('small', view !== 'home' && view !== 'result');
  $('rack').replaceChildren(...strips.map((c, i) => {
    const strip = el('i');
    strip.style.background = c.hex;
    strip.style.height = `${own ? 100 : 72 + 28 * Math.abs(Math.sin((i + 0.5) * (Math.PI / 4)))}%`;
    return strip;
  }));
}

/** Back to the start page. Photos already measured are kept unless reset is true. */
function goHome(message, reset = false) {
  if (reset) state.photos = [];
  $('home-title').textContent = state.photos.length ? `Add photo ${state.photos.length + 1}` : 'Which colors belong on you?';
  Object.assign(state, { photo: null, point: null, paper: null });
  $('file').value = '';
  setError('home-error', message);
  show('home');
}

/* ---------- Photo input ---------- */

function canvasFrom(source, w, h, maxSide = MAX_SIDE) {
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const canvas = el('canvas', { width: Math.round(w * scale), height: Math.round(h * scale) });
  canvas.getContext('2d', { willReadFrequently: true }).drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

async function loadFile(file) {
  if (!file) return;
  if (!file.type.startsWith('image/')) return goHome('That file is not an image. Choose a JPG, PNG, or WebP photo.');
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    startCalibration(canvasFrom(bitmap, bitmap.width, bitmap.height));
    bitmap.close();
  } catch {
    goHome('This photo could not be opened. If it is HEIC, convert it to JPG first.');
  }
}

/* ---------- Calibration ---------- */

const CALIBRATE = {
  pick: ['Point to the white paper', $('calibrate-lead').textContent],
  found: ['Is the circle on your paper?', 'If it is, continue. If not, click a plain part of the paper that isn\'t shiny.'],
};

/** @param guess where the camera guide expects the paper; used only if that spot can pass as white paper */
function startCalibration(canvas, guess) {
  Object.assign(state, { photo: canvas, point: null, paper: null });
  $('photo').width = canvas.width;
  $('photo').height = canvas.height;
  $('picked').textContent = 'No point selected yet.';
  $('use-paper').disabled = true;
  setError('calibrate-error', '');
  drawPicker();
  if (guess) {
    pickPaper(guess.x, guess.y);
    if (!state.paper) {
      state.point = null;
      setError('calibrate-error', '');
      $('picked').textContent = 'No point selected yet.';
      drawPicker();
    }
  }
  [$('calibrate-title').textContent, $('calibrate-lead').textContent] = CALIBRATE[state.paper ? 'found' : 'pick'];
  show('calibrate');
}

function drawPicker() {
  const ctx = $('photo').getContext('2d');
  ctx.drawImage(state.photo, 0, 0);
  if (!state.point) return;
  const unit = state.photo.width / 60;
  for (const [color, width] of [['#000', unit / 3], ['#fff', unit / 7]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(state.point.x, state.point.y, unit, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function pickPaper(x, y) {
  const { width, height } = state.photo;
  state.point = {
    x: Math.round(Math.min(width - 1, Math.max(0, x))),
    y: Math.round(Math.min(height - 1, Math.max(0, y))),
  };
  drawPicker();
  try {
    const image = state.photo.getContext('2d').getImageData(0, 0, width, height);
    state.paper = samplePaper(image, state.point.x, state.point.y);
    const i = (state.point.y * width + state.point.x) * 4;
    const chip = el('i');
    chip.style.background = labToHex(rgbToLab(image.data[i], image.data[i + 1], image.data[i + 2]));
    $('picked').replaceChildren(chip, 'This point works as a white reference.');
    setError('calibrate-error', '');
  } catch (error) {
    state.paper = null;
    $('picked').textContent = 'This point can\'t be used.';
    setError('calibrate-error', error.message);
  }
  $('use-paper').disabled = !state.paper;
}

$('photo').addEventListener('click', (e) => {
  const box = $('photo').getBoundingClientRect();
  pickPaper(((e.clientX - box.left) / box.width) * state.photo.width, ((e.clientY - box.top) / box.height) * state.photo.height);
});
$('photo').addEventListener('keydown', (e) => {
  const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!move) return;
  e.preventDefault();
  const step = (state.photo.width / 100) * (e.shiftKey ? 6 : 1);
  const from = state.point || { x: state.photo.width / 2, y: state.photo.height / 2 };
  pickPaper(from.x + move[0] * step, from.y + move[1] * step);
});

/* ---------- Analysis ---------- */

let models;
function getModels() {
  models ??= (async () => {
    const { FaceLandmarker, FilesetResolver, ImageSegmenter } = await import('../vendor/vision_bundle.mjs');
    const url = (path) => new URL(`../vendor/${path}`, import.meta.url).href;
    const files = await FilesetResolver.forVisionTasks(url('wasm'));
    const [landmarker, segmenter] = await Promise.all([
      FaceLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: url('face_landmarker.task'), delegate: 'CPU' }, runningMode: 'IMAGE', numFaces: 3,
      }),
      ImageSegmenter.createFromOptions(files, {
        baseOptions: { modelAssetPath: url('selfie_multiclass.tflite'), delegate: 'CPU' }, runningMode: 'IMAGE',
        outputCategoryMask: true, outputConfidenceMasks: false,
      }),
    ]);
    return { landmarker, segmenter };
  })().catch((error) => { models = null; throw error; });
  return models;
}

function segment(segmenter, canvas) {
  const result = segmenter.segment(canvas);
  const labels = result.categoryMask.getAsUint8Array().slice();
  result.close();
  return labels.length === canvas.width * canvas.height ? labels : null;
}

/** Copy of the photo with everything behind the person turned white, like the backdrop in a draping studio. For display only. */
function onWhite(source, labels) {
  const out = canvasFrom(source, source.width, source.height);
  if (!labels) return out;
  const { width, height } = out;
  const mask = el('canvas', { width, height });
  const maskCtx = mask.getContext('2d');
  const image = maskCtx.createImageData(width, height);
  labels.forEach((label, i) => { image.data.fill(255, i * 4, i * 4 + 3); image.data[i * 4 + 3] = label === BACKGROUND ? 255 : 0; });
  maskCtx.putImageData(image, 0, 0);
  // Shrinking and enlarging the mask softens its edge around hair.
  const soft = canvasFrom(mask, width, height, Math.max(width, height) / 3);
  const ctx = out.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(soft, 0, 0, width, height);
  return out;
}

const DRAPE_WIDTH = 640;

/** Head and shoulders for the fabric test, with the scale and chin position the fabric is drawn from. */
function drapePortrait(photo, face, segmenter) {
  const unit = pupils(face);
  const w = unit * 4.4;
  const top = face[10].y - unit * 0.9;
  const s = DRAPE_WIDTH / w;
  const canvas = el('canvas', { width: DRAPE_WIDTH, height: Math.round((face[152].y + unit * 1.7 - top) * s) });
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(photo, (w / 2 - (face[234].x + face[454].x) / 2) * s, -top * s, photo.width * s, photo.height * s);
  return { canvas: onWhite(canvas, segment(segmenter, canvas)), unit: unit * s, chin: (face[152].y - top) * s };
}

/** The fabric test needs the corrected photo too, otherwise the lighting skews the comparison. */
function correctedPhoto(paper) {
  if (!paper) return state.photo;
  const copy = canvasFrom(state.photo, state.photo.width, state.photo.height);
  const ctx = copy.getContext('2d');
  const image = ctx.getImageData(0, 0, copy.width, copy.height);
  correctPixels(image.data, whiteCorrection(paper));
  ctx.putImageData(image, 0, 0);
  return copy;
}

const pupils = (pts) => Math.hypot(pts[468].x - pts[473].x, pts[468].y - pts[473].y);

async function run(paper) {
  show('loading');
  await new Promise((r) => setTimeout(r, 50));
  let landmarker;
  let segmenter;
  try {
    ({ landmarker, segmenter } = await getModels());
  } catch (error) {
    console.error(error);
    return goHome('The face models failed to load. Reload the page and try again.');
  }
  try {
    const { width, height } = state.photo;
    const faces = landmarker.detect(state.photo).faceLandmarks
      .map((face) => face.map((p) => ({ x: p.x * width, y: p.y * height })))
      .sort((a, b) => pupils(b) - pupils(a));
    if (!faces.length) return goHome('No face found. Use a straight-on photo with your face uncovered.');

    const face = faces[0];
    const scale = IOD / pupils(face);
    if (scale > 5.5) return goHome('Your face is too small in this photo. Take one from closer up.');

    // Crop around the head and normalise its size so results do not depend on photo resolution.
    const xs = face.map((p) => p.x);
    const ys = face.map((p) => p.y);
    const pad = pupils(face) * 0.35;
    const x0 = Math.max(0, Math.min(...xs) - pad);
    const y0 = Math.max(0, Math.min(...ys) - pad * 2.5);
    const w = Math.min(width, Math.max(...xs) + pad) - x0;
    const h = Math.min(height, Math.max(...ys) + pad) - y0;
    const scaled = el('canvas', { width: Math.round(w * scale), height: Math.round(h * scale) });
    const ctx = scaled.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(state.photo, x0, y0, w, h, 0, 0, scaled.width, scaled.height);

    const labels = segment(segmenter, scaled);
    const measured = measure(
      ctx.getImageData(0, 0, scaled.width, scaled.height),
      face.map((p) => ({ x: (p.x - x0) * scale, y: (p.y - y0) * scale })),
      labels,
      { correction: paper && whiteCorrection(paper), cast: paper ? lightCast(paper) : 0, hairL: $('hair').value ? Number($('hair').value) : null, upscale: scale },
    );
    if (faces.length > 1) measured.warnings.push('More than one face was found. The largest one was analyzed.');
    state.photos = [...state.photos, measured].slice(-MAX_PHOTOS);
    state.result = decide(state.photos);
    state.scaled = onWhite(scaled, labels);
    state.portrait = drapePortrait(correctedPhoto(paper), face, segmenter);
    renderResult();
    show('result');
  } catch (error) {
    console.error(error);
    goHome(error.message.startsWith('Both cheeks') ? error.message : 'This photo could not be analyzed. Try a brighter, straight-on photo.');
  }
}

/* ---------- Result ---------- */

const word = (v, low, mid, high) => (v < -0.25 ? low : v > 0.25 ? high : mid);

const METRICS = {
  acne: {
    name: 'Red spots (likely acne)', levels: ['Few', 'Some', 'Many'],
    tips: ['A few at most, which is normal.', 'Keep it simple: gentle cleanser, light moisturizer, sunscreen, and no picking. Benzoyl peroxide can help.', 'Many red spots found. Over-the-counter care may not be enough, so a dermatologist visit is worth it, especially if they hurt or leave scars.'],
    note: 'small spots redder than the skin right around them.',
  },
  redness: {
    name: 'Redness', levels: ['Low', 'Medium', 'High'],
    tips: ['Little of your face is redder than your base skin color.', 'Use a gentle cleanser and a fragrance-free moisturizer. Blush is counted here too.', 'Pause scrubs and exfoliants for now. See a doctor if it burns or persists.'],
    note: 'areas redder than your base skin color.',
  },
  shine: {
    name: 'Shine', levels: ['Low', 'Medium', 'High'],
    tips: ['Almost no oil reflection in this photo.', 'A light gel moisturizer is usually enough.', 'Try a gentle cleanser and a product with niacinamide. Direct light can also read as shine.'],
    note: 'areas reflecting light.',
  },
  marks: {
    name: 'Dark marks', levels: ['Few', 'Some', 'Many'],
    tips: ['A few at most, which is normal.', 'Daily sunscreen helps keep acne marks from getting darker.', 'Start with SPF 30 or higher, then add niacinamide or azelaic acid.'],
    note: 'spots darker than the skin around them. Old acne marks, moles, freckles, and stubble all count.',
  },
  evenness: {
    name: 'Color difference between areas', levels: ['Small', 'Medium', 'Large'],
    tips: ['Your forehead, cheeks, and chin are close in color.', 'There is a slight color difference between forehead, cheeks, and chin.', 'The difference is clear. Check first that light is not coming from one side.'],
    note: 'forehead, cheeks, and chin, compared with each other.',
  },
  texture: {
    name: 'Texture', levels: ['Smooth', 'Medium', 'Visible'],
    tips: ['Your cheeks look smooth. A beauty filter gives the same reading.', 'Some pores or fine lines are visible, which is normal.', 'Texture is clearly visible. Regular moisturizer helps. Grainy photos raise this number too.'],
    note: 'cheek area checked for fine light and dark changes.',
  },
  undereye: {
    name: 'Under-eye darkness', levels: ['Low', 'Medium', 'High'],
    tips: ['Your under-eye area is almost as light as your cheeks.', 'Slightly darker than your cheeks, which is common.', 'Clearly darker than your cheeks. Causes include genetics, little sleep, or light from above.'],
    note: 'under-eye area compared with your cheeks.',
  },
};

const CONCERNS = { acne: 'red spots', marks: 'dark marks', redness: 'redness', shine: 'shine', texture: 'texture', undereye: 'under-eye darkness' };

function renderResult() {
  const { result } = state;
  const latest = state.photos.at(-1);
  const season = seasonById(result.season);
  const rival = seasonById(season.opposite);
  const n = state.photos.length;
  const skipped = n - result.used;
  $('photo-count').textContent = `Your season, from ${result.used} photo${result.used > 1 ? 's' : ''}${skipped ? ` (${skipped} without white paper left out)` : ''}`;
  $('add-photo').hidden = n >= MAX_PHOTOS;
  $('family').textContent = result.family.name;
  $('family-summary').textContent = FAMILIES[result.family.name];
  $('season-name').textContent = `Closest type: ${season.name}`;
  $('season-summary').textContent = season.summary;

  const share = Math.round(result.family.share * 100);
  const steady = !result.calibrated ? 'Rough guess without white paper' : share >= 70 ? 'Steady result' : share >= 50 ? 'Fairly steady result' : 'Borderline result';
  const second = result.second && result.second.share >= 0.15 ? ` ${result.second.name} is the runner-up, so compare both.` : '';
  $('confidence').textContent = `${steady}: ${result.family.name} still came out in ${share}% of simulations with small color errors added.${second}`;

  const facts = [
    ['Undertone', word(result.axes.temp, 'Cool', 'Neutral', 'Warm')],
    ['Depth', word(result.axes.value, 'Deep', 'Medium', 'Light')],
    ['Clarity', word(result.axes.clarity, 'Soft', 'Medium', 'Bright')],
    ['Skin', labToHex(result.skin.lab), true],
  ];
  if (latest.hair) facts.push(['Hair', labToHex(latest.hair), true]);
  if (latest.eye) facts.push(['Eyes', labToHex(latest.eye), true]);
  $('axes').replaceChildren(...facts.map(([k, v, chip]) => {
    const dd = el('dd', {}, v);
    if (chip) {
      const dot = el('i');
      dot.style.background = v;
      dd.prepend(dot);
    }
    return el('div', {}, el('dt', { textContent: k }), dd);
  }));
  $('warnings').replaceChildren(...latest.warnings.map((t) => el('li', { textContent: t })));

  $('bad-title').textContent = `Comparison: ${rival.name}`;
  renderSwatches('good', season.palette, 2);
  renderSwatches('bad', rival.palette, 2);

  $('style-notes').replaceChildren(...[
    ['Makeup', season.makeup], ['Hair', season.hair], ['Jewelry', season.metal],
    ['Hijab or scarf', `Start with ${season.palette.slice(0, 3).map((c) => c.name).join(', ')} near your face.`],
  ].flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: v })]));

  $('metrics').replaceChildren(...latest.metrics.map((m) => {
    const info = METRICS[m.id];
    const meter = el('span', { className: 'meter' }, ...[0, 1, 2].map((i) => el('i', { className: i <= m.level ? 'on' : '' })));
    meter.setAttribute('aria-hidden', 'true');
    const button = el('button', { type: 'button', className: 'metric', onclick: () => selectMetric(m.id) },
      el('b', { textContent: info.name }),
      el('span', { textContent: `${info.levels[m.level]} (${m.spots ? m.value : m.value.toFixed(1)}${m.unit.startsWith('%') ? '' : ' '}${m.unit})` }),
      meter, el('small', { textContent: `${m.zone && m.level ? `Mostly on the ${m.zone}. ` : ''}${info.tips[m.level]}` }));
    button.dataset.id = m.id;
    return button;
  }));
  selectMetric('acne');
  renderCare();
}

function renderSwatches(side, palette, initial) {
  const buttons = palette.map((c) => {
    const chip = el('span');
    chip.style.background = c.hex;
    return el('button', { type: 'button', title: c.hex, onclick: () => choose(c) }, chip, c.name);
  });
  const choose = (color) => {
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(palette[i] === color)));
    drawDrape($(`drape-${side}`), color.hex);
    $(`cap-${side}`).textContent = `${side === 'good' ? 'Your palette' : 'Comparison'}: ${color.name} ${color.hex}`;
  };
  $(`swatches-${side}`).replaceChildren(...buttons);
  choose(palette[initial]);
}

function drawDrape(canvas, hex) {
  const { canvas: portrait, unit: u, chin: cy } = state.portrait;
  canvas.width = portrait.width;
  canvas.height = portrait.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(portrait, 0, 0);

  const mid = DRAPE_WIDTH / 2;
  const cloth = new Path2D();
  cloth.moveTo(-10, cy + u * 0.75);
  cloth.quadraticCurveTo(mid - u * 1.3, cy + u * 0.35, mid - u * 0.95, cy - u * 0.05);
  cloth.quadraticCurveTo(mid, cy + u * 0.75, mid + u * 0.95, cy - u * 0.05);
  cloth.quadraticCurveTo(mid + u * 1.3, cy + u * 0.35, 650, cy + u * 0.75);
  cloth.lineTo(650, canvas.height + 10);
  cloth.lineTo(-10, canvas.height + 10);
  cloth.closePath();
  ctx.fillStyle = hex;
  ctx.fill(cloth);

  // Faint folds so it reads as fabric without changing the main color.
  ctx.save();
  ctx.clip(cloth);
  ctx.lineWidth = u * 0.1;
  ctx.filter = `blur(${u * 0.05}px)`;
  for (let i = -3; i <= 3; i++) {
    ctx.strokeStyle = i % 2 ? '#00000024' : '#ffffff24';
    ctx.beginPath();
    ctx.moveTo(mid + i * u * 0.32, cy);
    ctx.quadraticCurveTo(mid + i * u * 0.5, cy + u * 0.9, mid + i * u * 0.85, canvas.height + 10);
    ctx.stroke();
  }
  ctx.restore();
}

/** "Sources: a, b" with a link for each. */
function cite(sources) {
  const links = sources.flatMap(({ label, url }, i) => [i ? ', ' : '', el('a', { href: url, target: '_blank', rel: 'noopener', textContent: label })]);
  return el('p', { className: 'fine sources' }, 'Sources: ', ...links);
}

function renderCare() {
  const { metrics } = state.photos.at(-1);
  const opts = { sensitive: $('care-sensitive').checked, pregnant: $('care-pregnant').checked };
  const plan = careplan(metrics, opts);
  $('care-change').replaceChildren(...careChanges(metrics, opts).map((text) => el('p', { textContent: text })));
  const items = (list) => list.map((t) => el('li', { textContent: t }));
  $('care-lead').textContent = plan.picks.length
    ? 'Chosen from the readings above. Start with the first one, since you may not need the rest.'
    : metrics.some((m) => m.level > 0)
      ? 'No ingredient has good enough evidence for what was found here. Start with the basics below.'
      : 'Nothing in this photo calls for anything extra. The basics below are enough.';
  $('care-picks').replaceChildren(...plan.picks.map((g) => el('article', {},
    el('div', {}, el('h3', { textContent: g.name }), el('p', { className: 'dose', textContent: g.dose })),
    el('div', {},
      el('p', {}, el('b', { textContent: `For ${g.reasons.map((r) => CONCERNS[r]).join(', ')}. ` }), g.how),
      el('p', { className: 'fine', textContent: `On the label: ${g.label}. ${g.evidence}.` }),
      ...(opts.sensitive ? [el('p', { className: 'personal' }, el('b', { textContent: 'Sensitive skin. ' }), g.ifSensitive)] : []),
      ...(opts.pregnant ? [el('p', { className: 'personal' }, el('b', { textContent: 'Pregnancy. ' }), g.ifPregnant)] : []),
      cite(opts.pregnant ? [...g.sources, ACOG] : g.sources)))));
  $('care-basics').replaceChildren(...BASICS.map((b) => el('li', {}, el('b', { textContent: `${b.name}. ` }), b.why, cite(b.sources))));
  $('care-am').replaceChildren(...items(plan.morning));
  $('care-pm').replaceChildren(...items(plan.evening));
  $('care-notes').replaceChildren(...items([...plan.notes, `Avoid ${plan.avoid.join(', ')}.`]));
  $('care-sources').replaceChildren(cite(SAFETY_SOURCES));
}

function selectMetric(id) {
  const { metrics } = state.photos.at(-1);
  const metric = metrics.find((m) => m.id === id);
  document.querySelectorAll('.metric').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === id)));

  const canvas = $('skin-map');
  canvas.width = state.scaled.width;
  canvas.height = state.scaled.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(state.scaled, 0, 0);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  // Blue is the easiest color to tell apart from any skin tone.
  for (const i of metric.idx ?? []) {
    image.data[i * 4] = image.data[i * 4] * 0.45;
    image.data[i * 4 + 1] = image.data[i * 4 + 1] * 0.45 + 70;
    image.data[i * 4 + 2] = image.data[i * 4 + 2] * 0.45 + 140;
  }
  ctx.putImageData(image, 0, 0);
  for (const [color, width] of [['#fff', 6], ['#0b4fd6', 3]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    for (const s of metric.spots ?? []) {
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r + 3, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  $('map-note').textContent = metric.spots && !metric.spots.length ? 'Nothing found to mark.' : `Blue: ${METRICS[id].note}`;
}

/* ---------- Camera ---------- */

function stopCamera() {
  state.stream?.getTracks().forEach((t) => t.stop());
  state.stream = null;
  $('video').srcObject = null;
  $('shoot').disabled = true;
  $('guide').toggleAttribute('hidden', true);
}

const layoutNow = () => guideLayout($('video').videoWidth, $('video').videoHeight, $('has-paper').checked);

/** Draws the head and paper guide over the video, in video pixels. */
function drawGuide() {
  const { videoWidth: w, videoHeight: h } = $('video');
  if (!state.stream || !w || !$('camera').open) return;
  const { oval, paper } = layoutNow();
  const { head, body } = guideShape(oval, h);
  const svg = $('guide');
  const set = (selector, attrs) => svg.querySelectorAll(selector).forEach((n) => Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v)));
  svg.parentElement.style.setProperty('--ratio', w / h);
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.toggleAttribute('hidden', false);
  set('#shade, #cutout-all', { width: w, height: h });
  set('.head', { d: head });
  set('.body', { d: body });
  // One shape for the clear area: the two sides of the body joined into one, plus the head.
  set('.head.body', { d: head + body.replace(/M(?!.*M)/, 'L') });
  $('sheet').toggleAttribute('hidden', !paper);
  if (!paper) return;
  set('#sheet rect', { x: paper.x, y: paper.y, width: paper.w, height: paper.h });
  // Text is sized on screen, not in video pixels.
  const unit = Math.max(w / svg.clientWidth, h / svg.clientHeight);
  set('text', { x: paper.x + paper.w / 2, y: paper.y + paper.h / 2, 'font-size': 14 * unit });
}

function brightness(ctx, width, height, face) {
  const { data } = ctx.getImageData(0, 0, width, height);
  const at = (i) => 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  let room = 0;
  let n = 0;
  for (let i = 0; i < data.length; i += 64) { room += at(i); n++; }
  // Forehead, both cheeks, and nose.
  const spots = face?.filter((_, i) => [151, 117, 346, 5].includes(i)).filter((p) => p.x >= 0 && p.x < 1 && p.y >= 0 && p.y < 1);
  return {
    room: room / n,
    face: spots?.length ? spots.reduce((s, p) => s + at((Math.floor(p.y * height) * width + Math.floor(p.x * width)) * 4), 0) / spots.length : null,
  };
}

/** Checks the live picture a few times a second. The photo button never waits for this. */
async function coach(stream) {
  let landmarker;
  try {
    ({ landmarker } = await getModels());
  } catch (error) {
    console.error(error);
    return; // The outline and the first instruction still work.
  }
  const small = el('canvas');
  const ctx = small.getContext('2d', { willReadFrequently: true });
  let last = '';
  while (state.stream === stream) {
    const started = performance.now();
    const video = $('video');
    const { videoWidth: w, videoHeight: h } = video;
    const scale = Math.min(1, 480 / Math.max(w, h));
    small.width = Math.round(w * scale);
    small.height = Math.round(h * scale);
    ctx.drawImage(video, 0, 0, small.width, small.height);
    const width = (f) => Math.abs(f[454].x - f[234].x);
    const face = landmarker.detect(small).faceLandmarks.sort((a, b) => width(b) - width(a))[0];
    const tip = advise(face?.map((p) => ({ x: p.x * w, y: p.y * h })), brightness(ctx, small.width, small.height, face), layoutNow());
    // Shown only when two checks agree, so the text does not flicker.
    if (tip.text === last && $('camera-status').textContent !== tip.text) {
      $('camera-status').textContent = tip.text;
      $('guide').classList.toggle('ok', tip.ok);
    }
    last = tip.text;
    await new Promise((r) => setTimeout(r, Math.max(200, 2 * (performance.now() - started))));
  }
}

async function openCamera() {
  $('camera-status').textContent = 'Asking for camera access...';
  $('camera').showModal();
  try {
    if (!navigator.mediaDevices) throw new DOMException('', 'InsecureContext');
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 1920 }, height: { ideal: 1440 } },
    });
    if (!$('camera').open) return stream.getTracks().forEach((t) => t.stop());
    state.stream = stream;
    $('video').srcObject = stream;
    await $('video').play();
    $('shoot').disabled = false;
    $('camera-status').textContent = 'Fit your head and shoulders inside the outline.';
    $('guide').classList.remove('ok');
    drawGuide();
    coach(stream).catch(console.error);
  } catch (error) {
    if (!$('camera').open) return;
    stopCamera();
    $('camera-status').textContent = {
      NotAllowedError: 'Camera access was denied. Allow it from the address bar, or choose a photo instead.',
      NotFoundError: 'No camera found. Choose a photo instead.',
      NotReadableError: 'Another app is using the camera. Close it and try again.',
      InsecureContext: 'The camera only works on localhost or HTTPS.',
    }[error.name] || 'The camera could not be opened. Choose a photo instead.';
  }
}

$('shoot').addEventListener('click', () => {
  const video = $('video');
  const canvas = canvasFrom(video, video.videoWidth, video.videoHeight);
  const { paper } = layoutNow();
  $('camera').close();
  if (paper) {
    const s = canvas.width / video.videoWidth;
    startCalibration(canvas, { x: (paper.x + paper.w / 2) * s, y: (paper.y + paper.h / 2) * s });
  } else {
    Object.assign(state, { photo: canvas, point: null, paper: null });
    run(null);
  }
});
$('has-paper').addEventListener('change', drawGuide);
$('video').addEventListener('resize', drawGuide); // The picture changes shape when a phone is turned.
window.addEventListener('resize', drawGuide);
$('camera').addEventListener('close', stopCamera);
$('close-camera').addEventListener('click', () => $('camera').close());
$('open-camera').addEventListener('click', openCamera);

/* ---------- Body shape ---------- */

/** Outline drawn from the entered numbers, so the picture always matches the measurements. */
function drawFigure({ bust, waist, hips }) {
  const k = 62 / Math.max(bust, waist, hips);
  const [b, w, h] = [bust * k, waist * k, hips * k];
  const side = (s) => `C ${100 + s * b} 62, ${100 + s * w} 78, ${100 + s * w} 100 C ${100 + s * w} 122, ${100 + s * h} 134, ${100 + s * h} 160`;
  const back = `C ${100 - h} 134, ${100 - w} 122, ${100 - w} 100 C ${100 - w} 78, ${100 - b} 62, ${100 - b} 40`;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 300 200');
  svg.setAttribute('role', 'img');
  const unit = document.querySelector('[name=unit]:checked').value;
  const label = (v) => `${+(unit === 'in' ? v / CM_PER_INCH : v).toFixed(1)} ${unit}`;
  svg.setAttribute('aria-label', `Outline: bust ${label(bust)}, waist ${label(waist)}, hips ${label(hips)}`);
  const add = (tag, attrs, text = '') => {
    const node = document.createElementNS(ns, tag);
    Object.entries(attrs).forEach(([key, v]) => node.setAttribute(key, v));
    node.textContent = text;
    svg.append(node);
  };
  const fill = state.photos.length ? seasonById(state.result.season).palette[2].hex : '#c9c8cd';
  add('path', { d: `M ${100 - b} 40 Q 100 22 ${100 + b} 40 ${side(1)} Q ${100 + h * 0.98} 178 ${100 + h * 0.9} 196 L ${100 - h * 0.9} 196 Q ${100 - h * 0.98} 178 ${100 - h} 160 ${back} Z`, fill });
  for (const [name, y, r, v] of [['Bust', 40, b, bust], ['Waist', 100, w, waist], ['Hips', 160, h, hips]]) {
    add('line', { x1: 100 - r, x2: 178, y1: y, y2: y, stroke: '#1b1a1d', 'stroke-width': 1 });
    add('text', { x: 184, y: y + 5, 'font-size': 14, fill: '#1b1a1d' }, `${name} ${label(v)}`);
  }
  $('figure').replaceChildren(svg);
}

$('body-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const factor = document.querySelector('[name=unit]:checked').value === 'in' ? CM_PER_INCH : 1;
  const cm = Object.fromEntries(['bust', 'waist', 'hips'].map((k) => {
    const raw = $(k).value.trim().replace(',', '.');
    return [k, raw ? Number(raw) * factor : NaN];
  }));
  const problem = checkMeasurements(cm);
  ['bust', 'waist', 'hips'].forEach((k) => $(k).setAttribute('aria-invalid', String(problem?.key === k)));
  setError('body-error', problem?.message);
  if (problem) return $(problem.key).focus();

  const { shape, near } = bodyShape(cm);
  const info = SHAPES[shape];
  $('body-empty').hidden = true;
  $('body-out').hidden = false;
  drawFigure(cm);
  $('shape-name').textContent = info.name;
  $('shape-summary').textContent = info.summary;
  $('shape-near').textContent = near.length
    ? `Borderline: a 1 cm difference in measuring could also make this ${near.map((id) => SHAPES[id].name.toLowerCase()).join(' or ')}. Measure twice, and borrow tips from both.`
    : 'This stays the same even if each measurement is off by 1 cm.';
  $('shape-tips').replaceChildren(...info.tips.map((t) => el('li', { textContent: t })));
  const season = state.photos.length && seasonById(state.result.season);
  $('shape-color').textContent = season
    ? `With your ${season.name} palette: wear ${season.palette[2].name} or ${season.palette[4].name} where you want attention, and ${season.palette[9].name} where you want less.`
    : 'Do the color analysis too, and this will suggest where to wear your best colors.';
  $('shape-name').focus();
});
document.querySelectorAll('[name=unit]').forEach((radio) => radio.addEventListener('change', () => {
  // Convert what is already typed so switching units never changes the body being described.
  const factor = radio.value === 'in' ? 1 / CM_PER_INCH : CM_PER_INCH;
  for (const k of ['bust', 'waist', 'hips']) {
    const v = Number($(k).value.trim().replace(',', '.'));
    if (v) $(k).value = String(+(v * factor).toFixed(radio.value === 'in' ? 2 : 1));
  }
  if (!$('body-out').hidden) $('body-form').requestSubmit();
}));

/* ---------- Other controls ---------- */

['care-sensitive', 'care-pregnant'].forEach((id) => $(id).addEventListener('change', renderCare));
$('tab-color').addEventListener('click', () => show(state.colorView));
$('tab-body').addEventListener('click', () => show('body'));

$('pick').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', (e) => loadFile(e.target.files[0]));
$('use-paper').addEventListener('click', () => run(state.paper));
$('skip-paper').addEventListener('click', () => run(null));
$('restart').addEventListener('click', () => goHome('', true));
$('add-photo').addEventListener('click', () => goHome());
$('back').addEventListener('click', () => show('result'));
$('brand').addEventListener('click', () => { if ($('view-loading').hidden) goHome('', true); });
$('tab-color').toggleAttribute('aria-current', true);
renderRack('home');

const homeOpen = () => !$('view-home').hidden && !$('camera').open;
window.addEventListener('dragover', (e) => { e.preventDefault(); $('drop').classList.toggle('over', homeOpen()); });
window.addEventListener('dragleave', (e) => { if (!e.relatedTarget) $('drop').classList.remove('over'); });
window.addEventListener('drop', (e) => {
  e.preventDefault();
  $('drop').classList.remove('over');
  if (homeOpen()) loadFile(e.dataTransfer.files[0]);
});
window.addEventListener('paste', (e) => { if (homeOpen()) loadFile(e.clipboardData.files[0]); });
