/**
 * OW (15) deductions. Sources: StG OW (GDB 641.4, 2026), ABBerufskosten, KB OW
 * https://www.estv2.admin.ch/stp/kb/ow-de.pdf (Stand Februar 2026); verified with the ESTV gross
 * income set 2026.
 */
import { cantonIncomeRules } from '../common';
import {
  CantonDeductionRules,
  DeductionRule,
  byFormat,
  childRule,
  fixedRule,
  fortuneRules,
  lawAmount,
  percentFloor,
  reineinkommen
} from '../rules';

/**
 * [OW-StG-37-1f] Art. 37 Abs. 1 lit. f: "1. für Steuerpflichtige, die mit Kindern ...
 * zusammenleben und über ein Reineinkommen von unter Fr. 100 000.– verfügen, 10 % der Differenz
 * ...; 2. für Ehepaare ... ohne Kinder ... unter Fr. 75 000.–...; 3. für die übrigen
 * Steuerpflichtigen ... unter Fr. 50 000.–" (law amounts, not in the ESTV data). Stable since 2022:
 * the archived 2022 version has the same limits https://gdb.ow.ch/api/de/versions/1725/pdf_file
 */
const lowIncomeLimits: Record<number, { children: number; married: number; others: number }> = {
  // not before 2012: the ESTV calculator grants it from 2012 (gross income sets 2010-2014; the same
  // limits 2012-2021)
  2010: { children: 0, married: 0, others: 0 },
  2012: { children: 100000, married: 75000, others: 50000 }
};

/**
 * Reineinkommen of art. 37: net income less the deductions of art. 28-35. Parents taxed
 * separately who share the child deduction (ch. 1: "so ist auch der Sonderabzug hälftig
 * aufzuteilen"): the deduction of ch. 1 from the own Reineinkommen, then the share (Dienstanleitung
 * 21/2025 ch. 1.6: "aufgrund des entsprechenden Reineinkommens jedes Elternteiles separat berechnet
 * und dann halbiert"); a parent without a share is one of the others (ch. 3)
 */
const lowIncome: DeductionRule = {
  id: 'SozBeschEK_EK',
  name: 'Sonderabzug bescheidene Einkommen',
  ownChildShare: true,
  apply: (ctx) => {
    const h = ctx.household;
    const limits = lawAmount(lowIncomeLimits, ctx.year);
    const share = h.children > 0 ? (ctx.childShare ?? 1) : 0;
    const limit = share > 0 ? limits.children : h.married ? limits.married : limits.others;
    const amount = percentFloor(Math.max(0, limit - reineinkommen(ctx)), 10);
    return { amount: share > 0 ? share * amount : amount };
  }
};

export const ow: CantonDeductionRules = {
  // [OW-ABBerufskosten-3] professional expenses 3 %, min. 2'000, max. 4'000; [OW-StG-35]
  // Art. 35 Abs. 1 lit. g: insurance 3'300 / 1'700, + 50 % without contributions to the 2nd
  // pillar / 3a, + 700 per child; Abs. 2: second earner 3'400
  income: cantonIncomeRules({
    social: [
      lowIncome,
      // [OW-StG-37] Art. 37 Abs. 1 lit. a: "für Ehepaare ..., sowie für ... ledige
      // Steuerpflichtige, die allein mit Kindern ... im gleichen Haushalt zusammenleben ..., 20
      // Prozent des Reineinkommens, mindestens Fr. 4 300.–, höchstens Fr. 10 000.–"
      {
        id: 'SozVerheiratet_EK',
        apply: (ctx) =>
          ctx.household.married
            ? { amount: byFormat(ctx, 'SozVerheiratet_EK', reineinkommen(ctx)) }
            : undefined
      },
      // Cohabiting parents of joint children: the practice gives the deduction to one of them,
      // "in der Regel demjenigen Elternteil mit dem höheren Einkommen" (Dienstanleitung 21/2025
      // ch. 1.4, case 2.1.2.2.1: "EA | kein EA"; jointChildren.ts). A cohabiting person with
      // children of its own alone: not granted ("allein mit Kindern", as the ESTV calculator)
      {
        id: 'SozAlleinerzieher_EK',
        apply: (ctx) =>
          ctx.household.singleParent || ctx.joint?.family
            ? { amount: byFormat(ctx, 'SozAlleinerzieher_EK', reineinkommen(ctx)) }
            : undefined
      },
      // lit. b: child deduction 6'200 per minor child or child in education
      childRule(() => 'SozKind_EK'),
      // lit. e: "1. Fr. 10 000.– für Ehepaare...; 2. Fr. 10 000.– für die übrigen
      // Steuerpflichtigen"
      fixedRule('SozZusAbzug_EK', () => true)
    ]
  }),
  // [OW-StG-54] Art. 54 Abs. 1: married 50'000, others 25'000, "b. ... Fr. 10 000.– für jedes
  // Kind" with a child deduction
  fortune: fortuneRules({ singleParent: 'withChildren', children: 'all' })
};
