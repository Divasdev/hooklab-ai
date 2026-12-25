/**
 * Sending email. One interface with one real sender behind it, which stays off
 * until every setting below is there. Nothing else in the app sends mail; the
 * sign-in messages come from Supabase.
 */
type Env = Record<string, string | undefined>;

export interface Mail {
  to: string;
  subject: string;
  text: string;
  html: string;
  /** The same key twice is one email, also when a request is repeated. */
  key: string;
}

export interface MailSender {
  /** Where links in a mail lead. Set by the owner, never read from a request. */
  siteUrl: string;
  send: (mail: Mail) => Promise<boolean>;
}

/** The names that have to be set. Values are never printed. */
export const mailSettings = [
  'MAIL_PROVIDER',
  'RESEND_API_KEY',
  'MAIL_FROM',
  'MAIL_SITE_URL',
] as const;

const siteAddress = (value: string): string | null =>
  /^(https:\/\/[^/\s]+|http:\/\/(127\.0\.0\.1|localhost)(:\d+)?)\/?$/.test(
    value,
  )
    ? value.replace(/\/$/, '')
    : null;

/**
 * Resend, https://resend.com/docs/api-reference/emails/send-email
 * Null while anything is missing: then nothing is sent and the screens say so.
 */
export const getMailSender = (env: Env = process.env): MailSender | null => {
  const [provider, key, from, site] = mailSettings.map(
    (name) => env[name]?.trim() ?? '',
  );
  const siteUrl = siteAddress(site);
  if (provider.toLowerCase() !== 'resend' || !key || !from || !siteUrl) {
    return null;
  }
  return {
    siteUrl,
    send: async (mail) => {
      try {
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${key}`,
            'Content-Type': 'application/json',
            'Idempotency-Key': mail.key,
          },
          body: JSON.stringify({
            from,
            to: [mail.to],
            subject: mail.subject,
            text: mail.text,
            html: mail.html,
          }),
          signal: AbortSignal.timeout(8000),
        });
        // The status only: an answer can repeat the address.
        if (!response.ok) console.warn('[HookLab] Mail:', response.status);
        return response.ok;
      } catch {
        console.warn('[HookLab] Mail: no answer.');
        return false;
      }
    },
  };
};

const escapeHtml = (text: string): string =>
  text.replace(/[&<>"']/g, (sign) => `&#${sign.charCodeAt(0)};`);

/**
 * People choose these names, and the mail goes out in ours. Without dots, slashes
 * and the like, a name can't turn into a link in someone's inbox.
 */
const plainName = (name: string, otherwise: string): string =>
  name
    .replace(/[^\p{L}\p{M}\p{N} '&-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60) || otherwise;

const roleTexts: Record<string, string> = {
  viewer: 'read and comment',
  editor: 'write and plan',
  admin: 'write, approve and manage people',
};

export const invitationMail = ({
  to,
  link,
  key,
  team,
  inviter,
  role,
  expiresAt,
}: {
  to: string;
  link: string;
  key: string;
  team: string;
  inviter: string;
  role: string;
  expiresAt: string;
}): Mail => {
  const teamName = plainName(team, 'a team');
  const from = plainName(inviter, 'Someone');
  const until = new Date(expiresAt).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    timeZone: 'Asia/Kolkata',
  });
  const lines = [
    `${from} invites you to work together in "${teamName}" on HookLab.AI. You will be able to ${roleTexts[role] ?? 'read'} there.`,
    `The link works once, until ${until}, and only for ${to}.`,
    "If you didn't expect this, ignore this email. Nothing happens without you.",
  ];
  return {
    to,
    key,
    subject: `${from} invites you to "${teamName}" on HookLab.AI`,
    text: `${lines[0]}\n\nJoin the team:\n${link}\n\n${lines[1]}\n\n${lines[2]}\n`,
    html: `<p>${escapeHtml(lines[0])}</p><p><a href="${escapeHtml(link)}">Join the team</a></p><p>${escapeHtml(lines[1])}</p><p>${escapeHtml(lines[2])}</p>`,
  };
};
