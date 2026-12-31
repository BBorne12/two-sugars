// Two Sugars (coffee) and its sister, Two Scoops (ice cream), are one app: the same shelf, PIN, pages
// and code, so a change to one is a change to both. Everything that differs is in five places: the
// words here, what to look for (SEARCH in places.js), the ideas, the drawings, and the colors at the
// top of style.css. Two Sugars is the main one: it's what opens at the plain address.

export const SIDES = {
  sugars: {
    name: 'Two Sugars',
    tagline: 'Vacation coffee time',
    tab: 'Coffee',
    home: '#/',
    new: '#/new',
    color: '#fbcdd2', // the phone's status bar, the same as --milk
    shop: 'coffee shop',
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
    home: '#/scoops',
    new: '#/scoops/new',
    color: '#c4ecdd',
    shop: 'ice cream shop',
    book: 'ice cream book',
    add: 'Add an ice cream shop',
    mark: 'cone',
    about: 'A book for two of the ice cream shops around you, whether you’re away or at home. See every shop nearby, go try them, and keep what you loved about each one.',
    loved: 'The salted pistachio, the bench out front, the line around the block…',
  },
};

/**
 * Which side a book belongs to. It's part of the book's id, because an id can never change or get
 * lost: not in a link, a backup, a merge, or on a phone still running an older version of the app.
 */
export const sideOf = (book) => (String(book?.id).startsWith('scoops-') ? 'scoops' : 'sugars');
export const idFor = (side, id) => (side === 'scoops' ? `scoops-${id}` : id);
