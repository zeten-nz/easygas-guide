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
import { MasterAssignCard } from './MasterAssignCard';

const fetchUsers = usersApi.fetchUsers as unknown as ReturnType<typeof vi.fn>;
const setUserMaster = usersApi.setUserMaster as unknown as ReturnType<typeof vi.fn>;

const usta: UserDetail = {
  id: 2,
  firstName: 'Test',
  lastName: 'Usta',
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

test('lists the branch MASTERs and links the chosen one to the USTA', async () => {
  fetchUsers.mockResolvedValue({
    users: [{ ...usta, id: 3, lastName: 'Master', role: 'MASTER' }],
    total: 1,
    page: 1,
    limit: 100,
  });
  setUserMaster.mockResolvedValue({ ...usta, masterId: 3, masterName: 'Test Master' });
  renderWithProviders(
    <I18nProvider>
      <MasterAssignCard user={usta} />
    </I18nProvider>,
  );

  await waitFor(() =>
    expect(fetchUsers).toHaveBeenCalledWith({ role: 'MASTER', status: 'ACTIVE', branchId: 1, limit: 100 }),
  );
  const save = screen.getByRole('button', { name: 'Saqlash' });
  expect(save).toBeDisabled();

  await userEvent.selectOptions(await screen.findByLabelText('Master'), await screen.findByRole('option', { name: 'Test Master' }));
  expect(save).toBeEnabled();
  await userEvent.click(save);
  await waitFor(() => expect(setUserMaster).toHaveBeenCalledWith(2, 3));
});
