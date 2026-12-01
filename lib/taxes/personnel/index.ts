import { dineroChf } from '~/lib/utils/dinero';
import { getPersonnelTax } from './provider';
import {
  getPersonalTaxChurches,
  getStatutoryPersonalTax,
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

export const calculateTaxesPersonnel = async (taxInput: TaxInput) => {
  // The personal tax is due by adults only
  const adults = taxInput.persons.filter((person) => person.age >= personalTaxMinimumAge);
  if (adults.length === 0) return dineroChf(0);

  // [TI-LT-290] statutory amounts override the personal taxes probed from the ESTV calculator
  const statutory = getStatutoryPersonalTax(taxInput.cantonId);
  if (statutory) {
    return dineroChf(statutory.amount * (statutory.perPerson ? adults.length : 1));
  }

  // [PERS-ESTV] personal taxes per location (data/parsed/<year>/personalTaxes.json)
  const item = await getPersonnelTax(taxInput.year, taxInput.locationId);
  if (!item) return dineroChf(0);

  const churchParts = adults.map((person) =>
    getChurchPart(item, person.confession, taxInput.cantonId)
  );

  // Per person: every adult pays the base amount and its church part
  if (item.perPerson) {
    return dineroChf(adults.length * item.base + churchParts.reduce((acc, c) => acc + c, 0));
  }

  // Per household: the base amount once, the church part if a spouse is a church member
  // (independent of the order of the persons)
  return dineroChf(item.base + Math.max(...churchParts));
};
