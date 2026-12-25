/** 0-9 in every script the app writes; Hindi replies may use Devanagari. */
const toAsciiDigits = (value: string): string =>
  value.replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x0966));

const numberWords: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  dozen: 12,
  fifteen: 15,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
  ek: 1,
  do: 2,
  teen: 3,
  char: 4,
  chaar: 4,
  paanch: 5,
  panch: 5,
  chhe: 6,
  saat: 7,
  aath: 8,
  nau: 9,
  das: 10,
  pandrah: 15,
  bees: 20,
  pachees: 25,
  tees: 30,
  chalis: 40,
  chalees: 40,
  pachas: 50,
  pachaas: 50,
  saath: 60,
  sattar: 70,
  assi: 80,
  nabbe: 90,
  एक: 1,
  दो: 2,
  तीन: 3,
  चार: 4,
  पाँच: 5,
  पांच: 5,
  छह: 6,
  सात: 7,
  आठ: 8,
  नौ: 9,
  दस: 10,
  पंद्रह: 15,
  बीस: 20,
  पच्चीस: 25,
  तीस: 30,
  चालीस: 40,
  पचास: 50,
  साठ: 60,
  सत्तर: 70,
  अस्सी: 80,
  नब्बे: 90,
};

/** In a source, "half the price" is enough to support "50% off". */
const looseWords: Record<string, number> = {
  half: 50,
  aadha: 50,
  aadhe: 50,
  aadhi: 50,
  आधा: 50,
  आधे: 50,
  आधी: 50,
  double: 2,
  dugna: 2,
  दोगुना: 2,
};

const multipliers: Record<string, number> = {
  k: 1_000,
  hundred: 100,
  sau: 100,
  सौ: 100,
  thousand: 1_000,
  hazaar: 1_000,
  hazar: 1_000,
  हज़ार: 1_000,
  हजार: 1_000,
  lakh: 100_000,
  लाख: 100_000,
  million: 1_000_000,
  crore: 10_000_000,
  करोड़: 10_000_000,
};

// Devanagari letters with a dot can be stored in two ways; use one everywhere.
const canonical = (value: string): string =>
  toAsciiDigits(value).normalize('NFC');
const canonicalTables = new Map(
  [numberWords, looseWords, multipliers].map((table) => [
    table,
    new Map(
      Object.entries(table).map(([word, value]) => [canonical(word), value]),
    ),
  ]),
);
const lookup = (
  table: Record<string, number>,
  word: string,
): number | undefined => canonicalTables.get(table)?.get(word.toLowerCase());

const anyOf = (words: string[]): string =>
  words
    .map(canonical)
    .sort((a, b) => b.length - a.length)
    .join('|');
// \b only knows Latin letters, so word ends are spelled out.
const wordEnd = '(?![\\p{L}\\p{M}])';
const units = anyOf([
  'percent',
  'pratishat',
  'प्रतिशत',
  'फ़ीसदी',
  'फीसदी',
  'x',
  'times',
  'guna',
  'गुना',
  ...Object.keys(multipliers),
]);
const money = anyOf([
  'rupees',
  'rupee',
  'rupaye',
  'rupay',
  'rupaiye',
  'rs',
  'dollars',
  'रुपये',
  'रुपए',
  'रुपयों',
  'रुपया',
]);
const numberPattern = new RegExp(
  `(?<![\\p{L}\\p{M}\\p{N}])([₹$€£]|rs\\.?)?\\s?` +
    `(\\d+(?:,\\d+)*(?:\\.\\d+)?|(?:${anyOf(Object.keys(numberWords))})${wordEnd})` +
    `(?:[\\s-]?(%|(?:${units})${wordEnd}))?(?:\\s?((?:${money})${wordEnd}))?`,
  'giu',
);

/** Whether a figure is still in the text, in whichever digits it is written. */
export const hasNumber = (text: string, shown: string): boolean =>
  canonical(text).includes(canonical(shown));

/** Leaves "___" where a figure was that nobody has confirmed. */
export const blankNumbers = (text: string, shown: string[]): string => {
  const wanted = new Set(shown.map((number) => canonical(number).trim()));
  if (wanted.size === 0) return text;
  // Each digit becomes one other digit, so positions are the same in both.
  const source = text.normalize('NFC');
  let result = '';
  let end = 0;
  for (const match of canonical(source).matchAll(numberPattern)) {
    const figure = match[0].trim();
    if (!wanted.has(figure)) continue;
    const start = match.index + match[0].indexOf(figure);
    result += `${source.slice(end, start)}___`;
    end = start + figure.length;
  }
  return result + source.slice(end);
};

interface FoundNumber {
  shown: string;
  /** The number as written, and with its lakh, hazaar or k applied. */
  base: number;
  value: number;
  /** Money, percentages, multiples and scaled numbers read as hard facts. */
  isClaim: boolean;
  isWord: boolean;
}

const findNumbers = (text: string): FoundNumber[] =>
  [...canonical(text).matchAll(numberPattern)].map((match) => {
    const [shown, currency, written, unit = '', cash] = match;
    const word = lookup(numberWords, written);
    const base = word ?? Number(written.replace(/,/g, ''));
    return {
      shown: shown.trim(),
      base,
      value: base * (lookup(multipliers, unit) ?? 1),
      isClaim: Boolean(currency || unit || cash),
      isWord: word !== undefined,
    };
  });

/** Words that name a number but mostly mean something else, such as "with". */
const everydayWords = new Set(
  [
    ...['one', 'two', 'ek', 'do', 'teen', 'char', 'das', 'saath'],
    ...['एक', 'दो'],
  ].map(canonical),
);

/**
 * Every number in a text that its source doesn't have, small ones too. For texts
 * about records, where "3 videos" is as much a claim as "3000 views".
 */
export const inventedNumbers = (source: string, text: string): string[] => {
  const known = new Set(
    findNumbers(source).flatMap(({ base, value }) => [base, value]),
  );
  return findNumbers(text)
    .filter(
      ({ value, shown }) =>
        !known.has(value) && !everydayWords.has(shown.toLowerCase()),
    )
    .map(({ shown }) => shown);
};

/**
 * Numbers in a hook that the creator never gave us. Invented figures are the
 * most damaging mistake the model makes, because the creator says them out
 * loud. Small plain counts ("3 mistakes", "day 1") are left alone.
 */
export const findUnsupportedNumbers = (
  source: string,
  hookText: string,
): string[] => {
  const known = new Set(
    findNumbers(source).flatMap(({ base, value }) => [base, value]),
  );
  for (const word of canonical(source).match(/[\p{L}\p{M}]+/gu) ?? []) {
    const amount = lookup(looseWords, word) ?? lookup(multipliers, word);
    if (amount) known.add(amount);
  }

  const unsupported = findNumbers(hookText)
    .filter(
      ({ value, isClaim, isWord }) =>
        (isClaim || (value > 10 && !isWord)) && !known.has(value),
    )
    .map(({ shown }) => shown);
  return [...new Set(unsupported)];
};
