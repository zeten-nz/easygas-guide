import { useQuery } from '@tanstack/react-query';
import { fetchPendingStops } from '../../api/jobs.api';
import { useAuth } from '../auth/auth-context';
import { can } from '../../lib/permissions';

/** Shared, polled (30 s) query for the Master's approval inbox and its badges. */
export function usePendingStops() {
  const { user } = useAuth();
  const enabled = can(user, 'stops.approve');
  const query = useQuery({
    queryKey: ['stops', 'pending'],
    queryFn: fetchPendingStops,
    enabled,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });
  return { enabled, query, count: enabled ? (query.data?.total ?? 0) : 0 };
}
