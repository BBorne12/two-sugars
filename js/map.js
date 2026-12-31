// Maps, drawn by Leaflet with OpenStreetMap's pictures. Fetched only when a page shows a map, and
// everything still works as a list if it can't be. The long codes make sure the files are the real ones.
const LEAFLET = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet';
const CODES = { css: 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=', js: 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=' };

let ready;
const add = (tag, props) =>
  new Promise((resolve, reject) => {
    const el = Object.assign(document.createElement(tag), { crossOrigin: '', ...props, onload: resolve, onerror: () => (el.remove(), reject(new Error('The map didn’t load.'))) });
    document.head.append(el);
  });
function leaflet() {
  ready ||= Promise.all([
    add('link', { rel: 'stylesheet', href: `${LEAFLET}.css`, integrity: CODES.css }),
    add('script', { src: `${LEAFLET}.js`, integrity: CODES.js }),
  ])
    .then(() => window.L)
    .catch((e) => {
      ready = null; // try again on the next page
      throw e;
    });
  return ready;
}

function base(L, el) {
  const map = L.map(el, { zoomSnap: 0.5, scrollWheelZoom: false });
  map.attributionControl.setPrefix('');
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(map);
  return map;
}
const pin = (L, name, text = '', size = 30) => L.divIcon({ className: `pin ${name}`, html: `<i>${text}</i>`, iconSize: [size, size], iconAnchor: [size / 2, size / 2] });
function ring(L, at, radius) {
  const color = getComputedStyle(document.documentElement).getPropertyValue('--main').trim();
  return L.circle(at, { radius, color, weight: 2, fillColor: color, fillOpacity: 0.07, interactive: false });
}

/** Shows exactly where a search is centered and how far it reaches. Drag the pin or tap to move it. */
export async function areaMap(el, at, radius, onMove) {
  const L = await leaflet();
  if (!el.isConnected) return null;
  const map = base(L, el);
  const fit = (r) => map.fitBounds(L.latLng(marker.getLatLng()).toBounds(r * 2), { padding: [12, 12], animate: false });
  const circle = ring(L, at, radius).addTo(map);
  const marker = L.marker(at, { draggable: true, icon: pin(L, 'middle', '', 38), title: 'Middle of the search', alt: 'Middle of the search' }).addTo(map);
  const move = ({ lat, lng }) => {
    const to = L.latLng(lat, lng).wrap();
    marker.setLatLng(to);
    circle.setLatLng(to);
    onMove({ lat: +to.lat.toFixed(6), lon: +to.lng.toFixed(6) });
  };
  fit(radius);
  marker.on('drag', () => circle.setLatLng(marker.getLatLng()));
  marker.on('dragend', () => move(marker.getLatLng()));
  map.on('click', (e) => move(e.latlng));
  return {
    reach(r) {
      circle.setRadius(r);
      fit(r);
    },
    remove: () => map.remove(),
  };
}

/** The shops in a book. `pins` is [{ shop, n, tried, label }] where `label` is safe HTML for the pop-up. */
export async function shopsMap(el, book, pins, here) {
  const L = await leaflet();
  if (!el.isConnected) return null;
  const map = base(L, el);
  const layer = L.layerGroup().addTo(map);
  ring(L, book, book.radius).addTo(map);
  const api = {
    show(list, me) {
      layer.clearLayers();
      // Drawn in reverse, so where pins overlap the closest shop is on top.
      for (const { shop, n, tried, label } of [...list].reverse())
        L.marker(shop, { icon: pin(L, tried ? 'tried' : 'new', n), title: shop.name, alt: shop.name }).bindPopup(label).addTo(layer);
      if (me) L.marker(me, { icon: pin(L, 'me', '', 22), title: 'You are here', alt: 'You are here', interactive: false }).addTo(layer);
      // A long way from the book, showing both would shrink it to a dot.
      const near = me && map.distance(me, book) < book.radius * 3 ? [me] : [];
      const points = [...list.map((p) => p.shop), ...near];
      map.fitBounds(points.length ? L.latLngBounds(points) : L.latLng(book).toBounds(book.radius * 2), { padding: [26, 26], maxZoom: 17, animate: false });
    },
    remove: () => map.remove(),
  };
  api.show(pins, here);
  return api;
}
