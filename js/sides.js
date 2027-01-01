// Two Sugars is the app, and coffee is what it's for. It also offers Two Scoops (ice cream), Two Slices
// (pizza) and Two Patties (burgers). They share everything: the shelf, PIN, pages and code, so a change to
// one is a change to all. Only five things differ: the words here, what to look for (SEARCH in places.js),
// the ideas, the drawings (art.js), and the colors at the top of style.css. To add another, add those five;
// the tests say what's missing.

export const MAIN = 'sugars';
export const SIDES = {
  sugars: {
    name: 'Two Sugars',
    tagline: 'Vacation coffee time',
    tab: 'Coffee',
    color: '#fbcdd2', // the phone's status bar, the same as --milk
    shop: 'coffee shop',
    spot: 'shop', // the same, for short
    book: 'coffee book',
    add: 'Add a coffee shop',
    mark: 'bean', // what you rate with
    about: 'A book for two of the coffee shops around you, whether you’re away or at home. See every shop nearby, go try them, and keep what you loved about each one.',
    loved: 'The corner table, the almond croissant, the rain outside…',
  },
  scoops: {
    name: 'Two Scoops',
    tagline: 'Vacation ice cream time',
    tab: 'Ice cream',
    color: '#c4ecdd',
    shop: 'ice cream shop',
    spot: 'shop',
    book: 'ice cream book',
    add: 'Add an ice cream shop',
    mark: 'cone',
    about: 'Two Sugars, for ice cream. See every ice cream shop around you, go try them together, and keep what you loved about each one.',
    loved: 'The salted pistachio, the bench out front, the line around the block…',
  },
  slices: {
    name: 'Two Slices',
    tagline: 'Vacation pizza time',
    tab: 'Pizza',
    color: '#cfe1f6',
    shop: 'pizza place',
    spot: 'place',
    book: 'pizza book',
    add: 'Add a pizza place',
    mark: 'slice',
    about: 'Two Sugars, for pizza. See every pizza place around you, go try them together, and keep what you loved about each one.',
    loved: 'The blistered crust, the booth by the window, the last slice we split…',
  },
  patties: {
    name: 'Two Patties',
    tagline: 'Vacation burger time',
    tab: 'Burgers',
    color: '#ffe08f',
    shop: 'burger place',
    spot: 'place',
    book: 'burger book',
    add: 'Add a burger place',
    mark: 'burger',
    about: 'Two Sugars, for burgers. See every burger place around you, go try them together, and keep what you loved about each one.',
    loved: 'The crispy edges, the secret sauce, the fries we fought over…',
  },
};

/** The side a word in an address or an id stands for. Blank for the main one, which doesn't need to say. */
export const sideNamed = (word) => (word !== MAIN && Object.hasOwn(SIDES, word) ? word : '');
/** Where a side's shelf is, and with `page`, its other pages: #/ and #/new, or #/slices and #/slices/new. */
export const home = (side, page = '') => `#/${[side === MAIN ? '' : side, page].filter(Boolean).join('/')}`;

/**
 * Which side a book belongs to. It's part of the book's id, because an id can never change or get
 * lost: not in a link, a backup, a merge, or on a phone still running an older version of the app.
 */
export const sideOf = (book) => sideNamed(String(book?.id).split('-')[0]) || MAIN;
export const idFor = (side, id) => (side === MAIN ? id : `${side}-${id}`);
