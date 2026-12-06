import { describe, expect, test } from 'vitest';
import {
  bodyLimitOf,
  createUploadBudget,
  taxMapMaxBodyBytes,
  taxesMaxBodyBytes,
  taxesSmallBodyBytes
} from '../bodyLimit';
import { validateTaxInput } from '../helpers';
import type { TaxInput, TaxInputPerson } from '../typesClient';

describe('size caps of the request bodies', () => {
  test('the map endpoints and /api/taxes, POST only', () => {
    for (const path of [
      '/api/tax-map',
      '/api/tax-map/',
      '/api/tax-map/detail',
      '/api/tax-map/ledger',
      '/api/capital-map',
      '/api/marriage-map',
      '/api/year-map',
      '/api/year-map/detail?x=1'
    ]) {
      expect(bodyLimitOf('POST', path)).toEqual({ bytes: taxMapMaxBodyBytes });
      expect(bodyLimitOf('GET', path)).toBeUndefined();
    }
    for (const path of ['/api/taxes', '/api/taxes/', '/api/taxes?x=1', '/api/taxes/?x=1']) {
      expect(bodyLimitOf('POST', path)).toEqual({
        bytes: taxesMaxBodyBytes,
        budgetAbove: taxesSmallBodyBytes
      });
      expect(bodyLimitOf('GET', path)).toBeUndefined();
    }
    for (const path of [
      '/api/tax-map/locations',
      '/api/taxes/other',
      '/api/taxesx',
      '/api/locations',
      '/api/admin/comments',
      '/'
    ]) {
      expect(bodyLimitOf('POST', path)).toBeUndefined();
    }
  });

  test('what fits below 2 MB: 2000 usual inputs, and fewer of the largest ones', () => {
    const big = 999_999_999;
    const person = (): TaxInputPerson => ({
      age: 100,
      confession: 'protestant',
      incomeType: 'gross',
      income: big,
      pkDeduction: big,
      sex: 'female',
      capital: big,
      pensionFund: true,
      payrollContributions: { ahvIvEo: big, alv: big, nbu: big },
      deductions: {
        insurancePremiums: big,
        pillar3a: big,
        mealCosts: big,
        travelExpenses: big,
        otherProfessionalExpenses: big,
        professionalExpensesSideline: big,
        otherDeductions: big
      }
    });
    const children = 10;
    const largest: TaxInput = {
      calculationType: 'incomeAndWealth',
      relationship: 'm',
      locationId: 99999,
      cantonId: 26,
      year: 2026,
      children,
      childrenUnder18: children,
      childrenAges: Array(children).fill(17),
      childrenInEducation: Array(children).fill(false),
      childrenSchoolStage: Array(children).fill('kindergarten'),
      childrenChildcareCosts: Array(children).fill(big),
      housing: 'owner',
      ownHome: {
        rentalValue: big,
        rentalValueBund: big,
        constructionYear: 2026,
        taxValue: big,
        mortgage: big
      },
      fortune: big,
      persons: [person(), person()],
      deductions: {
        insurancePremiumsKids: big,
        premiumSubsidies: big,
        debtInterest: big,
        maintenanceCostsRealEstate: big,
        otherDeductions: big
      },
      includeProgression: false
    };
    // a valid input (the fields that exclude each other are left out, see below)
    expect(() => validateTaxInput(largest)).not.toThrow();
    // with the fields that only another kind of input can carry: the upper bound of one input
    const widest = {
      ...largest,
      childrenConfessions: Array(children).fill('protestant'),
      jointChildren: { role: 'other', partner: person() },
      deductions: { ...largest.deductions, childcareCosts: big, rentExpenses: big }
    };
    const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length;
    expect(bytes(largest)).toBeLessThan(2600);
    expect(bytes(widest)).toBeLessThan(2600);
    // the security module refuses a Content-Length of 2'000'000 and more: the same size here
    expect(taxesMaxBodyBytes).toBe(1_999_999);
    // a usual input (a single person with a gross salary), 2000 of them: far below
    const usual: TaxInput = {
      calculationType: 'incomeAndWealth',
      year: 2026,
      cantonId: 26,
      locationId: 261,
      relationship: 's',
      children: 0,
      fortune: 0,
      persons: [{ age: 40, confession: 'other', incomeType: 'gross', income: 100000 }]
    };
    expect(() => validateTaxInput(usual)).not.toThrow();
    expect(bytes(Array(2000).fill(usual))).toBeLessThan(450_000);
    // inputs of up to 990 bytes each still make a batch of 2000
    expect(2000 * (990 + 1) + 2).toBeLessThanOrEqual(taxesMaxBodyBytes);
    // of the largest ones about 775 fit, not 2000 (documented in the README)
    expect(bytes(Array(775).fill(widest))).toBeLessThanOrEqual(taxesMaxBodyBytes);
    expect(bytes(Array(800).fill(widest))).toBeGreaterThan(taxesMaxBodyBytes);
    // one input is never counted as a large body
    expect(bytes(widest)).toBeLessThan(taxesSmallBodyBytes);
  });

  test('the budget of large bodies: a few places, none waits, each given back once', () => {
    const budget = createUploadBudget(2);
    const first = budget.enter('a');
    const second = budget.enter('b');
    expect(first).toBeTypeOf('object');
    expect(second).toBeTypeOf('object');
    if (typeof first === 'string' || typeof second === 'string') throw new Error('no place');
    expect(budget.enter('c')).toBe('full');
    expect(budget.taken()).toBe(2);
    first.close(true);
    // closing twice (the response closes after an error) frees one place only
    first.close(false);
    expect(first.signal.aborted).toBe(false);
    expect(budget.taken()).toBe(1);
    const third = budget.enter('c');
    if (typeof third === 'string') throw new Error('no place');
    expect(budget.enter('d')).toBe('full');
    second.close(true);
    third.close(true);
    expect(budget.taken()).toBe(0);
    expect(budget.clients()).toBe(0);
  });

  test('one place per client, asked before the shared budget', () => {
    const budget = createUploadBudget(2, 1);
    const first = budget.enter('10.0.0.1');
    if (typeof first === 'string') throw new Error('no place');
    // the second upload of the same client does not take the place left for the others
    expect(budget.enter('10.0.0.1')).toBe('client');
    expect(budget.taken()).toBe(1);
    const other = budget.enter('10.0.0.2');
    if (typeof other === 'string') throw new Error('no place');
    // its own share comes first: the client learns that it is its own upload that is in the way
    expect(budget.enter('10.0.0.1')).toBe('client');
    expect(budget.enter('10.0.0.3')).toBe('full');
    first.close(true);
    expect(budget.enter('10.0.0.1')).toBeTypeOf('object');
    expect(budget.enter('10.0.0.3')).toBe('full');
    other.close(true);
    expect(budget.clients()).toBe(1);
  });

  test('a place is held while work on the body is under way, whatever the connection does', async () => {
    const budget = createUploadBudget(1, 1);
    const place = budget.enter('a');
    if (typeof place === 'string') throw new Error('no place');
    let finish!: (value: string) => void;
    const work = place.hold(() => new Promise<string>((resolve) => (finish = resolve)));
    const second = place.hold(() => {
      throw new Error('broken');
    });
    await expect(second).rejects.toThrow('broken');
    // the connection is lost: the signal tells the work, the place stays taken
    place.close(false);
    expect(place.signal.aborted).toBe(true);
    expect(budget.taken()).toBe(1);
    expect(budget.enter('b')).toBe('full');
    finish('done');
    expect(await work).toBe('done');
    expect(budget.taken()).toBe(0);
    expect(budget.clients()).toBe(0);
  });
});
