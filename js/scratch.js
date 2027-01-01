// The scratch-off panel: foil painted on a canvas, rubbed away with a finger or the mouse.
// Nothing here is needed to see what's underneath: there's always a button for that too.

const ENOUGH = 0.45; // share of the foil that has to go before the rest falls away
const CELL = 10;

/** Keeps track of how much of a `w` by `h` panel has been rubbed away, by a grid of small squares. */
export function wear(w, h) {
  const [cols, rows] = [w, h].map((side) => Math.max(1, Math.round(side / CELL)));
  const gone = new Set();
  return {
    rub(from, to, width) {
      const [dx, dy] = [to.x - from.x, to.y - from.y];
      const long = dx * dx + dy * dy;
      for (let i = 0; i < cols * rows; i++) {
        const [x, y] = [((i % cols) + 0.5) * (w / cols), (Math.floor(i / cols) + 0.5) * (h / rows)];
        const along = long ? Math.min(1, Math.max(0, ((x - from.x) * dx + (y - from.y) * dy) / long)) : 0;
        if (Math.hypot(x - from.x - along * dx, y - from.y - along * dy) <= width / 2) gone.add(i);
      }
    },
    share: () => gone.size / (cols * rows),
  };
}

/** Cover what's under `canvas`. `pattern` is a picture, as SVG, to repeat across the foil. Calls `onReveal` once. */
export function scratchPanel(canvas, { label, pattern, onReveal }) {
  const g = canvas.getContext('2d');
  const art = new Image();
  let size = { w: 0, h: 0 };
  let worn = wear(1, 1);
  let touched = false; // some foil is gone
  let start = null; // where the finger went down
  let last = null; // where it was last, once it's scratching
  let done = false;

  const paint = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h || done) return;
    const scale = Math.min(3, window.devicePixelRatio || 1);
    Object.assign(canvas, { width: Math.round(w * scale), height: Math.round(h * scale) });
    g.scale(scale, scale);
    paintFoil(g, w, h, label, art);
    [size, worn, touched] = [{ w, h }, wear(w, h), false];
  };
  const point = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const rub = (from, to) => {
    const width = Math.max(44, size.w / 9);
    g.globalCompositeOperation = 'destination-out';
    Object.assign(g, { strokeStyle: '#000', lineCap: 'round', lineWidth: width });
    g.beginPath();
    g.moveTo(from.x, from.y);
    g.lineTo(to.x + 0.01, to.y);
    g.stroke();
    worn.rub(from, to, width);
    [touched, last] = [true, to];
    if (worn.share() < ENOUGH) return;
    done = true;
    stop();
    onReveal();
  };
  const stop = () => {
    start = last = null;
    delete canvas.dataset.busy;
  };

  canvas.addEventListener('pointerdown', (e) => {
    if (done || e.button || !e.isPrimary) return;
    start = point(e);
    canvas.dataset.busy = '';
    canvas.setPointerCapture(e.pointerId);
    if (e.pointerType === 'mouse') rub(start, start);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!start || !e.isPrimary) return;
    const p = point(e);
    // The foil is in the middle of a page, so a finger going up or down is scrolling past. Sideways is scratching,
    // and from then on any direction is.
    const [dx, dy] = [Math.abs(p.x - start.x), Math.abs(p.y - start.y)];
    if (last || dx > Math.max(4, dy)) rub(last || start, p);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, stop);
  canvas.addEventListener('touchmove', (e) => last && e.cancelable && e.preventDefault(), { passive: false });

  // Runs before the page is first shown, so you never catch a glimpse, and again if the panel changes size.
  new ResizeObserver(() => (canvas.clientWidth !== size.w || canvas.clientHeight !== size.h) && paint()).observe(canvas);
  art.src = `data:image/svg+xml,${encodeURIComponent(pattern)}`;
  const font = document.fonts?.load(`24px ${getComputedStyle(canvas).fontFamily}`);
  for (const ready of [art.decode(), font]) ready?.then(() => touched || paint()).catch(() => {});
}

function paintFoil(g, w, h, label, art) {
  const style = getComputedStyle(g.canvas);
  const color = (name) => style.getPropertyValue(name).trim(); // each side has its own, in the stylesheet
  g.fillStyle = color('--foil');
  g.fillRect(0, 0, w, h);
  const shine = g.createLinearGradient(0, 0, w, h);
  for (const [at, tone] of [[0, 'rgba(255,255,255,.34)'], [0.45, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,0,.1)']]) shine.addColorStop(at, tone);
  g.fillStyle = shine;
  g.fillRect(0, 0, w, h);
  if (art.complete && art.naturalWidth) for (let y = 0; y < h; y += art.height) for (let x = 0; x < w; x += art.width) g.drawImage(art, x, y);

  const size = Math.min(23, w / 13);
  g.font = `${size}px ${style.fontFamily}`;
  Object.assign(g, { textAlign: 'center', textBaseline: 'middle', fillStyle: color('--ink') });
  const wide = g.measureText(label).width + size * 1.8;
  g.beginPath();
  g[g.roundRect ? 'roundRect' : 'rect']((w - wide) / 2, h / 2 - size * 1.05, wide, size * 2.1, 12);
  g.fill();
  g.fillStyle = '#fff';
  g.fillText(label, w / 2, h / 2 + 1);
}
