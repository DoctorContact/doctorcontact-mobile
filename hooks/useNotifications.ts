import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { AppNotification } from '../types';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth-context';
import {
  dismissSystemNotification,
  dismissAllSystemNotifications,
  updateAppBadgeCount,
} from '../lib/notifications';

export interface NotificationsResponse {
  items: AppNotification[];
  total: number;
  unread: number;
  page: number;
  limit: number;
}

export function useUnreadNotificationCount() {
  const { user } = useAuth();
  return useQuery<number>({
    queryKey: ['notifications', 'unread-count'],
    queryFn: async () => {
      const { data } = await api.get('/notifications/unread-count');
      const count = data?.data?.count ?? 0;
      updateAppBadgeCount(count);
      return count;
    },
    enabled: !!user,
    staleTime: 5000,
  });
}

export function useMyNotifications(enabled = true) {
  const { user } = useAuth();
  return useQuery<NotificationsResponse>({
    queryKey: ['notifications', 'me'],
    queryFn: async () => {
      const { data } = await api.get('/notifications/me');
      return data?.data ?? { items: [], total: 0, unread: 0, page: 1, limit: 20 };
    },
    enabled: enabled && !!user,
    staleTime: 5000,
  });
}

export function useMarkNotificationRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data } = await api.patch(`/notifications/${id}/read`);
      return data?.data?.notification as AppNotification;
    },
    onSuccess: (_, id) => {
      dismissSystemNotification(id);
      // Immediately reflect read status in cache for snappy UI update
      queryClient.setQueryData(['notifications', 'unread-count'], (old: number = 0) => {
        const next = Math.max(0, old - 1);
        updateAppBadgeCount(next);
        return next;
      });
      queryClient.setQueryData(
        ['notifications', 'me'],
        (prev: NotificationsResponse | undefined) => {
          if (!prev) return prev;
          return {
            ...prev,
            unread: Math.max(0, prev.unread - 1),
            items: prev.items.map((item) =>
              item.id === id ? { ...item, isRead: true } : item
            ),
          };
        }
      );
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data } = await api.patch('/notifications/read-all');
      return data;
    },
    onSuccess: () => {
      dismissAllSystemNotifications();
      updateAppBadgeCount(0);
      // Immediately clear all unread badges
      queryClient.setQueryData(['notifications', 'unread-count'], 0);
      queryClient.setQueryData(
        ['notifications', 'me'],
        (prev: NotificationsResponse | undefined) => {
          if (!prev) return prev;
          return {
            ...prev,
            unread: 0,
            items: prev.items.map((item) => ({ ...item, isRead: true })),
          };
        }
      );
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}
