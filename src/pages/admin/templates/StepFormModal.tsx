import { useState } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Camera, OctagonAlert, Plus, Trash2 } from 'lucide-react';
import { Modal } from '../../../components/ui/Modal';
import { Input } from '../../../components/ui/Input';
import { Checkbox } from '../../../components/ui/Checkbox';
import { Select } from '../../../components/ui/Select';
import { Button } from '../../../components/ui/Button';
import { Alert } from '../../../components/ui/Alert';
import * as templatesApi from '../../../api/templates.api';
import { getApiError } from '../../../api/client';
import { useT } from '../../../i18n/i18n';
import { localizeApiError } from '../../../i18n/api-errors';
import { fieldError } from '../../../i18n/form';
import type { LimitMode, MeasurementKind, TemplateStep } from '../../../types/entities';

const KINDS: MeasurementKind[] = ['NUMBER', 'BOOLEAN', 'SELECT', 'TEXT'];

interface MeasurementForm {
  name: string;
  kind: MeasurementKind;
  unit: string;
  minValue: string;
  maxValue: string;
  expectedValue: string;
  /** BOOLEAN: '' (any) | '1' | '0' */
  expectedBool: string;
  /** SELECT: one option per line */
  options: string;
  expectedText: string;
  limitMode: LimitMode;
  required: boolean;
}

interface PhotoSlotForm {
  code: string;
  label: string;
}

const EMPTY_MEASUREMENT: MeasurementForm = {
  name: '',
  kind: 'NUMBER',
  unit: '',
  minValue: '',
  maxValue: '',
  expectedValue: '',
  expectedBool: '',
  options: '',
  expectedText: '',
  limitMode: 'HARD',
  required: true,
};

const splitOptions = (s: string): string[] =>
  s
    .split('\n')
    .map((o) => o.trim())
    .filter((o) => o !== '');

interface FormValues {
  name: string;
  description: string;
  requirements: string;
  isStop: boolean;
  riskWeight: string;
  requiredPhotos: string;
  measurements: MeasurementForm[];
  photoSlots: PhotoSlotForm[];
}

const num = (s: string): number | null => (s.trim() === '' ? null : Number(s));

/** Rendered conditionally — mounts fresh, initial state from defaultValues. */
export function StepFormModal({
  templateId,
  versionId,
  editStep,
  onClose,
}: {
  templateId: number;
  versionId: number;
  editStep: TemplateStep | null;
  onClose: () => void;
}) {
  const t = useT();
  const queryClient = useQueryClient();
  const [serverError, setServerError] = useState<string | null>(null);
  const isEdit = !!editStep;

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<FormValues>({
    defaultValues: editStep
      ? {
          name: editStep.name,
          description: editStep.description ?? '',
          requirements: editStep.requirements ?? '',
          isStop: editStep.isStop,
          riskWeight: String(editStep.riskWeight),
          requiredPhotos: String(editStep.requiredPhotos),
          measurements: editStep.measurements.map((m) => ({
            name: m.name,
            kind: m.kind ?? 'NUMBER',
            unit: m.unit,
            minValue: m.minValue != null ? String(m.minValue) : '',
            maxValue: m.maxValue != null ? String(m.maxValue) : '',
            expectedValue: m.kind === 'BOOLEAN' || m.expectedValue == null ? '' : String(m.expectedValue),
            expectedBool: m.kind === 'BOOLEAN' && m.expectedValue != null ? String(m.expectedValue) : '',
            options: (m.options ?? []).join('\n'),
            expectedText: m.expectedText ?? '',
            limitMode: m.limitMode ?? 'HARD',
            required: m.required,
          })),
          photoSlots: (editStep.photoSlots ?? []).map((p) => ({ code: p.code, label: p.label })),
        }
      : {
          name: '',
          description: '',
          requirements: '',
          isStop: false,
          riskWeight: '0',
          requiredPhotos: '0',
          measurements: [],
          photoSlots: [],
        },
  });

  const { fields, append, remove } = useFieldArray({ control, name: 'measurements' });
  const slots = useFieldArray({ control, name: 'photoSlots' });
  const watchedMeasurements = useWatch({ control, name: 'measurements' });
  const slotCount = useWatch({ control, name: 'photoSlots' })?.length ?? 0;

  const mutation = useMutation({
    mutationFn: (v: FormValues) => {
      const input: templatesApi.StepInput = {
        name: v.name.trim(),
        description: v.description.trim() || null,
        requirements: v.requirements.trim() || null,
        isStop: v.isStop,
        riskWeight: Number(v.riskWeight || 0),
        requiredPhotos: Number(v.requiredPhotos || 0),
        measurements: v.measurements.map((m) => {
          const base = { name: m.name.trim(), kind: m.kind, required: m.required };
          switch (m.kind) {
            case 'BOOLEAN':
              return { ...base, expectedValue: m.expectedBool === '' ? null : Number(m.expectedBool), limitMode: m.limitMode };
            case 'SELECT':
              return { ...base, options: splitOptions(m.options), expectedText: m.expectedText || null, limitMode: m.limitMode };
            case 'TEXT':
              return base;
            default:
              return {
                ...base,
                unit: m.unit.trim(),
                minValue: num(m.minValue),
                maxValue: num(m.maxValue),
                expectedValue: num(m.expectedValue),
                limitMode: m.limitMode,
              };
          }
        }),
        photoSlots: v.photoSlots.map((p) => ({ code: p.code.trim(), label: p.label.trim() })),
      };
      return isEdit && editStep
        ? templatesApi.updateStep(templateId, versionId, editStep.id, input)
        : templatesApi.addStep(templateId, versionId, input);
    },
    onSuccess: () => {
      toast.success(isEdit ? t('tpl.toast.stepUpdated') : t('tpl.toast.stepAdded'));
      queryClient.invalidateQueries({ queryKey: ['templates'] });
      onClose();
    },
    onError: (err) => setServerError(localizeApiError(getApiError(err).code, t)),
  });

  return (
    <Modal open onClose={onClose} title={isEdit ? t('tpl.step.editTitle') : t('tpl.step.newTitle')} className="sm:max-w-2xl">
      <form onSubmit={handleSubmit((v) => mutation.mutate(v))} noValidate className="space-y-4">
        {serverError && <Alert tone="error">{serverError}</Alert>}

        <Input
          label={t('tpl.step.nameLabel')}
          placeholder={t('tpl.step.namePlaceholder')}
          error={fieldError(errors.name?.message, t)}
          {...register('name', {
            required: 'tpl.valid.stepNameRequired',
            minLength: { value: 3, message: 'tpl.valid.min3' },
          })}
        />

        <Input label={t('tpl.field.descriptionOptional')} placeholder={t('tpl.step.descPlaceholder')} {...register('description')} />
        <Input label={t('tpl.step.requirementsLabel')} placeholder={t('tpl.step.requirementsPlaceholder')} {...register('requirements')} />

        <div className="grid grid-cols-2 gap-4">
          <Input
            label={t('tpl.step.riskWeightLabel')}
            inputMode="numeric"
            error={fieldError(errors.riskWeight?.message, t)}
            {...register('riskWeight', {
              validate: (v) => {
                const n = Number(v || 0);
                return (Number.isInteger(n) && n >= 0 && n <= 100) || 'tpl.valid.invalidValue';
              },
            })}
          />
          <Input
            label={t('tpl.step.requiredPhotosLabel')}
            inputMode="numeric"
            disabled={slotCount > 0}
            {...(slotCount > 0 ? { value: String(slotCount), title: t('tpl.step.requiredPhotosBySlots', { count: slotCount }) } : {})}
            error={fieldError(errors.requiredPhotos?.message, t)}
            {...register('requiredPhotos', {
              validate: (v) => {
                const n = Number(v || 0);
                return (Number.isInteger(n) && n >= 0 && n <= 20) || 'tpl.valid.invalidValue';
              },
            })}
          />
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-brand-500/25 bg-brand-500/5 p-3">
          <OctagonAlert className="size-4 shrink-0 text-brand-500" />
          <Checkbox label={t('tpl.step.stopLabel')} {...register('isStop')} />
        </div>

        <div>
          <div className="flex items-center justify-between">
            <p className="text-[13px] font-medium text-[var(--text-2)]">{t('tpl.step.measurementsHeading')}</p>
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => append({ ...EMPTY_MEASUREMENT })}
            >
              <Plus className="size-4" />
              {t('tpl.step.addMeasurement')}
            </Button>
          </div>

          <div className="mt-2 space-y-3">
            {fields.map((field, i) => {
              const kind = watchedMeasurements?.[i]?.kind ?? 'NUMBER';
              const options = splitOptions(watchedMeasurements?.[i]?.options ?? '');
              return (
              <div key={field.id} className="rounded-2xl border border-[var(--border-1)] bg-[var(--surface-2)] p-3">
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label={t('tpl.field.nameShort')}
                    placeholder={t('tpl.step.measureNamePlaceholder')}
                    error={fieldError(errors.measurements?.[i]?.name?.message, t)}
                    {...register(`measurements.${i}.name`, { required: 'tpl.valid.measureNameRequired', minLength: { value: 2, message: 'tpl.valid.min2chars' } })}
                  />
                  <Select label={t('tpl.step.kindLabel')} {...register(`measurements.${i}.kind`)}>
                    {KINDS.map((k) => (
                      <option key={k} value={k}>
                        {t(`tpl.kind.${k}`)}
                      </option>
                    ))}
                  </Select>
                </div>
                {kind === 'NUMBER' && (
                  <>
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <Input
                        label={t('tpl.step.unitLabel')}
                        placeholder={t('tpl.step.unitPlaceholder')}
                        error={fieldError(errors.measurements?.[i]?.unit?.message, t)}
                        {...register(`measurements.${i}.unit`, {
                          validate: (v, all) => all.measurements[i]?.kind !== 'NUMBER' || v.trim() !== '' || 'tpl.valid.unitRequired',
                        })}
                      />
                      <Input label={t('tpl.step.expectedLabel')} inputMode="decimal" placeholder="1.2" {...register(`measurements.${i}.expectedValue`)} />
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <Input label={t('tpl.step.minLabel')} inputMode="decimal" placeholder="0.9" {...register(`measurements.${i}.minValue`)} />
                      <Input label={t('tpl.step.maxLabel')} inputMode="decimal" placeholder="1.4" {...register(`measurements.${i}.maxValue`)} />
                    </div>
                  </>
                )}
                {kind === 'BOOLEAN' && (
                  <div className="mt-3">
                    <Select label={t('tpl.step.expectedLabel')} {...register(`measurements.${i}.expectedBool`)}>
                      <option value="">{t('tpl.step.expectedAny')}</option>
                      <option value="1">{t('tpl.step.expectedYes')}</option>
                      <option value="0">{t('tpl.step.expectedNo')}</option>
                    </Select>
                  </div>
                )}
                {kind === 'SELECT' && (
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1.5 block text-[13px] font-medium text-[var(--text-2)]" htmlFor={`opts-${field.id}`}>
                        {t('tpl.step.optionsLabel')}
                      </label>
                      <textarea
                        id={`opts-${field.id}`}
                        rows={4}
                        className="w-full rounded-xl border border-[var(--field-border)] bg-[var(--field-bg)] px-3.5 py-2.5 text-[15px] text-[var(--text-1)] focus:border-brand-500/70 focus:outline-none focus:ring-2 focus:ring-brand-500/25"
                        {...register(`measurements.${i}.options`, {
                          validate: (v, all) =>
                            all.measurements[i]?.kind !== 'SELECT' || new Set(splitOptions(v)).size >= 2 || 'tpl.valid.optionsMin2',
                        })}
                      />
                      {errors.measurements?.[i]?.options?.message && (
                        <p className="mt-1.5 text-[13px] text-brand-400">{fieldError(errors.measurements[i]?.options?.message, t)}</p>
                      )}
                    </div>
                    <Select label={t('tpl.step.expectedOptionLabel')} {...register(`measurements.${i}.expectedText`)}>
                      <option value="">{t('tpl.step.expectedAny')}</option>
                      {options.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </Select>
                  </div>
                )}
                {kind !== 'TEXT' && (
                  <div className="mt-3">
                    <Select label={t('tpl.step.limitModeLabel')} {...register(`measurements.${i}.limitMode`)}>
                      <option value="HARD">{t('tpl.limit.HARD')}</option>
                      <option value="NOTE">{t('tpl.limit.NOTE')}</option>
                    </Select>
                  </div>
                )}
                <div className="mt-3 flex items-center justify-between">
                  <Checkbox label={t('tpl.field.required')} {...register(`measurements.${i}.required`)} />
                  <Button type="button" variant="ghost" size="md" onClick={() => remove(i)} aria-label={t('tpl.step.removeMeasurement')}>
                    <Trash2 className="size-4 text-brand-500" />
                  </Button>
                </div>
              </div>
              );
            })}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between">
            <p className="text-[13px] font-medium text-[var(--text-2)]">{t('tpl.step.photoSlotsHeading')}</p>
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => slots.append({ code: `P${String(slots.fields.length + 1).padStart(2, '0')}`, label: '' })}
            >
              <Camera className="size-4" />
              {t('tpl.step.addPhotoSlot')}
            </Button>
          </div>
          <div className="mt-2 space-y-2">
            {slots.fields.map((field, i) => (
              <div key={field.id} className="grid grid-cols-[6rem_1fr_auto] items-end gap-3">
                <Input
                  label={t('tpl.step.slotCodeLabel')}
                  error={fieldError(errors.photoSlots?.[i]?.code?.message, t)}
                  {...register(`photoSlots.${i}.code`, { required: 'tpl.valid.slotCodeRequired', maxLength: { value: 20, message: 'tpl.valid.invalidValue' } })}
                />
                <Input
                  label={t('tpl.step.slotLabelLabel')}
                  placeholder={t('tpl.step.slotLabelPlaceholder')}
                  error={fieldError(errors.photoSlots?.[i]?.label?.message, t)}
                  {...register(`photoSlots.${i}.label`, {
                    required: 'tpl.valid.slotLabelRequired',
                    minLength: { value: 2, message: 'tpl.valid.min2chars' },
                  })}
                />
                <Button type="button" variant="ghost" size="md" onClick={() => slots.remove(i)} aria-label={t('tpl.step.removePhotoSlot')}>
                  <Trash2 className="size-4 text-brand-500" />
                </Button>
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-1">
          <Button type="button" variant="ghost" onClick={onClose} disabled={mutation.isPending}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" loading={mutation.isPending}>
            {isEdit ? t('common.save') : t('tpl.action.add')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
