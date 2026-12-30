# Two Sugars

A scratch-off book of coffee dates for two, made from the coffee shops around you.

Pick a place, at home or on a trip, and the app builds a book of 6, 12 or 24 sealed pages. Each page hides a real coffee shop and a challenge to do there. You see only a few hints: the mood, how long it takes, what it costs and how far away it is. Scratch the foil together, go, then come back and fill in the page with a photo, your ratings and what you want to remember.

**Open it:** https://bborne12.github.io/two-sugars/

## How it works

- **Coffee shops** come from [OpenStreetMap](https://www.openstreetmap.org/copyright), through the free Overpass and Photon services. No API key or account is needed. Big chains and tea or boba shops are filtered out.
- **Closed or can't go?** Swap the shop for another one nearby. You also get one veto each per book, for a new challenge.
- **One PIN for the two of you.** Type the same six digits once on every phone, tablet or computer, and your books, notes and photos are all there. Changes reach other open devices within about 20 seconds.
- **Both of you can write at once.** If you fill in the same date on two devices, both halves are kept.
- **Offline:** once opened, the app and your books work without a signal. Changes are sent when you're back online. Making a new book needs a connection.
- **Nothing is ever erased.** A deleted book can be brought back from the "Us" page, and the app has no permission to delete anything from the database.

## Where your data lives

In a [Supabase](https://supabase.com) database shared with other projects, in tables that all start with `two_sugars_`. [`database/two_sugars.sql`](database/two_sugars.sql) creates them. The key in [`js/config.js`](js/config.js) is meant to be public and opens none of these tables without the PIN.

- `two_sugars_books` holds one row per book, plus your names. `two_sugars_photos` holds the pictures. `two_sugars_history` keeps earlier versions, in case something needs undoing by hand in the Supabase dashboard.
- Ten wrong PINs in an hour stop anyone new from getting in until the hour is up. Devices that are already in keep working.
- **Forgot the PIN?** Any device that's still in can choose a new one on the "Us" page. If none is, run `delete from public.two_sugars_pin;` in the Supabase SQL editor and choose a new one in the app. No books are lost.
- For a copy of your own, use "Save a backup" on the "Us" page once or twice a year.

## Add your own challenges

Every challenge is one line in [`js/challenges.js`](js/challenges.js). Copy a line, give it a new `id`, and it can appear in your next book. Don't remove or rename the `id` of an existing one, because finished pages refer to it.

## Run it on your computer

Needs [Node.js](https://nodejs.org). There is nothing to install or build.

```
npm start    # http://localhost:4173
npm test
```

The database tests are skipped unless a local Supabase with these tables is running. See the top of [`tests/database.test.mjs`](tests/database.test.mjs).

Every push to `main` publishes to GitHub Pages.
