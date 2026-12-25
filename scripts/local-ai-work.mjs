/**
 * Sample replies about sources and about a piece of the creator's work, for
 * scripts/local-ai.mjs. They read the request the app really built, so quotes
 * are really in the sources and numbers really stand for something. Each answer
 * also has one made-up price, to show what happens without a source.
 */
const block = (user, label) =>
  user.match(new RegExp(`${label}[^\\n]*:\\n"""\\n([\\s\\S]*?)\\n"""`))?.[1] ??
  '';

const sentences = (text) =>
  text
    .split(/\n+|(?<=[.!?।])\s+/u)
    .map((sentence) => sentence.trim())
    .filter(Boolean);

const sourcesOf = (user) =>
  [
    ...user.matchAll(/^SOURCE (S\d+) \([^\n]*\):\n"""\n([\s\S]*?)\n"""/gm),
  ].flatMap(([, label, text]) =>
    sentences(text).map((sentence) => ({ label, sentence })),
  );

const numbersIn = (text) => text.match(/\d+/g) ?? [];
const longWords = (text) =>
  new Set(text.toLowerCase().match(/\p{L}{4,}/gu) ?? []);

/** Every sentence with a number, and the source sentence that is about it. */
export const sampleFacts = (user, text) => {
  const sources = sourcesOf(user);
  return sentences(text)
    .filter((sentence) => numbersIn(sentence).length > 0)
    .map((statement) => {
      const about = longWords(statement);
      const likeness = ({ sentence }) =>
        [...longWords(sentence)].filter((word) => about.has(word)).length;
      const best = [...sources]
        .filter((source) => likeness(source) >= Math.max(2, about.size / 2))
        .sort((a, b) => likeness(b) - likeness(a))[0];
      const isSame =
        best &&
        numbersIn(statement).every((number) =>
          numbersIn(best.sentence).includes(number),
        );
      return best
        ? {
            statement,
            source: best.label,
            quote: best.sentence.split(' ').slice(0, 40).join(' '),
            verdict: isSame ? 'backed' : 'differs',
          }
        : { statement, source: '', quote: '', verdict: 'none' };
    });
};

const daysAfter = (day, count) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + count * 86_400_000)
    .toISOString()
    .slice(0, 10);

const propose = (user, actions) => {
  const asked = user.split("CREATOR'S LATEST MESSAGE:\n").at(-1);
  const today = user.match(/TODAY for the creator: (\S+?),/)?.[1];
  if (/\b(idea|another video|suggest a video)\b/i.test(asked)) {
    return {
      action: 'idea',
      why: 'Sample reason: it answers what people would ask next.',
      title: 'Sample idea: what happens after closing time',
      angle: 'A sample angle on the same place, one hour later.',
      hook: 'The doors just closed, and I am still inside.',
      shots: ['The gate closing', 'One lamp', 'Your face'],
      fill_in: 'What the guard really said.',
    };
  }
  if (
    actions.includes('scene') &&
    /\b(opening|scene|shorter|stronger)\b/i.test(asked)
  ) {
    const target = asked.match(/scene (\d+)/i)?.[1] ?? '1';
    return {
      action: 'scene',
      why: 'Sample reason: the first words are now about the viewer.',
      target,
      spoken: 'You are about to miss the best part of this place.',
      on_screen_text: 'Sample change',
      visual: 'Sample shot: walk backwards through the gate.',
    };
  }
  if (today && /\b(when|post|calendar|plan|move)\b/i.test(asked)) {
    return {
      ...(actions.includes('move')
        ? { action: 'move', target: 'P1' }
        : { action: 'plan', title: 'Sample video for the calendar' }),
      why: 'Sample reason: that evening is still free.',
      day: daysAfter(today, 5),
      time: '18:30',
    };
  }
  return { action: 'none' };
};

const noProposal = {
  ...{ action: 'none', why: '', target: '', title: '', angle: '', hook: '' },
  ...{ shots: [], effort: 'quick', spoken: '', on_screen_text: '' },
  ...{ visual: '', fill_in: '', day: '', time: '' },
};

/** The extra fields of an answer about something the creator picked. */
export const sampleWorkReply = (user, schema) => {
  const { proposal } = schema.properties;
  if (!proposal) return {};
  const known = sourcesOf(user).find(
    ({ sentence }) => numbersIn(sentence).length > 0,
  );
  const reply = [
    'Sample answer: start with the detail only you saw.',
    ...(known ? [known.sentence] : []),
    'Sample parking is 77 rupees.',
  ].join('\n');
  return {
    reply,
    facts: sampleFacts(user, reply),
    proposal: {
      ...noProposal,
      ...propose(user, proposal.properties.action.enum),
    },
  };
};

/** For the check of a whole script. */
export const sampleFactsReply = (_system, user) => ({
  facts: sampleFacts(user, block(user, 'SCRIPT')),
});
