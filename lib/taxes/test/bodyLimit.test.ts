import { describe, expect, test } from 'vitest';
import { bodyLimitOf, taxMapMaxBodyBytes, taxesMaxBodyBytes } from '../bodyLimit';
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
      expect(bodyLimitOf('POST', path)).toBe(taxMapMaxBodyBytes);
      expect(bodyLimitOf('GET', path)).toBeUndefined();
    }
    for (const path of ['/api/taxes', '/api/taxes/', '/api/taxes?x=1', '/api/taxes/?x=1']) {
      expect(bodyLimitOf('POST', path)).toBe(taxesMaxBodyBytes);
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

  test('a batch of 2000 of the largest inputs the calculator can describe fits', () => {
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
    expect(bytes(Array(2000).fill(widest))).toBeLessThanOrEqual(taxesMaxBodyBytes);
    // and it is not a limit that lets much more through: below 1.2 times the largest batch
    expect(taxesMaxBodyBytes).toBeLessThan(1.2 * bytes(Array(2000).fill(widest)));
  });
});
