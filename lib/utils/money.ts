/**
 * Money arithmetic on plain numbers (CHF).
 *
 * Replaces dinero.js (which was ~2/3 of the calculation time and lost precision with large scales) with the same semantics:
 * - amounts are numbers; chf() rounds to the given scale (default 2, Rappen)
 * - rates are rounded to a fixed precision before multiplying (multiplyPercent/Factor)
 * - rounding functions are exact for decimal values: floating point noise (e.g. 652.4999999999999
 *   instead of 652.5) is removed by snapping to 15 significant digits before rounding
 */

export type Chf = number;

/** Removes floating point noise (15 significant digits) */
const snap = (value: number) => (value === 0 ? 0 : Number(value.toPrecision(15)));

/**
 * Values this close to a rounding boundary are snapped before rounding (rare, slow path). The
 * window grows with the magnitude, as the floating point error of a scaled value does
 * (e.g. 10'000'000.075 * 100 = 1'000'000'007.4999999).
 */
const BOUNDARY = 1e-7;
const boundary = (scaled: number) => Math.max(BOUNDARY, Math.abs(scaled) * 1e-12);

/** Rounds a scaled value half up; exact for decimal values close to .5 */
const roundScaledHalfUp = (scaled: number) => {
  const fraction = scaled - Math.floor(scaled);
  return Math.round(Math.abs(fraction - 0.5) < boundary(scaled) ? snap(scaled) : scaled);
};

/** Half up (towards +infinity on .5), as dinero.js halfUp */
const roundHalfUp = (value: number, scale: number) => {
  if (scale === 0) return roundScaledHalfUp(value);
  const factor = 10 ** scale;
  return roundScaledHalfUp(value * factor) / factor;
};

/** Half to even, as dinero.js halfEven */
const roundHalfEven = (value: number, scale: number) => {
  const factor = 10 ** scale;
  const raw = value * factor;
  const scaled = Math.abs(raw - Math.floor(raw) - 0.5) < boundary(raw) ? snap(raw) : raw;
  const floor = Math.floor(scaled);
  if (scaled - floor === 0.5) return (floor % 2 === 0 ? floor : floor + 1) / factor;
  return Math.round(scaled) / factor;
};

/**
 * Rounds down; exact for decimal values close to an integer: floating point noise is removed
 * (2.9999999999999996 -> 3), values truly below an integer are floored (0.99999999 -> 0)
 */
const floorExact = (value: number) => {
  if (Math.abs(value) < 1e-9) return 0;
  return Math.floor(Math.abs(value - Math.round(value)) < boundary(value) ? snap(value) : value);
};

export const sum = (...addends: Chf[]) => addends.reduce((a, b) => a + b, 0);

export const subtractMany = (first: Chf, ...others: Chf[]) => others.reduce((a, b) => a - b, first);

export const roundChf = (input: Chf, scale = 0) => roundHalfUp(input, scale);

/** Banker's rounding, only used where results are not verified against ESTV yet */
export const roundChfHalfEven = (input: Chf, scale = 0) => roundHalfEven(input, scale);

/** Rounded down to 100 (towards -infinity) */
export const floor100 = (input: Chf) => floorExact(input / 100) * 100;

export const roundChfMin0 = (input: Chf, scale = 0) => roundHalfUp(Math.max(input, 0), scale);

/** Amount rounded half up to the scale (default 2, Rappen), exact for decimal values */
export const chf = (amount: number, scale = 2) => roundHalfUp(amount, scale);

export const multiplyPercent = (input: Chf, percent: number, precision: number) => {
  const factor = 10 ** precision;
  return (input * Math.round(percent * factor)) / factor / 100;
};

export const multiplyFactor = (input: Chf, value: number, precision: number) => {
  const factor = 10 ** precision;
  return (input * Math.round(value * factor)) / factor;
};

/** Output value in CHF rounded to Rappen without floating point noise (for results) */
export const toAmount = (input: Chf) => roundScaledHalfUp(input * 100) / 100;

/* Replacements of the dinero.js functions used in the tax logic */

const EPSILON = 1e-9;

export const add = (a: Chf, b: Chf) => a + b;
export const subtract = (a: Chf, b: Chf) => a - b;
export const isZero = (a: Chf) => Math.abs(a) < EPSILON;
export const greaterThan = (a: Chf, b: Chf) => a > b + EPSILON;
export const greaterThanOrEqual = (a: Chf, b: Chf) => a >= b - EPSILON;
export const lessThanOrEqual = (a: Chf, b: Chf) => a <= b + EPSILON;
export const toDecimal = (a: Chf) => String(snap(a));
