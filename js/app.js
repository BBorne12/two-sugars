import { MAIN, SIDES, home, sideNamed, sideOf } from './sides.js';
import { ideaFor } from './ideas.js';
import { BOOK_SIZE, MAX_PHOTOS, addOwn, average, cleanVisit, freshen, gather, isWalk, makeBook, mergeVisit, newId, photosIn, say, seats, tally, tried, whyHidden } from './book.js';
import { findShops, metersBetween, searchPlaces, townAt, whereAmI } from './places.js';
import * as store from './store.js';
import * as cloud from './cloud.js';
import { makeSync } from './sync.js';
import { areaMap, shopsMap } from './map.js';
import { COVERS, coverArt, dish, foil, icon, logo, mark, tableScene } from './art.js';
import { scratchPanel } from './scratch.js';

const $ = (sel, root = document) => root.querySelector(sel);
const app = $('#app');
const state = store.load();
const ui = {
  side: MAIN, // coffee, ice cream, pizza or burgers: see sides.js
  editing: '', base: null, photos: [], fresh: new Map(), adding: null, saving: false, // the visit form
  sort: 'near', find: '', all: '', here: null, // how you're looking at a book
  another: '', foil: null, // the address of the shop you want another idea for, and the panel you're scratching
  map: null, urls: [], drawn: '', status: '',
  build: null, // makes the book from the last search
  checking: '', checked: new Map(), // the book we're checking for closed shops, and when we last tried each one
  invite: null, link: null, couples: null, // the invite you opened; the one you made; who else has a shelf, or wants one
  asked: '', // where you asked for an invite to be sent
};
const live = () => state.books.filter((b) => !b.deleted);
const words = () => SIDES[ui.side];
const visitKey = (book, shop, id) => `${book.id}/${shop.id}/${id}`;

const REACH = [
  { m: 800, name: 'A short walk', far: ['half a mile', '800 m'] },
  { m: 1600, name: 'A longer walk', far: ['1 mile', '1.6 km'] },
  { m: 8000, name: 'A short drive', far: ['5 miles', '8 km'] },
  { m: 24000, name: 'A longer drive', far: ['15 miles', '24 km'] },
];
const FEW = 30; // shops shown before "Show all"
const MONTH = 30 * 86400000; // how often a book is checked for shops that have closed, when you open it
const SOON = 10 * 60000; // and how long to wait if a map didn't answer
// What's been filled in so far on the two pages that ask for a place.
const draft = { place: null, reach: 8000, skipChains: true, label: '' };
const extra = { place: null, name: '' };
const asking = () => (current().kind === 'new' ? draft : extra);

// ---- Small helpers ----

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const save = () => {
  try {
    store.save(state);
    nudge();
  } catch {
    toast('This device is out of space, so that change wasn’t saved.');
  }
};
const go = (hash) => {
  if (location.hash === hash) render();
  else location.hash = hash;
};
const useMiles = /-(US|GB|LR|MM)\b/i.test(navigator.language);
const far = (r) => r.far[useMiles ? 0 : 1];
const distance = (m) => {
  const v = useMiles ? m / 1609.34 : m / 1000;
  if (v < 0.1) return useMiles ? `${Math.max(50, Math.round((m * 3.281) / 50) * 50)} ft` : `${Math.max(10, Math.round(m / 10) * 10)} m`;
  return `${v < 10 ? v.toFixed(1) : Math.round(v)} ${useMiles ? 'mi' : 'km'}`;
};
const today = () => {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
};
const niceDate = (s) => {
  if (!s) return '';
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
};
const DAYS = { Mo: 'Mon', Tu: 'Tue', We: 'Wed', Th: 'Thu', Fr: 'Fri', Sa: 'Sat', Su: 'Sun', PH: 'Holidays' };
const niceHours = (h) =>
  h && h.length < 130
    ? h.split(/;\s*/).map((x) => esc(x.replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH)\b/g, (d) => DAYS[d]).replace(/,(?=\S)/g, ', '))).join('<br>')
    : '';
const encode = encodeURIComponent;
/** Turn-by-turn directions from wherever you are. A full address beats a dot on the map, if we have one. */
function directions(book, s) {
  const to = encode(s.street && s.city ? [s.name, s.street, s.city].join(', ') : `${s.lat},${s.lon}`);
  const walk = isWalk(book);
  return {
    google: `https://www.google.com/maps/dir/?api=1&destination=${to}&travelmode=${walk ? 'walking' : 'driving'}`,
    apple: `https://maps.apple.com/?daddr=${to}&dirflg=${walk ? 'w' : 'd'}`,
  };
}
const lookUp = (book, s) => `https://www.google.com/maps/search/?api=1&query=${encode([s.name, s.street, s.city || book.label].filter(Boolean).join(', '))}`;
const onApple = /iPhone|iPad|Macintosh/.test(navigator.userAgent);

const ours = (book) => Boolean(seats(book, state.names || []));
/** The two people a book is about: you, or whoever sent it. */
const people = (book) => (ours(book) ? state.names : book.names);
/** Each side's books are kept apart, so a place that does both coffee and ice cream gets beans in one and cones in the other. */
const onSide = (side = ui.side) => live().filter((b) => sideOf(b) === side);
const booksOf = (book) => (ours(book) ? onSide(sideOf(book)).filter(ours) : [book]);
const records = (book) => (book && !ours(book) ? gather([book], book.names) : gather(onSide(book && sideOf(book)), state.names || []));
/** Why a shop is off the list, or blank if it's on it. */
const hidden = (book, s, seen) => whyHidden(book, s, tried(seen.get(s.id)));
const inView = (book, seen = records(book)) => book.shops.filter((s) => !hidden(book, s, seen));
/** Your books on every side, because a shop that closed is closed for coffee and ice cream alike. */
const allOf = (book) => (ours(book) ? state.books.filter(ours) : [book]);
const shopsOf = (books) => books.flatMap((b) => b.shops);
/** Distances run from the middle of the book, or from you once you've asked for that. */
const awayFrom = (book, s) => metersBetween(ui.sort === 'here' && ui.here ? ui.here : book, s);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** "shop" for coffee and ice cream, "place" for pizza and burgers. */
const spot = (side = ui.side) => SIDES[side].spot;

let toastTimer;
function toast(text) {
  const t = $('#toast');
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 5000);
}

/** Asks before doing something. With `words`, asks for a name instead, starting from that one. */
function ask(text, yes, words = null) {
  const d = $('#ask');
  const box = $('#ask-words');
  $('#ask-text').textContent = text;
  $('#ask-yes').textContent = yes;
  box.hidden = words === null;
  box.value = words ?? '';
  d.returnValue = 'no';
  d.showModal();
  if (words !== null) box.select();
  return new Promise((resolve) => d.addEventListener('close', () => resolve(d.returnValue === 'yes' && (words === null || box.value.trim())), { once: true }));
}

/** The rating as a row of beans, cones, slices or burgers. */
const marks = (n, label) =>
  `<span class="marks" role="img" aria-label="${esc(label)}">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= Math.round(n) ? 'on' : ''}">${mark(ui.side)}</i>`).join('')}</span>`;

// ---- Views ----

/** Two Sugars is at the top of every page. Under it are the things it can find. */
function header() {
  const main = SIDES[MAIN];
  $('#top').innerHTML = `<a class="brand" href="${home(MAIN)}">${logo(MAIN)}<span>${main.name} <small>${main.tagline}</small></span></a>
    <nav class="switch" aria-label="What to look for">${Object.entries(SIDES).map(([id, s]) => `<a href="${home(id)}"${id === ui.side ? ' aria-current="true"' : ''}><i class="on">${mark(id)}</i>${s.tab}</a>`).join('')}</nav>
    ${state.names ? `<nav class="menu" aria-label="Menu"><a href="${home(ui.side, 'new')}">New book</a><a href="#/us">Us</a></nav>` : ''}`;
}

/** On the sides Two Sugars offers, their own name goes above the heading. */
const ownName = () => (ui.side === MAIN ? '' : `<p class="own-name">${logo(ui.side)}<span><b>${words().name}</b> from ${SIDES[MAIN].name}</span></p>`);
/** Cards for everything else Two Sugars can find. */
const offers = () => `<section class="wrap offers"><h2>${ui.side === MAIN ? 'Also' : 'More'} from ${SIDES[MAIN].name}</h2>
    <ul>${Object.entries(SIDES).filter(([id]) => id !== ui.side).map(([id, s]) => {
      const n = onSide(id).length;
      return `<li><a class="offer" data-side="${id}" href="${home(id)}"><svg viewBox="0 0 100 100" aria-hidden="true">${dish(id, 48, 47, 44, { turn: 24 })}</svg><span><b>${s.name}</b>Find ${s.shop}s${n ? `<small>${plural(n, 'book')} so far</small>` : ''}</span></a></li>`;
    }).join('')}</ul></section>`;

function hero(form, small) {
  return `<section class="hero">
    <div class="hero-text">
      ${ownName()}<h1 tabindex="-1">${words().tagline}</h1>
      <p>${words().about}</p>
      ${form}
      <p class="small">${small}</p>
    </div>
    <div class="hero-art">${tableScene(ui.side)}</div>
  </section>${offers()}`;
}
const nameBoxes = ([a, b] = ['', '']) => `<label for="name-a">Your name<input id="name-a" name="a" maxlength="30" autocomplete="given-name" value="${esc(a)}" required></label>
        <label for="name-b">Your partner’s name<input id="name-b" name="b" maxlength="30" autocomplete="off" value="${esc(b)}" required></label>`;
const shelfBox = (value = '') => `<label for="shelf-name">Shelf name<input id="shelf-name" name="shelf" maxlength="60" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="username" placeholder="sam-and-alex" value="${esc(value)}" required></label>`;
const pinBox = (label = 'PIN') => `<label for="pin">${label}<input id="pin" name="pin" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" title="Six digits" autocomplete="off" required></label>`;
const PROBLEM = '<p id="problem" class="problem" role="alert"></p>';

const tryIt = () => hero(`<form id="names-form" class="names">${nameBoxes()}<button>Start our shelf</button></form>`,
  cloud.cloudReady ? `This shelf will stay on this device only. <a href="${home(ui.side)}">Sign in to a shared shelf instead</a>` : 'Did your partner send you a book? <a href="#/us">Open their link</a>');

function welcome() {
  if (!cloud.cloudReady) return tryIt();
  return hero(`<form id="pin-form" class="names" data-mode="enter">${shelfBox(cloud.shelf().name || '')}${pinBox()}${PROBLEM}<button id="pin-go">Open our shelf</button></form>`,
    'No shelf yet? <a href="#/ask">Request an invite</a>, or <a href="#/try">try it on this device only</a>.');
}

/** Ask the host for an invite. */
function askPage() {
  if (ui.asked) return `<section class="wrap narrow"><h1 tabindex="-1">Request sent</h1><p>If you’re in, your invite will arrive at <b>${esc(ui.asked)}</b>. It comes from Two Sugars at classclaim.cc, so check your spam folder if you don’t see it.</p><a class="btn" href="#/try">Try it on this device meanwhile</a></section>`;
  return `<section class="wrap narrow"><h1 tabindex="-1">Request an invite</h1>
    <form id="ask-form" class="panel"><p>Two Sugars is by invitation for now. Say who you are, and you’ll get an email with a link to set up a shelf for the two of you. One shelf holds all your books: coffee, ice cream, pizza and burgers.</p>
      <label for="ask-name">Your name<input id="ask-name" name="name" maxlength="60" autocomplete="name" required></label>
      <label for="ask-email">Email<input id="ask-email" name="email" type="email" maxlength="200" autocomplete="email" required></label>
      <label for="ask-note">Anything you’d like to add (optional)<textarea id="ask-note" name="note" rows="3" maxlength="500"></textarea></label>
      <div class="trap" aria-hidden="true"><label for="ask-website">Leave this empty<input id="ask-website" name="website" tabindex="-1" autocomplete="off"></label></div>
      ${PROBLEM}<button class="big" id="ask-go">Send request</button>
      <p class="small">Your name and email are only used to answer you. They come off our list once you’re answered, or after 60 days.</p>
      <p class="end"><a href="${home(ui.side)}">Not now</a></p></form></section>`;
}

/** Signed in, but the shelf hasn't arrived yet. */
const waiting = () => `<section class="wrap narrow" id="waiting"><h1 tabindex="-1">Getting your shelf…</h1>${statusText()}</section>`;

const cover = (all) => (b) => {
  const c = COVERS[sideOf(b)][b.cover];
  const seen = ours(b) ? all : records(b);
  const shops = inView(b, seen);
  const n = shops.filter((s) => tried(seen.get(s.id))).length;
  return `<a class="cover" href="#/book/${b.id}" style="--bg:${c.bg};--on:${c.ink};--spine:${c.spine}">
    <span class="cover-art">${coverArt(b.cover, sideOf(b))}</span>
    <strong>${esc(b.label)}</strong>
    <span class="cover-sub">${plural(shops.length, spot(sideOf(b)))}${n ? `, ${n} tried` : ''}</span>
  </a>`;
};

function shelf() {
  const [a, b] = state.names;
  const books = onSide().reverse();
  const seen = records();
  const t = tally(seen);
  const touch = matchMedia('(pointer: coarse)').matches && !matchMedia('(display-mode: standalone)').matches;
  return `<section class="wrap">
    ${ownName()}<h1 tabindex="-1">${esc(a)} and ${esc(b)}’s shelf</h1>
    ${syncLine()}${live().length ? '' : bothPhones()}
    <div class="shelf">${books.map(cover(seen)).join('')}
      <a class="cover blank" href="${home(ui.side, 'new')}"><span class="plus" aria-hidden="true">+</span><strong>${books.length ? 'New book' : live().length ? `Make your first ${words().book}` : 'Make your first book'}</strong><span class="cover-sub">Near home, or wherever you’re headed</span></a>
    </div>
    ${
      t.shops
        ? `<h2>So far</h2><dl class="tally">
        <div><dt>${spot() === 'shop' ? 'Shops' : 'Places'} tried</dt><dd>${t.shops}</dd></div>
        <div><dt>Visits</dt><dd>${t.visits}</dd></div>
        ${state.names.map((n, i) => `<div><dt>${esc(n)}’s average</dt><dd>${t.averages[i] ? t.averages[i].toFixed(1) : 'None yet'}</dd></div>`).join('')}
        ${t.best ? `<div class="wide"><dt>Favorite so far</dt><dd><a href="#/book/${t.best.book.id}/${t.best.shop.id}">${esc(t.best.shop.name)}</a></dd></div>` : ''}
      </dl>`
        : ''
    }
    ${touch && books.length && (cloud.signedIn() || !cloud.cloudReady) ? `<p class="tip">Want it to open like an app? In your browser’s share or menu button, choose “Add to Home Screen”.${cloud.cloudReady ? ' You’ll sign in once more there.' : ''}</p>` : ''}
  </section>${offers()}`;
}

function newBook() {
  return `<section class="wrap narrow">
    <h1 tabindex="-1">Make a new ${words().book}</h1>
    <form id="book-form">
      <fieldset><legend>Where should we look?</legend>
        <div id="place">${placePicker()}</div>
      </fieldset>
      <fieldset><legend>How far will you go?</legend>
        <div class="picks">${REACH.map((r) => `<label class="pick"><input type="radio" name="reach" value="${r.m}" ${draft.reach === r.m ? 'checked' : ''}><span><b>${r.name}</b>Within ${far(r)}</span></label>`).join('')}</div>
      </fieldset>
      <label for="book-name" class="gap">Name this book<input id="book-name" name="label" maxlength="60" autocomplete="off" value="${esc(draft.label)}" placeholder="${esc(bookName(draft))}"></label>
      <label class="check"><input type="checkbox" id="skip-chains" name="skipChains" ${draft.skipChains ? 'checked' : ''}><span><b>Leave out the chains</b>You can still show them later</span></label>
      <p id="problem" class="problem" role="alert"></p>
      <button class="big" id="make">Make our book</button>
    </form>
  </section>`;
}

/** "Baker, Denver" for a walk around a neighborhood, "Denver" for a drive. */
function bookName({ place, reach }) {
  if (!place) return 'Our neighborhood';
  const { area, town, exactly } = place;
  return (area && (exactly || reach <= 2000) ? [...new Set([area, town])].filter(Boolean).join(', ') : town || area) || 'Around us';
}

/** A place, with a map to check it's the right one. Used for a new book and for adding a shop. */
function placePicker() {
  const { place } = asking();
  const forBook = asking() === draft;
  if (place)
    return `<p class="chosen">${icon('pin')}<span><b>${esc(place.name)}</b>${esc(place.detail || '')}</span><button type="button" class="quiet" data-act="clear-place">Change</button></p>
      ${place.acc > 200 ? `<p class="rough">Your device only gave a rough spot, somewhere within ${distance(place.acc)}. Move the pin to where you really are. On a phone, turning on “Precise Location” for your browser fixes this.</p>` : ''}
      <div id="area-map" class="map"></div>
      <p class="small">${forBook ? 'We measure from the pin.' : `The ${spot()} goes where the pin is.`} Drag it or tap the map to move it.</p>`;
  return `<button type="button" class="soft" data-act="near-me">${icon('pin')}Use where we are now</button>
    <label for="place-search">${forBook ? 'Or search for a city, neighborhood or hotel' : `Or search for the ${spot()} or its address`}<input id="place-search" type="search" autocomplete="off" placeholder="${forBook ? 'Lisbon, Portugal' : 'Name or street address'}" value="${forBook ? '' : esc(extra.name)}"></label>
    <ul id="found" class="found"></ul>
    <p class="small">Your location goes only to the free map services that look up ${spot()}s.</p>`;
}
function redrawPicker() {
  if (!$('#place')) return;
  $('#place').innerHTML = placePicker();
  nameHint();
  drawMap();
}
const nameHint = () => $('#book-name') && ($('#book-name').placeholder = bookName(draft));

function bookView(book) {
  const c = COVERS[sideOf(book)][book.cover];
  const seen = records(book);
  const shops = inView(book, seen);
  const n = shops.filter((s) => tried(seen.get(s.id))).length;
  const chains = book.shops.filter((s) => s.chain && !s.out);
  const off = (why) => book.shops.filter((s) => hidden(book, s, seen) === why);
  const [closed, out, unsure] = [off('closed'), off('out'), off('unsure').filter((s) => !(book.skipChains && s.chain))];
  const offList = (list, put = 'It’s open') => `<ul class="trash">${list.map((s) => `<li><a href="#/book/${book.id}/${s.id}"><b>${esc(s.name)}</b>${esc(s.street)}</a><button class="quiet" data-act="put-back" data-id="${s.id}">${put}</button></li>`).join('')}</ul>`;
  const reach = REACH.find((r) => r.m === book.radius);
  const chip = (by, text) => `<button class="chip" data-act="sort" data-by="${by}" aria-pressed="${ui.sort === by}">${text}</button>`;
  return `<section class="bookband" style="--bg:${c.bg};--on:${c.ink}">
      <div class="wrap">
        <div><h1 tabindex="-1">${esc(book.label)}</h1>
          <p>${shops.length ? plural(shops.length, words().shop) : `No ${words().shop}s on your list yet`}${reach ? ` within ${far(reach)}` : ''}. ${n ? `${ours(book) ? 'You’ve' : 'They’ve'} tried ${n}.` : shops.length ? 'Go wherever looks good.' : ''}</p>
          <div class="row"><button data-act="share" class="ghost">Share this book</button><button data-act="rename" class="ghost">Rename</button></div>
        </div>
        <div class="band-art">${coverArt(book.cover, sideOf(book))}</div>
      </div>
    </section>
    <section class="wrap">
      ${
        ui.checking === book.id
          ? `<div class="notice" role="status"><p><b>Checking which ${spot()}s are still open.</b> The list may change in a moment.</p></div>`
          : !book.whole ? `<div class="notice"><p><b>Some ${spot()}s may be missing.</b> Look again to fill in the rest of the area.</p><button data-act="more-shops">Look again</button></div>`
          : !book.checked ? '<div class="notice"><p><b>Some of these may have closed.</b> One of the maps we check isn’t answering right now. We’ll try again later.</p><button class="quiet" data-act="more-shops">Try now</button></div>' : ''
      }
      <div id="book-map" class="map tall"></div>
      <div class="tools">
        <label for="find" class="find">${icon('search')}<span class="sr">Find a ${spot()} in this book</span><input id="find" type="search" autocomplete="off" placeholder="Find a ${spot()}" value="${esc(ui.find)}"></label>
        <div class="chips" role="group" aria-label="Sort by">${chip('near', 'Closest')}${chip('here', 'Near us now')}${chip('beans', 'Favorites')}</div>
      </div>
      <ol class="shops" id="shops">${shopRows(book, seen)}</ol>
      <div class="extras">
        <h2>Not seeing one you know?</h2>
        <p>Type its name in “Find a ${spot()}” above. That also looks through the ${spot()}s we left out and any you marked closed.</p>
        <div class="row"><button class="quiet" data-act="more-shops">Look for more ${spot()}s</button><a class="btn quiet" href="#/book/${book.id}/add">Add one yourself</a>${chains.length ? `<button class="quiet" data-act="chains">${book.skipChains ? `Show ${plural(chains.length, 'chain')}` : 'Hide the chains'}</button>` : ''}</div>
        ${unsure.length ? `<details${shops.length ? '' : ' open'}><summary>${plural(unsure.length, spot())} we left out</summary><p>We couldn’t find recent proof that these are open. If you know one is, put it on your list.</p>${offList(unsure)}</details>` : ''}
        ${closed.length ? `<h2>Closed for good</h2>${offList(closed)}` : ''}
        ${out.length ? `<h2>Taken out of this book</h2>${offList(out, 'Put back')}` : ''}
        <p class="end"><button class="textbtn" data-act="delete-book">Delete this book</button></p>
      </div>
    </section>`;
}

const looking = () => plain(ui.find).split(/\s+/).filter(Boolean);
const matches = (s, words) => words.every((w) => plain(`${s.name} ${s.street}`).includes(w));
/** The shops to list, in the order you asked for. Numbers match the pins on the map. */
function listed(book, seen) {
  const words = looking();
  const list = inView(book, seen)
    .filter((s) => matches(s, words))
    .map((s) => ({ shop: s, record: seen.get(s.id), away: awayFrom(book, s) }))
    .sort((a, b) => (ui.sort === 'beans' ? average(b.record) - average(a.record) || tried(b.record) - tried(a.record) : 0) || a.away - b.away);
  return { total: list.length, rows: ui.all === book.id || words.length ? list : list.slice(0, FEW) };
}
const plain = (text) => text.toLowerCase().normalize('NFD').replace(/\p{M}|['’]/gu, '');

const WHY = {
  closed: 'You marked it closed for good',
  unsure: 'Left out, because we couldn’t confirm it’s open',
  out: 'You took it out of this book',
  chain: 'A chain, and chains are hidden in this book',
};
/** While you search: shops that match but aren't on your list, then a way to add one we've never heard of. */
function otherRows(book, seen, any) {
  const words = looking();
  if (!words.length) return '';
  const off = book.shops.map((s) => ({ s, why: hidden(book, s, seen), away: awayFrom(book, s) })).filter((x) => x.why && matches(x.s, words)).sort((a, b) => a.away - b.away).slice(0, FEW);
  return `${off.length ? '<li class="none"><h2>Not on your list</h2></li>' : ''}${off
    .map(({ s, why, away }) => `<li><a class="shop off" href="#/book/${book.id}/${s.id}"><span class="what"><b>${esc(s.name)}</b><span>${[distance(away), esc(s.street)].filter(Boolean).join(', ')}</span><span class="why">${WHY[why]}</span></span></a></li>`)
    .join('')}
    <li class="none"><p>${any || off.length ? 'Not the one you mean?' : `No “${esc(ui.find)}” in this book. It may be new, or missing from the maps we use.`}</p><a class="btn quiet" href="#/book/${book.id}/add">Add “${esc(ui.find)}”</a></li>`;
}

function shopRows(book, seen) {
  const { total, rows } = listed(book, seen);
  if (!rows.length && !ui.find) return `<li class="none"><p>${book.shops.some((s) => hidden(book, s, seen) === 'unsure') ? `We couldn’t confirm that any ${spot()}s here are open. The ones we left out are below.` : 'Nothing to show here yet.'}</p></li>`;
  return `${rows
    .map(({ shop: s, record, away }, i) => {
      const score = average(record);
      const been = record?.visits.length;
      return `<li><a class="shop${tried(record) ? ' been' : ''}" href="#/book/${book.id}/${s.id}"><span class="n">${i + 1}</span>
        <span class="what"><b>${esc(s.name)}</b><span>${[distance(away), esc(s.street)].filter(Boolean).join(', ')}</span></span>
        ${tried(record) ? `<span class="score">${score ? marks(score, `${score.toFixed(1)} out of 5 ${words().mark}s`) : ''}${been ? `<span>${plural(been, 'visit')}</span>` : ''}</span>` : ''}</a></li>`;
    })
    .join('')}${rows.length < total ? `<li class="none"><button class="quiet" data-act="show-all">Show all ${total}</button></li>` : ''}${otherRows(book, seen, rows.length)}`;
}

function addView(book) {
  return `<section class="wrap narrow"><p class="crumb"><a href="#/book/${book.id}">Back to ${esc(book.label)}</a></p>
    <h1 tabindex="-1">${words().add}</h1>
    <form id="add-form">
      <label for="shop-name" class="gap">What’s it called?<input id="shop-name" name="name" maxlength="100" autocomplete="off" value="${esc(extra.name)}" required></label>
      <fieldset><legend>Where is it?</legend><div id="place">${placePicker()}</div></fieldset>
      <p id="problem" class="problem" role="alert"></p>
      <button class="big">Add to our book</button>
    </form></section>`;
}

const thumbArt = (i) =>
  `<svg viewBox="0 0 200 130" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="200" height="130" fill="var(--main)"/>${dish(ui.side, i % 2 ? 78 : 122, 74, 62, { kind: i % 3 ? 0 : 1, turn: 30 + i * 47 })}</svg>`;

const OFF = {
  closed: ['<b>You marked this closed for good.</b> If that was a mistake, or it has opened again, put it back on your list.', 'It’s open'],
  unsure: ['<b>We couldn’t confirm this one is open,</b> so it isn’t on your list. Check on Google Maps, and add it if it’s there.', 'It’s open'],
  out: ['<b>You took this out of the book.</b>', 'Put it back'],
  chain: ['<b>Chains are hidden in this book.</b> You can still have this one on your list.', 'Show this one'],
};
function shopView(book, shop) {
  const c = COVERS[sideOf(book)][book.cover];
  const record = records(book).get(shop.id) || { beans: [0, 0], visits: [] };
  const names = people(book);
  const whose = ours(book) ? 'Our' : 'Their';
  const why = whyHidden(book, shop, tried(record));
  const covered = underFoil(shop);
  const idea = ideaFor(shop.id, names, scratched(shop) - (covered ? 0 : 1), ui.side);
  const go = directions(book, shop);
  const hours = niceHours(shop.hours);
  const fromHere = ui.sort === 'here' && ui.here;
  const rate = (i) => `<div class="person" role="group" aria-label="${esc(names[i])}’s ${words().mark}s"><b>${esc(names[i])}</b><span class="rate">${[1, 2, 3, 4, 5]
    .map((n) => `<button class="${n <= record.beans[i] ? 'on' : ''}" data-act="rate" data-who="${i}" data-n="${n}" aria-pressed="${n === record.beans[i]}" aria-label="${plural(n, words().mark)}">${mark(ui.side)}</button>`)
    .join('')}</span></div>`;
  const score = average(record);
  const rating = `<h2 class="marks-top">${whose} ${words().mark}s</h2><div class="ours">${rate(0)}${rate(1)}</div>${record.beans.every(Boolean) ? `<p class="both">${score.toFixed(1)} out of 5 together</p>` : ''}`;
  const left = `<h1 tabindex="-1">${esc(shop.name)}</h1>
    <p class="addr">${[shop.street, shop.city].filter(Boolean).map((x) => `${esc(x)}<br>`).join('')}${distance(awayFrom(book, shop))} ${fromHere ? 'from where you are now' : 'from the middle of this book'}</p>
    ${hours ? `<p class="hours"><b>Listed hours</b>${hours}</p>` : ''}
    ${onApple ? '<p class="with">Directions with</p>' : ''}<div class="row"><a class="btn big" href="${esc(go.google)}" target="_blank" rel="noopener">${icon('route')}${onApple ? 'Google Maps' : 'Directions'}</a>${onApple ? `<a class="btn big" href="${esc(go.apple)}" target="_blank" rel="noopener">${icon('route')}Apple Maps</a>` : ''}</div>
    <div class="row links"><a href="${esc(lookUp(book, shop))}" target="_blank" rel="noopener">Check on Google Maps</a>${shop.web ? `<a href="${esc(shop.web)}" target="_blank" rel="noopener">Website</a>` : ''}</div>
    ${rating}`;
  const right = `<div class="visits-top"><h2>${whose} visits</h2><button data-act="visit">Add a visit</button></div>
    ${record.visits.length ? record.visits.map((v, i) => visitCard(v, i, names)).join('') : '<p class="small">Nothing here yet. After you’ve been, add what you had, what you loved and a photo or two.</p>'}
    <div class="idea"><p class="tag">${icon(idea.mood)}If you feel like it</p>
      <div class="scratch"><div ${covered ? 'inert aria-hidden="true"' : ''}><h2 id="idea" tabindex="-1">${esc(idea.title)}</h2><p>${esc(idea.text)}</p>${idea.bring ? `<p class="bring">${icon('bag')}Bring ${esc(idea.bring)}</p>` : ''}</div>${covered ? '<canvas class="foil" aria-hidden="true"></canvas>' : ''}</div>
      ${covered ? '<button class="textbtn" data-act="show-idea">Just show the idea</button>' : '<button class="textbtn" data-act="next-idea">Another idea</button>'}</div>
    ${why ? '' : `<div class="leave"><h2>Not worth another trip?</h2><div class="row"><button class="quiet" data-act="closed">Closed for good</button><button class="quiet" data-act="take-out">Not for us</button></div>
      <p class="small">“Closed for good” takes it off the list in all your books. “Not for us” takes it out of this one.</p></div>`}`;
  const notice = why && `<div class="notice"><p>${OFF[why][0]}</p><button data-act="put-back" data-id="${shop.id}">${OFF[why][1]}</button></div>`;
  const editing = ui.editing.startsWith(`${book.id}/${shop.id}/`);
  return `<section class="wrap"><p class="crumb"><a href="#/book/${book.id}">Back to ${esc(book.label)}</a></p>
    ${notice}
    <div class="spread" style="--bg:${c.bg}">${editing ? visitForm(shop, names) : `<div class="side">${left}</div><div class="side">${right}</div>`}</div></section>`;
}

/** How many ideas you've scratched off at this shop. The last one stays uncovered until you ask for another. */
const scratched = (shop) => Math.max(...copies(shop).map((c) => c.shop.scratched || 0));
const underFoil = (shop) => !scratched(shop) || ui.another === location.hash;

/** Put the foil on. If the page was only redrawn, it's the same foil, with what you've scratched so far. */
function layFoil(shop) {
  const canvas = $('.foil');
  const key = canvas && `${location.hash} ${scratched(shop)}`;
  if (!canvas) ui.foil = null;
  else if (ui.foil?.key === key) canvas.replaceWith(ui.foil.canvas);
  else {
    ui.foil = { key, canvas };
    scratchPanel(canvas, { label: 'Scratch for an idea', pattern: foil(ui.side), onReveal: () => showIdea(shop) });
  }
}
/** Kept with the book, so it's uncovered on both your phones. */
function showIdea(shop) {
  if (!underFoil(shop)) return; // the button, tapped just as the last of the foil goes
  const n = scratched(shop) + 1;
  for (const c of copies(shop)) c.shop.scratched = n;
  ui.another = '';
  save();
  const { canvas } = ui.foil;
  canvas.classList.add('gone');
  setTimeout(() => canvas.isConnected && render({ keepScroll: true }), 400); // once it has faded
}

function visitCard(v, i, names) {
  const [first, ...others] = v.photos;
  return `<article class="visit">
    ${first ? `<div class="print" data-photo="${first}">${thumbArt(i)}</div>` : ''}
    ${others.length ? `<div class="strip">${others.map((id) => `<span class="frame" data-photo="${id}"></span>`).join('')}</div>` : ''}
    <h3>${esc(niceDate(v.date)) || 'A visit'}</h3>
    ${v.note ? `<p class="note">${esc(v.note)}</p>` : ''}
    ${names.map((n, k) => (v.orders[k] ? `<p class="had"><b>${esc(n)} had</b> ${esc(v.orders[k])}</p>` : '')).join('')}
    <button class="textbtn" data-act="visit" data-id="${v.id}">Edit</button></article>`;
}

function visitForm(shop, names) {
  const v = ui.base || cleanVisit({ date: today() });
  const order = (i) => `<label for="order-${i}">What did ${esc(names[i])} have?<input id="order-${i}" name="order${i}" maxlength="120" autocomplete="off" value="${esc(v.orders[i])}"></label>`;
  return `<form id="visit-form" class="logform">
      <div class="side"><h1 tabindex="-1">${ui.base ? 'Your visit' : 'How was it?'}</h1><p>${esc(shop.name)}</p>
        <div class="prints" id="prints">${prints()}</div>
        <label for="date">Date<input type="date" id="date" name="date" value="${esc(v.date)}" max="${today()}"></label></div>
      <div class="side"><label for="note">What did you enjoy?<textarea id="note" name="note" rows="6" maxlength="2000" placeholder="${words().loved}">${esc(v.note)}</textarea></label>
        ${order(0)}${order(1)}
        <div class="row"><button class="big">Save this visit</button><button type="button" class="quiet" data-act="cancel-visit">Cancel</button></div>
        ${ui.base ? '<p class="end"><button type="button" class="textbtn" data-act="delete-visit">Delete this visit</button></p>' : ''}</div>
    </form>`;
}

/** The photos in the form, plus a space to add another. */
function prints() {
  const n = ui.photos.length;
  return `${ui.photos.map((id, i) => `<span class="shot"><span class="frame" data-photo="${id}"></span><button type="button" class="off" data-act="drop-photo" data-id="${id}" aria-label="Remove photo ${i + 1}">×</button></span>`).join('')}
    ${n < MAX_PHOTOS ? `<label class="shot add" for="photo"><span class="empty">${n ? 'Add another' : 'Add a photo'}</span><input type="file" id="photo" accept="image/*" multiple></label>` : ''}`;
}

function us() {
  const [a, b] = state.names || ['', ''];
  const deleted = state.books.filter((x) => x.deleted);
  return `<section class="wrap narrow"><h1 tabindex="-1">The two of you</h1>
    ${pinPanel()}
    ${couplesPanel()}
    ${
      state.names
        ? `<form id="names-form" class="panel"><h2>Names</h2><div class="pair">
        <label for="name-a">First name<input id="name-a" name="a" maxlength="30" value="${esc(a)}" required></label>
        <label for="name-b">Second name<input id="name-b" name="b" maxlength="30" value="${esc(b)}" required></label></div><button>Save names</button></form>`
        : ''
    }
    ${
      deleted.length
        ? `<div class="panel"><h2>Deleted books</h2><ul class="trash">${deleted.map((x) => `<li><span><b>${esc(x.label)}</b>${plural(inView(x).length, SIDES[sideOf(x)].shop)}</span><button class="quiet" data-act="bring-back" data-id="${x.id}">Bring back</button></li>`).join('')}</ul></div>`
        : ''
    }
    <form id="link-form" class="panel"><h2>Open a shared book</h2>
      <p>Paste a book link someone sent you. If you already have that book, their ratings and notes are added to yours.</p>
      <label for="link">Book link<input id="link" name="link" autocomplete="off" required></label><button>Open book</button></form>
    <div class="panel"><h2>Keep a backup</h2>
      <p>${cloud.cloudReady ? 'A file with every book, note and photo, to keep somewhere of your own. Saving one or two a year is plenty.' : 'Your books and photos live on this device, not on a server. Save a backup file now and then, or use one to move to a new phone.'}</p>
      <div class="row">${state.books.length ? '<button data-act="backup">Save a backup</button>' : ''}<label class="btn quiet" for="restore">Restore a backup<input type="file" id="restore" accept=".json,application/json"></label></div></div>
  </section>`;
}

// ---- One shelf on every device ----

const STATUS = {
  '': 'Checking for changes…',
  busy: 'Saving…',
  ok: 'Saved, and the same on every device',
  offline: 'No connection. This device will catch up when it’s back.',
  error: 'Couldn’t sync just now. We’ll keep trying.',
  signed_out: 'Sign in again to keep syncing.',
  full: 'Saved, but your shelf is out of room for photos. The newest ones are only on the device that took them.',
};
const statusText = () => `<p class="small status" role="status">${STATUS[ui.status]}</p>`;

function syncLine() {
  if (!cloud.cloudReady) return '';
  const card = (to, title, text, go) => `<a class="due keep" href="${to}"><span><b>${title}</b>${text}</span><span class="go">${go}</span></a>`;
  if (cloud.signedIn()) return (cloud.shelf().name === null ? card('#/pin/name', 'Give your shelf a name', 'You’ll sign in with it, and your PIN, on any new device.', 'Name it') : '') + statusText();
  if (cloud.shutOut()) return card('#/pin', 'Your PIN was changed', 'Type the new one to keep your devices in sync.', 'Sign in');
  return card('#/pin', 'This shelf is only on this device', 'Sign in to a shared shelf, or request an invite, to keep it for good and open it anywhere.', 'Sign in');
}
const bothPhones = () =>
  cloud.signedIn() && cloud.shelf().name
    ? `<div class="panel"><h2>Open it on both your phones</h2><p>On your partner’s phone, go to <b>${esc(location.host)}</b> and sign in with the shelf name <b>${esc(cloud.shelf().name)}</b> and your PIN.</p></div>`
    : '';

function pinPanel() {
  if (!cloud.cloudReady) return '';
  if (!cloud.signedIn()) return `<div class="panel"><h2>Every device</h2><p>A shared shelf keeps your books and photos on every phone, tablet and computer. Open your invite link on this device, or sign in if you already have a shelf.</p><div class="row"><a class="btn" href="#/pin">Sign in</a><a class="btn quiet" href="#/ask">Request an invite</a></div></div>`;
  const { name, photos = 100 } = cloud.shelf();
  return `<div class="panel"><h2>Every device</h2><p>${name ? `To open this shelf on another phone, tablet or computer, open Two Sugars there and type the shelf name <b>${esc(name)}</b> and your PIN.` : 'Give your shelf a name. You’ll sign in with it, and your PIN, on any new device.'}</p>
    <p>${plural(photosIn(live()).length, 'photo')} so far. Your shelf holds ${photos}.</p>${statusText()}
    <div class="row"><button class="quiet" data-act="sync-now">Sync now</button><a class="btn${name ? ' quiet' : ''}" href="#/pin/name">${name ? 'Rename the shelf' : 'Name the shelf'}</a><a class="btn quiet" href="#/pin/new">Change the PIN</a><button class="textbtn" data-act="sign-out">Remove from this device</button></div></div>`;
}

/** Sign in, change the PIN, or name the shelf. */
function pinPage(sub) {
  const mode = !cloud.signedIn() ? 'enter' : { new: 'change', name: 'name' }[sub];
  if (!mode) return us();
  const { name } = cloud.shelf();
  const [title, text, boxes, button, leave] = {
    enter: ['Open your shelf', cloud.shutOut() ? 'Your PIN was changed on another device. Type the new one.' : 'Type the shelf name and PIN the two of you share. You only need to do this once on each device.', shelfBox(name || '') + pinBox(), 'Open our shelf', 'Not now'],
    change: ['Change the PIN', 'Your other devices will ask for the new PIN before they sync again.', pinBox('New PIN'), 'Save the new PIN', 'Keep the old one'],
    name: [name ? 'Rename your shelf' : 'Name your shelf', 'You’ll sign in with this name, and your PIN, on any new device. Devices that are already in stay in.', shelfBox(name || suggestName(state.names)), 'Save this name', 'Not now'],
  }[mode];
  return pinForm(mode, title, text, boxes, button, `<p class="end">${mode === 'enter' && !cloud.shutOut() ? '<a href="#/ask">Request an invite</a>' : ''}<a href="${mode === 'enter' ? home(ui.side) : '#/us'}">${leave}</a></p>`);
}
const pinForm = (mode, title, text, boxes, button, end = '') => `<section class="wrap narrow"><h1 tabindex="-1">${title}</h1>
    <form id="pin-form" class="panel" data-mode="${mode}"><p>${text}</p>${boxes}${PROBLEM}<button class="big" id="pin-go">${button}</button>${end}</form></section>`;
const suggestName = (names) => (names || []).map((n) => n.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-')).filter(Boolean).join('-and-').replace(/^-+|-+$/g, '');

/** Where an invite link leads: start a shelf, or choose a new PIN for one. */
function invitePage(code) {
  const page = (title, text, more = '') => `<section class="wrap narrow"><h1 tabindex="-1">${title}</h1><p>${text}</p>${PROBLEM}${more}</section>`;
  if (cloud.signedIn()) return page('You already have a shelf', 'This device is signed in, so there’s nothing to set up here. If this invite is for another couple, send them the link.', `<a class="btn" href="${home(ui.side)}">Back to our shelf</a>`);
  if (ui.invite?.code !== code) {
    openInvite(code);
    return page('One moment', 'Opening your invite…');
  }
  const { starts, name } = ui.invite;
  if (starts === undefined) return page('This link has run out', 'It works once, for 30 days. If your partner already used it to set up your shelf, sign in with the shelf name and PIN they chose. Otherwise, ask for a new one.', '<div class="row"><a class="btn" href="#/pin">Sign in</a><a class="btn quiet" href="#/ask">Request an invite</a></div>');
  if (!starts) return pinForm('reset', 'Choose a new PIN', `This is for the shelf <b>${esc(name)}</b>. Your books are safe. Any other devices will ask for the new PIN.`, pinBox('New PIN'), 'Save and open our shelf');
  return pinForm('start', 'Set up your shelf', 'One shelf for the two of you. You’ll both sign in with its name and PIN, on as many phones and computers as you like.',
    `<div class="pair">${nameBoxes(state.names || undefined)}</div>${shelfBox(suggestName(state.names))}${pinBox('Choose a six-digit PIN')}`, 'Create our shelf',
    '<p class="small">Other couples can’t open your shelf. The person who runs Two Sugars looks after the database it’s stored in, so they could.</p>');
}
async function openInvite(code) {
  try {
    ui.invite = { code, ...(await cloud.openInvite(code)) };
  } catch (e) {
    if (e.code !== 'no_invite') {
      if ($('#problem')) $('#problem').textContent = cloud.plain(e);
      return;
    }
    ui.invite = { code };
  }
  if (current().kind === 'invite') render();
}

/** For the host: invite another couple, and help one that forgot its PIN. */
function couplesPanel() {
  if (!cloud.signedIn() || !cloud.shelf().host) return '';
  const { link, couples: c } = ui;
  const mb = (n) => Math.round(n / 1048576);
  const asking = (r) => `<li><span><b>${esc(r.name)}</b><a href="mailto:${esc(encodeURIComponent(r.email))}">${esc(r.email)}</a>${r.note ? `<q>${esc(r.note)}</q>` : ''}</span>
      <span class="row"><button data-act="approve" data-id="${r.id}">Approve</button><button class="quiet" data-act="decline" data-id="${r.id}" data-name="${esc(r.name)}">Decline</button></span></li>`;
  return `<div class="panel" id="couples"><h2>Other couples</h2>
    ${c?.requests?.length ? `<h3>${plural(c.requests.length, 'request')} for an invite</h3><ul class="trash asks">${c.requests.map(asking).join('')}</ul>` : ''}
    <p>Each couple gets a private shelf of their own. An invite link works once, for 30 days.</p>
    ${link ? `<label for="invite-link">${link.name ? `Send this to ${esc(link.name)}, so they can choose a new PIN` : link.to ? `Send this to ${esc(link.to)}` : 'Send this to the couple you’re inviting'}<input id="invite-link" readonly value="${esc(link.url)}"></label>` : ''}
    <div class="row">${link ? `<button data-act="send-link">${canShare() ? 'Send it' : 'Copy the link'}</button>` : ''}<button class="${link ? 'quiet' : ''}" data-act="invite">${link ? 'Make another invite' : 'Invite a couple'}</button></div>
    ${c?.couples.length ? `<ul class="trash">${c.couples.map((x) => `<li><span><b>${esc(x.name)}</b>${plural(x.photos, 'photo')}</span><button class="quiet" data-act="invite" data-name="${esc(x.name)}">Forgot PIN</button></li>`).join('')}</ul>` : ''}
    ${c ? `<p class="small">Everyone’s photos together take up ${mb(c.used)} of the ${mb(c.space)} MB set aside for them.</p>` : ''}</div>`;
}
const drawCouples = () => {
  if ($('#couples')) $('#couples').outerHTML = couplesPanel();
};
async function loadCouples() {
  const was = JSON.stringify(ui.couples);
  ui.couples = await cloud.couples().catch(() => ui.couples);
  if (JSON.stringify(ui.couples) !== was) drawCouples();
}

const missing = () => `<section class="wrap narrow"><h1 tabindex="-1">That page isn’t here</h1><p>It may have been deleted, or it’s on your other phone. Ask for a new link to it.</p><a class="btn" href="${home(ui.side)}">Back to the shelf</a></section>`;

// ---- Routing ----

const path = () => location.hash.replace(/^#\/?/, '').split('/');
/** The parts of the address, without a first one like "scoops" that puts the page on that side. */
const route = () => (sideNamed(path()[0]) ? [path()[1] || '', ...path().slice(2)] : path());
/** The shelf and "New book" have an address on each side, and a book belongs to one. Other pages stay on the side you came from. */
function sideHere() {
  const [kind, id] = route();
  return sideNamed(path()[0]) || (kind === 'book' ? sideOf({ id }) : ['', 'new'].includes(kind) ? MAIN : ui.side);
}
function current() {
  const [kind, id, sid] = route();
  const book = kind === 'book' ? live().find((b) => b.id === id) : null;
  return { kind, book, sid, shop: book?.shops.find((s) => s.id === sid) || null };
}
const snapshot = () => JSON.stringify([location.hash, state.names, state.books, cloud.signedIn(), cloud.shelf()]);

async function render({ keepScroll = false } = {}) {
  const { kind, book, shop, sid } = current();
  if (kind === 'join') return join(route()[1]);
  for (const u of ui.urls.splice(0)) URL.revokeObjectURL(u);
  ui.side = document.documentElement.dataset.side = sideHere(); // the colors follow from this
  $('meta[name=theme-color]').content = words().color;
  header();
  let html;
  if (kind === 'us') html = us();
  else if (kind === 'pin' && cloud.cloudReady) html = pinPage(route()[1]);
  else if (kind === 'invite' && cloud.cloudReady) html = invitePage(route()[1]);
  else if (kind === 'ask' && cloud.cloudReady) html = cloud.signedIn() ? us() : askPage();
  else if (!state.names) html = cloud.signedIn() && ui.status !== 'ok' ? waiting() : cloud.signedIn() || kind === 'try' ? tryIt() : welcome();
  else if (kind === 'new') html = newBook();
  else if (kind === 'book') html = !book || (sid && sid !== 'add' && !shop) ? missing() : sid === 'add' ? addView(book) : shop ? shopView(book, shop) : bookView(book);
  else html = shelf();
  app.innerHTML = html;
  ui.drawn = snapshot();
  const main = SIDES[MAIN];
  const ownPage = ui.side !== MAIN && ['', 'new', 'book'].includes(kind); // the rest, like "Us" and signing in, are for every side
  const brand = ownPage ? `${words().name} from ${main.name}` : main.name;
  document.title = book ? `${shop ? shop.name : book.label} · ${brand}` : ownPage ? brand : `${brand} · ${main.tagline}`;
  if (!keepScroll) {
    scrollTo(0, 0);
    $('h1', app)?.focus({ preventScroll: true });
  }
  if (shop) layFoil(shop);
  showPhotos();
  drawMap();
  if ($('#couples')) loadCouples();
  if (book && !sid) checkUp(book);
  if (sid === 'add' && !extra.place) lookFor(extra.name);
}

/** Put the map on the page, if this page has one. The page works without it. */
let mapTurn = 0;
async function drawMap() {
  const turn = ++mapTurn;
  ui.map?.remove();
  ui.map = null;
  const area = $('#area-map');
  const shops = $('#book-map');
  if (!area && !shops) return;
  try {
    const { book } = current();
    const map = area ? await areaMap(area, asking().place, asking() === draft ? draft.reach : 60, movePin) : await shopsMap(shops, book, pins(book), ui.here);
    if (turn === mapTurn) ui.map = map;
    else map?.remove();
  } catch (e) {
    console.warn(e);
    (area || shops).remove();
  }
}
const pins = (book) =>
  listed(book, records(book)).rows.map(({ shop, record, away }, i) => ({
    shop, n: i + 1, tried: tried(record), label: `<a href="#/book/${book.id}/${shop.id}"><b>${esc(shop.name)}</b></a><br>${distance(away)}`,
  }));

/** Redraw just the list and its pins, so the search box keeps your cursor. */
function redrawList() {
  const { book } = current();
  if (!book || !$('#shops')) return;
  $('#shops').innerHTML = shopRows(book, records(book));
  for (const b of app.querySelectorAll('.chip')) b.setAttribute('aria-pressed', b.dataset.by === ui.sort);
  ui.map?.show?.(pins(book), ui.here);
}

let moves = 0;
async function movePin(at) {
  const box = asking();
  const turn = ++moves;
  box.place = { ...at, name: 'The spot on the map', detail: '', area: '', town: '' };
  $('.chosen b').textContent = box.place.name;
  $('.chosen b').nextSibling?.remove();
  $('.rough')?.remove();
  const name = await townAt(at);
  if (turn !== moves || !box.place) return;
  Object.assign(box.place, name);
  nameHint();
}

/** A photo from this device, or from the shared shelf (then kept here for next time). */
async function findPhoto(id) {
  const here = ui.fresh.get(id) || (await store.getPhoto(id).catch(() => null));
  if (here || !cloud.cloudReady || !cloud.signedIn()) return here || null;
  const text = await cloud.fetchPhoto(id).catch(() => null);
  if (!text) return null;
  const blob = store.fromBase64(text);
  store.putPhoto(id, blob).catch(() => {});
  return blob;
}

const showPhotos = () =>
  Promise.all(
    [...app.querySelectorAll('[data-photo]')].map(async (el) => {
      const blob = await findPhoto(el.dataset.photo);
      if (blob && el.isConnected) fillPhoto(el, blob);
    }),
  );
function fillPhoto(el, blob) {
  const img = new Image();
  img.src = URL.createObjectURL(blob);
  img.alt = 'Your photo from this visit';
  ui.urls.push(img.src);
  el.replaceChildren(img);
}

async function join(text) {
  try {
    const book = await store.unpackBook(text);
    const isNew = store.addBook(state, book);
    save();
    history.replaceState(null, '', `#/book/${book.id}`);
    render();
    toast(isNew ? `Added your ${book.label} book.` : `Your ${book.label} book is up to date.`);
  } catch {
    history.replaceState(null, '', '#/');
    render();
    toast('That book link looks incomplete. Ask for it again and copy the whole thing.');
  }
}

// ---- Actions ----

const canShare = () => Boolean(navigator.share) && matchMedia('(pointer: coarse)').matches;
async function send(title, url, copied) {
  try {
    if (canShare()) await navigator.share({ title, url });
    else {
      await navigator.clipboard.writeText(url);
      toast(copied);
    }
  } catch (e) {
    if (e.name !== 'AbortError') toast('Couldn’t share the link from this browser.');
  }
}
const share = async (book) =>
  send(`Our ${book.label} ${words().book}`, `${location.origin}${location.pathname}#/join/${await store.packBook(book)}`, `Link copied. It carries the ${spot()}s, your ${words().mark}s and your notes, but not your photos.`);

/** Search a book's area again: drop shops that seem to have closed, add new ones. Returns what changed, or null if the book is gone. */
async function searchAgain({ id, lat, lon, radius }, more) {
  const found = await findShops({ lat, lon }, radius, sideOf({ id }));
  const book = live().find((b) => b.id === id); // it may have changed while we looked
  if (!book) return null;
  const seen = records(book);
  const n = freshen(book, found, { been: (s) => tried(seen.get(s.id)), mine: shopsOf(allOf(book)), more });
  ui.checked.set(id, Date.now());
  save();
  return { ...n, partial: found.partial };
}
const changes = ({ added, left }, side) => [added && `Added ${plural(added, spot(side))}.`, left && `Left out ${left} we couldn’t confirm ${left === 1 ? 'is' : 'are'} open.`].filter(Boolean).join(' ');
/** Redraw a book if it's still open, without losing your place in the search box. */
function redrawBook(id) {
  if (current().book?.id !== id || current().sid) return;
  const typing = document.activeElement?.id === 'find';
  render({ keepScroll: true });
  if (typing) $('#find').focus({ preventScroll: true });
}

async function moreShops(btn) {
  const { book } = current();
  btn.disabled = true;
  btn.textContent = 'Looking…';
  try {
    const n = await searchAgain(book, BOOK_SIZE / 2);
    if (n) toast(changes(n, sideOf(book)) || (n.partial ? 'Nothing new yet, but one of our two maps didn’t answer. Try again later.' : `Nothing new. This book has every ${spot(sideOf(book))} we could confirm is open.`));
  } catch {
    toast('Couldn’t reach the maps. Check your connection and try again in a minute.');
  }
  redrawBook(book.id);
}

/** Shops close, so once a month a book you open is checked again in the background. */
async function checkUp(book) {
  if (ui.checking || Date.now() - (ui.checked.get(book.id) || 0) < SOON || !ours(book) || !navigator.onLine || Date.now() - book.checked < MONTH) return;
  ui.checking = book.id;
  ui.checked.set(book.id, Date.now());
  redrawBook(book.id);
  const n = await searchAgain(book, 0).catch(() => null); // no signal, or the maps are busy: try again later
  ui.checking = '';
  redrawBook(book.id);
  const side = sideOf(book);
  if (n && changes(n, side) && current().book?.id === book.id) toast(`We checked for closed ${spot(side)}s. ${changes(n, side)}`);
}

/** Every copy of a shop in the same people's books, so a rating given in one shows in all of them. */
const copies = (shop) => booksOf(current().book).flatMap((b) => b.shops.filter((s) => s.id === shop.id).map((s) => ({ book: b, shop: s })));
const findVisit = (shop, id) => copies(shop).flatMap((c) => c.shop.visits.filter((v) => v.id === id).map((visit) => ({ ...c, visit })))[0];

const actions = {
  'ask-no': () => $('#ask').close('no'),
  'clear-place'() {
    asking().place = null;
    redrawPicker();
    $('#place-search').focus();
  },
  async 'near-me'(btn) {
    const label = btn.innerHTML;
    const box = asking();
    btn.disabled = true;
    btn.textContent = 'Finding exactly where you are…';
    $('#problem').textContent = '';
    try {
      const at = await whereAmI();
      box.place = { ...at, name: 'Where we are now', detail: at.acc > 200 ? '' : `Accurate to about ${distance(at.acc)}`, area: '', town: '' };
      if (asking() === box) redrawPicker();
      const { place } = box;
      Object.assign(place, await townAt(at));
      nameHint();
    } catch (e) {
      btn.disabled = false;
      btn.innerHTML = label;
      if ($('#problem')) $('#problem').textContent = e.message;
    }
  },
  choose(btn) {
    const box = asking();
    box.place = JSON.parse(btn.dataset.place);
    $('#problem').textContent = '';
    if (box === extra && !$('#shop-name').value.trim()) $('#shop-name').value = box.place.name;
    redrawPicker();
  },
  wider() {
    draft.reach = REACH[REACH.findIndex((r) => r.m === draft.reach) + 1].m;
    $(`[name=reach][value="${draft.reach}"]`).checked = true;
    ui.map?.reach?.(draft.reach);
    $('#book-form').requestSubmit();
  },
  anyway: () => ui.build(),
  async sort(btn) {
    const { by } = btn.dataset;
    if (by === 'here') {
      const label = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Finding you…';
      try {
        ui.here = await whereAmI();
        if (ui.here.acc > 500) toast(`Your device only gave a rough spot, within ${distance(ui.here.acc)}, so the order may be off.`);
      } catch (e) {
        return toast(e.message);
      } finally {
        btn.disabled = false;
        btn.textContent = label;
      }
    }
    ui.sort = by;
    redrawList();
  },
  'show-all'() {
    ui.all = current().book.id;
    redrawList();
  },
  'more-shops': moreShops,
  chains() {
    const { book } = current();
    book.skipChains = !book.skipChains;
    save();
    render({ keepScroll: true });
  },
  share: () => share(current().book),
  async rename() {
    const { id, label } = current().book;
    const name = await ask('What should this book be called?', 'Save name', label);
    const book = live().find((b) => b.id === id);
    if (!name || !book) return;
    book.label = name;
    save();
    render({ keepScroll: true });
  },
  async 'delete-book'() {
    const { book } = current();
    if (!(await ask(`Take your ${book.label} book off the shelf, along with its visits? You can bring it back from the “Us” page.`, 'Delete book'))) return;
    const now = state.books.find((b) => b.id === book.id);
    if (now) now.deleted = Date.now();
    save();
    go(home(ui.side));
  },
  'bring-back'(btn) {
    state.books.find((b) => b.id === btn.dataset.id).deleted = 0;
    save();
    go(`#/book/${btn.dataset.id}`);
  },
  closed() {
    const { book, shop } = current();
    say('closed', shop, book, allOf(book));
    save();
    go(`#/book/${book.id}`);
    toast(`${shop.name} is marked closed for good. If that changes, search for it in this book.`);
  },
  'take-out'() {
    const { book, shop } = current();
    Object.assign(shop, { out: true, at: Date.now() });
    save();
    go(`#/book/${book.id}`);
    toast(`${shop.name} is out of this book. You can put it back at the bottom of the list.`);
  },
  'put-back'(btn) {
    const { book } = current();
    const shop = book.shops.find((s) => s.id === btn.dataset.id);
    if (shop.out && !shop.check) Object.assign(shop, { out: false, at: Date.now() });
    if (hidden(book, shop, records(book))) say('open', shop, book, allOf(book));
    save();
    render({ keepScroll: true });
    toast(`${shop.name} is on your list.`);
  },
  'show-idea'() {
    showIdea(current().shop);
    render({ keepScroll: true });
    $('#idea').focus({ preventScroll: true });
  },
  'next-idea'() {
    ui.another = location.hash;
    render({ keepScroll: true });
    $('[data-act=show-idea]').focus({ preventScroll: true });
  },
  /** Tap a bean, cone, slice or burger to rate. Tap your rating again to clear it. */
  rate(btn) {
    const { shop } = current();
    const who = Number(btn.dataset.who);
    const n = Number(btn.dataset.n);
    const now = records(current().book).get(shop.id)?.beans[who];
    for (const c of copies(shop)) {
      c.shop.beans[seats(c.book, people(c.book))[who]] = n === now ? 0 : n;
      c.shop.at = Date.now();
    }
    save();
    render({ keepScroll: true });
    $(`[data-act=rate][data-who="${who}"][data-n="${n}"]`).focus({ preventScroll: true });
  },
  visit(btn) {
    const { book, shop } = current();
    const { id } = btn.dataset;
    closeForm();
    if (id) ui.base = inOurOrder(findVisit(shop, id));
    ui.photos = [...(ui.base?.photos || [])];
    ui.editing = visitKey(book, shop, id || 'new');
    render();
  },
  async 'delete-visit'() {
    const { shop } = current();
    const { id } = ui.base;
    if (!(await ask('Delete this visit, with its notes and photos?', 'Delete visit'))) return;
    const found = findVisit(shop, id);
    if (found) found.shop.visits = found.shop.visits.filter((v) => v.id !== id);
    closeForm();
    save();
    render();
  },
  'cancel-visit'() {
    closeForm();
    render();
  },
  'drop-photo'(btn) {
    ui.photos = ui.photos.filter((id) => id !== btn.dataset.id);
    ui.fresh.delete(btn.dataset.id);
    drawPrints();
  },
  'sync-now': () => runSync(),
  async invite(btn) {
    btn.disabled = true;
    const name = btn.dataset.name || '';
    try {
      ui.link = { name, url: `${location.origin}${location.pathname}#/invite/${await cloud.invite(name)}` };
      drawCouples();
      $('#invite-link')?.select();
    } catch (e) {
      btn.disabled = false;
      toast(cloud.plain(e));
    }
  },
  async approve(btn) {
    for (const b of btn.parentNode.children) b.disabled = true;
    btn.textContent = 'Sending…';
    try {
      const { sent, email, invite } = await cloud.approve(btn.dataset.id);
      if (sent) toast(`Invite sent to ${email}.`);
      else {
        ui.link = { name: '', to: email, url: `${location.origin}${location.pathname}#/invite/${invite}` };
        toast('The email didn’t go out. You can send them the link yourself.');
      }
    } catch (e) {
      toast(cloud.plain(e));
    }
    await loadCouples();
    drawCouples();
  },
  async decline(btn) {
    if (!(await ask(`Decline ${btn.dataset.name}’s request? They won’t get an email about it.`, 'Decline'))) return;
    await cloud.dropRequest(btn.dataset.id).catch((e) => toast(cloud.plain(e)));
    await loadCouples();
  },
  'send-link': () => send(ui.link.name ? 'Choose a new PIN for Two Sugars' : 'Your own shelf on Two Sugars', ui.link.url, 'Link copied. It works once, for 30 days.'),
  async 'sign-out'() {
    if (cloud.shelf().name === null) {
      go('#/pin/name');
      return toast('Give your shelf a name first. You’ll need it to get back in.');
    }
    await runSync();
    const left = await sync.pending();
    const text = left ? 'Some changes on this device haven’t been saved anywhere else yet. Remove the shelf and lose them?' : 'Remove the shelf from this device? Your books stay safe. Your shelf name and PIN bring them back.';
    if (!(await ask(text, 'Remove'))) return;
    await alone(async () => {
      await cloud.signOut();
      await emptyDevice();
    });
    go(home(ui.side));
    render();
  },
  async backup(btn) {
    btn.disabled = true;
    const a = document.createElement('a');
    const { file, missing: lost } = await store.backup(state, findPhoto);
    if (lost) toast(`${plural(lost, 'photo')} couldn’t be reached, so the backup doesn’t include ${lost === 1 ? 'it' : 'them'}.`);
    a.href = URL.createObjectURL(file);
    a.download = `two-sugars-${today()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    btn.disabled = false;
  },
};

/** A shared book may list the two of you the other way round, so orders are matched by name. */
const swapped = (book) => seats(book, people(book))[0] === 1;
const flip = (v, yes) => (yes ? { ...v, orders: [v.orders[1], v.orders[0]] } : v);
const inOurOrder = (found) => (found ? flip(structuredClone(found.visit), swapped(found.book)) : null);

document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-act]');
  if (btn) actions[btn.dataset.act]?.(btn);
});

const bothNames = (data) => {
  const names = ['a', 'b'].map((k) => data.get(k).trim());
  return names.every(Boolean) && names;
};
function setNames(names) {
  if (state.names) for (const b of state.books.filter(ours)) b.names = seats(b, state.names)[0] ? [names[1], names[0]] : [...names];
  state.names = names;
  state.namesAt = Date.now();
}

const forms = {
  'names-form'(data) {
    const names = bothNames(data);
    if (!names) return toast('Add both names first.');
    const first = !state.names;
    setNames(names);
    save();
    if (first) go(live().length ? home(ui.side) : home(ui.side, 'new'));
    else {
      render({ keepScroll: true });
      toast('Names saved.');
    }
  },
  'book-form': buildBook,
  'link-form'(data) {
    const text = data.get('link').trim().split('#/join/')[1];
    if (!text) return toast('That doesn’t look like a book link. Copy the whole link and try again.');
    return join(text);
  },
  'pin-form': usePin,
  async 'ask-form'(data) {
    const btn = $('#ask-go');
    btn.disabled = true;
    $('#problem').textContent = '';
    try {
      await cloud.requestInvite(Object.fromEntries(data));
      ui.asked = data.get('email').trim();
      if (current().kind === 'ask') render();
    } catch (e) {
      btn.disabled = false;
      $('#problem').textContent = cloud.plain(e);
    }
  },
  async 'visit-form'(data) {
    if (ui.saving) return;
    ui.saving = true;
    await ui.adding; // a photo picked a moment ago may still be on its way
    ui.saving = false;
    if (!ui.editing) return;
    for (const [id, blob] of ui.fresh) {
      try {
        await store.putPhoto(id, blob);
      } catch {
        ui.photos = ui.photos.filter((x) => x !== id);
        toast('A photo couldn’t be saved on this device, but everything else was.');
      }
    }
    const { shop } = current();
    const { base, photos } = ui;
    closeForm();
    const mine = cleanVisit({
      id: base?.id || newId(),
      date: data.get('date'),
      orders: [data.get('order0').trim(), data.get('order1').trim()],
      note: data.get('note').trim(),
      photos,
      at: Date.now(),
    });
    const found = base && findVisit(shop, base.id);
    // Your partner may have changed this visit while the form was open. Keep both.
    if (found) Object.assign(found.visit, flip(mergeVisit(base, mine, inOurOrder(found)), swapped(found.book)));
    else shop.visits.push(flip(mine, swapped(current().book)));
    save();
    render();
    if (!base && !average(records(current().book).get(shop.id))) toast(`Saved. How many ${words().mark}s does it get?`);
  },
  async 'add-form'(data) {
    const { book } = current();
    const { place } = extra;
    if (!place) {
      $('#problem').textContent = 'Show us where it is first.';
      return $('#place-search')?.focus();
    }
    const known = new Set(book.shops.map((s) => s.id));
    const shop = addOwn(book, { id: newId(), name: data.get('name').trim(), lat: place.lat, lon: place.lon, street: place.street || '', city: place.city || '' }, shopsOf(allOf(book)));
    if (!shop) return ($('#problem').textContent = 'This book is full. Start another one for this area.');
    if (known.has(shop.id)) toast(hidden(book, shop, records(book)) ? 'We had it, but not on your list. Now it is.' : 'It was already in your book.');
    say('open', shop, book, allOf(book));
    Object.assign(extra, { place: null, name: '' });
    ui.find = '';
    save();
    go(`#/book/${book.id}/${shop.id}`);
  },
};

async function buildBook(data) {
  Object.assign(draft, { reach: Number(data.get('reach')), skipChains: data.has('skipChains'), label: data.get('label').trim() });
  const problem = $('#problem');
  const btn = $('#make');
  problem.textContent = '';
  if (!draft.place) {
    problem.textContent = 'Choose a place first.';
    return $('#place-search')?.focus();
  }
  btn.disabled = true;
  btn.textContent = `Finding every ${words().shop}…`;
  const again = () => {
    btn.disabled = false;
    btn.textContent = 'Make our book';
  };
  const { place, reach, skipChains } = draft;
  const { side } = ui; // you may switch while we look
  let found;
  try {
    found = await findShops(place, reach, side);
  } catch {
    again();
    problem.textContent = 'Couldn’t reach the maps. Check your connection and try again in a minute.';
    return;
  }
  const n = found.shops.filter((s) => !(skipChains && s.chain)).length;
  ui.build = () => openNew({ place, reach, skipChains, side, found, n });
  if (n) return ui.build();
  again();
  const canGrow = reach < REACH.at(-1).m;
  const maybe = found.unsure.filter((s) => !s.chain).length;
  const why = found.partial ? 'One of our two maps didn’t answer, and the other one didn’t have enough. Try again in a minute.' : `${found.shops.length ? 'Only chains' : `No ${SIDES[side].shop}s we could confirm are open`} turned up in that range.`;
  const next = canGrow ? '<button type="button" class="textbtn" data-act="wider">Look farther out</button>' : found.partial ? '' : found.shops.length ? 'Try including the chains.' : 'Try a bigger town nearby.';
  problem.innerHTML = `${why} ${next}${maybe ? ` <button type="button" class="textbtn" data-act="anyway">Make it with ${maybe === 1 ? 'the one' : `the ${maybe}`} we couldn’t confirm</button>` : ''}`;
}

/** Makes a book from what a search found, and opens it. */
function openNew({ place, reach, skipChains, side, found, n }) {
  const book = makeBook({ label: draft.label || bookName(draft), place, radius: reach, skipChains, names: state.names, found, side, books: state.books, mine: shopsOf(state.books.filter(ours)) });
  state.books.push(book);
  ui.checked.set(book.id, Date.now());
  save();
  navigator.storage?.persist?.();
  Object.assign(draft, { place: null, label: '' });
  Object.assign(ui, { sort: 'near', find: '' });
  go(`#/book/${book.id}`);
  if (n > BOOK_SIZE) toast(`We found ${n}, so this book has the closest ${BOOK_SIZE}. “Look for more ${spot(side)}s” adds the next ones.`);
}

document.addEventListener('submit', (e) => {
  const run = forms[e.target.id];
  if (!run) return;
  e.preventDefault();
  run(new FormData(e.target), e.target);
});

let searchTimer;
let searchTurn = 0;
document.addEventListener('input', (e) => {
  if (e.target.id === 'find') {
    ui.find = extra.name = e.target.value.trim(); // if it isn't here, it's the one to add
    return redrawList();
  }
  // Suggest a shelf name from yours, until you type one.
  if (e.target.id === 'shelf-name') e.target.dataset.typed = 'yes';
  if (/^name-[ab]$/.test(e.target.id) && $('#shelf-name') && !$('#shelf-name').dataset.typed) $('#shelf-name').value = suggestName([$('#name-a').value, $('#name-b').value]);
  if (e.target.id === 'book-name') draft.label = e.target.value;
  if (e.target.id === 'shop-name') extra.name = e.target.value;
  if (e.target.id !== 'place-search') return;
  lookFor(e.target.value.trim());
});
/** Suggests places as you type. */
function lookFor(text) {
  clearTimeout(searchTimer);
  const turn = ++searchTurn;
  if (text.length < 3) return $('#found')?.replaceChildren();
  searchTimer = setTimeout(async () => {
    let places = [];
    let note = asking() === draft ? 'No places match that. Try adding the country or state.' : 'No match. Try its street address, or use where you are if you’re there.';
    try {
      places = await searchPlaces(text, current().book);
    } catch {
      note = 'Place search isn’t answering. Try again in a moment.';
    }
    const list = $('#found');
    if (turn !== searchTurn || !list) return;
    list.innerHTML = places.length
      ? places.map((p) => `<li><button type="button" data-act="choose" data-place="${esc(JSON.stringify(p))}"><b>${esc(p.name)}</b> ${esc(p.detail)}</button></li>`).join('')
      : `<li class="small">${note}</li>`;
  }, 350);
}

// Enter in the place search picks the first match instead of submitting the form.
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.target.id !== 'place-search') return;
  e.preventDefault();
  $('#found button')?.click();
});

document.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (e.target.name === 'reach') {
    draft.reach = Number(e.target.value);
    ui.map?.reach?.(draft.reach);
    nameHint();
  }
  if (e.target.id === 'skip-chains') draft.skipChains = e.target.checked;
  if (e.target.id === 'photo' && file) ui.adding = addPhotos([...e.target.files]);
  if (e.target.id === 'restore' && file) {
    try {
      const n = await store.restore(state, file);
      save();
      go(home(ui.side));
      toast(`Restored ${plural(n, 'book')}.`);
    } catch (err) {
      e.target.value = '';
      toast(err instanceof SyntaxError ? 'That file isn’t a Two Sugars backup.' : err.message);
    }
  }
});

addEventListener('hashchange', (e) => {
  closeForm();
  ui.link = null;
  ui.asked = '';
  // A search belongs to the book it was typed in.
  const bookOf = (url) => url.split('#/book/')[1]?.split('/')[0];
  if (bookOf(e.oldURL) !== bookOf(e.newURL)) {
    Object.assign(ui, { find: '', all: '' });
    Object.assign(extra, { place: null, name: '' });
  }
  render();
});
// Keep two open tabs from overwriting each other.
addEventListener('storage', (e) => {
  if (e.key !== 'two-sugars') return;
  Object.assign(state, store.load());
  refresh();
});

// ---- Syncing ----

function closeForm() {
  ui.editing = '';
  ui.base = null;
  ui.photos = [];
  ui.fresh.clear();
}
async function addPhotos(files) {
  await ui.adding; // one batch at a time
  const form = ui.editing;
  const label = $('.shot.add .empty');
  if (label) label.textContent = 'Adding…';
  const max = cloud.signedIn() ? cloud.shelf().photos || 100 : Infinity;
  for (const f of files.slice(0, MAX_PHOTOS - ui.photos.length)) {
    const before = ui.base?.photos || [];
    if (photosIn(live()).filter((id) => !before.includes(id)).length + ui.photos.length >= max) {
      toast(`Your shelf holds ${max} photos, and it’s full. Take one out of an older visit to make room.`);
      break;
    }
    try {
      const blob = await store.shrink(f);
      if (ui.editing !== form) return; // the form was closed meanwhile
      const id = newId();
      ui.fresh.set(id, blob);
      ui.photos.push(id);
    } catch {
      toast('That photo couldn’t be opened. Try a JPEG or PNG.');
    }
  }
  drawPrints();
}
function drawPrints() {
  if (!$('#prints')) return;
  $('#prints').innerHTML = prints();
  showPhotos();
}

/** Redraw after a change from elsewhere, unless you're in the middle of something. */
function refresh() {
  const { kind, sid } = current();
  const typing = app.contains(document.activeElement) && document.activeElement.matches('input, textarea');
  if (ui.editing || typing || $('#ask').open || $('.foil[data-busy]') || ['new', 'pin', 'join', 'invite', 'try', 'ask'].includes(kind) || sid === 'add') return;
  if (ui.drawn !== snapshot()) render({ keepScroll: true });
}

const sync = makeSync({
  state,
  saveState: () => store.save(state),
  cloud,
  photos: { get: async (id) => { const blob = await store.getPhoto(id); return blob ? store.toBase64(blob) : null; } },
  meta: { load: store.loadMeta, save: store.saveMeta },
  onChange: refresh,
  onStatus(status, err) {
    if (err && status === 'error') console.warn('Sync:', err);
    ui.status = status;
    for (const el of document.querySelectorAll('.status')) el.textContent = STATUS[status];
    if (status === 'signed_out') refresh();
    if (status === 'ok' && $('#waiting')) render();
  },
});

// Tabs take turns, so two open tabs never sync over each other.
const alone = (run) => (navigator.locks ? navigator.locks.request('two-sugars-sync', run) : run());
const runSync = () => (cloud.cloudReady && cloud.signedIn() ? alone(() => (cloud.signedIn() ? sync.run() : false)) : Promise.resolve(false));

let nudgeTimer;
function nudge() {
  clearTimeout(nudgeTimer);
  nudgeTimer = setTimeout(runSync, 600);
}

async function emptyDevice() {
  closeForm();
  await store.clearDevice();
  Object.assign(state, { names: null, namesAt: 0, books: [] });
}

async function usePin(data, form) {
  const { mode } = form.dataset;
  const btn = $('#pin-go');
  if (!btn) return;
  const [name, pin] = [data.get('shelf'), data.get('pin')];
  const names = mode === 'start' && bothNames(data);
  $('#problem').textContent = mode === 'start' && !names ? 'Add both names first.' : '';
  if (mode === 'start' && !names) return;
  btn.disabled = true;
  try {
    if (mode === 'change') {
      await cloud.changePin(pin);
      go('#/us');
      return toast('PIN changed. Type the new one on your other devices.');
    }
    if (mode === 'name') {
      await cloud.rename(name);
      go('#/us');
      return toast(`Your shelf is called ${cloud.shelf().name}.`);
    }
    await alone(async () => {
      const was = cloud.shelf().id;
      if (mode === 'enter') await cloud.enter(name, pin);
      else await cloud.join(ui.invite.code, name || '', pin);
      if (was && was !== cloud.shelf().id) await emptyDevice(); // what's here belongs to the shelf it was signed in to before
      if (names) {
        setNames(names);
        store.save(state);
      }
    });
    ui.invite = null;
    const ok = await runSync();
    go(home(ui.side));
    if (mode !== 'start') toast(ok ? 'Done. Your shelf is up to date on this device.' : 'You’re in. We’ll sync as soon as we can reach your shelf.');
  } catch (e) {
    if (e.code === 'no_invite' && mode !== 'enter') {
      ui.invite = { code: ui.invite.code };
      return render();
    }
    if (e.code === 'signed_out') render();
    if ($('#pin-go')) $('#pin-go').disabled = false;
    if ($('#problem')) $('#problem').textContent = cloud.plain(e);
    $(['bad_name', 'name_taken'].includes(e.code) ? '#shelf-name' : '#pin')?.select();
  }
}

const refreshShelf = () => cloud.cloudReady && cloud.signedIn() && cloud.refreshShelf().then((isNew) => isNew && refresh()).catch(() => {});
addEventListener('online', refreshShelf);
addEventListener('online', runSync);
addEventListener('focus', runSync);
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && runSync());
setInterval(() => document.visibilityState === 'visible' && runSync(), 20000);

render();
runSync();
refreshShelf();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
