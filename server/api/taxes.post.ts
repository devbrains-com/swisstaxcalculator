import { calculateTaxes, calculateTaxesBatch } from '~~/lib/taxes';
import { TaxInput } from '~~/lib/taxes/typesClient';

/** Calculates the taxes of one input, or of an array of inputs (batch) */
export default defineEventHandler(async (event) => {
  const body = await readBody<TaxInput | TaxInput[]>(event);
  return Array.isArray(body) ? await calculateTaxesBatch(body) : await calculateTaxes(body);
});
