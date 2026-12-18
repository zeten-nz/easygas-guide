import { test, expect, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '../../test/utils';
import { I18nProvider } from '../../i18n/i18n';

vi.mock('../../api/users.api', () => ({ fetchOwnProfile: vi.fn() }));
vi.mock('../../features/auth/auth-context', () => ({ useAuth: () => ({ logout: vi.fn() }) }));
import { fetchOwnProfile } from '../../api/users.api';
import { ProfilePage } from './ProfilePage';

const mock = fetchOwnProfile as unknown as ReturnType<typeof vi.fn>;
beforeEach(() => mock.mockReset());

const profile = {
  id: 5,
  firstName: 'Jasur',
  lastName: 'Karimov',
  phone: '+998901234567',
  region: 'Toshkent shahri',
  role: 'ADMIN' as const,
  branchId: null,
  branchName: null,
  status: 'ACTIVE' as const,
  lastLoginAt: null,
  createdAt: '2026-01-15T00:00:00.000Z',
};

test('shows the own-profile identity, a truthful no-branch state, and a password-change path', async () => {
  mock.mockResolvedValue(profile);
  renderWithProviders(<I18nProvider><ProfilePage /></I18nProvider>);
  expect(await screen.findByText('Jasur Karimov')).toBeInTheDocument();
  expect(screen.getByText('+998 90 123 45 67')).toBeInTheDocument();
  expect(screen.getByText('Filial biriktirilmagan')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /parolni o'zgartirish/i })).toBeInTheDocument();
});

test('shows an error state when the profile cannot be loaded', async () => {
  mock.mockRejectedValueOnce(new Error('offline'));
  renderWithProviders(<I18nProvider><ProfilePage /></I18nProvider>);
  expect(await screen.findByText(/Kutilmagan xatolik|offline/i)).toBeInTheDocument();
  expect(screen.queryByText('Jasur Karimov')).not.toBeInTheDocument();
});

test('an USTA sees which Master supervises their STOPs', async () => {
  mock.mockResolvedValue({ ...profile, role: 'USTA', branchId: 1, branchName: 'EASY GAS Test', masterId: 3, masterName: 'Test Master' });
  renderWithProviders(<I18nProvider><ProfilePage /></I18nProvider>);
  expect(await screen.findByText('Biriktirilgan Master')).toBeInTheDocument();
  expect(screen.getByText('Test Master')).toBeInTheDocument();
});
