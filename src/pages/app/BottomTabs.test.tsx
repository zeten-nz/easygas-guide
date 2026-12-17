import { test, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '../../test/utils';
import { I18nProvider } from '../../i18n/i18n';

const authState: { user: { id: number; permissions: string[] } } = { user: { id: 1, permissions: [] } };
vi.mock('../../features/auth/auth-context', () => ({ useAuth: () => ({ user: authState.user }) }));
vi.mock('../../api/jobs.api', () => ({ fetchPendingStops: vi.fn().mockResolvedValue({ stops: [{}, {}], total: 2 }) }));
import { BottomTabs } from './BottomTabs';

function renderTabs() {
  return renderWithProviders(
    <I18nProvider>
        <BottomTabs />
    </I18nProvider>,
  );
}

test('a technician gets Bosh / Ishlar / Yangi / Profil — no approvals tab', () => {
  authState.user = { id: 1, permissions: ['jobs.view', 'jobs.create', 'checklist.execute'] };
  renderTabs();
  const labels = screen.getAllByRole('link').map((a) => a.textContent);
  expect(labels).toEqual(['Bosh', 'Ishlar', 'Yangi', 'Profil']);
  expect(screen.getByRole('link', { name: 'Ishlar' })).toHaveAttribute('href', '/app/my-jobs');
});

test('a Master gets the approvals tab with the pending count', async () => {
  authState.user = { id: 3, permissions: ['jobs.view', 'jobs.create', 'checklist.execute', 'stops.approve'] };
  renderTabs();
  expect(await screen.findByText('2')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Tasdiqlar/ })).toHaveAttribute('href', '/app/approvals');
});
