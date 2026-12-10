import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';

export interface SpecializationItem {
  id: string;
  name: string;
  isActive?: boolean;
}

export function useSpecializations() {
  return useQuery<SpecializationItem[]>({
    queryKey: ['public', 'specializations'],
    queryFn: async () => {
      try {
        const res = await api.get('/specializations');
        const list = res.data?.data?.specializations ?? res.data?.data ?? [];
        if (!Array.isArray(list)) return [];
        return list.filter((s: SpecializationItem) => s?.isActive !== false && Boolean(s?.name));
      } catch {
        return [];
      }
    },
    staleTime: 5 * 60 * 1000,
  });
}
