import { test, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nProvider } from '../../i18n/i18n';
import type { Job, JobChecklist } from '../../types/entities';
import type { User } from '../../types/auth';

const toastSuccess = vi.fn();
const toastError = vi.fn();
const toastInfo = vi.fn();
vi.mock('sonner', () => ({
  toast: {
    success: (...a: unknown[]) => toastSuccess(...a),
    error: (...a: unknown[]) => toastError(...a),
    info: (...a: unknown[]) => toastInfo(...a),
  },
}));
import { liveIntervalFor, useJobLive } from './use-job-live';

const usta = { id: 2, permissions: ['jobs.view', 'checklist.execute'] } as unknown as User;
const master = { id: 3, permissions: ['jobs.view', 'checklist.execute', 'stops.approve'] } as unknown as User;
const job = (status: string) => ({ id: 7, status, assignedTechnicianId: 2 }) as unknown as Job;

let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={client}>
    <I18nProvider>{children}</I18nProvider>
  </QueryClientProvider>
);

beforeEach(() => {
  client = new QueryClient();
  toastSuccess.mockReset();
  toastError.mockReset();
  toastInfo.mockReset();
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

test('interval: fast while waiting on the Master, slow for the executor at work, off once finished', () => {
  expect(liveIntervalFor('WAITING_STOP_APPROVAL', true)).toBe(5_000);
  expect(liveIntervalFor('IN_PROGRESS', true)).toBe(30_000);
  expect(liveIntervalFor('IN_PROGRESS', false)).toBe(15_000);
  expect(liveIntervalFor('COMPLETED', false)).toBeNull();
  expect(liveIntervalFor('CANCELLED', true)).toBeNull();
});

test('a waiting job re-reads itself on the interval and when the screen comes back', () => {
  const spy = vi.spyOn(client, 'invalidateQueries');
  renderHook(() => useJobLive(job('WAITING_STOP_APPROVAL'), null, usta), { wrapper });

  vi.advanceTimersByTime(5_000);
  expect(spy).toHaveBeenCalledWith({ queryKey: ['jobs', 'detail', 7] });

  spy.mockClear();
  document.dispatchEvent(new Event('visibilitychange'));
  expect(spy).toHaveBeenCalledTimes(1);
});

test('a completed job does not poll', () => {
  const spy = vi.spyOn(client, 'invalidateQueries');
  renderHook(() => useJobLive(job('COMPLETED'), null, usta), { wrapper });
  vi.advanceTimersByTime(120_000);
  expect(spy).not.toHaveBeenCalled();
});

test('the USTA is told when the Master approves or rejects (no toast on first load)', () => {
  const { rerender } = renderHook(({ s }) => useJobLive(job(s), null, usta), {
    wrapper,
    initialProps: { s: 'WAITING_STOP_APPROVAL' },
  });
  expect(toastSuccess).not.toHaveBeenCalled();

  rerender({ s: 'IN_PROGRESS' });
  expect(toastSuccess).toHaveBeenCalledWith('Master tasdiqladi — keyingi bosqich ochildi');

  rerender({ s: 'WAITING_STOP_APPROVAL' });
  rerender({ s: 'REJECTED' });
  expect(toastError).toHaveBeenCalledTimes(1);
});

test("the Master is told about a new STOP from the USTA, but not about their own decision", () => {
  const checklist = {
    steps: [{ name: 'Germetiklik', status: 'WAITING_APPROVAL', stopApproval: { submittedById: 2 } }],
  } as unknown as JobChecklist;
  const { rerender } = renderHook(({ s }) => useJobLive(job(s), checklist, master), {
    wrapper,
    initialProps: { s: 'IN_PROGRESS' },
  });
  rerender({ s: 'WAITING_STOP_APPROVAL' });
  expect(toastInfo).toHaveBeenCalledWith('Usta STOP yubordi: «Germetiklik» — tasdiqingiz kutilmoqda');

  rerender({ s: 'IN_PROGRESS' }); // the Master's own approval: their own toast already said it
  expect(toastSuccess).not.toHaveBeenCalled();
});
