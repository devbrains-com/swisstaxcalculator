/** Swiss number formatting: 12’345 (always positive, see signed()) */
export const chf = (value: number) =>
  Math.abs(Math.round(value))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '’');

/** +1’200, −300 (real minus sign), ±0 */
export const signed = (value: number) => {
  const rounded = Math.round(value);
  return (rounded > 0 ? '+' : rounded < 0 ? '−' : '±') + chf(rounded);
};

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
