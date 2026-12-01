import { TaxDeductionTableExtended, TaxDeductionTable } from './types';
import { LoadedByYearAndCanton, dataFileExists, memoize, readDataJson } from '../data/loader';
import { TaxType } from '../types';

const loaded = new LoadedByYearAndCanton<Map<TaxType, TaxDeductionTableExtended>>();

/** Loads the deduction tables of a canton by tax type, the first table per tax type wins */
export const loadTaxDeductionTables = (cantonId: number, year: number) =>
  memoize(`deductions/${year}/${cantonId}`, async () => {
    const relativePath = `${year}/deductions/${cantonId}.json`;
    if (!dataFileExists(relativePath)) {
      throw new Error(
        `Deductions for tax year ${year} (canton ${cantonId}) are not available. ` +
          'Use incomeType "taxable" or a tax year released by ESTV.'
      );
    }
    const tables = await readDataJson<TaxDeductionTable[]>(relativePath);
    const byTaxType = new Map<TaxType, TaxDeductionTableExtended>();
    tables.forEach((table) => {
      if (!byTaxType.has(table.type)) {
        byTaxType.set(table.type, {
          ...table,
          itemsById: new Map(table.items.map((item) => [item.id, item]))
        });
      }
    });
    loaded.set(year, cantonId, byTaxType);
    return byTaxType;
  });

export const getTaxDecutionTable = (cantonId: number, year: number, taxType: TaxType) => {
  const deductionTable = loaded.get(year, cantonId, 'deductions').get(taxType);
  if (!deductionTable)
    throw new Error(`Deduction table not found for canton ${cantonId}, tax type ${taxType}`);

  return deductionTable;
};
