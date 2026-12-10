import { useState, useCallback } from 'react';
import { Platform, PermissionsAndroid, Alert } from 'react-native';
import * as Location from 'expo-location';
import { FALLBACK_LOCATIONS, type SearchLocation } from './useSearchLocations';

export function useLocationDetection(
  searchLocations: (string | SearchLocation)[] = FALLBACK_LOCATIONS
) {
  const [isDetecting, setIsDetecting] = useState(false);

  const requestPermission = useCallback(async (): Promise<boolean> => {
    try {
      if (Platform.OS === 'android') {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
          {
            title: 'Location Permission',
            message:
              'Doctor Contact needs access to your location to find nearby clinics and available doctors.',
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
      console.warn('[Location] Permission request warning:', err);
      return false;
    }
  }, []);

  const detectLocation = useCallback(
    async (showAlerts: boolean = true): Promise<string | null> => {
      setIsDetecting(true);
      try {
        const hasPermission = await requestPermission();
        if (!hasPermission) {
          if (showAlerts) {
            Alert.alert(
              'Location Permission Denied',
              'Please allow location access to discover nearby clinics and available doctors.'
            );
          }
          return null;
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
            const matched = searchLocations.find((l: any) => {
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
            return chosenName;
          }
        }

        if (showAlerts) {
          Alert.alert(
            'Location Detected',
            'Could not match your exact city. Please select from the list.'
          );
        }
        return null;
      } catch (err) {
        console.warn('[Location] Detection error:', err);
        if (showAlerts) {
          Alert.alert(
            'Location Error',
            'Unable to fetch current GPS location. Please choose manually.'
          );
        }
        return null;
      } finally {
        setIsDetecting(false);
      }
    },
    [requestPermission, searchLocations]
  );

  return {
    isDetecting,
    detectLocation,
    requestPermission,
  };
}
