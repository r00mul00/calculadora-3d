
export const IMAGE_WIDTH = 1537;
export const IMAGE_HEIGHT = 1023;

export const VIEWS = Object.freeze({
  OVERVIEW: "overview",
  CALCULATOR: "calculator",
  NOTEBOOK: "notebook",
});

export const VIEW_LIST = Object.freeze(Object.values(VIEWS));

export const VIEW_PADDING = Object.freeze({
  overview: 0.03,
  calculator: 0.05,
  notebook: 0.04,
});

export const MAX_SCALE = Object.freeze({
  overview: 2,
  calculator: 3.2,
  notebook: 2.6,
});

export const MIN_KEY_PITCH = Object.freeze({ touch: 44, mouse: 26 });

export const KEY_COLUMNS = 4;

export const LEGACY = Object.freeze({
  focusY: 300,
  shiftDownPx: 60,
  calculatorHalfHeightPx: (0.221 * 1400) / 2,
  marginPx: 15,
  minAspect: 1.2,
});

const ZERO_INSETS = Object.freeze({ top: 0, right: 0, bottom: 0, left: 0 });

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function normalizeInsets(insets = ZERO_INSETS, width = Infinity, height = Infinity) {
  const pick = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
  let { top, right, bottom, left } = { ...ZERO_INSETS, ...insets };
  top = pick(top); right = pick(right); bottom = pick(bottom); left = pick(left);
  const maxV = height * 0.6;
  if (top + bottom > maxV) {
    const k = maxV / (top + bottom);
    top *= k; bottom *= k;
  }
  const maxH = width * 0.6;
  if (left + right > maxH) {
    const k = maxH / (left + right);
    left *= k; right *= k;
  }
  return { top, right, bottom, left };
}

export function expandBox(box, fraction) {
  const dx = (box.x1 - box.x0) * fraction;
  const dy = (box.y1 - box.y0) * fraction;
  return { x0: box.x0 - dx, x1: box.x1 + dx, y0: box.y0 - dy, y1: box.y1 + dy };
}

export function visibleRect({ cx, cy, scale }, width, height) {
  const hw = width / scale / 2;
  const hh = height / scale / 2;
  return { x0: cx - hw, x1: cx + hw, y0: cy - hh, y1: cy + hh };
}

export function availableRect(framing, width, height, insets = ZERO_INSETS) {
  const r = visibleRect(framing, width, height);
  const s = framing.scale;
  return {
    x0: r.x0 + insets.left / s,
    x1: r.x1 - insets.right / s,
    y0: r.y0 + insets.top / s,
    y1: r.y1 - insets.bottom / s,
  };
}

export function containsBox(outer, inner, tolerance = 0.5) {
  return inner.x0 >= outer.x0 - tolerance && inner.x1 <= outer.x1 + tolerance
    && inner.y0 >= outer.y0 - tolerance && inner.y1 <= outer.y1 + tolerance;
}

export function imageToScreen({ cx, cy, scale }, width, height, px, py) {
  return { x: width / 2 + (px - cx) * scale, y: height / 2 + (py - cy) * scale };
}

export function legacyFraming(width, height) {
  const scale = Math.max(width / IMAGE_WIDTH, height / IMAGE_HEIGHT);
  const visibleH = height / scale;
  const slack = Math.max(0, visibleH / 2 - (LEGACY.calculatorHalfHeightPx + LEGACY.marginPx));
  const shift = Math.min(LEGACY.shiftDownPx, slack);
  const cy = clamp(LEGACY.focusY - shift, visibleH / 2, IMAGE_HEIGHT - visibleH / 2);
  return { cx: IMAGE_WIDTH / 2, cy, scale };
}

export function fitBox(width, height, box, { insets = ZERO_INSETS, padding = 0, maxScale = Infinity } = {}) {
  const target = expandBox(box, padding);
  const ins = normalizeInsets(insets, width, height);
  const aw = Math.max(1, width - ins.left - ins.right);
  const ah = Math.max(1, height - ins.top - ins.bottom);
  const bw = Math.max(1, target.x1 - target.x0);
  const bh = Math.max(1, target.y1 - target.y0);
  const scale = Math.min(aw / bw, ah / bh, maxScale);

  const bcx = (target.x0 + target.x1) / 2;
  const bcy = (target.y0 + target.y1) / 2;
  const offX = (ins.left + aw / 2 - width / 2) / scale;
  const offY = (ins.top + ah / 2 - height / 2) / scale;
  let cx = bcx - offX;
  let cy = bcy - offY;

  const hw = width / scale / 2;
  const hh = height / scale / 2;
  const boxX = [target.x1 - hw + ins.right / scale, target.x0 + hw - ins.left / scale];
  const boxY = [target.y1 - hh + ins.bottom / scale, target.y0 + hh - ins.top / scale];

  if (hw * 2 <= IMAGE_WIDTH) cx = clamp(cx, hw, IMAGE_WIDTH - hw);
  if (hh * 2 <= IMAGE_HEIGHT) cy = clamp(cy, hh, IMAGE_HEIGHT - hh);
  if (boxX[0] <= boxX[1]) cx = clamp(cx, boxX[0], boxX[1]);
  if (boxY[0] <= boxY[1]) cy = clamp(cy, boxY[0], boxY[1]);

  return { cx, cy, scale };
}

export function rectsIntersect(a, b) {
  return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
}

export function insetsFromObstacles(obstacles = [], width, height) {
  const insets = { top: 0, right: 0, bottom: 0, left: 0 };
  for (const r of obstacles) {
    if (!r || !(r.x1 > r.x0 && r.y1 > r.y0)) continue;
    if (r.x1 <= 0 || r.x0 >= width || r.y1 <= 0 || r.y0 >= height) continue;
    const options = [
      ["top", r.y1, r.y1 / height],
      ["bottom", height - r.y0, (height - r.y0) / height],
      ["left", r.x1, r.x1 / width],
      ["right", width - r.x0, (width - r.x0) / width],
    ];
    options.sort((a, b) => a[2] - b[2]);
    const [edge, size] = options[0];
    insets[edge] = Math.max(insets[edge], size);
  }
  return normalizeInsets(insets, width, height);
}

function boxToScreen(framing, width, height, box) {
  const a = imageToScreen(framing, width, height, box.x0, box.y0);
  const b = imageToScreen(framing, width, height, box.x1, box.y1);
  return { x0: a.x, y0: a.y, x1: b.x, y1: b.y };
}

export function computeFraming({ width, height, view, boxes, obstacles = [] }) {
  if (!(width > 0 && height > 0)) return legacyFraming(1, 1);
  const insets = insetsFromObstacles(obstacles, width, height);

  if (view === VIEWS.CALCULATOR || view === VIEWS.NOTEBOOK) {
    const box = view === VIEWS.CALCULATOR ? boxes.calculator : boxes.notebook;
    return fitBox(width, height, box, { insets, padding: VIEW_PADDING[view], maxScale: MAX_SCALE[view] });
  }

  if (width / height >= LEGACY.minAspect) {
    const legacy = legacyFraming(width, height);
    const content = boxToScreen(legacy, width, height, boxes.content);
    const visible = content.x0 >= 0 && content.y0 >= 0 && content.x1 <= width && content.y1 <= height;
    if (visible && !obstacles.some((r) => r && rectsIntersect(r, content))) return legacy;
  }
  return fitBox(width, height, boxes.content, {
    insets,
    padding: VIEW_PADDING.overview,
    maxScale: MAX_SCALE.overview,
  });
}

export function keyPitch(framing, calculatorBox) {
  return ((calculatorBox.x1 - calculatorBox.x0) * framing.scale) / KEY_COLUMNS;
}

export function chooseDefaultView({ width, height, boxes, obstacles = [], touch = false }) {
  const overview = computeFraming({ width, height, view: VIEWS.OVERVIEW, boxes, obstacles });
  const min = touch ? MIN_KEY_PITCH.touch : MIN_KEY_PITCH.mouse;
  return keyPitch(overview, boxes.calculator) >= min ? VIEWS.OVERVIEW : VIEWS.CALCULATOR;
}

export function viewportClass(width, height) {
  const shortSide = Math.min(width, height);
  if (shortSide < 600) return "phone";
  if (width < 1100) return "tablet";
  return "desktop";
}

export function lerpFraming(from, to, t) {
  const k = clamp(t, 0, 1);
  const scale = Math.exp(Math.log(from.scale) + (Math.log(to.scale) - Math.log(from.scale)) * k);
  return {
    cx: from.cx + (to.cx - from.cx) * k,
    cy: from.cy + (to.cy - from.cy) * k,
    scale,
  };
}

export function framingDistance(a, b) {
  return Math.max(Math.abs(a.cx - b.cx), Math.abs(a.cy - b.cy), Math.abs(Math.log(a.scale / b.scale)) * 400);
}
