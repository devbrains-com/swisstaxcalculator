import type { TaxDeductionSource } from '../taxes/typesClient';

/**
 * The words of the page for where a value comes from. The engine knows four origins, the page
 * says three: an estimate and a flat rate of the law are both an assumption the user can replace
 * with an own amount.
 */
export const sourceNames: Record<TaxDeductionSource, [cls: string, text: string]> = {
  input: ['in', 'eingegeben'],
  estimate: ['est', 'Annahme'],
  flat: ['est', 'Annahme'],
  law: ['law', 'Gesetz']
};

/** Two origins read the same on the page (estimate and flat rate) */
export const sameSource = (
  a: TaxDeductionSource | null | undefined,
  b: TaxDeductionSource | null | undefined
) => (a ? sourceNames[a][1] : undefined) === (b ? sourceNames[b][1] : undefined);
