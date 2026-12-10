import React from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  Pressable,
  Image,
  StyleSheet,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Icon, type IconName } from './Icon';
import { Radius, Shadows, Spacing } from '../theme';

export type BrandedAlertVariant =
  | 'login-required'
  | 'coming-soon'
  | 'info'
  | 'warning'
  | 'error'
  | 'logout';

export interface BrandedAlertModalProps {
  visible: boolean;
  variant?: BrandedAlertVariant;
  title: string;
  message: string;
  badgeLabel?: string;
  icon?: IconName;
  highlights?: string[];
  primaryLabel?: string;
  secondaryLabel?: string;
  onPrimary?: () => void;
  onSecondary?: () => void;
  onClose: () => void;
}

interface VariantPreset {
  topGradient: [string, string, string];
  headerGradient: [string, string];
  primaryGradient: [string, string];
  icon: IconName;
  iconColor: string;
  iconBg: string;
  iconBorder: string;
  badgeBg: string;
  badgeBorder: string;
  badgeColor: string;
  badgeIcon: IconName;
  defaultBadge: string;
  defaultPrimaryIcon?: IconName;
}

const PRESETS: Record<BrandedAlertVariant, VariantPreset> = {
  'login-required': {
    topGradient: ['#1B3A8C', '#1C63E7', '#14B8A6'],
    headerGradient: ['#EFF6FF', '#F0FDFA'],
    primaryGradient: ['#1B3A8C', '#14B8A6'],
    icon: 'calendar-clock',
    iconColor: '#1B3A8C',
    iconBg: '#DBEAFE',
    iconBorder: '#BFDBFE',
    badgeBg: '#EFF6FF',
    badgeBorder: '#BFDBFE',
    badgeColor: '#1D4ED8',
    badgeIcon: 'shield-check',
    defaultBadge: 'PATIENT ACCESS REQUIRED',
    defaultPrimaryIcon: 'log-in',
  },
  'coming-soon': {
    topGradient: ['#252A67', '#14B8A6', '#16A34A'],
    headerGradient: ['#EEF2FF', '#ECFDF5'],
    primaryGradient: ['#252A67', '#0D9488'],
    icon: 'building',
    iconColor: '#0D9488',
    iconBg: '#CCFBF1',
    iconBorder: '#99F6E4',
    badgeBg: '#FEF3C7',
    badgeBorder: '#FDE68A',
    badgeColor: '#B45309',
    badgeIcon: 'clock',
    defaultBadge: 'IN DEVELOPMENT • COMING SOON',
    defaultPrimaryIcon: 'check-circle',
  },
  info: {
    topGradient: ['#1B3A8C', '#3B82F6', '#14B8A6'],
    headerGradient: ['#EFF6FF', '#F0FDFA'],
    primaryGradient: ['#1B3A8C', '#14B8A6'],
    icon: 'info',
    iconColor: '#1C63E7',
    iconBg: '#DBEAFE',
    iconBorder: '#BFDBFE',
    badgeBg: '#EFF6FF',
    badgeBorder: '#BFDBFE',
    badgeColor: '#1D4ED8',
    badgeIcon: 'sparkles',
    defaultBadge: 'DOCTOR CONTACT NOTICE',
  },
  warning: {
    topGradient: ['#D97706', '#F59E0B', '#14B8A6'],
    headerGradient: ['#FFFBEB', '#FEF3C7'],
    primaryGradient: ['#D97706', '#EA580C'],
    icon: 'alert-triangle',
    iconColor: '#D97706',
    iconBg: '#FEF3C7',
    iconBorder: '#FDE68A',
    badgeBg: '#FFFBEB',
    badgeBorder: '#FDE68A',
    badgeColor: '#B45309',
    badgeIcon: 'alert-circle',
    defaultBadge: 'ATTENTION REQUIRED',
  },
  error: {
    topGradient: ['#DC2626', '#EF4444', '#F97316'],
    headerGradient: ['#FEF2F2', '#FFF7ED'],
    primaryGradient: ['#DC2626', '#B91C1C'],
    icon: 'alert-circle',
    iconColor: '#DC2626',
    iconBg: '#FEE2E2',
    iconBorder: '#FECACA',
    badgeBg: '#FEF2F2',
    badgeBorder: '#FECACA',
    badgeColor: '#B91C1C',
    badgeIcon: 'alert-triangle',
    defaultBadge: 'ACTION UNABLE TO COMPLETE',
  },
  logout: {
    topGradient: ['#1B3A8C', '#DC2626', '#EF4444'],
    headerGradient: ['#F8FAFC', '#FEF2F2'],
    primaryGradient: ['#DC2626', '#B91C1C'],
    icon: 'log-out',
    iconColor: '#DC2626',
    iconBg: '#FEE2E2',
    iconBorder: '#FECACA',
    badgeBg: '#FEF2F2',
    badgeBorder: '#FECACA',
    badgeColor: '#B91C1C',
    badgeIcon: 'shield',
    defaultBadge: 'ACCOUNT SESSION',
    defaultPrimaryIcon: 'log-out',
  },
};

export function BrandedAlertModal({
  visible,
  variant = 'info',
  title,
  message,
  badgeLabel,
  icon,
  highlights,
  primaryLabel = 'OK',
  secondaryLabel,
  onPrimary,
  onSecondary,
  onClose,
}: BrandedAlertModalProps) {
  const preset = PRESETS[variant];
  const activeIcon = icon ?? preset.icon;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.card} onPress={(e) => e.stopPropagation()}>
          {/* Top Multi-Stop Brand Gradient Accent Bar */}
          <LinearGradient
            colors={preset.topGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.accentBar}
          />

          {/* Soft Website-Themed Header Zone */}
          <LinearGradient
            colors={preset.headerGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.headerZone}
          >
            {/* Close Button */}
            <View style={styles.topMetaRow}>
              <TouchableOpacity
                style={styles.closeBtn}
                onPress={onClose}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                activeOpacity={0.75}
                accessibilityLabel="Close dialog"
              >
                <Icon name="x" size={16} color="#475569" />
              </TouchableOpacity>
            </View>

            {/* Double-Ringed Icon Emblem */}
            <View style={[styles.iconOuterRing, { borderColor: preset.iconBorder }]}>
              <View style={[styles.iconInnerBox, { backgroundColor: preset.iconBg }]}>
                <Icon name={activeIcon} size={28} color={preset.iconColor} />
              </View>
            </View>

            {/* Status / Category Pill */}
            <View
              style={[
                styles.badgePill,
                {
                  backgroundColor: preset.badgeBg,
                  borderColor: preset.badgeBorder,
                },
              ]}
            >
              <Icon name={preset.badgeIcon} size={11} color={preset.badgeColor} />
              <Text style={[styles.badgeText, { color: preset.badgeColor }]}>
                {badgeLabel || preset.defaultBadge}
              </Text>
            </View>
          </LinearGradient>

          {/* Crisp White Content Body */}
          <View style={styles.body}>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.message}>{message}</Text>


            {/* Action Buttons */}
            <View style={styles.actionsCol}>
              <TouchableOpacity
                style={styles.primaryBtnWrap}
                onPress={onPrimary ?? onClose}
                activeOpacity={0.88}
              >
                <LinearGradient
                  colors={preset.primaryGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.primaryBtn}
                >
                  {preset.defaultPrimaryIcon && (
                    <Icon name={preset.defaultPrimaryIcon} size={16} color="#FFFFFF" />
                  )}
                  <Text style={styles.primaryBtnText}>{primaryLabel}</Text>
                  <Icon name="arrow-right" size={15} color="#FFFFFF" />
                </LinearGradient>
              </TouchableOpacity>

              {secondaryLabel ? (
                <TouchableOpacity
                  style={styles.secondaryBtn}
                  onPress={onSecondary ?? onClose}
                  activeOpacity={0.78}
                >
                  <Text style={styles.secondaryBtnText}>{secondaryLabel}</Text>
                </TouchableOpacity>
              ) : null}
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
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.four,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...Shadows.lg,
  },
  accentBar: {
    height: 5,
    alignSelf: 'stretch',
  },
  headerZone: {
    paddingHorizontal: Spacing.five,
    paddingTop: 14,
    paddingBottom: 16,
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  topMetaRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  brandChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  brandMiniIcon: {
    width: 16,
    height: 16,
  },
  brandChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1B3A8C',
    letterSpacing: 0.2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconOuterRing: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
    ...Shadows.sm,
  },
  iconInnerBox: {
    width: 54,
    height: 54,
    borderRadius: 27,
    justifyContent: 'center',
    alignItems: 'center',
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  body: {
    paddingHorizontal: Spacing.five,
    paddingTop: Spacing.five,
    paddingBottom: Spacing.five,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 8,
  },
  message: {
    fontSize: 13.5,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: Spacing.four,
  },
  highlightsBox: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: Radius.lg,
    paddingVertical: 10,
    paddingHorizontal: 10,
    marginBottom: Spacing.four,
  },
  highlightChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: Radius.full,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  highlightDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  highlightText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1E293B',
  },
  actionsCol: {
    width: '100%',
    gap: 9,
  },
  primaryBtnWrap: {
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
    paddingVertical: 13.5,
    paddingHorizontal: Spacing.four,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  secondaryBtn: {
    width: '100%',
    paddingVertical: 11,
    borderRadius: Radius.lg,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    color: '#475569',
    fontSize: 13.5,
    fontWeight: '700',
  },
});
