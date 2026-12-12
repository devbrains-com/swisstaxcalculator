import { createInput } from '@formkit/vue';
import { generateClasses } from '@formkit/themes';
import ExampleAutocomplete from '../../components/example/Autocomplete.vue';
import ExampleButtonSelect from '../../components/example/ButtonSelect.vue';

/**
 * FormKit of the example page: the classes (Tailwind, design tokens of assets/css/example.css)
 * are set on its form and inherited by its inputs, and its own segmented control and
 * municipality search. The global FormKit config (formkit.config.ts) stays as it is.
 */
export const exampleFormClasses = generateClasses({
  global: {
    help: 'mt-1.5 text-xs leading-snug text-ink-3',
    inner: 'formkit-disabled:cursor-not-allowed formkit-disabled:pointer-events-none',
    input: 'formkit-disabled:bg-sunken formkit-disabled:text-ink-3',
    label: 'block mb-1.5 micro',
    message: 'text-alert-ink mt-1 text-xs',
    messages: 'list-none p-0 m-0',
    outer: 'min-w-0'
  },
  'family:text': {
    inner:
      'w-full h-11 flex items-center bg-surface border border-line rounded-[10px] overflow-hidden focus-within:border-ink focus-within:ring-1 focus-within:ring-ink formkit-invalid:border-alert-ink',
    input:
      'w-full h-full min-w-0 px-3 border-none bg-transparent text-[15px] font-medium text-ink num focus:ring-0 focus:shadow-none placeholder:font-normal placeholder:text-ink-3 [&[type=number]]:text-right',
    suffix: 'mr-3 text-ink-3 text-[13px] font-medium'
  },
  select: {
    inner:
      'w-full h-11 flex items-center bg-surface border border-line rounded-[10px] overflow-hidden focus-within:border-ink focus-within:ring-1 focus-within:ring-ink',
    input:
      'block w-full h-full pl-3 border-none bg-transparent text-[15px] font-medium text-ink focus:ring-0'
  },
  checkbox: {
    wrapper: 'flex items-center gap-2.5 h-11 cursor-pointer',
    inner: 'flex',
    label: 'text-sm text-ink',
    input:
      'h-[18px] w-[18px] rounded-[5px] border-line bg-surface text-ink focus:ring-1 focus:ring-ink focus:ring-offset-0'
  }
});

// Typed loosely: FormKit's typings of an input definition passed as `type` accept no `options`
export const exampleButtonSelect: any = createInput(ExampleButtonSelect, {
  props: ['options']
});

export const exampleAutocomplete: any = createInput(ExampleAutocomplete, {
  props: ['asNumber', 'options', 'filterMinLength']
});
