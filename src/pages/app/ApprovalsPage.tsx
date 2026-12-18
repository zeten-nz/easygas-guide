import { useT } from '../../i18n/i18n';
import { StopInbox } from './StopInbox';

/** /app/approvals — the Master's STOP approval inbox on its own page (menu + bottom tab). */
export function ApprovalsPage() {
  const t = useT();
  return (
    <div>
      <h1 className="text-2xl font-bold text-[var(--text-1)]">{t('nav.approvals')}</h1>
      <StopInbox showEmpty />
    </div>
  );
}
