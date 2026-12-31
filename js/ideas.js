// Things to try at a coffee shop or an ice cream shop, if you feel like it. {a} and {b} become your names;
// who gets which part varies from shop to shop. Add your own: copy a line and change the words.
// Kinds: talk, play, roam, make, treat. The words in quotes after the text, if any, are something to bring.
// Every idea is used on both sides. If it mentions coffee, scoops('Title', 'Text') says it for ice cream.

export const MOODS = {
  talk: 'Talk',
  play: 'Play',
  roam: 'Wander',
  make: 'Make',
  treat: 'Treat',
};

const i = (mood, title, text, ...more) => ({ mood, title, text, bring: more.find((x) => typeof x === 'string') || '', scoops: more.find((x) => x.title) || null });
const scoops = (title, text) => ({ title, text });

export const IDEAS = [
  i('talk', 'First date, take two', 'Arrive five minutes apart. {a} is already at a table; {b} walks in. You have never met. Stay strangers until your cups are half empty.',
    scoops('First date, take two', 'Arrive five minutes apart. {a} is already in line; {b} walks up. You have never met. Stay strangers until you get down to the cone.')),
  i('talk', 'The unasked question', 'Each of you writes down one question you have never asked the other. Swap papers, then answer properly.', 'a pen'),
  i('talk', 'Good thing, hard thing', 'Take turns sharing the best and the hardest part of your month. Whoever is listening only asks questions until the story is finished.'),
  i('talk', 'Five years on a napkin', 'Without peeking, each draw your life together five years from now. Swap napkins and find three things that match.', 'two pens'),
  i('talk', 'Phones in the middle', 'Stack your phones face down on the table. The first person to reach for theirs buys the pastries.',
    scoops('Phones in the middle', 'Stack your phones face down on the table. The first person to reach for theirs buys the ice cream.')),
  i('talk', 'The soundtrack so far', 'Pick three songs each that tell the story of the two of you. Share one pair of headphones and explain your choices.', 'headphones'),
  i('talk', 'I noticed that', 'Each write a short thank-you note for something small the other did this month and probably thinks you missed. Read them out loud.', 'a pen'),
  i('talk', 'The origin story', 'Tell the story of how you met, one sentence each, taking turns. To dispute a fact, you must raise a spoon.'),
  i('talk', 'Would you rather, house rules', 'Each invent five would-you-rathers about your real life: chores, in-laws, future dogs. No dodging the question.'),
  i('talk', 'Small dreams only', 'List ten things you want to do together that cost very little and take less than a day. Put a date on one of them before you leave.', 'a pen'),
  i('talk', 'Where you used to sit', 'Describe a café, bakery or kitchen you loved as a kid. Who took you there? What did it smell like? What did you always order?',
    scoops('The flavor you grew up on', 'Describe the ice cream you waited for as a kid: the truck, the parlor, the tub in the freezer. Who took you? What did you always order?')),
  i('talk', 'Advice column', 'Each bring one small, real problem. The other replies out loud as a very confident newspaper advice columnist, then as themselves.'),
  i('talk', 'A year ago this month', 'Scroll back to the photos you took a year ago. Each pick one and tell the part that happened outside the frame.'),
  i('talk', 'Two truths and a latte', 'Two truths and a lie each, all from before you met. A wrong guess costs you the first bite of your pastry.',
    scoops('Two truths and a sundae', 'Two truths and a lie each, all from before you met. A wrong guess costs you a bite of whatever you ordered.')),

  i('play', 'Order for each other', '{a} orders for {b}, and {b} orders for {a}. No hints allowed.'),
  i('play', 'Blind sip', 'Get two different coffees. Eyes closed, take turns guessing which is which, then review them both like a pompous wine critic.',
    scoops('Blind taste', 'Get two different flavors. Eyes closed, take turns guessing which is which, then review them both like a pompous food critic.')),
  i('play', 'Barista’s pick', 'Ask the barista what they would make for themselves right now. Order two of those, whatever they are.',
    scoops('Scooper’s pick', 'Ask the person behind the counter what they would scoop for themselves right now. Order two of those, whatever they are.')),
  i('play', 'Tabletop hockey', 'Three coins, two goals made of fingers, first to five. The loser narrates the walk back like a nature documentary.', 'three coins'),
  i('play', 'Backstories', 'Quietly pick someone across the room and build their life story, one kind detail each. Give them a wonderful secret.'),
  i('play', 'Alter egos', 'Give the barista the names of your alter egos. Stay in character, jobs and all, until you have finished your drinks.',
    scoops('Alter egos', 'Walk in as your alter egos, and introduce yourselves to each other in line. Stay in character, jobs and all, until the ice cream is gone.')),
  i('play', 'Twenty questions, one room', 'Pick something you can see from your table. Your partner gets twenty yes-or-no questions. Best of three.'),
  i('play', 'The yes hour', '{a} plans the first hour and {b} says yes to everything within reason and budget. Then swap for the second hour.'),
  i('play', 'Rate everything', 'Score the chairs, the cups, the music, the door and the view out of ten. See if you can agree on every number.', 'a pen'),
  i('play', 'Pastry draft', 'Take turns drafting from the pastry case like you are picking a team. Argue your strategy, then buy both first-round picks.',
    scoops('Flavor draft', 'Take turns drafting flavors from the case like you are picking a team. Argue your strategy, then order both first-round picks.')),
  i('play', 'A to Z', 'Find something in the room for every letter of the alphabet, in order, taking turns. See how far you get before the cups are empty.',
    scoops('A to Z', 'Find something you can see for every letter of the alphabet, in order, taking turns. See how far you get before the ice cream melts.')),
  i('play', 'The silent order', 'No talking to each other from the front door until the first sip. Decide on drinks, food and a table using only mime.',
    scoops('The silent order', 'No talking to each other from the front door until the first lick. Decide on flavors, toppings and a seat using only mime.')),
  i('play', 'Rock, paper, scone', 'Rock-paper-scissors decides everything today: who pays, who picks the table, and who gets the bigger half.',
    scoops('Rock, paper, scoops', 'Rock-paper-scissors decides everything today: who pays, who picks the bench, and who gets the last bite.')),
  i('play', 'Secret missions', 'Each write the other one harmless mission, such as “learn the barista’s favorite film”. Swap, and finish before you leave.', 'a pen',
    scoops('Secret missions', 'Each write the other one harmless mission, such as “learn the scooper’s favorite film”. Swap, and finish before you leave.')),
  i('play', 'Closest guess wins', 'Before you order, each guess the total to the cent. The closest guess picks where you go next.'),
  i('play', 'Best of three', 'Bring a deck of cards or a small game and play best of three. The winner chooses which coffee shop you try next.', 'a deck of cards',
    scoops('Best of three', 'Bring a deck of cards or a small game and play best of three. The winner chooses which ice cream shop you try next.')),

  i('roam', 'The coin-flip walk', 'Get your coffee to go. At every corner, flip a coin: heads you go right, tails you go left. See where twenty minutes takes you.', 'a coin',
    scoops('The coin-flip walk', 'Get your cones to go. At every corner, flip a coin: heads you go right, tails you go left. See where twenty minutes takes you.')),
  i('roam', 'Three-block museum', 'Walk three blocks together. Each photograph three things the other walked straight past, then compare galleries.'),
  i('roam', 'Where do you go?', 'Ask someone who works here where they like to go on a day off. Go there next, or put it on the calendar if it is far.'),
  i('roam', 'A thousand imaginary dollars', 'You each have $1,000 of pretend money to spend on the other in the nearest shop windows. Present your purchases with feeling.'),
  i('roam', 'The bookshop detour', 'Find the nearest bookshop, thrift shop or little free library. Choose one inexpensive book for each other and write inside the cover.', 'a pen'),
  i('roam', 'Postcard from here', 'Find or draw a postcard and write it to the two of you, one year from now. Post it home or hide it somewhere at home.', 'a pen'),
  i('roam', 'Golden hour', 'Go in the last hour of daylight. Take your drinks to go and find the best view within a ten-minute walk.',
    scoops('Golden hour', 'Go in the last hour of daylight. Take your cones to go and find the best view within a ten-minute walk.')),
  i('roam', 'Look up', 'Walk two blocks looking only above the shopfronts, carefully. Pick the window you would live behind and describe your life up there.'),
  i('roam', 'The bench test', 'Take your drinks to go. Try three different benches, score each one, and finish your coffee on the winner.',
    scoops('The bench test', 'Take your cones to go. Try three different benches, score each one, and finish on the winner. You will need to be quick.')),
  i('roam', 'The odd errand', 'Go into a nearby shop you have never had a reason to visit. Each buy the other one small, strange, useful thing.'),
  i('roam', 'Dog census', 'Sit by the window or outside and count every dog. Ask to say hello to at least one, then agree on Dog of the Day.'),
  i('roam', 'First ones in', 'Be there within half an hour of opening. Watch the neighborhood wake up, then walk one block you have never walked.',
    scoops('First ones in', 'Be there when the doors open and get the first two scoops of the day. Then walk one block you have never walked.')),

  i('make', 'Napkin portraits', 'Draw each other in two minutes without looking at the paper. Sign them, date them and keep them.', 'two pens'),
  i('make', 'Six words', 'Write the story of your relationship in exactly six words. Do three versions each: funny, honest and romantic.', 'a pen'),
  i('make', 'The house blend', 'Invent a coffee named after the two of you. Agree on the name, the tasting notes and what goes on the label.', 'a pen',
    scoops('The house flavor', 'Invent an ice cream flavor named after the two of you. Agree on the name, what gets swirled in and what goes on the lid.')),
  i('make', 'A café of our own', 'Plan the café you would open together: its name, one odd house rule, a three-item menu, and who has to work mornings.', 'a pen',
    scoops('A parlor of our own', 'Plan the ice cream parlor you would open together: its name, one odd house rule, three flavors, and who has to wash the scoops.')),
  i('make', 'One poem, two pens', 'Write a poem by taking turns, one line each. Fold the paper so you only ever see the line before yours. Perform it quietly.', 'two pens'),
  i('make', 'Album cover', 'Take a photo that looks like the cover of your band’s first record. Name the band, the album and the hit single.'),
  i('make', 'Start a tradition', 'Invent a pose and take a photo in it. From now on, you take that same photo at every coffee shop in this book.',
    scoops('Start a tradition', 'Invent a pose and take a photo in it. From now on, you take that same photo at every ice cream shop in this book.')),
  i('make', 'A map of us', 'From memory, draw the neighborhood where you two began. Mark three places only you would know matter.', 'a pen'),
  i('make', 'Foam fortunes', 'Order something with foam. Study your partner’s cup and tell their fortune for the next month in great detail.',
    scoops('Sprinkle fortunes', 'Order something with sprinkles. Study how they landed on your partner’s scoop and tell their fortune for the next month in great detail.')),
  i('make', 'Receipt time capsule', 'Write one prediction each on the back of the receipt. Seal it up, write an opening date on it, and hide it at home.', 'a pen and an envelope'),
  i('make', 'The house rules', 'Write five rules for your household that would make no sense to anyone else. Hang them on the fridge tonight.', 'a pen'),
  i('make', 'Based on a true story', 'Pitch the film of your relationship: the title, who plays you both, the opening scene, and the tagline on the poster.'),

  i('treat', 'Never have we ever ordered', 'Each order something from the menu you have never tried anywhere. Trade cups at the halfway point.',
    scoops('Never have we ever ordered', 'Each order a flavor you have never tried anywhere. Trade at the halfway point.')),
  i('treat', 'Split everything', 'One drink, one pastry, two spoons. The person who cuts it in half does not get to choose which half.',
    scoops('Split everything', 'One sundae, two spoons. The person who draws the line down the middle does not get to choose which half.')),
  i('treat', 'Dessert first', 'Order the sweetest thing they have and finish it before a single sip of coffee. Rank it against your all-time top three.',
    scoops('Dessert before dinner', 'Go before you have eaten dinner, and have the ice cream first. Rank it against your all-time top three.')),
  i('treat', 'Pay it forward', 'Pay for the next customer’s coffee and find a seat before they find out. Do not get caught watching.',
    scoops('Pay it forward', 'Pay for the next customer’s cone and find a seat before they find out. Do not get caught watching.')),
  i('treat', 'Take some home', 'Choose a bag of beans together. Brew it next Sunday and decide who made it better, you or them.',
    scoops('Take some home', 'If they sell it by the pint, choose one together. Eat it next Sunday straight from the tub and decide if it was better here.')),
  i('treat', 'Wildly overdressed', 'Dress as though this is the finest restaurant in town. Pull out chairs. Toast with your mugs. Offer no explanation.',
    scoops('Wildly overdressed', 'Dress as though this is the finest restaurant in town. Pull out chairs. Toast with your cones. Offer no explanation.')),
  i('treat', 'The last hour', 'Go in the last hour before closing. Order something warm without caffeine and talk about the best part of the day.',
    scoops('The last hour', 'Go in the last hour before closing. Order whatever they recommend for a nightcap and talk about the best part of the day.')),
  i('treat', 'The tiny feast', 'Set a small budget before you walk in. Build the best possible spread for two without going over it.'),
  i('treat', 'The compliment tab', 'Every sip costs one honest compliment to the person across from you. No repeats, and “nice shirt” only works once.',
    scoops('The compliment tab', 'Every bite costs one honest compliment to the person across from you. No repeats, and “nice shirt” only works once.')),
  i('treat', 'A glowing review', 'If they earn it, write this shop a genuinely lovely review together. Name the thing you would come back for.'),
];

/** The same shop starts with the same idea on both your phones. `turn` moves on to the next one. */
export function ideaFor(shopId, names, turn = 0, side = 'sugars') {
  let seed = 7;
  for (const ch of shopId) seed = (seed * 31 + ch.charCodeAt(0)) % 1000003;
  // Every fifth part of the list, so one kind of idea doesn't come up again and again.
  const n = IDEAS.length;
  let step = Math.floor(n / 5) + 1;
  while (gcd(n, step) > 1) step++; // so every idea gets its turn
  const { mood, title, text, bring, scoops } = IDEAS[(seed + turn * step) % n];
  const idea = { mood, title, text, bring, ...(side === 'scoops' && scoops) };
  const [a, b] = seed % 2 ? names : [names[1], names[0]];
  return { ...idea, text: idea.text.replaceAll('{a}', a).replaceAll('{b}', b) };
}
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
