import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { BellRing, ChevronRight, ShieldCheck } from 'lucide-react';
import * as jobsApi from '../../api/jobs.api';
import type { PendingStop } from '../../api/jobs.api';
import { getApiError } from '../../api/client';
import { useT, type TFunc } from '../../i18n/i18n';
import { localizeApiError } from '../../i18n/api-errors';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { usePendingStops } from '../../features/stops/use-pending-stops';

/**
 * "Tasdiq kutmoqda" — the Master's approval inbox at the top of Home. Each card
 * shows the car, the step, who sent it, the submitted values and photos; tapping
 * opens the job at that step, and "Tasdiqlash" approves right here. Polled every
 * 30 s. Rejection needs a reason, so it opens the job.
 */
export function StopInbox({ showEmpty = false }: { showEmpty?: boolean }) {
  const t = useT();
  const { enabled, query } = usePendingStops();
  if (!enabled) return null;
  const stops = query.data?.stops ?? [];
  if (stops.length === 0) {
    return showEmpty && query.isSuccess ? <p className="mt-6 text-sm text-[var(--text-2)]">{t('inbox.empty')}</p> : null;
  }

  return (
    <section aria-labelledby="stop-inbox-title" className="mt-6">
      <h2 id="stop-inbox-title" className="flex items-center gap-2 text-base font-bold text-[var(--text-1)]">
        <BellRing className="size-5 text-brand-600" aria-hidden />
        {t('inbox.title')}
        <span className="rounded-full bg-brand-500 px-2 py-0.5 text-xs font-bold text-white">{stops.length}</span>
      </h2>
      <ul className="mt-3 space-y-3">
        {stops.map((s) => (
          <InboxCard key={`${s.jobId}-${s.jobStepId}-${s.attempt}`} stop={s} />
        ))}
      </ul>
    </section>
  );
}

function ago(iso: string, t: TFunc): string {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (min < 1) return t('inbox.justNow');
  if (min < 60) return t('inbox.minAgo', { n: min });
  return t('inbox.hourAgo', { n: Math.floor(min / 60) });
}

function valueText(m: PendingStop['measurements'][number], t: TFunc): string {
  if (m.kind === 'BOOLEAN') return m.value === 1 ? t('tpl.step.expectedYes') : t('tpl.step.expectedNo');
  if (m.valueText) return m.valueText;
  return m.value === null ? '—' : `${m.value} ${m.unit}`.trim();
}

function InboxCard({ stop }: { stop: PendingStop }) {
  const t = useT();
  const queryClient = useQueryClient();
  const [confirm, setConfirm] = useState(false);
  const href = `/app/jobs/${stop.jobId}`;
  const car = [stop.vehicle.make, stop.vehicle.model].filter(Boolean).join(' ');

  const approve = useMutation({
    mutationFn: () => jobsApi.approveStop(stop.jobId),
    onSuccess: () => {
      toast.success(t('jb.stop.approvedToast'));
      setConfirm(false);
      queryClient.invalidateQueries({ queryKey: ['stops', 'pending'] });
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
    },
    onError: (err) => {
      toast.error(localizeApiError(getApiError(err).code, t));
      setConfirm(false);
      queryClient.invalidateQueries({ queryKey: ['stops', 'pending'] });
    },
  });

  return (
    <li className="rounded-2xl border border-brand-500/40 bg-[var(--surface)] p-4">
      <Link to={href} className="flex items-start gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50">
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-[var(--text-1)]">{car || t('inbox.noCar')}</span>
            {stop.vehicle.plateNumber && (
              <span className="rounded-md bg-[var(--surface-2)] px-1.5 py-0.5 font-mono text-xs font-semibold text-[var(--text-1)]">
                {stop.vehicle.plateNumber}
              </span>
            )}
            <span className="text-sm text-[var(--text-3)]">#{stop.jobId}</span>
          </span>
          <span className="mt-1 block text-sm font-medium text-[var(--text-1)]">
            {stop.stepOrder}. {stop.stepName}
          </span>
          <span className="mt-0.5 block text-xs text-[var(--text-2)]">
            {stop.submittedByName} · {ago(stop.submittedAt, t)}
          </span>
        </span>
        <ChevronRight className="mt-1 size-5 shrink-0 text-[var(--text-3)]" aria-hidden />
      </Link>

      {stop.measurements.length > 0 && (
        <dl className="mt-3 space-y-1 rounded-xl bg-[var(--surface-2)] px-3 py-2 text-sm">
          {stop.measurements.map((m) => (
            <div key={m.name} className="flex justify-between gap-3">
              <dt className="min-w-0 truncate text-[var(--text-2)]">{m.name}</dt>
              <dd className={m.withinRange === false ? 'font-bold text-brand-700' : 'font-semibold text-[var(--text-1)]'}>
                {valueText(m, t)}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {stop.photoIds.length > 0 && (
        <div className="mt-3 flex gap-2">
          {stop.photoIds.map((id) => (
            <a key={id} href={jobsApi.stepPhotoUrl(stop.jobId, stop.jobStepId, id)} target="_blank" rel="noopener noreferrer">
              <img
                src={jobsApi.stepPhotoUrl(stop.jobId, stop.jobStepId, id)}
                alt={t('inbox.photoAlt', { step: stop.stepName })}
                className="size-16 rounded-lg border border-[var(--border-1)] object-cover"
              />
            </a>
          ))}
        </div>
      )}

      <div className="mt-3 grid grid-cols-2 gap-2">
        <Link
          to={href}
          className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--border-1)] text-sm font-semibold text-[var(--text-1)] hover:bg-[var(--surface-2)]"
        >
          {t('inbox.openToReject')}
        </Link>
        <Button size="md" onClick={() => setConfirm(true)} className="min-h-11 bg-green-600 hover:bg-green-700">
          <ShieldCheck className="size-4" />
          {t('inbox.approve')}
        </Button>
      </div>

      <ConfirmDialog
        open={confirm}
        title={t('jb.stop.approveButton')}
        confirmLabel={t('inbox.approve')}
        loading={approve.isPending}
        onConfirm={() => approve.mutate()}
        onCancel={() => setConfirm(false)}
      >
        {t('jb.stop.approveBody', { name: stop.stepName })}
      </ConfirmDialog>
    </li>
  );
}
