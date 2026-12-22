import assert from 'node:assert/strict';

// Any request to another server while drawing would leak the hook's text.
const requests = [];
globalThis.fetch = async (url) => {
  requests.push(String(url));
  throw new Error('No network in this test');
};
const { buildSharePageHtml, renderShareImage } =
  await import('../src/server/sharePreview.ts');

const hook = {
  text: 'Pilots don’t panic when an engine fails. <script>alert(1)</script> Here’s why.',
  framework: 'BOLD CLAIM',
  platform: 'TikTok',
};

const html = buildSharePageHtml(hook, 'https://hooklab.example');
assert.ok(!html.includes('<script>alert(1)</script>'), 'Hook text is escaped');
assert.match(
  html,
  /property="og:image" content="https:\/\/hooklab\.example\/api\/og\?h=/,
);
assert.match(html, /name="twitter:card" content="summary_large_image"/);
assert.match(
  html,
  /location\.replace\("https:\/\/hooklab\.example\/app\/create\?h=/,
);
assert.ok(
  !/location\.replace\([^)]*<\//.test(html),
  'Redirect script cannot close its tag',
);

const png = await renderShareImage(hook);
assert.equal(png.subarray(1, 4).toString(), 'PNG');
assert.equal(png.readUInt32BE(16), 1200);
assert.equal(png.readUInt32BE(20), 630);

const other = await renderShareImage({ ...hook, platform: 'YouTube Shorts' });
assert.ok(!png.equals(other), 'The bottom row is inside the picture');
const long = {
  ...hook,
  text: 'यह लाइन बहुत लंबी है और फिर भी पूरी दिखनी चाहिए। '.repeat(8),
};
assert.ok(
  !(await renderShareImage(long)).equals(
    await renderShareImage({ ...long, platform: 'YouTube Shorts' }),
  ),
  'A long hook does not push the bottom row out',
);

// The same hook gives the same picture, whatever was drawn before it.
const hindi = {
  text: 'यह लाइन बहुत लंबी है, ₹200 में पूरी दिखनी चाहिए।',
  framework: 'STAT SHOCK',
  platform: 'TikTok',
};
const first = await renderShareImage(hindi);
await renderShareImage({ ...hindi, text: 'पहाड़ों में रात आठ बजे सब बंद।' });
assert.ok(first.equals(await renderShareImage(hindi)));
assert.deepEqual(requests, [], 'Drawing a hook contacts no other server');

console.log('Share page escaping and 1200x630 preview image tests passed.');
