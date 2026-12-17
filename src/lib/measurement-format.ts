import type { TFunc } from '../i18n/i18n';
import type { MeasurementDef } from '../types/entities';

/** One-line human description of a measurement rule (admin chips, job checklist hints). */
export function measurementRule(m: MeasurementDef, t: TFunc): string {
  const note = m.limitMode === 'NOTE' ? ` · ${t('tpl.chip.noteMode')}` : '';
  switch (m.kind) {
    case 'BOOLEAN':
      return m.expectedValue == null
        ? `${t('tpl.step.expectedYes')}/${t('tpl.step.expectedNo')}`
        : `${t('tpl.chip.mustBe')} ${m.expectedValue === 1 ? t('tpl.step.expectedYes') : t('tpl.step.expectedNo')}${note}`;
    case 'SELECT':
      return m.expectedText ? `${t('tpl.chip.mustBe')} ${m.expectedText}${note}` : (m.options ?? []).join(' / ');
    case 'TEXT':
      return t('tpl.chip.text');
    default:
      return m.minValue != null || m.maxValue != null
        ? `${m.minValue ?? '−∞'}–${m.maxValue ?? '+∞'} ${m.unit}${note}`
        : m.unit;
  }
}
