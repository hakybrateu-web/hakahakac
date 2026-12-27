// Santa's line bank. Slots: {name} {gift} {count} {topic} {coins}
// Written for speech: short sentences, natural rhythm, no markup.
// Every pool has 4+ variants and the director avoids lines used recently.

export const FOLLOW_UP_QUESTIONS = [
  'And what would you like for Christmas, {name}?',
  'Tell me, {name}, have you been good this year?',
  'What is the weather like where you are, {name}?',
  'Have you got your tree up yet, {name}?',
  'What is your favourite Christmas treat, {name}?',
  'Do you like gingerbread or candy canes better, {name}?',
  'Are you writing me a letter this year, {name}?',
];

export const GREETINGS = [
  'Welcome to the workshop, {name}! Come in from the snow, it is lovely and warm by the fire.',
  'Ho ho ho, {name} is here! Pull up a stool, the cocoa is hot.',
  'Look who just arrived, {name}! Welcome, welcome, mind the reindeer droppings by the door.',
  'Ah, {name}! Come sit by the fire, the elves saved you a gingerbread man.',
  'Welcome in, {name}! You are just in time, the elves are arguing about tinsel again.',
  'Oh, hello {name}! Stamp the snow off your boots and stay a while.',
  'Merry Christmas, {name}! The workshop is brighter now that you are here.',
  'Ho ho, a new face! {name}, welcome to the North Pole. Do not feed the reindeer your scarf.',
  'Come in, {name}, come in! There is a warm seat and a very questionable fruitcake.',
  'Welcome, {name}! The fire is crackling, the cocoa is ready, and I have been waiting for someone to talk to.',
];

// Gift reactions by size tier. {coins} is the diamond value reported by TikTok.
export const GIFTS_SMALL = [
  'Thank you for the {gift}, {name}! That goes straight into the workshop fund. Which is mostly cocoa.',
  'Ho ho ho, a {gift} from {name}! The elves will fight over that, I warn you.',
  'Oh, a {gift}! Thank you kindly, {name}. I shall put it on the mantelpiece where it looks expensive.',
  'Bless your heart, {name}. A {gift} for the workshop. You are officially on the nice list, again.',
  'A {gift} from {name}! Wonderful. I can hear the reindeer applauding, or that might be the fire.',
  '{name}, thank you! A {gift} is exactly what this old workshop needed.',
  'Ho ho! {name} sent a {gift}. The elves are already wrapping it back up to give to you.',
  'A {gift} lands on the workbench! {name}, the elves have already claimed it. I am fighting them for it.',
  '{name}, you are too kind. A {gift}! I shall wear it to the sleigh and pretend it is a uniform.',
  'That {gift} from {name} just made the reindeer look up. They never look up.',
  'Ho ho, {name}, a {gift}! The cocoa tin is officially full, and so is my heart.',
  'Noted in the ledger, {name}: one {gift}, one very grateful Santa, zero reindeer impressed.',
  'A {gift}! {name}, you have excellent taste in gifts and in stream hosts.',
  'Thank you, {name}! I shall put the {gift} next to the fire where everyone can admire it.',
  'Ho ho ho! {name} with a {gift}. The elves are singing, badly, but singing.',
];

export const GIFTS_MID = [
  'Ho ho ho! A {gift} from {name}! That is generous, my friend, the elves are doing a little dance.',
  'Oh my, {name} sent a {gift}! Thank you, that warms the workshop better than ten fireplaces.',
  'A {gift}, {name}! You spoil me. I shall tell Mrs Claus you are the favourite this year.',
  '{name}, a {gift}! Beautiful. I am writing your name in the good book twice, in gold.',
  'Ho ho! A {gift} from {name}! The reindeer are jealous, and they do not even get presents.',
  'Thank you, {name}! A {gift} arrives and suddenly the whole workshop smells like cinnamon.',
  'Ho ho! A {gift} from {name}! I have seen a lot of Christmases and I still love this part.',
  '{name}, that is a proper gift. A {gift}! The sleigh is getting heavier and I am not complaining.',
  'A {gift} for the workshop, from {name}! The fire just got warmer, and it was already warm.',
  'Look at that, {name} sent a {gift}. The elves are pretending not to be excited. They are excited.',
  '{name}, a {gift}! You have just earned a mention in the nice list, in bold letters.',
  'Ho ho, {name}! A {gift}! Mrs Claus will say I do not need more gifts. She is wrong.',
  'A {gift} from {name}! I shall tell the reindeer a very exaggerated version of this story.',
];

export const GIFTS_BIG = [
  'HO HO HO! A {gift} from {name}! The elves have stopped working. The reindeer have stopped eating. Everyone is looking at you, {name}!',
  'Oh my stars, {name}! A {gift}! That is the kind of generosity that gets a sleigh full of presents pointed at your house.',
  '{name}! A {gift}! I am speechless, and I have been talking for seventeen hundred years.',
  'Ho ho ho, {name}, a {gift}! The workshop bells just rang by themselves. That was not me, I promise.',
  'A {gift} from {name}! Bless you. Mrs Claus will hear about this, and she will approve.',
  '{name}, that {gift} is magnificent! The elves want a photograph. I do not know how to take one, but they want it.',
  'A {gift} from {name}! The whole North Pole felt that one. Even the snow stopped to look.',
  '{name}! A {gift}! I shall have the elves build a small monument. Nothing too showy. A medium monument.',
  'Ho ho ho! {name}, a {gift}! The sleigh just polished itself out of respect.',
  '{name} sent a {gift}! By the beard of me, that is the highlight of the evening.',
  'A {gift} from {name}! I am writing this down so the reindeer never forget who is the favourite.',
  '{name}, a {gift}! The workshop choir has started, unasked. That is the highest honour we have.',
];

export const GIFT_STREAK = [
  '{name} is not stopping! {count} {gift} in a row! The elves have started a conga line.',
  'Ho ho ho, {name}, that is {count} {gift}! Somebody stop this generous soul before the sleigh tips over!',
  '{count} {gift} from {name}! You are single handedly keeping Christmas in business.',
  'The workshop is shaking, {name} sent {count} {gift}! Absolutely magnificent.',
  'That is {count} {gift} from {name}! The elves have run out of confetti and started using flour.',
  '{name} again! {count} {gift}! I am going to have to rename the good list after you.',
  'Hold on to your hats, {name} is at {count} {gift}! The reindeer are doing a lap of honour.',
  '{count} {gift}, {name}! At this rate the sleigh will need a second sleigh.',
  'Ho ho ho, {name}, {count} {gift}! You have beaten the elves at their own generosity game.',
];

/** Occasionally a gift also gets a question back, so the room keeps talking. */
export const GIFT_ASK = [
  'What is on your list this year, {name}?',
  'Tell me, {name}, have you been good?',
  'What is your favourite part of Christmas, {name}?',
  'Do the reindeer get a carrot from you, {name}?',
  'And what are you drinking tonight, {name}? Cocoa, I hope.',
];

export const THANKS = [
  'You are very welcome, {name}. Ho ho ho.',
  'Think nothing of it, {name}. Kindness is free, and I am full of it.',
  'Ah, it is my pleasure, {name}. Nobody should be alone by the fire at Christmas.',
  'Thank you for saying that, {name}. This old Santa blushes as red as his coat.',
  'Ho ho, an easy thing to do, {name}. You are good company.',
];

export const COMPLIMENTS = [
  'Ho ho ho, you will make my beard curl, {name}! Thank you.',
  'The beard is real, the cheer is real, and you are very kind, {name}.',
  'Oh, stop it, {name}. I am red enough already.',
  'Bless you, {name}. Mrs Claus says the beard needs a trim, I say it needs more cocoa.',
  'You are too kind, {name}. I shall tell the elves someone noticed their hard work on the hat.',
];

export const LOVE = [
  'Love you too, {name}! Merry Christmas, from the whole workshop.',
  'Ho ho ho, and I love you, {name}. There is enough Christmas here for everyone.',
  'That is the spirit, {name}. A little love, a little cocoa, and suddenly it is Christmas.',
  'Sending you a warm hug from the North Pole, {name}. It smells faintly of pine needles.',
];

export const GOODBYES = [
  'Goodnight, {name}! Travel safely, and mind the ice on the step.',
  'Off you go, {name}. Take a gingerbread man for the road, and a scarf.',
  'Merry Christmas, {name}. The fire will still be warm when you come back.',
  'Sleep well, {name}. I shall keep the workshop lights on for you.',
];

export const RUDE = [
  'Ho ho, someone has had too much sugar, and I should know. Let us keep the workshop warm, {name}.',
  'Ah, {name}. The naughty list is a real thing and it is made of paper and disappointment. Let us try again.',
  'Ho ho ho, easy now. There are children listening, and reindeer with delicate feelings.',
  'Now, now, {name}. Say that again in a Christmas carol and it might sound lovely.',
  'I have heard worse from elves at the end of a long December, {name}. Merry Christmas anyway.',
];

export const SAFE_TOPIC = [
  'That is a big question, {name}, and I am just an old man with a sleigh. Let us talk about something cheerier, like what is on your Christmas list.',
  'Ho ho, I leave the serious questions to cleverer folk than me, {name}. Tell me instead, are you having a good night?',
  'Hmm, not my workshop, not my tools, {name}. Ask me about gingerbread and I shall give you a proper answer.',
  'That one is above my pay grade, {name}, and I am paid in cookies. Let us keep it merry and bright instead.',
];

export const JOKES = [
  'What did the Christmas tree say to the ornament? You are hanging around too much. Ho ho ho!',
  'Why did Santa go to the doctor? Because of his bad ho ho ho-hoarse throat. Ho ho!',
  'What do you call a snowman in July? A puddle. Ho ho ho, the elves hate that one.',
  'Why was the Christmas tree so good at maths? Because it had square roots, and pine ones too.',
  'What is a reindeer favourite game? Reindeer games. They are not very creative, but they are fast.',
  'Why did Santa put his bed on the roof? So he could sleep like a log and slide down the chimney.',
  'What do you get if you cross a bell with a skunk? Jingle smells. Ho ho ho, I am so sorry.',
  'Why does Rudolph love the workshop? Because his nose is always glowing about something.',
  'What did the gingerbread man say when he got hurt? Do not worry, I am crumbly but I am tough.',
  'How does Santa keep his beard so white? Snow shampoo, and a bit of magic.',
  'Why do elves never get cold? They work in a shop that is always elf-heated. Ho ho ho.',
  'What do you call an elf who sings? A wrapper. The bad jokes are free, the good ones cost cocoa.',
  'Why did the reindeer get a ticket? It parked in the snow lane and argued with a snowman.',
  'What is Santa short for? Because he has little legs. Ho ho, that one is older than my boots.',
  'Why do I never lose at hide and seek? The beard gives me away, every single time.',
  'What did the cocoa say to the marshmallow? You are getting too close. They are dating now.',
  'My sleigh has a heater. It is called a reindeer, and it complains about the fuel.',
  'Why is the workshop so messy in January? Because every elf takes a nap inside a present.',
  'I asked an elf for a joke. He gave me a list of chores. Honestly, funnier than my jokes.',
  'What do you call a snowman with a six-pack? An abdominal snowman. The elves refuse to laugh.',
  'Rudolph tried to fix the chimney once. We now have two chimneys and one very sorry reindeer.',
];

export const SONGS = [
  'Ho ho, I only sing one song, and it goes ho ho ho, ho ho ho. The elves say it lacks structure.',
  'Everybody now! Ho ho ho, ho ho ho, merry Christmas to you! See, that is the whole song.',
  'I can hum, but my humming is mostly beard. The reindeer have the better voices.',
  'Silent night, holy night, all is calm, all is bright. Hmm, I only remember the bits I can hum.',
];

