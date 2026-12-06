import { chf } from '~/lib/utils/money';
import { getPersonnelTax } from './provider';
import {
  getPersonalTaxChurches,
  isPersonalTaxChurchPartForAnySpouse,
  getStatutoryPersonalTax,
  isPersonalTaxExempt,
  personalTaxMinimumAge
} from '../cantonRules';
import { PersonnelTaxItem } from './types';
import { TaxConfession, TaxInput } from '../typesClient';

/** Church part of the personal tax of a person ([UR-StG-59] recognised churches only) */
const getChurchPart = (item: PersonnelTaxItem, confession: TaxConfession, cantonId: number) => {
  if (confession === 'other') return 0;
  const churches = getPersonalTaxChurches(cantonId);
  if (churches && !churches.includes(confession)) return 0;
  return item.church?.[confession] ?? 0;
};

/**
 * Personal taxes of the taxpayer. assessed: the yearly income before deductions (undefined: not
 * known), whether there is any wealth, and the tariff of the assessment, for the exemptions that depend on them (GE)
 */
export const calculateTaxesPersonnel = (
  taxInput: TaxInput,
  assessed?: { income: number | undefined; wealth: boolean; splitting: boolean }
) => {
  // [TI-LT-290] statutory amounts override the personal taxes probed from the ESTV calculator
  const statutory = getStatutoryPersonalTax(taxInput.cantonId, taxInput.year);

  // The personal tax is due by adults only
  const minimumAge = statutory?.minimumAge ?? personalTaxMinimumAge;
  const adults = taxInput.persons.filter((person) => person.age >= minimumAge);
  if (adults.length === 0) return chf(0);
  if (assessed && isPersonalTaxExempt(taxInput.cantonId, assessed)) return chf(0);

  if (statutory) {
    return chf(statutory.amount * (statutory.perPerson ? adults.length : 1));
  }

  // [PERS-ESTV] personal taxes per location (data/parsed/<year>/personalTaxes.json)
  const item = getPersonnelTax(taxInput.year, taxInput.locationId);
  if (!item) return chf(0);

  const churchParts = adults.map((person) =>
    getChurchPart(item, person.confession, taxInput.cantonId)
  );

  // Per person: every adult pays the base amount and its church part
  if (item.perPerson) {
    return chf(adults.length * item.base + churchParts.reduce((acc, c) => acc + c, 0));
  }

  // Per household: the base amount once, the church part of a spouse who is a church member
  // (UR, independent of the order of the persons) or of the first person (as ESTV)
  return chf(
    item.base +
      (isPersonalTaxChurchPartForAnySpouse(taxInput.cantonId)
        ? Math.max(...churchParts)
        : churchParts[0])
  );
};
