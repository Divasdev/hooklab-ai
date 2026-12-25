/**
 * Sample replies in place of the AI, for local work and tests only. The app
 * still builds its real request and sends it; this stands where the internet
 * would be and answers in the provider's format. The site therefore runs its
 * own validation, limits, retries and parsing, and no key or quota is used.
 *
 * Nothing in src/ or api/ knows this file, so a deployed site can't turn it on.
 * The same request always gets the same reply, and each one says "Sample".
 */
import { sampleFactsReply, sampleWorkReply } from './local-ai-work.mjs';

export const sampleKey = 'local-sample-ai';
export const sampleLabel = 'Sample AI: replies are made up on this computer';

const frameworks = [
  ...['CURIOSITY GAP', 'BOLD CLAIM', 'PATTERN INTERRUPT', 'STORY OPEN'],
  ...['CONTROVERSY', 'STAT SHOCK', 'DIRECT CALLOUT', 'COLD OPEN'],
  ...['QUESTION HOOK', 'STAKES FIRST'],
];

const languageOf = (prompt) =>
  /Devanagari script|Language: Hindi\b/.test(prompt)
    ? 'Hindi'
    : /Hinglish/.test(prompt)
      ? 'Hinglish'
      : 'English';

/** The text between """ marks, or the whole prompt when there are none. */
const quoted = (prompt) =>
  [...prompt.matchAll(/"""\n([\s\S]*?)\n"""/g)].map(([, text]) => text.trim());

const words = (text) => text.replace(/\s+/g, ' ').trim().split(' ');
/** A few words of the creator's own text, without a cut-off number. */
const topicOf = (text, count = 7) =>
  words(text)
    .slice(0, count)
    .join(' ')
    .replace(/[.,:;!?।"“”]+$/u, '');

const hookLines = {
  English: (topic) => [
    `Nobody told me this about ${topic}.`,
    `${topic}: most people get it wrong.`,
    `Stop. Look at this before ${topic}.`,
    `I was sure about ${topic}, until the first evening.`,
    `Unpopular opinion: ${topic} is not for everyone.`,
    `The strangest part of ${topic} is the quiet one.`,
    `If you are thinking about ${topic}, wait.`,
    `The door closed, and ${topic} began.`,
    `Would you still choose ${topic} after this?`,
    `One mistake can ruin ${topic}.`,
  ],
  Hinglish: (topic) => [
    `${topic}, par ye baat kisi ne nahi batayi.`,
    `${topic}: zyada log yahin galti karte hain.`,
    `Ruko. ${topic} se pehle ye dekho.`,
    `Mujhe laga ${topic} easy hoga, phir shaam ho gayi.`,
    `Sach bolun? ${topic} sabke liye nahi hai.`,
    `${topic} ka sabse ajeeb hissa sabse shaant tha.`,
    `Agar tum ${topic} soch rahe ho, toh ek minute.`,
    `Darwaza band hua, aur ${topic} shuru.`,
    `Iske baad bhi tum ${topic} chunoge?`,
    `Ek galti, aur ${topic} kharab.`,
  ],
  Hindi: () => [
    'यह बात किसी ने नहीं बताई।',
    'ज़्यादातर लोग यहीं गलती करते हैं।',
    'रुकिए। पहले यह देखिए।',
    'मुझे लगा यह आसान होगा, फिर शाम हो गई।',
    'सच कहूँ? यह सबके लिए नहीं है।',
    'सबसे अजीब हिस्सा सबसे शांत था।',
    'अगर आप यही सोच रहे हैं, तो ठहरिए।',
    'दरवाज़ा बंद हुआ, और कहानी शुरू हुई।',
    'क्या इसके बाद भी आप यही चुनेंगे?',
    'एक गलती, और सब बिगड़ गया।',
  ],
};

const scoresFor = (index) => ({
  curiosity: 90 - index * 3,
  clarity: 70 + ((index * 7) % 25),
  scroll_stop: 88 - ((index * 5) % 30),
  platform_fit: 75 + ((index * 3) % 20),
});

const sampleHooks = (source, language) =>
  hookLines[language](topicOf(source)).map((text, index) => ({
    framework: frameworks[index],
    text,
    // Names the topic words, as a real reply about this script would.
    why: `Sample reason about ${topicOf(source, 14)}.`,
    on_screen_text:
      language === 'Hindi' ? 'पहले यह देखिए' : `Sample text ${index + 1}`,
    visual: 'Sample shot: the creator holds the phone at arm’s length.',
    scores: scoresFor(index),
    best_pick: index === 0,
  }));

const ideaLines = {
  English: (n, focus) => ({
    title: `Sample idea ${n}: ${focus}`,
    angle: `A sample angle on ${focus}, told from one small detail.`,
    hook: `This is the part of ${focus} nobody films.`,
    shots: ['Open on your hands', 'Walk into the light', 'End on your face'],
    fill_in: 'The price you really paid.',
  }),
  Hinglish: (n, focus) => ({
    title: `Sample idea ${n}: ${focus}`,
    angle: `Ek chhoti detail se ${focus} ki sample kahani.`,
    hook: `${focus} ka ye hissa koi film nahi karta.`,
    shots: ['Haathon se shuru karo', 'Roshni mein chalo', 'Chehre par khatam'],
    fill_in: 'Asli kharcha kitna hua.',
  }),
  Hindi: (n) => ({
    title: `नमूना विचार ${n}`,
    angle: 'एक छोटी बात से शुरू होने वाली नमूना कहानी।',
    hook: 'यह हिस्सा कोई नहीं दिखाता।',
    shots: ['हाथों से शुरू करें', 'रोशनी में चलें', 'चेहरे पर ख़त्म करें'],
    fill_in: 'असली खर्च कितना हुआ।',
  }),
};
const sceneLines = {
  English: [
    () => 'This is where the sample story starts.',
    () => 'First, look at the bill. I paid ___ for this.',
    (n) => `Then step ${n}: slow down and look at the small things.`,
    () => 'And that is the part I would do again tomorrow.',
  ],
  Hinglish: [
    () => 'Yahan se sample kahani shuru hoti hai.',
    () => 'Pehle bill dekho. Maine iske ___ diye.',
    (n) => `Phir step ${n}: thoda ruko, chhoti cheezein dekho.`,
    () => 'Aur yahi hissa main kal phir se karunga.',
  ],
  Hindi: [
    () => 'यहाँ से नमूना कहानी शुरू होती है।',
    () => 'पहले बिल देखिए। मैंने इसके ___ दिए।',
    () => 'फिर थोड़ा रुकिए और छोटी चीज़ें देखिए।',
    () => 'और यही हिस्सा मैं कल फिर करूँगा।',
  ],
};

/** Every platform gets other words, so a mix-up between them would show. */
const postLines = {
  English: (platform, topic, turn) => ({
    titles: [1, 2, 3].map((n) => `Sample title ${n + turn}: ${topic}`),
    caption: `Sample ${turn ? 'rewrite' : 'text'} for ${platform}.\nWhat would you do?`,
    script: `Sample opening for ${platform}${turn ? ', again' : ''}.\n\nThen the one thing nobody shows.\n\nAnd that is why it stays with you.`,
    slide: (n) => ({
      heading: `Sample slide ${n + turn}`,
      text: 'One small thing to look at.',
    }),
  }),
  Hinglish: (platform, topic, turn) => ({
    titles: [1, 2, 3].map((n) => `Sample title ${n + turn}: ${topic}`),
    caption: `${platform} ke liye sample ${turn ? 'naya text' : 'text'}.\nAap kya karte?`,
    script: `${platform} ki sample shuruaat${turn ? ', phir se' : ''}.\n\nPhir wo cheez jo koi nahi dikhata.\n\nAur isliye ye yaad rehta hai.`,
    slide: (n) => ({
      heading: `Sample slide ${n + turn}`,
      text: 'Ek chhoti cheez dekhne ke liye.',
    }),
  }),
  Hindi: (platform, topic, turn) => ({
    titles: ['पहला', 'दूसरा', 'तीसरा'].map(
      (word) => `नमूना शीर्षक, ${word}${turn ? ' नया' : ''}`,
    ),
    caption: `${platform} के लिए नमूना ${turn ? 'नया विवरण' : 'विवरण'}।\nआप क्या करते?`,
    script: `नमूना शुरुआत${turn ? ', फिर से' : ''}।\n\nफिर वह बात जो कोई नहीं दिखाता।\n\nऔर इसलिए यह याद रहता है।`,
    slide: () => ({
      heading: turn ? 'नई नमूना स्लाइड' : 'नमूना स्लाइड',
      text: 'देखने के लिए एक छोटी बात।',
    }),
  }),
};
const samplePost = (platform, system, user, turn = 0) => {
  const { titles, caption, script, slide } = postLines[languageOf(system)](
    platform,
    topicOf(quoted(user)[0] ?? '', 5),
    turn,
  );
  return {
    ...{ titles, caption, script },
    hashtags: ['SampleTag', platform.replace(/\s/g, ''), 'YourPlace'],
    slides: [1, 2, 3, 4, 5].map(slide),
  };
};

const formats = [
  ...['Cost breakdown', 'Day in the life', 'Mistake story'],
  ...['Quick tip', 'Before and after', 'Myth check', 'Question and answer'],
];

const sampleGoals = ['reach', 'trust', 'connect', 'convert'];
/** New ones each time: a title the request already names is left out. */
const sampleVideos = (count, system, user) => {
  const line = ideaLines[languageOf(system)];
  const wanted = system.match(/Use only ((?:"\w+"(?:, )?)+)/)?.[1];
  const purposes = wanted?.match(/\w+/g) ?? sampleGoals;
  const efforts = /Every video must be "quick"/.test(system)
    ? ['quick']
    : /No video is "big"/.test(system)
      ? ['quick', 'medium']
      : ['quick', 'quick', 'medium', 'big'];
  const videos = [];
  for (let number = 1; videos.length < count; number += 1) {
    const index = videos.length;
    const video = line(number, topicOf(focusOf(user), 6));
    if (user.includes(video.title)) continue;
    videos.push({
      ...video,
      format: formats[index % formats.length],
      effort: efforts[index % efforts.length],
      purpose: purposes[index % purposes.length],
    });
  }
  return videos;
};

const focusOf = (prompt) =>
  prompt.match(
    /(?:right now|STARTING POINT|should be about|SERIES ABOUT):\s*(.+)/,
  )?.[1] ?? 'your next video';

/** Where the creator's own results were sent along, the first idea uses one. */
const withWin = (videos, item) =>
  item.properties.builds_on
    ? videos.map((video, index) => ({
        ...video,
        builds_on: index === 0 ? 'W1' : 'none',
      }))
    : videos;

/** One reply per response schema, found by the fields that schema asks for. */
const replies = {
  hooks: (system, user) => ({
    hooks: sampleHooks(quoted(user)[0] ?? user, languageOf(system)),
  }),
  roast: (system, user) => ({
    roast: {
      grade: 'C+',
      bullets: [
        'Sample: the point arrives late.',
        'Sample: the first words could belong to any video.',
        'Sample: nothing is left open.',
        'Sample: the line is long to say in one breath.',
      ],
      biggest_fix: 'Sample: start with the detail only you saw.',
    },
    hooks: sampleHooks(quoted(user)[0] ?? user, languageOf(system)),
  }),
  winner: (system, user) => {
    const [first = '', second = ''] = quoted(user);
    const winner = first.length <= second.length ? 'A' : 'B';
    const verdict = (reason) => ({ winner, reason: `Sample: ${reason}` });
    return {
      winner,
      confidence: 71,
      summary: `Sample verdict: Hook ${winner} is quicker to say.`,
      analysis: {
        clarity: verdict('one idea in one breath.'),
        curiosity: verdict('it leaves the ending open.'),
        emotion: verdict('it names a feeling.'),
        retention: verdict('the answer comes later.'),
      },
      improvedHook: winner === 'A' ? first : second,
    };
  },
  scores: (system, user) => {
    if (/^Write one new /m.test(system)) {
      const [source, old] = quoted(user);
      const lines = hookLines[languageOf(system)](topicOf(source));
      const at = (lines.indexOf(old) + 1) % lines.length;
      return {
        ...sampleHooks(source, languageOf(system))[at],
        text: lines[at],
      };
    }
    const line = quoted(user).at(-1) ?? user.trim();
    const custom = system.match(/what the creator asked for: "(.+?)"\./)?.[1];
    const shorter = /Direction: Shorter/.test(system);
    const text = shorter
      ? words(line).slice(0, 6).join(' ')
      : `${line.replace(/[.!?।…]+$/u, '')}${custom ? ' (sample change)' : '…'}`;
    return {
      text,
      why: 'Sample reason: the ending stays open.',
      on_screen_text: 'Sample text',
      visual: 'Sample shot: a close-up of the detail.',
      scores: scoresFor(shorter ? 1 : 2),
    };
  },
  outline: (system, user) => ({
    outline: {
      hook_recap: quoted(user)[0] ?? '',
      beats: ['SETUP', 'TENSION', 'TURN', 'PAYOFF'].map((label, index) => ({
        label,
        duration_hint: `0:${String(5 + index * 8).padStart(2, '0')}-0:${String(13 + index * 8).padStart(2, '0')}`,
        description: `Sample beat ${index + 1}: one thing the viewer sees.`,
      })),
      cta_suggestion: 'Sample close: ask what they would do.',
    },
  }),
  scenes: (system, user, schema) => {
    const language = languageOf(system);
    const { minItems: count } = schema.properties.scenes;
    const parts = quoted(user);
    const hook = /OPENING LINE:/.test(user) ? parts.at(-1) : '';
    const lines = sceneLines[language];
    const wantsCta = /CALL TO ACTION: /.test(user);
    const scenes = Array.from({ length: count }, (_, index) => ({
      part:
        index === 0
          ? 'opening'
          : wantsCta && index === count - 1
            ? 'cta'
            : index === count - (wantsCta ? 2 : 1)
              ? 'payoff'
              : 'body',
      spoken:
        index === 0 && hook ? hook : lines[index % lines.length](index + 1),
      on_screen_text:
        language === 'Hindi' ? `दृश्य ${index + 1}` : `Sample ${index + 1}`,
      visual:
        language === 'Hindi'
          ? 'नमूना शॉट: हाथ में फ़ोन।'
          : `Sample shot ${index + 1}: hands, then the place.`,
      fill_in: index === 1 ? 'The real amount you paid.' : '',
    }));
    return { title: `Sample script: ${topicOf(parts[0] ?? '', 6)}`, scenes };
  },
  scene: (system, user) => {
    const language = languageOf(system);
    const now = quoted(user).at(-1) ?? '';
    const spoken = /about two thirds of the words/.test(system)
      ? words(now)
          .slice(0, Math.max(3, Math.ceil(words(now).length * 0.6)))
          .join(' ')
      : language === 'Hindi'
        ? 'बदला हुआ नमूना वाक्य, अब ज़्यादा साफ़।'
        : language === 'Hinglish'
          ? 'Ye sample line ab dost se baat jaisi lagti hai.'
          : 'This sample line now sounds like a friend talking.';
    return {
      scene: {
        spoken,
        on_screen_text: language === 'Hindi' ? 'नया दृश्य' : 'Sample change',
        visual:
          language === 'Hindi'
            ? 'नमूना शॉट: पास से।'
            : 'Sample shot: one step closer.',
        fill_in: '',
      },
    };
  },
  shots: (system, user, schema) => {
    const language = languageOf(system);
    const clip =
      language === 'Hindi'
        ? 'नमूना क्लिप'
        : language === 'Hinglish'
          ? 'Sample clip: haathon ka close shot'
          : 'Sample clip: your hands at work';
    return {
      shots: Array.from(
        { length: schema.properties.shots.minItems },
        (_, index) => ({
          size: ['close', 'medium', 'detail', 'wide'][index % 4],
          // One needs a tripod or a helper, so the kit rule has work to do.
          angle: ['eye', 'low', 'top', 'pov'][index % 4],
          move: ['still', 'handheld', 'push', 'follow'][index % 4],
          props: index === 1 ? 'Sample prop' : '',
          broll: [`${clip} ${index + 1}`],
        }),
      ),
    };
  },
  posts: (system, user, schema) => ({
    posts: schema.properties.posts.items.properties.platform.enum.map(
      (platform) => {
        const post = samplePost(platform, system, user);
        const noSlides = system.includes('- slides: an empty list.');
        return {
          platform,
          ...post,
          slides: platform === 'YouTube Shorts' && noSlides ? [] : post.slides,
        };
      },
    ),
  }),
  post: (system, user, schema) => {
    const [, platform] = system.match(/part of the post for (.+?), and/);
    const wish = system.match(/THE CREATOR ASKED FOR: "(.+?)"/)?.[1];
    const post = samplePost(platform, system, user, 1);
    if (wish) post.caption = `${post.caption} (${wish})`;
    return {
      post: Object.fromEntries(
        Object.keys(schema.properties.post.properties).map((name) => [
          name,
          post[name],
        ]),
      ),
    };
  },
  idea: (system, user, schema) => ({
    idea: {
      ...withWin(sampleVideos(1, system, user), schema.properties.idea)[0],
      title: `Sample replacement ${1 + (user.length % 89)}: ${topicOf(focusOf(user), 5)}`,
    },
  }),
  ideas: (system, user, schema) => ({
    ...(schema.properties.series ? { series: 'Sample series' } : {}),
    ideas: withWin(
      sampleVideos(schema.properties.ideas.minItems, system, user),
      schema.properties.ideas.items,
    ),
  }),
  videos: (system, user, schema) => ({
    theme: 'Sample week',
    videos: sampleVideos(schema.properties.videos.minItems, system, user),
  }),
  reply: (system, user, schema) => ({
    reply: 'Sample answer: film the smallest detail first, then explain it.',
    suggestions: ['What should I film first?', 'Is this idea too big?'],
    video_idea: '',
    ...sampleWorkReply(user, schema),
  }),
  facts: sampleFactsReply,
  traits: () => ({
    summary: 'Sample voice: short lines, then a turn.',
    traits: ['Opens with a small complaint', 'Keeps sentences short'],
    avoid: ['Formal greetings', 'Big promises'],
    phrases: [],
    sample: 'Sample line: this looked easy from the outside.',
  }),
};

/** Next steps for a week; the second one has a figure nobody measured. */
replies.steps = (system, user) => ({
  steps: [
    {
      step: `Sample step: film another one like “${user.match(/^1\. (.+?)\. /m)?.[1] ?? 'the first'}”.`,
      records: [1],
    },
    { step: 'Sample step: aim for 987654 views.', records: [1] },
    { step: 'Sample step: look up the missing numbers.', records: [1] },
  ],
});

export const addSampleReply = (field, reply) => {
  replies[field] = reply;
};

const answer = (body) => {
  const system = body.systemInstruction.parts[0].text;
  const user = body.contents[0].parts[0].text;
  const schema = body.generationConfig.responseSchema;
  const fields = Object.keys(schema.properties);
  const field = Object.keys(replies).find((name) => fields.includes(name));
  if (!field) throw new Error(`No sample reply for: ${fields.join(', ')}`);
  // A roast also has hooks, so the more specific field decides.
  const chosen = fields.includes('roast') ? 'roast' : field;
  return JSON.stringify(replies[chosen](system, user, schema));
};

const candidate = (text) =>
  JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] });

/** Sent in pieces, the way the provider streams, so previews are exercised. */
const streamed = (text) =>
  new Response(
    new ReadableStream({
      async start(controller) {
        const size = Math.ceil(text.length / 10);
        for (let at = 0; at < text.length; at += size) {
          const piece = candidate(text.slice(at, at + size));
          controller.enqueue(new TextEncoder().encode(`data: ${piece}\n\n`));
          await new Promise((resolve) => setTimeout(resolve, 15));
        }
        controller.close();
      },
    }),
    { headers: { 'Content-Type': 'text/event-stream' } },
  );

/**
 * Takes over fetch in this process. Requests to this computer pass; the AI
 * provider's address gets a sample; everything else is refused, so a local run
 * can't reach a real service even when a real key is lying around.
 */
export const startSampleAi = () => {
  const realFetch = globalThis.fetch;
  const state = {
    /** Every request to the AI: { system, user }. */
    requests: [],
    /** Addresses that were refused. */
    blocked: [],
    delay: 0,
    /** Set to an HTTP status to make the AI fail. */
    failWith: 0,
    stop: () => {
      globalThis.fetch = realFetch;
    },
  };
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (/^(127\.0\.0\.1|localhost|\[::1\])$/.test(url.hostname)) {
      return realFetch(input, init);
    }
    const isAi =
      url.hostname === 'generativelanguage.googleapis.com' &&
      url.searchParams.get('key') === sampleKey;
    if (!isAi) {
      state.blocked.push(url.host);
      throw new TypeError(`Local mode never contacts ${url.host}`);
    }
    const body = JSON.parse(init.body);
    state.requests.push({
      system: body.systemInstruction.parts[0].text,
      user: body.contents[0].parts[0].text,
    });
    if (state.delay) {
      await new Promise((resolve) => setTimeout(resolve, state.delay));
    }
    if (state.failWith) {
      return Response.json(
        { error: { message: 'Sample failure' } },
        { status: state.failWith },
      );
    }
    const text = answer(body);
    return url.pathname.endsWith(':streamGenerateContent')
      ? streamed(text)
      : new Response(candidate(text), {
          headers: { 'Content-Type': 'application/json' },
        });
  };
  return state;
};
