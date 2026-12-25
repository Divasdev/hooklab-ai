import { decimalsOf } from '../data/currencies';
import { dealLimits, type Money } from '../types/deals';

/** Whole minor units only: no amount is ever a fraction or a rounded one. */

export type AmountProblem =
  'empty' | 'format' | 'decimals' | 'zero' | 'too_large';

export const amountMessage = (
  problem: AmountProblem,
  currency: string,
): string =>
  ({
    empty: 'Enter an amount.',
    format: `Write the amount in ${currency}, in digits, like 1,50,000 or 1500.`,
    decimals:
      decimalsOf(currency) === 0
        ? `${currency} has no decimals. Leave out everything after the point.`
        : `${currency} has ${decimalsOf(currency)} decimals. A point starts the decimals, a comma only groups digits.`,
    zero: 'The amount has to be more than zero.',
    too_large: 'That is more than can be noted here.',
  })[problem];

/** "₹", "Rs." or "INR" next to the amount, when it is the chosen currency. */
const withoutSign = (text: string, currency: string): string => {
  const signs = [currency, `${currency}.`];
  for (const currencyDisplay of ['symbol', 'narrowSymbol'] as const) {
    const parts = new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
      currencyDisplay,
    }).formatToParts(0);
    signs.push(parts.find(({ type }) => type === 'currency')?.value ?? '');
  }
  if (currency === 'INR') signs.push('Rs.', 'Rs', '/-');
  const upper = text.toUpperCase();
  for (const sign of signs.filter(Boolean).map((item) => item.toUpperCase())) {
    if (upper.startsWith(sign)) return text.slice(sign.length).trim();
    if (upper.endsWith(sign)) return text.slice(0, -sign.length).trim();
  }
  return text;
};

/**
 * Reads what someone typed. A point starts the decimals; commas and spaces only
 * group digits. "12,50" could mean twelve and a half or a typing mistake, and
 * "$500" is not rupees, so those are asked about and not guessed.
 */
export const readAmount = (
  text: string,
  currency: string,
): { amount: number } | { problem: AmountProblem } => {
  if (!text.trim()) return { problem: 'empty' };
  const typed = withoutSign(text.normalize('NFKC').trim(), currency).replace(
    /[\s'’]/g,
    ',',
  );
  const [, whole = '', fraction = ''] =
    typed.match(/^(\d+|\d{1,3}(?:,\d{2,3})*,\d{3})?(?:\.(\d*))?$/) ?? [];
  if (!whole && !fraction) return { problem: 'format' };
  const decimals = decimalsOf(currency);
  if (fraction.length > decimals) return { problem: 'decimals' };
  const digits = (
    whole.replace(/,/g, '') + fraction.padEnd(decimals, '0')
  ).replace(/^0+/, '');
  if (!digits) return { problem: 'zero' };
  // Counted before it becomes a number, which would lose digits.
  return digits.length > String(dealLimits.amount).length ||
    Number(digits) > dealLimits.amount
    ? { problem: 'too_large' }
    : { amount: Number(digits) };
};

/** An amount while it is being typed. */
export interface AmountDraft {
  text: string;
  currency: string;
}
export const moneyOf = ({ text, currency }: AmountDraft): Money | null => {
  const read = readAmount(text, currency);
  return 'amount' in read ? { amount: read.amount, currency } : null;
};

/** The amount as it can be typed: "1500.50". */
export const amountText = ({ amount, currency }: Money): string => {
  const decimals = decimalsOf(currency);
  const digits = String(amount).padStart(decimals + 1, '0');
  const cut = digits.length - decimals;
  const fraction = digits.slice(cut);
  return /[1-9]/.test(fraction)
    ? `${digits.slice(0, cut)}.${fraction}`
    : digits.slice(0, cut);
};

/** "₹1,50,000", "$1,500.50", "¥5,000". Rupees are grouped the Indian way. */
export const formatMoney = ({ amount, currency }: Money): string => {
  const text = amountText({ amount, currency });
  const shown = text.includes('.') ? decimalsOf(currency) : 0;
  return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: shown,
    maximumFractionDigits: shown,
  }).format(Number(text));
};
