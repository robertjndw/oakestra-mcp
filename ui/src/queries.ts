import { addonQueryKey, type AddonClient, useAddonMutation } from '@oakestra/dashboard-sdk';
import { infiniteQueryOptions, queryOptions, useQueryClient } from '@tanstack/react-query';
import { ADDON_ID } from 'virtual:oakestra-addon';

import { type ActivityFilters, buildActivityPath } from './lib/activity-query';
import type { ActivityPage, ServerInfo, Settings } from './lib/types';

export const infoQuery = (client: AddonClient) =>
  queryOptions({
    queryKey: addonQueryKey(ADDON_ID, 'info'),
    queryFn: ({ signal }) => client.get<ServerInfo>('/info', { signal }),
    // Catalog and version only change when the server restarts. writes_enabled can change at
    // runtime, but only through useUpdateSettings, which patches this entry.
    staleTime: Infinity,
  });

export function useUpdateSettings(client: AddonClient) {
  const queryClient = useQueryClient();
  const key = infoQuery(client).queryKey;
  return useAddonMutation({
    mutationFn: (next: Settings) => client.put<Settings>('/settings', { body: next }),
    // The write mode form shows the failure itself.
    errorMessage: false,
    success: (saved) => (saved.writes_enabled ? 'Write mode enabled' : 'Write mode disabled'),
    onSuccess: (saved) => {
      queryClient.setQueryData(key, (old) => (old ? { ...old, ...saved } : old));
    },
  });
}

export const ACTIVITY_REFETCH_MS = 10_000;

export const activityQuery = (client: AddonClient, filters: ActivityFilters) =>
  infiniteQueryOptions({
    queryKey: addonQueryKey(ADDON_ID, 'activity', filters),
    queryFn: ({ signal, pageParam }) =>
      client.get<ActivityPage>(buildActivityPath(filters, pageParam), { signal }),
    initialPageParam: null as number | null,
    getNextPageParam: (last) => last.next_before,
    refetchInterval: ACTIVITY_REFETCH_MS,
  });
