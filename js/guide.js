// Camera guide: where the head and the optional paper should go, and what to change. No DOM, so Node can test it.
const FACE_IN_OVAL = 0.76; // Hairline to chin as a share of the oval height; the rest is hair.
const FACE_DROP = 0.12; // The face sits below the oval center because hair fills the top.

/**
 * Where the head goes, in video pixels. With paper the head moves up to leave room for a sheet under the chin,
 * where it gets the same light as the face.
 */
export function guideLayout(width, height, withPaper = false) {
  const ry = Math.min((withPaper ? 0.34 : 0.43) * height, (0.36 * width) / 0.74);
  const oval = { cx: width / 2, cy: height * (withPaper ? 0.4 : 0.48), rx: 0.74 * ry, ry };
  if (!withPaper) return { oval, paper: null };
  const y = oval.cy + 1.04 * ry;
  const h = Math.min(0.98 * height - y, 0.95 * oval.rx);
  const w = 1.4 * h;
  return { oval, paper: { x: oval.cx - w / 2, y, w, h } };
}

/** SVG paths for the head, and for the neck and shoulders. */
export function guideShape({ cx, cy, rx, ry }, height) {
  const p = (x, y) => `${(cx + x * rx).toFixed(1)} ${(cy + y * ry).toFixed(1)}`;
  const floor = (x) => `${(cx + x * rx).toFixed(1)} ${height}`;
  return {
    head: `M${p(0, -1)}C${p(0.62, -1)} ${p(1, -0.66)} ${p(0.98, -0.1)}C${p(0.97, 0.3)} ${p(0.82, 0.62)} ${p(0.5, 0.85)}`
      + `C${p(0.24, 1.03)} ${p(-0.24, 1.03)} ${p(-0.5, 0.85)}C${p(-0.82, 0.62)} ${p(-0.97, 0.3)} ${p(-0.98, -0.1)}C${p(-1, -0.66)} ${p(-0.62, -1)} ${p(0, -1)}Z`,
    body: `M${floor(-2.3)}C${p(-2.2, 1.35)} ${p(-0.66, 1.36)} ${p(-0.6, 0.77)}M${p(0.6, 0.77)}C${p(0.66, 1.36)} ${p(2.2, 1.35)} ${floor(2.3)}`,
  };
}

/**
 * The one thing to fix next, most important first.
 * @param pts face landmarks in video pixels, or null when no face was found
 * @param light {room, face} mean brightness from 0 to 255
 */
export function advise(pts, light, { oval, paper }) {
  // Both must be low: a dark face alone can simply be deep skin in good light.
  if (light.room < 50 && (light.face ?? 0) < 60) return { ok: false, text: 'It looks too dark. Face a window or a lamp.' };
  if (!pts) return { ok: false, text: 'Put your face inside the outline.' };
  const dist = (a, b) => Math.hypot(pts[a].x - pts[b].x, pts[a].y - pts[b].y);
  const size = dist(10, 152) / (2 * oval.ry * FACE_IN_OVAL);
  if (size < 0.8) return { ok: false, text: 'Move closer.' };
  if (size > 1.15) return { ok: false, text: 'Move back a little.' };
  const dx = (pts[234].x + pts[454].x) / 2 - oval.cx;
  const dy = (pts[10].y + pts[152].y) / 2 - (oval.cy + FACE_DROP * oval.ry);
  if (Math.hypot(dx / oval.rx, dy / oval.ry) > 0.25) return { ok: false, text: 'Center your face in the outline.' };
  const yaw = dist(1, 234) / dist(1, 454);
  if (yaw < 0.65 || yaw > 1.54) return { ok: false, text: 'Turn your face straight to the camera.' };
  const roll = Math.abs(Math.atan2(pts[454].y - pts[234].y, pts[454].x - pts[234].x) * 180) / Math.PI;
  if (Math.min(roll, 180 - roll) > 10) return { ok: false, text: 'Keep your head upright.' };
  if (light.face > 240) return { ok: false, text: 'It looks too bright. Step out of direct light.' };
  return { ok: true, text: paper ? 'Good position. Keep the paper under your chin and take the photo.' : 'Good position. Take the photo.' };
}
