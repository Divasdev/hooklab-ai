/**
 * Catches mail on this computer, for local work and tests only. The app builds
 * its real request to the mail service; this stands where the internet would be,
 * keeps the message and shows it at /__mail on the local site. Nothing is sent.
 *
 * Nothing in src/ or api/ knows this file, so a deployed site can't turn it on.
 */
export const mailKey = 'local-mail-capture';
export const mailPath = '/__mail';

const escapeHtml = (text) =>
  text.replace(/[&<>"']/g, (sign) => `&#${sign.charCodeAt(0)};`);

const page = (mails) => `<!doctype html><html lang="en"><meta charset="utf-8">
<title>Mail caught on this computer</title>
<body style="font:16px/1.6 system-ui;max-width:42rem;margin:2rem auto;padding:0 1rem">
<h1>Mail caught on this computer</h1><p>None of this was sent. ${mails.length} so far.</p>
${[...mails]
  .reverse()
  .map(
    ({ to, subject, text }) => `<article style="border-top:1px solid #999">
<h2 style="font-size:1.1rem">${escapeHtml(subject)}</h2><p>To: ${escapeHtml(to)}</p>
<p style="white-space:pre-wrap;overflow-wrap:anywhere">${escapeHtml(
      text,
    ).replace(
      /http:\/\/127\.0\.0\.1[^\s]*/g,
      (link) => `<a href="${link}">${link}</a>`,
    )}</p></article>`,
  )
  .join('')}</body></html>`;

/** Start this after the sample AI: what isn't mail goes on to whoever is next. */
export const startLocalMail = (onMail = () => {}) => {
  const nextFetch = globalThis.fetch;
  const state = {
    /** Every message: { to, from, subject, text, html, key }. */
    mails: [],
    /** Set to an HTTP status to make the service fail. */
    failWith: 0,
    settings: (siteUrl) => ({
      MAIL_PROVIDER: 'resend',
      RESEND_API_KEY: mailKey,
      MAIL_FROM: 'HookLab <hello@example.com>',
      MAIL_SITE_URL: siteUrl,
    }),
    stop: () => {
      globalThis.fetch = nextFetch;
    },
    /** For the site's server: the page that shows the messages. */
    plugin: {
      name: 'hooklab-local-mail',
      configureServer: (server) => {
        server.middlewares.use((request, response, next) => {
          if (request.url?.split('?')[0] !== mailPath) return next();
          response.setHeader('Content-Type', 'text/html; charset=utf-8');
          response.end(page(state.mails));
        });
      },
    },
  };
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.hostname !== 'api.resend.com') return nextFetch(input, init);
    const headers = new Headers(init.headers);
    if (headers.get('Authorization') !== `Bearer ${mailKey}`) {
      throw new TypeError('Local mail only takes its own key');
    }
    if (state.failWith) {
      return Response.json({ message: 'failed' }, { status: state.failWith });
    }
    const { to, ...mail } = JSON.parse(init.body);
    const key = headers.get('Idempotency-Key');
    // As the real one: the same key twice is one message.
    if (!state.mails.some((sent) => sent.key === key)) {
      state.mails.push({ ...mail, to: to[0], key });
      onMail(state.mails[state.mails.length - 1]);
    }
    return Response.json({ id: `local-${state.mails.length}` });
  };
  return state;
};
