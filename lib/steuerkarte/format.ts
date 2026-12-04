/** Swiss number formatting of a magnitude: 12’345 (without the sign, for "CHF 300 günstiger") */
export const chfAbs = (value: number) =>
  Math.abs(Math.round(value))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '’');

/**
 * Swiss number formatting of an amount: 12’345, and −580 (real minus sign) for a negative one:
 * taxes can be a refund (child credits that exceed the tax).
 */
export const chf = (value: number) => (Math.round(value) < 0 ? '−' : '') + chfAbs(value);

/** An amount with cents: 5’045.25 (the simple tax, so that it times the multiplier is the tax) */
export const chfCents = (value: number) => {
  const [francs, cents] = Math.abs(Math.round(value * 100) / 100)
    .toFixed(2)
    .split('.');
  return `${value < 0 ? '−' : ''}${chfAbs(Number(francs))}.${cents}`;
};

/** +1’200, −300 (real minus sign), ±0 */
export const signed = (value: number) => {
  const rounded = Math.round(value);
  return (rounded > 0 ? '+' : rounded < 0 ? '−' : '±') + chfAbs(rounded);
};

/**
 * A tax multiplier (Steuerfuss) in percent, without trailing zeros: 98, 119, 302,5, and 6,325
 * (half of a church rate with two decimals)
 */
export const steuerfuss = (value: number) =>
  String(Math.round(value * 1000) / 1000).replace('.', ',');

/** Parses 100'000, 100 000, 100k, 1.2m (undefined if invalid) */
export const parseIncome = (text: string) => {
  const match = text
    .trim()
    .toLowerCase()
    .replace(/['’`\s_]/g, '')
    .replace(',', '.')
    .match(/^(\d+(?:\.\d+)?)([km]?)$/);
  if (!match) return undefined;
  const factor = match[2] === 'k' ? 1e3 : match[2] === 'm' ? 1e6 : 1;
  const value = Math.round(Number(match[1]) * factor);
  return Number.isFinite(value) ? value : undefined;
};

export const childrenText = (children: number) =>
  children === 0 ? 'keine Kinder' : children === 1 ? '1 Kind' : `${children} Kinder`;

export const relationshipText = (relationship: 's' | 'm') =>
  relationship === 'm' ? 'verheiratet' : 'ledig';
