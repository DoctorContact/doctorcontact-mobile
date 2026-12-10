import React from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Icon, IconName } from './Icon';
import type { AppNotification } from '../types';
import { Colors, Spacing, Radius, Typography, Shadows } from '../theme';

interface NotificationAlertModalProps {
  visible: boolean;
  notification: AppNotification | null;
  onClose: () => void;
  onViewTicket?: (notification: AppNotification) => void;
}

function getStyleForType(type?: string): {
  icon: IconName;
  iconColor: string;
  badgeBg: string;
  badgeColor: string;
  badgeLabel: string;
} {
  switch (type) {
    case 'APPOINTMENT_BOOKED':
      return {
        icon: 'calendar-clock',
        iconColor: '#059669',
        badgeBg: '#ECFDF5',
        badgeColor: '#059669',
        badgeLabel: 'Appointment Confirmed',
      };
    case 'APPOINTMENT_CANCELLED':
      return {
        icon: 'x-circle',
        iconColor: '#DC2626',
        badgeBg: '#FEF2F2',
        badgeColor: '#DC2626',
        badgeLabel: 'Appointment Cancelled',
      };
    case 'QUEUE_UPDATE':
    case 'STATUS_UPDATE':
      return {
        icon: 'activity',
        iconColor: '#2563EB',
        badgeBg: '#EFF6FF',
        badgeColor: '#2563EB',
        badgeLabel: 'Live Queue Update',
      };
    case 'DOCTOR_DELAY':
      return {
        icon: 'clock',
        iconColor: '#D97706',
        badgeBg: '#FFFBEB',
        badgeColor: '#D97706',
        badgeLabel: 'Consultation Delay Alert',
      };
    default:
      return {
        icon: 'bell',
        iconColor: '#0D9488',
        badgeBg: '#F0FDFA',
        badgeColor: '#0D9488',
        badgeLabel: 'Notification Alert',
      };
  }
}

export function NotificationAlertModal({
  visible,
  notification,
  onClose,
  onViewTicket,
}: NotificationAlertModalProps) {
  if (!notification) return null;

  const styleInfo = getStyleForType(notification.type);
  const token = (notification.meta as any)?.token || (notification.meta as any)?.tokenNumber;
  const appointmentId =
    (notification.meta as any)?.appointmentId || (notification as any)?.appointmentId;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.cardContainer} onPress={(e) => e.stopPropagation()}>
          {/* Top Brand Accent Gradient Bar */}
          <LinearGradient
            colors={['#252A67', '#3B4A8F', '#14B8A6']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.accentBar}
          />

          {/* Close button */}
          <TouchableOpacity
            style={styles.closeBtn}
            onPress={onClose}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            activeOpacity={0.7}
          >
            <Icon name="x" size={16} color="#64748B" />
          </TouchableOpacity>

          <View style={styles.body}>
            {/* Glowing Icon Badge */}
            <View style={styles.iconOuterRing}>
              <View style={[styles.iconInnerBox, { backgroundColor: styleInfo.badgeBg }]}>
                <Icon name={styleInfo.icon} size={28} color={styleInfo.iconColor} />
              </View>
            </View>

            {/* Category Pill */}
            <View style={[styles.categoryPill, { backgroundColor: styleInfo.badgeBg }]}>
              <Text style={[styles.categoryPillText, { color: styleInfo.badgeColor }]}>
                {styleInfo.badgeLabel}
              </Text>
            </View>

            {/* Title & Message */}
            <Text style={styles.title}>{notification.title}</Text>
            <Text style={styles.message}>{notification.message}</Text>

            {/* Appointment Preview Token Snippet if present */}
            {token != null && (
              <View style={styles.tokenSnippetBox}>
                <View style={styles.tokenPill}>
                  <Icon name="award" size={13} color="#0D9488" />
                  <Text style={styles.tokenPillText}>TOKEN #{token}</Text>
                </View>
                <Text style={styles.tokenSnippetSub}>
                  Present this token number at clinic reception
                </Text>
              </View>
            )}

            {/* Action Buttons */}
            <View style={styles.buttonCol}>
              {appointmentId ? (
                <TouchableOpacity
                  style={styles.primaryBtnWrapper}
                  onPress={() => onViewTicket && onViewTicket(notification)}
                  activeOpacity={0.88}
                >
                  <LinearGradient
                    colors={['#252A67', '#14B8A6']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.primaryBtn}
                  >
                    <Icon name="award" size={16} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>View Appointment Ticket</Text>
                    <Icon name="chevron-right" size={15} color="#FFFFFF" />
                  </LinearGradient>
                </TouchableOpacity>
              ) : null}

              <TouchableOpacity
                style={styles.dismissBtn}
                onPress={onClose}
                activeOpacity={0.75}
              >
                <Text style={styles.dismissBtnText}>Dismiss</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.four,
  },
  cardContainer: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    overflow: 'hidden',
    ...Shadows.lg,
    position: 'relative',
  },
  accentBar: {
    height: 5,
    alignSelf: 'stretch',
  },
  closeBtn: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  body: {
    paddingHorizontal: Spacing.six,
    paddingTop: Spacing.five,
    paddingBottom: Spacing.six,
    alignItems: 'center',
  },
  iconOuterRing: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#F8FAFC',
    borderWidth: 2,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.three,
  },
  iconInnerBox: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
  },
  categoryPill: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: Radius.full,
    marginBottom: Spacing.two,
  },
  categoryPillText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
    marginBottom: 8,
    lineHeight: 22,
  },
  message: {
    fontSize: 13,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: Spacing.four,
  },
  tokenSnippetBox: {
    width: '100%',
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
    borderRadius: Radius.lg,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
    marginBottom: Spacing.four,
    gap: 4,
  },
  tokenPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  tokenPillText: {
    fontSize: 14,
    fontWeight: '900',
    color: '#0D9488',
    letterSpacing: 0.5,
  },
  tokenSnippetSub: {
    fontSize: 11,
    color: '#64748B',
  },
  buttonCol: {
    width: '100%',
    gap: 10,
  },
  primaryBtnWrapper: {
    width: '100%',
    borderRadius: Radius.lg,
    overflow: 'hidden',
    ...Shadows.sm,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    paddingHorizontal: Spacing.four,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  dismissBtn: {
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dismissBtnText: {
    color: '#64748B',
    fontSize: 13,
    fontWeight: '600',
  },
});
