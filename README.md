# Two Sugars

**Vacation coffee time.**

A book for two of the coffee shops around you: find them, try them, and keep what you loved.

Make a book for home, a new city or a single neighborhood. Choose the spot on a map and how far you'll go, on foot or by car, and the book fills with the coffee shops there, closest first. Each shop has directions, up to five beans from each of you, and your visits: the date, photos, what you had and what you enjoyed. If you'd like something to do while you're there, scratch off an idea. It's always optional.

**Open it:** https://2sugars.benborne.net/

## What Two Sugars offers

Two Sugars is the app, and coffee is what it's for. It can also find other things, each with its own name, colors, drawings and date ideas:

| | For | Rated in | Address |
|---|---|---|---|
| **Two Sugars** | Coffee shops | Beans | https://2sugars.benborne.net/ |
| **Two Scoops** | Ice cream shops | Cones | https://2sugars.benborne.net/#/scoops |
| **Two Slices** | Pizza places | Slices | https://2sugars.benborne.net/#/slices |
| **Two Patties** | Burger places | Burgers | https://2sugars.benborne.net/#/patties |

It's all one app: one shelf, one PIN, and a switch at the top. Each side has its own books, ratings and totals, so a place that sells both coffee and ice cream can have some beans and some cones. Every page and feature is shared, so **a change to one is a change to all**.

### Add another side

Only five things differ from side to side. To add one, give each of them an entry with the same parts as the others:

1. The words: `SIDES` in [`js/sides.js`](js/sides.js). The key you choose, such as `slices`, goes in the address and at the start of its books' ids.
2. What to look for: `SEARCH` in [`js/places.js`](js/places.js).
3. The drawings: `COVERS`, `ART`, `SCENE` and `SHAPES` in [`js/art.js`](js/art.js).
4. The colors: the top of [`css/style.css`](css/style.css), with `--foil` for the scratch-off foil, and the rating marks under "What you rate with".
5. The ideas: any in [`js/ideas.js`](js/ideas.js) that don't fit need new words.

Nothing changes in the database. `npm test` says what's missing.

## How it works

- **Shops** come from two free, open maps at once, because each knows places the other doesn't: [OpenStreetMap](https://www.openstreetmap.org/copyright), through Overpass, and [Overture Maps](https://overturemaps.org). No API key or account is needed. If one doesn't answer, the book says some shops may be missing and offers to look again.
- **Only shops that seem to be open.** Both maps also list places that closed years ago, so a shop needs recent proof before it goes on your list. See "How we tell a shop is open" below.
- **Books keep themselves up to date.** When you open a book that hasn't been checked for a month, it looks again: shops without proof leave the list, and new ones join. A shop you've visited, rated or added yourself always stays.
- **You have the last word.** "Closed for good" takes a shop out of all your books on every side, and "It's open" puts it back. The maps can't overrule either one. These marks stay on your own shelf, so other couples don't see them.
- **Finding a shop that isn't listed.** "Find a shop" also looks through the shops that were left out or marked closed. If the shop isn't there either, add it by name with its address or your location. Once the maps have it, your entry picks up its hours and website, and it isn't listed twice.
- **Small towns.** If none of the shops found can be confirmed, you can still make the book, with those shops in its left-out list to pick from.
- **Your exact spot.** "Use where we are now" waits a few seconds for GPS to settle and shows how accurate it is. You can drag the pin if it's off.
- **The closest 100 shops** go in a new book. "Look for more shops" adds the next ones, and you can add one yourself. Chains are left out unless you show them.
- **Books can overlap.** A shop in two books shows the same beans and visits in both.
- **One shelf for the two of you.** Sign in once on every phone, tablet or computer with your shelf's name and six-digit PIN, and your books, beans, notes and photos are all there. Changes reach other open devices within about 20 seconds.
- **Other couples have their own.** Each shelf is private to the couple it belongs to. New ones are by invitation.
- **Both of you can write at once.** If you fill in the same visit on two devices, both halves are kept.
- **Offline:** once opened, the app and your books work without a signal. Changes are sent when you're back online. Maps and making a new book need a connection.
- **Books are never erased.** A deleted book can be brought back from the "Us" page, and the app has no permission to delete anything from the database.

## How we tell a shop is open

The rule is in `sift` in [`js/places.js`](js/places.js). A shop goes on the list if either map has recent proof, and neither says it closed:

- **OpenStreetMap:** someone confirmed it in the last two years (`check_date`), or edited its listing. Edits don't count if the same person updated eight or more shops that day, because that's a tidy-up, not a visit.
- **Overture Maps:** it's marked open, and it comes from Meta with a confidence of 0.95 or more, or from AllThePlaces. Overture's other sources, such as Foursquare and BrightQuery, often list long-gone shops as open, so they don't count. Overture's confidence is about whether a place exists, not whether it's still open.
- **One shop per address,** unless there's solid proof of each, as in a food hall.
- **Outside the US,** Overture often doesn't say what's open: about half the time in much of Europe, and hardly ever in Canada, Mexico, Japan, Australia or Portugal. Where that's so, Meta's listings with a confidence of 0.99 or more count as some proof, which a newer shop at the same address can outweigh. In central Lisbon that doubles the lists. They're less certain than in the US.
- **The maps can disagree about what a place is.** If OpenStreetMap has a pizza place that Overture calls an Italian restaurant, Overture's listing can still show that it's open or closed.

The rest are kept in the book, off the list, so you can search for them. In December 2026 we tried this on central Denver, Austin and Des Moines with 16 shops that had been reported closed: 15 came off the list. Of 25 shops that guides described as open, 4 were left out too, so it's a trade-off. For pizza and burgers, 13 of 17 places reported closed stayed off the list, and 4 of 20 open ones were left out, one of them because a map mistook it for a chain. No free source gets this fully right, which is why every shop has a "Check on Google Maps" link.

## Inviting other couples

The host is the couple who run this copy of the app. Only the host sees "Other couples" on the "Us" page.

- **Requests:** anyone can ask for an invite from the welcome page. The host gets an email, then approves or declines on the "Us" page. Approving emails them their link. Requests are private to the host and are deleted once answered, or after 60 days. There can be one open request per address and 20 new ones a day.
- **Invite a couple** makes a link that works once, for 30 days. They fill in their names, a shelf name and a PIN, and they're in. No email is needed.
- **Forgot PIN:** any device that's still in can choose a new PIN on the "Us" page. If none is, the host taps "Forgot PIN" next to that couple and sends them the link it makes.
- **Photos** are what fill the space. Each couple can keep 100 and the host 500, and all shelves together stop at 300 MB, so the other apps in the same project always have room. To give one couple more: `update public.two_sugars_shelves set photos_allowed = 200 where name = 'sam-and-alex';`
- **Removing a couple** for good, with everything on their shelf: `delete from public.two_sugars_shelves where name = 'sam-and-alex';` This can't be undone.

Anyone without an invite can still try the app, but their books stay on the one device.

## Where your data lives

In a [Supabase](https://supabase.com) database shared with other projects, in tables that all start with `two_sugars_`. [`database/two_sugars.sql`](database/two_sugars.sql) creates them, and explains how to make the first shelf. The key in [`js/config.js`](js/config.js) is meant to be public and opens none of these tables without a shelf's name and PIN.

- `two_sugars_shelves` holds one row per couple, with the PIN scrambled. `two_sugars_books` holds one row per book, plus each couple's names. `two_sugars_photos` holds the pictures. `two_sugars_history` keeps the last 30 versions of each book, in case something needs undoing by hand in the Supabase dashboard.
- The database decides which shelf a device may see from the key it got when it signed in, so one couple can't ask for another's. Whoever looks after the database can see everything in it.
- Ten wrong PINs in an hour stop anyone new from getting in to that shelf until the hour is up. Devices that are already in keep working.
- Two emails are sent, both by [`supabase/functions/two-sugars`](supabase/functions/two-sugars/index.ts) through [Resend](https://resend.com): the request to the host, and the invite to whoever asked. The top of that file lists its settings.
- For a copy of your own, use "Save a backup" on the "Us" page once or twice a year.

## Ideas to scratch off

Every shop's page has an idea for the two of you, under scratch-off foil. Scratch it, tap “Just show the idea”, or leave it. What you've scratched off stays uncovered on both your phones, and “Another idea” brings a new one under new foil. A finger moving up or down over the foil scrolls the page, and sideways scratches it: see [`js/scratch.js`](js/scratch.js).

### Add your own

Every idea is one line in [`js/ideas.js`](js/ideas.js). Copy a line and change the words. Every side uses every idea. If yours mentions coffee, say it again for the others with `scoops('Title', 'Text')`, `slices(…)` and `patties(…)`, or `meal(…)` for pizza and burgers together, as the ones there do.

## Run it on your computer

Needs [Node.js](https://nodejs.org). There is nothing to install or build.

```
npm start    # http://localhost:4173
npm test
```

The database tests are skipped unless a local Supabase with these tables is running. See the top of [`tests/database.test.mjs`](tests/database.test.mjs).

Every push to `main` publishes to GitHub Pages.
