// Camera guide: where the head and paper should go, and what to change. No DOM, so Node can test it.
const FACE_IN_OVAL = 0.76; // Hairline to chin as a share of the oval height; the rest is hair.
const FACE_DROP = 0.12; // The face sits below the oval center because hair fills the top.

/** Head oval and paper box in video pixels. The oval shrinks on portrait video so the paper still fits beside it. */
export function guideLayout(width, height) {
  const ry = Math.min(0.43 * height, (0.32 * width) / 0.74);
  const rx = 0.74 * ry;
  const oval = { cx: width / 2, cy: height * 0.48, rx, ry };
  const x = oval.cx + rx + 0.02 * width;
  const w = Math.min(0.75 * rx, 0.98 * width - x);
  return { oval, paper: { x, y: oval.cy - 0.1 * ry, w, h: 1.3 * w } };
}

/**
 * The one thing to fix next, most important first.
 * @param pts face landmarks in video pixels, or null when no face was found
 * @param light {room, face} mean brightness from 0 to 255
 */
export function advise(pts, light, { oval }) {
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
  return { ok: true, text: 'Good position. Hold the paper next to your face and take the photo.' };
}
