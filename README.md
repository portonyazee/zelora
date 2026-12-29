# Zelora

Personal color (4 seasons, 12 types) and skin analysis from photos, plus body shape from tape measurements. Everything runs in the browser.

## Run

```
node server.mjs
```

Open http://localhost:5180. Tests: `node --test test/*.test.mjs`

There is no build step, so the folder can go straight onto static hosting with HTTPS, such as GitHub Pages.

## How it works

1. **ML:** MediaPipe Face Landmarker finds 478 face points.
2. **ML:** MediaPipe selfie multiclass segmentation separates skin, hair, and accessories.
3. A white paper reference removes the color of the light (Bradford adaptation to D65).
4. **Formulas:** skin, hair, and eye color in CIELAB become undertone, depth, and clarity, then the nearest season.
5. **Skin:** red spots and dark marks are blobs that stand out from the skin right around them (`js/skin.js`). Glare, creases, and facial features are masked.
6. The measurement is shifted 600 times by its estimated error to see how stable the season is.

## Ingredient suggestions

`js/care.js` picks at most three ingredients from the skin readings, with at most one that can irritate. Strong ones are dropped for sensitive or very red skin, and retinoids for pregnancy. Every ingredient, basic, and safety note carries its sources in the code, and the site shows them as links.

Checked against PubMed abstracts and AAD, FDA, and MedlinePlus pages in December 2026 (abstracts, not full papers). Left out after checking: salicylic acid (limited evidence for acne, with stronger options available), vitamin C (some evidence for dark marks, but the best strength is unknown and other options rank higher), centella (no usable trial for facial redness), and caffeine (mostly small or combined-product studies). The ranking weights and the once-a-day or every-other-night schedules are cautious choices, and the rules have not been reviewed by a dermatologist.

## Camera guide

`js/guide.js` places a head outline and a paper box over the live video and names one thing to fix at a time: light, distance, position, or angle. It uses the same face model as the analysis, on this device. The outline is dashed until the position is good. The photo button always works.

## Limits

- Not validated against expert draping. The percentage shown is stability, not accuracy.
- Undertone and skin lightness midpoints come from Xiao et al. 2017 (960 people). Chroma, contrast, hair, and all skin cut-offs are heuristics.
- Published models reach about 55% on 4 seasons and 32% on 12 (Dinh 2026, citing Stacchio et al. 2024).
- Body shape uses FFIT cut-offs as reproduced in secondary sources; the original paper was not checked. They come from US women.
- To validate: collect photos of people with a professional draping result, compare, then adjust `AXES` in `js/analyze.js`.

## Design reasons

- White page: the season colors are the subject, so nothing else competes with them.
- Fabric rack: the strips are the real palettes, and the result page shows only the user's own.
- Neutral grey behind photos: a colored background shifts how skin color is perceived.
- Grok-like single input: requested by the owner. Dials ENERGY 2 / RHYTHM 2 / MOTION 1.
- System font: easy to read and loads nothing from outside.
- The name is plain text until there is a final logo.
