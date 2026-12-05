import { chf } from './format';

/** What an amount field holds: the amount (undefined: no digits) and whether a minus was typed */
export interface ParsedAmount {
  value: number | undefined;
  minus: boolean;
}

/**
 * Reads the text of an amount field: the digits, at most `max` (the magnitude). `signed`: a minus
 * sign (hyphen, minus or dash) anywhere in the text makes the amount negative; without `signed`
 * it is ignored like every other character, so a pasted "−50’000" is 50’000 there.
 */
export const parseAmount = (raw: string, max: number, signed = false): ParsedAmount => {
  const digits = raw.replace(/\D/g, '');
  const minus = signed && /[-−–]/.test(raw);
  if (!digits) return { value: undefined, minus };
  const magnitude = Math.min(max, Number(digits.slice(0, 10)));
  // no negative zero: −0 is 0
  return { value: minus && magnitude > 0 ? -magnitude : magnitude, minus };
};

/** The text of the field for what was read: 12’345, −50’000, a lone minus while nothing follows */
export const amountText = ({ value, minus }: ParsedAmount) =>
  value === undefined ? (minus ? '−' : '') : value === 0 && minus ? '−0' : chf(value);
