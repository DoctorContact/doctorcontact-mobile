import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Pressable,
  TextInput,
  Image,
  Dimensions,
  Linking,
  ActivityIndicator,
  Modal,
  Platform,
  PermissionsAndroid,
  BackHandler,
} from 'react-native';
import * as Location from 'expo-location';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Spacing, Radius, Typography, Shadows } from '../../theme';
import { Icon, type IconName } from '../../components/Icon';
import {
  KeyboardAwareScrollView,
  type KeyboardAwareScrollViewRef,
  NavDrawerModal,
  ProfileMenuModal,
  AnnouncementsModal,
  VoiceSearchOverlay,
  BrandedAlertModal,
  type BrandedAlertVariant,
} from '../../components';
import { useGlobalAnnouncements } from '../../hooks/useAnnouncements';
import { useAuth } from '../../lib/auth-context';
import { useLanguage } from '../../lib/language-context';
import { getDashboardRouteForRole } from '../../lib/auth-utils';
import {
  usePublicFeaturedDoctors,
  usePublicAllDoctors,
  usePublicFeaturedClinics,
  usePublicAllClinics,
  type PublicDoctor,
  type PublicClinic,
} from '../../hooks/usePublicDirectory';
import {
  useSearchLocations,
  type SearchLocation,
  FALLBACK_LOCATIONS,
} from '../../hooks/useSearchLocations';
import { formatDoctorName } from '../../lib/formatters';
import {
  getDoctorSpecialty,
  getDoctorMedicalSystem,
} from '../../lib/doctor-specialty';

const { width } = Dimensions.get('window');
const CLINIC_PHONE = '+91 86170 63697';
const CLINIC_WHATSAPP = '+91 98839 61687';
const SUPPORT_EMAIL = 'support@doctorcontact.com';

const LOCATIONS = ['All Locations', 'Dubrajpur', 'Suri', 'Bolpur', 'Rampurhat', 'Kolkata'];
const POPULAR_SEARCHES = ['Cardiologist', 'Skin clinic', 'Pediatrician', 'Diabetes', 'Orthopedic'];

const TREATMENT_LOCAL_IMAGES = {
  homeopathy: require('../../assets/home/treatment-homeopathy.jpg'),
  allopathy: require('../../assets/home/treatment-allopathy.jpg'),
  ayurveda: require('../../assets/home/treatment-ayurveda.jpg'),
};

const EMERGENCY_LOCAL_IMAGES = {
  labs: require('../../assets/home/labs-tubes.jpg'),
  ambulance: require('../../assets/home/ambulance.jpg'),
};

const LOCAL_DOCTOR_PHOTOS: Record<string, any> = {
  doc1: require('../../assets/home/doc1.jpg'),
  doc3: require('../../assets/home/doc3.jpg'),
  doc4: require('../../assets/home/doc4.jpg'),
  hero: require('../../assets/home/hero-doctor.jpg'),
};

function getDoctorInitials(name?: string) {
  if (!name) return 'DR';
  return name
    .replace(/^dr\.?\s*/i, '')
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

function getClinicInitials(name?: string) {
  if (!name) return 'CL';
  return name
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

/**
 * Resolves doctor avatar URL from Cloudinary / backend.
 * Checks profilePhoto, user.avatar, or image properties.
 * If faceCrop is enabled and it's a Cloudinary URL, applies AI face detection and smart zoom!
 */
function getDoctorAvatarUrl(
  doc: PublicDoctor,
  options?: { faceCrop?: boolean; width?: number; height?: number }
): string | null {
  let remote =
    doc.profilePhoto ||
    (doc.user as any)?.avatar ||
    doc.avatar ||
    (doc as any).image ||
    null;

  if (remote && typeof remote === 'string' && (remote.startsWith('http') || remote.startsWith('data:'))) {
    if (options?.faceCrop && remote.includes('res.cloudinary.com') && remote.includes('/image/upload/')) {
      const w = options.width || 450;
      const h = options.height || 300;
      if (!remote.includes('g_face')) {
        remote = remote.replace('/image/upload/', `/image/upload/c_thumb,g_face,w_${w},h_${h},z_0.8/`);
      }
    }
    return remote;
  }
  return null;
}

/**
 * Resolves clinic logo URL from Cloudinary / backend.
 */
function getClinicLogoUrl(clinic: PublicClinic): string | null {
  const remote = clinic.logo || (clinic as any).image || (clinic as any).photo || null;
  if (remote && typeof remote === 'string' && (remote.startsWith('http') || remote.startsWith('data:'))) {
    return remote;
  }
  return null;
}

export default function MobileHomeScreen() {
  const router = useRouter();
  const { user, isAuthenticated, logout } = useAuth();
  const { t, language } = useLanguage();

  const handleLogout = () => {
    setAlertModal({
      visible: true,
      variant: 'logout',
      title: t('auth.logoutConfirmTitle', 'Sign Out'),
      message: t('auth.logoutConfirmMsg', 'Are you sure you want to sign out?'),
      primaryLabel: t('auth.logout', 'Logout'),
      secondaryLabel: t('common.cancel', 'Cancel'),
      onPrimary: async () => {
        setAlertModal((prev) => ({ ...prev, visible: false }));
        try {
          await logout();
        } catch {
          // Ignore network error on logout
        }
      },
    });
  };

  const scrollRef = useRef<any>(null);
  const treatmentsYRef = useRef<number>(0);
  const [navDrawerVisible, setNavDrawerVisible] = useState(false);
  const [profileModalVisible, setProfileModalVisible] = useState(false);
  const [announcementsModalVisible, setAnnouncementsModalVisible] = useState(false);
  const [exitModalVisible, setExitModalVisible] = useState(false);
  const [alertModal, setAlertModal] = useState<{
    visible: boolean;
    variant: BrandedAlertVariant;
    title: string;
    message: string;
    icon?: IconName;
    badgeLabel?: string;
    highlights?: string[];
    primaryLabel?: string;
    secondaryLabel?: string;
    onPrimary?: () => void;
    onSecondary?: () => void;
  }>({
    visible: false,
    variant: 'info',
    title: '',
    message: '',
  });
  const closeAlertModal = useCallback(
    () => setAlertModal((prev) => ({ ...prev, visible: false })),
    []
  );
  const [showBackExitHint, setShowBackExitHint] = useState(false);
  const lastBackPressRef = useRef<number>(0);
  const backHintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const params = useLocalSearchParams<{ openAnnouncements?: string; announcementId?: string }>();

  // Open announcements modal directly when navigated from notification
  useEffect(() => {
    if (params?.openAnnouncements === 'true' || params?.announcementId) {
      setAnnouncementsModalVisible(true);
    }
  }, [params?.openAnnouncements, params?.announcementId]);

  // Platform Announcements from Backend API
  const {
    unreadCount: unreadAnnouncementsCount,
    markAllAsViewed: markAnnouncementsAllViewed,
  } = useGlobalAnnouncements();

  const handleSelectDrawerSection = (section: 'treatments' | 'labs' | 'ambulance') => {
    if (section === 'treatments' && scrollRef.current) {
      scrollRef.current.scrollTo({
        y: Math.max(0, treatmentsYRef.current - 20),
        animated: true,
      });
    } else if (section === 'labs') {
      router.push('/labs' as any);
    } else if (section === 'ambulance') {
      router.push('/ambulances' as any);
    }
  };

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLocation, setSelectedLocation] = useState('All Locations');
  const [locationModalVisible, setLocationModalVisible] = useState(false);

  // Dynamic Locations from Backend API
  const { data: searchLocations = FALLBACK_LOCATIONS } = useSearchLocations();

  // Voice Search overlay state
  const [voiceModalVisible, setVoiceModalVisible] = useState(false);

  // Double-back on Home screen -> show "Are you sure you want to exit?" popup cleanly without stack lag
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'android') return undefined;

      const onHardwareBackPress = () => {
        if (voiceModalVisible) {
          setVoiceModalVisible(false);
          return true;
        }
        if (locationModalVisible) {
          setLocationModalVisible(false);
          return true;
        }
        if (navDrawerVisible) {
          setNavDrawerVisible(false);
          return true;
        }
        if (profileModalVisible) {
          setProfileModalVisible(false);
          return true;
        }
        if (announcementsModalVisible) {
          setAnnouncementsModalVisible(false);
          return true;
        }
        if (exitModalVisible) {
          setExitModalVisible(false);
          lastBackPressRef.current = 0;
          return true;
        }

        const now = Date.now();
        if (lastBackPressRef.current > 0 && now - lastBackPressRef.current <= 2500) {
          lastBackPressRef.current = 0;
          if (backHintTimerRef.current) {
            clearTimeout(backHintTimerRef.current);
            backHintTimerRef.current = null;
          }
          setShowBackExitHint(false);
          setExitModalVisible(true);
          return true;
        }

        lastBackPressRef.current = now;
        setShowBackExitHint(true);
        if (backHintTimerRef.current) {
          clearTimeout(backHintTimerRef.current);
        }
        backHintTimerRef.current = setTimeout(() => {
          setShowBackExitHint(false);
          lastBackPressRef.current = 0;
        }, 2500);
        return true;
      };

      const sub = BackHandler.addEventListener('hardwareBackPress', onHardwareBackPress);
      return () => {
        sub.remove();
        if (backHintTimerRef.current) {
          clearTimeout(backHintTimerRef.current);
          backHintTimerRef.current = null;
        }
        setShowBackExitHint(false);
        lastBackPressRef.current = 0;
      };
    }, [
      voiceModalVisible,
      locationModalVisible,
      navDrawerVisible,
      profileModalVisible,
      announcementsModalVisible,
      exitModalVisible,
    ])
  );

  // Current Location detection state
  const [detectingLocation, setDetectingLocation] = useState(false);

  // Active filter for All Doctors section
  const [activeDoctorSpecialty, setActiveDoctorSpecialty] = useState('All');

  // Queries for Featured & All
  const { data: featuredDoctors, isLoading: featDoctorsLoading } = usePublicFeaturedDoctors();
  const { data: allDoctors, isLoading: allDoctorsLoading } = usePublicAllDoctors();
  const { data: featuredClinics, isLoading: featClinicsLoading } = usePublicFeaturedClinics();
  const { data: allClinics, isLoading: allClinicsLoading } = usePublicAllClinics();

  const pharmacyClinics = useMemo(() => {
    return (allClinics ?? []).filter((clinic) => Boolean(clinic?.id && clinic.onlinePharmacyEnabled));
  }, [allClinics]);

  // Distinct specialties list for All Doctors
  const doctorSpecialties = useMemo(() => {
    const list = allDoctors ?? [];
    const set = new Set<string>();
    list.forEach((d) => {
      const sp = getDoctorSpecialty(d);
      if (sp && sp !== 'General Specialist') set.add(sp);
    });
    return ['All', ...Array.from(set)];
  }, [allDoctors]);

  const filteredAllDoctors = useMemo(() => {
    const list = allDoctors ?? [];
    if (activeDoctorSpecialty === 'All') return list;
    return list.filter((d) => getDoctorSpecialty(d) === activeDoctorSpecialty);
  }, [allDoctors, activeDoctorSpecialty]);

  const handleStartVoiceSearch = () => {
    setVoiceModalVisible(true);
  };

  // Location Detection with native GPS
  const requestLocationPermission = async (): Promise<boolean> => {
    try {
      if (Platform.OS === 'android') {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
          {
            title: 'Location Permission',
            message: 'Doctor Contact needs access to your location to find nearby clinics and available doctors.',
            buttonNeutral: 'Ask Later',
            buttonNegative: 'Cancel',
            buttonPositive: 'OK',
          }
        );
        if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
          return false;
        }
      }
      const { status } = await Location.requestForegroundPermissionsAsync();
      return status === 'granted';
    } catch (err) {
      console.warn('Location permission error:', err);
      return false;
    }
  };

  const handleDetectCurrentLocation = async () => {
    setDetectingLocation(true);
    try {
      const hasPermission = await requestLocationPermission();
      if (!hasPermission) {
        setAlertModal({
          visible: true,
          variant: 'warning',
          icon: 'map-pin',
          title: t('location.permissionDenied', 'Location Permission Denied'),
          message: t(
            'location.permissionDeniedMsg',
            'Please allow location access to discover nearby clinics and available doctors.'
          ),
          primaryLabel: t('common.ok', 'OK'),
        });
        return;
      }

      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      const [geo] = await Location.reverseGeocodeAsync({
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude,
      });

      if (geo) {
        const cityCandidate =
          geo.city || geo.subregion || geo.district || geo.region || '';
        if (cityCandidate) {
          const matched = (searchLocations || FALLBACK_LOCATIONS).find((l: any) => {
            const name = typeof l === 'string' ? l : l.nameEn;
            return (
              name.toLowerCase().includes(cityCandidate.toLowerCase()) ||
              cityCandidate.toLowerCase().includes(name.toLowerCase())
            );
          });
          const chosenName = matched
            ? typeof matched === 'string'
              ? matched
              : matched.nameEn
            : cityCandidate;
          setSelectedLocation(chosenName);
          setLocationModalVisible(false);
          runSearch(searchQuery, chosenName);
          return;
        }
      }
      setAlertModal({
        visible: true,
        variant: 'info',
        icon: 'map-pin',
        title: 'Location Detected',
        message: 'Could not identify exact city. Please select from the list below.',
        primaryLabel: t('common.ok', 'Choose Manually'),
      });
    } catch (err) {
      console.warn('Location detection failed:', err);
      setAlertModal({
        visible: true,
        variant: 'error',
        icon: 'map-pin',
        title: 'Location Error',
        message: 'Unable to fetch current GPS location. Please choose manually.',
        primaryLabel: t('common.ok', 'OK'),
      });
    } finally {
      setDetectingLocation(false);
    }
  };

  const runSearch = (queryStr: string, loc: string) => {
    router.push({
      pathname: '/doctors',
      params: {
        q: queryStr,
        city: loc === 'All Cities' || loc === 'All Locations' ? '' : loc,
      },
    });
  };

  const handleSearch = () => {
    runSearch(searchQuery, selectedLocation);
  };

  const handleBookDoctor = (doc: PublicDoctor) => {
    if (!isAuthenticated) {
      setAlertModal({
        visible: true,
        variant: 'login-required',
        title: t('auth.loginRequiredTitle', 'Sign in to Book Appointment'),
        message: t(
          'auth.loginRequiredBookDoctor',
          'Please login or register your patient account to book an appointment with our specialist doctors.'
        ),
        highlights: ['Instant Token', 'Live Queue', 'Digital Ticket'],
        primaryLabel: t('auth.loginOrRegister', 'Login / Register'),
        secondaryLabel: t('common.cancel', 'Maybe Later'),
        onPrimary: () => {
          closeAlertModal();
          router.push('/(auth)' as any);
        },
      });
    } else {
      router.push({
        pathname: '/book',
        params: {
          doctorId: doc.id,
          doctorName: doc.user?.name || '',
          qualification: doc.qualification || '',
          specialization: doc.specialization || '',
          experience: String(doc.experience ?? 0),
          clinicId: doc.clinicId || doc.clinic?.id || '',
          clinicName: doc.clinic?.clinicName || '',
          city: doc.clinic?.city || '',
          fee: String(doc.fee ?? 0),
        },
      });
    }
  };

  const handleCall = () => {
    Linking.openURL(`tel:${CLINIC_PHONE}`).catch(() => {});
  };

  const handleWhatsApp = () => {
    Linking.openURL(`https://wa.me/${CLINIC_WHATSAPP}`).catch(() => {});
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      {/* ================= 1. TOP HEADER (LOGO + Live Badge + Profile + Hamburger) ================= */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => scrollRef.current?.scrollTo?.({ y: 0, animated: true })}
          activeOpacity={0.8}
          style={styles.logoTouchable}
        >
          <View style={styles.brandRow}>
              <Image
                source={require('../../assets/logo-icon.png')}
                style={styles.headerLogoIcon}
                resizeMode="contain"
                fadeDuration={0}
                resizeMethod="resize"
              />
            <Image
              source={require('../../assets/LOGO.png')}
              style={styles.headerLogo}
              resizeMode="contain"
              fadeDuration={0}
              resizeMethod="resize"
            />
          </View>
        </TouchableOpacity>

        <View style={styles.headerRight}>
          {/* Overall Platform Announcements / Notice Button (Distinct Megaphone Design) */}
          <TouchableOpacity
            style={styles.announcementBtn}
            onPress={() => {
              setAnnouncementsModalVisible(true);
              markAnnouncementsAllViewed();
            }}
            activeOpacity={0.8}
            accessibilityLabel="Platform Announcements and Notices"
          >
            <View style={styles.announcementIconBox}>
              <Icon name="megaphone" size={17} color="#0D9488" />
              {unreadAnnouncementsCount > 0 ? (
                <View style={styles.announcementBadge}>
                  <Text style={styles.announcementBadgeText}>
                    {unreadAnnouncementsCount > 9 ? '9+' : unreadAnnouncementsCount}
                  </Text>
                </View>
              ) : null}
            </View>
          </TouchableOpacity>

          {/* Live Indicator Badge */}
          <TouchableOpacity
            style={styles.liveBadge}
            onPress={() =>
              router.push({
                pathname: '/doctors',
                params: { live: 'true' },
              } as any)
            }
            activeOpacity={0.8}
          >
            <View style={styles.liveDot} />
            <Text style={styles.liveText}>{t('common.live', 'Live')}</Text>
          </TouchableOpacity>

          {/* User Profile Avatar / Account Menu */}
          <TouchableOpacity
            style={styles.profileBtn}
            onPress={() => setProfileModalVisible(true)}
            activeOpacity={0.8}
            accessibilityLabel="Account and Profile"
          >
            {isAuthenticated && user ? (
              <Text style={styles.profileBtnText}>
                {(user.name?.trim()?.charAt(0) || 'U').toUpperCase()}
              </Text>
            ) : (
              <Icon name="user" size={16} color="#FFFFFF" />
            )}
          </TouchableOpacity>

          {/* Hamburger Drawer Menu Button */}
          <TouchableOpacity
            style={styles.menuBtn}
            onPress={() => setNavDrawerVisible(true)}
            activeOpacity={0.8}
            accessibilityLabel="Navigation Menu"
          >
            <Icon name="menu" size={20} color="#1E293B" />
          </TouchableOpacity>
        </View>
      </View>

      <KeyboardAwareScrollView
        ref={scrollRef as any}
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        extraHeight={160}
        showsVerticalScrollIndicator={false}
      >
        {/* ================= HERO SECTION ================= */}
        <View style={styles.heroSection}>
          <View style={styles.eyebrowBadge}>
            <Icon name="shield-check" size={12} color={Colors.light.primaryLight} />
            <Text style={styles.eyebrowText}>
              {t('hero.eyebrow', 'Find the right health services, connect with care')}
            </Text>
          </View>

          <Text style={styles.heroTitle}>
            {t('hero.title1', 'Your Health')}{'\n'}
            <Text style={styles.heroTitleAccent}>{t('hero.title2', 'Our Priority')}</Text>
          </Text>

          <Text style={styles.heroSubtitle}>
            {t(
              'hero.subtitle',
              'Find trusted doctors, nearby clinics, book appointments and track live queue tokens — all in one unified ecosystem.'
            )}
          </Text>

          {/* Search Card Pill */}
          <View style={styles.searchCard}>
            {/* Location Selector */}
            <TouchableOpacity
              style={styles.locationSelector}
              onPress={() => setLocationModalVisible(true)}
              activeOpacity={0.7}
            >
              <Icon name="map-pin" size={15} color={Colors.light.primaryLight} />
              <Text style={styles.locationText} numberOfLines={1}>
                {selectedLocation === 'All Cities' || selectedLocation === 'All Locations'
                  ? t('common.allLocations', 'All Locations')
                  : selectedLocation}
              </Text>
              <Icon name="chevron-down" size={13} color={Colors.light.ink400} />
            </TouchableOpacity>

            <View style={styles.searchDivider} />

            {/* Input + Mic Button + Search Action Button */}
            <View style={styles.searchInputRow}>
              <Icon name="search" size={16} color={Colors.light.ink400} />
              <TextInput
                style={styles.searchInput}
                placeholder={t('hero.searchPlaceholder', 'Doctor, clinic, specialty...')}
                placeholderTextColor={Colors.light.ink400}
                value={searchQuery}
                onChangeText={setSearchQuery}
                onSubmitEditing={handleSearch}
                onFocus={() => {
                  setTimeout(() => {
                    scrollRef.current?.scrollToFocusedInput?.(160);
                  }, 100);
                }}
              />

              {/* Workable Mic Button */}
              <TouchableOpacity
                style={styles.micBtn}
                onPress={handleStartVoiceSearch}
                activeOpacity={0.7}
                accessibilityLabel="Voice Search"
              >
                <Icon name="mic" size={17} color={Colors.light.primary} />
              </TouchableOpacity>

              {/* Search Button */}
              <TouchableOpacity
                style={styles.searchActionBtn}
                onPress={handleSearch}
                activeOpacity={0.85}
              >
                <Icon name="search" size={15} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </View>

          {/* Popular Search Chips */}
          <View style={styles.popularRow}>
            <Text style={styles.popularLabel}>{t('hero.popularSearches', 'Popular')}:</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.popularChips}
            >
              {POPULAR_SEARCHES.map((tag) => (
                <TouchableOpacity
                  key={tag}
                  style={styles.chip}
                  onPress={() => {
                    setSearchQuery(tag);
                    runSearch(tag, selectedLocation);
                  }}
                  activeOpacity={0.7}
                >
                  <Text style={styles.chipText}>{t(tag, tag)}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>

        {/* ================= 2. QUICK CARDS GRID (FIND DOCTORS, CLINICS, LABS, HOSPITALS) ================= */}
        <View style={styles.sectionContainer}>
          <View style={styles.quickLinksGrid}>
            {/* Top Row: Find Doctors & Nearby Clinics */}
            <View style={styles.quickLinksRow}>
              {/* Find the Right Doctors Card */}
              <LinearGradient
                colors={['#252a67', '#3b4a8f', '#14B8A6']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.quickCardGradientBorder}
              >
                <TouchableOpacity
                  style={styles.quickCardInnerDoctor}
                  onPress={() => router.push('/doctors')}
                  activeOpacity={0.85}
                >
                  <View style={styles.quickImageWrapper}>
                    <Image
                      source={require('../../assets/home/quick-doctor.jpg')}
                      style={styles.quickImage}
                      resizeMode="cover"
                    />
                    <View style={styles.quickBadgeDoctor}>
                      <Icon name="stethoscope" size={12} color="#FFFFFF" />
                    </View>
                  </View>

                  {/* Breathing room gap between image and text */}
                  <View style={styles.quickCardBody}>
                    <Text style={styles.quickTitleDoctor}>
                      {t('quick.findDoctors', 'Find Doctors')}
                    </Text>
                    <Text style={styles.quickDesc} numberOfLines={2}>
                      {t('quick.findDoctorsDesc', 'Consult verified specialists')}
                    </Text>
                  </View>

                  <View style={styles.quickCardFooterRow}>
                    <View style={styles.quickArrowCircleDoctor}>
                      <Icon name="arrow-right" size={13} color="#FFFFFF" />
                    </View>
                  </View>
                </TouchableOpacity>
              </LinearGradient>

              {/* Explore Nearby Clinics Card */}
              <LinearGradient
                colors={['#252a67', '#3b4a8f', '#14B8A6']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.quickCardGradientBorder}
              >
                <TouchableOpacity
                  style={styles.quickCardInnerClinic}
                  onPress={() => router.push('/clinics')}
                  activeOpacity={0.85}
                >
                  <View style={styles.quickImageWrapper}>
                    <Image
                      source={require('../../assets/home/clinic-3d.jpg')}
                      style={styles.quickImage}
                      resizeMode="cover"
                    />
                    <View style={styles.quickBadgeClinic}>
                      <Icon name="building" size={12} color="#FFFFFF" />
                    </View>
                  </View>

                  {/* Breathing room gap between image and text */}
                  <View style={styles.quickCardBody}>
                    <Text style={styles.quickTitleClinic}>
                      {t('quick.nearbyClinics', 'Nearby Clinics')}
                    </Text>
                    <Text style={styles.quickDesc} numberOfLines={2}>
                      {t('quick.nearbyClinicsDesc', 'Modern facilities & tokens')}
                    </Text>
                  </View>

                  <View style={styles.quickCardFooterRow}>
                    <View style={styles.quickArrowCircleClinic}>
                      <Icon name="arrow-right" size={13} color="#FFFFFF" />
                    </View>
                  </View>
                </TouchableOpacity>
              </LinearGradient>
            </View>

            {/* Bottom Row: Diagnostic Labs & Hospitals (Coming Soon) */}
            <View style={styles.quickLinksRow}>
              {/* Diagnostic Labs Card */}
              <LinearGradient
                colors={['#252a67', '#3b4a8f', '#14B8A6']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.quickCardGradientBorder}
              >
                <TouchableOpacity
                  style={styles.quickCardInnerLab}
                  onPress={() => router.push('/labs')}
                  activeOpacity={0.85}
                >
                  <View style={styles.quickImageWrapper}>
                    <Image
                      source={require('../../assets/home/labs-tubes.jpg')}
                      style={styles.quickImage}
                      resizeMode="cover"
                    />
                    <View style={styles.quickBadgeLab}>
                      <Icon name="flask" size={12} color="#FFFFFF" />
                    </View>
                  </View>

                  {/* Breathing room gap between image and text */}
                  <View style={styles.quickCardBody}>
                    <Text style={styles.quickTitleLab}>
                      {t('quick.diagnosticLabs', 'Diagnostic Labs')}
                    </Text>
                    <Text style={styles.quickDesc} numberOfLines={2}>
                      {t('quick.diagnosticLabsDesc', 'Pathology tests & scans')}
                    </Text>
                  </View>

                  <View style={styles.quickCardFooterRow}>
                    <View style={styles.quickArrowCircleLab}>
                      <Icon name="arrow-right" size={13} color="#FFFFFF" />
                    </View>
                  </View>
                </TouchableOpacity>
              </LinearGradient>

              {/* Hospitals Card (Coming Soon) */}
              <LinearGradient
                colors={['#252a67', '#3b4a8f', '#14B8A6']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.quickCardGradientBorder}
              >
                <TouchableOpacity
                  style={styles.quickCardInnerHospital}
                  onPress={() =>
                    setAlertModal({
                      visible: true,
                      variant: 'coming-soon',
                      title: t('quick.multiHospitals', 'Multi Hospitals'),
                      message: t(
                        'quick.hospitalSoonMsg',
                        'Multi-specialty hospital chambers and emergency inpatient care is coming soon to Doctor Contact!'
                      ),
                      highlights: [
                        'Multi-Specialty OPDs',
                        'Emergency Care',
                        'Inpatient Booking',
                      ],
                      primaryLabel: t('common.gotIt', 'Got It'),
                      secondaryLabel: t('clinic.browseClinics', 'Explore Nearby Clinics'),
                      onSecondary: () => {
                        closeAlertModal();
                        router.push('/clinics' as any);
                      },
                    })
                  }
                  activeOpacity={0.85}
                >
                  <View style={styles.quickImageWrapper}>
                    <Image
                      source={require('../../assets/home/hospital-3d.jpg')}
                      style={styles.quickImage}
                      resizeMode="cover"
                    />
                    <View style={styles.hospitalFloatingBadge}>
                      <Icon name="clock" size={9} color="#B45309" />
                      <Text style={styles.hospitalFloatingBadgeText}>{t('quick.soon', 'SOON')}</Text>
                    </View>
                  </View>

                  {/* Breathing room gap between image and text */}
                  <View style={styles.quickCardBody}>
                    <Text style={styles.quickTitleHospital}>
                      {t('quick.multiHospitals', 'Multi Hospitals')}
                    </Text>
                    <Text style={styles.quickDesc} numberOfLines={2}>
                      {t('quick.multiHospitalsDesc', 'Multi-specialty care')}
                    </Text>
                  </View>

                  <View style={styles.quickCardFooterRow}>
                    <View style={styles.comingSoonPill}>
                      <Icon name="sparkles" size={10} color="#B45309" />
                      <Text style={styles.comingSoonPillText}>
                        {t('common.comingSoon', 'Coming Soon')}
                      </Text>
                    </View>
                  </View>
                </TouchableOpacity>
              </LinearGradient>
            </View>
          </View>
        </View>

        {/* ================= 3. FEATURED DOCTORS (GRADIENT BORDER + CLOUDINARY IMAGES + VIEW ALL FILTER) ================= */}
        <View style={styles.sectionContainer}>
          <View style={styles.sectionHeader}>
            <View>
              <Text style={styles.sectionTitle}>
                {t('section.featuredDoctors', 'Featured Doctors')}
              </Text>
              <Text style={styles.sectionSubtitle}>
                {t('section.featuredDoctorsSub', 'Top rated & verified specialists')}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() =>
                router.push({
                  pathname: '/doctors',
                  params: { filter: 'featured' },
                })
              }
              activeOpacity={0.7}
            >
              <Text style={styles.viewAllText}>{t('common.viewAll', 'View All →')}</Text>
            </TouchableOpacity>
          </View>

          {featDoctorsLoading ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator color={Colors.light.primary} />
              <Text style={styles.loadingText}>
                {t('common.loading', 'Loading featured specialists...')}
              </Text>
            </View>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.cardsScrollContent}
            >
              {(featuredDoctors ?? []).map((doc) => {
                const docName = formatDoctorName(doc.user?.name || 'Dr. Specialist');
                const docSpecialty = getDoctorSpecialty(doc);
                const docSystem = getDoctorMedicalSystem(doc);
                const avatarUrl = getDoctorAvatarUrl(doc, { faceCrop: true, width: 450, height: 300 });
                const localPhoto = LOCAL_DOCTOR_PHOTOS[doc.imageKey || ''] || null;

                return (
                  <LinearGradient
                    key={doc.id}
                    colors={['#252a67', '#3b4a8f', '#14B8A6']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.featuredDocGradientBorder}
                  >
                    <View style={styles.doctorCardInner}>
                      {/* Image / Cloudinary Header */}
                      <View style={styles.doctorImageContainer}>
                        {avatarUrl ? (
                          <Image
                            source={{ uri: avatarUrl }}
                            style={styles.doctorCoverImage}
                            resizeMode="cover"
                          />
                        ) : localPhoto ? (
                          <Image
                            source={localPhoto}
                            style={styles.doctorCoverImage}
                            resizeMode="cover"
                          />
                        ) : (
                          <LinearGradient
                            colors={['#1B3A8C', '#3b82f6']}
                            style={styles.doctorAvatarFallback as any}
                          >
                            <Text style={styles.avatarFallbackText}>
                              {getDoctorInitials(docName)}
                            </Text>
                          </LinearGradient>
                        )}

                        <View style={styles.verifiedFloatingBadge}>
                          <Icon name="check-circle" size={10} color="#FFFFFF" />
                          <Text style={styles.verifiedFloatingText}>
                            {t('common.verified', 'Verified')}
                          </Text>
                        </View>

                        {doc.experience ? (
                          <View style={styles.expFloatingBadge}>
                            <Text style={styles.expFloatingText}>
                              {doc.experience}+ {t('doctor.yrsExp', 'yrs')}
                            </Text>
                          </View>
                        ) : null}
                      </View>

                      {/* Content */}
                      <View style={styles.doctorCardContent}>
                        <Text style={styles.doctorName} numberOfLines={1}>
                          {docName}
                        </Text>
                        <Text style={styles.doctorSpecialty} numberOfLines={1}>
                          {docSpecialty}
                        </Text>

                        {/* Medical System Badge */}
                        <View
                          style={[
                            styles.homeDocSysBadge,
                            {
                              backgroundColor: docSystem.bgColor,
                              borderColor: docSystem.borderColor,
                            },
                          ]}
                        >
                          <Icon name={docSystem.icon} size={9} color={docSystem.textColor} />
                          <Text style={[styles.homeDocSysText, { color: docSystem.textColor }]}>
                            {docSystem.label}
                          </Text>
                        </View>

                        {/* Live Status Pill matching Web */}
                        {Boolean(doc.liveStatus?.isLive || (doc as any).isLive) ? (
                          <View style={styles.homeDocLivePill}>
                            <View style={styles.homeDocLiveDot} />
                            <Text style={styles.homeDocLiveText}>Live Now</Text>
                            {doc.liveStatus?.capacity && (
                              <Text style={styles.homeDocCapacityText}>
                                ({doc.liveStatus.capacity.booked}/{doc.liveStatus.capacity.max})
                              </Text>
                            )}
                          </View>
                        ) : Boolean(doc.liveStatus ? doc.liveStatus.isAvailable : (doc.isAvailable ?? true)) ? (
                          <View style={styles.homeDocAvailPill}>
                            <View style={styles.homeDocAvailDot} />
                            <Text style={styles.homeDocAvailText}>Available today</Text>
                          </View>
                        ) : (
                          <View style={styles.homeDocUnavailPill}>
                            <View style={styles.homeDocUnavailDot} />
                            <Text style={styles.homeDocUnavailText}>Unavailable today</Text>
                          </View>
                        )}

                        {doc.clinic?.clinicName ? (
                          <View style={styles.clinicLocRow}>
                            <Icon name="building" size={11} color={Colors.light.ink500} />
                            <Text style={styles.clinicLocText} numberOfLines={1}>
                              {doc.clinic.clinicName} • {doc.clinic.city}
                            </Text>
                          </View>
                        ) : null}

                        <View style={styles.doctorFooterRow}>
                          <View style={styles.ratingBadge}>
                            <Icon name="star" size={11} color="#EAB308" />
                            <Text style={styles.ratingText}>{doc.rating ?? 4.9}</Text>
                          </View>

                          <Text style={styles.docFee}>{'\u20B9'}{doc.fee ?? 500}</Text>

                          <TouchableOpacity
                            style={styles.bookMiniBtn}
                            onPress={() => handleBookDoctor(doc)}
                            activeOpacity={0.8}
                          >
                            <Text style={styles.bookMiniBtnText}>{t('common.book', 'Book')}</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    </View>
                  </LinearGradient>
                );
              })}
            </ScrollView>
          )}
        </View>

        {/* ================= 4. ALL DOCTORS (GRADIENT BORDER + SQUARE IMAGES) ================= */}
        <View style={styles.sectionContainer}>
          <View style={styles.sectionHeader}>
            <View>
              <Text style={styles.sectionTitle}>{t('section.allDoctors', 'All Doctors')}</Text>
              <Text style={styles.sectionSubtitle}>
                {t('section.allDoctorsSub', 'Browse doctors across specialties')}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => router.push('/doctors')}
              activeOpacity={0.7}
            >
              <Text style={styles.viewAllText}>{t('common.viewAll', 'View All →')}</Text>
            </TouchableOpacity>
          </View>

          {/* Specialty Filter Pills */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.specialtyFilterRow}
          >
            {doctorSpecialties.map((spec) => {
              const isSelected = activeDoctorSpecialty === spec;
              return (
                <TouchableOpacity
                  key={spec}
                  style={[
                    styles.specialtyPill,
                    isSelected && styles.specialtyPillSelected,
                  ]}
                  onPress={() => setActiveDoctorSpecialty(spec)}
                  activeOpacity={0.75}
                >
                  <Text
                    style={[
                      styles.specialtyPillText,
                      isSelected && styles.specialtyPillTextSelected,
                    ]}
                  >
                    {spec === 'All' ? t('common.all', 'All') : t(spec, spec)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {allDoctorsLoading ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator color={Colors.light.primary} />
              <Text style={styles.loadingText}>
                {t('common.loading', 'Loading doctors directory...')}
              </Text>
            </View>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.cardsScrollContent}
            >
              {filteredAllDoctors.map((doc) => {
                const docName = formatDoctorName(doc.user?.name || 'Healthcare Professional');
                const docSpecialty = getDoctorSpecialty(doc);
                const docSystem = getDoctorMedicalSystem(doc);
                const avatarUrl = getDoctorAvatarUrl(doc);

                return (
                  <LinearGradient
                    key={doc.id}
                    colors={['#252a67', '#3b4a8f', '#14B8A6']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.allDocGradientBorder}
                  >
                    <TouchableOpacity
                      style={styles.allDoctorCardInner}
                      onPress={() => handleBookDoctor(doc)}
                      activeOpacity={0.85}
                    >
                      {/* SQUARE DOCTOR IMAGE (NOT CIRCLE) */}
                      <View style={styles.squareAvatarContainer}>
                        {avatarUrl ? (
                          <Image
                            source={{ uri: avatarUrl }}
                            style={styles.squareDoctorImage}
                            resizeMode="cover"
                          />
                        ) : (
                          <LinearGradient
                            colors={['#1B3A8C', '#14B8A6']}
                            style={styles.squareFallbackGradient as any}
                          >
                            <Text style={styles.squareFallbackText}>
                              {getDoctorInitials(docName)}
                            </Text>
                          </LinearGradient>
                        )}
                        <View style={styles.squareOnlineDot} />
                      </View>

                      {/* Doctor Info */}
                      <View style={styles.compactDocInfo}>
                        <Text style={styles.compactDocName} numberOfLines={1}>
                          {docName}
                        </Text>
                        <Text style={styles.compactDocSpecialty} numberOfLines={1}>
                          {docSpecialty}
                        </Text>

                        {/* Medical System Badge */}
                        <View
                          style={[
                            styles.homeDocSysBadge,
                            {
                              backgroundColor: docSystem.bgColor,
                              borderColor: docSystem.borderColor,
                              alignSelf: 'flex-start',
                              marginVertical: 2,
                            },
                          ]}
                        >
                          <Icon name={docSystem.icon} size={8} color={docSystem.textColor} />
                          <Text style={[styles.homeDocSysText, { color: docSystem.textColor, fontSize: 9 }]}>
                            {docSystem.label}
                          </Text>
                        </View>

                        {/* Live Status Pill matching Web */}
                        {Boolean(doc.liveStatus?.isLive || (doc as any).isLive) ? (
                          <View style={[styles.homeDocLivePill, { alignSelf: 'flex-start', marginVertical: 3 }]}>
                            <View style={styles.homeDocLiveDot} />
                            <Text style={styles.homeDocLiveText}>Live Now</Text>
                          </View>
                        ) : Boolean(doc.liveStatus ? doc.liveStatus.isAvailable : (doc.isAvailable ?? true)) ? (
                          <View style={[styles.homeDocAvailPill, { alignSelf: 'flex-start', marginVertical: 3 }]}>
                            <View style={styles.homeDocAvailDot} />
                            <Text style={styles.homeDocAvailText}>Available today</Text>
                          </View>
                        ) : null}

                        <Text style={styles.compactDocClinic} numberOfLines={1}>
                          {doc.clinic?.clinicName || 'Clinic Partner'}
                        </Text>

                        <View style={styles.compactDocBottom}>
                          <View style={styles.ratingBadgeSm}>
                            <Icon name="star" size={10} color="#EAB308" />
                            <Text style={styles.ratingTextSm}>{doc.rating ?? 4.8}</Text>
                          </View>
                          <Text style={styles.compactDocFee}>{'\u20B9'}{doc.fee ?? 400}</Text>
                        </View>
                      </View>
                    </TouchableOpacity>
                  </LinearGradient>
                );
              })}
            </ScrollView>
          )}
        </View>

        {/* ================= 5. TREATMENTS (GRADIENT BORDER) ================= */}
        <View
          style={styles.sectionContainer}
          onLayout={(e) => {
            treatmentsYRef.current = e.nativeEvent.layout.y;
          }}
        >
          <View style={styles.sectionHeader}>
            <View>
              <Text style={styles.sectionTitle}>
                {t('section.treatments', 'Treatments & Systems')}
              </Text>
              <Text style={styles.sectionSubtitle}>
                {t('section.treatmentsSub', 'Holistic & specialized healthcare')}
              </Text>
            </View>
          </View>

          <View style={styles.treatmentsRow}>
            {/* Homeopathy */}
            <LinearGradient
              colors={['#252a67', '#3b4a8f', '#14B8A6']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.treatmentGradientBorder}
            >
              <TouchableOpacity
                style={styles.treatmentCardInner}
                onPress={() => runSearch('Homeopathy', selectedLocation)}
                activeOpacity={0.8}
              >
                <Image
                  source={TREATMENT_LOCAL_IMAGES.homeopathy}
                  style={styles.treatmentImage}
                  resizeMode="cover"
                />
                <View style={styles.treatmentOverlay}>
                  <Text style={styles.treatmentTitle}>
                    {t('treatment.homeopathy', 'Homeopathy')}
                  </Text>
                  <Text style={styles.treatmentSub}>
                    {t('treatment.homeopathyDesc', 'Gentle healing')}
                  </Text>
                </View>
              </TouchableOpacity>
            </LinearGradient>

            {/* Allopathy */}
            <LinearGradient
              colors={['#252a67', '#3b4a8f', '#14B8A6']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.treatmentGradientBorder}
            >
              <TouchableOpacity
                style={styles.treatmentCardInner}
                onPress={() => runSearch('Allopathy', selectedLocation)}
                activeOpacity={0.8}
              >
                <Image
                  source={TREATMENT_LOCAL_IMAGES.allopathy}
                  style={styles.treatmentImage}
                  resizeMode="cover"
                />
                <View style={styles.treatmentOverlay}>
                  <Text style={styles.treatmentTitle}>
                    {t('treatment.allopathy', 'Allopathy')}
                  </Text>
                  <Text style={styles.treatmentSub}>
                    {t('treatment.allopathyDesc', 'Modern medicine')}
                  </Text>
                </View>
              </TouchableOpacity>
            </LinearGradient>

            {/* Ayurveda */}
            <LinearGradient
              colors={['#252a67', '#3b4a8f', '#14B8A6']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.treatmentGradientBorder}
            >
              <TouchableOpacity
                style={styles.treatmentCardInner}
                onPress={() => runSearch('Ayurveda', selectedLocation)}
                activeOpacity={0.8}
              >
                <Image
                  source={TREATMENT_LOCAL_IMAGES.ayurveda}
                  style={styles.treatmentImage}
                  resizeMode="cover"
                />
                <View style={styles.treatmentOverlay}>
                  <Text style={styles.treatmentTitle}>
                    {t('treatment.ayurvedic', 'Ayurveda')}
                  </Text>
                  <Text style={styles.treatmentSub}>
                    {t('treatment.ayurvedicDesc', 'Natural balance')}
                  </Text>
                </View>
              </TouchableOpacity>
            </LinearGradient>
          </View>
        </View>

        {/* ================= 6. FEATURED CLINICS (GRADIENT BORDER + CLOUDINARY LOGO) ================= */}
        <View style={styles.sectionContainer}>
          <View style={styles.sectionHeader}>
            <View>
              <Text style={styles.sectionTitle}>
                {t('section.featuredClinics', 'Featured Clinics')}
              </Text>
              <Text style={styles.sectionSubtitle}>
                {t('section.featuredClinicsSub', 'Modern facilities & live token queues')}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() =>
                router.push({
                  pathname: '/clinics',
                  params: { filter: 'featured' },
                })
              }
              activeOpacity={0.7}
            >
              <Text style={styles.viewAllText}>{t('common.viewAll', 'View All →')}</Text>
            </TouchableOpacity>
          </View>

          {featClinicsLoading ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator color={Colors.light.primary} />
              <Text style={styles.loadingText}>
                {t('common.loading', 'Loading featured clinics...')}
              </Text>
            </View>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.cardsScrollContent}
            >
              {(featuredClinics ?? []).map((clinic) => {
                const logoUrl = getClinicLogoUrl(clinic);
                const cName = clinic.clinicName || 'Clinic Center';

                return (
                  <LinearGradient
                    key={clinic.id}
                    colors={['#252a67', '#3b4a8f', '#14B8A6']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.featuredClinicGradientBorder}
                  >
                    <TouchableOpacity
                      style={styles.clinicCardInner}
                      onPress={() =>
                        router.push({
                          pathname: '/clinic/[id]' as any,
                          params: { id: clinic.id },
                        })
                      }
                      activeOpacity={0.85}
                    >
                      {/* Clinic Cover / Cloudinary Logo */}
                      <View style={styles.clinicImageContainer}>
                        {logoUrl ? (
                          <Image
                            source={{ uri: logoUrl }}
                            style={styles.clinicCoverImage}
                            resizeMode="cover"
                          />
                        ) : (
                          <LinearGradient
                            colors={['#14B8A6', '#0D9488']}
                            style={styles.clinicLogoFallback as any}
                          >
                            <Icon name="building" size={28} color="#FFFFFF" />
                            <Text style={styles.clinicFallbackText}>
                              {getClinicInitials(cName)}
                            </Text>
                          </LinearGradient>
                        )}
                        <View style={styles.clinicDoctorsBadge}>
                          <Icon name="stethoscope" size={10} color="#FFFFFF" />
                          <Text style={styles.clinicDoctorsBadgeText}>
                            {clinic.doctorsCount ?? 8} {t('common.doctors', 'Doctors')}
                          </Text>
                        </View>
                      </View>

                      {/* Info */}
                      <View style={styles.clinicCardContent}>
                        <Text style={styles.clinicCardTitle} numberOfLines={1}>
                          {cName}
                        </Text>

                        <View style={styles.clinicCardLocationRow}>
                          <Icon name="map-pin" size={11} color="#16A34A" />
                          <Text style={styles.clinicCardLocationText} numberOfLines={1}>
                            {clinic.city || 'Dubrajpur'}, {clinic.address || 'Birbhum'}
                          </Text>
                        </View>

                        {clinic.specialties && clinic.specialties.length > 0 ? (
                          <View style={styles.clinicTagsRow}>
                            {clinic.specialties.slice(0, 2).map((tag) => (
                              <View key={tag} style={styles.clinicTagPill}>
                                <Text style={styles.clinicTagText}>{tag}</Text>
                              </View>
                            ))}
                          </View>
                        ) : null}

                        <View style={styles.clinicCardFooter}>
                          <View style={styles.ratingBadge}>
                            <Icon name="star" size={11} color="#EAB308" />
                            <Text style={styles.ratingText}>{clinic.rating ?? 4.8}</Text>
                          </View>

                          <View style={styles.viewClinicBtn}>
                            <Text style={styles.viewClinicBtnText}>{t('common.view', 'View')}</Text>
                            <Icon name="chevron-right" size={12} color={Colors.light.primary} />
                          </View>
                        </View>
                      </View>
                    </TouchableOpacity>
                  </LinearGradient>
                );
              })}
            </ScrollView>
          )}
        </View>

        {/* ================= 7. ALL CLINICS (GRADIENT BORDER) ================= */}
        <View style={styles.sectionContainer}>
          <View style={styles.sectionHeader}>
            <View>
              <Text style={styles.sectionTitle}>{t('section.allClinics', 'All Clinics')}</Text>
              <Text style={styles.sectionSubtitle}>
                {t('section.allClinicsSub', 'Complete chamber directory near you')}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() =>
                router.push({
                  pathname: '/clinics',
                  params: { filter: 'all' },
                })
              }
              activeOpacity={0.7}
            >
              <Text style={styles.viewAllText}>{t('common.viewAll', 'View All →')}</Text>
            </TouchableOpacity>
          </View>

          {allClinicsLoading ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator color={Colors.light.primary} />
              <Text style={styles.loadingText}>
                {t('common.loading', 'Loading all clinics...')}
              </Text>
            </View>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.cardsScrollContent}
            >
              {(allClinics ?? []).map((clinic) => {
                const logoUrl = getClinicLogoUrl(clinic);
                const cName = clinic.clinicName || 'Health Center';

                return (
                  <LinearGradient
                    key={clinic.id}
                    colors={['#252a67', '#3b4a8f', '#14B8A6']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.allClinicGradientBorder}
                  >
                    <TouchableOpacity
                      style={styles.allClinicCardInner}
                      onPress={() =>
                        router.push({
                          pathname: '/clinic/[id]' as any,
                          params: { id: clinic.id },
                        })
                      }
                      activeOpacity={0.85}
                    >
                      {logoUrl ? (
                        <Image
                          source={{ uri: logoUrl }}
                          style={styles.allClinicCoverImage}
                          resizeMode="cover"
                        />
                      ) : (
                        <LinearGradient
                          colors={['#14B8A6', '#0D9488']}
                          style={styles.allClinicCoverFallback as any}
                        >
                          <Icon name="building" size={24} color="#FFFFFF" />
                          <Text style={styles.allClinicFallbackText}>
                            {getClinicInitials(cName)}
                          </Text>
                        </LinearGradient>
                      )}
                      <View style={styles.allClinicOverlay}>
                        <Text style={styles.allClinicTitle} numberOfLines={1}>
                          {cName}
                        </Text>
                        <Text style={styles.allClinicSub} numberOfLines={1}>
                          {clinic.city || 'Chamber'} • {clinic.doctorsCount ?? 5}{' '}
                          {t('common.doctors', 'Docs')}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  </LinearGradient>
                );
              })}
            </ScrollView>
          )}
        </View>

        {/* ================= 7B. ONLINE MEDICINE DELIVERY PROMO CARD (MATCHES WEB) ================= */}
        <View style={styles.sectionContainer}>
          <TouchableOpacity
            onPress={() => router.push('/online-pharmacies' as any)}
            activeOpacity={0.9}
            accessibilityLabel="Explore Online Medicine Delivery Pharmacies"
          >
            <LinearGradient
              colors={['#EAF9F7', '#EFF6FF']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0.8 }}
              style={styles.medicinePromoCard}
            >
              <View style={styles.medicinePromoLeft}>
                <View style={styles.medicinePromoBadge}>
                  <Icon name="pill" size={11} color="#115E59" />
                  <Text style={styles.medicinePromoBadgeText}>DoctorContact</Text>
                </View>

                <Text style={styles.medicinePromoTitle}>
                  Online Medicine{'\n'}
                  <Text style={styles.medicinePromoTitleHighlight}>Delivery</Text>
                </Text>

                <Text style={styles.medicinePromoDesc}>
                  Find trusted pharmacies and clinics offering online medicine delivery near you.
                </Text>

                <View style={styles.medicinePromoFeatures}>
                  <View style={styles.medicinePromoFeatureItem}>
                    <Icon name="pill" size={11} color="#0D9488" />
                    <Text style={styles.medicinePromoFeatureText}>Trusted Medicines</Text>
                  </View>
                  <View style={styles.medicinePromoFeatureItem}>
                    <Icon name="truck" size={11} color="#0D9488" />
                    <Text style={styles.medicinePromoFeatureText}>Home Delivery</Text>
                  </View>
                </View>

                <View style={styles.medicinePromoCta}>
                  <Text style={styles.medicinePromoCtaText}>Explore Online Pharmacies</Text>
                  <Icon name="arrow-right" size={12} color="#FFFFFF" />
                </View>
              </View>

              <View style={styles.medicinePromoRight}>
                <Image
                  source={require('../../assets/ss.png')}
                  style={styles.medicinePromoImage}
                  resizeMode="contain"
                />
              </View>
            </LinearGradient>
          </TouchableOpacity>
        </View>

        {/* ================= 8. LABS & AMBULANCE (GRADIENT BORDER) ================= */}
        <View style={styles.sectionContainer}>
          <View style={styles.labsAmbulanceGrid}>
            {/* Labs Card */}
            <LinearGradient
              colors={['#252a67', '#3b4a8f', '#14B8A6']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.emergencyGradientBorder}
            >
              <View style={styles.labCardInner}>
                <View style={styles.emergencyTopRow}>
                  <Image
                    source={EMERGENCY_LOCAL_IMAGES.labs}
                    style={styles.emergencyImgThumb}
                    resizeMode="cover"
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.emergencyCardTitlePurple}>
                      {t('quick.diagnosticLabs', 'Diagnostic Labs')}
                    </Text>
                    <Text style={styles.emergencyCardDesc}>
                      {t(
                        'quick.diagnosticLabsDesc',
                        'Accurate pathology reports & sample collection.'
                      )}
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  style={styles.labBtn}
                  onPress={() => router.push('/labs')}
                  activeOpacity={0.8}
                >
                  <Text style={styles.labBtnText}>{t('common.bookTest', 'Book Lab Test')}</Text>
                </TouchableOpacity>
              </View>
            </LinearGradient>

            {/* Ambulance Card */}
            <LinearGradient
              colors={['#252a67', '#3b4a8f', '#14B8A6']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.emergencyGradientBorder}
            >
              <TouchableOpacity
                style={styles.ambCardInner}
                onPress={() => router.push('/ambulances' as any)}
                activeOpacity={0.85}
              >
                <View style={styles.emergencyTopRow}>
                  <Image
                    source={EMERGENCY_LOCAL_IMAGES.ambulance}
                    style={styles.emergencyImgThumb}
                    resizeMode="cover"
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.emergencyCardTitleRed}>
                      {t('section.ambulance247', '24×7 Ambulance')}
                    </Text>
                    <Text style={styles.emergencyCardDesc}>
                      {t(
                        'section.ambulanceSub',
                        'Rapid emergency response with medical support.'
                      )}
                    </Text>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                  <TouchableOpacity
                    style={[styles.ambBtn, { flex: 1, backgroundColor: '#252A67' }]}
                    onPress={() => router.push('/ambulances' as any)}
                    activeOpacity={0.8}
                  >
                    <Icon name="ambulance" size={14} color="#FFFFFF" />
                    <Text style={styles.ambBtnText}>
                      {t('section.findAmbulance', 'Find Ambulance')}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.ambBtn, { flex: 0.9, backgroundColor: '#DC2626' }]}
                    onPress={handleCall}
                    activeOpacity={0.8}
                  >
                    <Icon name="phone" size={14} color="#FFFFFF" />
                    <Text style={styles.ambBtnText}>
                      {t('section.callAmbulance', 'Call 108')}
                    </Text>
                  </TouchableOpacity>
                </View>
              </TouchableOpacity>
            </LinearGradient>
          </View>
        </View>

        {/* ================= 9. COMPLETE WEB-ALIGNED FOOTER ================= */}
        <View style={styles.footerContainer}>
          {/* DEWASI GROUP PARTNERSHIP & INITIATIVE BANNER */}
          <LinearGradient
            colors={['#252a67', '#1E2356']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.initiativeBanner}
          >
            <View style={styles.initiativeTopRow}>
              {/* Dewasi Group Box */}
              <View style={styles.initiativeBrandBox}>
                <View style={styles.initiativeLogoWrap}>
                  <Image
                    source={require('../../assets/main.png')}
                    style={styles.initiativeLogoImg}
                    resizeMode="contain"
                  />
                </View>
                <View style={styles.initiativeTextCol}>
                  <Text style={styles.initiativeSub}>
                    {t('footer.initiativeBy', 'AN INITIATIVE BY')}
                  </Text>
                  <Text style={styles.initiativeMain}>Dewasi Group</Text>
                </View>
              </View>

              {/* Elegant connector badge */}
              <View style={styles.connectorPill}>
                <Text style={styles.connectorText}>{t('footer.healthcare', 'Healthcare')}</Text>
              </View>

              {/* Doctor Contact Box */}
              <View style={styles.initiativeBrandBox}>
                <View style={styles.initiativeLogoWrap}>
                  <Image
                    source={require('../../assets/logo-icon.png')}
                    style={styles.initiativeLogoImg}
                    resizeMode="contain"
                  />
                </View>
                <View style={styles.initiativeTextCol}>
                  <Text style={styles.initiativeSub}>
                    {t('footer.poweredPlatform', 'POWERED PLATFORM')}
                  </Text>
                  <Text style={styles.initiativeMain}>Doctor Contact</Text>
                </View>
              </View>
            </View>

            <Text style={styles.initiativeSummary}>
              {t(
                'footer.taglineDesc',
                'Unifying clinics, specialists, diagnostic centers, and real-time patient queues across Bengal.'
              )}
            </Text>
          </LinearGradient>

          {/* Quick Links Sections */}
          <View style={styles.footerLinksGrid}>
            {/* For Patients */}
            <View style={styles.footerCol}>
              <Text style={styles.footerColTitle}>
                {t('footer.forPatients', 'For Patients')}
              </Text>
              <TouchableOpacity
                onPress={() => router.push('/doctors')}
                style={styles.footerLink}
              >
                <Text style={styles.footerLinkText}>
                  {t('quick.findDoctors', 'Find Doctors')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => router.push('/clinics')}
                style={styles.footerLink}
              >
                <Text style={styles.footerLinkText}>
                  {t('footer.exploreClinics', 'Explore Clinics')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => router.push('/(auth)')}
                style={styles.footerLink}
              >
                <Text style={styles.footerLinkText}>
                  {t('footer.liveQueueTokens', 'Live Queue Tokens')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => router.push('/labs')}
                style={styles.footerLink}
              >
                <Text style={styles.footerLinkText}>
                  {t('footer.diagnosticTests', 'Diagnostic Tests')}
                </Text>
              </TouchableOpacity>
            </View>

            {/* For Providers */}
            <View style={styles.footerCol}>
              <Text style={styles.footerColTitle}>
                {t('footer.forProviders', 'For Providers')}
              </Text>
              <TouchableOpacity
                onPress={() => router.push('/(auth)')}
                style={styles.footerLink}
              >
                <Text style={styles.footerLinkText}>
                  {t('footer.doctorPortal', 'Doctor Portal')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => router.push('/(auth)')}
                style={styles.footerLink}
              >
                <Text style={styles.footerLinkText}>
                  {t('footer.clinicChamber', 'Clinic Chamber')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => router.push('/(auth)')}
                style={styles.footerLink}
              >
                <Text style={styles.footerLinkText}>
                  {t('nav.receptionist', 'Receptionist')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => router.push('/(auth)')}
                style={styles.footerLink}
              >
                <Text style={styles.footerLinkText}>
                  {t('footer.diagnosticCenter', 'Diagnostic Center')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Emergency & Support Contact Bar */}
          <View style={styles.contactSupportCard}>
            <Text style={styles.contactSupportTitle}>
              {t('footer.helpdesk', '24/7 Patient Helpdesk')}
            </Text>
            <View style={styles.contactButtonsRow}>
              <TouchableOpacity
                style={styles.contactBtnCall}
                onPress={handleCall}
                activeOpacity={0.8}
              >
                <Icon name="phone" size={14} color="#FFFFFF" />
                <Text style={styles.contactBtnText}>+91 86170 70636</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.contactBtnWa}
                onPress={handleWhatsApp}
                activeOpacity={0.8}
              >
                <Icon name="message-circle" size={14} color="#FFFFFF" />
                <Text style={styles.contactBtnText}>WhatsApp</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Copyright & Legal Bar */}
          <View style={styles.bottomBar}>
            <View style={styles.copyrightRow}>
              <Icon name="shield-check" size={13} color="#10B981" />
              <Text style={styles.copyrightText}>
                © 2026 Doctor Contact. {t('footer.rightsReserved', 'All rights reserved.')}
              </Text>
            </View>
            <View style={styles.legalLinksRow}>
              <TouchableOpacity
                onPress={() => Linking.openURL('https://doctorcontact.com/privacy').catch(() => {})}
              >
                <Text style={styles.legalLinkText}>
                  {t('footer.privacyPolicy', 'Privacy Policy')}
                </Text>
              </TouchableOpacity>
              <Text style={styles.legalDot}>•</Text>
              <TouchableOpacity
                onPress={() => Linking.openURL('https://doctorcontact.com/terms').catch(() => {})}
              >
                <Text style={styles.legalLinkText}>
                  {t('footer.termsConditions', 'Terms of Service')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Developer Attribution — Modern, Clean & Professional */}
          <View style={styles.devCreditContainer}>
            <TouchableOpacity
              onPress={() => Linking.openURL('https://sctecnoit.in').catch(() => {})}
              activeOpacity={0.88}
              style={styles.devCreditTouchable}
            >
              <View style={styles.devCreditCard}>
                <View style={styles.devCreditTopRow}>
                  <Text style={styles.devCreditEyebrow}>DESIGNED &amp; DEVELOPED BY</Text>
                  <View style={styles.devCreditPill}>
                    <Text style={styles.devCreditPillText}>sctecnoit.in</Text>
                    <Icon name="arrow-up-right" size={10} color="#1C63E7" />
                  </View>
                </View>

                <View style={styles.devCreditMainRow}>
                  <View style={styles.devCreditLogoWrap}>
                    <Image
                      source={require('../../assets/sctecnoit-logo.jpg')}
                      style={styles.devCreditLogo}
                      resizeMode="contain"
                    />
                  </View>
                  <View style={styles.devCreditInfoCol}>
                    <Text style={styles.devCreditName}>SCTECNOIT</Text>
                    <Text style={styles.devCreditTagline}>Ideas • Technology • Growth</Text>
                  </View>
                </View>
              </View>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAwareScrollView>

      {/* ================= VOICE SEARCH OVERLAY (BRANDED) ================= */}
      <VoiceSearchOverlay
        open={voiceModalVisible}
        onClose={() => setVoiceModalVisible(false)}
        onResult={(text) => {
          setSearchQuery(text);
          runSearch(text, selectedLocation);
        }}
        locale={language}
      />

      {/* ================= LOCATION SELECTION MODAL (DYNAMIC BACKEND DATA) ================= */}
      <Modal
        visible={locationModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setLocationModalVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setLocationModalVisible(false)}
        >
          <View style={styles.locationModalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {t('common.selectLocation', 'Select City / Location')}
              </Text>
              <TouchableOpacity onPress={() => setLocationModalVisible(false)}>
                <Icon name="x" size={20} color={Colors.light.ink600} />
              </TouchableOpacity>
            </View>

            {/* GPS Auto-Detect Location Button */}
            <TouchableOpacity
              style={styles.currentLocationBtn}
              onPress={handleDetectCurrentLocation}
              disabled={detectingLocation}
              activeOpacity={0.8}
            >
              <View style={styles.currentLocationIconWrap}>
                {detectingLocation ? (
                  <ActivityIndicator size="small" color="#1B3A8C" />
                ) : (
                  <Icon name="map-pin" size={16} color="#1B3A8C" />
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.currentLocationTitle}>
                  {detectingLocation
                    ? t('location.detecting', 'Detecting GPS location...')
                    : t('location.useCurrent', 'Use Current Location')}
                </Text>
                <Text style={styles.currentLocationSub}>
                  {t('location.useCurrentSub', 'Auto-detect your city to find nearby clinics')}
                </Text>
              </View>
              <Icon name="chevron-right" size={15} color="#94A3B8" />
            </TouchableOpacity>

            <View style={styles.locationDivider} />

            <ScrollView style={{ maxHeight: 300 }} showsVerticalScrollIndicator={false}>
              {(searchLocations || FALLBACK_LOCATIONS).map((loc) => {
                const locName = typeof loc === 'string' ? loc : loc.nameEn;
                const locId = typeof loc === 'string' ? loc : loc.id;
                const isSelected = selectedLocation === locName;
                const displayName =
                  locName === 'All Cities' || locName === 'All Locations'
                    ? t('common.allLocations', 'All Locations')
                    : locName;
                return (
                  <TouchableOpacity
                    key={locId || locName}
                    style={[
                      styles.modalLocationItem,
                      isSelected && styles.modalLocationItemActive,
                    ]}
                    onPress={() => {
                      setSelectedLocation(locName);
                      setLocationModalVisible(false);
                    }}
                  >
                    <Icon
                      name="map-pin"
                      size={16}
                      color={isSelected ? Colors.light.primary : Colors.light.ink400}
                    />
                    <Text
                      style={[
                        styles.modalLocationText,
                        isSelected && styles.modalLocationTextActive,
                      ]}
                    >
                      {displayName}
                    </Text>
                    {isSelected && (
                      <Icon name="check-circle" size={16} color={Colors.light.primary} />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* ================= HAMBURGER NAVIGATION DRAWER ================= */}
      <NavDrawerModal
        visible={navDrawerVisible}
        onClose={() => setNavDrawerVisible(false)}
        onSelectSection={handleSelectDrawerSection}
        onHomePress={() => scrollRef.current?.scrollTo?.({ y: 0, animated: true })}
      />

      {/* ================= USER PROFILE & SETTINGS MODAL ================= */}
      <ProfileMenuModal
        visible={profileModalVisible}
        onClose={() => setProfileModalVisible(false)}
      />

      {/* ================= PLATFORM GLOBAL ANNOUNCEMENTS MODAL ================= */}
      <AnnouncementsModal
        visible={announcementsModalVisible}
        onClose={() => setAnnouncementsModalVisible(false)}
        selectedId={params?.announcementId}
      />

      {/* ================= DOUBLE-BACK HINT PILL ================= */}
      {showBackExitHint && (
        <View style={styles.backHintToastWrap} pointerEvents="none">
          <View style={styles.backHintToast}>
            <Icon name="info" size={14} color="#FFFFFF" />
            <Text style={styles.backHintToastText}>
              {t('common.pressBackAgainExit', 'Press back again to exit')}
            </Text>
          </View>
        </View>
      )}

      {/* ================= EXIT CONFIRMATION POPUP ================= */}
      <Modal
        visible={exitModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setExitModalVisible(false);
          lastBackPressRef.current = 0;
        }}
      >
        <Pressable
          style={styles.exitBackdrop}
          onPress={() => {
            setExitModalVisible(false);
            lastBackPressRef.current = 0;
          }}
        >
          <Pressable style={styles.exitCard} onPress={(e) => e.stopPropagation()}>
            <LinearGradient
              colors={['#1C63E7', '#16A34A']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.exitAccentBar as any}
            />
            <View style={styles.exitBody}>
              <View style={styles.exitIconCircle}>
                <Image
                  source={require('../../assets/logo-icon.png')}
                  style={styles.exitLogoIcon}
                  resizeMode="contain"
                />
              </View>
              <Text style={styles.exitTitle}>
                {t('common.exitAppTitle', 'Exit Doctor Contact?')}
              </Text>
              <Text style={styles.exitMessage}>
                {t(
                  'common.exitAppMessage',
                  'Are you sure you want to exit the application?'
                )}
              </Text>

              <View style={styles.exitButtonsRow}>
                <TouchableOpacity
                  style={styles.exitNoBtn}
                  onPress={() => {
                    setExitModalVisible(false);
                    lastBackPressRef.current = 0;
                  }}
                  activeOpacity={0.8}
                >
                  <Text style={styles.exitNoBtnText}>{t('common.no', 'No, Stay')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.exitYesBtn}
                  onPress={() => {
                    setExitModalVisible(false);
                    lastBackPressRef.current = 0;
                    BackHandler.exitApp();
                  }}
                  activeOpacity={0.85}
                >
                  <Text style={styles.exitYesBtnText}>{t('common.yesExit', 'Yes, Exit')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <BrandedAlertModal
        visible={alertModal.visible}
        variant={alertModal.variant}
        icon={alertModal.icon}
        title={alertModal.title}
        message={alertModal.message}
        badgeLabel={alertModal.badgeLabel}
        highlights={alertModal.highlights}
        primaryLabel={alertModal.primaryLabel}
        secondaryLabel={alertModal.secondaryLabel}
        onPrimary={alertModal.onPrimary ?? closeAlertModal}
        onSecondary={alertModal.onSecondary ?? closeAlertModal}
        onClose={closeAlertModal}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  logoTouchable: {
    paddingVertical: 2,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerLogoIconBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 2,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.08,
        shadowRadius: 2,
      },
      android: {
        elevation: 1,
      },
    }),
  },
  headerLogoIcon: {
    width: 55,
    height: 55,
  },
  headerLogo: {
    width: 150,
    height: 50,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  announcementBtn: {
    position: 'relative',
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F0FDFA',
    borderWidth: 1.5,
    borderColor: '#99F6E4',
    justifyContent: 'center',
    alignItems: 'center',
    ...Shadows.sm,
  },
  announcementIconBox: {
    position: 'relative',
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  announcementBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 17,
    height: 17,
    borderRadius: 8.5,
    backgroundColor: '#EF4444',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 3,
  },
  announcementBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
    lineHeight: 11,
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFF1F2',
    borderColor: '#FECDD3',
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#E11D48',
  },
  liveText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#E11D48',
    textTransform: 'uppercase',
  },
  profileBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#0F1B33',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    ...Shadows.sm,
  },
  profileBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  menuBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  scrollContent: {
    paddingBottom: 40,
  },

  /* Hero Section */
  heroSection: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.four,
    paddingBottom: Spacing.three,
  },
  eyebrowBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EFF6FF',
    borderColor: '#DBEAFE',
    borderWidth: 1,
    borderRadius: Radius.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 8,
  },
  eyebrowText: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.light.primaryLight,
    letterSpacing: 0.4,
  },
  heroTitle: {
    fontSize: 26,
    fontWeight: '900',
    color: '#12295E',
    lineHeight: 32,
    letterSpacing: -0.5,
  },
  heroTitleAccent: {
    color: '#5CA904',
  },
  heroSubtitle: {
    fontSize: 12,
    color: Colors.light.ink600,
    lineHeight: 18,
    marginTop: 6,
    marginBottom: Spacing.three,
  },

  /* Search Pill */
  searchCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 6,
    ...Shadows.md,
  },
  locationSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: '#F8FAFC',
    borderRadius: Radius.lg,
  },
  locationText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: Colors.light.ink900,
  },
  searchDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 4,
  },
  searchInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: Colors.light.ink900,
    paddingVertical: 4,
  },
  micBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#EFF6FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  searchActionBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.light.primary,
    justifyContent: 'center',
    alignItems: 'center',
    ...Shadows.sm,
  },
  popularRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
  },
  popularLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.light.ink500,
  },
  popularChips: {
    gap: 6,
  },
  chip: {
    backgroundColor: '#EFF6FF',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  chipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#1E40AF',
  },

  /* 2. Quick Cards in Same Row with Gradient Border & Spacing */
  sectionContainer: {
    marginTop: Spacing.four,
    paddingHorizontal: Spacing.four,
  },
  quickLinksGrid: {
    gap: 12,
  },
  quickLinksRow: {
    flexDirection: 'row',
    gap: 12,
  },
  quickCardGradientBorder: {
    flex: 1,
    borderRadius: 20,
    padding: 3, // p-[3px] gradient border
    ...Shadows.sm,
  },
  quickCardInnerDoctor: {
    backgroundColor: '#EAF2FF',
    borderRadius: 17,
    padding: 14,
    minHeight: 228,
    justifyContent: 'space-between',
  },
  quickCardInnerClinic: {
    backgroundColor: '#E8F8F5',
    borderRadius: 17,
    padding: 14,
    minHeight: 228,
    justifyContent: 'space-between',
  },
  quickCardInnerLab: {
    backgroundColor: '#FAF5FF',
    borderRadius: 17,
    padding: 14,
    minHeight: 228,
    justifyContent: 'space-between',
  },
  quickCardInnerHospital: {
    backgroundColor: '#FFFBEB',
    borderRadius: 17,
    padding: 14,
    minHeight: 228,
    justifyContent: 'space-between',
  },
  quickImageWrapper: {
    height: 106, // Enlarged from 72 to 106 for full image visibility
    width: '100%',
    borderRadius: Radius.lg,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    position: 'relative',
    marginBottom: 10, // Breathing room gap between image and text
  },
  quickImage: {
    width: '100%',
    height: '100%',
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    ...Platform.select({
      web: {
        objectPosition: 'top' as any,
        objectFit: 'cover' as any,
      },
    }),
  },
  quickBadgeDoctor: {
    position: 'absolute',
    top: 7,
    right: 7,
    backgroundColor: Colors.light.primary,
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  quickBadgeClinic: {
    position: 'absolute',
    top: 7,
    right: 7,
    backgroundColor: '#0D9488',
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  quickBadgeLab: {
    position: 'absolute',
    top: 7,
    right: 7,
    backgroundColor: '#7C3AED',
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  hospitalFloatingBadge: {
    position: 'absolute',
    top: 7,
    right: 7,
    backgroundColor: 'rgba(254, 243, 199, 0.95)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  hospitalFloatingBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#B45309',
  },
  quickCardBody: {
    marginTop: 4,
  },
  quickTitleDoctor: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F1B33',
  },
  quickTitleClinic: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F1B33',
  },
  quickTitleLab: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F1B33',
  },
  quickTitleHospital: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F1B33',
  },
  quickDesc: {
    fontSize: 11,
    color: Colors.light.ink600,
    marginTop: 2,
    lineHeight: 15,
  },
  quickCardFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 8,
  },
  quickArrowCircleDoctor: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: Colors.light.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  quickArrowCircleClinic: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#0D9488',
    justifyContent: 'center',
    alignItems: 'center',
  },
  quickArrowCircleLab: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#7C3AED',
    justifyContent: 'center',
    alignItems: 'center',
  },
  comingSoonPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF3C7',
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  comingSoonPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#B45309',
    textTransform: 'uppercase',
  },

  /* Section Header */
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginBottom: Spacing.three,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F1B33',
  },
  sectionSubtitle: {
    fontSize: 12,
    color: Colors.light.ink500,
    marginTop: 2,
  },
  viewAllText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.light.primary,
  },
  loadingBox: {
    padding: Spacing.four,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  loadingText: {
    fontSize: 12,
    color: Colors.light.ink500,
  },

  /* 3. Featured Doctor Card With Gradient Border */
  cardsScrollContent: {
    gap: Spacing.three,
    paddingRight: Spacing.two,
  },
  featuredDocGradientBorder: {
    width: 224,
    borderRadius: 22,
    padding: 3, // p-[3px]
    ...Shadows.sm,
  },
  doctorCardInner: {
    backgroundColor: '#FFFFFF',
    borderRadius: 19,
    overflow: 'hidden',
  },
  doctorImageContainer: {
    height: 135,
    width: '100%',
    backgroundColor: '#F1F5F9',
    position: 'relative',
    overflow: 'hidden',
  },
  doctorCoverImage: {
    width: '100%',
    height: '100%',
    ...Platform.select({
      web: {
        objectPosition: 'center 20%' as any,
        objectFit: 'cover' as any,
      },
    }),
  },
  doctorAvatarFallback: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarFallbackText: {
    fontSize: 32,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  verifiedFloatingBadge: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    zIndex: 2,
    backgroundColor: 'rgba(21, 128, 61, 0.95)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingVertical: 3,
    paddingHorizontal: 6,
    borderRadius: Radius.full,
  },
  verifiedFloatingText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  expFloatingBadge: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    zIndex: 2,
    backgroundColor: 'rgba(15, 27, 51, 0.85)',
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: Radius.md,
  },
  expFloatingText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '700',
  },
  doctorCardContent: {
    padding: 12,
  },
  doctorName: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F1B33',
  },
  doctorSpecialty: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.light.primary,
    marginTop: 2,
  },
  homeDocSysBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingVertical: 1.5,
    paddingHorizontal: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
    alignSelf: 'flex-start',
    marginTop: 3,
  },
  homeDocSysText: {
    fontSize: 9.5,
    fontWeight: '700',
  },
  homeDocLivePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FEE2E2',
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: Radius.full,
    alignSelf: 'flex-start',
    marginTop: 4,
    marginBottom: 2,
  },
  homeDocLiveDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#EF4444',
  },
  homeDocLiveText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#DC2626',
  },
  homeDocCapacityText: {
    fontSize: 9,
    fontWeight: '600',
    color: '#DC2626',
    opacity: 0.8,
  },
  homeDocAvailPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#D1FAE5',
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: Radius.full,
    alignSelf: 'flex-start',
    marginTop: 4,
    marginBottom: 2,
  },
  homeDocAvailDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#10B981',
  },
  homeDocAvailText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#059669',
  },
  homeDocUnavailPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: Radius.full,
    alignSelf: 'flex-start',
    marginTop: 4,
    marginBottom: 2,
  },
  homeDocUnavailDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: Colors.light.ink400,
  },
  homeDocUnavailText: {
    fontSize: 9,
    fontWeight: '600',
    color: Colors.light.ink500,
  },
  clinicLocRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  clinicLocText: {
    fontSize: 10,
    color: Colors.light.ink500,
    flex: 1,
  },
  doctorFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#FEF9C3',
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: Radius.full,
  },
  ratingText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#A16207',
  },
  docFee: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F1B33',
  },
  bookMiniBtn: {
    backgroundColor: Colors.light.primary,
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: Radius.md,
  },
  bookMiniBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },

  /* 4. All Doctors Section (Square Images) */
  specialtyFilterRow: {
    gap: 8,
    paddingBottom: Spacing.two,
  },
  specialtyPill: {
    backgroundColor: '#F1F5F9',
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  specialtyPillSelected: {
    backgroundColor: Colors.light.primary,
    borderColor: Colors.light.primary,
  },
  specialtyPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
  },
  specialtyPillTextSelected: {
    color: '#FFFFFF',
  },
  allDocGradientBorder: {
    width: 236,
    borderRadius: 18,
    padding: 3, // p-[3px]
    ...Shadows.sm,
  },
  allDoctorCardInner: {
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  /* SQUARE NOT CIRCLE */
  squareAvatarContainer: {
    width: 56,
    height: 56,
    borderRadius: 10, // Modern square with subtle radius
    overflow: 'hidden',
    backgroundColor: '#F1F5F9',
    position: 'relative',
  },
  squareDoctorImage: {
    width: '100%',
    height: '100%',
  },
  squareFallbackGradient: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  squareFallbackText: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  squareOnlineDot: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#22C55E',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  compactDocInfo: {
    flex: 1,
  },
  compactDocName: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F1B33',
  },
  compactDocSpecialty: {
    fontSize: 10,
    fontWeight: '600',
    color: Colors.light.primary,
    marginTop: 1,
  },
  compactDocClinic: {
    fontSize: 9,
    color: Colors.light.ink500,
    marginTop: 1,
  },
  compactDocBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  ratingBadgeSm: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: '#FEF9C3',
    paddingVertical: 1,
    paddingHorizontal: 4,
    borderRadius: Radius.full,
  },
  ratingTextSm: {
    fontSize: 9,
    fontWeight: '800',
    color: '#A16207',
  },
  compactDocFee: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0F1B33',
  },

  /* 5. Treatments */
  treatmentsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  treatmentGradientBorder: {
    flex: 1,
    borderRadius: 16,
    padding: 3, // p-[3px]
    ...Shadows.sm,
  },
  treatmentCardInner: {
    height: 100,
    borderRadius: 13,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#0F1B33',
  },
  treatmentImage: {
    width: '100%',
    height: '100%',
    opacity: 0.75,
  },
  treatmentOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 6,
    backgroundColor: 'rgba(15, 27, 51, 0.7)',
  },
  treatmentTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  treatmentSub: {
    fontSize: 8,
    color: '#CBD5E1',
  },

  /* 6. Featured Clinics (Gradient Border) */
  featuredClinicGradientBorder: {
    width: 224,
    borderRadius: 22,
    padding: 3, // p-[3px]
    ...Shadows.sm,
  },
  clinicCardInner: {
    backgroundColor: '#FFFFFF',
    borderRadius: 19,
    overflow: 'hidden',
  },
  clinicImageContainer: {
    height: 120,
    width: '100%',
    backgroundColor: '#F1F5F9',
    position: 'relative',
  },
  clinicCoverImage: {
    width: '100%',
    height: '100%',
  },
  clinicLogoFallback: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  clinicFallbackText: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
    marginTop: 4,
  },
  clinicDoctorsBadge: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    backgroundColor: 'rgba(13, 148, 136, 0.9)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: Radius.md,
  },
  clinicDoctorsBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },
  clinicCardContent: {
    padding: 12,
  },
  clinicCardTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F1B33',
  },
  clinicCardLocationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 4,
  },
  clinicCardLocationText: {
    fontSize: 10,
    color: Colors.light.ink500,
    flex: 1,
  },
  clinicTagsRow: {
    flexDirection: 'row',
    gap: 4,
    marginTop: 6,
  },
  clinicTagPill: {
    backgroundColor: '#F1F5F9',
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: Radius.sm,
  },
  clinicTagText: {
    fontSize: 9,
    fontWeight: '600',
    color: Colors.light.ink600,
  },
  clinicCardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  viewClinicBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  viewClinicBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.light.primary,
  },

  /* 7. All Clinics (Matches Treatments & Systems Card Size) */
  allClinicGradientBorder: {
    width: 125,
    borderRadius: 16,
    padding: 3, // p-[3px]
    ...Shadows.sm,
  },
  allClinicCardInner: {
    height: 100,
    borderRadius: 13,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#0F1B33',
  },
  allClinicCoverImage: {
    width: '100%',
    height: '100%',
    opacity: 0.82,
    ...Platform.select({
      web: {
        objectPosition: 'top' as any,
        objectFit: 'cover' as any,
      },
    }),
  },
  allClinicCoverFallback: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  allClinicFallbackText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
    marginTop: 2,
  },
  allClinicOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 6,
    backgroundColor: 'rgba(15, 27, 51, 0.75)',
  },
  allClinicTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  allClinicSub: {
    fontSize: 8,
    color: '#CBD5E1',
    marginTop: 1,
  },
  pharmacyDeliveryPill: {
    position: 'absolute',
    top: 6,
    left: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(15, 118, 110, 0.94)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 99,
  },
  pharmacyDeliveryPillText: {
    fontSize: 8.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  /* 7C. Online Medicine Delivery Promo Card */
  medicinePromoCard: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#CCFBF1',
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    ...Shadows.sm,
  },
  medicinePromoLeft: {
    flex: 1,
    minWidth: 0,
  },
  medicinePromoBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    backgroundColor: '#CCFBF1',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 99,
  },
  medicinePromoBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: '#115E59',
  },
  medicinePromoTitle: {
    marginTop: 8,
    fontSize: 20,
    fontWeight: '900',
    color: '#0F1B33',
    lineHeight: 24,
  },
  medicinePromoTitleHighlight: {
    color: '#0F8B83',
  },
  medicinePromoDesc: {
    marginTop: 6,
    fontSize: 11,
    lineHeight: 16,
    color: '#475569',
  },
  medicinePromoFeatures: {
    marginTop: 9,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  medicinePromoFeatureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  medicinePromoFeatureText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#475569',
  },
  medicinePromoCta: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: '#0F766E',
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 10,
  },
  medicinePromoCtaText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  medicinePromoRight: {
    width: 105,
    height: 130,
    alignItems: 'center',
    justifyContent: 'center',
  },
  medicinePromoImage: {
    width: '100%',
    height: '100%',
  },

  /* 8. Labs & Ambulance */
  labsAmbulanceGrid: {
    gap: 12,
  },
  emergencyGradientBorder: {
    borderRadius: 18,
    padding: 3, // p-[3px]
    ...Shadows.sm,
  },
  labCardInner: {
    backgroundColor: '#FAF5FF',
    borderRadius: 15,
    padding: 12,
    gap: 10,
  },
  ambCardInner: {
    backgroundColor: '#FEF2F2',
    borderRadius: 15,
    padding: 12,
    gap: 10,
  },
  emergencyTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  emergencyImgThumb: {
    width: 50,
    height: 50,
    borderRadius: 10,
  },
  emergencyCardTitlePurple: {
    fontSize: 14,
    fontWeight: '800',
    color: '#6B21A8',
  },
  emergencyCardTitleRed: {
    fontSize: 14,
    fontWeight: '800',
    color: '#B91C1C',
  },
  emergencyCardDesc: {
    fontSize: 11,
    color: Colors.light.ink600,
    marginTop: 2,
    lineHeight: 15,
  },
  labBtn: {
    backgroundColor: '#7C3AED',
    paddingVertical: 9,
    borderRadius: Radius.lg,
    alignItems: 'center',
  },
  labBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  ambBtn: {
    backgroundColor: '#DC2626',
    paddingVertical: 9,
    borderRadius: Radius.lg,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  ambBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },

  /* 9. Full Footer */
  footerContainer: {
    marginTop: Spacing.six,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  initiativeBanner: {
    padding: Spacing.four,
  },
  initiativeTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  initiativeBrandBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  initiativeLogoWrap: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    padding: 3,
    justifyContent: 'center',
    alignItems: 'center',
  },
  initiativeLogoImg: {
    width: '100%',
    height: '100%',
  },
  initiativeTextCol: {
    justifyContent: 'center',
  },
  initiativeSub: {
    fontSize: 8,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.8,
  },
  initiativeMain: {
    fontSize: 13,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  connectorPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderColor: 'rgba(255, 255, 255, 0.25)',
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  connectorText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#E2E8F0',
    textTransform: 'uppercase',
  },
  initiativeSummary: {
    fontSize: 11,
    color: '#CBD5E1',
    lineHeight: 16,
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.12)',
    paddingTop: 8,
  },
  footerLinksGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.four,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  footerCol: {
    flex: 1,
    gap: 8,
  },
  footerColTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F1B33',
    marginBottom: 4,
  },
  footerLink: {
    paddingVertical: 2,
  },
  footerLinkText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  contactSupportCard: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    backgroundColor: '#F8FAFC',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  contactSupportTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#475569',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  contactButtonsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  contactBtnCall: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.light.primary,
    paddingVertical: 8,
    borderRadius: Radius.md,
  },
  contactBtnWa: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#16A34A',
    paddingVertical: 8,
    borderRadius: Radius.md,
  },
  contactBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  bottomBar: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    backgroundColor: '#FFFFFF',
    gap: 6,
  },
  copyrightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  copyrightText: {
    fontSize: 11,
    color: '#64748B',
  },
  legalLinksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legalLinkText: {
    fontSize: 11,
    color: Colors.light.primary,
    fontWeight: '600',
  },
  legalDot: {
    fontSize: 11,
    color: '#94A3B8',
  },
  devCreditContainer: {
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.four,
    paddingTop: Spacing.two,
    backgroundColor: '#FFFFFF',
  },
  devCreditTouchable: {
    width: '100%',
  },
  devCreditCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: Radius.xl,
    padding: 12,
    shadowColor: '#1C63E7',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 2,
  },
  devCreditTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  devCreditEyebrow: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: '#64748B',
  },
  devCreditPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  devCreditPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#1C63E7',
  },
  devCreditMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  devCreditLogoWrap: {
    width: 80,
    height: 32,
    backgroundColor: '#FFFFFF',
    borderRadius: 6,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  devCreditLogo: {
    width: '100%',
    height: '100%',
  },
  devCreditInfoCol: {
    flex: 1,
  },
  devCreditName: {
    fontSize: 14,
    fontWeight: '900',
    color: '#0F172A',
    letterSpacing: 0.3,
  },
  devCreditTagline: {
    fontSize: 10,
    fontWeight: '600',
    color: '#2563EB',
    marginTop: 1,
  },

  /* Modals */
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  locationModalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    padding: Spacing.four,
    gap: 8,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: Spacing.two,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    marginBottom: 4,
  },
  modalTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.light.ink900,
  },
  currentLocationBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#DBEAFE',
    gap: 10,
  },
  currentLocationIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  currentLocationTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1B3A8C',
  },
  currentLocationSub: {
    fontSize: 11,
    color: '#3B82F6',
    marginTop: 1,
  },
  locationDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginBottom: 8,
  },
  modalLocationItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: Radius.md,
  },
  modalLocationItemActive: {
    backgroundColor: '#EFF6FF',
  },
  modalLocationText: {
    flex: 1,
    fontSize: 13,
    color: Colors.light.ink700,
    fontWeight: '500',
  },
  modalLocationTextActive: {
    color: Colors.light.primary,
    fontWeight: '700',
  },
  backHintToastWrap: {
    position: 'absolute',
    bottom: 24,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 100,
  },
  backHintToast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(15, 27, 51, 0.92)',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 99,
    ...Shadows.md,
  },
  backHintToastText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  exitBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 27, 51, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  exitCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    overflow: 'hidden',
    ...Shadows.lg,
  },
  exitAccentBar: {
    height: 4,
    width: '100%',
  },
  exitBody: {
    padding: 22,
    alignItems: 'center',
  },
  exitIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#F0F7FF',
    borderWidth: 1.5,
    borderColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  exitLogoIcon: {
    width: 36,
    height: 36,
  },
  exitTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F1B33',
    textAlign: 'center',
  },
  exitMessage: {
    marginTop: 6,
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 19,
  },
  exitButtonsRow: {
    marginTop: 20,
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  exitNoBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  exitNoBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#334155',
  },
  exitYesBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
  },
  exitYesBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
