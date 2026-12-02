/**
 * Taxation of pension capital (Kapitalleistungen aus Vorsorge) of the Bund and the 26 cantons.
 *
 * Every rule references its legal basis (article, URL); details, quotes and the verification
 * against the ESTV capital payment calculator (data/fixtures/capital/2026.json): docs/research/
 * (section "A. Pension capital" per canton). Where the law is unambiguous it is applied, even if
 * the ESTV calculator deviates; rules without a legal source found are ESTV behaviour and marked
 * as such ("ESTV").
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
  // ESTV: capital and annual benefit rounded down to 100 (no legal source found).
  [CANTON.ZH]: {
    2022: {
      tarif: 'EINKOMMENSSTEUER',
      family: 'marriedOrChildren',
      capitalRounding: true,
      annuityFactor: 1 / 20,
      minimum: { percent: 2, of: 'taxable' }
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
  // https://srl.lu.ch/app/de/texts_of_law/620. ESTV: capital rounded down to 100.
  // 2022-2024: former definition (1/3 of the ordinary tarif, min 0.5 %), not verified (the earlier
  // wording of § 58 Abs. 2 was not found in an official source).
  [CANTON.LU]: {
    2022: { tarif: 'ORDINARY', fraction: 1 / 3, minimum: { percent: 0.5, of: 'capital' } },
    2025: { tarif: 'VORSORGESTEUER', capitalRounding: true }
  },

  // [UR-StG-45] Art. 45 Abs. 2 StG UR: simple tax 1.9 % for the canton and the municipalities (the
  // VORSORGESTEUER table of the ESTV data), "0.5 Prozent der steuerbaren Kapitalleistung" for the
  // churches. Unchanged 2022-2027. https://rechtsbuch.ur.ch/app/de/texts_of_law/3.2211
  // No rounding of the capital (ESTV, the law has no rounding rule for Art. 45).
  [CANTON.UR]: {
    2022: { tarif: 'VORSORGESTEUER', church: { type: 'capital', percent: 0.5 } }
  },

  // [SZ-StG-38] § 38 Abs. 1 StG SZ: rate of an annual benefit of 1/25 of the capital, "Die einfache
  // Steuer beträgt maximal 1.5 Prozent" (version of 21.5.2025, § 250j Abs. 3: capital due after
  // 31.12.2025; before: "maximal 2.5 Prozent", VGer SZ II 2024 48).
  // https://www.sz.ch/public/upload/assets/29694/172_200.pdf
  // [SZ-StG-36] § 36 tarif for the municipalities and churches, § 36a for the canton, § 36 Abs. 2
  // divisor 1.9 for married couples only, top rate on the whole income.
  // ESTV: capital and annual benefit rounded down to 100, the maximum of the unrounded capital.
  // (The SZ tax administration still assesses with the former rule until the Federal Supreme
  // Court decides on the appeal against the revision; the law in force and ESTV: 1.5 %.)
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
  // ESTV: capital and rate determining amount rounded down to 100.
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
  // https://bgs.zg.ch/app/de/texts_of_law/632.1. ESTV: capital rounded down to 100.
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
  // https://bdlf.fr.ch/app/fr/texts_of_law/631.1. ESTV: net capital rounded down to 100.
  // 2022: former definition (VORSORGESTEUER table, cantonal coefficient), not verified.
  [CANTON.FR]: {
    2022: { tarif: 'VORSORGESTEUER' },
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
  // the same for everybody. https://www.gesetzessammlung.bs.ch/app/de/texts_of_law/640.100
  // ESTV: capital rounded down to 100, no church tax on pension capital (the church ordinances
  // were not checked).
  [CANTON.BS]: {
    2022: { tarif: 'VORSORGESTEUER', capitalRounding: true, church: { type: 'none' } }
  },

  // [BL-StG-36] § 36 Abs. 2 StG BL: "a. für die ersten CHF 400'000: 2% b für über CHF 400'000
  // liegende Beträge: 6% insgesamt aber nicht mehr als 4,5%" (VORSORGESTEUER table of the ESTV
  // data; version since 2023, earlier versions not checked). https://bl.clex.ch/app/de/texts_of_law/331
  // No rounding (no rule in the law, ESTV).
  // [BL-KirchG-8a] church: roman catholic in percent of the cantonal tax (ESTV Steuermäppchen
  // "Kirchensteuern"); reformed: Finanzordnung Anhang I § 1 Abs. 4 "zu einem Fünftel des
  // Einkommenssteuersatzes" (https://refbl.ch/de/media/download/33eae7953e6a7b68b83aab4498d7ff010e5c2f75),
  // i.e. the church rate of 1/5 of the capital; christ catholic: ESTV (no source found).
  [CANTON.BL]: {
    2022: {
      tarif: 'VORSORGESTEUER',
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
  // ESTV: capital rounded down to 100.
  [CANTON.AR]: {
    2022: { tarif: 'VORSORGESTEUER', family: 'marriedOrChildren', capitalRounding: true }
  },

  // [AI-StG-40] Art. 40 Abs. 1 StG AI: "Die einfache Steuer beträgt einen Viertel des Satzes gemäss
  // Art. 38 Abs. 1 - 3 dieses Gesetzes, mindestens aber 0,5 Prozent"; Art. 38 Abs. 3 rate of half
  // the income (married persons, persons living with children).
  // https://www.estv2.admin.ch/stp/kb/ai-de.pdf. ESTV: capital rounded down to 100.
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
  // https://www.gesetzessammlung.sg.ch/app/de/texts_of_law/811.1. No rounding (ESTV).
  [CANTON.SG]: { 2022: { tarif: 'VORSORGESTEUER', family: 'marriedOrChildren' } },

  // [GR-StG-40a] Art. 40a StG GR: rate of an annual benefit of 1/15 of the capital (VORSORGESTEUER
  // tables, Art. 39 Abs. 2/3 divisor 1.9 for married persons and persons living with children),
  // "mindestens zum Satz von 1,5 Prozent ... Die Maximalbelastung beträgt 2 Prozent", Abs. 4
  // "Kapitalleistungen unter 5600 (6200, indexed from 2025) Franken werden nicht besteuert".
  // https://www.estv2.admin.ch/stp/kb/gr-de.pdf. ESTV: annual benefit rounded down to 100.
  [CANTON.GR]: {
    2022: {
      tarif: 'VORSORGESTEUER',
      family: 'marriedOrChildren',
      annuityFactor: 1 / 15,
      familySplitting: { divisor: 1.9, round100: false },
      minimum: { percent: 1.5, of: 'capital' },
      maximum: { percent: 2, of: 'capital' },
      exemptBelow: 5600
    },
    2025: {
      tarif: 'VORSORGESTEUER',
      family: 'marriedOrChildren',
      annuityFactor: 1 / 15,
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
  // versions not checked). The rounding of the simple tax of StGV § 29 ([AG-StGV-29], section
  // "Tarif (§ 43 StG)") is not applied to § 45 (as ESTV).
  [CANTON.AG]: {
    2022: {
      tarif: 'EINKOMMENSSTEUER',
      fraction: 0.3,
      family: 'marriedOrChildren',
      capitalRounding: true,
      familySplitting: { divisor: 2, round100: false },
      minimum: { percent: 1, of: 'taxable' }
    }
  },

  // [TG-StG-39] § 39 Abs. 2 StG TG: "2 Prozent für Verheiratete in ungetrennter Ehe und 2,4 Prozent
  // für die übrigen Steuerpflichtigen" (StP 39 Nr. 2: also single parents; the VORSORGESTEUER
  // tables of the ESTV data). https://www.rechtsbuch.tg.ch/app/de/texts_of_law/640.1
  // ESTV: capital rounded down to 100.
  [CANTON.TG]: {
    2022: { tarif: 'VORSORGESTEUER', family: 'marriedOrChildren', capitalRounding: true }
  },

  // [TI-LT-38] Art. 38 cpv. 2 LT: rate of the corresponding annual benefit (art. 35 tarif, cpv. 2
  // for married persons and persons with children), "ritenuto un'aliquota minima del 2 per cento
  // e un'aliquota massima del 3 per cento" (maximum since 1.1.2024, BU 2024, 186).
  // https://m3.ti.ch/CAN/RLeggi/public/index.php/raccolta-leggi/pdfatto/atto/12086
  // ESTV: conversion into the annual benefit with 5.06 % of the capital (rounded down to 100); the
  // official conversion table (Circolare 3/2009) depends on age and sex, the ESTV assumption was
  // not found.
  [CANTON.TI]: {
    2022: {
      tarif: 'EINKOMMENSSTEUER',
      family: 'marriedOrChildren',
      annuityFactor: 0.0506,
      minimum: { percent: 2, of: 'capital' }
    },
    2024: {
      tarif: 'EINKOMMENSSTEUER',
      family: 'marriedOrChildren',
      annuityFactor: 0.0506,
      minimum: { percent: 2, of: 'capital' },
      maximum: { percent: 3, of: 'capital' }
    }
  },

  // [VD-LI-49] Art. 49 LI VD: al. 2 "taux représentant le cinquième des taux d'imposition inscrits
  // à l'article 47", al. 4 quotient familial of the spouses without children (1.8).
  // https://www.lexfind.ch/tolv/249853/fr. [VD-LRIPP] art. 4 LRIPP: the 5 % reduction of 2026 does
  // not apply to art. 49; 2027: the 12 % reduction includes art. 49. ESTV: capital and rate
  // determining amount rounded down to 100.
  // 2022-2025: former definition (0.33 of the ordinary tarif), not verified.
  [CANTON.VD]: {
    2022: { tarif: 'ORDINARY', fraction: 0.33 },
    2026: {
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
  // children, "au maximum de 2'340 francs", indexed (art. 236): 2'450 from 2025, 2'485 in 2027
  // (vs.ch "Déductions forfaitaires 2026 / 2027"; 2022-2024: amount of the law, the indexed values
  // were not researched); ESTV applies 2'440 in 2026. Rate of the cantonal / municipal tarif at
  // the de-indexed annual benefit ([VS-LF] indexation, exact division as ESTV).
  // https://lex.vs.ch/app/fr/texts_of_law/642.1
  // ESTV: annual benefit 50.77 per mille of the capital (ESTV conversion table, man aged 65,
  // https://www.bag.admin.ch/dam/de/sd-web/2RP-VXIjbal3/tabelle-zur-umrechnung-von-kapitalleistungen-in-lebesnlaengliche-renten.pdf),
  // rounded down to 100; the VS default age / sex was not found.
  // Church: [VS-LF] LREE art. 14 al. 2 percent of the municipal tax.
  [CANTON.VS]: {
    2022: vsDefinition(2340),
    2025: vsDefinition(2450),
    2027: vsDefinition(2485)
  },

  // [GE-LIPP-45] Art. 45 LIPP: al. 2 "taux représentant le cinquième du barème inscrit à l'article
  // 41", al. 3 art. 41 al. 2-4 reserved (rate of half the income for married persons and persons
  // with children). https://silgeneve.ch/legis/data/rsg_d3_08.htm. [GE-LDIRPP-1] cantonal rate as
  // the ordinary income tax. No rounding of the capital (ESTV).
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
  // https://rsn.ne.ch/DATA/program/books/rsne/pdf/631.0.pdf. ESTV: capital and rate determining
  // amount rounded down to 100, the minimum of the unrounded capital.
  [CANTON.NE]: {
    2022: {
      tarif: 'EINKOMMENSSTEUER',
      fraction: 1 / 4,
      family: 'marriedOrChildren',
      capitalRounding: true,
      familySplitting: { share: 0.52, round100: true },
      minimum: { percent: 2.5, of: 'capital' }
    }
  },

  // [JU-LI-37] Art. 37 LI JU, ADLI art. 2 (VORSORGESTEUER tables of the ESTV data): art. 35 al. 1
  // scale for married persons and single parents (ESTV: concubinage with children = others).
  // [JU-LREE-17] church tax in percent of the cantonal tax.
  // https://rsju.jura.ch/fr/viewdocument.html?idn=20113&id=39355 . ESTV: capital rounded down to 100.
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
    annuityFactor: 0.05077,
    indexed: true,
    municipalTarif: true,
    minimum: { percent: 2, of: 'capital' },
    maximum: { percent: 4, of: 'capital' },
    familyTaxReduction: { percent: 2, max: familyReductionMax },
    church: { type: 'cityTax' }
  };
}

/** Definition of the pension capital taxes of a canton (0: Bund) and year */
export const getPensionCapitalDefinition = (cantonId: number, year: number) => {
  const byCanton = definitions[cantonId];
  const definition = byCanton ? byYear(byCanton, year) : undefined;
  if (!definition) {
    throw new Error(`No pension capital definition found for canton ${cantonId}, year ${year}`);
  }
  return definition;
};
