import { TaxDeductionPersonFieldConfigs, TaxDeductionGeneralFieldConfigs } from '../typesClient';

export const maxSalaryNbuAlv = 148200;

export const taxDeductionsPerson: TaxDeductionPersonFieldConfigs = {
  insurancePremiums: {
    label: { de: 'Versicherungsprämien und Zinsen von Sparkapitalien' },
    hint: {
      de: "Versicherungsprämien und Zinsen von Sparkapitalien, abzüglich individuelle Prämienverbilligung. Annahme: 4'560 CHF pro Erwachsenen (380 CHF monatlich)"
    },
    default: 4560
  },
  pillar3a: {
    label: { de: 'Beiträge an Säule 3a' }
  },
  mealCosts: {
    label: { de: 'Verpflegungskosten' },
    default: 1600,
    suggestion: 3200,
    dependsOnWorkloadFactor: true
  },
  travelExpenses: {
    label: { de: 'Fahrkosten' },
    default: 1000
  },
  otherProfessionalExpenses: {
    label: { de: 'Berufsauslagen' },
    defaultFlatRate: true
  },
  professionalExpensesSideline: {
    label: { de: 'Berufsauslagen Nebenerwerb' }
  },
  otherDeductions: {
    label: { de: 'Übrige Abzüge' }
  }
};

export const taxDeductionsGeneral: TaxDeductionGeneralFieldConfigs = {
  insurancePremiumsKids: {
    label: { de: 'Versicherungsprämien Kinder' },
    hint: {
      de: "Annahme ohne Angabe: 1'200 CHF pro minderjährigem Kind, 4'560 CHF pro volljährigem Kind (wie der Steuerrechner der ESTV)"
    },
    withChildrenOnly: true,
    defaultPerChild: 1200
  },
  premiumSubsidies: {
    label: { de: 'Prämienverbilligung' },
    hint: {
      de: 'Nur relevant im Kanton FR: wird von den Pauschalbeträgen für Krankenkassenprämien abgezogen (Art. 34 LICD). In den übrigen Kantonen die Prämien bereits abzüglich Verbilligung erfassen.'
    }
  },
  childcareCosts: {
    label: { de: 'Kinder Drittbetreuungskosten' },
    hint: {
      de: 'Total für alle Kinder; wird gleichmässig auf die Kinder unter 14 Jahren verteilt (Abzug pro Kind und Höchstbetrag pro Kind).'
    },
    withChildrenOnly: true
  },
  rentExpenses: {
    label: { de: 'Mietzins (netto)' },
    hint: {
      de: 'Nur relevant für die Mietzinsabzüge der Kantone ZG und VD (VD bei Wohneigentum: Eigenmietwert). Schätzung ohne Angabe: 25 % der Nettolöhne (keine gesetzliche Grundlage, beste Annäherung an den Steuerrechner der ESTV).'
    }
  },
  debtInterest: {
    label: { de: 'Schuldzinsen' }
  },
  maintenanceCostsRealEstate: {
    label: { de: 'Unterhaltskosten für Liegenschaften' }
  },
  otherDeductions: {
    label: { de: 'Übrige Abzüge' }
  }
};
