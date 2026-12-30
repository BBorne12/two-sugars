# Two Sugars

A scratch-off book of coffee dates for two, made from the coffee shops around you.

Pick a place, at home or on a trip, and the app builds a book of 6, 12 or 24 sealed pages. Each page hides a real coffee shop and a challenge to do there. You see only a few hints: the mood, how long it takes, what it costs and how far away it is. Scratch the foil together, go, then come back and fill in the page with a photo, your ratings and what you want to remember.

**Open it:** https://bborne12.github.io/two-sugars/

## How it works

- **Coffee shops** come from [OpenStreetMap](https://www.openstreetmap.org/copyright), through the free Overpass and Photon services. No API key or account is needed. Big chains and tea or boba shops are filtered out.
- **Closed or can't go?** Swap the shop for another one nearby. You also get one veto each per book, for a new challenge.
- **Your books stay on your device.** There is no server. Photos never leave the phone they were added on, unless you save a backup file.
- **Two phones:** use "Share this book" to send the whole book as a link. Opening a newer link adds the other person's ratings and notes to yours.
- **Offline:** once opened, the app and your books work without a signal. Making a new book needs a connection.

On an iPhone, add the app to your home screen (Share, then Add to Home Screen) so the browser doesn't clear your books. The home screen app keeps its own copy, so open shared links from its "Us" page.

## Add your own challenges

Every challenge is one line in [`js/challenges.js`](js/challenges.js). Copy a line, give it a new `id`, and it can appear in your next book. Don't remove or rename the `id` of an existing one, because finished pages refer to it.

## Run it on your computer

Needs [Node.js](https://nodejs.org). There is nothing to install or build.

```
npm start    # http://localhost:4173
npm test
```

Every push to `main` publishes to GitHub Pages.
