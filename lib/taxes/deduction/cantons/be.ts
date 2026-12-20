/**
 * BE (4) deductions. Sources: StG BE, KB BE https://www.estv2.admin.ch/stp/kb/be-de.pdf
 * (Stand Februar 2026); verified with the ESTV gross income set 2026.
 */
import { cantonIncomeRules } from '../common';
import {
  CantonDeductionRules,
  DeductionRule,
  childCount,
  childRule,
  fixedRule,
  fortuneRules,
  fullSteps,
  incomeAfterDeductions,
  lawAmount,
  secondEarnerRule,
  tableValue
} from '../rules';

/**
 * [BE-StG-40-6] Art. 40 Abs. 6 / 7: "Selbstständig veranlagte natürliche Personen können
 * 1100 Franken abziehen, sofern ihr anrechenbares Einkommen 16'700 Franken nicht übersteigt. Für
 * jedes Kind ... erhöht sich der Abzug um 600 Franken. Pro 2000 Franken Mehreinkommen wird der
 * Abzug um 150 Franken vermindert. Das anrechenbare Einkommen setzt sich zusammen aus: a dem
 * steuerbaren Einkommen ohne den Abzug und b zehn Prozent des steuerbaren Vermögens." Married:
 * 2'200, limit 22'300, 300 per 2'000. Amounts from the ESTV items SozBeschEK*; the limits and
 * steps are law amounts: 15'000 / 20'000 for 2022-2023 (historical law
 * https://www.belex.sites.be.ch/api/de/versions/2139/pdf_file, Merkblatt 12 Familienbesteuerung
 * 2023 § 6), 16'700 / 22'300 from 2024 (https://www.belex.sites.be.ch/api/de/versions/3007/pdf_file);
 * 2027: same limits, base deductions 2'200 / 4'400
 * (https://www.belex.sites.be.ch/api/de/versions/3502/pdf_file, overrides the ESTV items)
 */
const lowIncomeLimits: Record<number, { single: number; married: number }> = {
  2022: { single: 15000, married: 20000 },
  2024: { single: 16700, married: 22300 }
};

const lowIncomeBase: Record<number, { single: number; married: number } | undefined> = {
  2022: undefined,
  2027: { single: 2200, married: 4400 }
};

const lowIncome: DeductionRule = {
  id: 'SozBeschEK_EK',
  name: 'Sozialabzug bescheidene Einkommen',
  // joint children of cohabiting parents: the amount per child by the share of the child
  // deduction (Merkblatt 12 ch. 6), before the reduction
  ownChildShare: true,
  apply: (ctx) => {
    const married = ctx.household.married;
    const lawBase = lawAmount(lowIncomeBase, ctx.year);
    const base =
      (lawBase
        ? married
          ? lawBase.married
          : lawBase.single
        : tableValue(ctx, married ? 'SozBeschEKverheiratet_EK' : 'SozBeschEKledig_EK')) +
      childCount(ctx) * tableValue(ctx, 'SozBeschEKKind_EK');
    const limits = lawAmount(lowIncomeLimits, ctx.year);
    const countable = incomeAfterDeductions(ctx) + 0.1 * ctx.taxableFortune;
    const steps = fullSteps(countable, married ? limits.married : limits.single, 2000);
    return { amount: Math.max(0, base - steps * (married ? 300 : 150)) };
  }
};

/** [BE-StG-64] Art. 64 Abs. 1 lit. c: fortune deduction of a separately assessed person */
const separatelyAssessedFortune: Record<number, number> = { 2010: 0, 2027: 9000 };

/** The single fortune deduction of the ESTV item, at least the law amount (BE from 2027) */
function beSeparatelyAssessedFortuneRule(rule: DeductionRule): DeductionRule {
  return {
    ...rule,
    apply: (ctx) => {
      const result = rule.apply(ctx);
      const law = lawAmount(separatelyAssessedFortune, ctx.year);
      if (ctx.household.married || !law || !result || Array.isArray(result)) return result;
      return { ...result, amount: Math.max(result.amount, law) };
    }
  };
}

export const be: CantonDeductionRules = {
  // [BE-StG-38] Art. 38 Abs. 1 lit. g: insurance 4'900 / 2'450, without contributions to the
  // 2nd pillar / 3a 7'200 / 3'600, + 700 per child
  income: cantonIncomeRules({
    // [BE-StG-38-2] Art. 38 Abs. 2: "können vom Erwerbseinkommen beider Ehegatten zwei Prozent,
    // jedoch höchstens 9500 Franken, abgezogen werden ... nicht mehr als das kleinere
    // Erwerbseinkommen"
    secondEarner: secondEarnerRule({ base: 'sum' }),
    social: [
      // [BE-StG-40] Art. 40 Abs. 1: "Selbstständig veranlagte, natürliche Personen können von
      // ihrem Reineinkommen 5300 Franken abziehen. Bei rechtlich und tatsächlich ungetrennter Ehe
      // können für jeden Ehegatten 5300 Franken abgezogen werden."
      {
        id: 'SozVerheiratet_EK',
        apply: (ctx) =>
          ctx.household.married
            ? { amount: tableValue(ctx, 'SozVerheiratet_EK') + tableValue(ctx, 'SozZusAbzug_EK') }
            : undefined
      },
      fixedRule('SozLedig_EK', (ctx) => !ctx.household.married),
      // [BE-StG-40-2] Art. 40 Abs. 2: "Verwitwete, geschiedene oder ledige Personen ... können
      // weitere 2400 Franken abziehen, sofern sie allein, mit eigenen Kindern ... einen
      // selbstständigen Haushalt führen". Not for cohabiting persons: the Wegleitung excludes
      // "Konkubinat" and "Wohngemeinschaft"
      // https://www.wegleitung.sv.fin.be.ch/content/dam/sv_fin/dokumente/de/wegleitungen/2025/wl_natuerliche-personen_2025_de.pdf
      // [DOCUMENT ONLY] a single person (relationship s) is assumed not to live with unrelated
      // housemates (household composition is not an input)
      fixedRule('SozAlleinEigenemHaushalt_EK', (ctx) => ctx.household.single),
      // [BE-StG-40-3] Art. 40 Abs. 3 lit. a: "8300 Franken für jedes minderjährige oder in der
      // beruflichen oder schulischen Ausbildung stehende Kind"
      childRule(() => 'SozKind_EK'),
      // lit. c: "1300 Franken pro Kind für Alleinstehende ..., die mit eigenen Kindern ... einen
      // eigenen Haushalt führen" (single persons only)
      {
        id: 'SozKindAlleinerzieher_EK',
        apply: (ctx) =>
          ctx.household.singleParent
            ? { amount: ctx.household.children * tableValue(ctx, 'SozKindAlleinerzieher_EK') }
            : undefined
      },
      lowIncome
    ]
  }),
  // [BE-StG-64] Art. 64 Abs. 1: "a 18'000 Franken bei rechtlich und tatsächlich ungetrennter Ehe;
  // b 18'000 Franken für jedes Kind, für das der Abzug nach Artikel 40 Absatz 3 Buchstabe a
  // beansprucht werden kann" (single persons: none until 2026); from 2027 (BAG 26-055) "c 9000
  // Franken für jede selbstständig veranlagte natürliche Person" (law amount, the ESTV item of
  // the year if it has one)
  fortune: [
    ...fortuneRules({ singleParent: 'withChildren', children: 'all' }).map((rule) =>
      rule.id === 'SozLedig_VM' ? beSeparatelyAssessedFortuneRule(rule) : rule
    )
  ]
};
