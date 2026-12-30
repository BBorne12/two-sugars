// The scratch-off panel: foil painted on a canvas, erased by finger or mouse.

const ENOUGH = 0.42; // share of the foil that has to go before the rest falls away

export function scratchPanel(canvas, onReveal) {
  const box = canvas.getBoundingClientRect();
  const scale = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(box.width * scale);
  canvas.height = Math.round(box.height * scale);
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.scale(scale, scale);
  paintFoil(g, box.width, box.height);

  let last = null;
  let moves = 0;
  let finished = false;

  const point = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const rub = (from, to) => {
    g.globalCompositeOperation = 'destination-out';
    g.strokeStyle = '#000'; // fully opaque, so one pass removes the foil
    g.lineCap = 'round';
    g.lineWidth = Math.max(40, box.width / 8);
    g.beginPath();
    g.moveTo(from.x, from.y);
    g.lineTo(to.x + 0.01, to.y);
    g.stroke();
  };
  const cleared = () => {
    const { data } = g.getImageData(0, 0, canvas.width, canvas.height);
    let gone = 0;
    let seen = 0;
    for (let i = 3; i < data.length; i += 4 * 97) {
      seen++;
      if (data[i] < 40) gone++;
    }
    return gone / seen;
  };
  const check = () => {
    if (finished || cleared() < ENOUGH) return;
    finished = true;
    canvas.classList.add('gone');
    setTimeout(onReveal, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 450);
  };

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    last = point(e);
    rub(last, last);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!last) return;
    const p = point(e);
    rub(last, p);
    last = p;
    if (++moves % 12 === 0) check();
  });
  for (const type of ['pointerup', 'pointercancel'])
    canvas.addEventListener(type, () => {
      last = null;
      check();
    });
}

function paintFoil(g, w, h) {
  const fill = g.createLinearGradient(0, 0, w, h);
  fill.addColorStop(0, '#f9b67d');
  fill.addColorStop(0.5, '#f08f4c');
  fill.addColorStop(1, '#e27a36');
  g.fillStyle = fill;
  g.fillRect(0, 0, w, h);

  // Rows of coffee beans pressed into the foil.
  g.strokeStyle = 'rgba(255,255,255,.34)';
  g.lineWidth = 1.6;
  const step = 46;
  for (let row = 0; row * step < h + step; row++)
    for (let col = 0; col * step < w + step; col++) {
      g.save();
      g.translate(col * step + (row % 2 ? step / 2 : 0), row * step);
      g.rotate((row + col) % 2 ? 0.7 : -0.7);
      g.beginPath();
      g.ellipse(0, 0, 8, 12, 0, 0, Math.PI * 2);
      g.moveTo(0, -12);
      g.bezierCurveTo(5, -4, -5, 4, 0, 12);
      g.stroke();
      g.restore();
    }

  const size = Math.min(28, w / 15);
  g.font = `${size}px Caprasimo, Georgia, serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const text = 'Scratch here together';
  const tw = g.measureText(text).width + 44;
  g.fillStyle = '#2a0f12';
  g.beginPath();
  g.roundRect((w - tw) / 2, h / 2 - size, tw, size * 2, 14);
  g.fill();
  g.fillStyle = '#fff';
  g.fillText(text, w / 2, h / 2 + 1);
}
