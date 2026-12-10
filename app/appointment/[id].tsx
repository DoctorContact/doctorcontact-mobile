import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  StyleSheet,
  ActivityIndicator,
  Platform,
  Alert,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useMyAppointments, useAppointmentDetails, useCancelAppointment } from '../../hooks/usePatient';
import { useAppointmentRealtime } from '../../hooks/useAppointmentRealtime';
import { formatDoctorName } from '../../lib/formatters';
import { getDoctorSpecialty } from '../../lib/doctor-specialty';
import { getSocket } from '../../lib/socket';
import {
  GradientCard,
  StatusBadge,
  LiveQueueTracker,
  Icon,
} from '../../components';
import { CancelAppointmentModal } from '../../components/CancelAppointmentModal';
import { Colors, Spacing, Radius, Typography, Shadows } from '../../theme';
import type { Appointment } from '../../types';

function getInitials(name: string) {
  return name
    .replace(/^dr\.?\s*/i, '')
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export default function AppointmentTicketScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; appointmentId?: string }>();

  // Normalize ID parameter across array, string, and query param shapes
  const candidateId = params.id || params.appointmentId;
  const rawId = Array.isArray(candidateId) ? candidateId[0] : candidateId;
  const targetId = rawId ? decodeURIComponent(String(rawId)).trim() : '';

  // Cancel Appointment state
  const [cancelModalVisible, setCancelModalVisible] = useState(false);
  const cancelMutation = useCancelAppointment();

  // Realtime Socket Listener
  const { isConnected } = useAppointmentRealtime();

  // 1. My Appointments general list query
  const {
    data: appointments,
    isLoading: isListLoading,
    refetch: refetchList,
  } = useMyAppointments();

  // 2. Direct single appointment query (checks cache -> /appointments/me -> /appointments/:id/live)
  const {
    data: directAppointment,
    isLoading: isDirectLoading,
    isRefetching,
    refetch: refetchDirect,
  } = useAppointmentDetails(targetId);

  // Resolved appointment from direct query or list cache
  const appointment =
    directAppointment ||
    appointments?.find(
      (a) => String(a.id).trim().toLowerCase() === targetId.toLowerCase()
    ) ||
    null;

  // Real-time socket room subscription for this specific appointment token & queue updates
  useEffect(() => {
    if (!targetId) return;
    let socketInstance: any = null;

    getSocket()
      .then((socket) => {
        socketInstance = socket;
        socket.emit('joinAppointment', targetId);
        socket.on('appointmentNotification', () => {
          refetchDirect();
          refetchList();
        });
      })
      .catch(() => {});

    return () => {
      if (socketInstance) {
        socketInstance.emit('leaveAppointment', targetId);
        socketInstance.off('appointmentNotification');
      }
    };
  }, [targetId, refetchDirect, refetchList]);

  const handleRefresh = async () => {
    await Promise.all([refetchList(), refetchDirect()]);
  };

  const handleConfirmCancel = async (reason?: string) => {
    if (!appointment) return;
    try {
      await cancelMutation.mutateAsync({
        appointmentId: appointment.id,
        reason,
      });
      setCancelModalVisible(false);
      refetchDirect();
      refetchList();
      Alert.alert('Appointment Cancelled', 'Your appointment has been successfully cancelled.');
    } catch (err: any) {
      Alert.alert('Cancellation Error', err?.response?.data?.message || 'Failed to cancel appointment.');
    }
  };

  const formattedDate = appointment?.date
    ? new Date(appointment.date).toLocaleDateString(undefined, {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : '—';

  const sessionSchedule =
    (appointment as any)?.session || (appointment?.queue as any)?.schedule || null;

  const sessionTime =
    sessionSchedule?.startTime && sessionSchedule?.endTime
      ? `${sessionSchedule.startTime} – ${sessionSchedule.endTime}`
      : sessionSchedule?.startTime
      ? `${sessionSchedule.startTime}`
      : appointment?.date
      ? new Date(appointment.date).toLocaleTimeString(undefined, {
          hour: '2-digit',
          minute: '2-digit',
        })
      : 'Consultation Hours';

  const doctorName = formatDoctorName(
    appointment?.doctor?.user?.name || (appointment as any)?.doctorName || 'Doctor'
  );
  const docSpecialty =
    (appointment?.doctor as any)?.specialization ||
    (appointment as any)?.specialization ||
    getDoctorSpecialty(appointment?.doctor);
  const clinicName =
    appointment?.clinic?.clinicName || (appointment as any)?.clinicName || 'Clinic Partner';
  const clinicAddress =
    (appointment?.clinic as any)?.address ||
    (appointment?.clinic as any)?.city ||
    (appointment as any)?.clinicAddress ||
    'Healthcare Partner Clinic';

  const patientName =
    (appointment as any)?.patient?.name ||
    (appointment as any)?.patient?.user?.name ||
    (appointment as any)?.patientName ||
    'Registered Patient';

  const tokenNumber = appointment?.token != null ? appointment.token : '—';
  const canCancel = appointment?.status === 'WAITING';
  const isLoading = (isListLoading || isDirectLoading) && !appointment;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      {/* Screen Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
          activeOpacity={0.8}
        >
          <Icon name="arrow-left" size={20} color={Colors.light.ink900} />
        </TouchableOpacity>

        <View style={styles.headerTitles}>
          <Text style={styles.headerTitle}>Appointment Ticket</Text>
          <Text style={styles.headerSubtitle}>
            Digital Token Pass & Queue Status
          </Text>
        </View>

        {appointment ? <StatusBadge status={appointment.status} /> : null}
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={handleRefresh}
            tintColor={Colors.light.primary}
            colors={[Colors.light.primary]}
          />
        }
      >
        {/* Loading State */}
        {isLoading && (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={Colors.light.primary} />
            <Text style={styles.loadingText}>Retrieving appointment ticket...</Text>
          </View>
        )}

        {/* Not Found State */}
        {!isLoading && !appointment && (
          <View style={styles.notFoundCard}>
            <Icon name="alert-circle" size={36} color={Colors.light.danger} />
            <Text style={styles.notFoundTitle}>Appointment Ticket Not Found</Text>
            <Text style={styles.notFoundSubtitle}>
              Unable to locate this appointment ticket. It may have been updated, rescheduled, or cancelled.
            </Text>
            <View style={styles.notFoundBtnRow}>
              <TouchableOpacity
                style={styles.retryTicketBtn}
                onPress={handleRefresh}
                activeOpacity={0.85}
              >
                <Icon name="refresh-cw" size={14} color="#FFFFFF" />
                <Text style={styles.retryTicketBtnText}>Retry</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.backToDashboardBtn}
                onPress={() => router.back()}
                activeOpacity={0.85}
              >
                <Text style={styles.backToDashboardBtnText}>Back</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Appointment Ticket Content */}
        {!isLoading && appointment && (
          <>
            {/* Live Queue Tracker */}
            <LiveQueueTracker
              appointment={appointment}
              isConnected={isConnected}
            />

            {/* DIGITAL TICKET CARD (Boarding Pass Aesthetic) */}
            <View style={styles.ticketContainer}>
              {/* Ticket Top Header Strip */}
              <View style={styles.ticketHeaderStrip}>
                <View style={styles.ticketBrandRow}>
                  <View style={styles.ticketBrandBadge}>
                    <Icon name="stethoscope" size={14} color="#FFFFFF" />
                  </View>
                  <Text style={styles.ticketBrandText}>DOCTOR CONTACT PASS</Text>
                </View>
                <View style={styles.ticketVerifiedPill}>
                  <Icon name="check-circle" size={11} color="#059669" />
                  <Text style={styles.ticketVerifiedText}>VERIFIED TICKET</Text>
                </View>
              </View>

              {/* Main Ticket Body */}
              <View style={styles.ticketBody}>
                {/* Doctor & Clinic Details */}
                <View style={styles.ticketDoctorRow}>
                  <View style={styles.ticketAvatarBox}>
                    <Text style={styles.ticketAvatarText}>
                      {getInitials(doctorName)}
                    </Text>
                  </View>
                  <View style={styles.ticketDoctorDetails}>
                    <Text style={styles.ticketDoctorName} numberOfLines={1}>
                      {doctorName}
                    </Text>
                    <Text style={styles.ticketSpecialty}>{docSpecialty}</Text>
                    <View style={styles.ticketClinicMeta}>
                      <Icon name="building" size={12} color="#0D9488" />
                      <Text style={styles.ticketClinicName} numberOfLines={1}>
                        {clinicName}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Perforated Divider with Notches */}
                <View style={styles.perforationWrapper}>
                  <View style={styles.notchLeft} />
                  <View style={styles.dashedDivider} />
                  <View style={styles.notchRight} />
                </View>

                {/* Hero Token Display */}
                <View style={styles.heroTokenSection}>
                  <Text style={styles.heroTokenLabel}>YOUR APPOINTMENT TOKEN</Text>
                  <View style={styles.heroTokenPill}>
                    <Text style={styles.heroTokenNumber}>#{tokenNumber}</Text>
                  </View>
                  <Text style={styles.heroTokenSub}>
                    Present this token number at clinic reception
                  </Text>
                </View>

                {/* Perforated Divider with Notches */}
                <View style={styles.perforationWrapper}>
                  <View style={styles.notchLeft} />
                  <View style={styles.dashedDivider} />
                  <View style={styles.notchRight} />
                </View>

                {/* Ticket Details Grid */}
                <View style={styles.ticketDetailsGrid}>
                  <View style={styles.ticketDetailItem}>
                    <Text style={styles.detailLabel}>PATIENT NAME</Text>
                    <Text style={styles.detailValue} numberOfLines={1}>
                      {patientName}
                    </Text>
                  </View>

                  <View style={styles.ticketDetailItem}>
                    <Text style={styles.detailLabel}>DATE</Text>
                    <Text style={styles.detailValue} numberOfLines={1}>
                      {formattedDate}
                    </Text>
                  </View>

                  <View style={styles.ticketDetailItem}>
                    <Text style={styles.detailLabel}>VISITING TIME</Text>
                    <Text style={[styles.detailValue, { color: '#0D9488' }]} numberOfLines={1}>
                      {sessionTime}
                    </Text>
                  </View>

                  <View style={styles.ticketDetailItem}>
                    <Text style={styles.detailLabel}>QUEUE MODE</Text>
                    <Text style={styles.detailValue}>
                      {appointment.queueMode === 'PRIVATE' ? 'Private Queue' : 'Live Queue'}
                    </Text>
                  </View>

                  <View style={styles.ticketDetailItem}>
                    <Text style={styles.detailLabel}>CLINIC LOCATION</Text>
                    <Text style={styles.detailValue} numberOfLines={1}>
                      {clinicAddress}
                    </Text>
                  </View>

                  <View style={styles.ticketDetailItem}>
                    <Text style={styles.detailLabel}>BOOKING REF ID</Text>
                    <Text style={[styles.detailValue, styles.monospace]}>
                      {(appointment.id || targetId).slice(0, 10).toUpperCase()}
                    </Text>
                  </View>
                </View>

                {/* Simulated Barcode Visual */}
                <View style={styles.barcodeContainer}>
                  <View style={styles.barcodeLines}>
                    {[4, 2, 6, 3, 5, 2, 7, 3, 4, 2, 6, 3, 8, 2, 4, 3, 5, 2, 6, 3, 5, 2, 7, 3, 4].map(
                      (h, i) => (
                        <View
                          key={i}
                          style={[
                            styles.barcodeBar,
                            {
                              width: i % 3 === 0 ? 3 : i % 2 === 0 ? 2 : 1,
                              height: 28,
                              backgroundColor: '#1E293B',
                            },
                          ]}
                        />
                      )
                    )}
                  </View>
                  <Text style={styles.barcodeText}>
                    DC-{(appointment.id || targetId).slice(0, 12).toUpperCase()}
                  </Text>
                </View>
              </View>
            </View>

            {/* Reception Desk Assistance Notice */}
            <View style={styles.assistanceBox}>
              <Icon name="phone" size={16} color="#0D9488" />
              <Text style={styles.assistanceText}>
                Need help? Please present Token #{tokenNumber} at the clinic front desk. For queue inquiries, this ticket auto-syncs in real time.
              </Text>
            </View>

            {/* Action Buttons */}
            <View style={styles.actionsContainer}>
              <TouchableOpacity
                style={styles.refreshTicketBtn}
                onPress={handleRefresh}
                activeOpacity={0.8}
              >
                <Icon name="refresh-cw" size={16} color="#FFFFFF" />
                <Text style={styles.refreshTicketBtnText}>Refresh Ticket</Text>
              </TouchableOpacity>

              {canCancel && (
                <TouchableOpacity
                  style={styles.cancelTicketBtn}
                  onPress={() => setCancelModalVisible(true)}
                  activeOpacity={0.8}
                >
                  <Icon name="x-circle" size={16} color="#DC2626" />
                  <Text style={styles.cancelTicketBtnText}>Cancel Appointment</Text>
                </TouchableOpacity>
              )}
            </View>
          </>
        )}
      </ScrollView>

      {/* Cancel Confirmation Modal */}
      <CancelAppointmentModal
        visible={cancelModalVisible}
        appointment={appointment}
        isLoading={cancelMutation.isPending}
        onClose={() => setCancelModalVisible(false)}
        onConfirm={handleConfirmCancel}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    gap: Spacing.three,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: Radius.md,
    backgroundColor: '#F8FAFC',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  headerTitles: {
    flex: 1,
  },
  headerTitle: {
    fontSize: Typography.fontSizes.lg,
    fontWeight: Typography.fontWeights.bold,
    color: '#0F172A',
  },
  headerSubtitle: {
    fontSize: 11,
    color: '#64748B',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.four,
    paddingBottom: Spacing.six,
    gap: Spacing.four,
  },
  loadingContainer: {
    padding: Spacing.six,
    alignItems: 'center',
    gap: Spacing.three,
  },
  loadingText: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '600',
  },
  notFoundCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.xl,
    padding: Spacing.six,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: Spacing.three,
    ...Shadows.sm,
  },
  notFoundTitle: {
    fontSize: Typography.fontSizes.base,
    fontWeight: Typography.fontWeights.bold,
    color: '#0F172A',
  },
  notFoundSubtitle: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 280,
  },
  notFoundBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: Spacing.two,
  },
  retryTicketBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.light.primary,
    paddingVertical: 10,
    paddingHorizontal: Spacing.four,
    borderRadius: Radius.md,
  },
  retryTicketBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  backToDashboardBtn: {
    backgroundColor: '#F1F5F9',
    paddingVertical: 10,
    paddingHorizontal: Spacing.four,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  backToDashboardBtnText: {
    color: '#334155',
    fontSize: 13,
    fontWeight: '700',
  },
  /* TICKET CONTAINER */
  ticketContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...Shadows.md,
  },
  ticketHeaderStrip: {
    backgroundColor: '#252A67',
    paddingHorizontal: Spacing.four,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  ticketBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  ticketBrandBadge: {
    width: 24,
    height: 24,
    borderRadius: 6,
    backgroundColor: '#14B8A6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ticketBrandText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  ticketVerifiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  ticketVerifiedText: {
    color: '#059669',
    fontSize: 9,
    fontWeight: '800',
  },
  ticketBody: {
    padding: Spacing.four,
    backgroundColor: '#FFFFFF',
  },
  ticketDoctorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  ticketAvatarBox: {
    width: 48,
    height: 48,
    borderRadius: Radius.lg,
    backgroundColor: '#252A67',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ticketAvatarText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  ticketDoctorDetails: {
    flex: 1,
    gap: 2,
  },
  ticketDoctorName: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  ticketSpecialty: {
    fontSize: 12,
    color: '#0D9488',
    fontWeight: '600',
  },
  ticketClinicMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  ticketClinicName: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  /* PERFORATION */
  perforationWrapper: {
    position: 'relative',
    height: 26,
    justifyContent: 'center',
    marginHorizontal: -Spacing.four,
    marginVertical: Spacing.two,
  },
  dashedDivider: {
    height: 1,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderStyle: 'dashed',
    marginHorizontal: 18,
  },
  notchLeft: {
    position: 'absolute',
    left: -10,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderRightWidth: 1,
    borderColor: '#E2E8F0',
  },
  notchRight: {
    position: 'absolute',
    right: -10,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderLeftWidth: 1,
    borderColor: '#E2E8F0',
  },
  /* HERO TOKEN */
  heroTokenSection: {
    alignItems: 'center',
    paddingVertical: Spacing.three,
  },
  heroTokenLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 1,
    marginBottom: 6,
  },
  heroTokenPill: {
    backgroundColor: '#F0FDFA',
    borderWidth: 2,
    borderColor: '#14B8A6',
    borderRadius: 16,
    paddingHorizontal: Spacing.six,
    paddingVertical: 10,
    minWidth: 140,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTokenNumber: {
    fontSize: 34,
    fontWeight: '900',
    color: '#0F766E',
    letterSpacing: -0.5,
  },
  heroTokenSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 6,
    fontWeight: '500',
  },
  /* DETAILS GRID */
  ticketDetailsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: Spacing.three,
    columnGap: Spacing.two,
    paddingVertical: Spacing.two,
  },
  ticketDetailItem: {
    width: '48%',
    gap: 2,
  },
  detailLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#94A3B8',
    letterSpacing: 0.5,
  },
  detailValue: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1E293B',
  },
  monospace: {
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    color: '#475569',
    fontSize: 11,
  },
  /* BARCODE */
  barcodeContainer: {
    marginTop: Spacing.four,
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F8FAFC',
    padding: Spacing.three,
    borderRadius: Radius.lg,
  },
  barcodeLines: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    justifyContent: 'center',
  },
  barcodeBar: {
    borderRadius: 1,
  },
  barcodeText: {
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 10,
    letterSpacing: 2,
    color: '#64748B',
    fontWeight: '700',
  },
  assistanceBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F0FDFA',
    padding: Spacing.four,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: '#99F6E4',
  },
  assistanceText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#0F766E',
    lineHeight: 17,
  },
  actionsContainer: {
    gap: Spacing.three,
    marginTop: Spacing.two,
  },
  refreshTicketBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#252A67',
    paddingVertical: 14,
    borderRadius: Radius.lg,
    ...Shadows.sm,
  },
  refreshTicketBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  cancelTicketBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingVertical: 12,
    borderRadius: Radius.lg,
  },
  cancelTicketBtnText: {
    color: '#DC2626',
    fontSize: 13,
    fontWeight: '700',
  },
});
