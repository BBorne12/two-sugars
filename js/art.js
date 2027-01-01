// All the drawings, as SVG. Light falls from the top left; shadows go down and right.

/** Book covers. The ids are the same on every side, because a book only remembers its id. */
export const COVERS = {
  sugars: {
    cherry: { bg: '#b4182d', saucer: '#ffd9dc', ring: '#f2a5af', ink: '#ffffff', spine: '#8d0f21' },
    leaf: { bg: '#1c5a43', saucer: '#ffd9dc', ring: '#f2a5af', ink: '#ffffff', spine: '#124030', kind: 1 },
    enamel: { bg: '#1f4f91', saucer: '#dcebff', ring: '#9fc0ec', ink: '#ffffff', spine: '#153a6e' },
    apricot: { bg: '#f59a57', saucer: '#fff0e4', ring: '#f6c39c', ink: '#2a0f12', spine: '#d97c38' },
    plum: { bg: '#56193b', saucer: '#ffd9dc', ring: '#f2a5af', ink: '#ffffff', spine: '#3b0f28', kind: 1 },
  },
  scoops: {
    cherry: { bg: '#0d6b5e', saucer: '#dcf5ec', ring: '#93d3be', ink: '#ffffff', spine: '#084c42' },
    leaf: { bg: '#bf3958', saucer: '#ffe3e8', ring: '#f5a9b8', ink: '#ffffff', spine: '#962440', kind: 1 },
    enamel: { bg: '#45479b', saucer: '#e3e4ff', ring: '#adb0ec', ink: '#ffffff', spine: '#303279', kind: 2 },
    apricot: { bg: '#ffc14d', saucer: '#fff4dc', ring: '#f7d48e', ink: '#2a1710', spine: '#e09f27' },
    plum: { bg: '#4b2a1d', saucer: '#f6e6d8', ring: '#dcb898', ink: '#ffffff', spine: '#331a10', kind: 1 },
  },
  slices: {
    cherry: { bg: '#1f4f9e', saucer: '#e3eefc', ring: '#9dbfe9', ink: '#ffffff', spine: '#153a77' },
    leaf: { bg: '#bd3217', saucer: '#ffe9df', ring: '#f3b49c', ink: '#ffffff', spine: '#93230d', kind: 1 },
    enamel: { bg: '#22603a', saucer: '#e6f2de', ring: '#a9cf9f', ink: '#ffffff', spine: '#164529', kind: 2 },
    apricot: { bg: '#f4b63f', saucer: '#fff4d9', ring: '#f2d08a', ink: '#1a1f36', spine: '#d3931c', kind: 1 },
    plum: { bg: '#262b52', saucer: '#e3e6fa', ring: '#a9b0de', ink: '#ffffff', spine: '#181b3a' },
  },
  patties: {
    cherry: { bg: '#9a3412', saucer: '#fff0d6', ring: '#f0c48b', ink: '#ffffff', spine: '#74240a' },
    leaf: { bg: '#3f6a1f', saucer: '#f3f5d8', ring: '#c6d490', ink: '#ffffff', spine: '#2c4d14', kind: 1 },
    enamel: { bg: '#1d6470', saucer: '#dff2f2', ring: '#9acfd2', ink: '#ffffff', spine: '#124751' },
    apricot: { bg: '#f7c02f', saucer: '#fff6db', ring: '#f0d17c', ink: '#2b1508', spine: '#d69b0e', kind: 1 },
    plum: { bg: '#4a2413', saucer: '#fbead2', ring: '#dfb98a', ink: '#ffffff', spine: '#32170b' },
  },
};

const HEART = 'M0 .34C-.62 -.02 -.36 -.5 0 -.2C.36 -.5 .62 -.02 0 .34Z';

/** A cup on a saucer, seen from above. Kind 0 is a latte, 1 is black coffee. */
function cup(x, y, r, { saucer = '#ffd9dc', ring = '#f2a5af', kind = 0, turn = 20 } = {}) {
  const coffee =
    kind === 0
      ? `<circle r="${r * 0.47}" fill="#a9632f"/><circle r="${r * 0.42}" fill="#c07c43"/>
         <path d="${HEART}" transform="rotate(${-turn - 12}) scale(${r * 0.72})" fill="#fff3e2"/>
         <path d="${HEART}" transform="rotate(${-turn - 12}) translate(0 ${r * 0.01}) scale(${r * 0.4})" fill="#c98b54"/>`
      : `<circle r="${r * 0.47}" fill="#7a4427"/><circle r="${r * 0.44}" fill="#3a1610"/>
         <path d="M${-r * 0.3} ${-r * 0.12}A${r * 0.33} ${r * 0.33} 0 0 1 ${-r * 0.02} ${-r * 0.33}" transform="rotate(${-turn})" fill="none" stroke="#8a5a43" stroke-width="${r * 0.045}" stroke-linecap="round"/>`;
  return `<g transform="translate(${x} ${y})">
    <circle cx="${r * 0.09}" cy="${r * 0.13}" r="${r}" fill="#2a0f12" opacity=".22"/>
    <circle r="${r}" fill="${saucer}"/>
    <circle r="${r * 0.93}" fill="none" stroke="${ring}" stroke-width="${r * 0.035}"/>
    <circle r="${r * 0.7}" fill="${ring}" opacity=".35"/>
    <circle cx="${r * 0.09}" cy="${r * 0.12}" r="${r * 0.57}" fill="#2a0f12" opacity=".2"/>
    <g transform="rotate(${turn})">
      <rect x="${r * 0.42}" y="${-r * 0.13}" width="${r * 0.42}" height="${r * 0.26}" rx="${r * 0.12}" fill="none" stroke="#fff" stroke-width="${r * 0.09}"/>
      <circle r="${r * 0.57}" fill="#fff"/>
      <circle r="${r * 0.51}" fill="#ead3d2"/>
      ${coffee}
    </g>
    <path d="M${-r * 0.54} ${-r * 0.02}A${r * 0.54} ${r * 0.54} 0 0 1 ${-r * 0.1} ${-r * 0.53}" fill="none" stroke="#fff" stroke-width="${r * 0.05}" stroke-linecap="round" opacity=".9"/>
  </g>`;
}

// Ice cream flavors: the scoop, its shaded edge, its highlight.
const FLAVORS = {
  strawberry: ['#f08ea2', '#db6a83', '#fbc3cd'],
  chocolate: ['#7a4630', '#5a2e1d', '#a06a50'],
  vanilla: ['#fbeac4', '#ecd097', '#fffaf0'],
  pistachio: ['#a9cf86', '#87b161', '#d0e8b8'],
  blueberry: ['#9391d6', '#7270bb', '#c3c2ee'],
  mango: ['#ffb84a', '#ee9a22', '#ffdc9d'],
};
const PAIRS = [['strawberry', 'pistachio'], ['vanilla', 'chocolate'], ['blueberry', 'mango']];

/** A scoop with a ruffled edge. */
function scoop(x, y, r, flavor) {
  const [fill, edge, light] = FLAVORS[flavor];
  const bumps = 11;
  const at = (i, k) => `${(Math.cos((i / bumps) * 2 * Math.PI) * r * k).toFixed(2)} ${(Math.sin((i / bumps) * 2 * Math.PI) * r * k).toFixed(2)}`;
  const ruffle = Array.from({ length: bumps }, (_, i) => `Q${at(i + 0.5, 1.2)} ${at(i + 1, 0.97)}`).join('');
  return `<g transform="translate(${x} ${y})"><path d="M${at(0, 0.97)}${ruffle}Z" fill="${edge}"/><circle r="${r * 0.88}" fill="${fill}"/>
    <path d="M${-r * 0.6} ${-r * 0.12}A${r * 0.62} ${r * 0.62} 0 0 1 ${-r * 0.08} ${-r * 0.6}" fill="none" stroke="${light}" stroke-width="${r * 0.13}" stroke-linecap="round"/></g>`;
}

/** Two scoops in a dish with a wafer, seen from above. `kind` picks the flavors. */
function bowl(x, y, r, { saucer = '#dcf5ec', ring = '#93d3be', kind = 0, turn = 20 } = {}) {
  const [one, two] = PAIRS[kind];
  const sprinkles = [[-0.1, -0.14, 20], [0.12, -0.1, 80], [-0.02, 0.05, 130], [0.14, 0.12, 40], [-0.14, 0.12, 100]];
  return `<g transform="translate(${x} ${y})">
    <circle cx="${r * 0.09}" cy="${r * 0.13}" r="${r}" fill="#2a1710" opacity=".22"/>
    <circle r="${r}" fill="${saucer}"/>
    <circle r="${r * 0.93}" fill="none" stroke="${ring}" stroke-width="${r * 0.035}"/>
    <circle r="${r * 0.8}" fill="${ring}" opacity=".35"/>
    <circle cx="${r * 0.08}" cy="${r * 0.11}" r="${r * 0.71}" fill="#2a1710" opacity=".18"/>
    <circle r="${r * 0.71}" fill="#fff"/><circle r="${r * 0.64}" fill="${ring}" opacity=".55"/>
    <g transform="rotate(${turn})">
      <g transform="translate(${r * 0.06} ${-r * 0.4}) rotate(24)"><rect x="${-r * 0.075}" y="${-r * 0.42}" width="${r * 0.15}" height="${r * 0.62}" rx="${r * 0.03}" fill="#d9964a"/>
        <path d="M0 ${-r * 0.4}V${r * 0.18}M${-r * 0.07} ${-r * 0.28}H${r * 0.07}M${-r * 0.07} ${-r * 0.14}H${r * 0.07}M${-r * 0.07} 0H${r * 0.07}" stroke="#a8581a" stroke-width="${r * 0.018}"/></g>
      ${scoop(-r * 0.27, r * 0.02, r * 0.36, one)}${scoop(r * 0.27, r * 0.06, r * 0.36, two)}
      <g transform="translate(${r * 0.27} ${r * 0.06})">${sprinkles.map(([a, b, d], i) => `<rect x="${-r * 0.045}" y="${-r * 0.013}" width="${r * 0.09}" height="${r * 0.026}" rx="${r * 0.013}" fill="${['#fff', '#bf3958', '#ffc14d'][i % 3]}" transform="translate(${a * r} ${b * r}) rotate(${d})"/>`).join('')}</g>
    </g>
    <path d="M${-r * 0.675} ${-r * 0.02}A${r * 0.675} ${r * 0.675} 0 0 1 ${-r * 0.13} ${-r * 0.662}" fill="none" stroke="#fff" stroke-width="${r * 0.05}" stroke-linecap="round" opacity=".9"/>
  </g>`;
}

/** The plate everything but coffee and ice cream comes on. */
const plate = (x, y, r, saucer, ring, food) => `<g transform="translate(${x} ${y})">
    <circle cx="${r * 0.09}" cy="${r * 0.13}" r="${r}" fill="#1c120c" opacity=".22"/>
    <circle r="${r}" fill="${saucer}"/>
    <circle r="${r * 0.93}" fill="none" stroke="${ring}" stroke-width="${r * 0.035}"/>
    <circle r="${r * 0.76}" fill="#fff" opacity=".75"/>${food}
    <path d="M${-r * 0.965} ${-r * 0.02}A${r * 0.965} ${r * 0.965} 0 0 1 ${-r * 0.18} ${-r * 0.948}" fill="none" stroke="#fff" stroke-width="${r * 0.045}" stroke-linecap="round" opacity=".9"/>
  </g>`;

const basil = (x, y, s, turn) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})"><path d="M0 -.5C.42 -.3 .36 .3 0 .5C-.36 .3 -.42 -.3 0 -.5Z" fill="#3f8f3a"/><path d="M0 -.36V.4" stroke="#2a6b2a" stroke-width=".07"/></g>`;
// What's on a slice, on a grid where its tip is at y = .8 and its crust around y = -.6.
const TOPPINGS = {
  pepperoni: [[-0.2, -0.26, 0.15], [0.19, -0.2, 0.15], [-0.02, 0.14, 0.14], [0.02, -0.5, 0.09], [0.0, 0.48, 0.07]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#a8261a"/><circle cx="${x}" cy="${y}" r="${r * 0.8}" fill="#cf4130"/><path d="M${x - r * 0.45} ${y - r * 0.1}A${r * 0.5} ${r * 0.5} 0 0 1 ${x} ${y - r * 0.5}" fill="none" stroke="#e98472" stroke-width=".03" stroke-linecap="round"/>`).join(''),
  basil: `${[[-0.2, -0.3, 0.17, 0.12], [0.2, -0.12, 0.15, 0.12], [-0.04, 0.26, 0.12, 0.1]].map(([x, y, a, b]) => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="#fffaf0"/>`).join('')}${basil(0.08, -0.38, 0.3, 65)}${basil(-0.08, -0.02, 0.28, -25)}${basil(0.08, 0.4, 0.2, 40)}`,
  olive: `${[[-0.22, -0.34], [0.14, -0.4], [0.18, -0.02], [-0.1, 0.02], [0.03, 0.36]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".07" fill="none" stroke="#33263b" stroke-width=".06"/>`).join('')}<path d="M-.02 -.28Q.06 -.16 -.04 -.08M-.28 -.14Q-.16 -.2 -.12 -.1M.06 .1Q.14 .18 .06 .26" fill="none" stroke="#3f8f3a" stroke-width=".06" stroke-linecap="round"/>`,
};
/** A slice of pizza with its tip pointing down. */
function slice(x, y, s, turn, kind, shade = true) {
  const edge = 'M-.55 -.52Q0 -.94 .55 -.52Q.66 -.4 .5 -.32L.05 .8Q0 .88 -.05 .8L-.5 -.32Q-.66 -.4 -.55 -.52Z';
  return `<g transform="translate(${x} ${y})">${shade ? `<path d="${edge}" transform="translate(${s * 0.06} ${s * 0.09}) rotate(${turn}) scale(${s})" fill="#1c120c" opacity=".2"/>` : ''}
    <g transform="rotate(${turn}) scale(${s})"><path d="${edge}" fill="#c77a2c"/><path d="M-.52 -.53Q0 -.9 .52 -.53Q.58 -.46 .5 -.4Q0 -.76 -.5 -.4Q-.58 -.46 -.52 -.53Z" fill="#e8a552"/>
      <path d="M-.47 -.36Q0 -.7 .47 -.36L.04 .76Q0 .83 -.04 .76Z" fill="#cf3f22"/><path d="M-.42 -.34Q0 -.64 .42 -.34L.04 .7Q0 .76 -.04 .7Z" fill="#ffcf5e"/>${TOPPINGS[kind]}</g></g>`;
}
const PIES = [['pepperoni', 'basil'], ['basil', 'pepperoni'], ['olive', 'basil']];
/** Two slices on a plate, seen from above. */
function pizza(x, y, r, { saucer = '#e3eefc', ring = '#9dbfe9', kind = 0, turn = 20 } = {}) {
  const [one, two] = PIES[kind];
  return plate(x, y, r, saucer, ring, `<g transform="rotate(${turn})">${slice(-r * 0.33, -r * 0.04, r * 0.72, -25, one)}${slice(r * 0.33, -r * 0.04, r * 0.72, 25, two)}</g>`);
}

const fry = (x, y, length, turn, s) => `<g transform="translate(${x} ${y}) rotate(${turn})"><rect x="${-s / 2}" y="${-length / 2}" width="${s}" height="${length}" rx="${s * 0.2}" fill="#dd9a25"/><rect x="${-s / 2}" y="${-length / 2}" width="${s * 0.68}" height="${length * 0.97}" rx="${s * 0.2}" fill="#ffcb52"/></g>`;
/** A burger from above: bun, seeds, and what sticks out from under it. */
function topBun(x, y, r, turn) {
  const bumps = 13;
  const at = (i, k) => `${(Math.cos((i / bumps) * 2 * Math.PI) * r * k).toFixed(2)} ${(Math.sin((i / bumps) * 2 * Math.PI) * r * k).toFixed(2)}`;
  const lettuce = Array.from({ length: bumps }, (_, i) => `Q${at(i + 0.5, i % 2 ? 1.26 : 1.16)} ${at(i + 1, 1.0)}`).join('');
  const seeds = [[-0.36, -0.3, 30], [0.02, -0.52, 80], [0.36, -0.3, 120], [-0.5, 0.12, 160], [-0.08, -0.08, 15], [0.3, 0.08, 60], [0.56, 0.16, 100], [-0.24, 0.4, 130], [0.14, 0.46, 20]];
  return `<g transform="translate(${x} ${y})"><circle cx="${r * 0.13}" cy="${r * 0.18}" r="${r * 1.08}" fill="#1c120c" opacity=".2"/><g transform="rotate(${turn})">
    <path d="M${at(0, 1)}${lettuce}Z" fill="#6fa83a"/><rect x="${-r * 0.83}" y="${-r * 0.83}" width="${r * 1.66}" height="${r * 1.66}" rx="${r * 0.12}" fill="#ffb92e" transform="rotate(20)"/>
    <circle r="${r}" fill="#c9782f"/><circle r="${r * 0.9}" cx="${-r * 0.03}" cy="${-r * 0.03}" fill="#e39a4a"/></g>
    <path d="M${-r * 0.68} ${-r * 0.1}A${r * 0.69} ${r * 0.69} 0 0 1 ${-r * 0.12} ${-r * 0.68}" fill="none" stroke="#f6c283" stroke-width="${r * 0.12}" stroke-linecap="round"/>
    ${seeds.map(([a, b, d]) => `<ellipse cx="0" cy="0" rx="${r * 0.075}" ry="${r * 0.042}" fill="#fff2d4" transform="translate(${a * r} ${b * r}) rotate(${d})"/>`).join('')}</g>`;
}
/** A burger and fries on a plate, seen from above. Kind 1 has pickles instead of fries. */
function burger(x, y, r, { saucer = '#fff0d6', ring = '#f0c48b', kind = 0, turn = 20 } = {}) {
  const fries = [[0.42, -0.34, 0.62, 30], [0.56, -0.1, 0.6, 72], [0.5, 0.14, 0.64, 8], [0.34, 0.36, 0.56, 118], [0.6, 0.26, 0.5, 48], [0.44, -0.08, 0.6, 150]];
  const side = kind === 1 ? [[0.52, -0.3], [0.62, 0.02], [0.46, 0.32]].map(([a, b], i) => pickle(a * r, b * r, r * 0.19, i * 50)).join('') : fries.map(([a, b, l, d]) => fry(a * r, b * r, l * r, d, r * 0.1)).join('');
  return plate(x, y, r, saucer, ring, `<g transform="rotate(${turn})">${side}</g>${topBun(-Math.cos((turn * Math.PI) / 180) * r * 0.2, -Math.sin((turn * Math.PI) / 180) * r * 0.2, r * 0.5, turn)}`);
}
const pickle = (x, y, r, turn) => `<g transform="translate(${x} ${y})"><circle cx="${r * 0.16}" cy="${r * 0.22}" r="${r}" fill="#1c120c" opacity=".2"/><g transform="rotate(${turn})"><circle r="${r}" fill="#55812a"/><circle r="${r * 0.84}" fill="#b4cc62"/>${[0, 1, 2, 3, 4, 5].map((i) => `<ellipse rx="${r * 0.1}" ry="${r * 0.17}" fill="#dfe9a6" transform="rotate(${i * 60}) translate(0 ${-r * 0.45})"/>`).join('')}</g></g>`;

/** A cone lying on the table. Turned 0, it points down. */
const cone = (x, y, s, turn, flavor) => `<g transform="translate(${x} ${y})">
    <g transform="translate(${s * 0.08} ${s * 0.12}) rotate(${turn})" fill="#2a1710" opacity=".22"><circle cy="${-s * 0.3}" r="${s * 0.4}"/><path d="M${-s * 0.36} ${-s * 0.16}L0 ${s}L${s * 0.36} ${-s * 0.16}Z"/></g>
    <g transform="rotate(${turn})"><path d="M${-s * 0.36} ${-s * 0.16}L${-s * 0.04} ${s * 0.96}Q0 ${s * 1.04} ${s * 0.04} ${s * 0.96}L${s * 0.36} ${-s * 0.16}Z" fill="#e2a357"/>
      <path d="M${-s * 0.27} ${s * 0.14}L${s * 0.12} ${s * 0.64}M${-s * 0.17} ${s * 0.5}L${s * 0.05} ${s * 0.8}M${-s * 0.1} 0L${s * 0.21} ${s * 0.38}M${s * 0.27} ${s * 0.14}L${-s * 0.12} ${s * 0.64}M${s * 0.17} ${s * 0.5}L${-s * 0.05} ${s * 0.8}M${s * 0.1} 0L${-s * 0.21} ${s * 0.38}" stroke="#b8742c" stroke-width="${s * 0.035}" fill="none"/>
      ${scoop(0, -s * 0.3, s * 0.42, flavor)}</g></g>`;

function cube(x, y, s, turn) {
  return `<g transform="translate(${x} ${y}) rotate(${turn})">
    <rect x="${-s * 0.42}" y="${-s * 0.36}" width="${s}" height="${s}" rx="${s * 0.12}" fill="#2a0f12" opacity=".22"/>
    <rect x="${-s / 2}" y="${-s / 2 + s * 0.1}" width="${s}" height="${s}" rx="${s * 0.12}" fill="#e9b9bf"/>
    <rect x="${-s / 2}" y="${-s / 2}" width="${s}" height="${s * 0.96}" rx="${s * 0.12}" fill="#fff"/>
    ${[[-0.25, -0.2], [0.15, -0.28], [0.26, 0.12], [-0.1, 0.18], [0.02, -0.04], [-0.3, 0.24]]
      .map(([a, b]) => `<rect x="${a * s}" y="${b * s}" width="${s * 0.07}" height="${s * 0.07}" fill="#f3cfd3"/>`)
      .join('')}
  </g>`;
}

const spoon = (x, y, k, turn) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${k})">
  <g transform="translate(5 8)" opacity=".22" fill="#2a0f12"><ellipse rx="24" ry="34"/><rect x="-5" y="28" width="10" height="150" rx="5"/></g>
  <rect x="-5" y="28" width="10" height="150" rx="5" fill="#dfe3ea"/><ellipse rx="24" ry="34" fill="#eef0f5"/>
  <ellipse cx="2" cy="2" rx="17" ry="26" fill="#c3c9d4"/><path d="M-9 -12Q-4 -22 6 -22" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/></g>`;

/** A shaker of chili flakes or cheese, from above, with some of it spilled. */
const shaker = (x, y, r, fill, bits) => `<g transform="translate(${x} ${y})">${[[1.5, 0.3, 20], [1.34, 0.86, 70], [1.72, -0.16, 130], [1.9, 0.5, 100], [1.62, 0.96, 10], [1.2, 1.22, 50]].map(([a, b, d]) => `<rect x="${-r * 0.09}" y="${-r * 0.05}" width="${r * 0.18}" height="${r * 0.1}" rx="${r * 0.03}" fill="${bits}" transform="translate(${a * r} ${b * r}) rotate(${d})"/>`).join('')}
  <circle cx="${r * 0.14}" cy="${r * 0.2}" r="${r}" fill="#1c120c" opacity=".22"/><circle r="${r}" fill="${fill}"/><circle r="${r * 0.8}" fill="#e9edf4"/><circle r="${r * 0.8}" fill="none" stroke="#b9c2d1" stroke-width="${r * 0.06}"/>
  ${[[0, 0], ...[0, 1, 2, 3, 4, 5].map((i) => [Math.cos((i * Math.PI) / 3) * 0.42, Math.sin((i * Math.PI) / 3) * 0.42])].map(([a, b]) => `<circle cx="${(a * r).toFixed(2)}" cy="${(b * r).toFixed(2)}" r="${r * 0.09}" fill="#56617a"/>`).join('')}</g>`;
/** A little dish of sauce. */
const dip = (x, y, r, sauce, light) => `<g transform="translate(${x} ${y})"><circle cx="${r * 0.14}" cy="${r * 0.2}" r="${r}" fill="#1c120c" opacity=".22"/><circle r="${r}" fill="#fff"/><circle r="${r * 0.82}" fill="#e6ddd0"/><circle r="${r * 0.76}" fill="${sauce}"/><path d="M${-r * 0.5} ${-r * 0.08}A${r * 0.5} ${r * 0.5} 0 0 1 ${-r * 0.08} ${-r * 0.5}" fill="none" stroke="${light}" stroke-width="${r * 0.1}" stroke-linecap="round"/></g>`;
const cutter = (x, y, k, turn) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${k})"><g transform="translate(5 8)" opacity=".22" fill="#1c120c"><circle r="40"/><rect x="-10" y="38" width="20" height="130" rx="10"/></g>
  <circle r="40" fill="#dfe5ee"/><circle r="40" fill="none" stroke="#b9c2d1" stroke-width="3"/><path d="M-26 -12A28 28 0 0 1 -6 -28" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/><rect x="-5" y="-4" width="10" height="60" rx="5" fill="#9aa6ba"/><circle r="6" fill="#56617a"/><rect x="-10" y="46" width="20" height="122" rx="10" fill="#bd3217"/><rect x="-5" y="56" width="5" height="96" rx="2.5" fill="#e0674d"/></g>`;

/** Each side's drawings: what's served, what's on the table beside it, what's tucked in the corner of a cover, and the logo. */
const ART = {
  sugars: {
    dish: cup, turns: [24, 196, 205],
    table: () => cube(566, 746, 62, 14) + cube(646, 762, 62, -17) + spoon(300, 172, 1.05, 62),
    corner: () => cube(52, 252, 34, 14) + cube(38, 206, 34, -20),
    logo: '<rect x="5" y="9" width="27" height="27" rx="5" transform="rotate(-10 18 22)" fill="#b4182d"/><rect x="33" y="10" width="27" height="27" rx="5" transform="rotate(9 46 23)" fill="#2a0f12"/>',
  },
  scoops: {
    dish: bowl, turns: [24, -16, -28],
    table: () => cone(548, 742, 92, -62, 'mango') + cone(668, 724, 92, -34, 'blueberry') + spoon(300, 172, 1.05, 62),
    corner: (c) => cone(44, 206, 52, 24, c.kind === 1 ? 'strawberry' : 'chocolate'),
    logo: scoop(18, 23, 15, 'strawberry') + scoop(46, 23, 15, 'chocolate'),
  },
  slices: {
    dish: pizza, turns: [24, -18, -24],
    table: () => shaker(560, 752, 42, '#bd3217', '#d8432a') + shaker(672, 738, 42, '#22603a', '#fff3cf') + cutter(292, 190, 1.05, 62),
    corner: () => basil(46, 250, 62, 40) + basil(40, 196, 48, -50),
    logo: slice(17, 21, 23, 7, 'pepperoni', false) + slice(47, 21, 23, -7, 'basil', false),
  },
  patties: {
    dish: burger, turns: [24, 200, 200],
    table: () => dip(556, 752, 46, '#c42f1b', '#f08a72') + dip(668, 738, 46, '#f5b921', '#ffe08a') + [[250, 200, 62], [312, 156, 38], [356, 214, 84]].map(([x, y, turn]) => fry(x + 6, y + 9, 128, turn, 19).replace(/#dd9a25|#ffcb52/g, '#1c120c').replace('<g ', '<g opacity=".18" ') + fry(x, y, 128, turn, 19)).join(''),
    corner: () => pickle(50, 250, 24, 10) + pickle(38, 198, 20, 40),
    logo: '<path d="M9 15.500C9 6 19 2.500 32 2.500S55 6 55 15.500Z" fill="#d98f3f"/><path d="M22 9.500h3M31 7h3M40 9.500h3" stroke="#fff2d4" stroke-width="2.200" stroke-linecap="round"/><path d="M8 17.500Q12 22 16 18.500T24 18.500T32 18.500T40 18.500T48 18.500T56 17.500" fill="none" stroke="#5d932f" stroke-width="3.400" stroke-linecap="round"/><rect x="8" y="20.500" width="48" height="6.500" rx="3.200" fill="#5d2b14"/><path d="M9 27H55L44 31.500L36 27.500Z" fill="#f2a516"/><rect x="8" y="29" width="48" height="6.500" rx="3.200" fill="#5d2b14"/><path d="M9 36.500H55Q55 42.500 47 42.500H17Q9 42.500 9 36.500Z" fill="#d98f3f"/>',
  },
};
/** What's served on each side: a cup of coffee, two scoops, two slices, or a burger. */
export const dish = (side, ...rest) => ART[side].dish(...rest);

const SCENE = {
  sugars: { ground: '#fbcdd2', table: '#b4182d', rim: '#cf3a4e', book: '#1c5a43', line: '#e6c3c5', pin: '#b4182d', pin2: '#1c5a43', alt: 'A café table from above: two coffees, two sugar cubes and a book open to a map of coffee shops' },
  scoops: { ground: '#c4ecdd', table: '#0d6b5e', rim: '#2f8b7c', book: '#bf3958', line: '#cfe3da', pin: '#0d6b5e', pin2: '#bf3958', alt: 'A table from above: two dishes of ice cream, two cones and a book open to a map of ice cream shops' },
  slices: { ground: '#cfe1f6', table: '#1f4f9e', rim: '#4472bd', book: '#bd3217', line: '#ccd9ea', pin: '#1f4f9e', pin2: '#bd3217', alt: 'A table from above: two plates of pizza, chili flakes, cheese and a book open to a map of pizza places' },
  patties: { ground: '#ffe08f', table: '#9a3412', rim: '#bd5a33', book: '#3f6a1f', line: '#ecdcb6', pin: '#9a3412', pin2: '#3f6a1f', alt: 'A table from above: two burgers, fries, two sauces and a book open to a map of burger places' },
};

/** The table on the welcome screen, with a book open to a map of shops. */
export function tableScene(side) {
  const c = SCENE[side];
  const { turns, table } = ART[side];
  const line = (x, y, w) => `<rect x="${x}" y="${y}" width="${w}" height="9" rx="4.5" fill="${c.line}"/>`;
  const row = (y, w, n) => `${line(-196, y, w)}${[0, 1, 2, 3, 4].map((k) => `<g transform="translate(${-196 + k * 25} ${y + 16}) scale(.72)">${markShape(side, k < n)}</g>`).join('')}`;
  const spot = (x, y, fill = c.pin) => `<g transform="translate(${x} ${y})"><ellipse cx="4" cy="3" rx="11" ry="4" fill="#2a0f12" opacity=".2"/><path d="M0 2C-20 -20 -17 -44 0 -44S20 -20 0 2Z" fill="${fill}"/><circle cy="-27" r="7" fill="#fff"/></g>`;
  return `<svg viewBox="0 0 900 900" preserveAspectRatio="xMinYMid slice" role="img" aria-label="${c.alt}">
    <defs><linearGradient id="art-fold"><stop offset="0" stop-color="${c.line}" stop-opacity="0"/><stop offset="1" stop-color="${c.line}"/></linearGradient>
    <clipPath id="art-clip"><rect x="26" y="-142" width="220" height="266" rx="14"/></clipPath></defs>
    <rect width="900" height="900" fill="${c.ground}"/>
    <circle cx="507" cy="500" r="462" fill="#2a0f12" opacity=".16"/>
    <circle cx="480" cy="462" r="462" fill="${c.table}"/>
    <circle cx="480" cy="462" r="436" fill="none" stroke="${c.rim}" stroke-width="7"/>
    <g transform="translate(442 470) rotate(-9)">
      <rect x="-266" y="-164" width="560" height="356" rx="16" fill="#2a0f12" opacity=".28"/>
      <rect x="-282" y="-184" width="564" height="360" rx="16" fill="${c.book}"/>
      <path d="M0 -168Q-130 -184 -268 -168V160Q-130 146 0 162Z" fill="#fff"/>
      <path d="M0 -168Q130 -184 268 -168V160Q130 146 0 162Z" fill="#fff"/>
      <path d="M0 -168Q-30 -172 -60 -173.500V150.500Q-30 152 0 162Z" fill="url(#art-fold)"/>
      ${[[-124, 5], [-38, 4], [48, 3]].map(([y, n], k) => `<circle cx="-228" cy="${y + 16}" r="15" fill="${k ? c.pin : c.pin2}"/>${row(y, [138, 112, 146][k], n)}`).join('')}
      <g clip-path="url(#art-clip)"><rect x="26" y="-142" width="220" height="266" fill="#f6ead9"/>
        <path d="M150 -142H246V-60L176 -44Z" fill="#cfe3c4"/><path d="M26 60Q90 40 130 84T246 96V124H26Z" fill="#bfd9ee"/>
        <path d="M26 -84L246 -34M70 -142L104 124M176 -142L196 124M26 16L246 34" stroke="#fff" stroke-width="13" fill="none"/></g>
      ${spot(84, -76)}${spot(188, -52, c.pin2)}${spot(136, 14)}${spot(214, 52)}
    </g>
    ${dish(side, 690, 186, 158, { kind: 0, turn: turns[0] })}
    ${dish(side, 212, 742, 158, { kind: 1, turn: turns[1] })}
    ${table()}
  </svg>`;
}

/** The picture on a book cover, cropped by the edge of the book. */
export function coverArt(id, side) {
  const c = COVERS[side][id];
  return `<svg viewBox="0 0 300 300" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
    ${dish(side, 196, 190, 142, { saucer: c.saucer, ring: c.ring, kind: c.kind || 0, turn: ART[side].turns[2] })}${ART[side].corner(c)}</svg>`;
}

/** Two sugar cubes, two scoops, two slices, or a burger with two patties. */
export const logo = (side) => `<svg class="logo" viewBox="0 0 64 44" width="44" height="30" aria-hidden="true">${ART[side].logo}</svg>`;

// Small line icons, drawn on a 24 px grid.
const ICONS = {
  talk: '<path d="M4 5h16v11H11l-5 4v-4H4z"/>',
  play: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9 9h.01M15 9h.01M12 12h.01M9 15h.01M15 15h.01"/>',
  roam: '<circle cx="12" cy="12" r="8.500"/><path d="M15.800 8.200l-2.300 5.300-5.300 2.300 2.300-5.300z"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  make: '<path d="M4 20l1-5L16 4l4 4L9 19z"/><path d="M13.5 6.5l4 4"/>',
  treat: '<path d="M4 11h16l-2 9H6zM5 11a7 7 0 0 1 14 0"/><path d="M9.500 14.500v2M14.500 14.500v2"/>',
  bag: '<path d="M5 8h14l-1 12H6zM9 8a3 3 0 0 1 6 0"/>',
  route: '<path d="M4 11.500L20 4l-7.500 16-2-6.500z"/>',
  search: '<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/>',
  check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
};
export const icon = (name) =>
  `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

// What you rate with: a coffee bean, a cone, a slice or a burger, on a 32 px grid. Classes a, b and c are colored in by the stylesheet.
const SHAPES = {
  sugars: '<g transform="rotate(28 16 16)"><ellipse class="a" cx="16" cy="16" rx="10" ry="14"/><path class="b" d="M17 2.500C10.500 11 21.500 21 15 29.500"/></g>',
  scoops: '<path class="c" d="M8.500 15.500L14.900 29.700Q16 31.400 17.100 29.700L23.500 15.500Z"/><path class="b" d="M11.300 21.500L16.500 16M13.700 26.600L21.300 17.600"/><path class="a" d="M7.900 16.900Q5.400 17 5.900 14.400A10.200 10.200 0 0 1 26.100 14.400Q26.600 17 24.100 16.900Q22.700 18.900 20.700 17.300Q18.600 19.600 16 17.500Q13.400 19.600 11.300 17.300Q9.300 18.900 7.900 16.900Z"/>',
  slices: '<path class="a" d="M4.800 9.500L15 28.600Q16 30.300 17 28.600L27.200 9.500Q16 3.800 4.800 9.500Z"/><path class="c" d="M3.600 9.700Q2.600 7.200 5 6Q16 .700 27 6Q29.400 7.200 28.400 9.700Q27.600 11.300 25.700 10.500Q16 6.300 6.300 10.500Q4.400 11.300 3.600 9.700Z"/><g class="b"><circle cx="12.200" cy="14" r="2.100"/><circle cx="19.600" cy="14.600" r="2.100"/><circle cx="15.800" cy="21" r="1.900"/></g>',
  patties: '<path class="a" d="M4 12.200C4 5.800 9.500 3 16 3S28 5.800 28 12.200Z"/><path class="a" d="M4 24.800H28Q28 29.500 23.500 29.500H8.500Q4 29.500 4 24.800Z"/><path class="b" d="M3.700 18.500H28.300"/><path class="c" d="M4.500 15.400H27.500M4.500 21.600H27.500"/>',
};
/** The picture that repeats across a side's scratch-off foil. It's used on its own, so it brings its own colors. */
export const foil = (side) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="68" height="68" viewBox="0 0 68 68"><style>.a,.b,.c{fill:none;stroke:#fff;stroke-opacity:.5;stroke-width:1.700;stroke-linecap:round;stroke-linejoin:round}</style>
    <g transform="translate(4 3) rotate(-10 16 16) scale(.85)">${SHAPES[side]}</g><g transform="translate(38 37) rotate(14 16 16) scale(.85)">${SHAPES[side]}</g></svg>`;
export const mark = (side) => `<svg class="mark ${side}" viewBox="0 0 32 32" aria-hidden="true">${SHAPES[side]}</svg>`;
const markShape = (side, on) => `<g class="mark ${side}${on ? ' on' : ' off'}">${SHAPES[side]}</g>`;
