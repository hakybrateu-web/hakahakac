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
      'Irvaši spavaju stojeći, što je dobro jer vilenjaci stalno pokušavaju da im pletu repove.',
    ],
    follow: ['Koji je tvoj omiljeni irvas?'],
  },
  gift: {
    answers: [
      'Poklone ne otkrivam unapred, {name}. To bi pokvarilo iznenađenje, a iznenađenje je pola posla.',
      'Sanke su pune, spisak je proveren dva puta, a tvoj paket je negde u sredini, umotan u crveno.',
      'Pokloni se prave cele godine. Najteže je sakriti ih od vilenjaka, koji su radoznali i imaju male ruke.',
    ],
    follow: ['Šta si poželeo ove godine?'],
  },
  santa_real: {
    answers: [
      'Dovoljno sam stvaran da pojedem četiri keksa i okrivim vilenjake, {name}.',
      'Da nisam stvaran, ko bi pojeo kekse koje ostaviš? Vilenjaci imaju alibi i nije dobar.',
    ],
    follow: ['Jesi li ostavio kekse prošle godine?'],
  },
  mrs_claus: {
    answers: [
      'Gospođa Mraz vodi radionicu, {name}. Ja sam uglavnom lice na sankama i degustator.',
      'Ona radi račune i pisma, ja radim ho ho ho. Ne pogađaj ko se više umori.',
    ],
    follow: ['Kako se zove tvoja omiljena osoba u porodici?'],
  },
  elves: {
    answers: [
      'Dvanaest vilenjaka, {name}, i svaki misli da je izmislio ukrase.',
      'Vilenjaci prave igračke, pevaju i sakriju mi naočare bar dva puta dnevno.',
    ],
    follow: ['Bi li ti bio dobar vilenjak?'],
  },
  workshop: {
    answers: [
      'Severni pol, {name}. Unutra toplo, napolju neumesno hladno.',
      'Radionica je na Severnom polu, pored parkinga za sanke i kuhinje za kakao.',
    ],
    follow: ['Pada li sneg kod tebe?'],
  },
  age: {
    answers: [
      'Sedamnaeststo nešto, {name}. Prestao sam da brojim kad su se kalendari posvađali.',
      'Stariji sam od običaja kićenja jelke, a mlađi od svojih čizama.',
    ],
    follow: ['Koliko ti imaš godina?'],
  },
  name: {
    answers: [
      'Deda Mraz, {name}. Nekima Božić Bata, a irvasima "brada".',
      'Ja sam Deda Mraz. Ovo je moja radionica, ona vatra je moja, a ti si moj gost.',
    ],
    follow: ['A kako se ti zoveš?'],
  },
  naughty: {
    answers: [
      'Proverio sam dva puta, {name}. Ti si na listi dobrih, šljokice se još suše.',
      'Lista nestašnih je uglavnom vilenjaci koji su uzeli poslednji keks. Ti nisi na njoj.',
    ],
    follow: ['Jesi li bio dobar ove godine?'],
  },
  food: {
    answers: [
      'Keks, kakao sa cimetom i medenjaci koje vilenjaci prave da se ne primeti da ih jedu.',
      'Na petom sam keksu, {name}. Kontrola kvaliteta je ozbiljan posao.',
    ],
    follow: ['Šta je tvoje omiljeno božićno jelo?'],
  },
  weather: {
    answers: [
      'Sneg pada postrance, {name}. Irvasi uživaju, vilenjaci imaju mišljenje.',
      'Napolju je sneg do članaka, a vatra radi svoj posao. Kakvo je vreme kod tebe?',
    ],
    follow: ['Koliko je hladno kod tebe?'],
  },
  time: {
    answers: [
      'Božić je ciljna linija, a radionica radi punom brzinom.',
      'Sat u radionici je uvek podešen na Božić i uvek je skoro ponoć.',
    ],
    follow: ['Brojiš i ti dane?'],
  },
  toys: {
    answers: [
      'Igračke se prave cele godine, {name}. Drvene, farbane i ponekad s točkom koji škripi namerno.',
      'Svaka igračka se testira. Uglavnom od strane vilenjaka koji bi trebalo da rade.',
    ],
    follow: ['Koju bi igračku ti napravio?'],
  },
  sleigh: {
    answers: [
      'Sanke su crvene, brze i drže se zahvaljujući dobrim namerama i vrlo dobrim šrafovima.',
      'Jedno mesto za mene, devet irvasa prtljaga i nijedan vilenjak. Ne pitaj koliko su se puta žalili.',
    ],
    follow: ['Bi li se provozao sankama?'],
  },
  chimney: {
    answers: [
      'Dimnjaci su najteži deo posla, {name}. Izgubio sam dva dugmeta i jednu kapu.',
      'Čist dimnjak je srećan dimnjak. Reci to svojima, ja sam već rekao.',
    ],
    follow: ['Ima li tvoja kuća dimnjak?'],
  },
  beard: {
    answers: [
      'Brada je stvarna, topla i puna mrvica keksa, {name}.',
      'Gospođa Mraz me šiša jednom godišnje i preti da će češće.',
    ],
    follow: ['Bi li pustio ovakvu bradu?'],
  },
  tree: {
    answers: [
      'Jelka u radionici je viša od vrata, a pola ukrasa su napravili vilenjaci.',
      'Zvezda na vrhu je starija od sanki. Proverim je svake godine i još svetli.',
    ],
    follow: ['Jesi li već okitio jelku?'],
  },
  letters: {
    answers: [
      'Pročitam svako pismo dva puta, {name}. Prvi put zbog želje, drugi put zbog rukopisa.',
      'Pisma dolaze u džakovima, a vilenjaci ih sortiraju po tome koliko su lepo napisana.',
    ],
    follow: ['Jesi li napisao pismo?'],
  },
  magic: {
    answers: [
      'Magija je uglavnom težak rad i dobar raspored, ali ne govori to deci.',
      'Sanke rade na svetlosti zvezda, kakau i jednoj vrlo staroj karti.',
    ],
    follow: ['Šta bi uradio sa malo božićne magije?'],
  },
  sleep: {
    answers: [
      'Na Badnje veče ne spavam, {name}. Dremam u sankama između krovova.',
      'Gospođa Mraz me natera da spavam u januaru. Ceo januar.',
    ],
    follow: ['Ostaješ li budan na Badnje veče?'],
  },
  school: {
    answers: [
      'I vilenjaci idu u školu, uglavnom zbog matematike i pakovanja poklona.',
      'Učenje je poklon koji sam sebi daješ. To je rekla gospođa Mraz, a ona je uvek u pravu.',
    ],
    follow: ['Koji ti je omiljeni predmet?'],
  },
  family: {
    answers: [
      'Porodica je ceo smisao praznika, {name}. Ostalo je samo ukrasni papir.',
      'Ja imam vilenjake, gospođu Mraz i devet irvasa. Glasno je, ali je dom.',
    ],
    follow: ['S kim provodiš Božić?'],
  },
  animals: {
    answers: [
      'Pasa nema na Severnom polu, {name}. Irvasi su već dovoljno ljubomorni.',
      'Imamo irvase, dvanaest vilenjaka i jednog vrlo ozbiljnog mačka u kuhinji.',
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
  joke: [
    'Šta je rekao božićni ukras jelki? Previše se kačiš. Ho ho ho!',
    'Zašto je Deda Mraz otišao kod lekara? Zbog promuklog ho ho ho glasa. Ho ho!',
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
  ],
  mid: [
    'Ho ho, {gift} za Deda Mraza! Hvala, {name}, vilenjaci su već ljubomorni.',
    'Hvala ti, {name}! {gift} ide pravo pored kakaa.',
  ],
  big: [
    '{gift}! Ho ho ho, {name}, ovo je poklon za pamćenje. Cela radionica je stala da vidi.',
    'Pa to je {gift}! Hvala, {name}, sad ću morati da otvorim poseban džak.',
  ],
  streak: [
    '{count} puta {gift}, {name}! Ho ho ho, vilenjaci više ne mogu da broje.',
    'Gledajte svi: {count} puta {gift} od {name}! Hvala ti, prijatelju.',
  ],
};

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
