import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ArrowLeft,
  Building2,
  Car,
  Gauge,
  Info,
  Play,
  UserRound,
  XCircle,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';
import { Spinner } from '../../components/ui/Spinner';
import { Modal } from '../../components/ui/Modal';
import { JobStatusBadge } from './JobStatusBadge';
import { ChecklistSection } from './ChecklistSection';
import { InstallationCard } from './InstallationCard';
import { CompletionSection } from './CompletionSection';
import { AssignmentPanel } from './AssignmentPanel';
import { RiskPanel } from './RiskPanel';
import { JobEvidenceGallery } from './JobEvidenceGallery';
import { StartJobModal } from './StartJobModal';
import { JobTopBar } from './JobTopBar';
import { useJobLive } from './use-job-live';
import { useAuth } from '../../features/auth/auth-context';
import * as jobsApi from '../../api/jobs.api';
import { getApiError } from '../../api/client';
import { can } from '../../lib/permissions';
import { displayPhone } from '../../lib/phone';
import { useT, useDateTime } from '../../i18n/i18n';
import { localizeApiError } from '../../i18n/api-errors';

const WORKING_STATUSES: string[] = ['IN_PROGRESS', 'REOPENED', 'WAITING_STOP_APPROVAL', 'REJECTED'];

export function JobDetailPage() {
  const t = useT();
  const fmtDt = useDateTime();
  const { id } = useParams();
  const jobId = Number(id);
  const { user: actor } = useAuth();
  const queryClient = useQueryClient();

  const [startOpen, setStartOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [infoOpen, setInfoOpen] = useState(false);

  const jobQuery = useQuery({
    queryKey: ['jobs', 'detail', jobId],
    queryFn: () => jobsApi.fetchJob(jobId),
    enabled: Number.isInteger(jobId) && jobId > 0,
  });

  // Same cache entry as ChecklistSection — decides whether the finish stage shows.
  const checklistQuery = useQuery({
    queryKey: ['jobs', 'detail', jobId, 'checklist'],
    queryFn: () => jobsApi.fetchJobChecklist(jobId),
    enabled: Number.isInteger(jobId) && jobId > 0,
  });

  // Keep the page current while others act on the job (no manual reload).
  useJobLive(jobQuery.data, checklistQuery.data, actor);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['jobs'] });
  };

  const cancelMutation = useMutation({
    mutationFn: () => jobsApi.cancelJob(jobId, cancelReason.trim()),
    onSuccess: () => {
      toast.success(t('ja.detail.toastCancelled'));
      invalidate();
      setCancelOpen(false);
    },
    onError: (err) => {
      toast.error(localizeApiError(getApiError(err).code, t));
      setCancelOpen(false);
    },
  });

  if (!Number.isInteger(jobId) || jobId <= 0) {
    return <Alert tone="error">{t('ja.jobs.notFound')}</Alert>;
  }

  if (jobQuery.isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner className="size-7 text-brand-500" />
      </div>
    );
  }

  if (jobQuery.isError) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Alert tone="error">{localizeApiError(getApiError(jobQuery.error).code, t)}</Alert>
        <Link to="/app/jobs" className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-500">
          <ArrowLeft className="size-4" />
          {t('ja.detail.backToList')}
        </Link>
      </div>
    );
  }

  const job = jobQuery.data!;
  const canOperate = can(actor, 'jobs.create');
  const showStart = canOperate && job.status === 'DRAFT';
  const showCancel = canOperate && (job.status === 'DRAFT' || job.status === 'IN_PROGRESS');
  // Working mode: while the job is being performed the screen shows only the
  // current step; customer/assignment/risk/photo details sit behind "Ma'lumot".
  // Only the people who perform jobs get the compact screen; supervisors
  // (Sifat, Rahbar, Admin) watching a job in progress see everything.
  const working = WORKING_STATUSES.includes(job.status) && can(actor, 'checklist.execute');
  const showDetails = !working || infoOpen;
  const checklistDone = Boolean(checklistQuery.data?.completedAt);

  return (
    <div className="mx-auto max-w-3xl">
      <JobTopBar
        job={job}
        backTo={can(actor, 'checklist.execute') ? '/app/my-jobs' : '/app/jobs'}
        working={working}
        isHeading={working && !infoOpen}
        infoOpen={infoOpen}
        onToggleInfo={() => setInfoOpen((v) => !v)}
        onStart={showStart ? () => setStartOpen(true) : undefined}
        onCancel={showCancel ? () => setCancelOpen(true) : undefined}
      />
      <Link
        to="/app/jobs"
        className="hidden items-center gap-1.5 text-sm font-medium lg:inline-flex text-[var(--text-2)] transition-colors hover:text-[var(--text-1)]"
      >
        <ArrowLeft className="size-4" />
        {t('ja.jobs.title')}
      </Link>

      {/* Identity header — compact: what car this is, its status and actions */}
      {/* On phones the top bar carries identity + actions while working; the card
          returns when "Ma'lumot" is opened or the job is not being worked on. */}
      <div
        className={`mt-4 rounded-3xl border border-[var(--border-1)] bg-[var(--surface)] p-5 sm:p-6 ${
          working && !infoOpen ? 'hidden lg:block' : ''
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xl font-bold text-[var(--text-1)] sm:text-2xl">
              <span>
                {job.make} {job.model}
              </span>
              <span className="rounded-lg border border-[var(--border-1)] bg-[var(--surface-2)] px-2 py-0.5 font-mono text-base font-bold tracking-wider">
                {job.plateNumber}
              </span>
              <span className="text-[var(--text-3)]">{t('ja.detail.title', { id: job.id })}</span>
            </h1>
            <div className="mt-1.5">
              <JobStatusBadge status={job.status} />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {showStart && (
              <Button onClick={() => setStartOpen(true)}>
                <Play className="size-4" />
                {t('ja.detail.start')}
              </Button>
            )}
            {working && (
              <Button variant="secondary" onClick={() => setInfoOpen((v) => !v)} aria-expanded={infoOpen}>
                <Info className="size-4" />
                {infoOpen ? t('ja.detail.hideInfo') : t('ja.detail.showInfo')}
              </Button>
            )}
            {showCancel && (
              <Button variant="danger-outline" onClick={() => setCancelOpen(true)}>
                <XCircle className="size-4" />
                {t('common.cancel')}
              </Button>
            )}
          </div>
        </div>

        {job.status === 'CANCELLED' && job.cancelReason && (
          <Alert tone="error" className="mt-4">
            {t('ja.detail.cancelledPrefix')}{job.cancelledByName ? ` (${job.cancelledByName})` : ''}: {job.cancelReason}
          </Alert>
        )}

        {showDetails && (
          <>
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Customer */}
            <div className="rounded-2xl bg-[var(--surface-2)] p-4">
              <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[var(--text-2)]">
                <UserRound className="size-3.5" />
                {t('ja.create.reviewCustomer')}
              </p>
              <Link
                to={`/app/customers/${job.customerId}`}
                className="mt-2 block font-semibold text-[var(--text-1)] hover:text-brand-600"
              >
                {job.customerName}
              </Link>
              <p className="mt-0.5 text-sm text-[var(--text-2)]">{displayPhone(job.customerPhone)}</p>
            </div>

            {/* Vehicle */}
            <div className="rounded-2xl bg-[var(--surface-2)] p-4">
              <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[var(--text-2)]">
                <Car className="size-3.5" />
                {t('ja.create.reviewVehicle')}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="rounded-lg border border-[var(--border-1)] bg-[var(--surface)] px-2.5 py-1 font-mono text-sm font-bold tracking-wider text-[var(--text-1)]">
                  {job.plateNumber}
                </span>
                <span className="font-semibold text-[var(--text-1)]">
                  {job.make} {job.model}
                  {job.year ? ` · ${job.year}` : ''}
                </span>
              </div>
              {job.vin && <p className="mt-1.5 font-mono text-xs text-[var(--text-2)]">VIN: {job.vin}</p>}
            </div>
          </div>

          {/* Meta */}
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm text-[var(--text-2)]">
            <span className="inline-flex items-center gap-1.5">
              <Building2 className="size-3.5" />
              {job.branchName}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <UserRound className="size-3.5" />
              {t('ja.detail.createdBy', { name: job.createdByName })}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Gauge className="size-3.5" />
              {fmtDt(job.createdAt)}
            </span>
            {job.startedAt && <span>{t('ja.detail.startedAt', { date: fmtDt(job.startedAt) })}</span>}
          </div>
          </>
        )}
      </div>

      {showDetails && (
        <>
          {/* §12 assignment / responsibility */}
          <div className="mt-6">
            <AssignmentPanel job={job} onChanged={invalidate} />
          </div>

          {/* §13 installation details */}
          <div className="mt-6">
            <InstallationCard job={job} />
          </div>

        </>
      )}

      {/* §21 risk register — stays on the working screen too: a technician
          must be able to register a hazard the moment they see it. */}
      <div className="mt-6">
        <RiskPanel job={job} />
      </div>

      {/* Checklist — one step per screen */}
      <div className={working && !infoOpen ? 'lg:mt-6' : 'mt-6'}>
        <ChecklistSection job={job} />
      </div>

      {/* Finish stage: installation data + completion once every step is done.
          Outside working mode this is the report view, so it always shows. */}
      {(!working || checklistDone) && (
        <>
          {working && !infoOpen && (
            <div className="mt-6">
              <InstallationCard job={job} />
            </div>
          )}
          <div className="mt-6">
            <CompletionSection job={job} />
          </div>
        </>
      )}

      {/* Photo evidence belongs to the report, not to the working screen. */}
      {job.status !== 'DRAFT' && (!working || infoOpen) && (
        <div className="mt-6">
          <JobEvidenceGallery jobId={job.id} />
        </div>
      )}

      <StartJobModal
        jobId={job.id}
        plateNumber={job.plateNumber}
        open={startOpen}
        onClose={() => setStartOpen(false)}
        onStarted={() => {
          invalidate();
          setStartOpen(false);
        }}
      />

      <Modal
        open={cancelOpen}
        onClose={cancelMutation.isPending ? () => {} : () => setCancelOpen(false)}
        title={t('ja.detail.cancelModalTitle')}
        className="sm:max-w-md"
      >
        <p className="text-sm text-[var(--text-2)]">
          <b className="text-[var(--text-1)]">#{job.id}</b> {t('ja.detail.cancelBody', { plate: job.plateNumber })}
        </p>
        <label className="mt-4 block">
          <span className="mb-1.5 block text-[13px] font-medium text-[var(--text-2)]">{t('ja.detail.cancelReasonLabel')}</span>
          <textarea
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            rows={2}
            maxLength={500}
            placeholder={t('ja.detail.cancelReasonPlaceholder')}
            className="w-full rounded-xl border border-[var(--field-border)] bg-[var(--field-bg)] px-3.5 py-2.5 text-sm text-[var(--text-1)] outline-none transition-colors placeholder:text-[var(--field-placeholder)] focus:border-brand-500/70 focus:ring-2 focus:ring-brand-500/25"
          />
        </label>
        <div className="mt-4 flex justify-end gap-3">
          <Button variant="ghost" onClick={() => setCancelOpen(false)} disabled={cancelMutation.isPending}>
            {t('ja.detail.cancelBack')}
          </Button>
          <Button
            variant="danger-outline"
            onClick={() => cancelMutation.mutate()}
            loading={cancelMutation.isPending}
            disabled={cancelReason.trim().length < 3}
          >
            {t('ja.detail.cancelConfirm')}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
