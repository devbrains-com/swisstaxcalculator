import '@formkit/inputs';

/** Custom FormKit inputs of ./inputs (registered in formkit.config.ts) */
declare module '@formkit/inputs' {
  interface FormKitInputProps<Props extends FormKitInputs<Props>> {
    autocomplete: {
      type: 'autocomplete';
      value?: string | number;
      options?: unknown;
      asNumber?: boolean;
      filterMinLength?: number;
    };
    buttonSelect: {
      type: 'buttonSelect';
      value?: string | number;
      options?: unknown;
      asNumber?: boolean;
    };
    numberSuffix: {
      type: 'numberSuffix';
      value?: string | number;
      suffix?: string;
      placeholder?: string | number;
    };
    textSuffix: { type: 'textSuffix'; value?: string; suffix?: string };
  }
}
