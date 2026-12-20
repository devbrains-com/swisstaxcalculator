/**
 * AG (1) deductions. Sources: StG AG, KB AG https://www.estv2.admin.ch/stp/kb/ag-de.pdf
 * (Stand Februar 2026); verified with the ESTV gross income set 2026.
 */
import { cantonIncomeRules } from '../common';
import {
  CantonDeductionRules,
  DeductionRule,
  childRule,
  flatInsuranceRule,
  fortuneRules,
  incomeAfterDeductions
} from '../rules';

/**
 * [AG-StG-42-1bis] § 42 Abs. 1bis: "Zusätzlich werden von dem um die Sozialabzüge gemäss
 * Absatz 1 verminderten Reineinkommen abgezogen: a) bis zum so ermittelten Einkommen von
 * Fr. 14'999.– Fr. 12'000.– b) zwischen Fr. 15'000.– und Fr. 19'999.– Fr. 7'500.– c) ...
 * Fr. 3'000.– d) ... Fr. 2'000.– e) zwischen Fr. 30'000.– und Fr. 34'999.– Fr. 1'000.–"
 * (amounts of the law, not in the ESTV data). Stable since 2022: the archived version
 * https://gesetzessammlungen.ag.ch/api/de/versions/3139/pdf_file contains the same steps (law audit
 * 2026). Repealed from 1.1.2027 (StG amendment of 23.6.2026, AGS 2026/08-03, accepted on
 * 29.11.2026; change table of version 4045: "§ 42 Abs. 1bis aufgehoben"): no deduction from 2027
 */
const lowIncomeLastYear = 2026;
const lowIncomeSteps = [
  { below: 15000, amount: 12000 },
  { below: 20000, amount: 7500 },
  { below: 25000, amount: 3000 },
  { below: 30000, amount: 2000 },
  { below: 35000, amount: 1000 }
];

export const agLowIncomeRule: DeductionRule = {
  id: 'SozBeschEK_EK',
  name: 'Zusätzlicher Sozialabzug (bescheidene Einkommen)',
  apply: (ctx) => {
    if (ctx.year > lowIncomeLastYear) return { amount: 0 };
    const income = incomeAfterDeductions(ctx);
    return { amount: lowIncomeSteps.find((s) => income < s.below)?.amount ?? 0 };
  }
};

export const ag: CantonDeductionRules = {
  income: cantonIncomeRules({
    // [AG-StG-40] § 40 Abs. 1 lit. g: insurance premiums "als Pauschalbetrag", 7'600 / 3'800
    // (2026), no child supplement (KB AG https://www.estv2.admin.ch/stp/kb/ag-de.pdf). Law
    // applied: the flat amount of the category, independent of the premiums paid (ESTV: the
    // premiums up to the amount); the ESTV items have no with / without pension contributions
    // difference. Applied to all years with the ESTV amounts of the year (the wording of the 2022
    // to 2025 versions was not verified)
    insurance: flatInsuranceRule(),
    social: [
      // [AG-StG-42] § 42 Abs. 1 lit. a (Progressionsverordnung): "1. für jedes Kind unter
      // elterlicher Sorge bis zum vollendeten 14. Altersjahr Fr. 9'300.– 2. ... bis zum
      // vollendeten 18. Altersjahr Fr. 10'300.– 3. sowie für jedes volljährige Kind in Ausbildung
      // ... Fr. 12'400.–"
      childRule((age) =>
        age < 14
          ? 'SozKinderAlterUnter14_EK'
          : age < 18
            ? 'SozKinderAlterZwischen14und17_EK'
            : 'SozvolljKinder_EK'
      ),
      agLowIncomeRule
    ]
  }),
  // [AG-StG-54] § 54 Abs. 1: married 260'000, all others 130'000, per child with a child
  // deduction 16'000
  fortune: fortuneRules({ singleParent: 'withChildren', children: 'all' })
};
