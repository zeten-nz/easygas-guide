import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useT } from '../../i18n/i18n';
import { can } from '../../lib/permissions';
import type { User } from '../../types/auth';
import type { Job, JobChecklist, JobStatus } from '../../types/entities';

/**
 * How often (ms) an open job page re-reads itself. Fastest while the viewer is
 * waiting on someone else (the USTA on the Master's STOP decision); off once
 * the job is finished. Executors working their own job change it themselves,
 * so they poll slowly — only to notice reassignment/cancellation.
 */
export function liveIntervalFor(status: JobStatus, isExecutor: boolean): number | null {
  switch (status) {
    case 'WAITING_STOP_APPROVAL':
      return 5_000;
    case 'IN_PROGRESS':
    case 'REOPENED':
    case 'REJECTED':
      return isExecutor ? 30_000 : 15_000;
    case 'DRAFT':
    case 'QUALITY_REVIEW':
      return 30_000;
    default:
      return null; // COMPLETED / CANCELLED: nothing will change
  }
}

/**
 * Keeps an open job page current without a manual reload: re-reads the job and
 * everything under it (checklist, completion, photos) on an interval chosen by
 * the job's state, immediately when the tab/phone screen comes back or the
 * network returns, and never while the page is hidden. Announces the changes
 * that came from someone else (the Master's STOP decision, a new STOP).
 */
export function useJobLive(job: Job | undefined, checklist: JobChecklist | null | undefined, actor: User | null) {
  const t = useT();
  const queryClient = useQueryClient();
  const jobId = job?.id;
  const status = job?.status;
  const isExecutor =
    !!actor && can(actor, 'checklist.execute') && (job?.assignedTechnicianId == null || job.assignedTechnicianId === actor.id);
  const interval = status ? liveIntervalFor(status, isExecutor) : null;

  useEffect(() => {
    if (jobId == null) return;
    const refresh = () => {
      if (document.visibilityState === 'hidden') return;
      void queryClient.invalidateQueries({ queryKey: ['jobs', 'detail', jobId] });
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', refresh);
    const timer = interval != null ? window.setInterval(refresh, interval) : null;
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', refresh);
      if (timer != null) window.clearInterval(timer);
    };
  }, [jobId, interval, queryClient]);

  // Announce transitions caused by someone else (never on the first load).
  const prevStatus = useRef<JobStatus | undefined>(undefined);
  useEffect(() => {
    const prev = prevStatus.current;
    prevStatus.current = status;
    if (!prev || !status || prev === status || !actor) return;
    const decides = can(actor, 'stops.approve');

    if (prev === 'WAITING_STOP_APPROVAL' && !decides) {
      if (status === 'IN_PROGRESS') toast.success(t('jb.live.stopApproved'));
      else if (status === 'REJECTED') toast.error(t('jb.live.stopRejected'));
    }
    if (status === 'WAITING_STOP_APPROVAL' && decides) {
      const waiting = checklist?.steps.find((s) => s.status === 'WAITING_APPROVAL');
      if (waiting?.stopApproval && waiting.stopApproval.submittedById !== actor.id) {
        toast.info(t('jb.live.stopSubmitted', { step: waiting.name }));
      }
    }
  }, [status, actor, checklist, t]);
}
