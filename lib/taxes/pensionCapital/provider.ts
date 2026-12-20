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
 * Definitions per canton by the first year they apply (2010-2027). The rules of 2026 were verified
 * against the ESTV capital set 2026; the versions of the law in force in every year 2010-2025 were
 * read in the official version histories (cantonal law collections, LexFind archive) and checked
 * against the ESTV capital sets 2013, 2019 and 2022 (data/fixtures/capital/; legal register:
 * docs/legal-references.md, "Pension capital: versions 2010-2026"). Procedural details that the
 * law leaves to the practice of the tax administration (rounding, SCC procedure in VS) are only
 * documented for recent years; for earlier years they are assumed unchanged (marked in the
 * register).
 */
import { byYear, CANTON } from '../cantonRules';
import { PensionCapitalDefinition } from './types';

const BUND = 0;

/** [JU-LI-37] JU, all years (the tranche of the year is in the ESTV tables) */
const juDefinition: PensionCapitalDefinition = {
  tarif: 'VORSORGESTEUER',
  family: 'marriedOrSingleParent',
  capitalRounding: true,
  church: { type: 'cantonTax' }
};

/** Definitions by canton and the first year they apply */
const definitions: Record<number, Record<number, PensionCapitalDefinition>> = {
  // [FED-DBG-38] DBG Art. 38 Abs. 2: "Die Steuer wird zu einem Fünftel der Tarife nach Artikel 36
  // berechnet." (Art. 36 Abs. 2 / 2bis: tarif of married persons and single persons with children)
  // https://www.fedlex.admin.ch/eli/cc/1991/1184_1184_1184/de#art_38
  // 2010-2026 one fifth (2011-2013 "Tarife nach Artikel 214 Absätze 1 und 2": single parents still
  // with the married tarif, KS 30 Ziff. 13.4.11, without the reduction per child).
  [BUND]: { 2010: { tarif: 'ORDINARY', fraction: 1 / 5 } },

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
  // 2010-2021: § 37 Abs. 1 original version "eine jährliche Leistung von einem Zehntel der
  // Kapitalleistung ... mindestens 2 Prozent" (Nachtrag 069 / 103); ZStB 173.1 of 9.12.2008.
  [CANTON.ZH]: {
    2010: {
      tarif: 'EINKOMMENSSTEUER',
      family: 'marriedOrChildren',
      capitalRounding: true,
      annuityFactor: 1 / 10,
      rateDecimals: { decimals: 3, mode: 'truncate' },
      minimum: { percent: 2, of: 'taxable' },
      simpleTaxFloorChf: true
    },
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
  // 2010: Abs. 2 (version of 24.2.2008) and Abs. 3 (version of 23.11.2004), Freigrenze 5'000
  // (https://www.lexfind.ch/tolv/110028/de): law brackets, the ESTV data of 2010 have no family
  // table and two wrong bracket widths (157'000 / 262'000). 2011 rates 0.65-2.0 %, Freigrenze 5'200
  // (BAG 10-113), 2012 brackets indexed (BAG 11-99), 2024 5'300: the ESTV tables match the law.
  [CANTON.BE]: {
    2010: {
      tarif: [
        [26300, 0.8],
        [26300, 1.05],
        [52500, 1.35],
        [52500, 1.4],
        [105000, 1.6],
        [157500, 2.0],
        [262500, 2.3],
        [525000, 2.4],
        [Infinity, 2.5]
      ],
      familyTarif: [
        [52500, 0.8],
        [52500, 1.15],
        [105000, 1.45],
        [105000, 1.6],
        [210000, 1.85],
        [315000, 2.25],
        [525000, 2.4],
        [Infinity, 2.5]
      ],
      family: 'marriedOrChildren',
      exemptBelow: 5000,
      capitalRounding: true
    },
    2011: { tarif: 'VORSORGESTEUER', family: 'marriedOrChildren', capitalRounding: true }
  },

  // [LU-StG-58] § 58 Abs. 2 StG LU with the transitional rule § 259f Abs. 1 (2025-2027): 0.5 % for
  // the first 40'000, 1.4 % above (from 2028 1 %), the VORSORGESTEUER table of the ESTV data.
  // https://srl.lu.ch/app/de/texts_of_law/620. Capital rounded down to 100: § 57 Abs. 3 StG LU
  // (income residuals under 100 are disregarded; general rule, applied to the capital).
  // 2010-2024: § 58 Abs. 2 "ein Drittel des Satzes", minimum 0.5 % (identical in every version since
  // 2010, e.g. https://srl.lu.ch/api/de/versions/626/pdf_file (2010),
  // https://srl.lu.ch/api/de/versions/3866/pdf_file (2022),
  // https://srl.lu.ch/api/de/versions/3961/pdf_file (2023),
  // https://srl.lu.ch/api/de/versions/4138/pdf_file (2024)).
  [CANTON.LU]: {
    2010: { tarif: 'ORDINARY', fraction: 1 / 3, minimum: { percent: 0.5, of: 'capital' } },
    2025: { tarif: 'VORSORGESTEUER', capitalRounding: true }
  },

  // [UR-StG-45] Art. 45 Abs. 2 StG UR: simple tax 1.9 % for the canton and the municipalities (the
  // VORSORGESTEUER table of the ESTV data), "0.5 Prozent der steuerbaren Kapitalleistung" for the
  // churches. Unchanged 2022-2027. https://rechtsbuch.ur.ch/app/de/texts_of_law/3.2211
  // [UR-StG-40] Art. 40 Abs. 2 rounds the taxable income down to 100; Art. 45 taxes the
  // "steuerbaren Kapitalleistung", no exemption from Art. 40 Abs. 2 found: the capital is rounded
  // down to 100 for all three bases (canton, municipality, church). (ESTV: no rounding.)
  // 2010: Art. 50 Abs. 2 StG of 1.1.2009 (same rates, https://www.lexfind.ch/tolv/89115/de); that
  // version has no rounding rule of the taxable income (the ordinance was not checked): no rounding.
  // Art. 45 of the revised StG since 1.1.2011.
  [CANTON.UR]: {
    2010: { tarif: 'VORSORGESTEUER', church: { type: 'capital', percent: 0.5 } },
    2011: {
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
  // 2010-2014 "maximal 2 Prozent" and one tarif for canton and municipalities (§ 36, top rate 3.65 %
  // above 225'800; https://www.lexfind.ch/tolv/84212/de); 2.5 % since 2015 (version of 21.5.2014,
  // https://www.lexfind.ch/tolv/84227/de) with the cantonal tarif § 36a.
  [CANTON.SZ]: {
    2010: {
      tarif: 'EINKOMMENSSTEUER',
      family: 'married',
      capitalRounding: true,
      annuityFactor: 1 / 25,
      familySplitting: { divisor: 1.9, round100: true },
      topRateOnWholeAmount: true,
      maximum: { percent: 2, of: 'capital' }
    },
    2015: {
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
  // Unchanged 2010-2026.
  [CANTON.OW]: { 2010: { tarif: 'EINKOMMENSSTEUER', fraction: 2 / 5, capitalRounding: true } },

  // [NW-StG-42] Art. 42 Abs. 3 StG NW: "zu einem Viertel der Steuersätze nach Art. 40 berechnet; der
  // Steuersatz beträgt jedoch mindestens 0.5 Prozent" (since 1.1.2021); Art. 40 Abs. 2 divisor 1.85
  // for married persons and persons living with children; [NW-StG-40] top rate "2.75 Prozent für
  // Einkommen ab Fr. 166'000" (2027 revision: 2.59 % from 143'000, read from the tarif data of the
  // year). https://gesetze.nw.ch/app/de/texts_of_law/521.1
  // Capital rounded down to 100: StV NW § 80 (taxable income residuals under 100 disregarded,
  // https://gesetze.nw.ch/api/de/versions/1431/pdf_file); the floor of the amount after the
  // divisor 1.85: convention (ESTV), kept provisionally.
  // 2010-2020: "zu zwei Fünfteln der Steuersätze nach Art. 40 ..., mindestens 0,8 Prozent" (change
  // table: Art. 42 Abs. 3 in force 01.01.2021; ESTV Kantonsblatt 2020); top rate 3.0 % from 300'000
  // in 2010, 2.75 % since 2011 (in the ESTV tarif data).
  [CANTON.NW]: {
    2010: {
      tarif: 'EINKOMMENSSTEUER',
      fraction: 2 / 5,
      family: 'marriedOrChildren',
      capitalRounding: true,
      familySplitting: { divisor: 1.85, round100: true },
      topRateOnWholeAmount: true,
      minimum: { percent: 0.8, of: 'taxable' }
    },
    2021: {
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
  // 4 % since 1.1.2010 (until 2009: rate of 1/20, min 5 %).
  [CANTON.GL]: { 2010: { tarif: 'VORSORGESTEUER' } },

  // [ZG-StG-37] § 37 Abs. 2 StG ZG: "für die ersten 216 000 Franken 30 Prozent und für den 216 000
  // Franken übersteigenden Betrag 40 Prozent des massgebenden Tarifs. Die einfache Kantonssteuer
  // beträgt jedoch mindestens 1 Prozent" (unchanged since 2010), threshold indexed (§ 45 Abs. 1),
  // official values: Steuerverwaltung Zug "Sozialabzüge ab 2001-2026"
  // (https://cdn.zg.ch/dam/jcr:736ef31a-f3e3-48f3-ad5d-9870761a47c1/Sozialabz%C3%BCge%20ab%202001-2026.pdf;
  // 2010-2011 216'000, 2012-2022 218'200), 2027 231'600 (edition "ab 2001 bis 2027").
  // § 35 Abs. 2 tarif for married persons and single parents.
  // https://bgs.zg.ch/app/de/texts_of_law/632.1. Capital rounded down to 100: VO § 43 (taxable
  // income rounded to the next lower hundred, https://bgs.zg.ch/api/de/versions/2286/pdf_file).
  [CANTON.ZG]: {
    2010: {
      tarif: 'EINKOMMENSSTEUER',
      family: 'marriedOrChildren',
      capitalRounding: true,
      bracketShares: {
        thresholds: {
          2010: 216000,
          2012: 218200,
          2023: 223200,
          2024: 227400,
          2025: 230400,
          2026: 230600,
          2027: 231600
        },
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
  // 2010-2022: art. 39 (identical in every version 2010-2022; 2022: https://bdlf.fr.ch/api/fr/versions/7058/pdf_file): deduction of
  // 5'000 for families, exempt if the annual net capital is below 5'000, tranches 40'000 at 2 %,
  // 40'000 at 3 %, 50'000 at 4 %, 60'000 at 5 %, the rest at 6 %; art. 2 fixed rates. (Art. 39
  // al. 5, half tax on disability loss-of-earnings compensation, is not modelled.)
  [CANTON.FR]: {
    2010: {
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
  // § 47 Abs. 2 "ein Viertel" since 2004, § 44 unchanged in substance 2010-2026.
  [CANTON.SO]: {
    2010: {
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
  // § 39 Abs. 1 unchanged 2010-2026 (Abs. 3, ordinary rates for other beneficiaries until 2021, is
  // not relevant: only payments to the taxpayer and the spouse are calculated).
  [CANTON.BS]: {
    2010: { tarif: 'VORSORGESTEUER', separateBeneficiaries: true }
  },

  // [BL-StG-36] § 36 Abs. 2 StG BL: "a. für die ersten CHF 400'000: 2% b für über CHF 400'000
  // liegende Beträge: 6% insgesamt aber nicht mehr als 4,5%" (VORSORGESTEUER table of the ESTV
  // data; unchanged since 1.1.2014, GS 38.209, https://bl.clex.ch/api/de/versions/1004/pdf_file).
  // https://bl.clex.ch/app/de/texts_of_law/331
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
  // 2010-2013: § 36 Abs. 2 "zu dem Satz ..., der sich ergäbe, wenn anstelle der einmaligen Leistung
  // eine entsprechende jährliche Leistung ausgerichtet würde, mindestens aber zum Minimalsteuersatz
  // von 2%" (archived official text). Not supported: the conversion table of the annual benefit
  // (BL KM 356 of 2002 or the federal table of 2006) and its rounding were not found
  // (capitalUnsupported, docs/legal-references.md).
  [CANTON.BL]: {
    2014: {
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
  // Art. 40 Abs. 2 unchanged since 2006 (Art. 38 Abs. 2 reworded 2016, same result).
  [CANTON.SH]: {
    2010: {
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
  // Art. 41 unchanged since 2008; threshold 400'000 until 2023, 417'200 from 2024 (ESTV data).
  [CANTON.AR]: {
    2010: { tarif: 'VORSORGESTEUER', family: 'marriedOrChildren', capitalRounding: true }
  },

  // [AI-StG-40] Art. 40 Abs. 1 StG AI: "Die einfache Steuer beträgt einen Viertel des Satzes gemäss
  // Art. 38 Abs. 1 - 3 dieses Gesetzes, mindestens aber 0,5 Prozent"; Art. 38 Abs. 3 rate of half
  // the income (married persons, persons living with children).
  // https://www.estv2.admin.ch/stp/kb/ai-de.pdf. Capital rounded down to 100: Art. 38 Abs. 5
  // rounds "das steuerbare Gesamteinkommen" (https://ai.clex.ch/app/de/texts_of_law/640.000;
  // Art. 40 refers to Art. 38 Abs. 1-3 only, interpretation). Minimum on the capital as paid:
  // convention (ESTV), no capital-specific instruction found.
  // 2010: "einen Drittel des Satzes" and the half rate for married persons only (version 575,
  // https://ai.clex.ch/api/de/versions/575/pdf_file); one quarter and single parents since 1.1.2011.
  [CANTON.AI]: {
    2010: {
      tarif: 'EINKOMMENSSTEUER',
      fraction: 1 / 3,
      family: 'married',
      capitalRounding: true,
      familySplitting: { divisor: 2, round100: false },
      minimum: { percent: 0.5, of: 'capital' }
    },
    2011: {
      tarif: 'EINKOMMENSSTEUER',
      fraction: 1 / 4,
      family: 'marriedOrChildren',
      capitalRounding: true,
      familySplitting: { divisor: 2, round100: false },
      minimum: { percent: 0.5, of: 'capital' }
    }
  },

  // [SG-StG-52] Art. 52 Abs. 2/3 StG SG: 2.0 % for married persons and persons living with children,
  // 2.2 % for the others (linear since 2016, the VORSORGESTEUER tables of the ESTV data; 2010-2015
  // 1.5 % / 1.7 % up to 50'000, +0.1 % on the whole amount per further 50'000, max. 4.0 %, also in
  // the ESTV tables of those years).
  // https://www.gesetzessammlung.sg.ch/app/de/texts_of_law/811.1. No rounding (no floor
  // requirement found; convention (ESTV)).
  [CANTON.SG]: { 2010: { tarif: 'VORSORGESTEUER', family: 'marriedOrChildren' } },

  // [GR-StG-40a] Art. 40a StG GR: rate of an annual benefit of 1/15 of the capital (VORSORGESTEUER
  // tables, Art. 39 Abs. 2/3 divisor 1.9 for married persons and persons living with children),
  // "mindestens zum Satz von 1,5 Prozent ... Die Maximalbelastung beträgt 2 Prozent", Abs. 4
  // "Kapitalleistungen unter 5600 (6200, indexed from 2025) Franken werden nicht besteuert".
  // https://www.estv2.admin.ch/stp/kb/gr-de.pdf. The annual benefit is "ein Fünfzehntel der
  // Kapitalleistung" (https://www.gr-lex.gr.ch/api/de/versions/3686/pdf_file), not rounded (the
  // ordinary tarif has no CHF 100 floor; ESTV rounds it down to 100).
  // 2010-2020 (version since 1.1.2008, https://www.gr-lex.gr.ch/api/de/versions/573/pdf_file):
  // "mindestens zum Satz von 1.5 Prozent für Ehegatten, die in rechtlich und tatsächlich
  // ungetrennter Ehe leben, und zum Satz von 2 Prozent für die übrigen Steuerpflichtigen. Die
  // Maximalbelastung beträgt für Ehegatten 2,6 Prozent und für die übrigen Steuerpflichtigen 4
  // Prozent" (single parents: divisor 1.9, limits of the others). Since 1.1.2021 (2021-007) 1.5 % /
  // 2 % for everybody.
  // [GR-StG-4] Freigrenze 5'600 indexed by Art. 4 (steps of 3 % of the CPI of December 2005, rounded
  // up to 100): 5'800 2010-2015 and 2019-2022 (ESTV Kantonsblatt: 2019 and 2020), 5'600 2016-2018
  // (index reset, Steuerverwaltung GR "Teilrevision StG"), 6'000 2023-2024 (ESTV Kantonsblatt
  // 2023), 6'200 from 2025; the years without a publication follow the index factor of the ESTV
  // tarif data (first bracket of Art. 38).
  [CANTON.GR]: {
    2010: grDefinitionUntil2020(5800),
    2016: grDefinitionUntil2020(5600),
    2019: grDefinitionUntil2020(5800),
    2021: grDefinition(5800),
    2023: grDefinition(6000),
    2025: grDefinition(6200)
  },

  // [AG-StG-45] § 45 Abs. 1 StG AG: "Jahressteuer zu 30 % des Tarifs, mindestens aber zum Satz von
  // 1 %"; § 43 Abs. 2 rate of half the income (married persons, persons living with children),
  // Abs. 3 "Restbeträge des Einkommens unter Fr. 100.– fallen ausser Betracht".
  // https://gesetzessammlungen.ag.ch/app/de/texts_of_law/651.100 (unchanged since 1.1.2014; 2010-2013
  // "Jahressteuer zu 40 % des Tarifs" without a minimum,
  // https://gesetzessammlungen.ag.ch/api/de/versions/345/pdf_file). [AG-StGV-29] StGV § 29 Abs. 1: the simple cantonal income tax amounts
  // are "auf den nächsten Franken abzurunden" (https://gesetzessammlungen.ag.ch/api/de/versions/3915/pdf_file);
  // the cantonal § 45 guide calls the result "Einfache (100%) Kantonssteuer": the simple tax is
  // rounded down to the franc after 30 % and the 1 % minimum (better supported reading; the
  // heading of § 29 refers to § 43, no § 45-specific ruling found; ESTV: not rounded).
  [CANTON.AG]: {
    2010: {
      tarif: 'EINKOMMENSSTEUER',
      fraction: 0.4,
      family: 'marriedOrChildren',
      capitalRounding: true,
      familySplitting: { divisor: 2, round100: false },
      simpleTaxFloorChf: true
    },
    2014: {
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
  // § 39 Abs. 2 unchanged since 1.1.2008.
  [CANTON.TG]: {
    2010: { tarif: 'VORSORGESTEUER', family: 'marriedOrChildren', capitalRounding: true }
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
  // Minimum 2 % since 1.1.2001 (BU 2001, 8), Circolare 3/2009 since 1.1.2009.
  [CANTON.TI]: {
    2010: {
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
  // 2010-2021 "le tiers des taux" (https://www.lexfind.ch/tolv/113296/fr); 2010 al. 4: the quotient
  // of the spouses without children also "au contribuable désigné à l'article 43, alinéa 2, lettre
  // c" (a single person living with a child, not a concubinage partner: assumption), 2011 spouses
  // only (law of 14.12.2010).
  [CANTON.VD]: {
    2010: {
      tarif: 'EINKOMMENSSTEUER',
      fraction: 1 / 3,
      family: 'marriedOrSingleParent',
      familyTableForAll: true,
      capitalRounding: true,
      familySplitting: { divisor: 1.8, round100: true }
    },
    2011: {
      tarif: 'EINKOMMENSSTEUER',
      fraction: 1 / 3,
      family: 'married',
      familyTableForAll: true,
      capitalRounding: true,
      familySplitting: { divisor: 1.8, round100: true }
    },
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
  // children, "au maximum de 2'340 francs" (al. 4 since 1.1.2016; 2010-2015 no family reduction),
  // indexed only since 1.1.2024 (art. 236 al. 1 amended by RO/AGS 2024-152: "articles 32 alinéa
  // 3, 33b alinéa 4"): 2016-2023 2'340 (law; the SCC capital calculator shows 2'395 for 2023, not
  // covered by art. 236 in force then), 2024 2'430 (SCC published schedule, Art. 33b row; the SCC
  // calculator implies 2'435: conflict between two official sources), 2025-2026 2'450, 2027 2'485
  // (vs.ch "Déductions forfaitaires"). ESTV applies 2'440 in 2026.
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
  // Before 2022 the SCC procedure (conversion table, rounding, rate decimals, maximum on the
  // effective tax) is assumed unchanged: art. 33b al. 1 is unchanged in substance since 2008, no
  // dated publication of the procedure was found.
  [CANTON.VS]: {
    2010: vsDefinition(),
    2016: vsDefinition(2340),
    2024: vsDefinition(2430),
    2025: vsDefinition(2450),
    2027: vsDefinition(2485)
  },

  // [GE-LIPP-45] Art. 45 LIPP: al. 2 "taux représentant le cinquième du barème inscrit à l'article
  // 41", al. 3 art. 41 al. 2-4 reserved (rate of half the income for married persons and persons
  // with children; LIPP in force since 2010, art. 45 unchanged). Not modelled: art. 41 al. 4 (since
  // 2024) 55.56 % for a single parent sharing custody and maintenance half with the other parent.
  // https://silgeneve.ch/legis/data/rsg_d3_08.htm. [GE-LDIRPP-1] cantonal rate as
  // the ordinary income tax. No rounding of the capital (no floor requirement found;
  // convention (ESTV)).
  [CANTON.GE]: {
    2010: {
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
  // Family rate 55 % 2010-2020 (art. 40, 40a, 40b al. 3), 52 % since 2021 (art. 40bbis al. 3
  // "avec effet au 1er janvier 2021"); art. 42 unchanged in substance since 2008.
  [CANTON.NE]: {
    2010: {
      tarif: 'EINKOMMENSSTEUER',
      fraction: 1 / 4,
      family: 'marriedOrChildren',
      familySplitting: { share: 0.55, round100: true },
      trancheRounding: 0.05,
      minimum: { percent: 2.5, of: 'capital' }
    },
    2021: {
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
  // Unchanged 2010-2026 except the indexed tranche (ADLI of each year, in the ESTV tables). 2012:
  // the ESTV data lack the table of the others (art. 35 al. 2): law brackets with the tranche of
  // 53'300 (ADLI 641.111.11).
  [CANTON.JU]: {
    2010: juDefinition,
    2012: {
      ...juDefinition,
      tarif: [
        [53300, 1.1],
        [53300, 1.3],
        [Infinity, 1.7]
      ],
      familyTarif: [
        [53300, 0.9],
        [53300, 1.1],
        [Infinity, 1.3]
      ]
    },
    2013: juDefinition
  }
};

function vsDefinition(familyReductionMax?: number): PensionCapitalDefinition {
  return {
    tarif: 'EINKOMMENSSTEUER',
    ...(familyReductionMax !== undefined && {
      family: 'marriedOrChildren' as const,
      familyTaxReduction: { percent: 2, max: familyReductionMax }
    }),
    capitalRounding: true,
    annuityFactor: 'conversionTable',
    indexed: true,
    rateDecimals: { decimals: 4, mode: 'round' },
    municipalTarif: true,
    minimum: { percent: 2, of: 'taxable' },
    maximum: { percent: 4, of: 'taxable' },
    maximumOnEffectiveTax: true,
    church: { type: 'cityTax' }
  };
}

/** [GR-StG-40a] version since 2021: 1.5 % / 2 % for everybody */
function grDefinition(exemptBelow: number): PensionCapitalDefinition {
  return {
    tarif: 'VORSORGESTEUER',
    family: 'marriedOrChildren',
    annuityFactor: 1 / 15,
    annuityRounding: 'none',
    familySplitting: { divisor: 1.9, round100: false },
    minimum: { percent: 1.5, of: 'capital' },
    maximum: { percent: 2, of: 'capital' },
    exemptBelow
  };
}

/** [GR-StG-40a] version 2008-2020: married 1.5 % / 2.6 %, the others (single parents too) 2 % / 4 % */
function grDefinitionUntil2020(exemptBelow: number): PensionCapitalDefinition {
  return {
    ...grDefinition(exemptBelow),
    minimum: { percent: 2, of: 'capital' },
    maximum: { percent: 4, of: 'capital' },
    familyLimits: {
      family: 'married',
      minimum: { percent: 1.5, of: 'capital' },
      maximum: { percent: 2.6, of: 'capital' }
    }
  };
}

/** First tax year with pension capital taxes of the confederation and the canton */
export const getPensionCapitalFirstYear = (cantonId: number) =>
  Math.max(
    ...[0, cantonId].map((id) => Math.min(...Object.keys(definitions[id] ?? {}).map(Number)))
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
