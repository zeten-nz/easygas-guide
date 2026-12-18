import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  ClipboardList,
  Hourglass,
  Lock,
  OctagonAlert,
  Pencil,
  Ruler,
  ShieldCheck,
  Wrench,
  X,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Alert } from '../../components/ui/Alert';
import { Spinner } from '../../components/ui/Spinner';
import { Modal } from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useAuth } from '../../features/auth/auth-context';
import * as jobsApi from '../../api/jobs.api';
import { fetchAssignableTemplates } from '../../api/templates.api';
import { getApiError, getUploadError } from '../../api/client';
import { useT, useDateTime } from '../../i18n/i18n';
import { localizeApiError } from '../../i18n/api-errors';
import { can } from '../../lib/permissions';
import type { Job, JobStep, JobStepMeasurement } from '../../types/entities';
import { measurementRule } from '../../lib/measurement-format';
import { cn } from '../../lib/utils';
import { StepProgress } from './StepProgress';
import { isReachable } from './step-state';

export function ChecklistSection({ job }: { job: Job }) {
  const t = useT();
  const { user: actor } = useAuth();
  const canExecute = can(actor, 'checklist.execute');
  const jobWorkable = job.status === 'DRAFT' || job.status === 'IN_PROGRESS';

  const checklistQuery = useQuery({
    queryKey: ['jobs', 'detail', job.id, 'checklist'],
    queryFn: () => jobsApi.fetchJobChecklist(job.id),
  });

  // One step per screen. The opened step follows the current step whenever the
  // server moves it on (a step was finished/approved); otherwise the technician
  // may step back to review a finished step.
  const [selectedId, setSelectedId] = useState<number | null>(null);
  // The fixed bottom bar's middle slot, where the current step's submit button is portalled.
  const [actionSlot, setActionSlot] = useState<HTMLDivElement | null>(null);
  const currentId = checklistQuery.data?.currentStepId ?? null;
  const [seenCurrent, setSeenCurrent] = useState<number | null>(currentId);
  if (currentId !== seenCurrent) {
    setSeenCurrent(currentId);
    setSelectedId(null);
  }

  if (checklistQuery.isLoading) {
    return (
      <div className="flex justify-center py-10">
        <Spinner className="size-6 text-brand-500" />
      </div>
    );
  }

  if (checklistQuery.isError) {
    return <Alert tone="error">{localizeApiError(getApiError(checklistQuery.error).code, t)}</Alert>;
  }

  const checklist = checklistQuery.data;

  if (!checklist) {
    return canExecute && jobWorkable ? (
      <AssignChecklistCard jobId={job.id} />
    ) : (
      <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-[var(--border-1)] py-10 text-[var(--text-2)]">
        <ClipboardList className="size-7" />
        <p className="text-sm">{t('jb.checklist.notAssigned')}</p>
      </div>
    );
  }

  const steps = checklist.steps;
  const fallback =
    steps.find((st) => st.id === checklist.currentStepId) ??
    steps.find((st) => st.status === 'WAITING_APPROVAL' || st.status === 'REJECTED') ??
    steps[steps.length - 1];
  const focus = steps.find((st) => st.templateStepId === selectedId && isReachable(st)) ?? fallback;
  const index = steps.indexOf(focus);
  const interactive =
    canExecute && focus.isCurrent && focus.status === 'PENDING' && (job.status === 'IN_PROGRESS' || job.status === 'REOPENED');
  const prev = index > 0 ? steps[index - 1] : null;
  const next = index < steps.length - 1 && isReachable(steps[index + 1]) ? steps[index + 1] : null;

  return (
    <div className="-mx-4 sm:mx-0 sm:rounded-3xl sm:border sm:border-[var(--border-1)] sm:bg-[var(--surface)] sm:p-5">
      {/* Progress: pinned under the job's top bar on phones */}
      <div className="sticky top-14 z-20 border-b border-[var(--border-1)] bg-[var(--surface)] px-4 pt-2 sm:static sm:border-0 sm:bg-transparent sm:px-0 sm:pt-0">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="font-semibold text-[var(--text-2)]">
          {t('jb.wizard.stepOf', { n: index + 1, total: steps.length })}
        </span>
        {checklist.completedAt ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-700">
            <CheckCircle2 className="size-3.5" aria-label={t('jb.checklist.finished')} />
            {t('jb.checklist.progressDone', { completed: checklist.progress.completed, total: checklist.progress.total })}
          </span>
        ) : (
          <span className="text-[var(--text-2)]">
            {t('jb.checklist.progressDone', { completed: checklist.progress.completed, total: checklist.progress.total })}
          </span>
        )}
      </div>

      <StepProgress steps={steps} selectedId={focus.templateStepId} onSelect={setSelectedId} />
      </div>

      <div className="px-4 sm:px-0">
      {job.status === 'WAITING_STOP_APPROVAL' && (
        <Alert tone="info" className="mt-3">
          {t('jb.checklist.stopSubmittedInfo')}
        </Alert>
      )}
      {job.status === 'REJECTED' && (
        <Alert tone="error" className="mt-3">
          {t('jb.checklist.stopRejectedInfo')}
        </Alert>
      )}

      <div className="-mx-4 mt-3 sm:mx-0">
        <StepCard key={focus.templateStepId} job={job} step={focus} interactive={interactive} actionSlot={actionSlot} />
      </div>

      {canExecute && checklist.currentStepId !== null && job.status === 'DRAFT' && (
        <Alert tone="info" className="mt-4">
          {t('jb.checklist.startFirst')}
        </Alert>
      )}

      </div>

      {/* Back / main action / forward — fixed to the bottom on phones (thumb zone),
          sticky inside the card on larger screens. While a step is being filled in,
          its submit button is portalled into the middle slot. */}
      <div className="fixed inset-x-0 bottom-0 z-30 mt-4 flex gap-2 border-t border-[var(--border-1)] bg-[var(--surface)]/95 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur sm:sticky sm:-mx-5 sm:gap-3 sm:px-5">
        <Button
          type="button"
          variant="secondary"
          size="lg"
          className={interactive ? 'w-14 shrink-0 px-0' : 'flex-1'}
          aria-label={t('jb.wizard.back')}
          disabled={!prev}
          onClick={() => prev && setSelectedId(prev.templateStepId)}
        >
          <ChevronLeft className="size-5" />
          {!interactive && t('jb.wizard.back')}
        </Button>
        {interactive && <div ref={setActionSlot} className="flex min-w-0 flex-1" />}
        <Button
          type="button"
          variant="secondary"
          size="lg"
          className={interactive ? 'w-14 shrink-0 px-0' : 'flex-1'}
          aria-label={t('jb.wizard.next')}
          disabled={!next}
          onClick={() => next && setSelectedId(next.templateStepId)}
        >
          {!interactive && t('jb.wizard.next')}
          <ChevronRight className="size-5" />
        </Button>
      </div>
    </div>
  );
}

function AssignChecklistCard({ jobId }: { jobId: number }) {
  const t = useT();
  const queryClient = useQueryClient();
  const [templateId, setTemplateId] = useState('');
  const templatesQuery = useQuery({ queryKey: ['templates', 'assignable'], queryFn: fetchAssignableTemplates });

  const assignMutation = useMutation({
    mutationFn: () => jobsApi.assignChecklist(jobId, Number(templateId)),
    onSuccess: () => {
      toast.success(t('jb.assign.assignedToast'));
      queryClient.invalidateQueries({ queryKey: ['jobs', 'detail', jobId, 'checklist'] });
    },
    onError: (err) => toast.error(localizeApiError(getApiError(err).code, t)),
  });

  return (
    <div className="rounded-3xl border border-[var(--border-1)] bg-[var(--surface)] p-5">
      <p className="font-bold text-[var(--text-1)]">{t('jb.assign.title')}</p>
      <p className="mt-1 text-sm text-[var(--text-2)]">{t('jb.assign.desc')}</p>

      {templatesQuery.isError && (
        <Alert tone="error" className="mt-3">
          {localizeApiError(getApiError(templatesQuery.error).code, t)}
        </Alert>
      )}

      {templatesQuery.data?.length === 0 && (
        <Alert tone="info" className="mt-3">
          {t('jb.assign.noTemplates')}
        </Alert>
      )}

      {(templatesQuery.data?.length ?? 0) > 0 && (
        <div className="mt-3 flex flex-col gap-3 sm:flex-row">
          <Select value={templateId} onChange={(e) => setTemplateId(e.target.value)} aria-label={t('jb.assign.selectAria')}>
            <option value="" disabled>
              {t('jb.assign.selectPlaceholder')}
            </option>
            {templatesQuery.data!.map((tpl) => (
              <option key={tpl.id} value={tpl.id}>
                {tpl.name} (v{tpl.version})
              </option>
            ))}
          </Select>
          <Button
            onClick={() => assignMutation.mutate()}
            disabled={templateId === ''}
            loading={assignMutation.isPending}
            className="shrink-0"
          >
            {t('jb.assign.submit')}
          </Button>
        </div>
      )}
    </div>
  );
}

interface MeasurementFormValues {
  note: string;
  values: Record<string, string>;
}

/** Client-side preview of the server rule: true when a NOTE-mode answer is outside its rule. */
function isNoteDeviation(m: JobStepMeasurement, raw: string | undefined): boolean {
  const v = (raw ?? '').trim();
  if (m.limitMode !== 'NOTE' || v === '') return false;
  switch (m.kind) {
    case 'BOOLEAN':
      return m.expectedValue != null && Number(v) !== m.expectedValue;
    case 'SELECT':
      return m.expectedText != null && v !== m.expectedText;
    case 'TEXT':
      return false;
    default: {
      const n = Number(v);
      if (!Number.isFinite(n)) return false;
      return (m.minValue != null && n < m.minValue) || (m.maxValue != null && n > m.maxValue);
    }
  }
}

function toAnswer(m: JobStepMeasurement, raw: string): { measurementId: number; value?: number; valueText?: string } {
  return m.kind === 'SELECT' || m.kind === 'TEXT'
    ? { measurementId: m.id, valueText: raw.trim() }
    : { measurementId: m.id, value: Number(raw) };
}

function submittedDisplay(m: JobStepMeasurement, t: ReturnType<typeof useT>): string {
  if (m.kind === 'SELECT' || m.kind === 'TEXT') return m.submittedText ?? '';
  if (m.kind === 'BOOLEAN') return m.submittedValue === 1 ? t('tpl.step.expectedYes') : t('tpl.step.expectedNo');
  return `${m.submittedValue} ${m.unit}`;
}

function previousAnswers(step: JobStep): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of step.measurements) {
    if (m.kind === 'SELECT' || m.kind === 'TEXT') {
      if (m.submittedText != null) out[String(m.id)] = m.submittedText;
    } else if (m.submittedValue != null) {
      out[String(m.id)] = String(m.submittedValue);
    }
  }
  return out;
}

function StepCard({
  job,
  step,
  interactive,
  actionSlot,
}: {
  job: Job;
  step: JobStep;
  interactive: boolean;
  actionSlot?: HTMLElement | null;
}) {
  const t = useT();
  const fmtDt = useDateTime();
  const queryClient = useQueryClient();
  const [serverError, setServerError] = useState<string | null>(null);

  // When a done step is reopened for editing, its previous answers are the
  // starting point — the technician changes only what was wrong.
  const { register, handleSubmit, control } = useForm<MeasurementFormValues>({
    defaultValues: { note: step.note ?? '', values: previousAnswers(step) },
  });
  const watchedValues = useWatch({ control, name: 'values' });
  const deviations = step.measurements.filter((m) => isNoteDeviation(m, watchedValues?.[String(m.id)]));
  const noteText = useWatch({ control, name: 'note' }) ?? '';
  const noteMissing = deviations.length > 0 && noteText.trim() === '';

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['jobs'] });
  };

  const completeMutation = useMutation({
    mutationFn: (v: MeasurementFormValues) =>
      jobsApi.completeStep(job.id, step.id, {
        note: v.note.trim() || null,
        measurements: step.measurements
          .filter((m) => (v.values[String(m.id)] ?? '').trim() !== '')
          .map((m) => toAnswer(m, v.values[String(m.id)] ?? '')),
      }),
    onSuccess: () => {
      toast.success(
        step.isStop
          ? t('jb.step.sentToMasterToast', { name: step.name })
          : t('jb.step.doneToast', { name: step.name }),
      );
      setServerError(null);
      invalidate();
    },
    onError: (err) => {
      const e = getApiError(err);
      setServerError(e.details?.length ? e.details.map((d) => d.message).join(' · ') : localizeApiError(e.code, t));
    },
  });

  const done = step.status === 'COMPLETED' || step.status === 'APPROVED';
  const waiting = step.status === 'WAITING_APPROVAL';
  const rejected = step.status === 'REJECTED';
  const hasResult = done || waiting || rejected;

  return (
    <div
      className={cn(
        'border-y p-4 transition-colors sm:rounded-2xl sm:border',
        done && 'border-emerald-500/30 bg-emerald-500/5',
        waiting && 'border-amber-500/50 bg-amber-500/5',
        rejected && 'border-brand-500/50 bg-brand-500/5',
        step.isCurrent && step.status === 'PENDING' && 'border-brand-500/50 bg-[var(--surface)] shadow-[0_0_0_3px_rgba(228,35,43,0.08)]',
        !hasResult && !step.isCurrent && 'border-[var(--border-1)] bg-[var(--surface-2)]/50 opacity-70',
      )}
    >
      <div className="flex items-start gap-3">
        <span
          className={cn(
            'hidden size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold sm:flex',
            step.status === 'COMPLETED' && 'bg-emerald-500 text-white',
            step.status === 'APPROVED' && 'bg-emerald-600 text-white',
            waiting && 'bg-amber-500 text-white',
            rejected && 'bg-brand-500 text-white',
            step.isCurrent && step.status === 'PENDING' && 'bg-brand-500 text-white',
            step.status === 'PENDING' && !step.isCurrent && 'bg-[var(--surface)] text-[var(--text-2)]',
          )}
        >
          {step.status === 'COMPLETED' && <Check className="size-4.5" strokeWidth={3} />}
          {step.status === 'APPROVED' && <ShieldCheck className="size-4.5" />}
          {waiting && <Hourglass className="size-4" />}
          {rejected && <X className="size-4.5" strokeWidth={3} />}
          {step.status === 'PENDING' && step.sortOrder}
        </span>

        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-lg font-bold text-[var(--text-1)] sm:text-base sm:font-semibold">
            <span>
              <span className="sm:hidden">{step.sortOrder}. </span>
              {step.name}
            </span>
            {step.isStop && (
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-500/15 px-2 py-0.5 text-xs font-bold text-brand-700">
                <OctagonAlert className="size-3" />
                STOP
              </span>
            )}
            {step.status === 'PENDING' && !step.isCurrent && <Lock className="size-3.5 text-[var(--text-2)]" />}
          </p>

          {/* Status labels — never color alone */}
          {waiting && (
            <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold text-amber-700">
              <Hourglass className="size-3" />
              {t('jb.step.waitingApproval')}
            </p>
          )}
          {step.status === 'APPROVED' && (
            <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
              <ShieldCheck className="size-3" />
              {t('jb.step.stopApproved')}{step.stopApproval?.decidedByName ? ` — ${step.stopApproval.decidedByName}` : ''}
            </p>
          )}
          {rejected && (
            <div className="mt-1 space-y-1">
              <p className="inline-flex items-center gap-1.5 rounded-full bg-brand-500/15 px-2.5 py-0.5 text-xs font-bold text-brand-700">
                <X className="size-3" />
                {t('jb.step.stopRejected')}{step.stopApproval?.decidedByName ? ` — ${step.stopApproval.decidedByName}` : ''}
                {step.stopApproval && step.stopApproval.attempt > 1
                  ? ` (${t('jb.step.attemptN', { n: step.stopApproval.attempt })})`
                  : ''}
              </p>
              {step.stopApproval?.rejectReason && (
                <p className="text-sm font-medium text-brand-700">
                  {t('jb.reasonLine', { reason: step.stopApproval.rejectReason })}
                </p>
              )}
            </div>
          )}

          {step.description && <p className="mt-0.5 text-sm text-[var(--text-2)]">{step.description}</p>}
          {step.requirements && step.isCurrent && step.status === 'PENDING' && (
            <p className="mt-1 whitespace-pre-line text-sm text-[var(--text-2)]">{t('jb.step.requirements', { req: step.requirements })}</p>
          )}

          {/* Submitted result (kept for waiting/approved/rejected/completed) */}
          {hasResult && (
            <div className="mt-2 space-y-1 text-sm text-[var(--text-2)]">
              {step.measurements
                .filter((m) => m.submittedValue !== null || m.submittedText != null)
                .map((m) => (
                  <p key={m.id} className="flex flex-wrap items-center gap-1.5">
                    <Ruler className="size-3.5" />
                    {m.name}: <b className="text-[var(--text-1)]">{submittedDisplay(m, t)}</b>
                    {m.kind !== 'TEXT' && <span className="text-xs">({measurementRule(m, t)})</span>}
                    {m.isWithinRange === false && (
                      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-bold text-amber-700">
                        {t('jb.step.outOfRange')}
                      </span>
                    )}
                  </p>
                ))}
              {step.note && <p>{t('jb.step.noteLine', { note: step.note })}</p>}
              <p className="text-xs">
                {step.completedByName} · {step.completedAt ? fmtDt(step.completedAt) : ''}
              </p>
            </div>
          )}

          {/* Evidence photos (all attempts, immutable) */}
          {step.photos.length > 0 && !interactive && <PhotoGallery job={job} step={step} />}

          {/* Editing until the job is finished: reopen a done step to fix it. */}
          {done && job.status === 'IN_PROGRESS' && <EditButton job={job} step={step} onStarted={invalidate} />}

          {/* §3 correction: re-open a rejected STOP step */}
          {rejected && job.status === 'REJECTED' && <ReworkButton job={job} step={step} onStarted={invalidate} />}

          {/* §24 correction: redo a done step during a reopened cycle */}
          {done && job.status === 'REOPENED' && <RedoButton job={job} step={step} onStarted={invalidate} />}

          {/* Master decision panel */}
          {waiting && <StopDecisionPanel job={job} step={step} onDecided={invalidate} />}

          {/* Interactive current-step form */}
          {interactive && (
            <form
              id={`step-form-${step.id}`}
              onSubmit={handleSubmit((v) => completeMutation.mutate(v))}
              noValidate
              className="mt-3 space-y-3"
            >
              {serverError && <Alert tone="error">{serverError}</Alert>}

              {step.isStop && (
                <Alert tone="info">
                  {t('jb.step.stopInfo')}
                </Alert>
              )}

              {step.photoProgress.need > 0 && <PhotoUploader job={job} step={step} onUploaded={invalidate} />}

              {step.measurements.map((m) => {
                const label = m.name;
                if (m.kind === 'BOOLEAN' || m.kind === 'SELECT') {
                  const opts =
                    m.kind === 'BOOLEAN'
                      ? [
                          { value: '1', label: t('tpl.step.expectedYes') },
                          { value: '0', label: t('tpl.step.expectedNo') },
                        ]
                      : (m.options ?? []).map((o) => ({ value: o, label: o }));
                  const rule = m.kind === 'SELECT' && !m.expectedText ? '' : ` — ${measurementRule(m, t)}`;
                  return (
                    <Select key={m.id} label={`${label}${rule}`} {...register(`values.${m.id}`)}>
                      <option value="">{t('jb.step.choose')}</option>
                      {opts.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </Select>
                  );
                }
                if (m.kind === 'TEXT') {
                  return (
                    <Input key={m.id} label={label} placeholder={t('jb.step.textPlaceholder')} maxLength={500} {...register(`values.${m.id}`)} />
                  );
                }
                return (
                  <Input
                    key={m.id}
                    label={`${label} — ${measurementRule(m, t)}`}
                    inputMode="decimal"
                    placeholder={m.expectedValue != null ? String(m.expectedValue) : '0.0'}
                    rightSlot={<span className="text-sm font-semibold text-[var(--text-2)]">{m.unit}</span>}
                    {...register(`values.${m.id}`)}
                  />
                );
              })}

              {deviations.length > 0 && (
                <Alert tone="error">{t('jb.step.deviationWarn', { names: deviations.map((m) => m.name).join(', ') })}</Alert>
              )}

              <Input
                label={deviations.length > 0 ? t('jb.noteRequired') : t('jb.noteOptional')}
                placeholder={t('jb.step.notePlaceholder')}
                {...register('note')}
              />

              {step.photoProgress.need > 0 && step.photoProgress.have < step.photoProgress.need && (
                <Alert tone="info">
                  {t('jb.step.morePhotos', {
                    n: step.photoProgress.need - step.photoProgress.have,
                    have: step.photoProgress.have,
                    need: step.photoProgress.need,
                  })}
                </Alert>
              )}

              {(() => {
                const submit = (
                  <Button
                    type="submit"
                    form={`step-form-${step.id}`}
                    size="lg"
                    loading={completeMutation.isPending}
                    disabled={(step.photoProgress.need > 0 && step.photoProgress.have < step.photoProgress.need) || noteMissing}
                    className="w-full"
                  >
                    {step.isStop ? <OctagonAlert className="size-5" /> : <Check className="size-5" strokeWidth={3} />}
                    <span className="truncate">{step.isStop ? t('jb.step.sendToMaster') : t('jb.step.markDone')}</span>
                  </Button>
                );
                return actionSlot ? createPortal(submit, actionSlot) : submit;
              })()}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

/** Evidence gallery — photos of every attempt, labeled when reworks happened. */
function PhotoGallery({ job, step }: { job: Job; step: JobStep }) {
  const t = useT();
  const attempts = [...new Set(step.photos.map((p) => p.attempt))].sort((a, b) => a - b);
  const showAttemptLabels = attempts.length > 1 || (attempts[0] ?? 1) > 1;

  return (
    <div className="mt-3 space-y-2">
      {attempts.map((attempt) => (
        <div key={attempt}>
          {showAttemptLabels && (
            <p className="mb-1 text-xs font-semibold text-[var(--text-2)]">{t('jb.photo.attemptPhotos', { n: attempt })}</p>
          )}
          <div className="flex flex-wrap gap-2">
            {step.photos
              .filter((p) => p.attempt === attempt)
              .map((p) => (
                <a
                  key={p.id}
                  href={jobsApi.stepPhotoUrl(job.id, step.id, p.id)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group relative block overflow-hidden rounded-xl border border-[var(--border-1)]"
                  title={`${p.originalName} · ${p.uploadedByName}`}
                >
                  <img
                    src={jobsApi.stepPhotoUrl(job.id, step.id, p.id)}
                    alt={p.originalName}
                    loading="lazy"
                    className="size-20 object-cover transition-transform group-hover:scale-105"
                  />
                  {p.slotId != null && (
                    <span className="absolute left-1 top-1 rounded bg-black/60 px-1 text-[10px] font-bold text-white">
                      {(step.photoSlots ?? []).find((s) => s.id === p.slotId)?.code}
                    </span>
                  )}
                </a>
              ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Camera-first uploader with live "Kerakli rasmlar: X/Y" progress. */
function PhotoUploader({ job, step, onUploaded }: { job: Job; step: JobStep; onUploaded: () => void }) {
  const t = useT();
  const inputRef = useRef<HTMLInputElement>(null);

  const slots = step.photoSlots ?? [];
  const [pendingSlot, setPendingSlot] = useState<number | null>(null);
  const uploadMutation = useMutation({
    mutationFn: ({ file, slotId }: { file: File; slotId: number | null }) => jobsApi.uploadStepPhoto(job.id, step.id, file, slotId),
    onSuccess: () => {
      // Success only after the server confirms READY (201) — a stored, verified object.
      toast.success(t('jb.upload.successToast'));
      onUploaded();
    },
    onError: (err) => {
      const { message, retryable } = getUploadError(err);
      toast.error(message, retryable ? { description: t('jb.upload.retryDesc') } : undefined);
    },
  });

  const enough = step.photoProgress.have >= step.photoProgress.need;
  const current = step.photos.filter((p) => p.attempt === step.currentAttempt);

  const removeMutation = useMutation({
    mutationFn: (photoId: number) => jobsApi.removeStepPhoto(job.id, step.id, photoId),
    onSuccess: () => {
      toast.success(t('jb.upload.removedToast'));
      onUploaded();
    },
    onError: (err) => toast.error(localizeApiError(getApiError(err).code, t)),
  });

  const thumb = (photoId: number, alt: string) => (
    <div className="relative shrink-0">
      <a href={jobsApi.stepPhotoUrl(job.id, step.id, photoId)} target="_blank" rel="noopener noreferrer">
        <img
          src={jobsApi.stepPhotoUrl(job.id, step.id, photoId)}
          alt={alt}
          className="size-14 rounded-lg border border-[var(--border-1)] object-cover"
        />
      </a>
      <button
        type="button"
        aria-label={`${t('jb.upload.remove')}: ${alt}`}
        disabled={removeMutation.isPending}
        onClick={() => removeMutation.mutate(photoId)}
        className="absolute -right-1.5 -top-1.5 flex size-6 items-center justify-center rounded-full bg-brand-500 text-white shadow"
      >
        <X className="size-3.5" strokeWidth={3} />
      </button>
    </div>
  );

  const fileInput = (
    <input
      ref={inputRef}
      type="file"
      accept="image/jpeg,image/png,image/webp"
      capture="environment"
      className="hidden"
      onChange={(e) => {
        const file = e.target.files?.[0];
        if (file) uploadMutation.mutate({ file, slotId: pendingSlot });
        e.target.value = '';
      }}
    />
  );

  if (slots.length > 0) {
    return (
      <div className="rounded-2xl border border-[var(--border-1)] bg-[var(--surface-2)] p-3.5">
        <p className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text-1)]">
          <Camera className="size-4.5" />
          {t('jb.upload.slotsNeeded', { have: step.photoProgress.have, need: step.photoProgress.need })}
          {enough && <Check className="size-4 text-emerald-600" strokeWidth={3} />}
        </p>
        <ul className="mt-2 space-y-2">
          {slots.map((slot) => {
            const photo = current.find((p) => p.slotId === slot.id);
            return (
            <li key={slot.id}>
              {slot.covered ? (
                <div className="flex items-center gap-3">
                  {photo && thumb(photo.id, `${slot.code} ${slot.label}`)}
                  <span className="min-w-0 flex-1 text-sm text-[var(--text-1)]">
                    <b>{slot.code}</b> {slot.label}
                    <span className="block text-xs font-bold text-emerald-700">{t('jb.upload.slotDone')}</span>
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="md"
                    aria-label={`${t('jb.upload.replace')}: ${slot.code} ${slot.label}`}
                    loading={uploadMutation.isPending && pendingSlot === slot.id}
                    disabled={uploadMutation.isPending}
                    onClick={() => {
                      setPendingSlot(slot.id);
                      inputRef.current?.click();
                    }}
                  >
                    <Camera className="size-4" />
                    {t('jb.upload.replace')}
                  </Button>
                </div>
              ) : (
                <button
                  type="button"
                  aria-label={`${t('jb.upload.button')}: ${slot.code} ${slot.label}`}
                  disabled={uploadMutation.isPending}
                  onClick={() => {
                    setPendingSlot(slot.id);
                    inputRef.current?.click();
                  }}
                  className="flex min-h-16 w-full items-center gap-3 rounded-xl border-2 border-dashed border-[var(--border-2,#cbd5e1)] bg-[var(--surface)] px-3 py-2.5 text-left transition-colors hover:border-blue-500/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50 disabled:opacity-60"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                    {uploadMutation.isPending && pendingSlot === slot.id ? <Spinner className="size-5" /> : <Camera className="size-5" />}
                  </span>
                  <span className="min-w-0 flex-1 text-sm text-[var(--text-1)]">
                    <b>{slot.code}</b> {slot.label}
                    <span className="block text-xs font-bold text-amber-700">{t('jb.upload.tapToShoot')}</span>
                  </span>
                </button>
              )
              }
            </li>
            );
          })}
        </ul>
        {fileInput}
        <p className="mt-1.5 text-xs text-[var(--text-2)]">{t('jb.upload.hint')}</p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-[var(--border-1)] bg-[var(--surface-2)] p-3.5">
      <div className="flex items-center justify-between gap-3">
        <p className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text-1)]">
          <Camera className="size-4.5" />
          {t('jb.upload.needed', { have: step.photoProgress.have, need: step.photoProgress.need })}
          {enough && <Check className="size-4 text-emerald-600" strokeWidth={3} />}
        </p>
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            setPendingSlot(null);
            inputRef.current?.click();
          }}
          loading={uploadMutation.isPending}
        >
          <Camera className="size-4" />
          {t('jb.upload.button')}
        </Button>
      </div>
      {current.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2.5">{current.map((p) => thumb(p.id, p.originalName))}</div>
      )}
      {fileInput}
      <p className="mt-1.5 text-xs text-[var(--text-2)]">{t('jb.upload.hint')}</p>
    </div>
  );
}

/** Reopen a done step (same attempt) to change its answers or photos. */
function EditButton({ job, step, onStarted }: { job: Job; step: JobStep; onStarted: () => void }) {
  const t = useT();
  const { user: actor } = useAuth();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const editMutation = useMutation({
    mutationFn: () => jobsApi.editStep(job.id, step.id),
    onSuccess: () => {
      toast.success(t('jb.edit.openedToast', { name: step.name }));
      onStarted();
      setConfirmOpen(false);
    },
    onError: (err) => {
      toast.error(localizeApiError(getApiError(err).code, t));
      setConfirmOpen(false);
    },
  });

  if (!can(actor, 'checklist.execute')) return null;

  return (
    <div className="mt-3">
      <Button variant="secondary" size="md" onClick={() => setConfirmOpen(true)}>
        <Pencil className="size-4" />
        {t('jb.edit.button')}
      </Button>
      <ConfirmDialog
        open={confirmOpen}
        title={t('jb.edit.title')}
        confirmLabel={t('jb.edit.confirm')}
        loading={editMutation.isPending}
        onConfirm={() => editMutation.mutate()}
        onCancel={() => setConfirmOpen(false)}
      >
        {t('jb.edit.body', { name: step.name, stop: step.isStop ? t('jb.edit.stopClause') : '' })}
      </ConfirmDialog>
    </div>
  );
}

/** §24: during a reopened cycle a done step may be redone as a new attempt. */
function RedoButton({ job, step, onStarted }: { job: Job; step: JobStep; onStarted: () => void }) {
  const t = useT();
  const { user: actor } = useAuth();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const redoMutation = useMutation({
    mutationFn: () => jobsApi.redoStep(job.id, step.id),
    onSuccess: () => {
      toast.success(t('jb.redo.reopenedToast', { name: step.name }));
      onStarted();
      setConfirmOpen(false);
    },
    onError: (err) => {
      toast.error(localizeApiError(getApiError(err).code, t));
      setConfirmOpen(false);
    },
  });

  if (!can(actor, 'checklist.execute')) return null;

  return (
    <div className="mt-2">
      <Button variant="secondary" size="md" onClick={() => setConfirmOpen(true)}>
        <Wrench className="size-4" />
        {t('jb.redo.button')}
      </Button>
      <ConfirmDialog
        open={confirmOpen}
        title={t('jb.redo.title')}
        confirmLabel={t('jb.redo.confirm')}
        loading={redoMutation.isPending}
        onConfirm={() => redoMutation.mutate()}
        onCancel={() => setConfirmOpen(false)}
      >
        {t('jb.redo.body', { name: step.name, stop: step.isStop ? t('jb.redo.stopClause') : '' })}
      </ConfirmDialog>
    </div>
  );
}

/** §3: technician re-opens a rejected STOP step for correction. */
function ReworkButton({ job, step, onStarted }: { job: Job; step: JobStep; onStarted: () => void }) {
  const t = useT();
  const { user: actor } = useAuth();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const reworkMutation = useMutation({
    mutationFn: () => jobsApi.reworkStop(job.id),
    onSuccess: () => {
      toast.success(t('jb.rework.startedToast'));
      onStarted();
      setConfirmOpen(false);
    },
    onError: (err) => {
      toast.error(localizeApiError(getApiError(err).code, t));
      setConfirmOpen(false);
    },
  });

  if (!can(actor, 'checklist.execute')) return null;

  return (
    <div className="mt-3">
      <Button size="lg" onClick={() => setConfirmOpen(true)} className="w-full sm:w-auto">
        <Wrench className="size-5" />
        {t('jb.rework.start')}
      </Button>
      <ConfirmDialog
        open={confirmOpen}
        title={t('jb.rework.start')}
        confirmLabel={t('jb.rework.confirm')}
        loading={reworkMutation.isPending}
        onConfirm={() => reworkMutation.mutate()}
        onCancel={() => setConfirmOpen(false)}
      >
        {t('jb.rework.body', { name: step.name })}
      </ConfirmDialog>
    </div>
  );
}

function StopDecisionPanel({ job, step, onDecided }: { job: Job; step: JobStep; onDecided: () => void }) {
  const t = useT();
  const fmtDt = useDateTime();
  const { user: actor } = useAuth();
  const queryClient = useQueryClient();
  const [approveOpen, setApproveOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  const approveMutation = useMutation({
    mutationFn: () => jobsApi.approveStop(job.id),
    onSuccess: () => {
      toast.success(t('jb.stop.approvedToast'));
      queryClient.invalidateQueries({ queryKey: ['stops', 'pending'] });
      onDecided();
      setApproveOpen(false);
    },
    onError: (err) => {
      toast.error(localizeApiError(getApiError(err).code, t));
      setApproveOpen(false);
    },
  });

  const rejectMutation = useMutation({
    mutationFn: () => jobsApi.rejectStop(job.id, rejectReason.trim()),
    onSuccess: () => {
      toast.success(t('jb.stop.rejectedToast'));
      queryClient.invalidateQueries({ queryKey: ['stops', 'pending'] });
      onDecided();
      setRejectOpen(false);
    },
    onError: (err) => {
      toast.error(localizeApiError(getApiError(err).code, t));
      setRejectOpen(false);
    },
  });

  // Four-eyes: the server refuses a decision by the submitter, so never offer it.
  if (actor && step.stopApproval?.submittedById === actor.id) {
    return <p className="mt-3 text-sm font-medium text-amber-700">{t('jb.stop.selfDecision')}</p>;
  }

  // Team rule: a linked USTA's STOP is decided by their own master only.
  const teamMasterId = step.stopApproval?.teamMasterId ?? null;
  if (actor && teamMasterId !== null && teamMasterId !== actor.id && can(actor, 'stops.approve')) {
    return <p className="mt-3 text-sm text-[var(--text-2)]">{t('jb.stop.otherTeam')}</p>;
  }

  if (!can(actor, 'stops.approve')) {
    return (
      <p className="mt-3 text-sm text-[var(--text-2)]">
        {t('jb.stop.masterRequired', { name: step.stopApproval?.submittedByName ?? t('jb.stop.tech') })}
      </p>
    );
  }

  return (
    <div className="mt-3 rounded-2xl border border-amber-500/30 bg-[var(--surface)] p-4">
      <p className="font-semibold text-[var(--text-1)]">{t('jb.stop.decisionRequired')}</p>
      <p className="mt-0.5 text-sm text-[var(--text-2)]">
        {t('jb.stop.submittedBy', { plate: job.plateNumber, name: step.stopApproval?.submittedByName ?? '' })}
        {step.stopApproval?.submittedAt ? ` · ${fmtDt(step.stopApproval.submittedAt)}` : ''}
      </p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <Button size="lg" onClick={() => setApproveOpen(true)} className="w-full sm:w-auto sm:flex-1">
          <ShieldCheck className="size-5" />
          {t('jb.stop.approveButton')}
        </Button>
        <Button size="lg" variant="danger-outline" onClick={() => setRejectOpen(true)} className="w-full sm:w-auto sm:flex-1">
          <X className="size-5" strokeWidth={3} />
          {t('jb.stop.rejectButton')}
        </Button>
      </div>

      <ConfirmDialog
        open={approveOpen}
        title={t('jb.stop.approveButton')}
        confirmLabel={t('common.confirm')}
        loading={approveMutation.isPending}
        onConfirm={() => approveMutation.mutate()}
        onCancel={() => setApproveOpen(false)}
      >
        {t('jb.stop.approveBody', { name: step.name })}
      </ConfirmDialog>

      <Modal
        open={rejectOpen}
        onClose={rejectMutation.isPending ? () => {} : () => setRejectOpen(false)}
        title={t('jb.stop.rejectTitle')}
        className="sm:max-w-md"
      >
        <p className="text-sm text-[var(--text-2)]">
          {t('jb.stop.rejectBodyBefore', { name: step.name })}
          <b className="text-brand-600">{t('jb.stop.rejectedState')}</b>
          {t('jb.stop.rejectBodyAfter')}
        </p>
        <label className="mt-4 block">
          <span className="mb-1.5 block text-[13px] font-medium text-[var(--text-2)]">{t('jb.stop.rejectReasonLabel')}</span>
          <textarea
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            rows={2}
            maxLength={500}
            placeholder={t('jb.stop.rejectReasonPlaceholder')}
            className="w-full rounded-xl border border-[var(--field-border)] bg-[var(--field-bg)] px-3.5 py-2.5 text-sm text-[var(--text-1)] outline-none transition-colors placeholder:text-[var(--field-placeholder)] focus:border-brand-500/70 focus:ring-2 focus:ring-brand-500/25"
          />
        </label>
        <div className="mt-4 flex justify-end gap-3">
          <Button variant="ghost" onClick={() => setRejectOpen(false)} disabled={rejectMutation.isPending}>
            {t('jb.stop.back')}
          </Button>
          <Button
            variant="danger-outline"
            onClick={() => rejectMutation.mutate()}
            loading={rejectMutation.isPending}
            disabled={rejectReason.trim().length < 3}
          >
            {t('jb.stop.rejectConfirm')}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
