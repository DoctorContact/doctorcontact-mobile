import { Platform, PermissionsAndroid } from 'react-native';
import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';

const PERMISSIONS_KEY = 'dc_initial_permissions_prompted_v2';

/**
 * Proactively prompts the user for Location and Microphone permissions
 * on their first launch of the application.
 * Persists a flag so it only runs once and does not disturb the user on subsequent opens.
 */
export async function requestInitialAppPermissions(): Promise<void> {
  try {
    const alreadyPrompted = await SecureStore.getItemAsync(PERMISSIONS_KEY).catch(() => null);
    if (alreadyPrompted === 'true') {
      return;
    }

    // 1. Proactively request Location permission
    if (Platform.OS === 'android') {
      try {
        await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
          {
            title: 'Location Permission',
            message: 'Doctor Contact needs access to your location to find nearby clinics and available doctors.',
            buttonNeutral: 'Ask Later',
            buttonNegative: 'Cancel',
            buttonPositive: 'OK',
          }
        );
      } catch (locErr) {
        // Continue even if Android dialog fails
      }
    }
    try {
      await Location.requestForegroundPermissionsAsync();
    } catch {
      // Ignore
    }

    // 2. Proactively request Microphone permission (for voice search of doctors and clinics)
    if (Platform.OS === 'android') {
      try {
        await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
          {
            title: 'Microphone Permission',
            message: 'Doctor Contact needs access to your microphone for voice searching doctors and clinics.',
            buttonNeutral: 'Ask Later',
            buttonNegative: 'Cancel',
            buttonPositive: 'OK',
          }
        );
      } catch (micErr) {
        // Continue
      }
    }

    await SecureStore.setItemAsync(PERMISSIONS_KEY, 'true').catch(() => {});
  } catch (err) {
    console.warn('[Permissions] Initial app permissions request warning:', err);
  }
}
