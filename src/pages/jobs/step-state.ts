import type { JobStep } from '../../types/entities';

/** A step the technician may open: done/waiting/rejected ones, plus the current one. */
export function isReachable(step: JobStep): boolean {
  return step.status !== 'PENDING' || step.isCurrent;
}
