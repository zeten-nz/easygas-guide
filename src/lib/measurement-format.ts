import type { TFunc } from '../i18n/i18n';
import type { MeasurementDef } from '../types/entities';

function withUnit(v: number, unit: string): string {
  return unit ? `${v} ${unit}` : String(v);
}

/**
 * One-line human description of a measurement rule (admin chips, job checklist
 * hints), written as a plain requirement: "0 bo'lishi shart", "«Yo'q» bo'lishi
 * shart", "kamida 12 V", "0,9–1,4 bar" — never "0–0" or "shart: Yo'q".
 */
export function measurementRule(m: MeasurementDef, t: TFunc): string {
  const note = m.limitMode === 'NOTE' ? ` · ${t('tpl.chip.noteMode')}` : '';
  switch (m.kind) {
    case 'BOOLEAN':
      return m.expectedValue == null
        ? `${t('tpl.step.expectedYes')}/${t('tpl.step.expectedNo')}`
        : `${t('tpl.rule.mustBe', { v: `«${m.expectedValue === 1 ? t('tpl.step.expectedYes') : t('tpl.step.expectedNo')}»` })}${note}`;
    case 'SELECT':
      return m.expectedText ? `${t('tpl.rule.mustBe', { v: `«${m.expectedText}»` })}${note}` : (m.options ?? []).join(' / ');
    case 'TEXT':
      return t('tpl.chip.text');
    default: {
      const { minValue: min, maxValue: max, unit } = m;
      if (min != null && max != null) {
        return min === max
          ? `${t('tpl.rule.mustBe', { v: withUnit(min, unit) })}${note}`
          : `${min}–${max}${unit ? ` ${unit}` : ''}${note}`;
      }
      if (min != null) return `${t('tpl.rule.atLeast', { v: withUnit(min, unit) })}${note}`;
      if (max != null) return `${t('tpl.rule.atMost', { v: withUnit(max, unit) })}${note}`;
      return unit;
    }
  }
}
