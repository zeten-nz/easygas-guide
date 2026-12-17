import { useEffect, useRef } from 'react';
import { Check, Hourglass, ShieldCheck, X } from 'lucide-react';
import type { JobStep } from '../../types/entities';
import { useT } from '../../i18n/i18n';
import { cn } from '../../lib/utils';
import { isReachable } from './step-state';

/**
 * Round-checkpoint progress bar: one circle per checklist step joined by a line
 * that fills as steps are done. STOP steps carry a red ring. Tapping a reachable
 * circle opens that step; locked steps are not clickable.
 */
export function StepProgress({
  steps,
  selectedId,
  onSelect,
}: {
  steps: JobStep[];
  selectedId: number;
  onSelect: (templateStepId: number) => void;
}) {
  const t = useT();
  const selectedRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    selectedRef.current?.scrollIntoView?.({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [selectedId]);

  return (
    <nav aria-label={t('jb.wizard.progressAria')} className="-mx-2 overflow-x-auto px-3 py-3 [scrollbar-width:none]">
      <ol className="flex min-w-max items-center">
        {steps.map((step, i) => {
          const done = step.status === 'COMPLETED' || step.status === 'APPROVED';
          const waiting = step.status === 'WAITING_APPROVAL';
          const rejected = step.status === 'REJECTED';
          const current = step.isCurrent && step.status === 'PENDING';
          const selected = step.templateStepId === selectedId;
          const reachable = isReachable(step);
          const prevDone = i > 0 && (steps[i - 1].status === 'COMPLETED' || steps[i - 1].status === 'APPROVED');
          return (
            <li key={step.templateStepId} className="flex items-center">
              {i > 0 && (
                <span
                  aria-hidden
                  className={cn('h-1 w-5 rounded-full sm:w-8', prevDone ? 'bg-emerald-500' : 'bg-[var(--border-1)]')}
                />
              )}
              <button
                ref={selected ? selectedRef : undefined}
                type="button"
                disabled={!reachable}
                onClick={() => onSelect(step.templateStepId)}
                aria-current={selected ? 'step' : undefined}
                aria-label={`${step.sortOrder}. ${step.name}${step.isStop ? ' (STOP)' : ''}`}
                title={step.name}
                className={cn(
                  'relative flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-bold transition-all',
                  done && 'bg-emerald-500 text-white',
                  waiting && 'bg-amber-500 text-white',
                  rejected && 'bg-brand-500 text-white',
                  current && 'bg-blue-700 text-white',
                  !done && !waiting && !rejected && !current && 'bg-[var(--surface-2)] text-[var(--text-3)]',
                  step.isStop && 'ring-2 ring-brand-500 ring-offset-2 ring-offset-[var(--surface)]',
                  selected && 'scale-115 outline-3 outline-offset-4 outline-blue-700/60',
                  !reachable && 'cursor-not-allowed',
                )}
              >
                {step.status === 'COMPLETED' && <Check className="size-4.5" strokeWidth={3} />}
                {step.status === 'APPROVED' && <ShieldCheck className="size-4.5" />}
                {waiting && <Hourglass className="size-4" />}
                {rejected && <X className="size-4.5" strokeWidth={3} />}
                {step.status === 'PENDING' && step.sortOrder}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
