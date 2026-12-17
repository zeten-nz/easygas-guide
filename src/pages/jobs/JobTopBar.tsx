import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Info, MoreVertical, Play, XCircle } from 'lucide-react';
import { useT } from '../../i18n/i18n';
import { cn } from '../../lib/utils';
import { jobStatusLabel } from './JobStatusBadge';
import type { Job } from '../../types/entities';

interface Props {
  job: Job;
  backTo: string;
  working: boolean;
  infoOpen: boolean;
  onToggleInfo: () => void;
  onStart?: () => void;
  onCancel?: () => void;
}

/**
 * Phone-only fixed top bar of a job ("app mode"): back, which car this is, its
 * status, and the rarely used actions tucked into a ⋮ menu — so the screen below
 * belongs to the step being worked on.
 */
export function JobTopBar({ job, backTo, working, infoOpen, onToggleInfo, onStart, onCancel }: Props) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const hasMenu = working || onStart || onCancel;
  const item = 'flex w-full min-h-11 items-center gap-2.5 px-4 text-left text-sm font-medium hover:bg-[var(--surface-2)]';

  return (
    <div className="sticky top-0 z-30 -mx-4 flex h-14 items-center gap-2 border-b border-[var(--border-1)] bg-[var(--surface)] px-2 lg:hidden">
      <Link
        to={backTo}
        aria-label={t('ja.jobs.title')}
        className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-[var(--text-1)] hover:bg-[var(--surface-2)]"
      >
        <ArrowLeft className="size-5" />
      </Link>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 truncate font-bold text-[var(--text-1)]">
          <span className="truncate">{job.make} {job.model}</span>
          <span className="shrink-0 rounded-md bg-[var(--surface-2)] px-1.5 py-0.5 font-mono text-xs font-bold tracking-wider">
            {job.plateNumber}
          </span>
        </p>
        <p className="truncate text-xs text-[var(--text-2)]">
          #{job.id} · {jobStatusLabel(job.status, t)}
        </p>
      </div>
      {hasMenu && (
        <div ref={menuRef} className="relative">
          <button
            type="button"
            aria-label={t('jb.topbar.more')}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="inline-flex size-10 items-center justify-center rounded-lg text-[var(--text-1)] hover:bg-[var(--surface-2)]"
          >
            <MoreVertical className="size-5" />
          </button>
          {open && (
            <div role="menu" className="absolute right-0 top-11 w-56 overflow-hidden rounded-xl border border-[var(--border-1)] bg-[var(--surface)] py-1 shadow-xl">
              {onStart && (
                <button type="button" role="menuitem" className={item} onClick={() => { setOpen(false); onStart(); }}>
                  <Play className="size-4" /> {t('ja.detail.start')}
                </button>
              )}
              {working && (
                <button type="button" role="menuitem" className={item} onClick={() => { setOpen(false); onToggleInfo(); }}>
                  <Info className="size-4" /> {infoOpen ? t('ja.detail.hideInfo') : t('ja.detail.showInfo')}
                </button>
              )}
              {onCancel && (
                <button type="button" role="menuitem" className={cn(item, 'text-brand-700')} onClick={() => { setOpen(false); onCancel(); }}>
                  <XCircle className="size-4" /> {t('common.cancel')}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
