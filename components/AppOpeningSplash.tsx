import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  Animated,
  Easing,
  Dimensions,
  Platform,
  TouchableWithoutFeedback,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Radius, Spacing, Typography } from '../theme';

interface AppOpeningSplashProps {
  onFinish?: () => void;
  statusText?: string;
  minDurationMs?: number;
}

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

export function AppOpeningSplash({
  onFinish,
  statusText = 'Connecting to Doctor Contact Network...',
  minDurationMs = 2600,
}: AppOpeningSplashProps) {
  // Animation drivers
  const logoAnim = useRef(new Animated.Value(0)).current;       // 0 -> 1 (3D Flip & Pop)
  const floatAnim = useRef(new Animated.Value(0)).current;      // Continuous 3D levitation
  const textAnim = useRef(new Animated.Value(0)).current;       // 0 -> 1 (Title 3D slide)
  const tagAnim = useRef(new Animated.Value(0)).current;        // 0 -> 1 (Tagline slide & fade)
  const progressAnim = useRef(new Animated.Value(0)).current;   // 0 -> 1 (Progress fill)
  const footerAnim = useRef(new Animated.Value(0)).current;     // 0 -> 1 (Bottom tag fade)
  const pulseAnim = useRef(new Animated.Value(0)).current;      // 0 -> 1 (Sonar pulse ring)
  const exitAnim = useRef(new Animated.Value(1)).current;       // 1 -> 0 (Smooth exit fade)

  const [activeStepText, setActiveStepText] = useState('Initializing Healthcare Network...');
  const [isDone, setIsDone] = useState(false);

  useEffect(() => {
    // 1. Stage 1: 3D Logo Flip & Pop Entrance (Spring with perspective)
    Animated.spring(logoAnim, {
      toValue: 1,
      tension: 45,
      friction: 6,
      useNativeDriver: true,
    }).start();

    // 2. Stage 2: Sonar Pulse Ring ripple
    Animated.sequence([
      Animated.delay(350),
      Animated.timing(pulseAnim, {
        toValue: 1,
        duration: 900,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
    ]).start();

    // 3. Stage 3: Brand Text "Doctor Contact" 3D entrance
    Animated.sequence([
      Animated.delay(300),
      Animated.spring(textAnim, {
        toValue: 1,
        tension: 50,
        friction: 7,
        useNativeDriver: true,
      }),
    ]).start();

    // 4. Stage 4: Tagline "Find Your Treatment"
    Animated.sequence([
      Animated.delay(650),
      Animated.timing(tagAnim, {
        toValue: 1,
        duration: 550,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();

    // 5. Stage 5: Loading Progress line fill
    Animated.sequence([
      Animated.delay(750),
      Animated.timing(progressAnim, {
        toValue: 1,
        duration: 1600,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: false, // Required for width interpolation
      }),
    ]).start();

    // 6. Stage 6: Bottom Company Tag
    Animated.sequence([
      Animated.delay(900),
      Animated.timing(footerAnim, {
        toValue: 1,
        duration: 600,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
    ]).start();

    // Dynamic status text ticker
    const timer1 = setTimeout(() => {
      setActiveStepText('Connecting to Verified Doctors & Clinics...');
    }, 1100);

    const timer2 = setTimeout(() => {
      setActiveStepText('Welcome to Doctor Contact');
    }, 2000);

    // 7. Stage 7: Smooth idle 3D floating levitation loop
    const floatLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, {
          toValue: 1,
          duration: 1600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(floatAnim, {
          toValue: -1,
          duration: 1600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    floatLoop.start();

    // 8. Stage 8: Exit Handshake after minimum duration
    const exitTimer = setTimeout(() => {
      triggerExit();
    }, minDurationMs);

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(exitTimer);
      floatLoop.stop();
    };
  }, []);

  const triggerExit = () => {
    if (isDone) return;
    setIsDone(true);

    Animated.parallel([
      Animated.timing(exitAnim, {
        toValue: 0,
        duration: 450,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start(() => {
      if (onFinish) {
        onFinish();
      }
    });
  };

  // Interpolations for 3D Logo
  const logoRotateY = logoAnim.interpolate({
    inputRange: [0, 0.7, 1],
    outputRange: ['-75deg', '12deg', '0deg'],
  });

  const logoRotateX = logoAnim.interpolate({
    inputRange: [0, 0.7, 1],
    outputRange: ['35deg', '-6deg', '0deg'],
  });

  const logoScale = logoAnim.interpolate({
    inputRange: [0, 0.7, 1],
    outputRange: [0.2, 1.08, 1],
  });

  const logoOpacity = logoAnim.interpolate({
    inputRange: [0, 0.3, 1],
    outputRange: [0, 1, 1],
  });

  // Floating Levitation (Continuous 3D breathing)
  const floatTranslateY = floatAnim.interpolate({
    inputRange: [-1, 1],
    outputRange: [-4, 4],
  });

  const floatTilt = floatAnim.interpolate({
    inputRange: [-1, 1],
    outputRange: ['-2.5deg', '2.5deg'],
  });

  // 3D Shadow underneath the logo
  const shadowScaleX = logoAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.2, 1],
  });

  const shadowOpacity = logoAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 0.28],
  });

  // Sonar pulse ripple
  const pulseScale = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.8, 1.8],
  });

  const pulseOpacity = pulseAnim.interpolate({
    inputRange: [0, 0.3, 1],
    outputRange: [0.6, 0.4, 0],
  });

  // Text 3D entrance
  const textTranslateX = textAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-26, 0],
  });

  const textRotateY = textAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['24deg', '0deg'],
  });

  const textOpacity = textAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
  });

  // Tagline Entrance
  const tagTranslateY = tagAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [10, 0],
  });

  const tagOpacity = tagAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
  });

  // Progress Bar width (0% to 100% of 220px)
  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 220],
  });

  // Exit scale & opacity
  const exitScale = exitAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1.05, 1],
  });

  return (
    <TouchableWithoutFeedback onPress={triggerExit}>
      <Animated.View
        style={[
          styles.fullScreen,
          {
            opacity: exitAnim,
            transform: [{ scale: exitScale }],
          },
        ]}
      >
        {/* Subtle, Crisp Medical Background Gradient */}
        <LinearGradient
          colors={['#FFFFFF', '#F8FAFC', '#F0FDF4']}
          locations={[0, 0.55, 1]}
          style={StyleSheet.absoluteFill}
        />

        {/* Ambient Top Light Glow */}
        <View style={styles.ambientGlowCircle} />

        {/* Center Brand Showcase Container */}
        <View style={styles.centerStage}>
          {/* Main Horizontal Lockup: 3D Logo on Left + Doctor Contact on Right (as in video) */}
          <View style={styles.brandLockupRow}>
            {/* 3D LOGO CONTAINER */}
            <View style={styles.logoAnchor}>
              {/* Sonar Ripple Pulse Ring */}
              <Animated.View
                style={[
                  styles.sonarRing,
                  {
                    opacity: pulseOpacity,
                    transform: [{ scale: pulseScale }],
                  },
                ]}
              />

              {/* 3D Logo Elevated Mark */}
              <Animated.View
                style={[
                  styles.logo3DWrapper,
                  {
                    opacity: logoOpacity,
                    transform: [
                      { perspective: 1000 },
                      { translateY: floatTranslateY },
                      { rotateY: logoRotateY },
                      { rotateX: logoRotateX },
                      { rotateZ: floatTilt },
                      { scale: logoScale },
                    ],
                  },
                ]}
              >
                <View style={styles.logoBadge}>
                  <Image
                    source={require('../assets/logo-icon.png')}
                    style={styles.logoImage}
                    resizeMode="contain"
                  />
                  {/* Subtle 3D Glass Light Glare */}
                  <LinearGradient
                    colors={['rgba(255, 255, 255, 0.45)', 'rgba(255, 255, 255, 0)']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.logoGlareOverlay}
                  />
                </View>
              </Animated.View>

              {/* 3D Ambient Drop Shadow under logo */}
              <Animated.View
                style={[
                  styles.logoShadow3D,
                  {
                    opacity: shadowOpacity,
                    transform: [{ scaleX: shadowScaleX }],
                  },
                ]}
              />
            </View>

            {/* BRAND NAME & TAGLINE CONTAINER (Beside logo as in video) */}
            <Animated.View
              style={[
                styles.brandTextColumn,
                {
                  opacity: textOpacity,
                  transform: [
                    { perspective: 800 },
                    { translateX: textTranslateX },
                    { rotateY: textRotateY },
                  ],
                },
              ]}
            >
              {/* Line 1: "Doctor" in Vibrant Green / Teal Shade */}
              <View style={styles.titleLineOne}>
                <Text style={styles.doctorText}>Doctor</Text>
              </View>

              {/* Line 2: "Contact" in Deep Royal Navy Blue Shade */}
              <View style={styles.titleLineTwo}>
                <Text style={styles.contactText}>CONTACT</Text>
              </View>

              {/* Short Tag 1: "Find Your Treatment" (exact match to video) */}
              <Animated.View
                style={[
                  
                  styles.taglineBox,
                  {
                    opacity: tagOpacity,
                    transform: [{ translateY: tagTranslateY }],
                  },
                ]}
              >
                <View style={styles.tagBeaconDot} />
                <Text style={styles.taglineText}>Find Your Treatment</Text>
              </Animated.View>
            </Animated.View>
          </View>

          {/* DELICATE PROGRESS BAR (as in video) */}
          <View style={styles.progressSection}>
            <View style={styles.progressTrack}>
              <Animated.View style={[styles.progressBarFill, { width: progressWidth }]}>
                <LinearGradient
                  colors={['#059669', '#14B8A6', '#252A67']}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={StyleSheet.absoluteFill}
                />
              </Animated.View>
            </View>

            {/* Progress Status Message */}
            <Animated.Text
              style={[
                styles.statusStepText,
                {
                  opacity: tagOpacity,
                },
              ]}
            >
              {activeStepText}
            </Animated.Text>
          </View>
        </View>

        {/* BOTTOM COMPANY TAG (as in video "A STRIO COMPANY") */}
        <Animated.View
          style={[
            styles.bottomCompanyBox,
            {
              opacity: footerAnim,
            },
          ]}
        >
          <View style={styles.companyDividerLine} />
          <Text style={styles.companyTagText}>A DOCTOR CONTACT HEALTHCARE NETWORK</Text>
          <Text style={styles.companySubtagText}>SMART CLINIC & LIVE QUEUE PLATFORM</Text>
        </Animated.View>
      </Animated.View>
    </TouchableWithoutFeedback>
  );
}

const styles = StyleSheet.create({
  fullScreen: {
    flex: 1,
    width: '100%',
    height: '100%',
    backgroundColor: '#FFFFFF',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.four,
    paddingTop: Platform.OS === 'android' ? 50 : 60,
    paddingBottom: Platform.OS === 'android' ? 36 : 48,
  },
  ambientGlowCircle: {
    position: 'absolute',
    top: -SCREEN_WIDTH * 0.4,
    left: SCREEN_WIDTH * 0.1,
    width: SCREEN_WIDTH * 0.8,
    height: SCREEN_WIDTH * 0.8,
    borderRadius: SCREEN_WIDTH * 0.4,
    backgroundColor: 'rgba(20, 184, 166, 0.08)',
    transform: [{ scaleX: 1.4 }],
  },
  centerStage: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
    paddingBottom: 40,
  },
  brandLockupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    paddingHorizontal: Spacing.three,
  },
  logoAnchor: {
    width: 90,
    height: 90,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sonarRing: {
    position: 'absolute',
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 2,
    borderColor: '#14B8A6',
    backgroundColor: 'rgba(20, 184, 166, 0.12)',
  },
  logo3DWrapper: {
    width: 86,
    height: 86,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  logoBadge: {
    width: 84,
    height: 84,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(20, 184, 166, 0.25)',
    shadowColor: '#0E7490',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.22,
    shadowRadius: 16,
    elevation: 8,
    overflow: 'hidden',
  },
  logoImage: {
    width: 70,
    height: 70,
  },
  logoGlareOverlay: {
    ...StyleSheet.absoluteFill,
    borderRadius: 22,
  },
  logoShadow3D: {
    position: 'absolute',
    bottom: -10,
    width: 68,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#0F172A',
  },
  brandTextColumn: {
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  titleLineOne: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  doctorText: {
    fontSize: 34,
    fontFamily: 'Inter-ExtraBold',
    fontWeight: '800',
    color: '#4169E1', 
    letterSpacing: -0.6,
    includeFontPadding: false,
  },
  titleLineTwo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: -4,
  },
  contactText: {
    fontSize: 26,
    fontWeight: '800',
    color: '#22C55E', // Deep healthcare royal navy
    letterSpacing: 2.2,
    includeFontPadding: false,
  },
  taglineBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    paddingVertical: 2,
  },
  tagBeaconDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10B981',
  },
  taglineText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
    letterSpacing: 0.2,
  },
  progressSection: {
    alignItems: 'center',
    marginTop: 36,
    gap: 8,
  },
  progressTrack: {
    width: 220,
    height: 3.5,
    borderRadius: 2,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 2,
    overflow: 'hidden',
  },
  statusStepText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748B',
    textAlign: 'center',
  },
  bottomCompanyBox: {
    alignItems: 'center',
    gap: 6,
    paddingBottom: Spacing.two,
  },
  companyDividerLine: {
    width: 130,
    height: 1,
    backgroundColor: '#E2E8F0',
    marginBottom: 6,
  },
  companyTagText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 2,
    color: '#64748B',
    textAlign: 'center',
  },
  companySubtagText: {
    fontSize: 9,
    fontWeight: '600',
    letterSpacing: 1.4,
    color: '#94A3B8',
    textAlign: 'center',
  },
});
