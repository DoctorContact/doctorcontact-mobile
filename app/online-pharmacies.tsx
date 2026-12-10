import React, { useMemo, useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Pressable,
  RefreshControl,
} from 'react-native';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { usePublicAllClinics, type PublicClinic } from '../hooks/usePublicDirectory';
import { useSearchLocations, FALLBACK_LOCATIONS } from '../hooks/useSearchLocations';
import { useLocationDetection } from '../hooks/useLocationDetection';
import { getClinicWhatsAppUrl } from '../lib/formatters';
import { Icon, EmptyState, LanguageSwitcher } from '../components';
import { useLanguage } from '../lib/language-context';
import { Colors, Spacing, Radius, Typography, Shadows } from '../theme';

function getClinicInitials(name?: string) {
  if (!name) return 'CL';
  return name
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

function getClinicLogoUrl(clinic: PublicClinic): string | null {
  const remote = clinic.logo || (clinic as any).image || (clinic as any).photo || null;
  if (remote && typeof remote === 'string' && (remote.startsWith('http') || remote.startsWith('data:'))) {
    return remote;
  }
  return null;
}

function PharmacyCardSkeleton() {
  return (
    <View style={styles.skeletonCard}>
      <View style={styles.skeletonImage} />
      <View style={styles.skeletonBody}>
        <View style={[styles.skeletonLine, { width: '68%', height: 16 }]} />
        <View style={[styles.skeletonLine, { width: '50%', height: 12, marginTop: 8 }]} />
        <View style={styles.skeletonDivider} />
        <View style={[styles.skeletonLine, { width: '40%', height: 13 }]} />
      </View>
    </View>
  );
}

export default function OnlinePharmaciesScreen() {
  const router = useRouter();
  const { t } = useLanguage();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCity, setSelectedCity] = useState('');
  const [locationModalVisible, setLocationModalVisible] = useState(false);
  const [locationSearch, setLocationSearch] = useState('');

  const { data: allClinics, isLoading, isError, refetch, isRefetching } = usePublicAllClinics();
  const { data: searchLocations = FALLBACK_LOCATIONS } = useSearchLocations();

  const { isDetecting: isDetectingLocation, detectLocation } =
    useLocationDetection(searchLocations);

  useEffect(() => {
    Location.getForegroundPermissionsAsync()
      .then(({ status }) => {
        if (status === 'granted') {
          detectLocation(false).then((city) => {
            if (city) setSelectedCity(city);
          });
        }
      })
      .catch(() => {});
  }, []);

  const filteredLocations = useMemo(() => {
    const list = searchLocations.map((l) => (typeof l === 'string' ? l : l.nameEn));
    if (!locationSearch.trim()) return list;
    const q = locationSearch.toLowerCase().trim();
    return list.filter((name) => name.toLowerCase().includes(q));
  }, [searchLocations, locationSearch]);

  const pharmacyClinics = useMemo(() => {
    return ((allClinics ?? []) as PublicClinic[]).filter((clinic) => {
      if (!clinic?.id || clinic.onlinePharmacyEnabled !== true) {
        return false;
      }
      if (selectedCity) {
        const cCity = (clinic.city || '').toLowerCase().trim();
        if (cCity !== selectedCity.toLowerCase().trim()) {
          return false;
        }
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const name = (clinic.clinicName || '').toLowerCase();
        const city = (clinic.city || '').toLowerCase();
        const address = (clinic.address || '').toLowerCase();
        if (!name.includes(q) && !city.includes(q) && !address.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [allClinics, selectedCity, searchQuery]);

  const handleOpenPharmacy = (clinic: PublicClinic) => {
    router.push({
      pathname: '/clinic/[id]' as any,
      params: { id: clinic.id },
    });
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      {/* Top Bar */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
          activeOpacity={0.8}
          accessibilityLabel="Back"
        >
          <Icon name="arrow-left" size={20} color={Colors.light.ink900} />
        </TouchableOpacity>

        <View style={styles.headerTitles}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {t('pharmacy.pageTitle', 'Online Pharmacies')}
          </Text>
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            {t('pharmacy.pageSubtitle', 'Clinics offering online medicine delivery')}
          </Text>
        </View>

        <LanguageSwitcher compact />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => {
              refetch();
            }}
            tintColor="#0F766E"
            colors={['#0F766E']}
          />
        }
      >
        {/* Web-aligned Hero Banner */}
        <LinearGradient
          colors={['#E8F8F7', '#EFF6FF']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroBanner}
        >
          <View style={styles.heroLeft}>
            <View style={styles.heroBadgePill}>
              <Icon name="pill" size={13} color="#0F766E" />
              <Text style={styles.heroBadgeText}>DoctorContact Pharmacy</Text>
            </View>

            <Text style={styles.heroTitle}>
              Online Medicine{'\n'}
              <Text style={styles.heroTitleHighlight}>Delivery</Text>
            </Text>

            <Text style={styles.heroDescription}>
              Discover trusted clinics and pharmacies offering online medicine delivery near you.
            </Text>

            <View style={styles.heroFeaturesRow}>
              <View style={styles.heroFeatureItem}>
                <Icon name="pill" size={13} color="#0F766E" />
                <Text style={styles.heroFeatureText}>Trusted Pharmacies</Text>
              </View>
              <View style={styles.heroFeatureItem}>
                <Icon name="truck" size={13} color="#0F766E" />
                <Text style={styles.heroFeatureText}>Home Delivery</Text>
              </View>
            </View>
          </View>

          <View style={styles.heroRightGraphic}>
            <Image
              source={require('../assets/ss.png')}
              style={styles.heroGraphicImg}
              resizeMode="contain"
            />
          </View>
        </LinearGradient>

        {/* Search & Location Filter Card */}
        <View style={styles.searchCard}>
          <View style={styles.locationRow}>
            <TouchableOpacity
              style={styles.locationSelectorBtn}
              onPress={() => setLocationModalVisible(true)}
              activeOpacity={0.8}
            >
              <View style={styles.locationIconBox}>
                <Icon name="map-pin" size={15} color="#0D9488" />
              </View>
              <View style={styles.locationTextCol}>
                <Text style={styles.fieldLabel}>LOCATION</Text>
                <Text style={styles.locationValue} numberOfLines={1}>
                  {selectedCity || 'All Locations'}
                </Text>
              </View>
              {selectedCity ? (
                <TouchableOpacity
                  onPress={() => setSelectedCity('')}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Icon name="x" size={14} color={Colors.light.ink400} />
                </TouchableOpacity>
              ) : (
                <Icon name="chevron-down" size={14} color={Colors.light.ink400} />
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.gpsBtn}
              onPress={async () => {
                const detected = await detectLocation(true);
                if (detected) setSelectedCity(detected);
              }}
              disabled={isDetectingLocation}
              activeOpacity={0.8}
              accessibilityLabel="Detect location"
            >
              {isDetectingLocation ? (
                <ActivityIndicator size="small" color="#0D9488" />
              ) : (
                <Icon name="map-pin" size={15} color="#0D9488" />
              )}
            </TouchableOpacity>
          </View>

          <View style={styles.searchDivider} />

          <View style={styles.searchInputRow}>
            <View style={styles.searchIconBox}>
              <Icon name="search" size={15} color={Colors.light.ink500} />
            </View>
            <View style={styles.searchInputCol}>
              <Text style={styles.fieldLabel}>SEARCH PHARMACY</Text>
              <TextInput
                style={styles.searchInput}
                placeholder="Search pharmacy name, city, address..."
                placeholderTextColor={Colors.light.ink400}
                value={searchQuery}
                onChangeText={setSearchQuery}
                clearButtonMode="while-editing"
              />
            </View>
            {searchQuery.length > 0 && (
              <TouchableOpacity
                onPress={() => setSearchQuery('')}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Icon name="x" size={15} color={Colors.light.ink400} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Section Header + Available Count */}
        <View style={styles.sectionHeaderRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.sectionTitle}>Available Online Pharmacies</Text>
            <Text style={styles.sectionSub}>Clinics offering online medicine delivery</Text>
          </View>
          {!isLoading && (
            <View style={styles.countBadge}>
              <Text style={styles.countBadgeText}>{pharmacyClinics.length} Available</Text>
            </View>
          )}
        </View>

        {/* List Content */}
        {isLoading && pharmacyClinics.length === 0 ? (
          <View style={styles.skeletonList}>
            <PharmacyCardSkeleton />
            <PharmacyCardSkeleton />
          </View>
        ) : isError ? (
          <EmptyState
            title="Failed to load pharmacies"
            description="Could not fetch online pharmacy centers right now. Please try again."
            actionLabel="Retry"
            onActionPress={() => refetch()}
          />
        ) : pharmacyClinics.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIconCircle}>
              <Icon name="pill" size={28} color="#0F766E" />
            </View>
            <Text style={styles.emptyTitle}>No Online Pharmacies Available</Text>
            <Text style={styles.emptyDesc}>
              {selectedCity || searchQuery
                ? 'No online pharmacies match your current search or location filter.'
                : 'There are currently no clinics offering online medicine delivery.'}
            </Text>
            {(selectedCity || searchQuery) && (
              <TouchableOpacity
                style={styles.resetBtn}
                onPress={() => {
                  setSelectedCity('');
                  setSearchQuery('');
                }}
                activeOpacity={0.85}
              >
                <Text style={styles.resetBtnText}>Reset Filters</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          <View style={styles.cardsColumn}>
            {pharmacyClinics.map((clinic) => {
              const name = clinic.clinicName || 'Health Center';
              const logoUrl = getClinicLogoUrl(clinic);
              const location =
                [clinic.city, clinic.address].filter(Boolean).join(', ') || null;
              const waUrl = clinic.whatsapp
                ? getClinicWhatsAppUrl(clinic.whatsapp, name)
                : null;

              return (
                <TouchableOpacity
                  key={clinic.id}
                  style={styles.pharmacyCard}
                  onPress={() => handleOpenPharmacy(clinic)}
                  activeOpacity={0.9}
                >
                  {/* Cover Image Area */}
                  <View style={styles.cardCover}>
                    {logoUrl ? (
                      <Image
                        source={{ uri: logoUrl }}
                        style={styles.cardCoverImage}
                        resizeMode="cover"
                      />
                    ) : (
                      <LinearGradient
                        colors={['#0F766E', '#14B8A6', '#1C63E7']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.cardCoverFallback}
                      >
                        <Icon name="building" size={30} color="#FFFFFF" />
                        <Text style={styles.cardFallbackInitials}>{getClinicInitials(name)}</Text>
                      </LinearGradient>
                    )}

                    <View style={styles.deliveryTag}>
                      <Icon name="pill" size={11} color="#FFFFFF" />
                      <Text style={styles.deliveryTagText}>Online Delivery</Text>
                    </View>
                  </View>

                  {/* Card Details */}
                  <View style={styles.cardBody}>
                    <Text style={styles.cardTitle} numberOfLines={1}>
                      {name}
                    </Text>

                    {Boolean(location) && (
                      <View style={styles.cardLocationRow}>
                        <Icon name="map-pin" size={13} color="#16A34A" />
                        <Text style={styles.cardLocationText} numberOfLines={1}>
                          {location}
                        </Text>
                      </View>
                    )}

                    <View style={styles.cardFooter}>
                      <View style={styles.quickActionGroup}>
                        {Boolean(clinic.phone && clinic.phone.trim().length > 3) && (
                          <TouchableOpacity
                            style={styles.iconActionBtn}
                            onPress={() => Linking.openURL(`tel:${clinic.phone}`).catch(() => {})}
                            activeOpacity={0.8}
                            accessibilityLabel="Call Pharmacy"
                          >
                            <Icon name="phone" size={14} color={Colors.light.primary} />
                          </TouchableOpacity>
                        )}
                        {waUrl ? (
                          <TouchableOpacity
                            style={[styles.iconActionBtn, styles.waActionBtn]}
                            onPress={() => Linking.openURL(waUrl).catch(() => {})}
                            activeOpacity={0.8}
                            accessibilityLabel="WhatsApp Pharmacy"
                          >
                            <Icon name="message-circle" size={14} color="#16A34A" />
                          </TouchableOpacity>
                        ) : null}
                      </View>

                      <View style={styles.viewPharmacyRow}>
                        <Text style={styles.viewPharmacyText}>View Pharmacy</Text>
                        <Icon name="arrow-right" size={14} color="#0F766E" />
                      </View>
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Location Picker Modal */}
      <Modal
        visible={locationModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setLocationModalVisible(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setLocationModalVisible(false)}
        >
          <Pressable style={styles.modalSheet} onPress={(e) => e.stopPropagation()}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Location</Text>
              <TouchableOpacity
                onPress={() => setLocationModalVisible(false)}
                style={styles.modalCloseBtn}
              >
                <Icon name="x" size={18} color={Colors.light.ink600} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalSearchBox}>
              <Icon name="search" size={15} color={Colors.light.ink400} />
              <TextInput
                style={styles.modalSearchInput}
                placeholder="Search city..."
                placeholderTextColor={Colors.light.ink400}
                value={locationSearch}
                onChangeText={setLocationSearch}
              />
            </View>

            <ScrollView style={styles.modalList} showsVerticalScrollIndicator={false}>
              <TouchableOpacity
                style={[styles.modalItem, !selectedCity && styles.modalItemActive]}
                onPress={() => {
                  setSelectedCity('');
                  setLocationModalVisible(false);
                }}
              >
                <Icon
                  name="globe"
                  size={15}
                  color={!selectedCity ? '#0F766E' : Colors.light.ink400}
                />
                <Text style={[styles.modalItemText, !selectedCity && styles.modalItemTextActive]}>
                  All Locations
                </Text>
                {!selectedCity && <Icon name="check" size={15} color="#0F766E" />}
              </TouchableOpacity>

              {filteredLocations.map((locName) => {
                const active = selectedCity.toLowerCase() === locName.toLowerCase();
                return (
                  <TouchableOpacity
                    key={locName}
                    style={[styles.modalItem, active && styles.modalItemActive]}
                    onPress={() => {
                      setSelectedCity(locName);
                      setLocationModalVisible(false);
                    }}
                  >
                    <Icon
                      name="map-pin"
                      size={15}
                      color={active ? '#0F766E' : Colors.light.ink400}
                    />
                    <Text style={[styles.modalItemText, active && styles.modalItemTextActive]}>
                      {locName}
                    </Text>
                    {active && <Icon name="check" size={15} color="#0F766E" />}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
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
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 12,
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitles: {
    flex: 1,
  },
  headerTitle: {
    fontSize: Typography.fontSizes.base,
    fontWeight: '800',
    color: '#0F1B33',
  },
  headerSubtitle: {
    fontSize: 11,
    color: Colors.light.ink500,
    marginTop: 1,
  },
  scrollContent: {
    padding: Spacing.four,
    paddingBottom: 40,
    gap: 16,
  },
  heroBanner: {
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: '#CCFBF1',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    ...Shadows.sm,
  },
  heroLeft: {
    flex: 1,
  },
  heroBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  heroBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#0F766E',
  },
  heroTitle: {
    marginTop: 10,
    fontSize: 22,
    fontWeight: '900',
    color: '#0F1B33',
    lineHeight: 27,
  },
  heroTitleHighlight: {
    color: '#0F8B83',
  },
  heroDescription: {
    marginTop: 6,
    fontSize: 12,
    color: '#475569',
    lineHeight: 17,
  },
  heroFeaturesRow: {
    marginTop: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  heroFeatureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  heroFeatureText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
  },
  heroRightGraphic: {
    width: 96,
    height: 112,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroGraphicImg: {
    width: '100%',
    height: '100%',
  },
  searchCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    ...Shadows.sm,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  locationSelectorBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 10,
  },
  locationIconBox: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: '#CCFBF1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationTextCol: {
    flex: 1,
  },
  fieldLabel: {
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: '#94A3B8',
  },
  locationValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F1B33',
    marginTop: 1,
  },
  gpsBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 10,
  },
  searchInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 10,
  },
  searchIconBox: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchInputCol: {
    flex: 1,
  },
  searchInput: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F1B33',
    paddingVertical: 2,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F1B33',
  },
  sectionSub: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  countBadge: {
    backgroundColor: '#CCFBF1',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  countBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0F766E',
  },
  skeletonList: {
    gap: 14,
  },
  skeletonCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  skeletonImage: {
    height: 140,
    backgroundColor: '#E2E8F0',
  },
  skeletonBody: {
    padding: 14,
  },
  skeletonLine: {
    borderRadius: 6,
    backgroundColor: '#E2E8F0',
  },
  skeletonDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 12,
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    paddingVertical: 38,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  emptyIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#F0FDFA',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F1B33',
    textAlign: 'center',
  },
  emptyDesc: {
    marginTop: 6,
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
  },
  resetBtn: {
    marginTop: 16,
    backgroundColor: '#0F766E',
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 10,
  },
  resetBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  cardsColumn: {
    gap: 14,
  },
  pharmacyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#CCFBF1',
    overflow: 'hidden',
    ...Shadows.sm,
  },
  cardCover: {
    height: 150,
    backgroundColor: '#F1F5F9',
    position: 'relative',
  },
  cardCoverImage: {
    width: '100%',
    height: '100%',
  },
  cardCoverFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  cardFallbackInitials: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  deliveryTag: {
    position: 'absolute',
    left: 12,
    top: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#0F766E',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  deliveryTagText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  cardBody: {
    padding: 14,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F1B33',
  },
  cardLocationRow: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cardLocationText: {
    flex: 1,
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  cardFooter: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  quickActionGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconActionBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  waActionBtn: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  viewPharmacyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  viewPharmacyText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0F766E',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 27, 51, 0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 18,
    maxHeight: '72%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F1B33',
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 40,
    marginBottom: 10,
  },
  modalSearchInput: {
    flex: 1,
    fontSize: 13,
    color: '#0F1B33',
  },
  modalList: {
    maxHeight: 320,
  },
  modalItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  modalItemActive: {
    backgroundColor: '#F0FDFA',
  },
  modalItemText: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '600',
    color: '#334155',
  },
  modalItemTextActive: {
    color: '#0F766E',
    fontWeight: '800',
  },
});
