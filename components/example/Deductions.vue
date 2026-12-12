<template>
  <div>
    <FormKit type="group" name="deductions">
      <div class="grid grid-cols-1 gap-2.5">
        <template v-for="deduction in deductionKeys" :key="deduction">
          <FormKit
            :name="deduction"
            :label="props.deductions[deduction].label.de"
            wrapper-class="grid grid-cols-[minmax(0,1fr)_7.5rem] items-center gap-3 sm:grid-cols-[minmax(0,1fr)_10rem]"
            label-class="$reset min-w-0 text-sm leading-snug text-ink-2"
            type="numberSuffix"
            suffix="CHF"
            :value="getDefaultValue(deduction)"
            :placeholder="getPlaceholder(deduction)"
            validation="min:0"
            :min="0"
          />
        </template>
      </div>
    </FormKit>
  </div>
</template>

<script setup lang="ts">
import { TaxDeductionFieldConfigs } from '../../lib/taxes/typesClient';

const props = defineProps<{ deductions: TaxDeductionFieldConfigs; childrenCount?: number }>();

const deductionKeys = computed(() =>
  Object.keys(props.deductions).filter(
    (deduction) =>
      props.deductions[deduction].withChildrenOnly !== true || (props.childrenCount ?? 0) > 0
  )
);

const getDefaultValue = (deduction: string) => {
  const deductionConfig = props.deductions[deduction];
  if (deductionConfig.defaultFlatRate) {
    return undefined;
  }
  if (deductionConfig.default !== undefined) return deductionConfig.default;

  if (deductionConfig.defaultPerChild !== undefined && props.childrenCount !== undefined) {
    return deductionConfig.defaultPerChild * props.childrenCount;
  }

  return undefined;
};

const getPlaceholder = (deduction: string) => {
  const deductionConfig = props.deductions[deduction];
  if (deductionConfig.defaultFlatRate) {
    return 'pauschal';
  }
  if (deductionConfig.default !== undefined) return deductionConfig.default;

  if (deductionConfig.defaultPerChild !== undefined && props.childrenCount !== undefined) {
    return deductionConfig.defaultPerChild * props.childrenCount;
  }

  return 0;
};
</script>
