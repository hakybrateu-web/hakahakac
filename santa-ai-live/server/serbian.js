// Serbian replies.
//
// A Serbian comment gets a Serbian answer, spoken with the Serbian Edge voice
// (sr-RS-NicholasNeural). Nothing here is a translation layer bolted on at the
// end: the reply is chosen in Serbian, so word order and grammar stay natural.
// Latin script, because that is what the audience types.

export const TOPIC_SR = {
  reindeer: {
    answers: [
      'Irvasima je najvažnije da budu nahranjeni, {name}. Seno, šargarepe i ponekad moja kapa, ako ne gledam.',
      'Devet irvasa. Rudolf vodi, ostali se žale. To je cela ekipa.',
      'Irvaši spavaju stojeći, što je dobro jer vilenjaci stalno pokušavaju da im pletu repove.',,
      'Rudolf je najbrži, ali najviše se žali. To je cena slave.',
      'Irvaši imaju svoju sobu, {name}, i nijedan neće da spava na svom mestu.'
    ],
    follow: ['Koji je tvoj omiljeni irvas?'],
  },
  gift: {
    answers: [
      'Poklone ne otkrivam unapred, {name}. To bi pokvarilo iznenađenje, a iznenađenje je pola posla.',
      'Sanke su pune, spisak je proveren dva puta, a tvoj paket je negde u sredini, umotan u crveno.',
      'Pokloni se prave cele godine. Najteže je sakriti ih od vilenjaka, koji su radoznali i imaju male ruke.',,
      'Volim kad se paket sam ne otvori. To mi se dešava češće nego što misliš.',
      'Ove godine je papir crven, a konopac zlatan. Vilenjaci su birali po raspoloženju.'
    ],
    follow: ['Šta si poželeo ove godine?'],
  },
  santa_real: {
    answers: [
      'Dovoljno sam stvaran da pojedem četiri keksa i okrivim vilenjake, {name}.',
      'Da nisam stvaran, ko bi pojeo kekse koje ostaviš? Vilenjaci imaju alibi i nije dobar.',,
      'Da nisam stvaran, ova brada bi bila pozajmljena. Nije. Proveri mrvice.',
      'Ja postojim za svakoga kome treba neko da mu kaže da je bio dobar.'
    ],
    follow: ['Jesi li ostavio kekse prošle godine?'],
  },
  mrs_claus: {
    answers: [
      'Gospođa Mraz vodi radionicu, {name}. Ja sam uglavnom lice na sankama i degustator.',
      'Ona radi račune i pisma, ja radim ho ho ho. Ne pogađaj ko se više umori.',,
      'Gospođa Mraz pravi kolač koji pobeđuje svaki poklon. Nemoj joj reći da sam to rekao.',
      'Ona zna sve recepte, a ja znam gde su keksi sakriveni. To je brak.'
    ],
    follow: ['Kako se zove tvoja omiljena osoba u porodici?'],
  },
  elves: {
    answers: [
      'Dvanaest vilenjaka, {name}, i svaki misli da je izmislio ukrase.',
      'Vilenjaci prave igračke, pevaju i sakriju mi naočare bar dva puta dnevno.',,
      'Vilenjaci su mali, ali organizovani. Nijedna traka nije zaostala godinama.',
      'Jedan vilenjak je zadužen samo za zvonce. Voli taj posao previše.'
    ],
    follow: ['Bi li ti bio dobar vilenjak?'],
  },
  workshop: {
    answers: [
      'Severni pol, {name}. Unutra toplo, napolju neumesno hladno.',
      'Radionica je na Severnom polu, pored parkinga za sanke i kuhinje za kakao.',,
      'Adresa je Severni pol, poslednja kuća pre tišine.',
      'Radionica miriše na drvo, cimet i malo na boju za igračke.'
    ],
    follow: ['Pada li sneg kod tebe?'],
  },
  age: {
    answers: [
      'Sedamnaeststo nešto, {name}. Prestao sam da brojim kad su se kalendari posvađali.',
      'Stariji sam od običaja kićenja jelke, a mlađi od svojih čizama.',,
      'Dovoljno star da ne pitam šta je internet, dovoljno mlad da pevam u sankama.',
      'Godine se ne broje kad se neko smeje pored vatre, {name}.'
    ],
    follow: ['Koliko ti imaš godina?'],
  },
  name: {
    answers: [
      'Deda Mraz, {name}. Nekima Božić Bata, a irvasima "brada".',
      'Ja sam Deda Mraz. Ovo je moja radionica, ona vatra je moja, a ti si moj gost.',,
      'Neko me zove Deda Mraz, neko Božić Bata, a ti me zovi kako ti je drago.',
      'Ime je Deda Mraz, ali prijatelji mi kažu deda. Ti si sad prijatelj.'
    ],
    follow: ['A kako se ti zoveš?'],
  },
  naughty: {
    answers: [
      'Proverio sam dva puta, {name}. Ti si na listi dobrih, šljokice se još suše.',
      'Lista nestašnih je uglavnom vilenjaci koji su uzeli poslednji keks. Ti nisi na njoj.',,
      'Lista nestašnih je kratka ove godine. Vilenjaci su bili dobri, uglavnom.',
      'Ako si se potrudio bar malo, {name}, to se računa. Provereno.'
    ],
    follow: ['Jesi li bio dobar ove godine?'],
  },
  food: {
    answers: [
      'Keks, kakao sa cimetom i medenjaci koje vilenjaci prave da se ne primeti da ih jedu.',
      'Na petom sam keksu, {name}. Kontrola kvaliteta je ozbiljan posao.',,
      'Kakao mora da bude vruć, inače to nije kakao, to je mleko sa idejom.',
      'Medenjaci su gotovi kad vilenjaci tvrde da ih nisu jeli. Tada su najbolji.'
    ],
    follow: ['Šta je tvoje omiljeno božićno jelo?'],
  },
  weather: {
    answers: [
      'Sneg pada postrance, {name}. Irvasi uživaju, vilenjaci imaju mišljenje.',
      'Napolju je sneg do članaka, a vatra radi svoj posao. Kakvo je vreme kod tebe?',,
      'Napolju je minus, a kod nas je plus, uglavnom zbog vatre i razgovora.',
      'Sneg pada tiho, kao da ne želi da probudi irvase. Ne uspeva.'
    ],
    follow: ['Koliko je hladno kod tebe?'],
  },
  time: {
    answers: [
      'Božić je ciljna linija, a radionica radi punom brzinom.',
      'Sat u radionici je uvek podešen na Božić i uvek je skoro ponoć.',,
      'Do Božića ima taman dovoljno vremena da se bude dobar, ili da se počne.',
      'Sat je uvek u istom položaju, {name}. Ne zato što se pokvario, nego zato što je Božić.'
    ],
    follow: ['Brojiš i ti dane?'],
  },
  toys: {
    answers: [
      'Igračke se prave cele godine, {name}. Drvene, farbane i ponekad s točkom koji škripi namerno.',
      'Svaka igračka se testira. Uglavnom od strane vilenjaka koji bi trebalo da rade.',,
      'Igračka je dobra kad je dete ne pušta iz ruku, a roditelj ne može da je sklopi.',
      'Imamo i jednu igračku koja nikad nije poslata. Previše je lepa, {name}.'
    ],
    follow: ['Koju bi igračku ti napravio?'],
  },
  sleigh: {
    answers: [
      'Sanke su crvene, brze i drže se zahvaljujući dobrim namerama i vrlo dobrim šrafovima.',
      'Jedno mesto za mene, devet irvasa prtljaga i nijedan vilenjak. Ne pitaj koliko su se puta žalili.',,
      'Sanke su tihe kad treba i glasne kad treba. To je važno za posao.',
      'Jednom sam zaboravio kočnice. Sneg je bio ljubazan.'
    ],
    follow: ['Bi li se provozao sankama?'],
  },
  chimney: {
    answers: [
      'Dimnjaci su najteži deo posla, {name}. Izgubio sam dva dugmeta i jednu kapu.',
      'Čist dimnjak je srećan dimnjak. Reci to svojima, ja sam već rekao.',,
      'Mali dimnjaci su mi najgori. Vilenjaci se kladе hoću li stati.',
      'Ako je dimnjak topao, znači da se kod tebe još kuva. To je dobar znak.'
    ],
    follow: ['Ima li tvoja kuća dimnjak?'],
  },
  beard: {
    answers: [
      'Brada je stvarna, topla i puna mrvica keksa, {name}.',
      'Gospođa Mraz me šiša jednom godišnje i preti da će češće.',,
      'Brada je moj barometar. Kad se nakovrča, biće sneg.',
      'U bradi mi je uvek jedan keks za sreću. Ne znam odakle dolazi.'
    ],
    follow: ['Bi li pustio ovakvu bradu?'],
  },
  tree: {
    answers: [
      'Jelka u radionici je viša od vrata, a pola ukrasa su napravili vilenjaci.',
      'Zvezda na vrhu je starija od sanki. Proverim je svake godine i još svetli.',,
      'Jelka bez ukrasa liči na zelenu metlu. Sa ukrasima liči na Božić.',
      'Vilenjaci se svađaju oko zvezde na vrhu. Ja ne učestvujem, ja sudim.'
    ],
    follow: ['Jesi li već okitio jelku?'],
  },
  letters: {
    answers: [
      'Pročitam svako pismo dva puta, {name}. Prvi put zbog želje, drugi put zbog rukopisa.',
      'Pisma dolaze u džakovima, a vilenjaci ih sortiraju po tome koliko su lepo napisana.',,
      'Pisma čitam sva, {name}. Neka su kratka, neka su duža od moje liste.',
      'Najbolje pismo koje sam dobio imalo je tri reči i jednu sliku sanki.'
    ],
    follow: ['Jesi li napisao pismo?'],
  },
  magic: {
    answers: [
      'Magija je uglavnom težak rad i dobar raspored, ali ne govori to deci.',
      'Sanke rade na svetlosti zvezda, kakau i jednoj vrlo staroj karti.',,
      'Magija je u tome što niko ne gleda previše pažljivo. A i ja se trudim.',
      'Malo magije, malo šrafova, malo sreće. To su prave sanke.'
    ],
    follow: ['Šta bi uradio sa malo božićne magije?'],
  },
  sleep: {
    answers: [
      'Na Badnje veče ne spavam, {name}. Dremam u sankama između krovova.',
      'Gospođa Mraz me natera da spavam u januaru. Ceo januar.',,
      'Posle Božića spavam nedelju dana. Vilenjaci tada prave najviše nereda.',
      'Dremam u sankama između krovova, {name}. To se računa kao odmor.'
    ],
    follow: ['Ostaješ li budan na Badnje veče?'],
  },
  school: {
    answers: [
      'I vilenjaci idu u školu, uglavnom zbog matematike i pakovanja poklona.',
      'Učenje je poklon koji sam sebi daješ. To je rekla gospođa Mraz, a ona je uvek u pravu.',,
      'Učenje pomaže, {name}. Ja sam naučio da pravim igračke iz knjige koju sam sam napisao.',
      'Najbolja ocena je kad nešto napraviš sam i radi kako treba.'
    ],
    follow: ['Koji ti je omiljeni predmet?'],
  },
  family: {
    answers: [
      'Porodica je ceo smisao praznika, {name}. Ostalo je samo ukrasni papir.',
      'Ja imam vilenjake, gospođu Mraz i devet irvasa. Glasno je, ali je dom.',,
      'Porodica je ono što ostane kad se pokloni razmota. To je najbolji deo.',
      'Kod mene je Božić uvek pun ljudi, {name}. Stolica uvek ima još jedna.'
    ],
    follow: ['S kim provodiš Božić?'],
  },
  animals: {
    answers: [
      'Pasa nema na Severnom polu, {name}. Irvasi su već dovoljno ljubomorni.',
      'Imamo irvase, dvanaest vilenjaka i jednog vrlo ozbiljnog mačka u kuhinji.',,
      'Mačka je zadužena za kakao. Ne pitaj kako, radi posao.',
      'Psa nemamo, {name}. Irvasi su već dovoljno ljubomorni.'
    ],
    follow: ['Imaš li ljubimca kod kuće?'],
  },
};

export const SOCIAL_SR = {
  greet: [
    'Zdravo, {name}! Uđi, napolju je hladno, a kakao je vruć.',
    'Dobar dan, {name}! Ho ho ho, dobro došao u radionicu.',
    'Srećan Božić, {name}! Dodji bliže vatri, vilenjaci su ti sačuvali medenjak.',
  ],
  thanks: [
    'Nema na čemu, {name}! Ho ho ho.',
    'Nema na čemu, {name}. Ti si vrlo fin gost.',
  ],
  love: [
    'I ja tebe volim, {name}! Ho ho ho.',
    'Volim i ja tebe, {name}. Srećan Božić.',
  ],
  compliment: [
    'Hvala, {name}! Brada je moja, ali kompliment ide celoj radionici.',
    'Ho ho ho, {name}, sad si me zasmejao. Vilenjaci će misliti da je opet pao keks.',
  ],
  goodbye: [
    'Doviđenja, {name}! Pazi na prste kad pališ sveće.',
    'Laku noć, {name}. Ostavi kekse, ja ću se pobrinuti za ostalo.',
  ],
  rude: [
    'Ho ho, neko je pojeo previše šećera, {name}. Hajde da ostane toplo i veselo.',
    'Polako, {name}. I irvasi imaju osećanja, a kamoli ja.',
  ],
  laugh: [
    'Ho ho ho! Drago mi je da te zabavljam, {name}.',
    'Ha! {name}, bar se neko smeje u ovoj radionici.',
    'Ho ho, {name}, smeh je najbolji poklon, i ne mora ni da se pakuje.',
  ],
  joke: [
    'Šta je rekao božićni ukras jelki? Previše se kačiš. Ho ho ho!',
    'Zašto je Deda Mraz otišao kod lekara? Zbog promuklog ho ho ho glasa. Ho ho!',
    'Šta radi sneško u julu? Pudl. Vilenjaci ne vole tu šalu, ali ja je pričam svake godine.',
    'Zašto irvasi nikad ne pobede na trci u krug? Zato što stalno gledaju u moj nos, a ne u stazu.',
    'Pitao sam vilenjaka da mi ispriča vic. Dao mi je spisak poslova. Ipak je bio smešniji od mene.',
    'Šta kaže kakao šoljici? Preblizu si mi. Sada su u vezi, a ja ne mogu da spavam od njihovog šaputanja.',
    'Zašto ja nikad ne izgubim u igri skrivanja? Brada me izda svaki put, bez izuzetka.',
    'Ima moje sanke grejanje. Zove se irvas i stalno se žali da je gorivo skupo.',
    'Zašto je radionica u januaru puna nereda? Zato što svaki vilenjak prespava u nekom poklonu.',
    'Pitali su me koliko imam godina. Rekao sam: dovoljno da se sećam kada su bombone bile štapovi za hodanje.',
  ],
  song: [
    'Mogu da pevam, ali moje pevanje je uglavnom brada. Irvasi imaju bolje glasove.',
    'Zapevaj "Tiha noć", {name}, a ja ću pratiti. Samo tiho, vilenjaci spavaju.',
  ],
  smalltalk: [
    'Ho ho, topao kao svež medenjak, {name}, i zauzet kao vilenjak sa čekićem.',
    'Dobro sam, {name}, hvala što pitaš. Kakao je vruć, irvasi se ponašaju. Kako si ti?',
  ],
  followask: [
    'Ja nemam telefon, {name}, imam sanke. Smatraj da te pratim na stari način.',
    'Ho ho, pratio bih te, ali rukavice su mi loše za tapkanje. Zaprati ti radionicu, ja ću te pratiti u mislima.',
  ],
  likeask: [
    'Pritisni to srce, {name}! Svako srce greje radionicu, bar tako kažem vilenjacima.',
    'Lajkovi su lepi, {name}. Zvezde se više sijaju, a vilenjaci postanu takmičarski.',
  ],
};

export const SELF_SR = {
  name: [
    '{statedName}! Lepo ime za listu dobrih, {name}.',
    'Drago mi je, {statedName}. Zapisaću to kad budem proveravao spisak dva puta.',
  ],
  age: [
    '{years} godina, {name}? To su dobre godine. Bio sam te veličine, samo sa manjom bradom.',
    'Sa {years} godina si već dovoljno veliki da pomogneš, a dovoljno mali da veruješ u vilenjake.',
  ],
};

export const UNKNOWN_SR = [
  'Pitao si me "{quote}", a ja ću ti iskreno reći, {name}: to ne znam. Znam igračke, irvase i kakao.',
  '"{quote}" — to je van moje radionice, {name}. Vilenjaci bi znali, oni čitaju velike knjige.',
  'Čuo sam te, {name}: "{quote}". Iskren odgovor je da ne znam, i radije to kažem nego da izmislim.',
];

export const GIFTS_SR = {
  small: [
    'Hvala za {gift}, {name}! Ho ho ho.',
    '{gift}! Hvala, {name}, stavljam to na spisak dobrih dela.',
    'Ho ho, {gift} od {name}! Vilenjaci će se svađati oko toga, unapred te upozoravam.',
    '{name}, hvala ti! {gift} ide pravo na policu gde se skupila prašina i pokloni.',
    'Vidi, vidi, {gift}! Hvala, {name}, radionica je večeras bogatija.',
    'A {gift}! {name}, ti si mi upravo popravio veče, hvala ti.',
    'Ho ho ho! {name} šalje {gift}. Irvasi su već čuli i okrenuli se.',
    '{name}, hvala za {gift}. Zapisujem te zlatnim slovima, ili bar crvenim.',
    'Taj {gift} od {name} ide pored vatre, gde se vidi, hvala ti!',
    'Ho ho, {gift}! {name}, pokloni su moja slaba tačka, a ti to znaš.',
    'Hvala, {name}! Ovakav {gift} nisam dobio od prošlog Božića.',
    '{gift} od {name}! Sad moram da priznam vilenjacima da sam bogatiji od njih.',
  ],
  mid: [
    'Ho ho, {gift} za Deda Mraza! Hvala, {name}, vilenjaci su već ljubomorni.',
    'Hvala ti, {name}! {gift} ide pravo pored kakaa.',
    '{name}, pa to je {gift}! Cela radionica je zastala na trenutak. Hvala ti!',
    'Ho ho ho, {gift}! {name}, ti se ovako ne šališ, vidim. Hvala!',
    'A {gift} od {name}! Sad ću morati da obavestim Gospođu Mraz, a ona vodi računa.',
    '{name}, hvala! {gift} je stigao baš kad je trebao, radionica već peva.',
    'Ho ho! {gift} od {name}! Kaži mi da nisi potrošio sve pare na mene.',
    '{name} šalje {gift}! Vilenjaci su prestali da rade. To se skoro ne dešava.',
    'Hvala, {name}! Ovakav {gift} se prepričava po celom Severnom polu.',
    '{gift} od {name}! Ho ho ho, sad mi je jasno zašto si mi omiljeni gledalac.',
    'Pa dobro, {name}, {gift}! Ovo je već ozbiljna količina dobrote.',
    'Hvala ti, {name}! {gift} je stigao, a sa njim i osmeh na moje stare lice.',
  ],
  big: [
    '{gift}! Ho ho ho, {name}, ovo je poklon za pamćenje. Cela radionica je stala da vidi.',
    'Pa to je {gift}! Hvala, {name}, sad ću morati da otvorim poseban džak.',
    '{name}! {gift}! Ostao sam bez reči, a pričam već sedamnaest stotina godina.',
    'Ho ho ho, {name}, {gift}! Zvona u radionici su zazvonila sama od sebe. Nisam ja.',
    'A {gift} od {name}! Ovo je poklon koji ide u priču koju ću pričati cele zime.',
    '{name}, {gift}! Sanke su se same naklonile, a one to ne rade nikome.',
    'Ho ho! {gift} od {name}! Gospođa Mraz će ovo čuti, i odobriće.',
    '{gift} od {name}! Sad mi je jasno da si ti razlog zašto Božić još postoji.',
    '{name} šalje {gift}! Vilenjaci su počeli da pevaju, iako niko nije tražio.',
    '{gift}! Hvala, {name}, radionica večeras izgleda kao da je Božić već stigao.',
  ],
  streak: [
    '{count} puta {gift}, {name}! Ho ho ho, vilenjaci više ne mogu da broje.',
    'Gledajte svi: {count} puta {gift} od {name}! Hvala ti, prijatelju.',
    '{name} ne staje! {count} {gift} zaredom! Vilenjaci su počeli kolo da igraju.',
    'Ho ho ho, {name}, to je {count} {gift}! Neko neka zaustavi ovog plemenitog čoveka!',
    '{count} {gift} od {name}! Ti si sam celo tržište Božića.',
    'Radionica se trese, {name} je poslao {count} {gift}! Fenomenalno.',
    '{name}, {count} {gift}! Ponestalo je konfeta, vilenjaci su prešli na brašno.',
    'Još malo pa {count} {gift} od {name}! Spremam ti posebno mesto u sankama.',
    '{count} {gift}, {name}! Ovakvu velikodušnost pamtim još od prošlog veka.',
    'Ho ho, {name}, {count} {gift}! Sad ću morati da napišem pesmu o tebi.',
  ],
};

/** Ponekad uz poklon ide i pitanje, da razgovor ne stane. */
export const GIFT_ASK_SR = [
  'Šta ti je na spisku ove godine, {name}?',
  'Reci mi, {name}, jesi li bio dobar?',
  'Koji ti je omiljeni deo Božića, {name}?',
  'Dobijaju li irvasi šargarepu od tebe, {name}?',
  'A šta ti piješ večeras, {name}? Kakao, nadam se.',
];

export const SAFE_SR = [
  'To je veliko pitanje, {name}, a ja sam samo stari čovek sa sankama. Hajde da pričamo o nečemu veselijem.',
  'Ho ho, teška pitanja ostavljam pametnijima od sebe, {name}. Reci mi radije kakva ti je noć.',
];

export const TOPIC_SR_FALLBACK = {
  answers: ['To je zanimljivo, {name}. Radionica se time ne bavi, ali Božić se svejedno bliži.'],
  follow: ['Reci mi nešto lepo o svom danu.'],
};

export function serbianForTopic(id) {
  return TOPIC_SR[id] || TOPIC_SR_FALLBACK;
}

const SR_NUMBERS = ['nula', 'jedna', 'dve', 'tri', 'četiri', 'pet', 'šest', 'sedam', 'osam', 'devet', 'deset', 'jedanaest', 'dvanaest'];

/** 9 -> "devet", so a Serbian age line does not mix languages. */
export function srNumberWord(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n <= 12 ? SR_NUMBERS[n] : String(value);
}

/** Serbian follow-up questions, so a Serbian answer never ends in English. */
export const FOLLOW_UP_QUESTIONS_SR = [
  'A šta bi ti voleo za Božić, {name}?',
  'Reci mi, {name}, jesi li bio dobar ove godine?',
  'Kakvo je vreme kod tebe, {name}?',
  'Jesi li već okitio jelku, {name}?',
  'Koje ti je omiljeno božićno jelo, {name}?',
  'Voliš li više medenjake ili keks, {name}?',
];

/**
 * A plain statement is not a question and not a greeting, but silence made the
 * stream feel dead. Santa reacts to what was said and asks for more.
 */
export const STATEMENT_SR = [
  'Ho ho, {name}, sad si mi privukao pažnju. Reci mi više o tome.',
  '„{quote}“? To večeras nisam očekivao, {name}. Nastavi, slušam.',
  'Zapisujem to, {name}. Vilenjaci će o tome raspravljati celo veče.',
  'E, to je tema, {name}. Šta se tačno desilo?',
  'Dobro zvuči, {name}. Ja sam samo deda sa sankama, ali umem da slušam.',
  'Ho ho, {name}, ti si mi večeras omiljeni sagovornik. Reci mi još nešto.',
  'Aha! Znači tako stoje stvari, {name}. A šta ti misliš o tome?',
  'Vidiš, {name}, ja znam sve o poklonima, a ti očigledno znaš nešto što ja ne znam. Pričaj.',
  '{name}, ti si mi upravo popravio veče. Šta još ima novo kod tebe?',
  'U radionici se ovakve stvari prepričavaju nedeljama, {name}. Daj mi još jedan detalj.',
];

export const EMOJI_SR = [
  'Vidim srca, {name}! Ho ho ho, i ja tebi šaljem jedno veliko.',
  'Ho ho, {name}, emoji govori više od reči. Primljeno!',
  '{name}, ta poruka je stigla bez reči, ali srce se vidi. Hvala!',
];

// Santa reads Serbian letters out loud too, before he answers them.
export const LETTER_SR = [
  '{name} piše: „{quote}“',
  'Stiže pismo. {name} piše: „{quote}“',
  'Evo pisma — {name} piše: „{quote}“',
  'Čitam: {name} piše „{quote}“',
  'Još jedno pismo. {name} piše: „{quote}“',
  'Pismo od {name}: „{quote}“',
];

// Short, funny reactions Santa uses right after reading a letter out loud.
export const LETTER_REACT_SR = [
  'Ho ho, ovo pismo ide pravo na zid radionice.',
  'Vilenjaci će ovo prepisivati cele nedelje.',
  'Hvala ti, {name}, ovo mi je popravilo bradu.',
  'Ovo je bolje od bilo kog spiska želja, {name}.',
];
