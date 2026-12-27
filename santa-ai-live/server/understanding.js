// Understanding a comment: language, question shape and topic.
//
// The show runs with no paid API and no model that fits on a free host, so the
// "brain" has to be honest about what it can do: read the actual words, work out
// what is being asked, and answer that - instead of picking a random Christmas
// line. Everything here is pure and unit-tested.

const SOCIAL_RULES = [
  ['laugh', /\b(?:lol|lmao|lmfao|rofl|haha+|hehe+|hh+h?|kkk+|ahah\w*|hahah\w*|smeh|smejem se|smesno mi je)\b/i],
  ['smalltalk', /\b(?:how are you|how r u|how are you doing|how is it going|how'?s it going|kako si|kako ste|kako si danas|what'?s up|sup|sta radis|šta radiš|what are you doing)\b/i],
  ['rude', /\b(?:stupid|idiot|shut up|ugly|hate you|trash|boring|dumb|fake santa|loser|glup\w*|budala|kreten\w*|mamlaz|sram te|ruzan|ružan|mrzim te|bled si|bleda si|bledo|smrdi\w*|seljak|seljacino|seljačino|majmun\w*|magar\w*|konj\w*|picka|pička|kurac|jebem|jebo|sranje|govno|govna|mars|mrs|gubi se|nosi se|cuti|ćuti|lazov|lažov|prevarant|smece|smeće|debil\w*|idiot\w*)\b/i],
  ['love', /\b(?:i love you|love u|ily|volim te|te quiero|volim vass?)\b/i],
  ['compliment', /\b(?:you (?:are|r) (?:the best|great|awesome|cool|amazing|cute|lovely|funny)|nice beard|love (?:the|your) (?:beard|voice|stream|show)|best stream|najbolji|najja[cč]i|super si|dobar si|car si|care|legendo|kralju|svaka [cč]ast|respect|bravo)\b/i],
  ['thanks', /\b(?:thank you|thanks|thx|hvala|gracias|obrigado|fala)\b/i],
  ['goodbye', /\b(?:bye|goodbye|good night|goodnight|see you|later|gn|laku noc|laku noć|dovi[dđ]enja|dovidjenja|vidimo se)\b/i],
  ['greet', /\b(?:hi+|hey+|hello+|yo|zdravo|cao|ćao|hola|merhaba|ciao|bonjour|salam|selam|dobar dan|dobro vece|dobro veče|dobro jutro|good (?:morning|evening|afternoon)|merry christmas|sretan bozic|srecan bozic|srećan božić)\b/i],
  ['wish', /\b(?:i want|i wish|can i (?:have|get)|give me|my present|my gift|for christmas i|zelim|želim|hocu|hoću)\b/i],
  ['language', /\b(?:speak (?:spanish|serbian|german|french|italian|turkish|portuguese)|merry christmas in|another language)\b/i],
  ['joke', /\b(?:jokes?|funny|make me laugh|something funny|vic|smesno|nasmej)\b/i],
  ['song', /\b(?:sing|song|carol|music|jingle bells|silent night|pesm\w*|peva\w*|zapeva\w*|otpeva\w*|muzika)\b/i],
  ['followask', /\b(?:follow me|follow back|can you follow|follow my|zaprati)\b/i],
  ['likeask', /\b(?:like my|like this|send likes|more likes|lajkuj)\b/i],
];

const WH_WORDS = [
  ['why', /\b(?:why|zasto|zašto|zarem)\b/i],
  ['where', /\b(?:where|gde|gdje|kuda|odakle)\b/i],
  ['when', /\b(?:when|kada|kad)\b/i],
  ['who', /\b(?:who|ko|koga)\b/i],
  ['howmany', /\b(?:how many|how much|koliko)\b/i],
  ['how', /\b(?:how|kako)\b/i],
  ['which', /\b(?:which|koji|koja|koje)\b/i],
  ['what', /\b(?:what|sta|šta)\b/i],
  ['yesno', /\b(?:do you|are you|can you|will you|have you|did you|is it|jesi li|da li|imas li|imaš li|mo[zž]e[šs])\b/i],
];

// One entry per thing viewers actually ask about. `pattern` covers English and
// Serbian/Bosnian/Croatian spellings, because that is where this stream lives.
export const TOPICS = [
  {
    id: 'reindeer',
    label: 'my reindeer',
    pattern: /\b(?:reindeer|rudolph|rudolf|dasher|dancer|prancer|vixen|comet|cupid|donner|blitzen|sleigh team|irvas\w*|sobo\w*|sobov\w*)\b/i,
    answers: [
      'Rudolph leads, the other eight do the complaining. They eat hay, carrots and, if nobody is watching, my hat.',
      'Nine reindeer. Rudolph has the bright nose and a personality to match. Dasher is the one who never waits for the countdown.',
      'They are out in the snow right now, pretending they are not waiting for their carrots.',
      'The reindeer sleep standing up, which is lucky, because the elves keep trying to braid their tails.',,
      'Rudolph is the fastest, but also the loudest complainer. Fame has a price.',
      'The reindeer have their own room, and not one of them sleeps in his own spot.'
    ],
    askBack: ['Do you have a favourite reindeer?', 'Would you feed Rudolph a carrot or a cookie?'],
    echo: ['{match}? A fine name for a reindeer. They all think they should be the one in front.'],
  },
  {
    id: 'gift',
    label: 'presents',
    pattern: /\b(?:gifts?|presents?|presents? list|what will i get|will i get|am i getting|what did you bring|poklon\w*|poklone|dobijam|dobit cu|sta si mi doneo|šta si mi doneo|doneo si mi)\b/i,
    answers: [
      'I cannot say the present out loud, that would spoil it. But I wrote your name in the good ink this year.',
      'The sleigh is loaded, the list is checked twice, and your parcel is somewhere in the middle wrapped in red.',
      'Presents get made all year. The tricky part is hiding them from the elves, who are nosy and have tiny hands.',
      'One present is always a book. Mrs Claus insists, and I have learned not to argue with Mrs Claus.',,
      'I like a present that does not open itself. It happens to me more often than you would think.',
      'This year the paper is red and the string is gold. The elves picked by mood.'
    ],
    askBack: ['What is on your list this year?', 'Would you rather have one big present or five small ones?'],
    echo: ['{match}? Write it on the list, {name}, and I will see what the elves can do.'],
  },
  {
    id: 'santa_real',
    label: 'whether I am real',
    pattern: /\b(?:santa (?:is not|isn'?t|isnt|not) real|is santa real|santa realan|you (?:are|r) (?:fake|not real)|are you (?:real|fake|true)|you don'?t exist|izmi[sš]ljotina|nisi stvaran|(?:jesi li|jel|da li si) (?:stvaran|stvarna|pravi|prava)|jel si stvaran)\b/i,
    answers: [
      'Real enough to eat four cookies and blame the elves. Real enough is all that matters at Christmas.',
      'If I were not real, who eats the cookies you leave out? Exactly. The elves have an alibi and it is not a good one.',
      'I am as real as the cocoa in my cup, and that cup has been refilled twice tonight.',,
      'If I were not real, this beard would be borrowed. It is not. Check the crumbs.',
      'I am as real as the crumbs in this beard, and I am here for anyone who needs to hear they were good.'
    ],
    askBack: ['Did you leave cookies out last year?'],
  },
  {
    id: 'mrs_claus',
    label: 'Mrs Claus',
    pattern: /\b(?:mrs\.? claus|missus claus|your wife|married|zena|zenu|ženu|supruga|suprugu|ozenjen|oženjen|gospodja klaus)\b/i,
    answers: [
      'Mrs Claus runs the workshop. I am mostly the face on the sleigh and the taste tester.',
      'She does the accounts, the letters and the worrying. I do the ho ho ho.',
      'She says my beard needs a trim and my jokes need retiring. We compromise on neither.',,
      'Mrs Claus bakes a cake that beats any present. Do not tell her I said that.',
      'She knows every recipe and I know where the cookies are hidden. That is a marriage.'
    ],
    askBack: ['Do you write letters or does someone help you?'],
  },
  {
    id: 'elves',
    label: 'the elves',
    pattern: /\b(?:elves?|elf|helpers?|vilenjak\w*|patulj\w*)\b/i,
    answers: [
      'Twelve elves, and every one of them thinks they invented tinsel.',
      'They build toys, they sing, and they hide my glasses roughly twice a day.',
      'The elves are small, fast and convinced that the workshop would collapse without them. They might be right.',,
      'The elves are small but organised. No tape has gone missing in years.',
      'One elf is in charge of the bell. He loves that job far too much.'
    ],
    askBack: ['Would you make a good elf, do you think?'],
  },
  {
    id: 'workshop',
    label: 'the North Pole',
    pattern: /\b(?:workshop|north pole|where (?:do|are) you (?:live|from)|your home|radionica|severni pol|gde zivis|gdje zivis|odakle si|odakle ste|odakle)\b/i,
    answers: [
      'The North Pole. Warm inside, unreasonable outside, and the elves complain about both.',
      'My workshop sits at the North Pole, next to the sleigh park and the cocoa kitchen.',
      'North Pole. Tall chimney, warm fire, and nine reindeer with their own parking space.',,
      'The address is the North Pole, last house before the quiet.',
      'The workshop smells of wood, cinnamon and a little toy paint.'
    ],
    askBack: ['Is it snowing where you are?'],
  },
  {
    id: 'age',
    label: 'my age',
    pattern: /\b(?:how old|your age|when were you born|birthday|koliko (?:godina|imas|imaš)|(?:imas|imaš) (?:godina|godine)|godine|rodjen|rođen)\b/i,
    answers: [
      'Seventeen hundred and something. I stopped counting when the calendars started arguing.',
      'Older than the Christmas tree tradition and slightly older than my boots.',
      'Old enough to remember when candy canes were walking sticks.',
      'Old enough not to ask what the internet is, young enough to sing in the sleigh.',
      'I stopped counting the years; laughing by the fire keeps me old and young at once.'
    ],
    askBack: ['How old are you this year?'],
  },
  {
    id: 'name',
    label: 'my name',
    pattern: /\b(?:your name|who are you|what are you called|introduce yourself|call you|ko si ti|ko ste vi|kako se zoves|kako se zoveš|tvoje ime)\b/i,
    answers: [
      'Santa Claus. Father Christmas to some, Papa Noel to others, and "the beard" to the reindeer.',
      'I am Santa. This is my workshop, that is my fire, and you are my guest.',
      'Santa Claus, at your service. Ho ho ho.',,
      'Some call me Santa, some Father Christmas. Call me whatever you like.',
      'My name is Santa, but my friends say Santa. You are a friend now.'
    ],
    askBack: ['And what do they call you?'],
  },
  {
    id: 'naughty',
    label: 'the nice list',
    pattern: /\b(?:naughty|nice list|good list|am i (?:good|nice|naughty)|the list|dobra lista|nesta[sš]an|dobar sam|dobar li sam)\b/i,
    answers: [
      'I checked twice. You are on the nice list, the glitter is still drying.',
      'The naughty list is mostly elves who took the last cookie. You are not on it.',
      'Nice list. The elves do the checking, and they are generous and slightly nearsighted.',,
      'The naughty list is short this year. The elves were good, mostly.',
      'If you tried even a little, it counts. I checked twice.'
    ],
    askBack: ['Have you been good this year?'],
    echo: ['{match}? I checked twice, {name}. You are on the nice list.'],
  },
  {
    id: 'food',
    label: 'the cookies',
    pattern: /\b(?:cookies?|cocoa|chocolate|gingerbread|milk|candy|turkey|food|eat|jede[sš]|jedem|pije[sš]|hungry|sweets?|pizza|cake|kola[cč]\w*|keks\w*|hran\w*|slatki[sš]\w*|mleko|mlijeko|pica|poku)\b/i,
    answers: [
      'Cookies, cocoa with cinnamon, and gingerbread the elves pretend not to eat.',
      'I am on my fifth cookie. Quality control is important work.',
      'Mrs Claus makes a carrot cake. The reindeer get the carrots, she gets the credit.',,
      'Cocoa has to be hot, otherwise it is milk with an opinion.',
      'Gingerbread is ready when the elves deny eating it. That is when it is best.'
    ],
    askBack: ['What is your favourite Christmas food?'],
    echo: ['{match}? Ho ho, there is always room on the workshop table for that.'],
  },
  {
    id: 'weather',
    label: 'the snow',
    pattern: /\b(?:weather|snow|snowing|cold|rain|wind|freezing|sneg|snijeg|vreme|vrijeme|hladno|kisa|kiša)\b/i,
    answers: [
      'Snowing sideways. The reindeer love it, the elves have opinions.',
      'Crisp, cold and bright here. Perfect sleigh weather.',
      'The snow outside my window is ankle deep and the fire is doing its best.',,
      'It is minus twenty out here and plus warm in here, mostly because of the fire and the company.',
      'The snow falls quietly, as if it does not want to wake the reindeer. It never works.'
    ],
    askBack: ['How is the weather where you are?'],
    echo: ['You have {match} where you are? The North Pole is doing its usual: snow sideways.'],
  },
  {
    id: 'time',
    label: 'Christmas',
    pattern: /\b(?:christmas|bozic|božić|nova godina|new year|what time|what day|what date|how many days|days (?:until|till|to) christmas|christmas eve|dolazi[sš]|dolazis|kada dolazi)\b/i,
    answers: [
      'Christmas is the finish line and the workshop is running at full speed.',
      'The clock in the workshop is set to Christmas, and it is always nearly midnight.',
      'Every day is a little closer. The elves keep a paper chain on the wall to count it down.',,
      'There is just enough time before Christmas to be good, or to start being good.',
      'The clock never moves in the workshop. Not broken, just Christmas.'
    ],
    askBack: ['Are you counting the days too?'],
  },
  {
    id: 'toys',
    label: 'toys',
    pattern: /\b(?:toys?|igra[cč]k\w*|doll|lego|car|bike|bicycle|bicikl|ps5|ps4|playstation|xbox|nintendo|console|robot)\b/i,
    answers: [
      'Toys are built all year: wooden, painted, and occasionally with a wheel that squeaks on purpose.',
      'The toy workshop smells of paint and sawdust. The elves say that is the smell of Christmas.',
      'Every toy gets tested. Mostly by elves who are supposed to be working.',,
      'A toy is good when a child will not put it down and a parent cannot put it together.',
      'We have one toy that was never sent. It was too beautiful, honestly.'
    ],
    askBack: ['What toy would you build if you were an elf?'],
    echo: ['{match}? That is the sort of thing the elves argue about for a week and then build beautifully.'],
  },
  {
    id: 'animals',
    label: 'the animals',
    pattern: /\b(?:dogs?|cats?|pets?|animals?|pas\b|psa\b|psu\b|psom\b|psi\b|mack\w*|mačk\w*|ljubim\w*)\b/i,
    answers: [
      'No dogs at the North Pole. The reindeer are jealous enough already, and a dog would want to ride up front.',
      'We have reindeer, twelve elves and one very senior cat who runs the cocoa kitchen.',
      'The animals here are the reindeer, and they act like pets until the harness comes out.',,
      'We have reindeer, twelve elves and one very serious cat who runs the cocoa kitchen.',
      'The cat is in charge of cocoa. Do not ask how. The job gets done.'
    ],
    askBack: ['Do you have a pet at home?'],
    echo: ['{match}? The reindeer would have opinions about sharing the workshop with one.'],
  },
  {
    id: 'sleigh',
    label: 'the sleigh',
    pattern: /\b(?:sleigh|sled|saonice|sanke|sani|carriage|letis|letiš|leti\b|litanje|poleti\w*)\b/i,
    answers: [
      'The sleigh is red, fast, and held together with good intentions and very good bolts.',
      'It seats one Santa, nine reindeer worth of luggage, and no elves, no matter what they say.',
      'The runners get polished every December. The reindeer still complain about the weight.',,
      'The sleigh is quiet when it should be and loud when it must be. That is the job.',
      'I once forgot the brakes. The snow was very kind about it.'
    ],
    askBack: ['Would you ride in the sleigh if there was room?'],
    echo: ['{match}? The sleigh is red, fast, and held together with good intentions.'],
  },
  {
    id: 'chimney',
    label: 'chimneys',
    pattern: /\b(?:chimney|dimnjak|odzak|odžak|kamin)\b/i,
    answers: [
      'Chimneys are the tightest part of the job. I have lost two buttons and one hat to them.',
      'A clean chimney is a happy chimney. Tell your family I said so.',
      'Some houses have no chimney at all, so I use the door and pretend I did not.',,
      'Small chimneys are the worst. The elves bet on whether I will fit.',
      'If the chimney is warm, somebody is still cooking down there. Good sign.'
    ],
    askBack: ['Does your house have a chimney?'],
    echo: ['{match}, you say? Chimneys are the tightest part of the job, {name}.'],
  },
  {
    id: 'beard',
    label: 'the beard',
    pattern: /\b(?:beard|brada|brado|brkovi|moustache)\b/i,
    answers: [
      'The beard is real, warm, and full of the occasional biscuit crumb.',
      'Mrs Claus trims it once a year and threatens to do it more often.',
      'It has been white since before photographs, and it keeps my chin warm at altitude.',,
      'The beard is my barometer. When it curls, snow is coming.',
      'There is always one lucky cookie in the beard. Nobody knows where it comes from.'
    ],
    askBack: ['Would you grow a beard like this?'],
    echo: ['{match}? Mine has been white since before photographs.'],
  },
  {
    id: 'tree',
    label: 'the tree',
    pattern: /\b(?:christmas tree|tree|jelka|jelku|bor|ukrasi|ornaments|tinsel)\b/i,
    answers: [
      'The tree in the workshop is taller than the door and half the decorations are elf-made.',
      'Tinsel goes on last, and every elf claims to be the one who invented it.',
      'The star on top is older than the sleigh. I check it every year and it still lights up.',,
      'A tree without decorations is a green broom. With them, it is Christmas.',
      'The elves argue about the star on top. I do not take part. I judge.'
    ],
    askBack: ['Is your tree up yet?'],
    echo: ['{match} on the tree, {name}? The elves would approve. They approve of anything shiny.'],
  },
  {
    id: 'letters',
    label: 'letters',
    pattern: /\b(?:letters?|pismo|pisma|write to you|pisi ti|piši ti)\b/i,
    answers: [
      'I read every letter twice. The second time is for the spelling, the first is for the wish.',
      'Letters arrive in sacks, and the elves sort them by how politely they are written.',
      'Write clearly and be kind in the letter. It helps more than you would think.',,
      'I read every letter. Some are short, some are longer than my list.',
      'The best letter I ever got had three words and a drawing of the sleigh.'
    ],
    askBack: ['Have you written your letter yet?'],
    echo: ['{match}? Put it in the letter box by the fire, {name}. I read every one twice.'],
  },
  {
    id: 'magic',
    label: 'the magic',
    pattern: /\b(?:magic|magic(?:al|ian)|magi[jč]\w*|carol\w*)\b/i,
    answers: [
      'The magic is mostly hard work and a very good timetable, but do not tell the children.',
      'The sleigh runs on starlight, cocoa and one very old map.',
      'Magic is just kindness with better lighting.',,
      'Magic is mostly nobody looking too closely. I also do my part.',
      'A little magic, a little engineering, a little luck. That is a proper sleigh.'
    ],
    askBack: ['What would you do with a little Christmas magic?'],
    echo: ['{match}? The magic is mostly hard work and a very good timetable, but do not tell the children.'],
  },
  {
    id: 'sleep',
    label: 'Christmas Eve',
    pattern: /\b(?:sleep|sleeping|spava\w*|spavam|bed|krevet|umoran|umorna|tired|odmaras)\b/i,
    answers: [
      'I do not sleep on Christmas Eve. I nap in the sleigh between roofs.',
      'Nine months of calm, one night of terrible scheduling. That is the job.',
      'Mrs Claus makes me sleep in January. All of January.',,
      'After Christmas I sleep for a week. That is when the elves make the most mess.',
      'I nap in the sleigh between rooftops. That counts as rest.'
    ],
    askBack: ['Do you stay awake on Christmas Eve?'],
    echo: ['{match}? On Christmas Eve there is no such thing as too much of it.'],
  },
  {
    id: 'school',
    label: 'school',
    pattern: /\b(?:school|skol\w*|škol\w*|homework|domaci|domaći|class|ucenje|učenje)\b/i,
    answers: [
      'The elves go to school too, mostly for wrapping paper and mathematics.',
      'Homework first, then the fun. That is what I tell the elves, and they sulk.',
      'Learning is a present you give yourself. Mrs Claus told me that, and she is always right.',,
      'Learning helps. I learned to make toys from a book I wrote myself.',
      'The best grade is when you build something yourself and it works.'
    ],
    askBack: ['What is your favourite subject at school?'],
    echo: ['{match}? Learn it well, {name}. Mrs Claus says learning is a present you give yourself.'],
  },
  {
    id: 'family',
    label: 'family',
    pattern: /\b(?:family|mum|mom|mother|dad|father|sister|brother|kids?|children|porodica|mama|tata|sestra|sestru|sestre|brat|bracu|brata|deca|djeca)\b/i,
    answers: [
      'Family is the whole point of the season. Everything else is wrapping paper.',
      'I have the elves, Mrs Claus and nine reindeer. It is loud, but it is home.',
      'The best part of Christmas Eve is the noise of a full house.',,
      'Family is what is left when the wrapping paper is gone. Best part of the day.',
      'Mine is elves, Mrs Claus and nine reindeer. It is loud, but it is home.'
    ],
    askBack: ['Who do you spend Christmas with?'],
    echo: ['{match}? That is the best part of Christmas, {name}. Everything else is wrapping paper.'],
  },
];

// Diacritics are the easy signal; most of the audience types without them, so
// the word list matters more than the accents.
const SERBIAN_HINTS = /[čćžšđ]|\b(?:je|sam|si|smo|ste|su|li|da|sta|šta|kako|gde|gdje|kada|zasto|zašto|zarem|volim|hvala|fala|dobar|dobro|zdravo|cao|ćao|bozic|božić|poklon|pokloni|mnogo|bas|baš|sad|sada|ti|vas|vaš|imam|imas|imaš|imamo|godina|godine|zovem|zoveš|zoves|ime|deda|mraz|mraze|irvas|irvasi|sneg|snega|hrana|jedes|jedeš|jedem|pijes|piješ|zelim|želim|hocu|hoću|daj|reci|reči|kazi|kaži|molim|nije|nema|moze|može|mozes|možeš|brate|druze|druže|kume|laku|noc|noć|dovidjenja|doviđenja|smeh|smejem|smesno|smešno|odakle|stvaran|stvarna|bracu|brata|sestru|zenu|ženu|umoran|umorna|radis|radiš|skolu|školu|letis|letiš|pevaj|pevam|pevati|otpevaj|vic|viceve|kolac|kolace|kolaci|pas|psa|psu|macka|macke|macku|najbolji|svidja|svidjaš|pesma|pesmu|pesme|hoces|hoćeš|jel|jeli|znas|znaš|kazi|kaži|daj mi|prica|priča|price|priče|nesto|nešto|sad|sve|svasta|svašta|duguje|pare|danas|sutra|veceras|večeras|momci|devojke|drugar|drugarica|brate|bre|ljudi|dobar dan|kazi mi|rekla|rekao|mislim|znas|znaš|igra|utakmic|muzik|film|serij)\b/i;
const SPANISH_HINTS = /[ñ¿¡]|\b(?:hola|gracias|feliz|navidad|como|estas|estás|quiero|amor|bien)\b/i;

const STOPWORDS = new Set([
  'the', 'a', 'an', 'is', 'are', 'am', 'was', 'were', 'do', 'does', 'did', 'you', 'your', 'yours',
  'i', 'me', 'my', 'we', 'us', 'to', 'of', 'and', 'or', 'but', 'for', 'on', 'in', 'at', 'it', 'its',
  'this', 'that', 'these', 'those', 'with', 'have', 'has', 'had', 'can', 'could', 'will', 'would',
  'should', 'what', 'why', 'how', 'when', 'where', 'who', 'which', 'please', 'santa', 'dear',
  'je', 'sam', 'si', 'smo', 'ste', 'su', 'li', 'da', 'sta', 'šta', 'kako', 'gde', 'gdje', 'kada',
  'zasto', 'zašto', 'volim', 'hvala', 'dobar', 'dobro', 'zdravo', 'cao', 'ćao', 'mnogo', 'bas', 'baš',
  'ti', 'vas', 'vaš', 'se', 'na', 'u', 'i', 'a', 'o', 'za', 'od', 'do', 'po', 'iz', 'sa', 'sto', 'što',
  'ovo', 'ono', 'to', 'ovaj', 'ova', 'ove', 'ovde', 'tu', 'tamo', 'this', 'that', 'these', 'those', 'here', 'there',
]);

/** Language guess, only as good as it needs to be for a Christmas stream. */
export function detectLanguage(text) {
  const s = String(text || '');
  if (SERBIAN_HINTS.test(s)) return 'sr';
  if (SPANISH_HINTS.test(s)) return 'es';
  return 'en';
}

/** The first word that carries meaning, used to quote a comment back. */
export function keyWord(text) {
  const words = String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const found = words.find((w) => w.length > 2 && !STOPWORDS.has(w));
  return found || null;
}

/** A short, speakable quote of what the viewer actually wrote. */
export function quoteSnippet(text, maxWords = 7) {
  const words = String(text || '')
    .replace(/[^\p{L}\p{N}\s?'’!-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
  if (!words.length) return '';
  const cut = words.slice(0, maxWords).join(' ');
  return words.length > maxWords ? `${cut}…` : cut;
}

/**
 * Read a comment: language, social intent, question shape and topics.
 * `topics` is ordered most-specific first so the answer can pick the best one.
 */
const NAME_INTRO = /\b(?:my name is|i am called|call me|ime mi je|zovem se)\s+([\p{L}][\p{L}'-]{1,24})/iu;
const AGE_INTRO = /\b(?:i am|i'?m|im|imam)\s+(\d{1,2})\s*(?:years? old|yo|godin\w*)?\b/iu;


const URLISH = /\b(?:https?:\/\/|www\.)\S+/i;
// Words that fill a chat but say nothing: "first", "nice", "ok".
const LIGHT_WORDS = new Set(['ok', 'okay', 'k', 'kk', 'first', 'nice', 'wow', 'cool', 'gg', 'xd', 'yes', 'no', 'da', 'ne', 'top', 'lol']);
const CHAR_REPEAT = /(.)\1{4,}/u;

/**
 * Is this comment a real sentence? Numbers, keyboard mash and usernames with
 * digits are not something Santa can answer, and reading them back sounds like
 * gibberish, so they are left alone.
 */
export function isMeaningful(raw) {
  const text = String(raw || '').trim();
  if (!text) return false;
  const letters = (text.match(/\p{L}/gu) || []).length;
  const digits = (text.match(/\d/g) || []).length;
  const words = text.split(/\s+/).filter(Boolean);
  if (letters < 2) return false; // "hi", "yo" are greetings, not noise
  if (digits > 3) return false; // usernames, phone numbers, "2 1 8 1 9"
  if (digits > letters) return false;
  if (words.length >= 3 && digits / (letters + digits) > 0.35) return false;
  if (CHAR_REPEAT.test(text)) return false;
  return true;
}

/** True when every word is chat filler ("first", "ok", "nice"). */
export function isLight(raw) {
  const words = String(raw || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
  return words.length > 0 && words.every((w) => LIGHT_WORDS.has(w));
}

/** A comment Santa may quote back: clean, readable, and not a wall of tokens. */
export function isQuotable(raw) {
  const text = String(raw || '').trim();
  if (!isMeaningful(text)) return false;
  if (URLISH.test(text)) return false;
  if ((text.match(/\d/g) || []).length > 2) return false;
  if (/[|{}\[\]<>_=+*\\/]{2,}/.test(text)) return false;
  if (!/\p{L}{2,}/u.test(text)) return false;
  return true;
}

export function analyzeComment(raw) {
  const text = String(raw || '').trim();
  const lower = text.toLowerCase();
  const lang = detectLanguage(text);
  const questionType = text.includes('?') || WH_WORDS.some(([, re]) => re.test(lower))
    ? (WH_WORDS.find(([type, re]) => re.test(lower))?.[0] || 'yesno')
    : null;
  let social = null;
  for (const [intent, re] of SOCIAL_RULES) {
    if (re.test(lower)) { social = intent; break; }
  }
  const topics = [];
  for (const topic of TOPICS) {
    const m = topic.pattern.exec(lower);
    if (m) topics.push({ id: topic.id, match: m[0], index: m.index });
  }
  // A concrete subject beats a generic "what time" phrasing; ties go to the word
  // that appeared first in the comment.
  topics.sort((a, b) => {
    const wa = LOW_WEIGHT.has(a.id) ? 0 : 1;
    const wb = LOW_WEIGHT.has(b.id) ? 0 : 1;
    return wb - wa || a.index - b.index;
  });
  const statedName = NAME_INTRO.exec(text)?.[1] || null;
  const statedAge = AGE_INTRO.exec(text)?.[1] || null;
  const emojiOnly = /\p{Extended_Pictographic}/u.test(text) && !/[\p{L}\p{N}]/u.test(text);
  const keyword = keyWord(text);
  const kind = emojiOnly ? 'emoji' : social ? social : statedName || statedAge ? 'intro' : questionType ? 'question' : 'statement';
  return {
    text,
    lang,
    kind,
    social,
    questionType,
    isQuestion: !!questionType,
    topics: topics.map((t) => t.id),
    topicMatches: topics,
    match: topics[0]?.match || null,
    keyword,
    statedName,
    statedAge,
    words: text.split(/\s+/).filter(Boolean).length,
    meaningful: isMeaningful(text) && !isLight(text),
    quotable: isQuotable(text),
  };
}

const LOW_WEIGHT = new Set(['time']);

export function topicById(id) {
  return TOPICS.find((t) => t.id === id) || null;
}

/** The old intent vocabulary, kept so memory/labels keep working. */
export function classify(raw) {
  const a = analyzeComment(raw);
  if (a.social) return { intent: a.social, question: a.isQuestion };
  if (a.topics.length) return { intent: a.topics[0], question: a.isQuestion };
  if (a.isQuestion) return { intent: 'question', question: true };
  if (a.kind === 'emoji') return { intent: 'emoji', question: false };
  return { intent: 'statement', question: false };
}
