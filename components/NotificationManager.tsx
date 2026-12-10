import React, { useEffect, useRef, useCallback } from 'react';
import { Platform, Linking } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { useRouter, useRootNavigationState } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../lib/auth-context';
import { useAppointmentRealtime } from '../hooks/useAppointmentRealtime';
import {
  initNotifications,
  registerForPushNotificationsAsync,
  syncPushTokenToBackend,
  registerBackgroundNotificationTask,
  dismissSystemNotification,
} from '../lib/notifications';
import { api } from '../lib/api';

/**
 * Global Notification Manager
 * Handles:
 * 1. Native status bar notification channel configuration & permissions
 * 2. Push token registration & secure backend synchronization
 * 3. Realtime Socket.IO notification reception (in-app updates without duplicates)
 * 4. Reliable notification tap handling across terminated, background, and foreground states
 */
export function NotificationManager() {
  const router = useRouter();
  const rootNavState = useRootNavigationState();
  const queryClient = useQueryClient();
  const { user, isAuthenticated, loading: isAuthLoading } = useAuth();

  const isNavigationReady = !!rootNavState?.key;
  const processedResponsesRef = useRef<Set<string>>(new Set());
  const pendingActionRef = useRef<(() => Promise<void>) | null>(null);

  // Maintain active socket connection globally for logged-in user
  useAppointmentRealtime();

  // Helper to execute role-appropriate navigation for tapped notification
  const executeNavigationForPayload = useCallback(
    async (data: Record<string, any>, meta: Record<string, any>) => {
      const type = String(data.type || data.kind || meta.kind || '').toUpperCase();
      const rawNotificationId = data.notificationId;
      const appointmentId = meta.appointmentId || data.appointmentId;
      const rawAnnouncementId =
        meta.announcementId ||
        data.announcementId ||
        (typeof rawNotificationId === 'string' && rawNotificationId.startsWith('announcement_')
          ? rawNotificationId.replace('announcement_', '')
          : undefined);

      const isAnnouncement =
        type === 'ANNOUNCEMENT' ||
        meta.kind === 'ANNOUNCEMENT' ||
        meta.kind === 'CLINIC_ANNOUNCEMENT' ||
        !!rawAnnouncementId;

      // 1. ANNOUNCEMENT NOTIFICATIONS
      if (isAnnouncement) {
        const annId = rawAnnouncementId ? String(rawAnnouncementId) : undefined;
        if (annId) {
          dismissSystemNotification(`announcement_${annId}`);
          try {
            const stored = await SecureStore.getItemAsync('dewasi_viewed_announcements_v1');
            const list: string[] = stored ? JSON.parse(stored) : [];
            if (!list.includes(annId)) {
              list.push(annId);
              await SecureStore.setItemAsync('dewasi_viewed_announcements_v1', JSON.stringify(list));
            }
          } catch {}
          queryClient.invalidateQueries({ queryKey: ['announcements'] });
        }

        if (meta?.link && typeof meta.link === 'string' && meta.link.startsWith('http')) {
          Linking.openURL(meta.link).catch(() => {});
        }

        router.navigate({
          pathname: '/(main)',
          params: {
            openAnnouncements: 'true',
            ...(annId ? { announcementId: annId } : {}),
          },
        } as any);
        return;
      }

      // 2. APPOINTMENT NOTIFICATIONS
      if (appointmentId) {
        const aptId = String(appointmentId);
        dismissSystemNotification(aptId);

        const role = user?.role;
        if (role === 'DOCTOR') {
          router.push('/(doctor)/queue' as any);
        } else if (role === 'CLINIC') {
          router.push('/(clinic)/appointments' as any);
        } else if (role === 'RECEPTIONIST') {
          router.push('/(receptionist)/queue' as any);
        } else if (role === 'ADMIN') {
          router.push('/(admin)' as any);
        } else if (role === 'SUPER_ADMIN') {
          router.push('/(superAdmin)' as any);
        } else {
          // Patient or guest: direct appointment detail / ticket screen
          router.push({
            pathname: '/appointment/[id]' as any,
            params: { id: aptId },
          });
        }
        return;
      }

      // 3. GENERAL NOTIFICATIONS FALLBACK
      const role = user?.role;
      if (role === 'DOCTOR') {
        router.push('/(doctor)/notifications' as any);
      } else if (role === 'CLINIC') {
        router.push('/(clinic)/notifications' as any);
      } else if (role === 'PATIENT') {
        router.push('/(patient)' as any);
      } else if (role === 'RECEPTIONIST') {
        router.push('/(receptionist)' as any);
      } else if (role === 'ADMIN') {
        router.push('/(admin)' as any);
      } else if (role === 'SUPER_ADMIN') {
        router.push('/(superAdmin)' as any);
      } else {
        router.navigate('/(main)' as any);
      }
    },
    [router, user, queryClient]
  );

  // Central handler for notification tap responses
  const handleNotificationResponse = useCallback(
    async (response: Notifications.NotificationResponse) => {
      try {
        const req = response.notification.request;
        const responseId =
          req.identifier ||
          `${response.notification.date}_${JSON.stringify(req.content.data || {})}`;

        // Deduplicate: avoid processing the exact same response twice
        if (processedResponsesRef.current.has(responseId)) {
          return;
        }
        processedResponsesRef.current.add(responseId);

        const content = req.content;
        const data = (content.data || {}) as Record<string, any>;
        const meta = (data.meta || {}) as Record<string, any>;
        const rawNotificationId = data.notificationId || (req.identifier !== 'default' ? req.identifier : undefined);

        // 1. Dismiss notification from Android notification shade
        if (rawNotificationId && typeof rawNotificationId === 'string') {
          await dismissSystemNotification(rawNotificationId);
          if (!rawNotificationId.startsWith('announcement_')) {
            // Mark user notification as read on backend
            api.patch(`/notifications/${rawNotificationId}/read`).catch(() => {});
            queryClient.setQueryData(
              ['notifications', 'unread-count'],
              (old: number = 0) => Math.max(0, old - 1)
            );
            queryClient.invalidateQueries({ queryKey: ['notifications'] });
          }
        }

        // 2. Prepare navigation action
        const navigationAction = async () => {
          await executeNavigationForPayload(data, meta);
        };

        // If navigation is ready and auth loading is done, execute immediately;
        // otherwise queue until navigation container is mounted
        if (isNavigationReady && !isAuthLoading) {
          await navigationAction();
        } else {
          pendingActionRef.current = navigationAction;
        }
      } catch (err) {
        if (__DEV__) {
          console.warn('[NotificationManager] Error handling notification tap:', err);
        }
      }
    },
    [isNavigationReady, isAuthLoading, executeNavigationForPayload, queryClient]
  );

  // Process queued navigation as soon as navigation container is mounted
  useEffect(() => {
    if (isNavigationReady && !isAuthLoading && pendingActionRef.current) {
      const action = pendingActionRef.current;
      pendingActionRef.current = null;
      action().catch((err) => {
        if (__DEV__) {
          console.warn('[NotificationManager] Queued notification navigation failed:', err);
        }
      });
    }
  }, [isNavigationReady, isAuthLoading]);

  // Setup notification channel, permissions & listeners
  useEffect(() => {
    if (Platform.OS === 'web') return;

    // 1. Initialize channel & push registration
    initNotifications().then((granted) => {
      if (granted) {
        registerForPushNotificationsAsync();
        registerBackgroundNotificationTask();
      }
    });

    // 2. Handle cold launch from terminated app state
    Notifications.getLastNotificationResponseAsync()
      .then((coldResponse) => {
        if (coldResponse) {
          handleNotificationResponse(coldResponse);
        }
      })
      .catch(() => {});

    // 3. Handle warm tap responses (background or foreground)
    const responseSubscription =
      Notifications.addNotificationResponseReceivedListener(handleNotificationResponse);

    return () => {
      responseSubscription.remove();
    };
  }, [handleNotificationResponse]);

  // Synchronize push token with backend whenever user authentication changes
  useEffect(() => {
    if (isAuthenticated && user?.id) {
      syncPushTokenToBackend();
    }
  }, [isAuthenticated, user?.id]);

  return null;
}
