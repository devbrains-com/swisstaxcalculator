/**
 * Taxation of pension capital (Kapitalleistungen aus Vorsorge) of the Bund and the 26 cantons.
 *
 * Every rule references its legal basis (article, URL); details, quotes and the verification
 * against the ESTV capital payment calculator (data/fixtures/capital/2026.json): docs/research/
 * (section "A. Pension capital" per canton) and the law audit docs/research/law-audit-2026.md.
 * The law and the official practice are applied, even if the ESTV calculator deviates. Where the
 * law and the official practice are silent, the ESTV behaviour is kept and labelled
 * "convention (ESTV)".
 *
 * Definitions per canton by the first year they apply (2022-2027). The research verified the
 * rules of 2026; where an earlier version of the law was not verified, the former definition of
 * this module is kept for the earlier years (marked "former definition, not verified").
 */
import { byYear, CANTON } from '../cantonRules';
import { PensionCapitalDefinition } from './types';

const BUND = 0;

/** Definitions by canton and the first year they apply */
const definitions: Record<number, Record<number, PensionCapitalDefinition>> = {
  // [FED-DBG-38] DBG Art. 38 Abs. 2: "Die Steuer wird zu einem Fünftel der Tarife nach Artikel 36
  // berechnet." (Art. 36 Abs. 2 / 2bis: tarif of married persons and single persons with children)
  // https://www.fedlex.admin.ch/eli/cc/1991/1184_1184_1184/de#art_38
  [BUND]: { 2022: { tarif: 'ORDINARY', fraction: 1 / 5 } },

  // [ZH-StG-37] § 37 Abs. 1 StG ZH (in force since 1.1.2022, OS 76, 189): rate of an annual benefit
  // of 1/20 of the capital, "die einfache Staatssteuer beträgt jedoch mindestens 2 Prozent";
  // ZStB Nr. 22.1 Rz 4: Verheiratetentarif for married persons and single parents.
  // https://www2.zhlex.zh.ch/appl/zhlex_r.nsf/WebView/083A485AA80549FDC12589D60021B5FA/$File/631.1_8.6.97_121.pdf
  // [ZH-ZStB-173.1] billing directive (expressly including § 37): Rz 45 taxable and rate
  // determining factors "auf die nächsten 100 Franken abzurunden" (capital and annual benefit),
  // Rz 67 percentage rate truncated to three decimals, Rz 71 simple state tax rounded down to the
  // franc. (Rz 78 rounds the billed taxes to CHF 0.05; the output of this calculator is in whole
  // francs, see index.ts.)
  // https://www.zh.ch/de/steuern-finanzen/steuern/treuhaender/steuerbuch/steuerbuch-definition/zstb-173-1.html
  [CANTON.ZH]: {
    2022: {
      tarif: 'EINKOMMENSSTEUER',
      family: 'marriedOrChildren',
      capitalRounding: true,
      annuityFactor: 1 / 20,
      rateDecimals: { decimals: 3, mode: 'truncate' },
      minimum: { percent: 2, of: 'taxable' },
      simpleTaxFloorChf: true
    }
  },

  // [BE-StG-44] Art. 44 StG BE: separate tarif (Abs. 2 married / with children, Abs. 3 others, the
  // VORSORGESTEUER tables of the ESTV data incl. the Freigrenze of Abs. 4 "Kapitalleistungen unter
  // 5300 Franken sind steuerfrei"), Abs. 5 "Restbeträge unter 100 Franken werden nicht
  // berücksichtigt". https://www.belex.sites.be.ch/app/de/texts_of_law/661.11
  [CANTON.BE]: {
    2022: { tarif: 'VORSORGESTEUER', family: 'marriedOrChildren', capitalRounding: true }
  },

  // [LU-StG-58] § 58 Abs. 2 StG LU with the transitional rule § 259f Abs. 1 (2025-2027): 0.5 % for
  // the first 40'000, 1.4 % above (from 2028 1 %), the VORSORGESTEUER table of the ESTV data.
  // https://srl.lu.ch/app/de/texts_of_law/620. Capital rounded down to 100: § 57 Abs. 3 StG LU
  // (income residuals under 100 are disregarded; general rule, applied to the capital).
  // 2022-2024: § 58 Abs. 2 "ein Drittel des Satzes", minimum 0.5 % (all three official versions:
  // https://srl.lu.ch/api/de/versions/3866/pdf_file (2022),
  // https://srl.lu.ch/api/de/versions/3961/pdf_file (2023),
  // https://srl.lu.ch/api/de/versions/4138/pdf_file (2024)).
  [CANTON.LU]: {
    2022: { tarif: 'ORDINARY', fraction: 1 / 3, minimum: { percent: 0.5, of: 'capital' } },
    2025: { tarif: 'VORSORGESTEUER', capitalRounding: true }
  },

  // [UR-StG-45] Art. 45 Abs. 2 StG UR: simple tax 1.9 % for the canton and the municipalities (the
  // VORSORGESTEUER table of the ESTV data), "0.5 Prozent der steuerbaren Kapitalleistung" for the
  // churches. Unchanged 2022-2027. https://rechtsbuch.ur.ch/app/de/texts_of_law/3.2211
  // [UR-StG-40] Art. 40 Abs. 2 rounds the taxable income down to 100; Art. 45 taxes the
  // "steuerbaren Kapitalleistung", no exemption from Art. 40 Abs. 2 found: the capital is rounded
  // down to 100 for all three bases (canton, municipality, church). (ESTV: no rounding.)
  [CANTON.UR]: {
    2022: {
      tarif: 'VORSORGESTEUER',
      capitalRounding: true,
      church: { type: 'capital', percent: 0.5 }
    }
  },

  // [SZ-StG-38] § 38 Abs. 1 StG SZ: rate of an annual benefit of 1/25 of the capital, "Die einfache
  // Steuer beträgt maximal 1.5 Prozent" (version of 21.5.2025, § 250j Abs. 3: capital due after
  // 31.12.2025; before: "maximal 2.5 Prozent", VGer SZ II 2024 48).
  // https://www.sz.ch/public/upload/assets/29694/172_200.pdf
  // [SZ-StG-36] § 36 tarif for the municipalities and churches, § 36a for the canton, § 36 Abs. 2
  // divisor 1.9 for married couples only, top rate on the whole income.
  // Capital rounded down to 100: § 36 Abs. 3 (income residuals); the floors of the annual benefit
  // and of the amount after the divisor 1.9 and the maximum of the unrounded capital: convention
  // (ESTV), no instruction found. (The SZ tax administration still assesses with the former 2.5 %
  // until the Federal Supreme Court decides on the appeal against the revision, cantonal notice
  // https://www.sz.ch/finanzdepartement/steuerverwaltung/privatpersonen/steuerrechnung/steuerkalkulator-fuer-kapitalleistungen.html/8756-8758-8802-10332-10354-13197-13430-10639;
  // the law in force and ESTV: 1.5 %.)
  [CANTON.SZ]: {
    2022: {
      tarif: 'EINKOMMENSSTEUER',
      family: 'married',
      capitalRounding: true,
      annuityFactor: 1 / 25,
      familySplitting: { divisor: 1.9, round100: true },
      topRateOnWholeAmount: true,
      municipalTarif: true,
      maximum: { percent: 2.5, of: 'capital' }
    },
    2026: {
      tarif: 'EINKOMMENSSTEUER',
      family: 'married',
      capitalRounding: true,
      annuityFactor: 1 / 25,
      familySplitting: { divisor: 1.9, round100: true },
      topRateOnWholeAmount: true,
      municipalTarif: true,
      maximum: { percent: 1.5, of: 'capital' }
    }
  },

  // [OW-StG-40] Art. 40 Abs. 2 StG OW: "zu zwei Fünfteln des Tarifs, der für ein Einkommen in der
  // Höhe der steuerbaren Kapitalabfindung anzuwenden wäre"; Art. 38 Abs. 2: "Restbeträge unter
  // Fr. 100.– werden nicht berücksichtigt". https://gdb.ow.ch/app/de/texts_of_law/641.4
  [CANTON.OW]: { 2022: { tarif: 'EINKOMMENSSTEUER', fraction: 2 / 5, capitalRounding: true } },

  // [NW-StG-42] Art. 42 Abs. 3 StG NW: "zu einem Viertel der Steuersätze nach Art. 40 berechnet; der
  // Steuersatz beträgt jedoch mindestens 0.5 Prozent" (since 1.1.2021); Art. 40 Abs. 2 divisor 1.85
  // for married persons and persons living with children; [NW-StG-40] top rate "2.75 Prozent für
  // Einkommen ab Fr. 166'000". https://gesetze.nw.ch/app/de/texts_of_law/521.1
  // Capital rounded down to 100: StV NW § 80 (taxable income residuals under 100 disregarded,
  // https://gesetze.nw.ch/api/de/versions/1431/pdf_file); the floor of the amount after the
  // divisor 1.85: convention (ESTV), kept provisionally.
  [CANTON.NW]: {
    2022: {
      tarif: 'EINKOMMENSSTEUER',
      fraction: 1 / 4,
      family: 'marriedOrChildren',
      capitalRounding: true,
      familySplitting: { divisor: 1.85, round100: true },
      topRateOnWholeAmount: true,
      minimum: { percent: 0.5, of: 'taxable' }
    }
  },

  // [GL-StG-36] Art. 36 Abs. 1 StG GL: "Die einfache Steuer beträgt 4 Prozent" (VORSORGESTEUER
  // table of the ESTV data). https://www.estv2.admin.ch/stp/kb/gl-de.pdf
  [CANTON.GL]: { 2022: { tarif: 'VORSORGESTEUER' } },

  // [ZG-StG-37] § 37 Abs. 2 StG ZG: "für die ersten 216 000 Franken 30 Prozent und für den 216 000
  // Franken übersteigenden Betrag 40 Prozent des massgebenden Tarifs. Die einfache Kantonssteuer
  // beträgt jedoch mindestens 1 Prozent" (unchanged since 2010), threshold indexed (§ 45 Abs. 1),
  // official values: Steuerverwaltung Zug "Sozialabzüge ab 2001-2026"
  // (https://cdn.zg.ch/dam/jcr:736ef31a-f3e3-48f3-ad5d-9870761a47c1/Sozialabz%C3%BCge%20ab%202001-2026.pdf),
  // 2027 not published yet (2026 value). § 35 Abs. 2 tarif for married persons and single parents.
  // https://bgs.zg.ch/app/de/texts_of_law/632.1. Capital rounded down to 100: VO § 43 (taxable
  // income rounded to the next lower hundred, https://bgs.zg.ch/api/de/versions/2286/pdf_file).
  [CANTON.ZG]: {
    2022: {
      tarif: 'EINKOMMENSSTEUER',
      family: 'marriedOrChildren',
      capitalRounding: true,
      bracketShares: {
        thresholds: { 2022: 218200, 2023: 223200, 2024: 227400, 2025: 230400, 2026: 230600 },
        below: 0.3,
        above: 0.4
      },
      minimum: { percent: 1, of: 'taxable' }
    }
  },

  // [FR-LICD-39] Art. 39 LICD (version since 1.1.2023, ROF 2022_108): al. 2 1 % / 2 % / 3 % / 4 % per
  // 50'000, 5 % above; al. 2bis deduction of 10'000 for married persons and persons living with
  // children; al. 4 "Les prestations en capital dont le total annuel net est inférieur à 10'000
  // francs sont exonérées d'impôt" (the ESTV data exempt also exactly 10'000); art. 2 al. 2 fixed
  // rates (the cantonal coefficient of art. 37 does not apply).
  // https://bdlf.fr.ch/app/fr/texts_of_law/631.1. Net capital rounded down to 100: art. 37 al. 4
  // (income rounded to the lower CHF 100; statutory interpretation, art. 39 is a separate tarif).
  // 2022: art. 39 version 2022 (https://bdlf.fr.ch/api/fr/versions/7058/pdf_file): deduction of
  // 5'000 for families, exempt if the annual net capital is below 5'000, tranches 40'000 at 2 %,
  // 40'000 at 3 %, 50'000 at 4 %, 60'000 at 5 %, the rest at 6 %; art. 2 fixed rates. (Art. 39
  // al. 5, half tax on disability loss-of-earnings compensation, is not modelled.)
  [CANTON.FR]: {
    2022: {
      tarif: [
        [40000, 2],
        [40000, 3],
        [50000, 4],
        [60000, 5],
        [Infinity, 6]
      ],
      family: 'marriedOrChildren',
      familyDeduction: 5000,
      exemptBelow: 5000,
      capitalRounding: true,
      cantonTaxRate: 100
    },
    2023: {
      tarif: [
        [50000, 1],
        [50000, 2],
        [50000, 3],
        [50000, 4],
        [Infinity, 5]
      ],
      family: 'marriedOrChildren',
      familyDeduction: 10000,
      exemptBelow: 10000,
      capitalRounding: true,
      cantonTaxRate: 100
    }
  },

  // [SO-StG-47] § 47 Abs. 2 StG SO: "Die Steuer beträgt ein Viertel der nach § 44 berechneten
  // Steuer"; § 44 Abs. 2 divisor 1.9 (married persons, persons living with children);
  // [SO-StG-44] § 44 Abs. 1 "ab 319'900 beträgt die Steuer 10,50 % des gesamten Einkommens" (law
  // applied, ESTV continues the table: +1 CHF). No rounding (no rule in the law, ESTV).
  // https://bgs.so.ch/app/de/texts_of_law/614.11
  [CANTON.SO]: {
    2022: {
      tarif: 'EINKOMMENSSTEUER',
      fraction: 1 / 4,
      family: 'marriedOrChildren',
      familySplitting: { divisor: 1.9, round100: false },
      topRateOnWholeAmount: true
    }
  },

  // [BS-StG-39] § 39 Abs. 1 StG BS: 3 % / 4 % / 6 % / 8 % (VORSORGESTEUER table of the ESTV data),
  // the same for everybody, "ohne Zusammenrechnung unter Ehegatten": the payments of each spouse
  // are taxed separately. https://www.gesetzessammlung.bs.ch/api/de/versions/6834/pdf_file
  // No rounding of the capital: the published § 39 tarif starts at CHF 0 (the ordinary tarif at
  // CHF 100), § 36 Abs. 3 is limited to "nach diesen Tarifen" (ESTV: rounded down to 100).
  // Church: the church tax is a percentage of the cantonal income tax (Roman Catholic Steuerordnung
  // §§ 1, 37, https://www.rkk-bs.ch/media/files/8AR4L98T/6.10_Steuerordnung.pdf?dl=1, also in
  // Riehen / Bettingen on the full cantonal tax; Reformed ordinance https://www.erk-bs.ch/rechtstext/IV+D+1);
  // the Wegleitung describes the capital tax as cantonal income tax at a special tariff, no § 39
  // exemption found: church rate x simple tax (ESTV: no church tax).
  [CANTON.BS]: {
    2022: { tarif: 'VORSORGESTEUER', separateBeneficiaries: true }
  },

  // [BL-StG-36] § 36 Abs. 2 StG BL: "a. für die ersten CHF 400'000: 2% b für über CHF 400'000
  // liegende Beträge: 6% insgesamt aber nicht mehr als 4,5%" (VORSORGESTEUER table of the ESTV
  // data; version since 2023, earlier versions not checked). https://bl.clex.ch/app/de/texts_of_law/331
  // § 36: payments to jointly assessed persons "werden untereinander nicht zusammengerechnet":
  // each beneficiary is taxed separately. https://bl.clex.ch/app/de/texts_of_law/331/art/36
  // No rounding (no rule found in the law; convention (ESTV)).
  // [BL-KirchG-8a] church: roman catholic in percent of the cantonal tax (VO über Steuern § 4,
  // https://www.kathbl.ch/sites/default/assets/File/Voranschl%C3%A4ge%20der%20Landeskirche/VO%20%C3%BCber%20Steuern%20und%20Finanzausgleich%20-%20V%2001_2021%20mit%20Deckblatt.pdf#page=2);
  // reformed: one fifth (https://www.ref-bl.ch/?r=330, Finanzordnung Anhang I § 1 Abs. 4 "zu einem
  // Fünftel des Einkommenssteuersatzes"), i.e. the church rate of 1/5 of the capital; christ
  // catholic: Steuerreglement of the parish § 3 "mit 20% des Einkommenssatzes" (regulation filed
  // by Niederdorf, https://niederdorf.ch/sites/default/files/2017-11/Christkatholische%20Kirchgemeinde%20BL-%20Vertrag%20Steuereinzug-3500.05.pdf#page=3;
  // identical coverage of every christ catholic parish not found).
  // Families of more than one confession: Vereinbarung der Landeskirchen vom 23. Mai 2000 (gestützt
  // auf § 8a Abs. 3 Kirchengesetz) § 1 Abs. 1 lit. b "für die beiden ... Ehegatten ... und die
  // Gesamtheit der ihrer elterlichen Sorge anvertrauten Kinder: je einen Drittel der gesamten
  // Steuer", lit. c single parent and children "je die Hälfte", Abs. 2 the children's share "nach
  // der Zahl der den einzelnen Konfessionen angehörenden Kinder"; § 2: each share by the rules of
  // its church. https://www.ref-bl.ch/rechtstext/5.16
  [CANTON.BL]: {
    2022: {
      tarif: 'VORSORGESTEUER',
      separateBeneficiaries: true,
      churchFamilyShares: true,
      maximum: { percent: 4.5, of: 'capital' },
      churchByConfession: {
        roman: { type: 'cantonTax' },
        protestant: { type: 'capital', percent: 20 },
        christ: { type: 'capital', percent: 20 }
      }
    }
  },

  // [SH-StG-40] Art. 40 Abs. 2 StG SH: "Die Steuer wird zu einem Fünftel des Tarifs nach Art. 38
  // berechnet"; Art. 38 Abs. 2 divisor 1.9 (married persons, persons living with children),
  // Abs. 4 rounding down to 100, [SH-StG-38] Abs. 1 lit. n "Für Einkommen über Fr. 210'100.00
  // beträgt der Steuersatz einheitlich 9.9 Prozent" (law applied; ESTV evaluates the table on the
  // full capital, also for families). https://rechtsbuch.sh.ch/app/de/texts_of_law/641.100
  // The floor of the amount after the divisor 1.9: convention (ESTV), kept provisionally.
  [CANTON.SH]: {
    2022: {
      tarif: 'EINKOMMENSSTEUER',
      fraction: 1 / 5,
      family: 'marriedOrChildren',
      capitalRounding: true,
      familySplitting: { divisor: 1.9, round100: true },
      topRateOnWholeAmount: true
    }
  },

  // [AR-StG-41] Art. 41 Abs. 1 StG AR: 0.75 % / 1 % (Verheiratetentarif: married persons, persons
  // living with children) resp. 1 % / 1.3333 % (others), threshold indexed (417'200 from 2024),
  // the VORSORGESTEUER tables of the ESTV data. https://www.estv2.admin.ch/stp/kb/ar-de.pdf
  // Capital rounded down to 100: Art. 39 Abs. 2 (residuals under 100 disregarded for the taxable
  // income; general rule, https://ar.clex.ch/api/de/versions/1634/pdf_file).
  [CANTON.AR]: {
    2022: { tarif: 'VORSORGESTEUER', family: 'marriedOrChildren', capitalRounding: true }
  },

  // [AI-StG-40] Art. 40 Abs. 1 StG AI: "Die einfache Steuer beträgt einen Viertel des Satzes gemäss
  // Art. 38 Abs. 1 - 3 dieses Gesetzes, mindestens aber 0,5 Prozent"; Art. 38 Abs. 3 rate of half
  // the income (married persons, persons living with children).
  // https://www.estv2.admin.ch/stp/kb/ai-de.pdf. Capital rounded down to 100: Art. 38 Abs. 5
  // rounds "das steuerbare Gesamteinkommen" (https://ai.clex.ch/app/de/texts_of_law/640.000;
  // Art. 40 refers to Art. 38 Abs. 1-3 only, interpretation). Minimum on the capital as paid:
  // convention (ESTV), no capital-specific instruction found.
  [CANTON.AI]: {
    2022: {
      tarif: 'EINKOMMENSSTEUER',
      fraction: 1 / 4,
      family: 'marriedOrChildren',
      capitalRounding: true,
      familySplitting: { divisor: 2, round100: false },
      minimum: { percent: 0.5, of: 'capital' }
    }
  },

  // [SG-StG-52] Art. 52 Abs. 2/3 StG SG: 2.0 % for married persons and persons living with children,
  // 2.2 % for the others (linear since 2016, the VORSORGESTEUER tables of the ESTV data).
  // https://www.gesetzessammlung.sg.ch/app/de/texts_of_law/811.1. No rounding (no floor
  // requirement found; convention (ESTV)).
  [CANTON.SG]: { 2022: { tarif: 'VORSORGESTEUER', family: 'marriedOrChildren' } },

  // [GR-StG-40a] Art. 40a StG GR: rate of an annual benefit of 1/15 of the capital (VORSORGESTEUER
  // tables, Art. 39 Abs. 2/3 divisor 1.9 for married persons and persons living with children),
  // "mindestens zum Satz von 1,5 Prozent ... Die Maximalbelastung beträgt 2 Prozent", Abs. 4
  // "Kapitalleistungen unter 5600 (6200, indexed from 2025) Franken werden nicht besteuert".
  // https://www.estv2.admin.ch/stp/kb/gr-de.pdf. The annual benefit is "ein Fünfzehntel der
  // Kapitalleistung" (https://www.gr-lex.gr.ch/api/de/versions/3686/pdf_file), not rounded (the
  // ordinary tarif has no CHF 100 floor; ESTV rounds it down to 100).
  [CANTON.GR]: {
    2022: {
      tarif: 'VORSORGESTEUER',
      family: 'marriedOrChildren',
      annuityFactor: 1 / 15,
      annuityRounding: 'none',
      familySplitting: { divisor: 1.9, round100: false },
      minimum: { percent: 1.5, of: 'capital' },
      maximum: { percent: 2, of: 'capital' },
      exemptBelow: 5600
    },
    2025: {
      tarif: 'VORSORGESTEUER',
      family: 'marriedOrChildren',
      annuityFactor: 1 / 15,
      annuityRounding: 'none',
      familySplitting: { divisor: 1.9, round100: false },
      minimum: { percent: 1.5, of: 'capital' },
      maximum: { percent: 2, of: 'capital' },
      exemptBelow: 6200
    }
  },

  // [AG-StG-45] § 45 Abs. 1 StG AG: "Jahressteuer zu 30 % des Tarifs, mindestens aber zum Satz von
  // 1 %"; § 43 Abs. 2 rate of half the income (married persons, persons living with children),
  // Abs. 3 "Restbeträge des Einkommens unter Fr. 100.– fallen ausser Betracht".
  // https://gesetzessammlungen.ag.ch/app/de/texts_of_law/651.100 (version 2025/2026, earlier
  // versions not checked). [AG-StGV-29] StGV § 29 Abs. 1: the simple cantonal income tax amounts
  // are "auf den nächsten Franken abzurunden" (https://gesetzessammlungen.ag.ch/api/de/versions/3915/pdf_file);
  // the cantonal § 45 guide calls the result "Einfache (100%) Kantonssteuer": the simple tax is
  // rounded down to the franc after 30 % and the 1 % minimum (better supported reading; the
  // heading of § 29 refers to § 43, no § 45-specific ruling found; ESTV: not rounded).
  [CANTON.AG]: {
    2022: {
      tarif: 'EINKOMMENSSTEUER',
      fraction: 0.3,
      family: 'marriedOrChildren',
      capitalRounding: true,
      familySplitting: { divisor: 2, round100: false },
      minimum: { percent: 1, of: 'taxable' },
      simpleTaxFloorChf: true
    }
  },

  // [TG-StG-39] § 39 Abs. 2 StG TG: "2 Prozent für Verheiratete in ungetrennter Ehe und 2,4 Prozent
  // für die übrigen Steuerpflichtigen" (StP 39 Nr. 2: also single parents; the VORSORGESTEUER
  // tables of the ESTV data). https://www.rechtsbuch.tg.ch/app/de/texts_of_law/640.1
  // Capital rounded down to 100: convention (ESTV), kept provisionally (no special instruction
  // found).
  [CANTON.TG]: {
    2022: { tarif: 'VORSORGESTEUER', family: 'marriedOrChildren', capitalRounding: true }
  },

  // [TI-LT-38] Art. 38 cpv. 2 LT: rate of the corresponding annual benefit (art. 35 tarif, cpv. 2
  // for married persons and persons with children), "ritenuto un'aliquota minima del 2 per cento
  // e un'aliquota massima del 3 per cento" (maximum since 1.1.2024, BU 2024, 186).
  // https://m3.ti.ch/CAN/RLeggi/public/index.php/raccolta-leggi/pdfatto/atto/12086
  // [TI-CIRC-3-2009] Circolare 3/2009: each payment is converted with the coefficient of its
  // beneficiary (federal table by age and sex, conversionTable.ts), "rispettivi coefficienti e
  // cumulare le rendite vitalizie"; the individual annuities are shown to the franc (truncated,
  // convention) and added; the tarif rounding of Art. 35 cpv. 3 (fractions below 100 disregarded)
  // is applied once to the sum. https://m4.ti.ch/fileadmin/DFE/DC/DOC-CIRC/circ_2009_03.pdf#page=6
  // (ESTV: 5.06 % of the capital, rounded down to 100.)
  [CANTON.TI]: {
    2022: {
      tarif: 'EINKOMMENSSTEUER',
      family: 'marriedOrChildren',
      annuityFactor: 'conversionTable',
      annuityPerBeneficiaryFloorChf: true,
      minimum: { percent: 2, of: 'capital' }
    },
    2024: {
      tarif: 'EINKOMMENSSTEUER',
      family: 'marriedOrChildren',
      annuityFactor: 'conversionTable',
      annuityPerBeneficiaryFloorChf: true,
      minimum: { percent: 2, of: 'capital' },
      maximum: { percent: 3, of: 'capital' }
    }
  },

  // [VD-LI-49] Art. 49 LI VD: al. 2 "taux représentant le cinquième des taux d'imposition inscrits
  // à l'article 47", al. 4 quotient familial of the spouses without children (1.8).
  // https://www.lexfind.ch/tolv/249853/fr. The fifth applies since 1.1.2022 (amendment, footnote
  // 41 of the LI). [VD-LRIPP] art. 4 LRIPP: the reductions of 2024-2026 do not apply to art. 49;
  // 2027: the 12 % reduction includes art. 49. Capital and rate determining amount rounded down to
  // 100: art. 46 covers the "revenu imposable" and the "revenu déterminant pour le taux".
  [CANTON.VD]: {
    2022: {
      tarif: 'EINKOMMENSSTEUER',
      fraction: 1 / 5,
      family: 'married',
      familyTableForAll: true,
      capitalRounding: true,
      familySplitting: { divisor: 1.8, round100: true }
    },
    2027: {
      tarif: 'EINKOMMENSSTEUER',
      fraction: 1 / 5,
      family: 'married',
      familyTableForAll: true,
      capitalRounding: true,
      familySplitting: { divisor: 1.8, round100: true },
      cantonTaxReduction: 0.88
    }
  },

  // [VS-LF-33b] Art. 33b LF VS: al. 1 rate of periodic benefits, at least the minimum rate (2 %,
  // art. 32 al. 1), at most 4 %; al. 4 reduction of 2 % for married persons and persons living with
  // children, "au maximum de 2'340 francs", indexed (art. 236), dated amounts:
  // 2022 2'340 (law), 2023 2'395 (observed in the SCC capital calculator, assessment schedule not
  // confirmed), 2024 2'430 (SCC published schedule, Art. 33b row; the SCC calculator implies
  // 2'435: conflict between two official sources), 2025-2026 2'450, 2027 2'485 (vs.ch "Déductions
  // forfaitaires"). ESTV applies 2'440 in 2026.
  // https://lex.vs.ch/app/fr/texts_of_law/642.1 ·
  // https://www.vs.ch/documents/508074/2415174/D%C3%A9ductions+forfaitaires+2025_prov.pdf/8cbcd3a9-7982-2445-7b34-881345498bb9
  // [VS-SCC] official procedure (vs.ch "Calcul de l'impôt cantonal / communal", SCC capital
  // calculator https://taxcalculator.apps.vs.ch/home/benefit): capital rounded down to 100, annual
  // benefit = annuity of each beneficiary by the federal conversion table (age, sex,
  // conversionTable.ts) rounded down to 100, de-indexed by steps of 10 % "au franc près sans
  // arrondir et sans décimales", rate in percent with 4 decimals, applied to the rounded capital;
  // minimum rate 2 % (art. 32 al. 1) of the simple tax, maximum 4 % (art. 33b al. 1 "au plus, au
  // taux maximum de 4 pour cent") of the effective cantonal / municipal tax after the municipal
  // coefficient, before the family reduction (SCC Agarn: city 20'020 for 500'567).
  // (ESTV: 50.77 per mille for everybody, exact de-indexation, maximum of the simple tax.)
  // Church: [VS-LF] LREE art. 14 al. 2 percent of the municipal tax.
  [CANTON.VS]: {
    2022: vsDefinition(2340),
    2023: vsDefinition(2395),
    2024: vsDefinition(2430),
    2025: vsDefinition(2450),
    2027: vsDefinition(2485)
  },

  // [GE-LIPP-45] Art. 45 LIPP: al. 2 "taux représentant le cinquième du barème inscrit à l'article
  // 41", al. 3 art. 41 al. 2-4 reserved (rate of half the income for married persons and persons
  // with children). https://silgeneve.ch/legis/data/rsg_d3_08.htm. [GE-LDIRPP-1] cantonal rate as
  // the ordinary income tax. No rounding of the capital (no floor requirement found;
  // convention (ESTV)).
  [CANTON.GE]: {
    2022: {
      tarif: 'EINKOMMENSSTEUER',
      fraction: 1 / 5,
      family: 'marriedOrChildren',
      familySplitting: { divisor: 2, round100: false },
      cantonTaxRate: 'ordinary'
    }
  },

  // [NE-LCdir-42] Art. 42 LCdir: "taux représentant le quart du barème déterminant pour l'impôt sur
  // le revenu ... a) le taux de l'impôt de base ne peut être inférieur à 2,5%"; art. 40bquater
  // al. 3 (2024-2026) rate of 52 % of the income for married persons and persons with children.
  // https://rsn.ne.ch/DATA/program/books/rsne/pdf/631.0.pdf. [NE-SCCO] official calculator
  // (computePrestation, https://sccoonlinecalculatorpp.ne.ch/): tarif and minimum on the original
  // capital (no rounding of the capital; ESTV: rounded down to 100), family rate at
  // floor100(0.52 x capital), tranches rounded down to CHF 0.05 (applied to the last, partial
  // tranche; the cumulated amounts of the earlier tranches are those of the ESTV tarif data).
  [CANTON.NE]: {
    2022: {
      tarif: 'EINKOMMENSSTEUER',
      fraction: 1 / 4,
      family: 'marriedOrChildren',
      familySplitting: { share: 0.52, round100: true },
      trancheRounding: 0.05,
      minimum: { percent: 2.5, of: 'capital' }
    }
  },

  // [JU-LI-37] Art. 37 LI JU, ADLI art. 2 (VORSORGESTEUER tables of the ESTV data): art. 35 al. 1
  // scale for married persons and single parents (ESTV: concubinage with children = others).
  // [JU-LREE-17] church tax in percent of the cantonal tax.
  // https://rsju.jura.ch/fr/viewdocument.html?idn=20113&id=39355 . Capital rounded down to 100:
  // art. 150 LI (income assessments "arrondies à la centaine de francs inférieure",
  // https://rsju.jura.ch/fr/viewdocument.html?idn=20113&id=37000).
  [CANTON.JU]: {
    2022: {
      tarif: 'VORSORGESTEUER',
      family: 'marriedOrSingleParent',
      capitalRounding: true,
      church: { type: 'cantonTax' }
    }
  }
};

function vsDefinition(familyReductionMax: number): PensionCapitalDefinition {
  return {
    tarif: 'EINKOMMENSSTEUER',
    family: 'marriedOrChildren',
    capitalRounding: true,
    annuityFactor: 'conversionTable',
    indexed: true,
    rateDecimals: { decimals: 4, mode: 'round' },
    municipalTarif: true,
    minimum: { percent: 2, of: 'taxable' },
    maximum: { percent: 4, of: 'taxable' },
    maximumOnEffectiveTax: true,
    familyTaxReduction: { percent: 2, max: familyReductionMax },
    church: { type: 'cityTax' }
  };
}

/** First tax year with pension capital taxes of the confederation and every canton */
export const pensionCapitalFirstYear = Math.max(
  ...Object.values(definitions).map((byYearDefs) =>
    Math.min(...Object.keys(byYearDefs).map(Number))
  )
);

/** The pension capital taxes of the confederation and the canton are defined for the year */
export const isPensionCapitalSupported = (cantonId: number, year: number) =>
  [0, cantonId].every(
    (id) => definitions[id] !== undefined && byYear(definitions[id], year) !== undefined
  );

/** Definition of the pension capital taxes of a canton (0: Bund) and year */
export const getPensionCapitalDefinition = (cantonId: number, year: number) => {
  const byCanton = definitions[cantonId];
  const definition = byCanton ? byYear(byCanton, year) : undefined;
  if (!definition) {
    throw new Error(`No pension capital definition found for canton ${cantonId}, year ${year}`);
  }
  return definition;
};
