/**
 * Runs after the build. Search engines and link previews mostly read plain
 * HTML, so each public page is written to its own file with its own title.
 * The app itself stays a normal browser app and is kept out of search.
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const dist = 'dist';
const serverBuild = 'node_modules/.hooklab-prerender';

const { publicPages, renderPage, site } = await import(
  pathToFileURL(join(process.cwd(), serverBuild, 'entry-server.js')).href
);
const template = await readFile(join(dist, 'index.html'), 'utf8');

const escapeHtml = (value) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** Replaces exactly one match, so a changed index.html fails the build. */
const swap = (html, pattern, value) => {
  const found = html.match(new RegExp(pattern.source, `${pattern.flags}g`));
  if (found?.length !== 1) {
    throw new Error(
      `index.html: expected one ${pattern}, found ${found?.length ?? 0}`,
    );
  }
  // A function, because "$" in a price is special in a replacement string.
  return html.replace(pattern, (...groups) => value(...groups));
};
const setContent = (html, attribute, value) =>
  swap(
    html,
    new RegExp(`(<meta\\s+${attribute}\\s+content=")[^"]*(")`),
    (_, before, after) => `${before}${escapeHtml(value)}${after}`,
  );
const structuredData =
  /\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/;

const buildPage = ({ path, title, description }, { index, content }) => {
  const url = `${site.url}${path}`;
  let html = swap(
    template,
    /<title>[^<]*<\/title>/,
    () => `<title>${escapeHtml(title)}</title>`,
  );
  html = swap(
    html,
    /(<link rel="canonical" href=")[^"]*(")/,
    (_, before, after) => `${before}${url}${after}`,
  );
  html = setContent(html, 'name="description"', description);
  for (const kind of ['og', 'twitter']) {
    html = setContent(html, `property="${kind}:url"`, url);
    html = setContent(html, `property="${kind}:title"`, title);
    html = setContent(html, `property="${kind}:description"`, description);
  }
  if (path !== '/') html = swap(html, structuredData, () => '');
  if (!index) {
    html = swap(
      html,
      /<link rel="canonical"[^>]*>/,
      () => '<meta name="robots" content="noindex" />',
    );
  }
  return swap(
    html,
    /<div id="root"><\/div>/,
    () => `<div id="root">${content}</div>`,
  );
};

const write = async (file, html) => {
  const target = join(dist, file);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, html);
};

for (const page of publicPages) {
  const content = renderPage(page.path);
  if (!content.includes('<h1')) {
    throw new Error(`${page.path} was rendered without a heading.`);
  }
  await write(
    page.path === '/' ? 'index.html' : `${page.path.slice(1)}/index.html`,
    buildPage(page, { index: true, content }),
  );
}

const home = publicPages.find(({ path }) => path === '/');
await write(
  'app/index.html',
  buildPage(
    { ...home, path: '/app', title: 'HookLab.AI' },
    { index: false, content: '' },
  ),
);
await write(
  '404.html',
  buildPage(
    { ...home, path: '/404', title: 'Page not found – HookLab.AI' },
    { index: false, content: renderPage('/404') },
  ),
);
await write(
  'sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${publicPages.map(({ path }) => `  <url><loc>${site.url}${path}</loc></url>`).join('\n')}
</urlset>
`,
);

await rm(serverBuild, { recursive: true, force: true });
console.log(`Prerendered ${publicPages.length} pages, the app shell and 404.`);
