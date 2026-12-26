// Santa's line bank. Slots: {name} {gift} {count} {topic} {coins}
// Written for speech: short sentences, natural rhythm, no markup.
// Every pool has 4+ variants and the director avoids lines used recently.

export const ACKS = [
  'Ho ho ho!', 'Ho ho ho, wonderful!', 'Oh, ho ho!', 'Ha ha, lovely!', 'Ho ho!', 'Well, well, well!', 'Ho ho ho, my goodness!',
];

export const NAME_CALLOUTS = [
  '{name}!', 'Ah, {name}!', 'Well hello, {name}!', 'Look who it is, {name}!', 'Ho ho, {name}!', 'My dear {name}!',
];

export const FOLLOW_UP_QUESTIONS = [
  'And what would you like for Christmas, {name}?',
  'Tell me, {name}, have you been good this year?',
  'What is the weather like where you are, {name}?',
  'Have you got your tree up yet, {name}?',
  'What is your favourite Christmas treat, {name}?',
  'Do you like gingerbread or candy canes better, {name}?',
  'Are you writing me a letter this year, {name}?',
];

export const JOINS = [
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

export const JOINS_GROUP = [
  'Welcome in, {names}! The workshop is filling up like a stocking on Christmas Eve.',
  'Ho ho ho, hello {names}! Come warm up by the fire, all of you.',
  'Look at this, {names} have arrived! The elves are going to need more cocoa.',
];

export const RETURNS = [
  '{name}, you came back! I kept your seat warm and your cocoa hot.',
  'Well look at that, {name} is back! I was just telling the elves about you.',
  'Ho ho, {name} returns! The workshop feels like Christmas again.',
  'There you are, {name}! I was starting to think the reindeer had borrowed you.',
  'Welcome back, {name}! You have not missed a thing, the elves are still untangling the lights.',
  'Ah, {name}! Back for more cocoa? I knew it.',
];

export const FOLLOWS = [
  'Ho ho ho, {name} just followed the workshop! Thank you kindly, that is a lovely Christmas present.',
  'A new follower! {name}, you are officially on the nice list, and I do not say that lightly.',
  'Thank you for following, {name}! The elves will add your name to the good book in gold ink.',
  '{name} is following along! Wonderful. Now you will not miss a single ho ho ho.',
  'Ho ho, {name} hit follow! Come on in, there is always room by the fire.',
  'Bless you, {name}! Following the workshop is the second best thing you can do tonight. The best is leaving cookies.',
];

export const SHARES = [
  'Ho ho ho, {name} shared the stream! Thank you, that is how the workshop fills up.',
  'A share from {name}! You are spreading Christmas faster than a snowball down a hill.',
  'Thank you for sharing, {name}! Tell your friends to bring mittens, it is cold out there.',
  '{name} shared the show! The reindeer send their regards, and a small amount of hay.',
  'Much obliged, {name}! A share is worth ten candy canes in this workshop.',
];

export const LIKES_SMALL = [
  'Ho ho, the hearts are flying! Thank you, {name}.',
  '{name} is tapping that heart! Keep going, the elves are counting.',
  'Thank you for the love, {name}! The fire just got a little warmer.',
  'Hearts from {name}! Careful, the elves get competitive about these.',
];

export const LIKES_BIG = [
  '{count} hearts from {name}! Ho ho ho, that is a proper snowstorm of love.',
  'Look at that, {name} sent {count} hearts! The workshop lights are flickering with joy.',
  '{count} hearts! Thank you, {name}, that is better than a fresh batch of gingerbread.',
  'Ho ho ho, {count} hearts from {name}! Somebody is in a festive mood tonight.',
];

export const LIKES_GROUP = [
  'The hearts keep coming! Thank you all, the elves are dancing.',
  'Ho ho ho, so much love in the workshop tonight. You are all on the nice list.',
  'My beard is blushing, thank you for all those hearts.',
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
];

export const GIFTS_MID = [
  'Ho ho ho! A {gift} from {name}! That is generous, my friend, the elves are doing a little dance.',
  'Oh my, {name} sent a {gift}! Thank you, that warms the workshop better than ten fireplaces.',
  'A {gift}, {name}! You spoil me. I shall tell Mrs Claus you are the favourite this year.',
  '{name}, a {gift}! Beautiful. I am writing your name in the good book twice, in gold.',
  'Ho ho! A {gift} from {name}! The reindeer are jealous, and they do not even get presents.',
  'Thank you, {name}! A {gift} arrives and suddenly the whole workshop smells like cinnamon.',
];

export const GIFTS_BIG = [
  'HO HO HO! A {gift} from {name}! The elves have stopped working. The reindeer have stopped eating. Everyone is looking at you, {name}!',
  'Oh my stars, {name}! A {gift}! That is the kind of generosity that gets a sleigh full of presents pointed at your house.',
  '{name}! A {gift}! I am speechless, and I have been talking for seventeen hundred years.',
  'Ho ho ho, {name}, a {gift}! The workshop bells just rang by themselves. That was not me, I promise.',
  'A {gift} from {name}! Bless you. Mrs Claus will hear about this, and she will approve.',
  '{name}, that {gift} is magnificent! The elves want a photograph. I do not know how to take one, but they want it.',
];

export const GIFT_STREAK = [
  '{name} is not stopping! {count} {gift} in a row! The elves have started a conga line.',
  'Ho ho ho, {name}, that is {count} {gift}! Somebody stop this generous soul before the sleigh tips over!',
  '{count} {gift} from {name}! You are single handedly keeping Christmas in business.',
  'The workshop is shaking, {name} sent {count} {gift}! Absolutely magnificent.',
];

export const SUBSCRIBES = [
  'A subscription! Thank you, {name}, you are part of the workshop family now. There is a badge, made of felt.',
  'Ho ho ho, {name} subscribed! The elves are ringing the little bell. It is their favourite bell.',
  'Thank you for subscribing, {name}. I shall embroider your name on a stocking, and probably misspell it.',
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

export const JOY = [
  'Well, that is what Christmas is really about, is it not?',
  'Ho ho, I like the way you think, {name}.',
  'That is the sort of thing that ends up written in the good book, {name}.',
  'Wonderful. Simply wonderful.',
  'You know, {name}, you would make a very good elf.',
];

export const THINKING = [
  'Ho ho, let me think about that one.',
  'Hmm, that is a tricky one for an old man with a beard full of snow.',
  'Ho, now you have me thinking.',
];

export const UNKNOWN_QUESTION = [
  'Ho ho, I am not sure I know that one, {name}, but I do know it is nearly Christmas and that is the important part.',
  'You have stumped Santa, {name}! The elves handle the technical questions, I handle the cocoa.',
  'That is beyond my workshop knowledge, {name}, but I like that you asked me. Ask me about reindeer, I am excellent at reindeer.',
  'Hmm, my answer would be mostly guesswork and tinsel, {name}. Let me tell you something I am sure of instead: you are on the nice list.',
  'I shall write that question down for the elves, {name}. They read, I mostly laugh.',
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
];

export const SONGS = [
  'Ho ho, I only sing one song, and it goes ho ho ho, ho ho ho. The elves say it lacks structure.',
  'Everybody now! Ho ho ho, ho ho ho, merry Christmas to you! See, that is the whole song.',
  'I can hum, but my humming is mostly beard. The reindeer have the better voices.',
  'Silent night, holy night, all is calm, all is bright. Hmm, I only remember the bits I can hum.',
];

export const IDLE = [
  'Ho ho ho, the fire is warm, the cocoa is hot, and the elves are pretending to work. Perfect evening.',
  'Come and say hello, friends. Santa does not bite, and the beard is softer than it looks.',
  'The reindeer are arguing about the route again. I told them, December is not the time for creativity.',
  'Did you know the elves invented the candy cane by accident? It was supposed to be a walking stick. Ho ho ho.',
  'The snow is falling nicely outside the workshop. Just the right amount, not the ankle-deep sort.',
  'I have checked the list twice. It is a lot of reading, and my glasses are held together with string.',
  'Somebody in this workshop keeps eating the cookies I put out. It is me. I know it is me.',
  'The tree is up, the lights are on, and I am still finding tinsel in my beard from last year.',
  'Reminder, friends. A kind word costs nothing, and it warms the workshop better than firewood.',
  'The sleigh is in for a service. Apparently reindeer do not count as a valid engine.',
  'Mrs Claus says I tell the same jokes every year. I say they are classic. Ho ho ho.',
  'Ask me anything. I am full of answers, and about half of them are useful.',
];

export const DANCE_CALLS = [
  'The elves have put the music on, and I am told I have excellent knees. Ho ho ho!',
  'Is this dancing? It is somewhere between dancing and a chimney climb. Ho ho!',
  'Everybody sway, this is the workshop shuffle! The reindeer do it better, but they cheat.',
];

export const WEATHER = [
  'Cold here, {name}, delightfully cold. The kind of cold that makes your beard crackle.',
  'Snowing sideways, {name}. The reindeer love it, the elves have opinions.',
  'Down here it is crisp and bright, {name}. Up at your end of the world, you tell me!',
  'Perfect sleigh weather, {name}. Cold, clear, and with just enough wind to be dramatic.',
];

export const FOOD = [
  'Cocoa and gingerbread, {name}, and a small mountain of cookies that the elves insist are for guests.',
  'Tonight it is Mrs Claus carrot cake, {name}. The reindeer get the carrots, I get the cake. Everyone wins.',
  'Gingerbread, {name}. I have eaten four. I am counting that as quality control.',
  'Porridge with cinnamon, {name}. It is cold outside, so the workshop runs on warm food.',
];

export const NICE_ANSWER = [
  'Ho ho, I have had a look, {name}, and your name is right there, near the top. In glitter.',
  'The book says you have been mostly good, {name}. Mostly is a wonderful word.',
  'Nice list, {name}. Mind you, the elves do the checking, and they are generous, and nearsighted.',
];

export const REINDEER_NAMES = 'Dasher, Dancer, Prancer, Vixen, Comet, Cupid, Donner, Blitzen';
