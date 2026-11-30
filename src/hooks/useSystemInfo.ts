import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/services/apiClient';
import type { SystemInfo } from '@/types/system';

/** The server's release and public address; changes only when the server restarts. */
export function useSystemInfo() {
  return useQuery<SystemInfo>({
    queryKey: ['systemInfo'],
    queryFn: async () => {
      const response = await apiFetch('/api/v1/system/info');
      if (!response.ok) throw new Error('Failed to load server info');
      return response.json();
    },
    staleTime: 10 * 60_000,
  });
}
