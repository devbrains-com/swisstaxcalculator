/**
 * JU (11) deductions. Sources: LI JU, ADLI 2026 (amounts unchanged from 2025), KB JU
 * https://www.estv2.admin.ch/stp/kb/ju-fr.pdf (état février 2026); verified with the ESTV gross
 * income set 2026.
 */
import { cantonIncomeRules } from '../common';
import {
  CantonDeductionRules,
  childRule,
  fixedRule,
  fortuneRules,
  insuranceRule,
  tableValue
} from '../rules';

/**
 * [JU-LI-31] Art. 31 let. d LI / ADLI 2026: "jusqu'à concurrence de 6 800 francs pour les
 * contribuables mariés ... et de la moitié de ce montant pour les autres contribuables; ces
 * montants sont augmentés pour les jeunes en formation, dès l'année qui suit leur 18ème
 * anniversaire, du même montant que celui déterminant pour les autres contribuables; de 1 020
 * francs par enfant à charge et de 790 francs lorsque le contribuable ou l'un des conjoints ... ne
 * verse pas de cotisations" (ESTV items: 790 per spouse without contributions). KEEP: the 790 is
 * "par personne" (instructions 2025, code 525
 * https://www.jura.ch/Htdocs/Files/v/fbfe342f553cc9a6c6308a419f6b18321f83e406d5d9ef01bcacf5413207e4b7.pdf/Guide-general-2025.pdf?download=1)
 */
const insurance = insuranceRule((ctx) => {
  const h = ctx.household;
  const without = h.personsWithoutPensionContributions;
  let maximum = h.married
    ? tableValue(
        ctx,
        without === 0
          ? 'KKSparzVerhBeideMitBVGS3a_EK'
          : without === 1
            ? 'KKSparzVerhEineOhneBVGS3a_EK'
            : 'KKSparzVerhBeideOhneBVGS3a_EK'
      )
    : tableValue(ctx, without > 0 ? 'KKSparLedigOhneBVGS3a_EK' : 'KKSparLedigMitBVGS3a_EK');
  for (const age of h.childrenAges) {
    maximum += tableValue(ctx, age < 19 ? 'KKSparProminderjKind_EK' : 'KKSparProvolljKind_EK');
  }
  return maximum;
});

export const ju: CantonDeductionRules = {
  // [JU-LI-24] Art. 24 LI / ADLI 2026: professional expenses 20 %, max. 4'100; [JU-LI-32]
  // Art. 32 al. 2: second earner 2'700
  income: cantonIncomeRules({
    insurance,
    social: [
      // [JU-LI-34] Art. 34 al. 1 let. i: "3 700 francs pour les époux qui vivent en ménage commun"
      fixedRule('SozVerheiratet_EK', (ctx) => ctx.household.married),
      // let. h: "2 700 francs aux personnes veuves, divorcées, séparées ou célibataires qui
      // exercent une activité lucrative et tiennent ménage indépendant avec leurs enfants à
      // charge". Let. b (SozLedig_EK 1'800) only covers divorced or separated persons with the
      // right to receive their minor children: not applied (law; ESTV grants it to every single
      // person without children)
      fixedRule(
        'SozAlleinerzieher_EK',
        (ctx) => ctx.household.singleParent && ctx.input.persons[0].income > 0
      ),
      // let. d: "5 700 francs pour chaque enfant jusqu'à 18 ans révolus ou qui fait un
      // apprentissage ou des études ...; ce montant est porté à 6 400 francs par enfant à partir de
      // trois enfants à charge"
      childRule((_, __, ctx) =>
        ctx.household.children < 3 ? 'SozKinderAnzahl1Oder2_EK' : 'SozKinderAnzahlUeber2_EK'
      )
    ]
  }),
  // [JU-LI-47] Art. 47 LI / ADLI 2026 art. 3: "a) 57 000 francs pour les couples mariés ...; b) la
  // moitié de ce montant pour les autres contribuables et pour chaque enfant à charge"
  fortune: fortuneRules({ singleParent: 'withChildren', children: 'all' })
};
