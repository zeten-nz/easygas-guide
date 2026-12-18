import { NavLink } from 'react-router-dom';
import { BellRing, Home, ListChecks, PlusCircle, UserRound, Wrench, type LucideIcon } from 'lucide-react';
import { useAuth } from '../../features/auth/auth-context';
import { can } from '../../lib/permissions';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n/i18n';
import type { MessageKey } from '../../i18n/types';
import { usePendingStops } from '../../features/stops/use-pending-stops';

interface Tab {
  to: string;
  labelKey: MessageKey;
  icon: LucideIcon;
  end?: boolean;
  primary?: boolean;
  badge?: number;
}

/**
 * Phone-only bottom tab bar (the usual mobile pattern): the daily destinations
 * stay one thumb-tap away. Role-driven — a technician gets "Mening ishlarim",
 * a supervisor gets "Ishlar"; "Yangi" is the filled main action; Masters get
 * "Tasdiq" with the pending-STOP count. The rest of the menu stays in the drawer.
 */
export function BottomTabs() {
  const { user } = useAuth();
  const t = useT();
  const { count } = usePendingStops();
  if (!user) return null;

  const tabs: Tab[] = [{ to: '/app', labelKey: 'nav.tab.home', icon: Home, end: true }];
  if (can(user, 'checklist.execute')) tabs.push({ to: '/app/my-jobs', labelKey: 'nav.tab.jobs', icon: Wrench });
  else if (can(user, 'jobs.view')) tabs.push({ to: '/app/jobs', labelKey: 'nav.tab.jobs', icon: ListChecks, end: true });
  if (can(user, 'jobs.create')) tabs.push({ to: '/app/jobs/new', labelKey: 'nav.tab.new', icon: PlusCircle, primary: true });
  if (can(user, 'stops.approve')) tabs.push({ to: '/app/approvals', labelKey: 'nav.approvals', icon: BellRing, badge: count });
  tabs.push({ to: '/app/profile', labelKey: 'nav.tab.profile', icon: UserRound });

  return (
    <nav
      aria-label={t('nav.aria')}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-1)] bg-[var(--surface)] pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="mx-auto flex max-w-xl">
        {tabs.map((tab) => (
          <li key={tab.to} className="flex-1">
            <NavLink
              to={tab.to}
              end={tab.end}
              className={({ isActive }) =>
                cn(
                  'relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500/50',
                  tab.primary ? 'text-brand-600' : isActive ? 'text-blue-700' : 'text-[var(--text-3)]',
                )
              }
            >
              {tab.primary ? (
                <span className="flex size-9 items-center justify-center rounded-full bg-brand-500 text-white shadow-sm">
                  <tab.icon className="size-5" aria-hidden />
                </span>
              ) : (
                <tab.icon className="size-[22px]" aria-hidden />
              )}
              <span>{t(tab.labelKey)}</span>
              {!!tab.badge && (
                <span className="absolute right-[calc(50%-22px)] top-1.5 min-w-5 rounded-full bg-brand-500 px-1.5 text-center text-[11px] font-bold leading-5 text-white">
                  {tab.badge}
                </span>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
