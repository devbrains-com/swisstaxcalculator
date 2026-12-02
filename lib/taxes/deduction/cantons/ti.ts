/**
 * TI (21) deductions. Sources: LT TI (stato 1° gennaio 2026)
 * https://m3.ti.ch/CAN/RLeggi/public/index.php/raccolta-leggi/pdfatto/atto/12086, KB TI
 * https://www.estv2.admin.ch/stp/kb/ti-it.pdf (stato febbraio 2026); verified with the ESTV gross
 * income set 2026.
 */
import { cantonIncomeRules } from '../common';
import { CantonDeductionRules, childRule, fortuneRules } from '../rules';

export const ti: CantonDeductionRules = {
  // [TI-LT-25] Art. 25 cpv. 2: "è stabilita una deduzione complessiva di 3'500 franchi" (from
  // 2026, HauptErw_EK); [TI-LT-32] Art. 32 cpv. 1 lett. g / 1bis: insurance 10'900 / 5'500,
  // + 4'500 / 2'300 without contributions to the 2nd pillar / 3a, + 1'200 per child; cpv. 2:
  // second earner 8'100
  income: cantonIncomeRules({
    // [TI-LT-34] Art. 34 cpv. 1 lett. a: "per ogni figlio minorenne, a tirocinio o agli studi fino
    // al 28.mo anno di età ... 11'500 franchi"
    social: [childRule(() => 'SozKind_EK')]
  }),
  // [TI-LT-48] Art. 48: "a) per i coniugi viventi in comunione domestica 60'000 franchi. b) per
  // ogni figlio minorenne ... 30'000 franchi" (single persons: none)
  fortune: fortuneRules({ singleParent: 'withChildren', children: 'minors' })
};
