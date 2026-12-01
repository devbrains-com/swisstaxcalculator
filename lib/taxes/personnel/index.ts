import { dineroChf } from '~/lib/utils/dinero';
import { getPersonnelTax } from './provider';
import { getStatutoryPersonalTax } from '../cantonRules';
import { PersonnelTaxItem } from './types';
import { TaxConfession, TaxInput } from '../typesClient';

const getPersonnelTaxForConfession = (item: PersonnelTaxItem, confession: TaxConfession) =>
  item.base + (confession !== 'other' ? (item.church?.[confession] ?? 0) : 0);

export const calculateTaxesPersonnel = async (taxInput: TaxInput) => {
  // [TI-LT-290] statutory amounts override the personal taxes probed from the ESTV calculator
  const statutory = getStatutoryPersonalTax(taxInput.cantonId);
  if (statutory) {
    return dineroChf(statutory.amount * (statutory.perPerson ? taxInput.persons.length : 1));
  }

  // [PERS-ESTV] personal taxes per location (data/parsed/<year>/personalTaxes.json)
  const item = await getPersonnelTax(taxInput.year, taxInput.locationId);
  if (!item) return dineroChf(0);

  if (item.perPerson) {
    return dineroChf(
      taxInput.persons.reduce(
        (acc, person) => acc + getPersonnelTaxForConfession(item, person.confession),
        0
      )
    );
  }

  return dineroChf(getPersonnelTaxForConfession(item, taxInput.persons[0].confession));
};
