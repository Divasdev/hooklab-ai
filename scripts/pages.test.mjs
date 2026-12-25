// Checks the built site in dist/ (run "npm run build" first): every address
// gets the right page, and search engines get the right information.
import assert from 'node:assert/strict';
import { readdir, readFile, stat } from 'node:fs/promises';

import { sampleKey, sampleLabel } from './local-ai.mjs';
import { localBillingKey, localBillingLabel } from './local-billing.mjs';
import { mailKey, mailPath } from './local-mail.mjs';

const { rewrites, headers } = JSON.parse(await readFile('vercel.json', 'utf8'));
const isFile = async (path) =>
  (await stat(`dist${path}`).catch(() => null))?.isFile() ?? false;

/** Vercel's order: a file, then a rewrite, then 404.html. */
const resolve = async (path) => {
  const direct = path.endsWith('/')
    ? `${path}index.html`
    : `${path}/index.html`;
  if (await isFile(direct)) return direct;
  if (await isFile(path)) return path;
  const rule = rewrites.find(({ source }) =>
    new RegExp(
      `^${source.replace('/:path*', '(?:/.*)?').replace(/:\w+/g, '[^/]+')}$`,
    ).test(path),
  );
  return rule?.destination ?? '/404.html';
};

const appPages = [
  ...['/app', '/app/create', '/app/plan', '/app/library', '/app/setup'],
  ...['/login', '/signup', '/forgot-password', '/reset-password'],
  ...['/auth/callback', '/onboarding', '/dashboard', '/studio/hooks'],
  ...['/projects', '/projects/7f1c2a34-0000-4000-8000-000000000001'],
  ...['/creator-profile', '/settings', '/app/scripts', '/studio/scripts'],
  ...['/team', '/join', '/review'],
  ...['/deals', '/deals/7f1c2a34-0000-4000-8000-000000000001'],
  '/deals/media-kit',
];
for (const path of appPages) {
  assert.equal(await resolve(path), '/app/index.html', path);
}
// A page the app knows but Vercel doesn't would break on refresh.
const routes = await readFile('src/config/routes.ts', 'utf8');
for (const [, path] of routes.matchAll(/'(\/[a-z-/]+)'/g)) {
  assert.equal(await resolve(path), '/app/index.html', `${path} in routes.ts`);
}
assert.equal(await resolve('/s'), '/api/share');
for (const path of [
  ...['/nope', '/for/nope', '/apple', '/app.php'],
  ...['/projects/a/b', '/studio', '/auth', '/login/x', '/studio/scripts/a'],
  // The secret of such a link belongs behind the "#", never in the path.
  ...['/team/a', '/join/a', '/review/a'],
  ...['/deals/a/b', '/dealsx'],
]) {
  assert.equal(await resolve(path), '/404.html', `${path} is not found`);
}

// Pages behind a secret link stay out of search engines.
for (const path of ['/join', '/review']) {
  const sent = headers
    .filter(({ source }) => new RegExp(`^${source}$`).test(path))
    .flatMap((rule) => rule.headers);
  assert.ok(
    sent.some(
      ({ key, value }) => key === 'X-Robots-Tag' && /noindex/.test(value),
    ),
    `${path} is not indexed`,
  );
}

const sitemap = await readFile('dist/sitemap.xml', 'utf8');
const pages = [...sitemap.matchAll(/<loc>https:\/\/[^/]+([^<]*)<\/loc>/g)].map(
  ([, path]) => path,
);
assert.ok(pages.includes('/') && pages.includes('/for/travel'));

const seen = { title: new Set(), description: new Set() };
for (const path of pages) {
  const html = await readFile(`dist${await resolve(path)}`, 'utf8');
  const title = html.match(/<title>([^<]+)<\/title>/)?.[1];
  const description = html.match(
    /<meta\s+name="description"\s+content="([^"]+)"/,
  )?.[1];
  assert.ok(title && !seen.title.has(title), `${path} has its own title`);
  assert.ok(
    description && !seen.description.has(description),
    `${path} has its own description`,
  );
  seen.title.add(title);
  seen.description.add(description);
  assert.match(
    html,
    new RegExp(`rel="canonical" href="https://[^/"]+${path}"`),
    `${path} names itself as the original`,
  );
  assert.doesNotMatch(html, /noindex/, `${path} can be found`);
  assert.equal(html.match(/<h1[\s>]/g)?.length, 1, `${path} has one heading`);
}

for (const path of ['/app/index.html', '/404.html']) {
  const html = await readFile(`dist${path}`, 'utf8');
  assert.match(html, /name="robots" content="noindex"/, path);
  assert.doesNotMatch(html, /rel="canonical"/, path);
}

// What is only for a developer's computer must not be in what visitors get.
const built = (await readdir('dist', { recursive: true })).filter((file) =>
  /\.(js|html|css|json)$/.test(file),
);
for (const file of built) {
  const content = await readFile(`dist/${file}`, 'utf8');
  for (const mark of [
    ...[sampleKey, sampleLabel, 'data-local-mode', mailKey, mailPath],
    ...[localBillingKey, localBillingLabel],
    ...['sb_publishable_local_test_key', 'creator@example.com'],
  ]) {
    assert.ok(!content.includes(mark), `dist/${file} contains "${mark}"`);
  }
}

console.log(`${pages.length} public pages, the app shell and 404 are correct.`);
