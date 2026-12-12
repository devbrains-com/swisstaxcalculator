/**
 * AR (3) deductions. Sources: StG AR, StV AR, KB AR https://www.estv2.admin.ch/stp/kb/ar-de.pdf
 * (Stand Februar 2026); verified with the ESTV gross income set 2026.
 */
import { cantonIncomeRules } from '../common';
import { isDependentChild } from '../household';
import {
  CantonDeductionRules,
  DeductionContext,
  childRule,
  defaultInsuranceMaximum,
  fortuneRules,
  hasItem,
  insuranceRule
} from '../rules';

/**
 * [AR-StG-38] Art. 38 Abs. 1 lit. a Ziff. 3: adult children in education only "bis zur Vollendung
 * des 26. Altersjahres" https://ar.clex.ch/api/de/versions/1634/pdf_file. Law applied: no child
 * deduction from the age of 26 at the end of the year
 */
const hasChildDeduction = (ctx: DeductionContext, index: number) =>
  isDependentChild(ctx.household, index) && ctx.household.childrenAges[index] < 26;

const childrenWithDeduction = (ctx: DeductionContext) =>
  ctx.household.childrenAges.filter((_, index) => hasChildDeduction(ctx, index)).length;

export const ar: CantonDeductionRules = {
  // [AR-StV-18] Art. 18 Abs. 1 StV: professional expenses 700 + 10 % of the net income, max.
  // 2'400; [AR-StG-35] Art. 35 Abs. 1 lit. g: insurance 5'400 / 2'700 "Für jedes Kind, für
  // welches die steuerpflichtige Person einen Abzug gemäss Art. 38 geltend machen kann, erhöhen
  // sich diese Abzüge um Fr. 1 000.–" (all children; ESTV counts only 3 of 4 children, law
  // applied); lit. h: second earner 10 % of the lower earned income, min. 2'500, max. 5'200
  income: cantonIncomeRules({
    // insurance + 1'000 only for the children with a child deduction (Art. 35 Abs. 1 lit. g)
    insurance: insuranceRule((ctx) => defaultInsuranceMaximum(ctx, childrenWithDeduction(ctx))),
    social: [
      // [AR-StG-38] Art. 38 Abs. 1 lit. a: "1. ... bis zur Vollendung des 4. Altersjahres
      // (5 300.–); 2. ... nach Vollendung des 4. Altersjahres bis zur Vollendung des
      // 15. Altersjahres (7 400.–); 3. ... nach Vollendung des 15. Altersjahres bis zur
      // Volljährigkeit sowie für jedes volljährige Kind in der beruflichen oder schulischen
      // Ausbildung bis zur Vollendung des 26. Altersjahres (11 600.–)". Law applied: under 4,
      // 4 to 14, from 15 (ESTV: under 5, 5 to 15, over 15)
      // Until 2019 (version 1.1.2011, https://ar.clex.ch/api/de/versions/554/pdf_file#page=20,
      // unchanged 2019, versions/1625): "1. für jedes minderjährige Kind ... Fr. 5 000.–; 2. für
      // jedes Kind ... oder für volljährige Kinder, die in der beruflichen oder schulischen
      // Ausbildung stehen Fr. 6 000.–" (FamAR report 2011, p. 24: "minderjährig 5'000, in
      // Ausbildung / volljährig 6'000"). Weisung der Staatssteuerkommission «Kinderabzug» 2010,
      // § 2.5: "Als schulische Ausbildung gilt bereits der Eintritt in den (allenfalls)
      // zweijährigen Kindergarten"
      // https://ar.ch/fileadmin/user_upload/Departement_Finanzen/Steuerverwaltung/Bibliothek/Staatssteuerkommission/Kinderabzug_2010.pdf#page=5
      // Law applied: 6'000 for a child in kindergarten or at school (entered school stage) or of
      // age; preschool 5'000. [approximation] without a school stage the ESTV items by age: under
      // 7 (SozKinderAlterUnter7_EK) 5'000, from 7 (SozKinderAlterUeber6_EK) 6'000 (verified with
      // the ESTV gross income sets 2010-2019)
      childRule((age, index, ctx) => {
        if (!hasChildDeduction(ctx, index)) return undefined;
        if (hasItem(ctx, 'SozKinderAlterUnter7_EK')) {
          const stage = ctx.household.childrenSchoolStage[index];
          const inEducation = age >= 18 || (stage ? stage !== 'preschool' : age >= 7);
          return inEducation ? 'SozKinderAlterUeber6_EK' : 'SozKinderAlterUnter7_EK';
        }
        return age < 4
          ? 'SozKinderAlterUnter5_EK'
          : age < 15
            ? 'SozKinderAlterZwischen5und15_EK'
            : age < 18
              ? 'SozKinderAlterUeber15_EK'
              : 'SozvolljKinder_EK';
      })
    ]
  }),
  // [AR-StG-51] Art. 51 Abs. 1: married 150'000, others 75'000, "c) zusätzlich für jedes
  // minderjährige Kind ... Fr. 25 000.–" (all minor children; ESTV counts only 3 of 4)
  fortune: fortuneRules({ singleParent: 'withChildren', children: 'minors' })
};
