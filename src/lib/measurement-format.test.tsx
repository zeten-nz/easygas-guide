import { test, expect } from 'vitest';
import { measurementRule } from './measurement-format';
import type { MeasurementDef } from '../types/entities';
import { adminTemplatesUz } from '../i18n/messages/modules/admin-templates.uz';

const t = ((key: string, vars?: Record<string, string | number>) =>
  String((adminTemplatesUz as Record<string, string>)[key] ?? key).replace(/\{(\w+)\}/g, (_, k) => String(vars?.[k] ?? ''))) as never;

const base = {
  id: 1,
  name: 'x',
  unit: '',
  minValue: null,
  maxValue: null,
  expectedValue: null,
  options: null,
  expectedText: null,
  limitMode: 'HARD',
  required: true,
} as unknown as MeasurementDef;

test('plain requirements instead of "0–0" and "shart: Yo\'q"', () => {
  expect(measurementRule({ ...base, kind: 'NUMBER', minValue: 0, maxValue: 0 }, t)).toBe("0 bo'lishi shart");
  expect(measurementRule({ ...base, kind: 'BOOLEAN', expectedValue: 0 }, t)).toBe("«Yo'q» bo'lishi shart");
  expect(measurementRule({ ...base, kind: 'SELECT', options: ['A', 'B'], expectedText: 'A' }, t)).toBe("«A» bo'lishi shart");
  expect(measurementRule({ ...base, kind: 'NUMBER', minValue: 12, unit: 'V' }, t)).toBe('kamida 12 V');
  expect(measurementRule({ ...base, kind: 'NUMBER', maxValue: 10, unit: '%' }, t)).toBe("ko'pi bilan 10 %");
  expect(measurementRule({ ...base, kind: 'NUMBER', minValue: 0.9, maxValue: 1.4, unit: 'bar' }, t)).toBe('0.9–1.4 bar');
  expect(
    measurementRule({ ...base, kind: 'NUMBER', minValue: 0, maxValue: 10, unit: '%', limitMode: 'NOTE' } as MeasurementDef, t),
  ).toBe('0–10 % · chetlansa izoh yoziladi');
});
