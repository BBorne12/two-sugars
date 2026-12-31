// All the drawings, as SVG. Light falls from the top left; shadows go down and right.

/** Book covers. The ids are the same on both sides, because a book only remembers its id. */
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

/** What's served on each side: a cup of coffee, or two scoops. */
export const dish = (side, ...rest) => (side === 'scoops' ? bowl : cup)(...rest);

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

const SCENE = {
  sugars: { ground: '#fbcdd2', table: '#b4182d', rim: '#cf3a4e', book: '#1c5a43', line: '#e6c3c5', pin: '#b4182d', pin2: '#1c5a43', alt: 'A café table from above: two coffees, two sugar cubes and a book open to a map of coffee shops' },
  scoops: { ground: '#c4ecdd', table: '#0d6b5e', rim: '#2f8b7c', book: '#bf3958', line: '#cfe3da', pin: '#0d6b5e', pin2: '#bf3958', alt: 'A table from above: two dishes of ice cream, two cones and a book open to a map of ice cream shops' },
};

/** The table on the welcome screen, with a book open to a map of shops. */
export function tableScene(side) {
  const c = SCENE[side];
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
    ${dish(side, 690, 186, 158, { kind: 0, turn: 24 })}
    ${dish(side, 212, 742, 158, { kind: 1, turn: side === 'scoops' ? -16 : 196 })}
    ${side === 'scoops' ? cone(548, 742, 92, -62, 'mango') + cone(668, 724, 92, -34, 'blueberry') : cube(566, 746, 62, 14) + cube(646, 762, 62, -17)}
    ${spoon(300, 172, 1.05, 62)}
  </svg>`;
}

/** The picture on a book cover, cropped by the edge of the book. */
export function coverArt(id, side) {
  const c = COVERS[side][id];
  return `<svg viewBox="0 0 300 300" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
    ${dish(side, 196, 190, 142, { saucer: c.saucer, ring: c.ring, kind: c.kind || 0, turn: side === 'scoops' ? -28 : 205 })}${side === 'scoops' ? cone(44, 206, 52, 24, c.kind === 1 ? 'strawberry' : 'chocolate') : cube(52, 252, 34, 14) + cube(38, 206, 34, -20)}</svg>`;
}

/** Two sugar cubes, or two scoops. */
export const logo = (side) => `<svg viewBox="0 0 64 44" width="44" height="30" aria-hidden="true">${
  side === 'scoops'
    ? `${scoop(18, 23, 15, 'strawberry')}${scoop(46, 23, 15, 'chocolate')}`
    : '<rect x="5" y="9" width="27" height="27" rx="5" transform="rotate(-10 18 22)" fill="#b4182d"/><rect x="33" y="10" width="27" height="27" rx="5" transform="rotate(9 46 23)" fill="#2a0f12"/>'
}</svg>`;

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

// What you rate with: a coffee bean or an ice cream cone, on a 32 px grid. Classes a, b and c are colored in by the stylesheet.
const SHAPES = {
  sugars: '<g transform="rotate(28 16 16)"><ellipse class="a" cx="16" cy="16" rx="10" ry="14"/><path class="b" d="M17 2.500C10.500 11 21.500 21 15 29.500"/></g>',
  scoops: '<path class="c" d="M8.500 15.500L14.900 29.700Q16 31.400 17.100 29.700L23.500 15.500Z"/><path class="b" d="M11.300 21.500L16.500 16M13.700 26.600L21.300 17.600"/><path class="a" d="M7.900 16.900Q5.400 17 5.900 14.400A10.200 10.200 0 0 1 26.100 14.400Q26.600 17 24.100 16.900Q22.700 18.900 20.700 17.300Q18.600 19.600 16 17.500Q13.400 19.600 11.300 17.300Q9.300 18.900 7.900 16.900Z"/>',
};
export const mark = (side) => `<svg class="mark ${side}" viewBox="0 0 32 32" aria-hidden="true">${SHAPES[side]}</svg>`;
const markShape = (side, on) => `<g class="mark ${side}${on ? ' on' : ' off'}">${SHAPES[side]}</g>`;
