import { describe, expect, test } from 'vitest';
import { amountText, parseAmount } from '../amount';

const MAX = 1_000_000_000;

describe('amount field: what is typed and what it shows', () => {
  test('digits only, limited to the maximum; an empty field is no amount', () => {
    expect(parseAmount('', MAX)).toEqual({ value: undefined, minus: false });
    expect(parseAmount('CHF', MAX)).toEqual({ value: undefined, minus: false });
    expect(parseAmount('12’345', MAX).value).toBe(12345);
    expect(parseAmount("12'345.-", MAX).value).toBe(12345);
    expect(parseAmount('0', MAX).value).toBe(0);
    expect(parseAmount('5000000', 100_000).value).toBe(100_000);
  });

  test('without a sign a minus is ignored: negative stays impossible', () => {
    for (const text of ['-50000', '−50’000', '–50000', '50000-']) {
      expect(parseAmount(text, MAX)).toEqual({ value: 50000, minus: false });
    }
    expect(parseAmount('-', MAX)).toEqual({ value: undefined, minus: false });
  });

  test('signed: hyphen, minus and dash make the amount negative, wherever they are typed', () => {
    for (const text of ['-50000', '−50’000', '–50000', '5-0000', '50000−']) {
      expect(parseAmount(text, MAX, true)).toEqual({ value: -50000, minus: true });
    }
    expect(parseAmount('50’000', MAX, true)).toEqual({ value: 50000, minus: false });
    // the limit applies to the magnitude
    expect(parseAmount('-5000000', 100_000, true).value).toBe(-100_000);
    // a lone minus is no amount yet, a negative zero is zero
    expect(parseAmount('−', MAX, true)).toEqual({ value: undefined, minus: true });
    expect(parseAmount('-0', MAX, true)).toEqual({ value: 0, minus: true });
    expect(Object.is(parseAmount('-0', MAX, true).value, -0)).toBe(false);
  });

  test('the text of the field keeps the minus sign while typing', () => {
    const typed = (text: string) => amountText(parseAmount(text, MAX, true));
    expect(typed('-')).toBe('−');
    expect(typed('-0')).toBe('−0');
    expect(typed('-5')).toBe('−5');
    expect(typed('-50000')).toBe('−50’000');
    expect(typed('50000')).toBe('50’000');
    expect(typed('')).toBe('');
    // what the field shows reads back as the same amount
    for (const value of [-1, -50000, -123456789, 0, 7, 1234567]) {
      const text = amountText({ value, minus: value < 0 });
      expect(parseAmount(text, MAX, true).value).toBe(value);
    }
  });
});
