// The dates. {a} and {b} become your names; who gets which part is random per page.
// Add your own: copy a line, give it a new id, and it joins every new book.
// mood: talk, play, roam, make, treat.  extra: true if it costs more than two drinks.

export const MOODS = {
  talk: 'Talk',
  play: 'Play',
  roam: 'Wander',
  make: 'Make',
  treat: 'Treat',
};

const c = (id, mood, mins, title, text, opts = {}) => ({ id, mood, mins, title, text, extra: false, bring: '', ...opts });

export const CHALLENGES = [
  c('first-date', 'talk', 60, 'First date, take two', 'Arrive five minutes apart. {a} is already at a table; {b} walks in. You have never met. Stay strangers until your cups are half empty.'),
  c('unasked', 'talk', 45, 'The unasked question', 'Each of you writes down one question you have never asked the other. Swap papers, then answer properly.', { bring: 'a pen' }),
  c('good-hard', 'talk', 45, 'Good thing, hard thing', 'Take turns sharing the best and the hardest part of your month. Whoever is listening can only ask questions until the story is finished.'),
  c('five-years', 'talk', 45, 'Five years on a napkin', 'Without peeking, each draw your life together five years from now. Swap napkins and find three things that match.', { bring: 'two pens' }),
  c('phone-stack', 'talk', 60, 'Phones in the middle', 'Stack your phones face down on the table. The first person to reach for theirs buys the pastries.'),
  c('soundtrack', 'talk', 45, 'The soundtrack so far', 'Pick three songs each that tell the story of the two of you. Share one pair of headphones and explain your choices.', { bring: 'headphones' }),
  c('noticed', 'talk', 30, 'I noticed that', 'Each write a short thank-you note for something small the other did this month and probably thinks you missed. Read them out loud.', { bring: 'a pen' }),
  c('origin-story', 'talk', 45, 'The origin story', 'Tell the story of how you met, one sentence each, taking turns. To dispute a fact, you must raise a spoon.'),
  c('rather', 'talk', 45, 'Would you rather, house rules', 'Each invent five would-you-rathers about your real life: chores, in-laws, future dogs. No dodging the question.'),
  c('small-dreams', 'talk', 45, 'Small dreams only', 'List ten things you want to do together that cost very little and take less than a day. Put a date on one of them before you leave.', { bring: 'a pen' }),
  c('kid-table', 'talk', 45, 'Where you used to sit', 'Describe a café, bakery or kitchen you loved as a kid. Who took you there? What did it smell like? What did you always order?'),
  c('advice', 'talk', 45, 'Advice column', 'Each bring one small, real problem. The other replies out loud as a very confident newspaper advice columnist, then as themselves.'),
  c('year-ago', 'talk', 45, 'A year ago this month', 'Scroll back to the photos you took a year ago. Each pick one and tell the part that happened outside the frame.'),
  c('two-truths', 'talk', 45, 'Two truths and a latte', 'Two truths and a lie each, all from before you met. A wrong guess costs you the first bite of your pastry.'),

  c('order-for', 'play', 45, 'Order for each other', '{a} orders for {b}, and {b} orders for {a}. No hints and no vetoes. You have to drink at least half.'),
  c('blind-sip', 'play', 30, 'Blind sip', 'Get two different coffees. Eyes closed, take turns guessing which is which, then review them both like a pompous wine critic.'),
  c('baristas-pick', 'play', 45, 'Barista’s pick', 'Ask the barista what they would make for themselves right now. Order two of those, whatever they are.'),
  c('coin-hockey', 'play', 45, 'Tabletop hockey', 'Three coins, two goals made of fingers, first to five. The loser narrates the walk back like a nature documentary.', { bring: 'three coins' }),
  c('backstory', 'play', 45, 'Backstories', 'Quietly pick someone across the room and build their life story, one kind detail each. Give them a wonderful secret.'),
  c('alter-egos', 'play', 60, 'Alter egos', 'Give the barista the names of your alter egos. Stay in character, jobs and all, until you have finished your drinks.'),
  c('twenty-q', 'play', 30, 'Twenty questions, one room', 'Pick something you can see from your table. Your partner gets twenty yes-or-no questions. Best of three.'),
  c('yes-hour', 'play', 120, 'The yes hour', '{a} plans the first hour and {b} says yes to everything within reason and budget. Then swap for the second hour.', { extra: true }),
  c('rate-it-all', 'play', 45, 'Rate everything', 'Score the chairs, the cups, the music, the door and the view out of ten. You must agree on every number.', { bring: 'a pen' }),
  c('pastry-draft', 'play', 45, 'Pastry draft', 'Take turns drafting from the pastry case like you are picking a team. Argue your strategy, then buy both first-round picks.', { extra: true }),
  c('a-to-z', 'play', 45, 'A to Z', 'Find something in the room for every letter of the alphabet, in order, taking turns. See how far you get before the cups are empty.'),
  c('silent-order', 'play', 45, 'The silent order', 'No talking to each other from the front door until the first sip. Decide on drinks, food and a table using only mime.'),
  c('rock-paper', 'play', 45, 'Rock, paper, scone', 'Rock-paper-scissors decides everything today: who pays, who picks the table, and who gets the bigger half.', { extra: true }),
  c('secret-mission', 'play', 60, 'Secret missions', 'Each write the other one harmless mission, such as “learn the barista’s favorite film”. Swap, and finish before you leave.', { bring: 'a pen' }),
  c('closest-guess', 'play', 30, 'Closest guess wins', 'Before you order, each guess the total to the cent. The closest guess picks where you go next.'),
  c('card-sharks', 'play', 75, 'Best of three', 'Bring a deck of cards or a small game and play best of three. The winner chooses which page you open next.', { bring: 'a deck of cards' }),

  c('coin-walk', 'roam', 60, 'The coin-flip walk', 'Get your coffee to go. At every corner, flip a coin: heads you go right, tails you go left. Keep going for twenty minutes.', { bring: 'a coin' }),
  c('three-blocks', 'roam', 60, 'Three-block museum', 'Walk three blocks together. Each photograph three things the other walked straight past, then compare galleries.'),
  c('day-off', 'roam', 120, 'Where do you go?', 'Ask someone who works here where they like to go on a day off. Go there next, or put it on the calendar if it is far.', { extra: true }),
  c('imaginary-money', 'roam', 60, 'A thousand imaginary dollars', 'You each have $1,000 of pretend money to spend on the other in the nearest shop windows. Present your purchases with feeling.'),
  c('book-swap', 'roam', 90, 'The bookshop detour', 'Find the nearest bookshop, thrift shop or little free library. Choose one inexpensive book for each other and write inside the cover.', { extra: true, bring: 'a pen' }),
  c('postcard', 'roam', 60, 'Postcard from here', 'Find or draw a postcard and write it to the two of you, one year from now. Post it home or hide it somewhere at home.', { extra: true, bring: 'a pen' }),
  c('golden-hour', 'roam', 60, 'Golden hour', 'Go in the last hour of daylight. Take your drinks to go and find the best view within a ten-minute walk.'),
  c('look-up', 'roam', 45, 'Look up', 'Walk two blocks looking only above the shopfronts, carefully. Pick the window you would live behind and describe your life up there.'),
  c('bench-test', 'roam', 60, 'The bench test', 'Take your drinks to go. Try three different benches, score each one, and finish your coffee on the winner.'),
  c('odd-errand', 'roam', 75, 'The odd errand', 'Go into a nearby shop you have never had a reason to visit. Each buy the other one small, strange, useful thing.', { extra: true }),
  c('dog-census', 'roam', 45, 'Dog census', 'Sit by the window or outside and count every dog. Ask to say hello to at least one, then agree on Dog of the Day.'),
  c('first-in', 'roam', 60, 'First ones in', 'Be there within half an hour of opening. Watch the neighborhood wake up, then walk one block you have never walked.'),

  c('portraits', 'make', 30, 'Napkin portraits', 'Draw each other in two minutes without looking at the paper. Sign them, date them and keep them.', { bring: 'two pens' }),
  c('six-words', 'make', 45, 'Six words', 'Write the story of your relationship in exactly six words. Do three versions each: funny, honest and romantic.', { bring: 'a pen' }),
  c('house-blend', 'make', 45, 'The house blend', 'Invent a coffee named after the two of you. Agree on the name, the tasting notes and what goes on the label.', { bring: 'a pen' }),
  c('our-cafe', 'make', 60, 'A café of our own', 'Plan the café you would open together: its name, one odd house rule, a three-item menu, and who has to work mornings.', { bring: 'a pen' }),
  c('two-pens', 'make', 45, 'One poem, two pens', 'Write a poem by taking turns, one line each. Fold the paper so you only ever see the line before yours. Perform it quietly.', { bring: 'two pens' }),
  c('album-cover', 'make', 45, 'Album cover', 'Take a photo that looks like the cover of your band’s first record. Name the band, the album and the hit single.'),
  c('same-pose', 'make', 30, 'Start a tradition', 'Invent a pose and take a photo in it. From now on, you take that same photo at every coffee shop in this book.'),
  c('map-of-us', 'make', 45, 'A map of us', 'From memory, draw the neighborhood where you two began. Mark three places only you would know matter.', { bring: 'a pen' }),
  c('foam-fortune', 'make', 30, 'Foam fortunes', 'Order something with foam. Study your partner’s cup and tell their fortune for the next month in great detail.'),
  c('time-capsule', 'make', 45, 'Receipt time capsule', 'Write one prediction each on the back of the receipt. Seal it up, write an opening date on it, and hide it at home.', { bring: 'a pen and an envelope' }),
  c('rulebook', 'make', 45, 'The house rules', 'Write five rules for your household that would make no sense to anyone else. Hang them on the fridge tonight.', { bring: 'a pen' }),
  c('movie-pitch', 'make', 45, 'Based on a true story', 'Pitch the film of your relationship: the title, who plays you both, the opening scene, and the tagline on the poster.'),

  c('never-ordered', 'treat', 45, 'Never have we ever ordered', 'Each order something from the menu you have never tried anywhere. Trade cups at the halfway point.'),
  c('split-it', 'treat', 45, 'Split everything', 'One drink, one pastry, two spoons. The person who cuts it in half does not get to choose which half.', { extra: true }),
  c('dessert-first', 'treat', 45, 'Dessert first', 'Order the sweetest thing they have and finish it before a single sip of coffee. Rank it against your all-time top three.', { extra: true }),
  c('pay-it-on', 'treat', 30, 'Pay it forward', 'Pay for the next customer’s coffee and find a seat before they find out. Do not get caught watching.', { extra: true }),
  c('beans-home', 'treat', 45, 'Take some home', 'Choose a bag of beans together. Brew it next Sunday and decide who made it better, you or them.', { extra: true }),
  c('overdressed', 'treat', 60, 'Wildly overdressed', 'Dress as though this is the finest restaurant in town. Pull out chairs. Toast with your mugs. Offer no explanation.'),
  c('last-hour', 'treat', 45, 'The last hour', 'Go in the last hour before closing. Order something warm without caffeine and talk about the best part of the day.'),
  c('tiny-feast', 'treat', 45, 'The tiny feast', 'Set a small budget before you walk in. Build the best possible spread for two without going over it.', { extra: true }),
  c('compliment-tab', 'treat', 30, 'The compliment tab', 'Every sip costs one honest compliment to the person across from you. No repeats, and “nice shirt” only works once.'),
  c('glowing-review', 'treat', 45, 'A glowing review', 'If they earn it, write this shop a genuinely lovely review together. Name the thing you would come back for.'),
];

export const byId = Object.fromEntries(CHALLENGES.map((x) => [x.id, x]));
