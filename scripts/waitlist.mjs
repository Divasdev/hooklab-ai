import { readSetting } from './env.mjs';

// Prints the Pro waitlist as CSV:  npm run waitlist > waitlist.csv
const url = (
  readSetting('UPSTASH_REDIS_REST_URL') ?? readSetting('KV_REST_API_URL')
)?.replace(/\/+$/, '');
const token =
  readSetting('UPSTASH_REDIS_REST_TOKEN') ?? readSetting('KV_REST_API_TOKEN');

if (!url || !token) {
  console.error(
    'Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN (or the KV_REST_API_* pair) to read the waitlist.',
  );
  process.exit(1);
}

const response = await fetch(`${url}/lrange/hl:waitlist/0/-1`, {
  headers: { Authorization: `Bearer ${token}` },
});
if (!response.ok) {
  console.error(`Could not read the waitlist (HTTP ${response.status}).`);
  process.exit(1);
}

const { result } = await response.json();
console.log('email,source,joined_at');
for (const entry of result ?? []) {
  try {
    const { email, source, at } = JSON.parse(entry);
    console.log(
      [email, source, at]
        .map((value) => `"${String(value).replace(/"/g, '""')}"`)
        .join(','),
    );
  } catch {
    /* Skip anything that is not a waitlist entry. */
  }
}
console.error(`${(result ?? []).length} on the waitlist.`);
