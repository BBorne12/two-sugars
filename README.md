# Two Sugars

A book for two of the coffee shops around you: find them, try them, and keep what you loved.

Make a book for home, a new city or a single neighborhood. Choose the spot on a map and how far you'll go, on foot or by car, and the book fills with the coffee shops there, closest first. Each shop has directions, up to five beans from each of you, and your visits: the date, photos, what you had and what you enjoyed. If you'd like something to do while you're there, it suggests an idea.

**Open it:** https://2sugars.benborne.net/

## How it works

- **Coffee shops** come from two free, open maps at once, because each knows places the other doesn't: [OpenStreetMap](https://www.openstreetmap.org/copyright), through Overpass, and [Overture Maps](https://overturemaps.org). No API key or account is needed. If one doesn't answer, the book says some shops may be missing and offers to look again.
- **Your exact spot.** "Use where we are now" waits a few seconds for GPS to settle and shows how accurate it is. You can drag the pin if it's off.
- **The closest 100 shops** go in a new book. "Look for more shops" adds the next ones, and you can add one yourself. Chains are left out unless you show them.
- **Books can overlap.** A shop in two books shows the same beans and visits in both.
- **One PIN for the two of you.** Type the same six digits once on every phone, tablet or computer, and your books, beans, notes and photos are all there. Changes reach other open devices within about 20 seconds.
- **Both of you can write at once.** If you fill in the same visit on two devices, both halves are kept.
- **Offline:** once opened, the app and your books work without a signal. Changes are sent when you're back online. Maps and making a new book need a connection.
- **Books are never erased.** A deleted book can be brought back from the "Us" page, and the app has no permission to delete anything from the database.

## Where your data lives

In a [Supabase](https://supabase.com) database shared with other projects, in tables that all start with `two_sugars_`. [`database/two_sugars.sql`](database/two_sugars.sql) creates them. The key in [`js/config.js`](js/config.js) is meant to be public and opens none of these tables without the PIN.

- `two_sugars_books` holds one row per book, plus your names. `two_sugars_photos` holds the pictures. `two_sugars_history` keeps earlier versions, in case something needs undoing by hand in the Supabase dashboard.
- Ten wrong PINs in an hour stop anyone new from getting in until the hour is up. Devices that are already in keep working.
- **Forgot the PIN?** Any device that's still in can choose a new one on the "Us" page. If none is, run `delete from public.two_sugars_pin;` in the Supabase SQL editor and choose a new one in the app. No books are lost.
- For a copy of your own, use "Save a backup" on the "Us" page once or twice a year.

## Add your own ideas

Every idea is one line in [`js/ideas.js`](js/ideas.js). Copy a line and change the words.

## Run it on your computer

Needs [Node.js](https://nodejs.org). There is nothing to install or build.

```
npm start    # http://localhost:4173
npm test
```

The database tests are skipped unless a local Supabase with these tables is running. See the top of [`tests/database.test.mjs`](tests/database.test.mjs).

Every push to `main` publishes to GitHub Pages.
