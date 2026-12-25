/**
 * The currencies of ISO 4217 in use, the same list as private.is_currency() in
 * the database. Amounts are stored in the smallest unit, so how many decimals a
 * currency has must never depend on the browser: two of them can disagree, and
 * then 5,000 would turn into 50.
 */
export const currencies = (
  'AED AFN ALL AMD AOA ARS AUD AWG AZN BAM BBD BDT BHD BIF BMD BND BOB BRL BSD ' +
  'BTN BWP BYN BZD CAD CDF CHF CLP CNY COP CRC CUP CVE CZK DJF DKK DOP DZD EGP ' +
  'ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HTG HUF IDR ILS ' +
  'INR IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR ' +
  'LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN ' +
  'NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD ' +
  'SCR SDG SEK SGD SHP SLE SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY ' +
  'TTD TWD TZS UAH UGX USD UYU UZS VES VND VUV WST XAF XCD XCG XOF XPF YER ZAR ZMW ' +
  'ZWG'
).split(' ');

/** Shown first, before the alphabet. */
export const usualCurrencies = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD'];

const withoutDecimals = new Set(
  'BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX VND VUV XAF XOF XPF'.split(' '),
);
const withThreeDecimals = new Set('BHD IQD JOD KWD LYD OMR TND'.split(' '));

export const decimalsOf = (currency: string): number =>
  withoutDecimals.has(currency) ? 0 : withThreeDecimals.has(currency) ? 3 : 2;

export const isCurrency = (value: unknown): value is string =>
  typeof value === 'string' && currencies.includes(value);

/** "INR, Indian rupee" */
export const currencyLabel = (currency: string): string => {
  try {
    const name = new Intl.DisplayNames('en', { type: 'currency' }).of(currency);
    return name && name !== currency ? `${currency}, ${name}` : currency;
  } catch {
    return currency;
  }
};
