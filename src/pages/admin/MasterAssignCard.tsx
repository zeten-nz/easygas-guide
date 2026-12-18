import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { UsersRound } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Select } from '../../components/ui/Select';
import * as usersApi from '../../api/users.api';
import { getApiError } from '../../api/client';
import { useT } from '../../i18n/i18n';
import { localizeApiError } from '../../i18n/api-errors';
import type { UserDetail } from '../../types/auth';

/**
 * Team structure: RAHBAR/ADMIN link an USTA to the MASTER who supervises them.
 * The technician never chooses their own master; once linked, only that MASTER
 * may decide the USTA's STOP checkpoints (enforced on the server).
 */
export function MasterAssignCard({ user }: { user: UserDetail }) {
  const t = useT();
  const queryClient = useQueryClient();
  const [value, setValue] = useState<string>(user.masterId ? String(user.masterId) : '');

  const masters = useQuery({
    queryKey: ['admin', 'users', 'masters', user.branchId],
    queryFn: () =>
      usersApi.fetchUsers({ role: 'MASTER', status: 'ACTIVE', branchId: user.branchId ?? undefined, limit: 100 }),
    enabled: user.branchId !== null,
  });

  const save = useMutation({
    mutationFn: () => usersApi.setUserMaster(user.id, value ? Number(value) : null),
    onSuccess: () => {
      toast.success(t('au.master.saved'));
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
    onError: (err) => toast.error(localizeApiError(getApiError(err).code, t)),
  });

  const changed = value !== (user.masterId ? String(user.masterId) : '');

  return (
    <div className="mt-4 rounded-2xl border border-[var(--border-1)] bg-[var(--surface)] p-4">
      <div className="flex items-center gap-2 font-semibold text-[var(--text-1)]">
        <UsersRound className="size-5 text-blue-700" />
        {t('au.master.title')}
      </div>
      <p className="mt-1 text-sm text-[var(--text-2)]">{t('au.master.hint')}</p>
      {user.branchId === null ? (
        <p className="mt-3 text-sm text-[var(--text-2)]">{t('au.master.noBranch')}</p>
      ) : (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
          <Select
            label={t('au.master.label')}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            disabled={masters.isLoading}
          >
            <option value="">{t('au.master.none')}</option>
            {(masters.data?.users ?? []).map((m) => (
              <option key={m.id} value={m.id}>
                {m.firstName} {m.lastName}
              </option>
            ))}
          </Select>
          <Button size="md" disabled={!changed} loading={save.isPending} onClick={() => save.mutate()}>
            {t('common.save')}
          </Button>
        </div>
      )}
    </div>
  );
}
