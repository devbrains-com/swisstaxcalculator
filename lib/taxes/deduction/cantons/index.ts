/** Deduction rules of the cantons by ESTV canton id */
import { CantonDeductionRules } from '../rules';
import { ag } from './ag';
import { ai } from './ai';
import { ar } from './ar';
import { be } from './be';
import { bl } from './bl';
import { bs } from './bs';
import { fr } from './fr';
import { ge } from './ge';
import { gl } from './gl';
import { gr } from './gr';
import { ju } from './ju';
import { lu } from './lu';
import { ne } from './ne';
import { nw } from './nw';
import { ow } from './ow';
import { sg } from './sg';
import { sh } from './sh';
import { so } from './so';
import { sz } from './sz';
import { tg } from './tg';
import { ti } from './ti';
import { ur } from './ur';
import { vd } from './vd';
import { vs } from './vs';
import { zg } from './zg';
import { zh } from './zh';

const cantonRules: Record<number, CantonDeductionRules> = {
  1: ag,
  2: ai,
  3: ar,
  4: be,
  5: bl,
  6: bs,
  7: fr,
  8: ge,
  9: gl,
  10: gr,
  11: ju,
  12: lu,
  13: ne,
  14: nw,
  15: ow,
  16: sg,
  17: sh,
  18: so,
  19: sz,
  20: tg,
  21: ti,
  22: ur,
  23: vd,
  24: vs,
  25: zg,
  26: zh
};

export const getCantonDeductionRules = (cantonId: number) => {
  const rules = cantonRules[cantonId];
  if (!rules) throw new Error(`No deduction rules for canton ${cantonId}`);
  return rules;
};
