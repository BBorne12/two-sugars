// All the drawings, as SVG. Light falls from the top left; shadows go down and right.

export const COVERS = {
  cherry: { bg: '#b4182d', saucer: '#ffd9dc', ring: '#f2a5af', ink: '#ffffff', spine: '#8d0f21' },
  leaf: { bg: '#1c5a43', saucer: '#ffd9dc', ring: '#f2a5af', ink: '#ffffff', spine: '#124030' },
  enamel: { bg: '#1f4f91', saucer: '#dcebff', ring: '#9fc0ec', ink: '#ffffff', spine: '#153a6e' },
  apricot: { bg: '#f59a57', saucer: '#fff0e4', ring: '#f6c39c', ink: '#2a0f12', spine: '#d97c38' },
  plum: { bg: '#56193b', saucer: '#ffd9dc', ring: '#f2a5af', ink: '#ffffff', spine: '#3b0f28' },
};

const HEART = 'M0 .34C-.62 -.02 -.36 -.5 0 -.2C.36 -.5 .62 -.02 0 .34Z';

/** A cup on a saucer, seen from above. */
export function cup(x, y, r, { saucer = '#ffd9dc', ring = '#f2a5af', kind = 'latte', turn = 20 } = {}) {
  const coffee =
    kind === 'latte'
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

export function cube(x, y, s, turn) {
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

/** The café table on the welcome screen, with a book open to a map of coffee shops. */
export function tableScene() {
  const line = (x, y, w) => `<rect x="${x}" y="${y}" width="${w}" height="9" rx="4.5" fill="#e6c3c5"/>`;
  const row = (y, w, beans) => `${line(-196, y, w)}${[0, 1, 2, 3, 4].map((k) => `<g transform="translate(${-196 + k * 25} ${y + 16}) scale(.72)">${beanShape(k < beans ? '#7a3b1e' : '#f3dcdd', k < beans ? '#fff3e2' : '#fff')}</g>`).join('')}`;
  const spot = (x, y, fill = '#b4182d') => `<g transform="translate(${x} ${y})"><ellipse cx="4" cy="3" rx="11" ry="4" fill="#2a0f12" opacity=".2"/><path d="M0 2C-20 -20 -17 -44 0 -44S20 -20 0 2Z" fill="${fill}"/><circle cy="-27" r="7" fill="#fff"/></g>`;
  return `<svg viewBox="0 0 900 900" preserveAspectRatio="xMinYMid slice" role="img" aria-label="A café table from above: two coffees, two sugar cubes and a book open to a map of coffee shops">
    <defs><linearGradient id="art-fold"><stop offset="0" stop-color="#e9c9cb" stop-opacity="0"/><stop offset="1" stop-color="#e3bcbf"/></linearGradient>
    <clipPath id="art-clip"><rect x="26" y="-142" width="220" height="266" rx="14"/></clipPath></defs>
    <rect width="900" height="900" fill="#fbcdd2"/>
    <circle cx="507" cy="500" r="462" fill="#2a0f12" opacity=".16"/>
    <circle cx="480" cy="462" r="462" fill="#b4182d"/>
    <circle cx="480" cy="462" r="436" fill="none" stroke="#cf3a4e" stroke-width="7"/>
    <g transform="translate(442 470) rotate(-9)">
      <rect x="-266" y="-164" width="560" height="356" rx="16" fill="#2a0f12" opacity=".28"/>
      <rect x="-282" y="-184" width="564" height="360" rx="16" fill="#1c5a43"/>
      <path d="M0 -168Q-130 -184 -268 -168V160Q-130 146 0 162Z" fill="#fff"/>
      <path d="M0 -168Q130 -184 268 -168V160Q130 146 0 162Z" fill="#fff"/>
      <path d="M0 -168Q-30 -172 -60 -173.500V150.500Q-30 152 0 162Z" fill="url(#art-fold)"/>
      ${[[-124, 5], [-38, 4], [48, 3]].map(([y, n], k) => `<circle cx="-228" cy="${y + 16}" r="15" fill="${k ? '#b4182d' : '#1c5a43'}"/>${row(y, [138, 112, 146][k], n)}`).join('')}
      <g clip-path="url(#art-clip)"><rect x="26" y="-142" width="220" height="266" fill="#f6ead9"/>
        <path d="M150 -142H246V-60L176 -44Z" fill="#cfe3c4"/><path d="M26 60Q90 40 130 84T246 96V124H26Z" fill="#bfd9ee"/>
        <path d="M26 -84L246 -34M70 -142L104 124M176 -142L196 124M26 16L246 34" stroke="#fff" stroke-width="13" fill="none"/></g>
      ${spot(84, -76)}${spot(188, -52, '#1c5a43')}${spot(136, 14)}${spot(214, 52)}
    </g>
    ${cup(690, 186, 158, { kind: 'latte', turn: 24 })}
    ${cup(212, 742, 158, { kind: 'black', turn: 196 })}
    ${cube(566, 746, 62, 14)}${cube(646, 762, 62, -17)}
    ${spoon(300, 172, 1.05, 62)}
  </svg>`;
}

/** The picture on a book cover, cropped by the edge of the book. */
export function coverArt(id) {
  const c = COVERS[id];
  const kind = id === 'leaf' || id === 'plum' ? 'black' : 'latte';
  return `<svg viewBox="0 0 300 300" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
    ${cup(196, 190, 142, { saucer: c.saucer, ring: c.ring, kind, turn: 205 })}${cube(52, 252, 34, 14)}${cube(38, 206, 34, -20)}</svg>`;
}

export const logo = () => `<svg viewBox="0 0 64 44" width="44" height="30" aria-hidden="true">
  <rect x="5" y="9" width="27" height="27" rx="5" transform="rotate(-10 18 22)" fill="#b4182d"/>
  <rect x="33" y="10" width="27" height="27" rx="5" transform="rotate(9 46 23)" fill="#2a0f12"/></svg>`;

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

const beanShape = (fill, seam) => `<g transform="rotate(28 16 16)"><ellipse cx="16" cy="16" rx="10" ry="14" fill="${fill}"/><path d="M17 2.500C10.500 11 21.500 21 15 29.500" fill="none" stroke="${seam}" stroke-width="2.400" stroke-linecap="round"/></g>`;

/** One coffee bean, colored in by the stylesheet. */
export const bean = () =>
  '<svg class="bean" viewBox="0 0 32 32" aria-hidden="true"><g transform="rotate(28 16 16)"><ellipse cx="16" cy="16" rx="10" ry="14"/><path d="M17 2.500C10.500 11 21.500 21 15 29.500"/></g></svg>';
