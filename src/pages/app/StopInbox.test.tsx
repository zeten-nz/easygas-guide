import { test, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../test/utils';
import { I18nProvider } from '../../i18n/i18n';

const authState: { user: { id: number; permissions: string[] } } = { user: { id: 3, permissions: ['stops.approve'] } };
vi.mock('../../features/auth/auth-context', () => ({ useAuth: () => ({ user: authState.user }) }));
vi.mock('../../api/jobs.api', () => ({
  fetchPendingStops: vi.fn(),
  approveStop: vi.fn(),
  stepPhotoUrl: () => '/x.png',
}));
import * as jobsApi from '../../api/jobs.api';
import { StopInbox } from './StopInbox';

const fetchPendingStops = jobsApi.fetchPendingStops as unknown as ReturnType<typeof vi.fn>;
const approveStop = jobsApi.approveStop as unknown as ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchPendingStops.mockReset();
  approveStop.mockReset();
  authState.user = { id: 3, permissions: ['stops.approve'] };
});

const stop = {
  jobId: 398,
  jobStepId: 25,
  stepName: 'Qabul va diagnostika',
  stepOrder: 1,
  vehicle: { make: 'Chevrolet', model: 'Matiz', plateNumber: '01Z123ZZ' },
  submittedByName: 'Demo Usta',
  submittedAt: new Date().toISOString(),
  attempt: 1,
  measurements: [
    { name: 'Kompressiya farqi', unit: '%', kind: 'NUMBER', value: 14, valueText: null, withinRange: false },
    { name: 'Lyuft bormi?', unit: '', kind: 'BOOLEAN', value: 0, valueText: null, withinRange: true },
  ],
  photoIds: [7, 8],
};

function renderInbox() {
  return renderWithProviders(
    <I18nProvider>
        <StopInbox />
    </I18nProvider>,
  );
}

test('a Master sees waiting STOPs with car, values and photos, and approves from the card', async () => {
  fetchPendingStops.mockResolvedValue({ stops: [stop], total: 1 });
  approveStop.mockResolvedValue({});
  renderInbox();

  expect(await screen.findByText('Tasdiq kutmoqda')).toBeInTheDocument();
  expect(screen.getByText('Chevrolet Matiz')).toBeInTheDocument();
  expect(screen.getByText('01Z123ZZ')).toBeInTheDocument();
  expect(screen.getByText('14 %')).toBeInTheDocument();
  expect(screen.getByText("Yo'q")).toBeInTheDocument();
  expect(screen.getAllByRole('img')).toHaveLength(2);
  expect(screen.getByRole('link', { name: "Ko'rish / rad etish" })).toHaveAttribute('href', '/app/jobs/398');

  await userEvent.click(screen.getByRole('button', { name: 'Tasdiqlash' }));
  const dialogButtons = await screen.findAllByRole('button', { name: 'Tasdiqlash' });
  await userEvent.click(dialogButtons[dialogButtons.length - 1]);
  await waitFor(() => expect(approveStop).toHaveBeenCalledWith(398));
});

test('nothing is shown to users who cannot approve STOPs', async () => {
  authState.user = { id: 2, permissions: ['checklist.execute'] };
  renderInbox();
  await new Promise((r) => setTimeout(r, 20));
  expect(fetchPendingStops).not.toHaveBeenCalled();
  expect(screen.queryByText('Tasdiq kutmoqda')).not.toBeInTheDocument();
});
