import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  Modal,
  PermissionsAndroid,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { requireOptionalNativeModule } from 'expo';
import type {
  ExpoSpeechRecognitionErrorEvent,
  ExpoSpeechRecognitionResultEvent,
} from 'expo-speech-recognition';
import { Icon } from './Icon';
import { Colors } from '../theme';

// Lazily resolve native ExpoSpeechRecognition module safely so Expo Go never crashes
// on import, while EAS / dev builds get full native Android & iOS speech recognition.
function getNativeSpeechModule(): any | null {
  if (Platform.OS === 'web') return null;
  try {
    return requireOptionalNativeModule('ExpoSpeechRecognition') ?? null;
  } catch {
    return null;
  }
}

type Status =
  | 'idle'
  | 'listening'
  | 'done'
  | 'nospeech'
  | 'denied'
  | 'nomic'
  | 'network'
  | 'unsupported';

type Locale = 'en' | 'bn' | 'hi';

export interface VoiceSearchOverlayProps {
  /** Show / hide the voice search overlay. Recognition starts automatically when opened. */
  open: boolean;
  onClose: () => void;
  /** Called once with the spoken or selected search text. */
  onResult: (text: string) => void;
  /** App locale (`en`, `bn`, `hi`), used for UI labels & speech language. */
  locale?: string;
}

const TEXT: Record<
  Locale,
  {
    listening: string;
    speakNow: string;
    tapToStop: string;
    tapToRetry: string;
    nospeech: string;
    denied: string;
    nomic: string;
    network: string;
    unsupported: string;
    close: string;
    recognized: string;
    quickTerms: string;
    typeHint: string;
  }
> = {
  en: {
    listening: 'Listening…',
    speakNow: 'Speak now',
    tapToStop: 'Tap the mic when you’re done',
    tapToRetry: 'Tap the mic to try again',
    nospeech: 'Didn’t catch anything',
    denied: 'Microphone permission blocked',
    nomic: 'No microphone found',
    network: 'Speech service unreachable right now',
    unsupported: 'On-device speech engine unavailable here — tap a specialty or type below',
    close: 'Close',
    recognized: 'Searching…',
    quickTerms: 'Quick voice terms',
    typeHint: 'Or type doctor, clinic, specialty…',
  },
  bn: {
    listening: 'শুনছি…',
    speakNow: 'এখন বলুন',
    tapToStop: 'বলা শেষ হলে মাইকে ট্যাপ করুন',
    tapToRetry: 'আবার চেষ্টা করতে মাইকে ট্যাপ করুন',
    nospeech: 'কোনো কথা শোনা যায়নি',
    denied: 'মাইক্রোফোনের অনুমতি দেওয়া হয়নি',
    nomic: 'কোনো মাইক্রোফোন পাওয়া যায়নি',
    network: 'নেটওয়ার্ক সমস্যা হচ্ছে',
    unsupported: 'ডিভাইসে ভয়েস ইঞ্জিন নেই — নিচ থেকে বেছে নিন বা লিখুন',
    close: 'বন্ধ করুন',
    recognized: 'খোঁজা হচ্ছে…',
    quickTerms: 'দ্রুত অনুসন্ধান',
    typeHint: 'ডাক্তার, ক্লিনিক বা বিভাগ লিখুন…',
  },
  hi: {
    listening: 'सुन रहा हूँ…',
    speakNow: 'अभी बोलें',
    tapToStop: 'बोलने के बाद माइक पर टैप करें',
    tapToRetry: 'फिर से कोशिश करने के लिए माइक पर टैप करें',
    nospeech: 'कुछ सुनाई नहीं दिया',
    denied: 'माइक्रोफ़ोन की अनुमति नहीं है',
    nomic: 'कोई माइक्रोफ़ोन नहीं मिला',
    network: 'नेटवर्क समस्या है',
    unsupported: 'इस बिल्ड में वॉइस इंजन उपलब्ध नहीं है — नीचे से चुनें या लिखें',
    close: 'बंद करें',
    recognized: 'खोजा जा रहा है…',
    quickTerms: 'त्वरित खोज',
    typeHint: 'डॉक्टर, क्लिनिक या विशेषज्ञता लिखें…',
  },
};

const QUICK_VOICE_TERMS = [
  'Cardiologist',
  'Pediatrician',
  'Allopathy',
  'Homeopathy',
  'Ayurveda',
  'Dermatologist',
];

const BAR_COLORS = ['#1C63E7', '#16A34A', '#1C63E7', '#16A34A', '#1C63E7'];

function resolveLocale(loc?: string): Locale {
  if (!loc) return 'en';
  const base = loc.toLowerCase().slice(0, 2);
  if (base === 'bn') return 'bn';
  if (base === 'hi') return 'hi';
  return 'en';
}

function getSpeechLang(loc: Locale): string {
  if (loc === 'bn') return 'bn-IN';
  if (loc === 'hi') return 'hi-IN';
  return 'en-IN';
}

export function VoiceSearchOverlay({
  open,
  onClose,
  onResult,
  locale,
}: VoiceSearchOverlayProps) {
  const loc = resolveLocale(locale);
  const copy = TEXT[loc];

  const [status, setStatus] = useState<Status>('idle');
  const [transcript, setTranscript] = useState('');
  const [manualText, setManualText] = useState('');
  const [audioDetected, setAudioDetected] = useState(false);

  const recognitionRef = useRef<any>(null);
  const nativeSubscriptionsRef = useRef<Array<{ remove?: () => void }>>([]);
  const latestTranscriptRef = useRef('');
  const finishTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopFallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deliveredRef = useRef(false);
  const onResultRef = useRef(onResult);
  const onCloseRef = useRef(onClose);
  const locRef = useRef(loc);

  onResultRef.current = onResult;
  onCloseRef.current = onClose;
  locRef.current = loc;

  // Animations (all native-driver safe)
  const outerRingAnim = useRef(new Animated.Value(0)).current;
  const innerRingAnim = useRef(new Animated.Value(0)).current;
  const barAnims = useRef(
    BAR_COLORS.map((_, idx) => new Animated.Value(idx % 2 === 0 ? 0.35 : 0.6))
  ).current;

  const removeNativeSubscriptions = useCallback(() => {
    nativeSubscriptionsRef.current.forEach((sub) => {
      try {
        sub?.remove?.();
      } catch {}
    });
    nativeSubscriptionsRef.current = [];
  }, []);

  const cleanupRecognition = useCallback(() => {
    if (finishTimerRef.current) {
      clearTimeout(finishTimerRef.current);
      finishTimerRef.current = null;
    }
    if (stopFallbackTimerRef.current) {
      clearTimeout(stopFallbackTimerRef.current);
      stopFallbackTimerRef.current = null;
    }
    if (fallbackTimerRef.current) {
      clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    removeNativeSubscriptions();
    const nativeMod = getNativeSpeechModule();
    if (nativeMod) {
      try {
        nativeMod.abort?.();
      } catch {}
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort?.();
        recognitionRef.current.stop?.();
      } catch {}
      recognitionRef.current = null;
    }
  }, [removeNativeSubscriptions]);

  // Animate pulsing rings & 5-bar waveform while listening
  useEffect(() => {
    let ringLoop1: Animated.CompositeAnimation | null = null;
    let ringLoop2: Animated.CompositeAnimation | null = null;
    const barLoops: Animated.CompositeAnimation[] = [];

    if (open && status === 'listening') {
      outerRingAnim.setValue(0);
      innerRingAnim.setValue(0);

      ringLoop1 = Animated.loop(
        Animated.timing(outerRingAnim, {
          toValue: 1,
          duration: 1500,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        })
      );
      ringLoop2 = Animated.loop(
        Animated.sequence([
          Animated.delay(250),
          Animated.timing(innerRingAnim, {
            toValue: 1,
            duration: 1400,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
        ])
      );
      ringLoop1.start();
      ringLoop2.start();

      barAnims.forEach((anim, i) => {
        const minScale = 0.28 + (i % 2) * 0.08;
        const maxScale = i === 2 ? 1 : 0.78 + (i % 2) * 0.14;
        const loop = Animated.loop(
          Animated.sequence([
            Animated.delay(i * 90),
            Animated.timing(anim, {
              toValue: maxScale,
              duration: 320 + i * 35,
              easing: Easing.inOut(Easing.ease),
              useNativeDriver: true,
            }),
            Animated.timing(anim, {
              toValue: minScale,
              duration: 320 + i * 35,
              easing: Easing.inOut(Easing.ease),
              useNativeDriver: true,
            }),
          ])
        );
        barLoops.push(loop);
        loop.start();
      });
    } else {
      outerRingAnim.setValue(0);
      innerRingAnim.setValue(0);
      barAnims.forEach((anim) => anim.setValue(0.32));
    }

    return () => {
      ringLoop1?.stop();
      ringLoop2?.stop();
      barLoops.forEach((l) => l.stop());
    };
  }, [open, status, outerRingAnim, innerRingAnim, barAnims]);

  const deliverResult = useCallback(
    (raw: string) => {
      const cleaned = raw.trim();
      if (!cleaned || deliveredRef.current) return;
      deliveredRef.current = true;
      setTranscript(cleaned);
      setStatus('done');
      cleanupRecognition();
      finishTimerRef.current = setTimeout(() => {
        onResultRef.current(cleaned);
        onCloseRef.current();
      }, 420);
    },
    [cleanupRecognition]
  );

  const requestMicPermission = useCallback(async (): Promise<boolean> => {
    if (Platform.OS === 'web') return true;
    try {
      if (Platform.OS === 'android') {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
          {
            title: 'Microphone Permission',
            message:
              'Doctor Contact uses your microphone to search for doctors, clinics, and specializations.',
            buttonNeutral: 'Ask Later',
            buttonNegative: 'Cancel',
            buttonPositive: 'Allow',
          }
        );
        if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
          return false;
        }
      }

      const nativeMod = getNativeSpeechModule();
      if (nativeMod?.requestPermissionsAsync) {
        const res = await nativeMod.requestPermissionsAsync();
        if (!res?.granted) {
          return false;
        }
      }
      return true;
    } catch {
      return false;
    }
  }, []);

  const startNativeRecognition = useCallback(
    (nativeMod: any, langCode: string, allowLangFallback: boolean) => {
      removeNativeSubscriptions();
      latestTranscriptRef.current = '';
      setAudioDetected(false);

      const onResult = (event: ExpoSpeechRecognitionResultEvent) => {
        if (deliveredRef.current) return;
        const bestTranscript = event?.results?.[0]?.transcript || '';
        const cleaned = bestTranscript.trim();
        if (cleaned) {
          setAudioDetected(true);
          latestTranscriptRef.current = cleaned;
          setTranscript(cleaned);
        }
        if (event?.isFinal && cleaned) {
          deliverResult(cleaned);
        }
      };

      const onSpeechOrSound = () => {
        setAudioDetected(true);
      };

      const onVolumeChange = (event: { value?: number }) => {
        if (typeof event?.value === 'number' && event.value > 0.5) {
          setAudioDetected(true);
        }
      };

      const onNoMatch = () => {
        if (deliveredRef.current) return;
        if (latestTranscriptRef.current) {
          deliverResult(latestTranscriptRef.current);
        } else {
          setStatus((prev) => (prev === 'listening' ? 'nospeech' : prev));
        }
      };

      const onError = (event: ExpoSpeechRecognitionErrorEvent) => {
        if (deliveredRef.current) return;
        const err = String(event?.error || '');

        // Fallback to standard en-US if regional locale isn't installed on device
        if (
          (err === 'language-not-supported' || event?.code === 12 || event?.code === 13) &&
          allowLangFallback &&
          langCode !== 'en-US'
        ) {
          startNativeRecognition(nativeMod, 'en-US', false);
          return;
        }

        if (latestTranscriptRef.current) {
          deliverResult(latestTranscriptRef.current);
          return;
        }

        if (err === 'not-allowed' || err === 'service-not-allowed') {
          setStatus('denied');
        } else if (err === 'audio-capture') {
          setStatus('nomic');
        } else if (err === 'network') {
          setStatus('network');
        } else if (err === 'no-speech' || err === 'speech-timeout' || err === 'aborted') {
          setStatus('nospeech');
        } else {
          setStatus('nospeech');
        }
      };

      const onEnd = () => {
        if (deliveredRef.current) return;
        if (latestTranscriptRef.current) {
          deliverResult(latestTranscriptRef.current);
        } else {
          setStatus((prev) => (prev === 'listening' ? 'nospeech' : prev));
        }
      };

      if (typeof nativeMod.addListener === 'function') {
        nativeSubscriptionsRef.current = [
          nativeMod.addListener('result', onResult),
          nativeMod.addListener('soundstart', onSpeechOrSound),
          nativeMod.addListener('speechstart', onSpeechOrSound),
          nativeMod.addListener('volumechange', onVolumeChange),
          nativeMod.addListener('nomatch', onNoMatch),
          nativeMod.addListener('error', onError),
          nativeMod.addListener('end', onEnd),
        ];
      }

      try {
        nativeMod.start({
          lang: langCode,
          interimResults: true,
          maxAlternatives: 1,
          continuous: false,
          requiresOnDeviceRecognition: false,
          addsPunctuation: false,
          volumeChangeEventOptions: {
            enabled: true,
            intervalMillis: 150,
          },
          androidIntentOptions: {
            EXTRA_LANGUAGE_MODEL: 'free_form',
          },
        });
      } catch (startErr) {
        console.warn('[VoiceSearch] Native recognition start failed:', startErr);
        removeNativeSubscriptions();
        setStatus('unsupported');
      }
    },
    [deliverResult, removeNativeSubscriptions]
  );

  const startListening = useCallback(async () => {
    cleanupRecognition();
    deliveredRef.current = false;
    latestTranscriptRef.current = '';
    setTranscript('');
    setAudioDetected(false);
    setStatus('listening');

    const hasPerm = await requestMicPermission();
    if (!hasPerm) {
      setStatus('denied');
      return;
    }

    // 1) Native Android / iOS Speech Recognition via expo-speech-recognition
    const nativeMod = getNativeSpeechModule();
    if (Platform.OS !== 'web' && nativeMod) {
      const available =
        typeof nativeMod.isRecognitionAvailable === 'function'
          ? nativeMod.isRecognitionAvailable()
          : true;

      if (available) {
        startNativeRecognition(nativeMod, getSpeechLang(locRef.current), true);
        return;
      }
    }

    // 2) Web Speech Recognition API (browser / web bundle)
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        try {
          const recognition = new SpeechRecognition();
          recognition.lang = getSpeechLang(locRef.current);
          recognition.interimResults = true;
          recognition.maxAlternatives = 1;
          recognition.continuous = false;

          let latestTranscript = '';

          recognition.onresult = (event: any) => {
            let interim = '';
            let finalText = '';
            for (let i = event.resultIndex || 0; i < (event.results?.length || 0); i++) {
              const res = event.results[i];
              const chunk = res?.[0]?.transcript || '';
              if (res?.isFinal) finalText += chunk;
              else interim += chunk;
            }
            latestTranscript = (finalText || interim).trim();
            if (latestTranscript) {
              setAudioDetected(true);
              setTranscript(latestTranscript);
            }
            if (finalText.trim()) {
              deliverResult(finalText);
            }
          };

          recognition.onerror = (event: any) => {
            const err = String(event?.error || '');
            if (err === 'not-allowed' || err === 'service-not-allowed') {
              setStatus('denied');
            } else if (err === 'audio-capture') {
              setStatus('nomic');
            } else if (err === 'network') {
              setStatus('network');
            } else {
              setStatus('nospeech');
            }
          };

          recognition.onend = () => {
            if (!deliveredRef.current) {
              if (latestTranscript) {
                deliverResult(latestTranscript);
              } else {
                setStatus((prev) => (prev === 'listening' ? 'nospeech' : prev));
              }
            }
          };

          recognitionRef.current = recognition;
          recognition.start();
          return;
        } catch {
          // Fall through
        }
      }
    }

    // 3) Fallback (only reached in Expo Go or devices lacking an in-app SpeechRecognizer service)
    fallbackTimerRef.current = setTimeout(() => {
      setStatus((prev) => (prev === 'listening' ? 'unsupported' : prev));
    }, 1600);
  }, [cleanupRecognition, deliverResult, requestMicPermission, startNativeRecognition]);

  useEffect(() => {
    if (open) {
      setManualText('');
      startListening();
    } else {
      cleanupRecognition();
      setStatus('idle');
      setTranscript('');
      setAudioDetected(false);
    }
    return cleanupRecognition;
  }, [open, startListening, cleanupRecognition]);

  const handleMicPress = () => {
    if (status === 'listening') {
      if (transcript.trim()) {
        deliverResult(transcript);
        return;
      }
      const nativeMod = getNativeSpeechModule();
      if (nativeMod?.stop) {
        try {
          nativeMod.stop();
          stopFallbackTimerRef.current = setTimeout(() => {
            if (!deliveredRef.current) {
              setStatus((prev) => (prev === 'listening' ? 'nospeech' : prev));
            }
          }, 900);
          return;
        } catch {}
      }
      cleanupRecognition();
      setStatus('nospeech');
    } else {
      startListening();
    }
  };

  const handleClose = () => {
    cleanupRecognition();
    onClose();
  };

  const isListening = status === 'listening';
  const isError =
    status === 'denied' ||
    status === 'nomic' ||
    status === 'network' ||
    status === 'nospeech' ||
    status === 'unsupported';

  let headline = copy.listening;
  let subline = audioDetected ? copy.speakNow : copy.tapToStop;
  if (status === 'done') {
    headline = copy.recognized;
    subline = `"${transcript}"`;
  } else if (status === 'nospeech') {
    headline = copy.nospeech;
    subline = copy.tapToRetry;
  } else if (status === 'denied') {
    headline = copy.denied;
    subline = copy.tapToRetry;
  } else if (status === 'nomic') {
    headline = copy.nomic;
    subline = copy.tapToRetry;
  } else if (status === 'network') {
    headline = copy.network;
    subline = copy.tapToRetry;
  } else if (status === 'unsupported') {
    headline = copy.speakNow;
    subline = copy.unsupported;
  }

  return (
    <Modal
      visible={open}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
      statusBarTranslucent
    >
      <Pressable style={styles.backdrop} onPress={handleClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          {/* Top Brand Gradient Accent Bar */}
          <LinearGradient
            colors={['#1C63E7', '#16A34A']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.accentBar as any}
          />

          {/* Header: LOGO.png + Close */}
          <View style={styles.header}>
            <Image
              source={require('../assets/LOGO.png')}
              style={styles.brandLogo}
              resizeMode="contain"
            />
            <TouchableOpacity
              onPress={handleClose}
              style={styles.closeBtn}
              activeOpacity={0.75}
              accessibilityLabel={copy.close}
            >
              <Icon name="x" size={18} color={Colors.light.ink600} />
            </TouchableOpacity>
          </View>

          {/* Center Animated Sphere with logo-icon.png */}
          <View style={styles.sphereZone}>
            {isListening && (
              <>
                <Animated.View
                  style={[
                    styles.outerRing,
                    {
                      transform: [
                        {
                          scale: outerRingAnim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [1, 1.55],
                          }),
                        },
                      ],
                      opacity: outerRingAnim.interpolate({
                        inputRange: [0, 0.25, 1],
                        outputRange: [0.55, 0.35, 0],
                      }),
                    },
                  ]}
                />
                <Animated.View
                  style={[
                    styles.innerRing,
                    {
                      transform: [
                        {
                          scale: innerRingAnim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [1, 1.36],
                          }),
                        },
                      ],
                      opacity: innerRingAnim.interpolate({
                        inputRange: [0, 0.25, 1],
                        outputRange: [0.65, 0.4, 0],
                      }),
                    },
                  ]}
                />
              </>
            )}

            <View
              style={[
                styles.logoSphere,
                isListening && styles.logoSphereListening,
                status === 'done' && styles.logoSphereDone,
              ]}
            >
              <Image
                source={require('../assets/logo-icon.png')}
                style={styles.logoIcon}
                resizeMode="contain"
              />
            </View>
          </View>

          {/* Status Text & Live Transcript */}
          <Text
            style={[
              styles.headline,
              isListening && styles.headlineListening,
              status === 'done' && styles.headlineDone,
              isError && status !== 'unsupported' && styles.headlineError,
            ]}
          >
            {headline}
          </Text>

          {transcript ? (
            <View style={styles.transcriptPill}>
              <Text style={styles.transcriptText}>“{transcript}”</Text>
            </View>
          ) : (
            <Text style={styles.subline}>{subline}</Text>
          )}

          {/* 5-Bar Sound Waveform (Blue / Green alternating) */}
          <View style={styles.waveRow}>
            {barAnims.map((anim, i) => (
              <Animated.View
                key={i}
                style={[
                  styles.waveBar,
                  {
                    backgroundColor: BAR_COLORS[i],
                    opacity: isListening ? 1 : 0.28,
                    transform: [{ scaleY: anim }],
                  },
                ]}
              />
            ))}
          </View>

          {/* Mic Action Button (Green while listening, Blue for retry/idle) */}
          <TouchableOpacity
            onPress={handleMicPress}
            activeOpacity={0.85}
            style={styles.micTriggerWrap}
            accessibilityLabel={isListening ? copy.tapToStop : copy.tapToRetry}
          >
            <LinearGradient
              colors={isListening ? ['#16A34A', '#15803D'] : ['#1C63E7', '#1D4ED8']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.micTrigger}
            >
              <Icon name={isListening ? 'mic' : 'mic'} size={28} color="#FFFFFF" />
            </LinearGradient>
          </TouchableOpacity>
          <Text style={styles.micCaption}>
            {isListening ? copy.tapToStop : copy.tapToRetry}
          </Text>

          {/* Quick Terms & Type Fallback (helpful on Expo Go / quiet environments) */}
          <View style={styles.quickSection}>
            <Text style={styles.quickLabel}>{copy.quickTerms}</Text>
            <View style={styles.quickChipsRow}>
              {QUICK_VOICE_TERMS.map((term) => (
                <TouchableOpacity
                  key={term}
                  style={styles.quickChip}
                  onPress={() => deliverResult(term)}
                  activeOpacity={0.75}
                >
                  <Icon name="search" size={11} color="#1C63E7" />
                  <Text style={styles.quickChipText}>{term}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.manualRow}>
              <TextInput
                style={styles.manualInput}
                placeholder={copy.typeHint}
                placeholderTextColor={Colors.light.ink400}
                value={manualText}
                onChangeText={setManualText}
                onSubmitEditing={() => {
                  if (manualText.trim()) deliverResult(manualText);
                }}
                returnKeyType="search"
              />
              {manualText.trim().length > 0 && (
                <TouchableOpacity
                  style={styles.manualGoBtn}
                  onPress={() => deliverResult(manualText)}
                  activeOpacity={0.85}
                >
                  <Icon name="arrow-right" size={15} color="#FFFFFF" />
                </TouchableOpacity>
              )}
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
    backgroundColor: 'rgba(15, 27, 51, 0.58)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  sheet: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    overflow: 'hidden',
    alignItems: 'center',
    paddingBottom: 22,
    shadowColor: '#0F1B33',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.25,
    shadowRadius: 28,
    elevation: 18,
  },
  accentBar: {
    width: '100%',
    height: 4,
  },
  header: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 6,
  },
  brandLogo: {
    width: 132,
    height: 30,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sphereZone: {
    width: 146,
    height: 146,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    marginBottom: 8,
  },
  outerRing: {
    position: 'absolute',
    width: 98,
    height: 98,
    borderRadius: 49,
    backgroundColor: 'rgba(28, 99, 231, 0.16)',
    borderWidth: 1.5,
    borderColor: 'rgba(28, 99, 231, 0.35)',
  },
  innerRing: {
    position: 'absolute',
    width: 98,
    height: 98,
    borderRadius: 49,
    backgroundColor: 'rgba(22, 163, 74, 0.18)',
    borderWidth: 1.5,
    borderColor: 'rgba(22, 163, 74, 0.45)',
  },
  logoSphere: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#E2E8F0',
    shadowColor: '#1C63E7',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 14,
    elevation: 6,
  },
  logoSphereListening: {
    borderColor: '#16A34A',
    shadowColor: '#16A34A',
    shadowOpacity: 0.28,
  },
  logoSphereDone: {
    borderColor: '#1C63E7',
  },
  logoIcon: {
    width: 56,
    height: 56,
  },
  headline: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0F1B33',
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  headlineListening: {
    color: '#1C63E7',
  },
  headlineDone: {
    color: '#16A34A',
  },
  headlineError: {
    color: '#DC2626',
  },
  subline: {
    marginTop: 4,
    fontSize: 12.5,
    fontWeight: '500',
    color: '#64748B',
    textAlign: 'center',
    paddingHorizontal: 24,
    lineHeight: 18,
  },
  transcriptPill: {
    marginTop: 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    maxWidth: '88%',
  },
  transcriptText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#1C63E7',
    textAlign: 'center',
  },
  waveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 36,
    marginTop: 14,
    marginBottom: 14,
  },
  waveBar: {
    width: 5,
    height: 30,
    borderRadius: 3,
  },
  micTriggerWrap: {
    borderRadius: 36,
    shadowColor: '#16A34A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 6,
  },
  micTrigger: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micCaption: {
    marginTop: 8,
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748B',
  },
  quickSection: {
    width: '100%',
    marginTop: 16,
    paddingTop: 14,
    paddingHorizontal: 18,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  quickLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    color: '#94A3B8',
    marginBottom: 8,
  },
  quickChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  quickChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 99,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  quickChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#1E293B',
  },
  manualRow: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingLeft: 12,
    paddingRight: 6,
    height: 40,
  },
  manualInput: {
    flex: 1,
    fontSize: 12.5,
    color: '#0F1B33',
    fontWeight: '500',
  },
  manualGoBtn: {
    width: 28,
    height: 28,
    borderRadius: 9,
    backgroundColor: '#1C63E7',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
