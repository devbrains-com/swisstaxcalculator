/**
 * Money arithmetic on plain numbers (CHF).
 *
 * Replaces dinero.js (which was ~2/3 of the calculation time and lost precision with large scales) with the same semantics:
 * - amounts are numbers; chf() rounds to the given scale (default 2, Rappen)
 * - rates are rounded to a fixed precision before multiplying (multiplyPercent/Factor)
 * - rounding functions are exact for decimal values (up to 15 significant digits): values close to
 *   a rounding boundary are rounded as decimals, floating point noise (e.g. 652.4999999999999
 *   instead of 652.5) is removed (roundDecimal)
 */

export type Chf = number;

/** Removes floating point noise (15 significant digits) */
const snap = (value: number) => (value === 0 ? 0 : Number(value.toPrecision(15)));

/**
 * Values this close to a rounding boundary are rounded exactly as decimals (rare, slow path). The
 * window grows with the magnitude, as the floating point error of a scaled value does
 * (e.g. 10'000'000.075 * 100 = 1'000'000'007.4999999).
 */
const boundary = (scaled: number) => Math.max(1e-7, Math.abs(scaled) * 1e-12);

/**
 * Values without digits below the scale: integers, and values too large to have such digits
 * (scaling them would exceed the exact integer range, e.g. 500'000'000'000'001 * 100)
 */
const isExactAtScale = (value: number, scale: number) =>
  scale >= 0 &&
  (Number.isInteger(value) || Math.abs(value) * 10 ** scale > Number.MAX_SAFE_INTEGER);

type RoundingMode = 'halfUp' | 'halfEven' | 'floor';

/**
 * Exact decimal rounding. Supported precision: amounts are decimals with up to 15 significant
 * digits; a value within 3 ulps of its 15 digit decimal is floating point noise of that decimal
 * (652.4999999999999 -> 652.5), any other value is rounded by its exact shortest representation
 * (10'000'000.07499999 stays below the tie). scale: decimals (negative: 10^-scale, e.g. -2: 100).
 */
const roundDecimal = (value: number, scale: number, mode: RoundingMode): number => {
  const abs = Math.abs(value);
  const snapped = snap(abs);
  const negative = value < 0;
  if (Math.abs(abs - snapped) <= 3 * Number.EPSILON * abs) {
    // a decimal of up to 15 significant digits (or its noise): scaled and snapped again it is
    // exact, so the fraction decides exactly (fast path without BigInt)
    const factor = 10 ** scale;
    const scaled = snap(snapped * factor);
    const integer = Math.floor(scaled);
    const fraction = snap(scaled - integer);
    let magnitude = integer;
    if (mode === 'floor') {
      if (negative && fraction > 0) magnitude += 1;
    } else if (
      fraction > 0.5 ||
      (fraction === 0.5 && (mode === 'halfUp' ? !negative : integer % 2 === 1))
    ) {
      magnitude += 1;
    }
    const result = scale >= 0 ? magnitude / factor : magnitude * 10 ** -scale;
    return negative && result !== 0 ? -result : result;
  }
  const decimal = abs;
  const text = String(decimal);
  if (text.includes('e')) {
    // outside of the plain decimal range (< 1e-6 or >= 1e21): no exact decimal rounding needed
    const factor = 10 ** scale;
    const scaled = value * factor;
    const floor = Math.floor(scaled);
    const fraction = scaled - floor;
    const rounded =
      mode === 'floor'
        ? floor
        : mode === 'halfUp'
          ? Math.round(scaled)
          : fraction === 0.5
            ? floor + (floor % 2 === 0 ? 0 : 1)
            : Math.round(scaled);
    return rounded / factor;
  }
  const [integerPart, fractionPart = ''] = text.split('.');
  const digits = BigInt(integerPart + fractionPart);
  const shift = fractionPart.length - scale;
  let quotient: bigint;
  if (shift <= 0) {
    quotient = digits * 10n ** BigInt(-shift);
  } else {
    const divisor = 10n ** BigInt(shift);
    quotient = digits / divisor;
    const twice = 2n * (digits % divisor);
    const roundUp =
      mode === 'floor'
        ? negative && twice > 0n
        : twice > divisor ||
          (twice === divisor && (mode === 'halfUp' ? !negative : quotient % 2n === 1n));
    if (roundUp) quotient += 1n;
  }
  const sign = negative && quotient !== 0n ? '-' : '';
  if (scale <= 0) return Number(`${sign}${quotient}${'0'.repeat(-scale)}`);
  const q = quotient.toString().padStart(scale + 1, '0');
  return Number(`${sign}${q.slice(0, -scale)}.${q.slice(-scale)}`);
};

/** Half up (towards +infinity on .5), as dinero.js halfUp */
const roundHalfUp = (value: number, scale: number) => {
  if (isExactAtScale(value, scale)) return value;
  const factor = 10 ** scale;
  const scaled = value * factor;
  if (Math.abs(scaled - Math.floor(scaled) - 0.5) >= boundary(scaled)) {
    return Math.round(scaled) / factor;
  }
  return roundDecimal(value, scale, 'halfUp');
};

/** Half to even, as dinero.js halfEven */
const roundHalfEven = (value: number, scale: number) => {
  if (isExactAtScale(value, scale)) return value;
  const factor = 10 ** scale;
  const scaled = value * factor;
  if (Math.abs(scaled - Math.floor(scaled) - 0.5) >= boundary(scaled)) {
    return Math.round(scaled) / factor;
  }
  return roundDecimal(value, scale, 'halfEven');
};

/** Rounds down to 10^-scale; exact for decimal values close to a boundary */
const floorDecimal = (value: number, scale: number) => {
  if (scale >= 0 && isExactAtScale(value, scale)) return value;
  if (Math.abs(value) < 1e-9) return 0;
  const factor = 10 ** scale;
  const scaled = value * factor;
  if (Math.abs(scaled - Math.round(scaled)) >= boundary(scaled)) {
    return Math.floor(scaled) / factor;
  }
  return roundDecimal(value, scale, 'floor');
};

export const sum = (...addends: Chf[]) => addends.reduce((a, b) => a + b, 0);

export const subtractMany = (first: Chf, ...others: Chf[]) => others.reduce((a, b) => a - b, first);

export const roundChf = (input: Chf, scale = 0) => roundHalfUp(input, scale);

/** Banker's rounding, only used where results are not verified against ESTV yet */
export const roundChfHalfEven = (input: Chf, scale = 0) => roundHalfEven(input, scale);

/** Rounded down to 100 (towards -infinity) */
export const floor100 = (input: Chf) => floorDecimal(input, -2);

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
export const toAmount = (input: Chf) => roundHalfUp(input, 2);

/* Replacements of the dinero.js functions used in the tax logic */

const EPSILON = 1e-9;

export const add = (a: Chf, b: Chf) => a + b;
export const subtract = (a: Chf, b: Chf) => a - b;
export const isZero = (a: Chf) => Math.abs(a) < EPSILON;
export const greaterThan = (a: Chf, b: Chf) => a > b + EPSILON;
export const greaterThanOrEqual = (a: Chf, b: Chf) => a >= b - EPSILON;
export const lessThanOrEqual = (a: Chf, b: Chf) => a <= b + EPSILON;
export const toDecimal = (a: Chf) => String(snap(a));
