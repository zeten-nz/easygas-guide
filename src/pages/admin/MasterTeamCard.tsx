import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { UsersRound } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import * as usersApi from '../../api/users.api';
import { getApiError } from '../../api/client';
import { useT } from '../../i18n/i18n';
import { localizeApiError } from '../../i18n/api-errors';
import type { UserDetail } from '../../types/auth';

/**
 * On a MASTER's page: tick the branch's USTAs who belong to this master's team and
 * save them in one go (each change is the same audited per-user link the USTA card
 * makes, so the server rules and audit trail are identical).
 */
export function MasterTeamCard({ master }: { master: UserDetail }) {
  const t = useT();
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState<Set<number> | null>(null);

  const ustas = useQuery({
    queryKey: ['admin', 'users', 'ustas', master.branchId],
    queryFn: () => usersApi.fetchUsers({ role: 'USTA', status: 'ACTIVE', branchId: master.branchId ?? undefined, limit: 100 }),
    enabled: master.branchId !== null,
  });
  const list = ustas.data?.users ?? [];
  const initial = new Set(list.filter((u) => u.masterId === master.id).map((u) => u.id));
  const selected = picked ?? initial;

  const changes = list.filter((u) => selected.has(u.id) !== initial.has(u.id));

  const save = useMutation({
    mutationFn: async () => {
      // Sequential so a failure stops at a clear point; each call is audited.
      for (const u of changes) await usersApi.setUserMaster(u.id, selected.has(u.id) ? master.id : null);
    },
    onSuccess: () => {
      toast.success(t('au.team.saved', { count: changes.length }));
      setPicked(null);
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
    onError: (err) => {
      toast.error(localizeApiError(getApiError(err).code, t));
      setPicked(null);
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
  });

  const toggle = (id: number) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setPicked(next);
  };

  return (
    <div className="mt-4 rounded-2xl border border-[var(--border-1)] bg-[var(--surface)] p-4">
      <div className="flex items-center gap-2 font-semibold text-[var(--text-1)]">
        <UsersRound className="size-5 text-blue-700" />
        {t('au.team.title')}
      </div>
      <p className="mt-1 text-sm text-[var(--text-2)]">{t('au.team.hint')}</p>
      {master.branchId === null ? (
        <p className="mt-3 text-sm text-[var(--text-2)]">{t('au.master.noBranch')}</p>
      ) : ustas.isLoading ? (
        <p className="mt-3 text-sm text-[var(--text-3)]">{t('common.loading')}</p>
      ) : list.length === 0 ? (
        <p className="mt-3 text-sm text-[var(--text-2)]">{t('au.team.empty')}</p>
      ) : (
        <>
          <ul className="mt-3 divide-y divide-[var(--border-1)] rounded-xl border border-[var(--border-1)]">
            {list.map((u) => (
              <li key={u.id}>
                <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2">
                  <input
                    type="checkbox"
                    className="size-5 accent-blue-700"
                    checked={selected.has(u.id)}
                    onChange={() => toggle(u.id)}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-[var(--text-1)]">
                      {u.firstName} {u.lastName}
                    </span>
                    {u.masterId !== null && u.masterId !== undefined && u.masterId !== master.id && (
                      <span className="block text-xs text-amber-700">{t('au.team.otherMaster', { name: u.masterName ?? '' })}</span>
                    )}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-center justify-between gap-3">
            <span className="text-sm text-[var(--text-2)]">{t('au.team.count', { count: selected.size })}</span>
            <Button size="md" disabled={changes.length === 0} loading={save.isPending} onClick={() => save.mutate()}>
              {t('common.save')}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
