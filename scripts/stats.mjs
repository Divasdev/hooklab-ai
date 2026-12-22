import { readSetting } from './env.mjs';

// Is it working? Prints daily totals and how many people come back:
//   npm run stats          the last 14 days
//   npm run stats -- 30    the last 30 days
// Only totals are printed. The hashed browser ids are compared here and never
// shown or written anywhere.
const events = {
  setup_done: 'Setups',
  ideas_made: 'Ideas',
  hooks_made: 'Hooks',
  ask_answered: 'Answers',
  hook_copied: 'Copied',
  hook_posted: 'Posted',
  hook_bad: 'Bad',
  plan_made: 'Plans',
  voice_made: 'Voices',
  app_error: 'Errors',
};
const details = {
  setup_done: [
    'What people make',
    [
      'travel',
      'food',
      'fitness',
      'education',
      'finance',
      'tech',
      'beauty',
      'gaming',
      'comedy',
      'family',
      'business',
      'lifestyle',
      'other',
    ],
  ],
  hook_bad: [
    'Why a hook was bad',
    ['off_topic', 'made_up', 'sounds_ai', 'language'],
  ],
};

const url = (
  readSetting('UPSTASH_REDIS_REST_URL') ?? readSetting('KV_REST_API_URL')
)?.replace(/\/+$/, '');
const token =
  readSetting('UPSTASH_REDIS_REST_TOKEN') ?? readSetting('KV_REST_API_TOKEN');
if (!url || !token) {
  console.error(
    'Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN (or the KV_REST_API_* pair) to read the counts.',
  );
  process.exit(1);
}

const redis = async (commands) => {
  const response = await fetch(`${url}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(commands),
  });
  if (!response.ok) {
    console.error(`Could not read the counts (HTTP ${response.status}).`);
    process.exit(1);
  }
  return (await response.json()).map(({ result }) => result);
};

// Counts are kept for 40 days.
const span = Math.min(Math.max(Number(process.argv[2]) || 14, 1), 39);
const dayAgo = (count) =>
  new Date(Date.now() - count * 86_400_000).toISOString().slice(0, 10);
const days = Array.from({ length: span }, (_, index) => dayAgo(index));
const names = Object.keys(events);

const totals = await redis([
  [
    'MGET',
    ...days.flatMap((day) => names.map((name) => `hl:e:${day}:${name}`)),
  ],
  ...days.flatMap((day) => [
    ['SCARD', `hl:u:${day}:active`],
    ['SCARD', `hl:u:${day}:value`],
  ]),
]);
const counts = totals[0].map((value) => Number(value ?? 0));
const table = days.map((day, index) => [
  day,
  totals[1 + index * 2],
  totals[2 + index * 2],
  ...counts.slice(index * names.length, (index + 1) * names.length),
]);
const heading = ['Day (UTC)', 'People', 'Got value', ...Object.values(events)];
const widths = heading.map((title, column) =>
  Math.max(title.length, ...table.map((row) => String(row[column]).length)),
);
for (const row of [heading, ...table]) {
  console.log(
    row
      .map((cell, column) =>
        column === 0
          ? String(cell).padEnd(widths[column])
          : String(cell).padStart(widths[column]),
      )
      .join('  '),
  );
}

for (const [event, [title, options]] of Object.entries(details)) {
  const [values] = await redis([
    [
      'MGET',
      ...options.flatMap((option) =>
        days.map((day) => `hl:e:${day}:${event}:${option}`),
      ),
    ],
  ]);
  const sums = options
    .map((option, index) => [
      option,
      values
        .slice(index * days.length, (index + 1) * days.length)
        .reduce((sum, value) => sum + Number(value ?? 0), 0),
    ])
    .filter(([, sum]) => sum > 0)
    .sort((a, b) => b[1] - a[1]);
  if (sums.length > 0) {
    console.log(
      `\n${title}: ${sums.map(([name, sum]) => `${name} ${sum}`).join(', ')}`,
    );
  }
}

// The number to watch: of the people who copied or posted a hook 7 to 13 days
// ago, how many opened HookLab again in the 7 days after that week.
const week = (kind, from) =>
  Array.from(
    { length: 7 },
    (_, index) => `hl:u:${dayAgo(from + index)}:${kind}`,
  );
const [before, since] = await redis([
  ['SUNION', ...week('value', 7)],
  ['SUNION', ...week('active', 0)],
]);
const active = new Set(since);
const back = before.filter((id) => active.has(id)).length;
console.log(
  before.length === 0
    ? '\nCame back: nobody copied or posted a hook 7 to 13 days ago, so there is nothing to measure yet.'
    : `\nCame back: ${back} of the ${before.length} people who copied or posted a hook 7 to 13 days ago used HookLab again in the last 7 days (${Math.round((back / before.length) * 100)}%).${before.length < 30 ? ' Too few people to rely on yet.' : ''}`,
);
