import { test, expect, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../test/utils';
import { I18nProvider } from '../../i18n/i18n';
import type { UserDetail } from '../../types/auth';

vi.mock('../../api/users.api', () => ({
  fetchUsers: vi.fn(),
  setUserMaster: vi.fn(),
}));
import * as usersApi from '../../api/users.api';
import { MasterTeamCard } from './MasterTeamCard';

const fetchUsers = usersApi.fetchUsers as unknown as ReturnType<typeof vi.fn>;
const setUserMaster = usersApi.setUserMaster as unknown as ReturnType<typeof vi.fn>;

const base: UserDetail = {
  id: 0,
  firstName: 'Test',
  lastName: '',
  phone: '+998901000001',
  region: 'Toshkent',
  role: 'USTA',
  branchId: 1,
  branchName: 'EASY GAS Test',
  masterId: null,
  masterName: null,
  status: 'ACTIVE',
  lastLoginAt: null,
  createdAt: '2026-12-17T08:00:00Z',
};
const master: UserDetail = { ...base, id: 3, lastName: 'Master', role: 'MASTER' };

test('links several USTAs to the master in one save and unlinks the unticked one', async () => {
  fetchUsers.mockResolvedValue({
    users: [
      { ...base, id: 10, lastName: 'Ali', masterId: 3, masterName: 'Test Master' },
      { ...base, id: 11, lastName: 'Vali' },
      { ...base, id: 12, lastName: 'Sobir', masterId: 9, masterName: 'Boshqa Master' },
    ],
    total: 3,
    page: 1,
    limit: 100,
  });
  setUserMaster.mockResolvedValue({});
  renderWithProviders(<I18nProvider><MasterTeamCard master={master} /></I18nProvider>);

  const ali = await screen.findByRole('checkbox', { name: /Test Ali/ });
  expect(ali).toBeChecked();
  expect(screen.getByText('Hozir: Boshqa Master')).toBeInTheDocument();
  const save = screen.getByRole('button', { name: 'Saqlash' });
  expect(save).toBeDisabled();

  await userEvent.click(ali); // unlink
  await userEvent.click(screen.getByRole('checkbox', { name: /Test Vali/ }));
  await userEvent.click(screen.getByRole('checkbox', { name: /Test Sobir/ })); // move from another master
  await userEvent.click(save);

  await waitFor(() => expect(setUserMaster).toHaveBeenCalledTimes(3));
  expect(setUserMaster).toHaveBeenCalledWith(10, null);
  expect(setUserMaster).toHaveBeenCalledWith(11, 3);
  expect(setUserMaster).toHaveBeenCalledWith(12, 3);
});
