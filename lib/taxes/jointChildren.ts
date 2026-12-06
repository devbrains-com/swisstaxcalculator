import { CANTON } from './cantonRules';
import { calculateDeductions, calculateGrossNetDetails } from './deduction';
import { TaxInput, TaxInputPerson } from './typesClient';

/**
 * Joint children of two unmarried parents who live together (TaxInput.jointChildren): joint
 * parental custody, no maintenance payments between the parents, the children live with both.
 * Each parent is a taxpayer of its own (relationship 'c') with all the children in the input;
 * this module says what each of them gets, per jurisdiction:
 *
 * - tariff: who is taxed at the tariff of parents / of married persons (and gets what the law
 *   ties to it: the reduction of the tax per child, the deduction of a person living with
 *   children, the higher wealth allowance). 'main': the parent who bears most of the maintenance,
 *   which the practice takes to be the one with the higher net income of the jurisdiction (see
 *   isMainParent); 'none': no cohabiting person gets it; 'shared': the canton splits its own
 *   instrument between the parents.
 * - deduction: the child deduction and everything granted per child (insurance premiums of the
 *   child, own care, childcare costs, the child amount of the wealth tax): 'half' each, or all
 *   with the 'main' parent.
 * - insurance: the child part of the insurance deduction where it does not follow the child
 *   deduction.
 * - sole: the whole child deduction (and what follows it) goes to one parent where the other one
 *   has not the income the canton asks for (see ParentIncome).
 * - lowIncome: the family amount of the deduction for low incomes follows the tariff (default) or
 *   the share of the child deduction.
 *
 * Scope: minor children and the tax years of jointChildrenYears. Other years and adult children
 * in education have other rules (the federal tax of 2010: ESTV Kreisschreiben Nr. 7 gave the
 * deduction to one parent, KS 30 applies from 2011; adult children: the deduction goes to the
 * parent with the higher financial contribution, KS 30 ch. 14.10 ff., FR "Imposition de la
 * famille" p. 8, VD RIFam art. 13) and are rejected by validateTaxInput.
 *
 * Sources (read 12.2026; the laws in force in 2026, the documents of the tax year 2025 / 2026):
 */

export { jointChildrenYears } from './cantonRules';

export interface JointChildrenRule {
  tariff: 'main' | 'none' | 'shared';
  deduction: 'half' | 'main';
  insurance?: 'half' | 'main';
  /**
   * The half of a parent goes to the other parent unless the parent has: 'income' a salary,
   * 'netIncome' a net income (after the general deductions, before the social deductions),
   * 'taxableIncome' a taxable income, 'halfDeduction' a net income of at least half of the child
   * deduction
   */
  sole?: 'income' | 'netIncome' | 'taxableIncome' | 'halfDeduction';
  lowIncome?: 'tariff' | 'deduction';
  /** the legal basis and where it was read */
  source: string;
  /** What could not be confirmed in an official text of the canton, and what was assumed */
  open?: string;
}

export const jointChildrenRules: Record<number | 'bund', JointChildrenRule> = {
  bund: {
    tariff: 'main',
    deduction: 'half',
    source:
      'ESTV Kreisschreiben Nr. 30 (21.12.2010) ch. 14.8.1: "Jeder Elternteil kann je den halben ' +
      'Kinderabzug sowie den halben Versicherungs- und Sparzinsenabzug für das Kind geltend ' +
      'machen"; ch. 14.8.2: "Der Elternteil, der zur Hauptsache für den Unterhalt des Kindes ' +
      'aufkommt, erhält den Elterntarif. Hierbei ist davon auszugehen das dies in der Regel ' +
      'derjenige Elternteil mit dem höheren Einkommen ist." DBG art. 35 al. 1 let. a, art. 36 ' +
      'al. 2bis. https://www.estv.admin.ch/dam/de/sd-web/2YuHXYYJMbn9/dbst-ks-2010-1-030-d-de.pdf'
  },
  [CANTON.ZH]: {
    tariff: 'main',
    deduction: 'half',
    source:
      'Weisung über Sozialabzüge und Steuertarife (ZStB 34.1) Rz 4, 19, 53, 61; StG § 34 al. 1 ' +
      'let. a, § 35 al. 2bis. https://www.zh.ch/de/steuern-finanzen/steuern/treuhaender/' +
      'steuerbuch/steuerbuch-definition/zstb-34-1.html'
  },
  [CANTON.BE]: {
    tariff: 'main',
    deduction: 'half',
    sole: 'taxableIncome',
    lowIncome: 'deduction',
    source:
      'Merkblatt 12 Familienbesteuerung (from 2025) ch. 3, 13.1 b: half each, "Verfügt ' +
      'allerdings nur ein Elternteil über ein steuerbares Einkommen, kann dieser den ganzen ' +
      'Kinderabzug vornehmen"; tariff to the higher net income; ch. 4: the insurance deduction ' +
      'per child follows ("Kann nur der halbe / aufgeteilte Kinderabzug geltend gemacht werden ' +
      '…, hat jeder Elternteil nur Anspruch auf einen halben Versicherungsabzug"); ch. 6: the ' +
      'CHF 600 per child of the deduction for low incomes "für jedes Kind, für das der ' +
      'Kinderabzug zulässig ist" (StG art. 40 al. 3, 6). https://www.sv.fin.be.ch/content/' +
      'dam/sv_fin/dokumente/de/merkblaetter/einkommens_vermoegenssteuer/aktuelles_steuerjahr/' +
      'mb12_ev_familienbesteuerung_de.pdf',
    open:
      'ch. 6 on the half child deduction is cut off in the text of the PDF: half of the CHF 600 ' +
      'is assumed; the taxable income of a parent is the one without the children'
  },
  [CANTON.LU]: {
    tariff: 'main',
    deduction: 'half',
    source:
      'Luzerner Steuerbuch, Familienbesteuerung 2024, case 11: insurance, child deduction, own ' +
      'care, childcare and the child amount of the wealth tax half each, the family tariff to ' +
      'the higher income. https://steuern.lu.ch/-/media/Steuern/Dokumente/Kalkulatoren/' +
      'familienbesteuerung_2024.pdf'
  },
  [CANTON.UR]: {
    tariff: 'none',
    deduction: 'half',
    source:
      'StG art. 41 al. 1 let. a: "werden die Eltern getrennt besteuert, so werden die Abzüge ' +
      'nach Buchstaben a bis c hälftig aufgeteilt, wenn das Kind unter gemeinsamer elterlicher ' +
      'Sorge steht und keine Unterhaltsbeiträge … geltend gemacht werden"; let. f: the higher ' +
      'deduction (21\'200) only for persons "die alleine mit minderjährigen … Kindern … ' +
      'zusammenleben", let. g: the others; art. 42: one rate for all. https://rechtsbuch.ur.ch/' +
      'api/de/versions/1107/pdf_file'
  },
  [CANTON.SZ]: {
    tariff: 'main',
    deduction: 'main',
    source:
      'VVStG § 20 al. 1: "kommt der Kinderabzug jenem Elternteil zu, aus dessen steuerbaren ' +
      'Einkünften der Unterhalt des Kindes zur Hauptsache bestritten wird", § 21 (the deduction ' +
      'of single parents follows); Wegleitung 2026 ch. 6.1 / 6.2. https://www.sz.ch/public/' +
      'upload/assets/46606/172_211.pdf'
  },
  [CANTON.OW]: {
    tariff: 'main',
    deduction: 'half',
    sole: 'netIncome',
    lowIncome: 'deduction',
    source:
      'StG art. 37 al. 1 let. b, let. f ch. 1: "Werden die Eltern getrennt besteuert und wird ' +
      'der Kinderabzug hälftig aufgeteilt, so ist auch der Sonderabzug hälftig aufzuteilen"; ' +
      'Dienstanleitung 21/2025 (15.12.2025) ch. 1.4: "steht der Kinder- und Versicherungsabzug ' +
      'beiden Eltern je zur Hälfte zu. Der Einelternabzug wird in der Regel demjenigen ' +
      'Elternteil mit dem höheren Einkommen zugewiesen. Verbleibt dem Elternteil … kein ' +
      'Reineinkommen mehr …, können die kinderrelevanten Abzüge und der Einelternabzug von ' +
      'diesem [dem anderen] vorgenommen werden"; ch. 1.6: the Sonderabzug "aufgrund des ' +
      'entsprechenden Reineinkommens jedes Elternteiles separat berechnet und dann halbiert"; ' +
      'ch. 2.1.2.2.1: "EA | kein EA; ½ KA, ½ VA | ½ KA, ½ VA; ½ SAK | ½ SAK". One rate for all ' +
      '(art. 38): the tariff instrument is the Einelternabzug of let. a. https://www.ow.ch/' +
      '_docn/441704/OW-%231806220-v1-DA_21_2025_Familienbesteuerung_vom_15_12_2025.PDF ; ' +
      'http://gdb.ow.ch/api/de/versions/1969/pdf_file'
  },
  [CANTON.NW]: {
    tariff: 'main',
    deduction: 'half',
    source:
      'StG art. 39 al. 1 (child deduction): "werden die Eltern getrennt besteuert, so wird der ' +
      'Kinderabzug hälftig aufgeteilt, wenn das Kind unter gemeinsamer elterlicher Sorge steht ' +
      'und keine Abzüge gemäss Art. 35 Abs. 1 Ziff. 3 für das Kind geltend gemacht werden"; ' +
      'art. 40 al. 2: the divisor 1.85 "gilt auch für … ledige Steuerpflichtige, die mit ' +
      'Kindern zusammenleben und deren Unterhalt zur Hauptsache bestreiten"; Wegleitung 2025 ' +
      '(the own care deduction and the insurance deduction of the child follow). https://' +
      'gesetze.nw.ch/api/de/versions/1468/pdf_file'
  },
  [CANTON.GL]: {
    tariff: 'main',
    deduction: 'main',
    source:
      'StG art. 33 al. 1: "werden keine Unterhaltsbeiträge geleistet, kommt der Kinderabzug ' +
      'jenem Elternteil zu, der für den Unterhalt des Kindes zur Hauptsache aufkommt"; art. 34 ' +
      'al. 2: the divisor 1.7 for unmarried persons "die mit Kindern im Sinne von Artikel 33 ' +
      'dieses Gesetzes zusammenleben". https://gesetze.gl.ch/api/de/versions/2668/pdf_file'
  },
  [CANTON.ZG]: {
    tariff: 'main',
    deduction: 'main',
    insurance: 'half',
    source:
      'Wegleitung 2025: the child deduction is split for the direct federal tax only, "wird der ' +
      'Versicherungsprämienabzug für Kinder hälftig aufgeteilt"; GVP 2018. https://zg.ch/de/dam/' +
      'jcr:17c572af-908f-43a5-96b0-0fd25983f924/Wegleitung_2025_StKtZug_A4_20251119.pdf'
  },
  [CANTON.FR]: {
    tariff: 'main',
    deduction: 'half',
    sole: 'taxableIncome',
    source:
      'LICD art. 36 al. 3: "Le montant de la déduction pour enfants et personnes à charge est ' +
      'réparti proportionnellement lorsque la charge est assumée par plusieurs contribuables"; ' +
      'art. 37 al. 3 (splitting for unmarried persons living with children "dont ils assurent ' +
      'pour l\'essentiel l\'entretien"); SCC "Imposition de la famille" (15.4.2024) p. 2: ' +
      '"Parents taxés séparément et vivant ensemble : chacun des parents a droit à la moitié de ' +
      "la déduction sociale pour enfant. Si l'un des parents n'a pas de revenu imposable, " +
      'l\'autre a droit à la pleine déduction sociale pour enfant"; p. 8, ' +
      'parents in concubinage, joint parental authority, no maintenance: "Déduction sociale ' +
      'pour enfant, Assurance: Demi-déduction chacun …; Splitting: Parent ayant le revenu net ' +
      'le plus élevé". https://bdlf.fr.ch/api/fr/versions/8109/pdf_file ; https://www.fr.ch/' +
      'sites/default/files/2024-04/Imposition%20de%20la%20famille_15.04.24.pdf'
  },
  [CANTON.SO]: {
    tariff: 'main',
    deduction: 'half',
    source:
      'StG § 43 al. 1 let. a: "Üben sie die elterliche Sorge gemeinsam aus und werden keine ' +
      'Unterhaltsbeiträge … geltend gemacht, wird der Abzug hälftig auf die beiden Eltern ' +
      'aufgeteilt"; § 44 al. 2 let. b: the divisor 1.9 for unmarried persons "die mit Kindern, ' +
      'für die ein Abzug nach § 43 Absatz 1 Buchstabe a gewährt wird, … zusammen leben und ' +
      'deren Unterhalt zur Hauptsache bestreiten"; § 71 (half of the child amount of the ' +
      'wealth tax); Steuerbuch § 43 Nr. 2. https://bgs.so.ch/api/de/versions/5504/pdf_file'
  },
  [CANTON.BS]: {
    tariff: 'main',
    deduction: 'half',
    source:
      'StG § 35 al. 1 let. a (half each), § 36 al. 2 (tariff B to the parent who mostly bears ' +
      'the maintenance); the deduction of single parents is not granted to cohabiting persons. ' +
      'https://www.gesetzessammlung.bs.ch/api/de/versions/6834/pdf_file_with_annexes'
  },
  [CANTON.BL]: {
    tariff: 'main',
    deduction: 'main',
    source:
      'StG § 34 al. 4 (CHF 750 per child from the tax amount): "Bei Zuteilung des gemeinsamen ' +
      'Sorgerechts … steht der Abzug demjenigen Elternteil zu, der den Unterhalt des Kindes zur ' +
      'Hauptsache bestreitet. Der Abzug kann pro Kind nur einmal geltend gemacht werden"; ' +
      'al. 2: the full splitting for unmarried persons living with "Kindern, für die ein ' +
      'Kinderabzug gemäss Absatz 4 gewährt wird". https://bl.clex.ch/api/de/versions/3502/' +
      'pdf_file'
  },
  [CANTON.SH]: {
    tariff: 'main',
    deduction: 'half',
    source:
      'StG art. 37 al. 1 let. b; Wegleitung: "Besteht bei alternierender Obhut oder Konkubinat ' +
      'Anspruch auf den hälftigen Kinderabzug, wird das Teilsplitting jenem Elternteil gewährt, ' +
      'der zur Hauptsache für das Kind" aufkommt. https://sh.ch/CMS/get/file/' +
      'abe86a11-5d1d-4c51-a531-3fe5519be2c5'
  },
  [CANTON.AR]: {
    tariff: 'main',
    deduction: 'half',
    source:
      'StG art. 38 al. 1bis: "Werden die Eltern getrennt besteuert, kann der Kinderabzug ' +
      'hälftig aufgeteilt werden, wenn das Kind unter gemeinsamer elterlicher Sorge steht und ' +
      'keine Unterhaltsbeiträge … geltend gemacht werden"; art. 39 al. 1 let. a: the tariff of ' +
      'married persons for unmarried persons "die mit Kindern … im gleichen Haushalt ' +
      'zusammenleben und deren Unterhalt zur Hauptsache bestreiten". https://ar.clex.ch/api/' +
      'de/versions/1634/pdf_file'
  },
  [CANTON.AI]: {
    tariff: 'main',
    deduction: 'half',
    source:
      'StG art. 37 al. 1 let. a: "Stehen Kinder unter gemeinsamer elterlicher Sorge nicht ' +
      'gemeinsam besteuerter Eltern, kommt der Kinderabzug jenem Elternteil zu, der für das ' +
      'Kind Unterhaltsbeiträge erhält. Werden keine solchen geleistet, wird der Kinderabzug ' +
      'hälftig aufgeteilt"; art. 38 al. 3: the rate of half of the income for unmarried persons ' +
      '"die mit Kindern … zusammen leben und deren Unterhalt zur Hauptsache bestreiten". ' +
      'https://ai.clex.ch/api/de/versions/2302/pdf_file'
  },
  [CANTON.SG]: {
    tariff: 'main',
    deduction: 'main',
    source:
      'Steuerbuch StB 48 Nr. 2, A.3.3: the child deduction of the canton and the tariff ' +
      'undivided to the parent who mostly bears the maintenance. https://www.sg.ch/content/dam/' +
      'sgch/steuern-finanzen/steuern/steuerbuch/art-29-52-stg/048_2.pdf.ocFile/048_2.pdf'
  },
  [CANTON.GR]: {
    tariff: 'main',
    deduction: 'main',
    source:
      'StG art. 38 al. 1 let. d (the child deduction of the person who "zur Hauptsache" bears ' +
      'the financial maintenance), let. h: "Bei getrennt besteuerten Pflichtigen mit ' +
      'gemeinsamer elterlicher Sorge … wird der Kinderabzug jedem Elternteil zur Hälfte ' +
      'gewährt, wenn beide Elternteile an den finanziellen Unterhalt beitragen. Die Übertragung ' +
      'auf den Konkubinatspartner ist möglich"; art. 39 al. 3: the divisor 1.9 for persons ' +
      'living with children "deren Unterhalt sie zur Hauptsache bestreiten". https://' +
      'www.gr-lex.gr.ch/api/de/versions/3686/pdf_file',
    open:
      'the law gives half each and lets cohabiting parents transfer their half: the map takes ' +
      'the transfer to the parent with the higher income, which Praxisfestlegung 038-01 ' +
      '(25.2.2026) describes as the rule (read in a search summary only, gr.ch does not answer)'
  },
  [CANTON.AG]: {
    tariff: 'main',
    deduction: 'main',
    source:
      'Wegleitung 2025: "hat derjenige Elternteil, der überwiegend für den Unterhalt des Kindes ' +
      'aufkommt, Anspruch auf den Abzug", the canton "gewährt den Kinderabzug und die ' +
      'kinderrelevanten Abzüge inklusive Tarif nur bei einem Elternteil". https://www.ag.ch/' +
      'media/kanton-aargau/dfr/dokumente/steuern/natuerliche-personen/steuererklaerung/' +
      'wegleitung-zur-steuererkl-rung-2025-kanton-aargau.pdf'
  },
  [CANTON.TG]: {
    tariff: 'main',
    deduction: 'main',
    source:
      'StG § 37 al. 2: the divisor 2.0 for unmarried persons "die mit Kindern … im gleichen ' +
      'Haushalt zusammenleben und deren Unterhalt zur Hauptsache bestreiten"; StP 37 Nr. 1 ' +
      'ch. 3.3.1 (cohabiting parents, joint custody, no maintenance: the partner who "leistet ' +
      'die grösseren finanziellen Beiträge für den Unterhalt des Kindes"); StP 36 Nr. 6 ' +
      'ch. 2.3.3: "Der Kinderabzug wird ungeteilt einem der beiden Elternteile zugesprochen". ' +
      'https://www.rechtsbuch.tg.ch/api/de/versions/2929/pdf_file ; https://steuerpraxis.tg.ch/' +
      'steuerpraxis/2026-09/stp-37-nr-1-berechnung-einkommenssteuer'
  },
  [CANTON.TI]: {
    tariff: 'main',
    deduction: 'half',
    sole: 'halfDeduction',
    source:
      'LT art. 34 cpv. 1 lett. a; Circolare 18/2020 ch. 8.4.3: "la deduzione per i figli è ' +
      'ripartita per metà. Tuttavia, se un genitore non percepisce alcun reddito, … la ' +
      "deduzione è attribuita interamente all'altro genitore … Se, per contro, il secondo " +
      'genitore percepisce un reddito netto intermedio (prima delle deduzioni sociali), ' +
      'superiore o uguale alla metà della deduzione sociale, di principio si giustifica la ' +
      'ripartizione della deduzione per metà" (CDT 80.2016.37); ch. 6: the insurance deduction ' +
      'of the child follows; ch. 11.1: the reduced rate to one parent. https://m4.ti.ch/' +
      'fileadmin/DFE/DC/DOC-CIRC/circ_2020_18_Allegato.pdf',
    open: 'with several children the net income is compared with half of all their deductions'
  },
  [CANTON.VD]: {
    tariff: 'shared',
    deduction: 'half',
    source:
      'Instructions générales 2025 p. 51: no part of 1.3 for cohabiting persons, the part of ' +
      '0.5 per child is shared by halves between "les parents non mariés vivant en ménage ' +
      "commun avec leur enfant mineur sur lequel ils exercent conjointement l'autorité " +
      "parentale, en l'absence de contributions d'entretien déductibles\". RIFam (BLV " +
      '642.11.3) art. 11: "la part de quotient de 0,5 est partagée entre les parents par ' +
      'moitié. Aucune part de quotient de 1,3 n\'est accordée"; art. 12: the same "par analogie ' +
      "pour la répartition de la déduction d'assurances et d'intérêts de capitaux d'épargne " +
      'pour enfant (art. 37, al. 1, let. g LI), la déduction pour contribuable modeste ' +
      "concernant l'enfant (art. 42, al. 2 LI), la déduction supplémentaire pour enfant " +
      '(art. 42a, al. 2 LI)"; art. 4 al. 3: childcare costs up to half of the maximum each. ' +
      'https://www.vd.ch/fileadmin/user_upload/organisation/dfin/aci/fichiers_pdf/' +
      '21001_2025.pdf ; https://www.lexfind.ch/tolv/93699/fr',
    // the children of the tariff are a fraction here (half a child per joint child): the parts of
    // the quotient and the cap of its reduction (art. 43 al. 3, getQuotientChildCapThreshold) are
    // linear in the number of children, so two joint children count like one child for each parent
    open:
      'the cap of art. 43 al. 3 is continued linearly for a quarter part; the supplement per ' +
      'child of the rent ceiling (art. 39 al. 2: "dont le contribuable assume l\'entretien ' +
      'complet") is not in the list of RIFam art. 12 and is given to neither parent'
  },
  [CANTON.VS]: {
    tariff: 'shared',
    deduction: 'half',
    source:
      'LF art. 31 al. 1 let. b ch. 7 (half child deduction), art. 31a al. 2 (half of the CHF 300 ' +
      'per child), art. 32 al. 3 let. a ("l\'abattement de 35 pour cent, réduit de moitié"); SCC ' +
      '"Tabelle explicative" of 25.3.2024, case 14.8: "Déductions sociales 1/2 | 1/2; ' +
      'Abattement / Fr. 300 / enfant 1/2 | 1/2". https://lex.vs.ch/api/fr/versions/3446/' +
      'pdf_file ; https://www.vs.ch/documents/85485/98314/Circulaire+no+30+AFC+%E2%80%93+' +
      'Tabelle+explicative/53414a63-e27b-4c5e-8a02-295045fcc241'
  },
  [CANTON.NE]: {
    tariff: 'main',
    deduction: 'half',
    source:
      'Notice 2, table "Couple de concubin·es ayant un enfant mineur en commun": half child ' +
      'deduction and half insurance deduction of the child, the tariff of married persons to ' +
      'the parent with the higher income. https://www.ne.ch/sites/default/files/2025-07/' +
      'SCCO_I766_Notice2_PP_2022.pdf'
  },
  [CANTON.GE]: {
    tariff: 'main',
    deduction: 'half',
    sole: 'income',
    source:
      'LIPP art. 41 al. 3: the splitting of al. 2 also for unmarried persons "qui font ménage ' +
      "commun avec leurs enfants mineurs … et dont ils assurent pour l'essentiel " +
      'l\'entretien"; art. 39 al. 1: "Lorsqu\'une personne est à charge de plusieurs ' +
      'contribuables, la déduction est répartie entre ceux-ci". Guide de la déclaration 2025 ' +
      "p. 45: \"Lorsqu'il n'y a pas de versement d'une pension alimentaire et que les " +
      "parents vivent en concubinage …, le parent qui assure pour l'essentiel l'entretien " +
      'est, en règle générale, celui qui dispose du revenu net le plus élevé"; p. 46: "qu\'un ' +
      "seul des parents assure l'entretien de l'enfant, c'est lui qui bénéficiera de la " +
      "déduction …; les deux parents assurent l'entretien de l'enfant, la déduction pour " +
      'charge de famille est partagée". https://silgeneve.ch/legis/data/rsg_d3_08.htm ; ' +
      'https://www.ge.ch/document/41995/annexe/file/573038',
    open: 'only one parent bears the maintenance: taken as the other parent has no salary'
  },
  [CANTON.JU]: {
    tariff: 'none',
    deduction: 'half',
    source:
      'Guide général 2025 p. 10-11: half child deduction, insurance and childcare; "le tarif ' +
      "marié n'est pas accordé aux concubins avec enfants, ceux-ci ne tenant pas seuls un " +
      'ménage indépendant" (LI art. 35 al. 1). https://www.jura.ch/Htdocs/Files/v/' +
      'fbfe342f553cc9a6c6308a419f6b18321f83e406d5d9ef01bcacf5413207e4b7.pdf/' +
      'Guide-general-2025.pdf?download=1'
  }
};

/**
 * The federal tax where the practice of a canton departs from Kreisschreiben Nr. 30 (the cantons
 * assess the federal tax): rules that replace the ones of jointChildrenRules.bund in that canton.
 */
export const jointChildrenFederalPractice: Partial<
  Record<number, Pick<JointChildrenRule, 'sole' | 'source'>>
> = {
  [CANTON.TI]: {
    sole: 'halfDeduction',
    source:
      'Circolare 18/2020 ch. 8.4.3 names both laws: "Tuttavia, se un genitore non percepisce ' +
      'alcun reddito, nonostante il tenore letterale degli artt. 35 cpv. 1 lett. a seconda frase ' +
      "LIFD e 34 cpv. 1 lett. a seconda frase LT, la deduzione è attribuita interamente all'altro " +
      'genitore"; half each from a "reddito netto intermedio (prima delle deduzioni sociali), ' +
      'superiore o uguale alla metà della deduzione sociale". CDT 80.2016.37/38 of 23.1.2018 ' +
      '(both deductions to the father for the cantonal and the federal tax), CDT 80.2015.267/268 ' +
      'of 14.12.2020. The federal net income and the federal deduction are compared. https://' +
      'm4.ti.ch/fileadmin/DFE/DC/DOC-CIRC/circ_2020_18_Allegato.pdf ; https://entscheidsuche.ch/' +
      'docs/TI_Gerichte/TI_CATI_001_80-2016-37_2018-01-23.html'
  }
};

/** What a taxpayer gets for the children in the input, in one jurisdiction */
export interface ChildAllocation {
  /** taxed at the tariff of parents (tariff group with children) */
  family: boolean;
  /**
   * Children of the tariff: the reduction of the tax per child (Bund, BL), the parts of the
   * quotient (VD, may be a fraction) and the amounts per child of the church tax (BL)
   */
  tariffChildren: number;
  /** share of the child deductions and of the amounts per child that follow them (0 to 1) */
  deduction: number;
  /** share of the child part of the insurance deduction */
  insurance: number;
  /**
   * Share of what the law gives to an unmarried person living with children: the deduction of
   * single parents, the higher wealth allowance (1 or 0)
   */
  status: number;
  /**
   * Share of the family amounts of the deductions for low incomes: they follow the tariff (LU
   * § 42 al. 1 let. e / f names the tariff; the other cantons: persons with children, taken the
   * same way), or the shares of the child deduction where the canton says so (BE, OW) or shares
   * its instrument (VD, VS)
   */
  lowIncome: number;
}

/** The taxpayer is one of two cohabiting parents of joint children */
export const hasJointChildren = (taxInput: TaxInput) =>
  taxInput.relationship === 'c' && taxInput.jointChildren !== undefined && taxInput.children > 0;

/**
 * The income of one parent the law looks at (who bears most of the maintenance:
 * isMainParent; who keeps its half of the child deduction: JointChildrenRule.sole), from its
 * salary alone: both parents are judged by the same figures, whoever of them is calculated (other
 * income and deductions of the partner are not an input).
 */
interface ParentIncome {
  /** net income after the general deductions, before the social deductions (Reineinkommen) */
  net: number;
  /**
   * The same net income as the ordinary allocation by halves assesses it: with half of what the
   * children add to the general deductions (the insurance premiums of the children)
   */
  netByHalves: number;
  /** taxable income without the children */
  taxable: number;
  /** the child deduction of the jurisdiction for all the children */
  childDeduction: number;
}

type Jurisdiction = 'bund' | 'canton';
type ParentIncomes = Record<Jurisdiction, ParentIncome>;

/**
 * The incomes of the parents of one request, by person object and by what else they depend on.
 * Only for inputs a caller handed over with keepParentIncomes: the engine itself keeps nothing,
 * every other input is calculated on every call.
 */
type ParentIncomeCache = WeakMap<TaxInputPerson, Map<string, ParentIncomes>>;
const requestCaches = new WeakMap<object, ParentIncomeCache>();

/**
 * Data of the request itself: a plain object or array. Not the reactive state of a page (a Vue
 * proxy answers `__v_raw` with its target; freezing the proxy would freeze that state), and not
 * an object with a behaviour of its own (a Date, a Map, an instance of a class).
 */
const isOwnData = (value: object) => {
  if ((value as { __v_raw?: unknown }).__v_raw !== undefined) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === Array.prototype || prototype === null;
};

/**
 * Collects a value with everything in it. An object that is frozen already may still hold ones
 * that are not (a shallow freeze), so its content is walked all the same; `found` ends the walk
 * at objects that are shared or contain themselves. false: something in it is not the request's
 * own data.
 */
const collectOwnData = (value: unknown, found: Set<object>): boolean => {
  if (typeof value !== 'object' || value === null || found.has(value)) return true;
  if (!isOwnData(value)) return false;
  found.add(value);
  return Object.values(value).every((child) => collectOwnData(child, found));
};

/**
 * For a caller that calculates the same parents many times in one request (the marriage map: two
 * partners in every municipality): the incomes of the parents of these inputs are calculated once
 * per canton. The inputs belong to the request: their persons and the partner are frozen here
 * with everything in them, so what is kept can not go out of date. The cache lives as long as the
 * inputs do.
 *
 * Nothing is frozen before all of it is known to be plain data. With anything else in the inputs
 * (the reactive state of a page, at any depth) they are left as they are and nothing is kept:
 * every call calculates. Returns whether the inputs are kept.
 */
export const keepParentIncomes = (inputs: Pick<TaxInput, 'persons' | 'jointChildren'>[]) => {
  const kept = inputs.filter((input) => input.jointChildren);
  const found = new Set<object>();
  const own = kept.every(
    (input) => collectOwnData(input.persons, found) && collectOwnData(input.jointChildren, found)
  );
  if (!own) return false;
  for (const object of found) Object.freeze(object);
  const cache: ParentIncomeCache = new WeakMap();
  for (const input of kept) requestCaches.set(input.jointChildren!, cache);
  return true;
};

const calculateParentIncomes = (taxInput: TaxInput, person: TaxInputPerson): ParentIncomes => {
  // the parent alone with its salary: no wealth, no entered deductions, no home
  const withChildren: TaxInput = {
    ...taxInput,
    persons: [person],
    fortune: 0,
    deductions: undefined,
    ownHome: undefined,
    housing: undefined,
    jointChildren: undefined
  };
  const alone = withoutChildren(withChildren);
  const grossNet = calculateGrossNetDetails(alone);
  let salary = 0;
  for (const detail of grossNet) salary += detail.netIncome;
  const net = { canton: salary, bund: salary };
  const taxable = { canton: salary, bund: salary };
  // an entered taxable income is after all deductions
  if (person.incomeType !== 'taxable') {
    for (const d of calculateDeductions(alone, grossNet).deductionsIncome) {
      taxable.canton -= d.amountCanton;
      taxable.bund -= d.amountBund;
      // the ESTV ids of the social deductions start with Soz
      if (!d.id.startsWith('Soz')) {
        net.canton -= d.amountCanton;
        net.bund -= d.amountBund;
      }
    }
  }
  const childDeduction = { canton: 0, bund: 0 };
  // the net income with all the children: the general deductions as a parent has them
  const netWithChildren = { canton: salary, bund: salary };
  for (const d of calculateDeductions(withChildren, grossNet).deductionsIncome) {
    if (d.id === 'SozKind_EK') {
      childDeduction.canton += d.amountCanton;
      childDeduction.bund += d.amountBund;
    }
    if (person.incomeType !== 'taxable' && !d.id.startsWith('Soz')) {
      netWithChildren.canton -= d.amountCanton;
      netWithChildren.bund -= d.amountBund;
    }
  }
  const of = (jurisdiction: Jurisdiction): ParentIncome => ({
    net: Math.max(0, net[jurisdiction]),
    // half of the difference the children make, as the deductions are blended (deduction/index.ts)
    netByHalves: Math.max(0, (net[jurisdiction] + netWithChildren[jurisdiction]) / 2),
    taxable: Math.max(0, taxable[jurisdiction]),
    childDeduction: childDeduction[jurisdiction]
  });
  return { canton: of('canton'), bund: of('bund') };
};

const parentIncome = (
  taxInput: TaxInput,
  person: TaxInputPerson,
  jurisdiction: Jurisdiction
): ParentIncome => {
  const cache = requestCaches.get(taxInput.jointChildren!);
  if (!cache) return calculateParentIncomes(taxInput, person)[jurisdiction];
  // what calculateParentIncomes reads of the input besides the person (the canton, not the
  // municipality: no deduction depends on it)
  const key = [
    taxInput.calculationType,
    taxInput.cantonId,
    taxInput.year,
    taxInput.children,
    taxInput.childrenUnder18,
    taxInput.childrenAges,
    taxInput.childrenInEducation,
    taxInput.childrenSchoolStage,
    taxInput.childrenChildcareCosts
  ].join('|');
  let byInput = cache.get(person);
  if (!byInput) cache.set(person, (byInput = new Map()));
  let incomes = byInput.get(key);
  if (!incomes) byInput.set(key, (incomes = calculateParentIncomes(taxInput, person)));
  return incomes[jurisdiction];
};

/**
 * The parent who bears most of the maintenance of the joint children: the practice takes the one
 * with the higher net income (Reineinkommen) of the jurisdiction: ESTV Kreisschreiben Nr. 30
 * ch. 14.8.2 ("Elternteil mit dem höheren Einkommen"; ch. 13.4.2: "mit dem höheren
 * Reineinkommen"), BE Merkblatt 12 and SO Steuerbuch ("höheres Reineinkommen"), FR "Imposition
 * de la famille" p. 8 and GE Guide 2025 p. 45 ("revenu net le plus élevé"). The net incomes are
 * the ones of the two salaries (ParentIncome), so the parent can differ between the federal tax
 * and a canton, and from the order of the gross salaries (the pension fund contributions depend
 * on the age and are rounded). On a tie: the parent the input names (jointChildren.role).
 */
export const isMainParent = (taxInput: TaxInput, jurisdiction: Jurisdiction) => {
  const { role, partner } = taxInput.jointChildren!;
  const own = parentIncome(taxInput, taxInput.persons[0], jurisdiction).net;
  const other = parentIncome(taxInput, partner, jurisdiction).net;
  return own === other ? role === 'main' : own > other;
};

/** The parent has the income the jurisdiction asks for to keep its half of the child deduction */
const bearsHalf = (
  kind: NonNullable<JointChildrenRule['sole']>,
  taxInput: TaxInput,
  person: TaxInputPerson,
  jurisdiction: Jurisdiction
) => {
  if (kind === 'income') return person.income > 0;
  const income = parentIncome(taxInput, person, jurisdiction);
  return kind === 'netIncome'
    ? income.net > 0
    : kind === 'taxableIncome'
      ? income.taxable > 0
      : // TI: the "reddito netto intermedio" of the ordinary assessment by halves, which has
        // the half insurance deduction for the children in it (Circolare 18/2020 ch. 8.4.3,
        // table 06; CDT 80.2015.267/268 consid. 3, 5.3), against half of the child deductions
        income.netByHalves > 0 && income.netByHalves >= income.childDeduction / 2;
};

/** The allocation of the children of the input for the federal or the cantonal taxes */
export const getChildAllocation = (
  taxInput: TaxInput,
  jurisdiction: Jurisdiction
): ChildAllocation => {
  const children = taxInput.children;
  const cantonal = jurisdiction === 'canton';
  if (!hasJointChildren(taxInput)) {
    return {
      family: children > 0,
      tariffChildren: children,
      deduction: 1,
      insurance: 1,
      status: 1,
      lowIncome: 1
    };
  }
  const { partner } = taxInput.jointChildren!;
  const rule = cantonal
    ? jointChildrenRules[taxInput.cantonId]
    : { ...jointChildrenRules.bund, ...jointChildrenFederalPractice[taxInput.cantonId] };
  const main = isMainParent(taxInput, jurisdiction);
  // one parent alone has the income to bear its half: it gets the whole deduction
  const own = !rule.sole || bearsHalf(rule.sole, taxInput, taxInput.persons[0], jurisdiction);
  const other = !rule.sole || bearsHalf(rule.sole, taxInput, partner, jurisdiction);
  const share = (kind: 'half' | 'main') =>
    own !== other ? (own ? 1 : 0) : kind === 'half' ? 0.5 : main ? 1 : 0;
  const deduction = share(rule.deduction);
  // the canton's own instrument is shared like the deduction (VD parts of the quotient, VS
  // rebate): both parents are in the tariff group with children, each with its share
  const shared = rule.tariff === 'shared';
  return {
    family: shared ? deduction > 0 : rule.tariff === 'main' && main,
    tariffChildren: shared ? children * deduction : rule.tariff === 'main' && main ? children : 0,
    deduction,
    insurance: rule.insurance ? share(rule.insurance) : deduction,
    status: shared || main ? 1 : 0,
    lowIncome: shared || rule.lowIncome === 'deduction' ? deduction : main ? 1 : 0
  };
};

/** The input of the same taxpayer without the children (what a deduction is without them) */
export const withoutChildren = (taxInput: TaxInput): TaxInput => {
  const {
    childcareCosts: _costs,
    insurancePremiumsKids: _premiums,
    ...deductions
  } = taxInput.deductions ?? {};
  return {
    ...taxInput,
    children: 0,
    childrenUnder18: undefined,
    childrenAges: undefined,
    childrenInEducation: undefined,
    childrenSchoolStage: undefined,
    childrenChildcareCosts: undefined,
    childrenConfessions: undefined,
    deductions: taxInput.deductions ? deductions : undefined
  };
};
