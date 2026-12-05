import React, { useState, useEffect, useRef } from 'react';
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  X,
  Sun,
  Send,
  Sliders,
  Play,
  Repeat,
  Square,
} from 'lucide-react';
import { api } from '../api.js';
import { ConversationSession, ProviderType, SubPersonaProfile } from '../types.js';
import { CharacterPortrait } from './CharacterPortrait.js';

interface VoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSendMessage?: (message: string) => Promise<string>;
  conversationId?: string;
  activePersonaId?: string;
  activePersona?: SubPersonaProfile | null;
  provider?: ProviderType;
  modelId: string;
  searchGrounding?: boolean;
  mapsGrounding?: boolean;
  onConversationUpdated?: (conv: ConversationSession) => void;
  onExecuteActions?: (actions: any[]) => Promise<string>;
}

type NeuralVoiceName = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';

const NEURAL_VOICES: Array<{ id: NeuralVoiceName; label: string; character: string }> = [
  { id: 'Kore', label: 'Kore', character: 'Warm & Clear' },
  { id: 'Puck', label: 'Puck', character: 'Upbeat & Energetic' },
  { id: 'Charon', label: 'Charon', character: 'Deep & Calm' },
  { id: 'Fenrir', label: 'Fenrir', character: 'Bold & Grounded' },
  { id: 'Zephyr', label: 'Zephyr', character: 'Smooth & Modern' },
];

const VOICE_STYLES = [
  'Warm, intelligent, natural conversational voice assistant',
  'Sharp, crisp, direct executive assistant',
  'Calm, grounded, late-night radio host',
  'Expressive, upbeat creative collaborator',
];

const SILENT_WAV_DATA_URL =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

function detectIosEnvironment() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { isIOS: false, isStandalone: false };
  }
  const isIOS =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    Boolean((window.navigator as any).standalone);
  return { isIOS, isStandalone };
}

function getPreferredAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  const candidates = [
    'audio/mp4',
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/aac',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return '';
}

export const VoiceModal: React.FC<VoiceModalProps> = ({
  isOpen,
  onClose,
  onSendMessage,
  conversationId,
  activePersonaId,
  activePersona,
  provider = 'gemini',
  modelId,
  searchGrounding = true,
  mapsGrounding = false,
  onConversationUpdated,
  onExecuteActions,
}) => {
  const { isIOS, isStandalone } = detectIosEnvironment();
  const hasNativeSpeechRecognition =
    typeof window !== 'undefined' &&
    Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
  const hasMediaRecorder =
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined';

  // Use MediaRecorder on iPhone Home Screen web apps (where webkitSpeechRecognition fails silently)
  // or whenever native SpeechRecognition isn't present.
  const [inputEngine, setInputEngine] = useState<'speech' | 'recorder'>(() =>
    (isIOS && isStandalone) || !hasNativeSpeechRecognition ? 'recorder' : 'speech'
  );

  const [isListening, setIsListening] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [lastUserSpeech, setLastUserSpeech] = useState('');
  const [lastResponse, setLastResponse] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [typedFallback, setTypedFallback] = useState('');

  // Custom voice & hands-free settings
  const [showVoiceSettings, setShowVoiceSettings] = useState(false);
  const [voiceName, setVoiceName] = useState<NeuralVoiceName>('Kore');
  const [voiceStyle, setVoiceStyle] = useState<string>(VOICE_STYLES[0]);
  const [useNeuralTts, setUseNeuralTts] = useState(true);
  const [continuousMode, setContinuousMode] = useState(true);
  const [autoSendSilence, setAutoSendSilence] = useState(true);
  const [wakeWordMode, setWakeWordMode] = useState(false);
  const [deviceVoices, setDeviceVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedDeviceVoiceUri, setSelectedDeviceVoiceUri] = useState<string>('');
  const [isPreviewingVoice, setIsPreviewingVoice] = useState(false);

  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const vadIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const speechDetectedRef = useRef(false);
  const manualStopRef = useRef(false);
  const lastSpeechAtRef = useRef(0);
  const synthRef = useRef<SpeechSynthesis | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioUnlockedRef = useRef(false);

  // Refs synced each render to avoid stale closures inside async callbacks
  const activeConversationIdRef = useRef<string | undefined>(conversationId);
  const activePersonaIdRef = useRef<string | undefined>(activePersonaId);
  const onSendMessageRef = useRef(onSendMessage);
  const onConversationUpdatedRef = useRef(onConversationUpdated);
  const onExecuteActionsRef = useRef(onExecuteActions);
  const providerRef = useRef<ProviderType>(provider);
  const modelIdRef = useRef(modelId);
  const searchGroundingRef = useRef(searchGrounding);
  const mapsGroundingRef = useRef(mapsGrounding);
  const isProcessingRef = useRef(isProcessing);
  const isSpeakingRef = useRef(isSpeaking);
  const isMutedRef = useRef(isMuted);
  const isOpenRef = useRef(isOpen);
  const continuousModeRef = useRef(continuousMode);
  const autoSendSilenceRef = useRef(autoSendSilence);
  const wakeWordModeRef = useRef(wakeWordMode);
  const awakeTurnRef = useRef(false);
  const useNeuralTtsRef = useRef(useNeuralTts);
  const voiceNameRef = useRef(voiceName);
  const voiceStyleRef = useRef(voiceStyle);
  const selectedDeviceVoiceUriRef = useRef(selectedDeviceVoiceUri);
  const inputEngineRef = useRef(inputEngine);

  activeConversationIdRef.current = conversationId;
  activePersonaIdRef.current = activePersonaId;
  onSendMessageRef.current = onSendMessage;
  onConversationUpdatedRef.current = onConversationUpdated;
  onExecuteActionsRef.current = onExecuteActions;
  providerRef.current = provider;
  modelIdRef.current = modelId;
  searchGroundingRef.current = searchGrounding;
  mapsGroundingRef.current = mapsGrounding;
  isProcessingRef.current = isProcessing;
  isSpeakingRef.current = isSpeaking;
  isMutedRef.current = isMuted;
  isOpenRef.current = isOpen;
  continuousModeRef.current = continuousMode;
  autoSendSilenceRef.current = autoSendSilence;
  wakeWordModeRef.current = wakeWordMode;
  useNeuralTtsRef.current = useNeuralTts;
  voiceNameRef.current = voiceName;
  voiceStyleRef.current = voiceStyle;
  selectedDeviceVoiceUriRef.current = selectedDeviceVoiceUri;
  inputEngineRef.current = inputEngine;

  useEffect(() => {
    api
      .getVoiceProfile()
      .then(res => {
        if (res.voiceProfile) {
          setVoiceName(res.voiceProfile.voiceName);
          setVoiceStyle(res.voiceProfile.voiceStyle);
          setContinuousMode(res.voiceProfile.continuousMode);
          setUseNeuralTts(res.voiceProfile.useNeuralTts);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      synthRef.current = window.speechSynthesis;
      const loadVoices = () => {
        const list = window.speechSynthesis
          .getVoices()
          .filter(v => v.lang.startsWith('en'));
        setDeviceVoices(list);
      };
      loadVoices();
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      return () => {
        stopAllAudio(false);
        cleanupMediaRecorder();
      };
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    recognition.onstart = () => {
      setVoiceError(null);
      setIsListening(true);
    };

    recognition.onresult = (event: any) => {
      let fullTranscript = '';
      for (let i = 0; i < event.results.length; i++) {
        fullTranscript += event.results[i][0].transcript;
      }
      setTranscript(fullTranscript);

      const lastResult = event.results[event.results.length - 1];
      if (lastResult && lastResult.isFinal && fullTranscript.trim()) {
        handleRecognizedSpeech(fullTranscript.trim());
      }
    };

    recognition.onerror = (event: any) => {
      setIsListening(false);
      if (event.error === 'service-not-allowed' || event.error === 'not-allowed') {
        if (hasMediaRecorder) {
          setInputEngine('recorder');
          setVoiceError('Switched to iPhone Voice Recorder — tap the orb and speak.');
        } else {
          setVoiceError(
            'Microphone access is blocked in this browser. Allow mic permissions or type below.'
          );
        }
      } else if (event.error === 'no-speech') {
        if (!wakeWordModeRef.current) {
          setVoiceError('No speech detected — tap the mic and speak clearly.');
        }
      } else if (event.error !== 'aborted') {
        setVoiceError(`Voice input paused (${event.error}). Tap the mic to try again.`);
      }
    };

    recognition.onend = () => {
      setIsListening(false);
      if (
        isOpenRef.current &&
        inputEngineRef.current === 'speech' &&
        wakeWordModeRef.current &&
        !isProcessingRef.current &&
        !isSpeakingRef.current
      ) {
        setTimeout(() => {
          if (
            isOpenRef.current &&
            inputEngineRef.current === 'speech' &&
            wakeWordModeRef.current &&
            !isProcessingRef.current &&
            !isSpeakingRef.current
          ) {
            startSpeechRecognition();
          }
        }, 280);
      }
    };

    recognitionRef.current = recognition;

    return () => {
      stopAllAudio(false);
      cleanupMediaRecorder();
      try {
        recognition.abort();
      } catch {}
    };
  }, []);

  // Auto-start speech listening on desktop browsers; iOS requires user tap first.
  useEffect(() => {
    if (isOpen && !isIOS && inputEngineRef.current === 'speech' && hasNativeSpeechRecognition) {
      const timer = setTimeout(() => {
        if (isOpenRef.current && !isProcessingRef.current) {
          startSpeechRecognition();
        }
      }, 240);
      return () => clearTimeout(timer);
    }
    if (!isOpen) {
      stopListening(true);
      stopAllAudio(false);
    }
  }, [isOpen]);

  const primeIosAudio = () => {
    const el = audioElRef.current;
    if (!el || audioUnlockedRef.current || isSpeakingRef.current) return;
    try {
      el.src = SILENT_WAV_DATA_URL;
      const p = el.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          if (el.src === SILENT_WAV_DATA_URL && !isSpeakingRef.current) {
            el.pause();
            el.currentTime = 0;
          }
          audioUnlockedRef.current = true;
        }).catch(() => {});
      }
    } catch {
      // ignore unlock errors
    }
  };

  const cleanupMediaRecorder = () => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (vadIntervalRef.current) {
      clearInterval(vadIntervalRef.current);
      vadIntervalRef.current = null;
    }
    if (audioContextRef.current) {
      try {
        if (audioContextRef.current.state !== 'closed') {
          audioContextRef.current.close().catch(() => {});
        }
      } catch {}
      audioContextRef.current = null;
    }
    analyserRef.current = null;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(t => {
        try {
          t.stop();
        } catch {}
      });
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
    setIsRecording(false);
    setRecordingSeconds(0);
    setMicLevel(0);
  };

  // When starting the mic, preserveUnlock=true avoids canceling the silent unlock pulse
  // fired by primeIosAudio() on the same tap event.
  const stopAllAudio = (preserveUnlock = false) => {
    const el = audioElRef.current;
    if (el) {
      const isPlayingSilentUnlock = el.src === SILENT_WAV_DATA_URL && !isSpeakingRef.current;
      if (!preserveUnlock || !isPlayingSilentUnlock) {
        try {
          el.onended = null;
          el.onerror = null;
          el.pause();
          el.removeAttribute('src');
          el.load();
        } catch {}
      }
    }
    if (synthRef.current) {
      synthRef.current.cancel();
    }
    setIsSpeaking(false);
  };

  const afterSpeechComplete = () => {
    setIsSpeaking(false);
    if (!isOpenRef.current || isMutedRef.current) return;

    const shouldLoop =
      inputEngineRef.current === 'speech'
        ? continuousModeRef.current || wakeWordModeRef.current
        : continuousModeRef.current;

    if (!shouldLoop) return;

    setTimeout(() => {
      if (!isOpenRef.current || isProcessingRef.current || isSpeakingRef.current || isMutedRef.current) {
        return;
      }
      if (inputEngineRef.current === 'recorder') {
        startRecorderListening();
      } else if (recognitionRef.current) {
        startSpeechRecognition();
      }
    }, 260);
  };

  const speakWithDeviceFallback = (text: string) => {
    if (isMutedRef.current || !synthRef.current) {
      setIsSpeaking(false);
      return;
    }
    synthRef.current.cancel();
    const cleanSpeech = text
      .replace(/```[\s\S]*?```/g, ' Code snippet shown on screen. ')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1')
      .replace(/https?:\/\/\S+/g, '')
      .replace(/[*#`_~>]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1400);

    if (!cleanSpeech) {
      setIsSpeaking(false);
      return;
    }

    const utterance = new SpeechSynthesisUtterance(cleanSpeech);
    utterance.rate = 1.03;
    utterance.pitch = 1.0;

    const voices = synthRef.current.getVoices();
    const chosen =
      voices.find(v => v.voiceURI === selectedDeviceVoiceUriRef.current) ||
      voices.find(
        v =>
          v.lang.startsWith('en') &&
          (v.name.includes('Natural') ||
            v.name.includes('Samantha') ||
            v.name.includes('Daniel') ||
            v.name.includes('Google'))
      );
    if (chosen) utterance.voice = chosen;

    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = afterSpeechComplete;
    utterance.onerror = () => setIsSpeaking(false);
    synthRef.current.speak(utterance);
  };

  const playAudioDataUrl = async (audioDataUrl: string | undefined, fallbackText: string) => {
    if (isMutedRef.current) {
      setIsSpeaking(false);
      return;
    }
    if (!audioDataUrl || !useNeuralTtsRef.current) {
      speakWithDeviceFallback(fallbackText);
      return;
    }

    try {
      setIsSpeaking(true);
      const el = audioElRef.current || new Audio();
      audioElRef.current = el;
      el.onended = afterSpeechComplete;
      el.onerror = () => speakWithDeviceFallback(fallbackText);
      el.src = audioDataUrl;
      await el.play();
    } catch {
      setIsSpeaking(false);
      speakWithDeviceFallback(fallbackText);
    }
  };

  const speakResponse = async (
    text: string,
    overrideVoice?: NeuralVoiceName,
    overrideStyle?: string
  ) => {
    if (isMutedRef.current) return;
    stopAllAudio(false);

    if (useNeuralTtsRef.current) {
      try {
        setIsSpeaking(true);
        const res = await api.speakText(
          text,
          overrideVoice || voiceNameRef.current,
          overrideStyle || voiceStyleRef.current
        );
        if (!isOpenRef.current && !overrideVoice) {
          setIsSpeaking(false);
          return;
        }
        await playAudioDataUrl(res.audioDataUrl, text);
        return;
      } catch {
        setIsSpeaking(false);
      }
    }

    speakWithDeviceFallback(text);
  };

  const applyVoiceTurnResult = async (res: Awaited<ReturnType<typeof api.voiceTurn>>) => {
    if (res.conversationId) {
      activeConversationIdRef.current = res.conversationId;
    }
    if (res.conversation && onConversationUpdatedRef.current) {
      onConversationUpdatedRef.current(res.conversation);
    }
    if (res.executedUiActions && res.executedUiActions.length > 0 && onExecuteActionsRef.current) {
      void onExecuteActionsRef.current(res.executedUiActions);
    }
    if (res.transcript) {
      setLastUserSpeech(res.transcript);
    }
    setLastResponse(res.response);
    await playAudioDataUrl(res.audioDataUrl, res.speechText || res.response);
  };

  const submitAudioVoiceTurn = async (base64DataUrl: string, mimeType: string) => {
    isProcessingRef.current = true;
    setIsProcessing(true);
    setVoiceError(null);
    setTranscript('');

    try {
      const res = await api.voiceTurn({
        audio: base64DataUrl,
        mimeType,
        conversationId: activeConversationIdRef.current,
        personaId: activePersonaIdRef.current,
        provider: providerRef.current,
        modelId: modelIdRef.current,
        voiceName: voiceNameRef.current,
        voiceStyle: voiceStyleRef.current,
        includeAudio: useNeuralTtsRef.current && !isMutedRef.current,
        grounding: {
          search: searchGroundingRef.current,
          maps: mapsGroundingRef.current,
        },
      });

      if (res.emptyTranscript) {
        setVoiceError('Could not catch words — tap the orb and speak clearly.');
        return;
      }

      await applyVoiceTurnResult(res);
    } catch (err: any) {
      setVoiceError(err?.message || 'Voice turn failed. Tap the orb to try again.');
    } finally {
      isProcessingRef.current = false;
      setIsProcessing(false);
    }
  };

  const startSpeechRecognition = () => {
    setVoiceError(null);
    stopAllAudio(true);
    setTranscript('');

    if (!recognitionRef.current) {
      if (hasMediaRecorder) {
        setInputEngine('recorder');
        startRecorderListening();
      } else {
        setVoiceError(
          'Live speech recognition is unavailable here. Type below and Ra will speak back.'
        );
      }
      return;
    }

    try {
      recognitionRef.current.start();
    } catch {
      try {
        recognitionRef.current.stop();
      } catch {}
      setTimeout(() => {
        try {
          recognitionRef.current?.start();
        } catch {
          if (hasMediaRecorder) {
            setInputEngine('recorder');
            startRecorderListening();
          } else {
            setVoiceError('Unable to access microphone. Allow mic permission or type below.');
          }
        }
      }, 150);
    }
  };

  const startRecorderListening = async () => {
    setVoiceError(null);
    stopAllAudio(true);
    setTranscript('');

    if (!hasMediaRecorder) {
      setVoiceError('Microphone recording is unavailable in this view. Type below to talk to Ra.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      speechDetectedRef.current = false;
      manualStopRef.current = false;
      const startedAt = Date.now();
      lastSpeechAtRef.current = startedAt;

      const mimeType = getPreferredAudioMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = ev => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const chunks = audioChunksRef.current;
        const actualMime = recorder.mimeType || mimeType || 'audio/mp4';
        const wasManual = manualStopRef.current;
        const hadSpeech = speechDetectedRef.current;
        cleanupMediaRecorder();

        if (!chunks.length) return;
        const blob = new Blob(chunks, { type: actualMime });
        if (blob.size < 450) {
          setVoiceError('Recording was too short — tap the orb and speak clearly.');
          return;
        }
        // Only skip empty auto-timeouts where zero speech energy occurred
        if (!wasManual && !hadSpeech) {
          setVoiceError('No speech heard — tap the orb when you are ready to talk.');
          return;
        }

        try {
          const base64DataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
            reader.readAsDataURL(blob);
          });
          await submitAudioVoiceTurn(base64DataUrl, actualMime);
        } catch (err: any) {
          setVoiceError(err?.message || 'Audio processing failed.');
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);
      setRecordingSeconds(0);
      recordTimerRef.current = setInterval(() => {
        setRecordingSeconds(prev => prev + 1);
      }, 1000);

      // Attach lightweight Web Audio RMS volume + silence auto-send
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        try {
          const ctx: AudioContext = new AudioCtx();
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 512;
          source.connect(analyser);
          audioContextRef.current = ctx;
          analyserRef.current = analyser;

          const samples = new Uint8Array(analyser.fftSize);
          let lastUiLevel = 0;

          vadIntervalRef.current = setInterval(() => {
            if (!analyserRef.current || !mediaRecorderRef.current || mediaRecorderRef.current.state === 'inactive') {
              return;
            }
            analyserRef.current.getByteTimeDomainData(samples);
            let sumSquares = 0;
            for (let i = 0; i < samples.length; i++) {
              const centered = (samples[i] - 128) / 128;
              sumSquares += centered * centered;
            }
            const rms = Math.sqrt(sumSquares / samples.length);
            const scaled = Math.min(100, Math.round((rms * 420) / 5) * 5);
            if (scaled !== lastUiLevel) {
              lastUiLevel = scaled;
              setMicLevel(scaled);
            }

            const now = Date.now();
            const elapsed = now - startedAt;
            if (elapsed > 320 && rms > 0.022) {
              speechDetectedRef.current = true;
              lastSpeechAtRef.current = now;
            }

            if (autoSendSilenceRef.current) {
              const silenceMs = now - lastSpeechAtRef.current;
              if (
                (speechDetectedRef.current && elapsed >= 900 && silenceMs >= 1150) ||
                elapsed >= 25000
              ) {
                stopRecorderAndSend(false);
              }
            }
          }, 80);
        } catch {
          // If AudioContext fails on a locked device, manual tap-to-send still works cleanly.
        }
      }
    } catch (err: any) {
      cleanupMediaRecorder();
      setVoiceError(
        err?.name === 'NotAllowedError'
          ? 'Microphone permission denied. In iPhone Settings → Safari / Ra AI, allow Microphone, or type below.'
          : err?.message || 'Unable to start microphone recording.'
      );
    }
  };

  const stopRecorderAndSend = (isManual = true) => {
    manualStopRef.current = isManual;
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        cleanupMediaRecorder();
      }
    } else {
      cleanupMediaRecorder();
    }
  };

  const startListening = () => {
    primeIosAudio();
    if (inputEngineRef.current === 'recorder') {
      startRecorderListening();
    } else {
      startSpeechRecognition();
    }
  };

  const stopListening = (discardRecorder = false) => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
    }
    setIsListening(false);
    if (discardRecorder) {
      if (mediaRecorderRef.current) {
        mediaRecorderRef.current.ondataavailable = null;
        mediaRecorderRef.current.onstop = null;
        try {
          if (mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
          }
        } catch {}
      }
      cleanupMediaRecorder();
      return;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      stopRecorderAndSend(true);
    } else {
      cleanupMediaRecorder();
    }
  };

  const handleRecognizedSpeech = async (spokenText: string) => {
    const clean = spokenText.trim();
    if (!clean || isProcessingRef.current) return;

    if (wakeWordModeRef.current && !awakeTurnRef.current) {
      const prefixWake = clean.match(
        /^(?:(?:hey|hi|ok|okay|hello|yo)[\s,]+)?(?:ra|rah)\b[\s,.:!?]*(.*)$/i
      );
      const inlineWake = clean.match(
        /\b(?:hey|hi|ok|okay)\s+(?:ra|rah|raw)\b[\s,.:!?]*(.*)$/i
      );
      const matched = prefixWake || inlineWake;
      if (!matched) {
        setTranscript('');
        return;
      }
      const command = (matched[1] || '').trim();
      if (command.length < 2) {
        awakeTurnRef.current = true;
        setTranscript('');
        stopListening();
        await speakResponse('Yes? Go ahead.');
        return;
      }
      await handleFinalVoiceInput(command);
      return;
    }

    awakeTurnRef.current = false;
    await handleFinalVoiceInput(clean);
  };

  const handleFinalVoiceInput = async (spokenText: string) => {
    const clean = spokenText.trim();
    if (!clean || isProcessingRef.current) return;
    isProcessingRef.current = true;
    setIsProcessing(true);
    setVoiceError(null);
    setLastUserSpeech(clean);
    setTranscript('');
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      setIsListening(false);
    }

    try {
      const res = await api.voiceTurn({
        text: clean,
        conversationId: activeConversationIdRef.current,
        personaId: activePersonaIdRef.current,
        provider: providerRef.current,
        modelId: modelIdRef.current,
        voiceName: voiceNameRef.current,
        voiceStyle: voiceStyleRef.current,
        includeAudio: useNeuralTtsRef.current && !isMutedRef.current,
        grounding: {
          search: searchGroundingRef.current,
          maps: mapsGroundingRef.current,
        },
      });
      await applyVoiceTurnResult(res);
    } catch (err: any) {
      if (onSendMessageRef.current) {
        try {
          const reply = await onSendMessageRef.current(clean);
          setLastResponse(reply);
          await speakResponse(reply);
          return;
        } catch (fallbackErr: any) {
          setVoiceError(fallbackErr?.message || 'Voice reply failed.');
        }
      } else {
        setVoiceError(err?.message || 'Voice reply failed.');
      }
    } finally {
      isProcessingRef.current = false;
      setIsProcessing(false);
    }
  };

  const saveVoiceSettings = async (patch: {
    voiceName?: NeuralVoiceName;
    voiceStyle?: string;
    continuousMode?: boolean;
    useNeuralTts?: boolean;
  }) => {
    if (patch.voiceName) setVoiceName(patch.voiceName);
    if (patch.voiceStyle) setVoiceStyle(patch.voiceStyle);
    if (typeof patch.continuousMode === 'boolean') setContinuousMode(patch.continuousMode);
    if (typeof patch.useNeuralTts === 'boolean') setUseNeuralTts(patch.useNeuralTts);

    try {
      await api.updateVoiceProfile(patch);
    } catch {
      // ignore background sync error
    }
  };

  const handlePreviewVoice = async (targetVoice: NeuralVoiceName) => {
    primeIosAudio();
    setIsPreviewingVoice(true);
    await saveVoiceSettings({ voiceName: targetVoice, useNeuralTts: true });
    try {
      await speakResponse(
        `Hey Joshua, this is ${targetVoice}. Voice chat is tuned and ready whenever you are.`,
        targetVoice,
        voiceStyle
      );
    } finally {
      setIsPreviewingVoice(false);
    }
  };

  const handleTypedSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!typedFallback.trim() || isProcessing) return;
    primeIosAudio();
    const text = typedFallback.trim();
    setTypedFallback('');
    handleFinalVoiceInput(text);
  };

  const handleOrbTap = () => {
    primeIosAudio();
    if (isSpeaking) {
      stopAllAudio(false);
      startListening();
    } else if (isRecording) {
      stopRecorderAndSend(true);
    } else if (isListening) {
      stopListening();
    } else if (!isProcessing) {
      startListening();
    }
  };

  if (!isOpen) return null;

  const isActiveMic = isListening || isRecording;
  const ringScale = isRecording
    ? 1 + Math.min(0.32, micLevel / 280)
    : isActiveMic || isSpeaking
    ? 1.08
    : 0.96;

  return (
    <div
      style={{ height: 'var(--app-height, 100dvh)' }}
      className="fixed top-0 left-0 right-0 z-50 bg-[#050508]/[0.97] flex flex-col items-center justify-between p-4 sm:p-8 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] overflow-y-auto"
    >
      <audio ref={audioElRef} playsInline className="hidden" />

      {/* Top Header */}
      <div className="w-full max-w-2xl flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <CharacterPortrait
            name={activePersona?.name || 'Zaric'}
            src={activePersona?.image}
            accentHex={activePersona?.accentHex || '#f59e0b'}
            size="sm"
            roundedClass="rounded-full"
            className="border-amber-500/40"
          />
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-zinc-100 truncate">
              {activePersona?.name ? `${activePersona.name} Voice` : 'Zaric Voice Assistant'}
            </h2>
            <p className="text-[11px] text-zinc-400 truncate">
              {useNeuralTts ? `Voice: ${voiceName}` : 'Device Voice'} ·{' '}
              {inputEngine === 'recorder'
                ? autoSendSilence
                  ? 'Auto-send Voice'
                  : 'Tap-to-send Mic'
                : wakeWordMode
                ? 'Wake: “Hey Ra”'
                : continuousMode
                ? 'Hands-free Loop'
                : 'Push to Talk'}{' '}
              · {modelId}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => setShowVoiceSettings(!showVoiceSettings)}
            className={`min-h-[40px] px-3 rounded-full border text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
              showVoiceSettings
                ? 'bg-amber-500 text-black border-amber-400 font-semibold'
                : 'bg-[#14141f] hover:bg-[#1e1e2e] border-[#2a2a3c] text-zinc-300'
            }`}
            title="Pick Ra's voice & mic mode"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Pick Voice</span>
          </button>

          <button
            onClick={() => {
              if (isSpeaking) stopAllAudio(false);
              setIsMuted(!isMuted);
            }}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-[#14141f] hover:bg-[#1e1e2e] border border-[#2a2a3c] text-zinc-400 hover:text-zinc-200 transition cursor-pointer"
            title={isMuted ? 'Unmute Voice Output' : 'Mute Voice Output'}
          >
            {isMuted ? (
              <VolumeX className="w-4 h-4 text-red-400" />
            ) : (
              <Volume2 className="w-4 h-4 text-amber-400" />
            )}
          </button>

          <button
            onClick={() => {
              stopListening(true);
              stopAllAudio(false);
              onClose();
            }}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-[#14141f] hover:bg-[#1e1e2e] border border-[#2a2a3c] text-zinc-400 hover:text-zinc-200 transition cursor-pointer"
            title="Close Voice Assistant"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Interactive Voice Picker Drawer */}
      {showVoiceSettings && (
        <div className="w-full max-w-2xl mt-3 bg-[#101018] border border-[#28283a] rounded-2xl p-4 space-y-3.5 shadow-xl shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-zinc-100">
              Choose Ra’s Voice &amp; Mic Engine
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {hasMediaRecorder && hasNativeSpeechRecognition && (
                <button
                  onClick={() => {
                    stopListening(true);
                    setInputEngine(prev => (prev === 'recorder' ? 'speech' : 'recorder'));
                    setVoiceError(null);
                  }}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg border bg-[#161622] border-[#282838] text-zinc-200 text-[11px] font-medium cursor-pointer"
                >
                  Mic: {inputEngine === 'recorder' ? 'Recorder (Auto VAD)' : 'Live Dictation'}
                </button>
              )}

              {inputEngine === 'recorder' && (
                <button
                  onClick={() => setAutoSendSilence(prev => !prev)}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer transition ${
                    autoSendSilence
                      ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                      : 'bg-[#161622] border-[#282838] text-zinc-400'
                  }`}
                >
                  Auto-send pause: {autoSendSilence ? 'On' : 'Off'}
                </button>
              )}

              {inputEngine === 'speech' && (
                <button
                  onClick={() => {
                    const next = !wakeWordMode;
                    setWakeWordMode(next);
                    awakeTurnRef.current = false;
                    if (next && !isActiveMic && !isProcessing && !isSpeaking) {
                      startListening();
                    }
                  }}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[11px] font-medium flex items-center gap-1.5 cursor-pointer transition ${
                    wakeWordMode
                      ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                      : 'bg-[#161622] border-[#282838] text-zinc-400'
                  }`}
                >
                  <Mic className="w-3 h-3" />
                  <span>Wake “Hey Ra”: {wakeWordMode ? 'On' : 'Off'}</span>
                </button>
              )}

              <button
                onClick={() => saveVoiceSettings({ continuousMode: !continuousMode })}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[11px] font-medium flex items-center gap-1.5 cursor-pointer transition ${
                  continuousMode
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-[#161622] border-[#282838] text-zinc-400'
                }`}
              >
                <Repeat className="w-3 h-3" />
                <span>Loop: {continuousMode ? 'On' : 'Off'}</span>
              </button>

              <button
                onClick={() => saveVoiceSettings({ useNeuralTts: !useNeuralTts })}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer transition ${
                  useNeuralTts
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                    : 'bg-[#161622] border-[#282838] text-zinc-300'
                }`}
              >
                {useNeuralTts ? 'Engine: Ra Neural Voice' : 'Engine: iPhone Native'}
              </button>
            </div>
          </div>

          {useNeuralTts ? (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {NEURAL_VOICES.map(v => {
                  const selected = voiceName === v.id;
                  return (
                    <div
                      key={v.id}
                      className={`rounded-xl border p-2.5 flex flex-col justify-between gap-2 transition ${
                        selected
                          ? 'bg-amber-500/15 border-amber-500/50'
                          : 'bg-[#0a0a10] border-[#222232]'
                      }`}
                    >
                      <button
                        onClick={() => saveVoiceSettings({ voiceName: v.id })}
                        className="text-left cursor-pointer"
                      >
                        <div className="text-xs font-semibold text-zinc-100">{v.label}</div>
                        <div className="text-[10px] text-zinc-400">{v.character}</div>
                      </button>
                      <button
                        onClick={() => handlePreviewVoice(v.id)}
                        disabled={isPreviewingVoice}
                        className="min-h-[30px] w-full rounded-lg bg-[#181826] hover:bg-[#222236] border border-[#2c2c40] text-[10px] font-medium text-amber-300 flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Play className="w-2.5 h-2.5" />
                        <span>Hear</span>
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-zinc-400 block">Speaking Personality</label>
                <select
                  value={voiceStyle}
                  onChange={e => saveVoiceSettings({ voiceStyle: e.target.value })}
                  className="w-full bg-[#09090e] border border-[#252536] rounded-xl px-3 py-2 text-base sm:text-xs text-zinc-200 outline-none"
                >
                  {VOICE_STYLES.map(s => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </>
          ) : (
            <div className="space-y-1">
              <label className="text-[11px] text-zinc-400 block">
                iPhone / Browser System Voice
              </label>
              <select
                value={selectedDeviceVoiceUri}
                onChange={e => setSelectedDeviceVoiceUri(e.target.value)}
                className="w-full bg-[#09090e] border border-[#252536] rounded-xl px-3 py-2 text-base sm:text-xs text-zinc-200 outline-none"
              >
                <option value="">Default Natural Device Voice</option>
                {deviceVoices.map(dv => (
                  <option key={dv.voiceURI} value={dv.voiceURI}>
                    {dv.name} ({dv.lang})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}

      {/* Central Interactive Orb (GPU-lightweight mic-reactive rings, no heavy blur) */}
      <div className="flex flex-col items-center justify-center my-auto text-center max-w-lg w-full space-y-5 py-3">
        <button
          type="button"
          onClick={handleOrbTap}
          className="relative flex items-center justify-center cursor-pointer select-none bg-transparent border-0 p-2"
          title={isActiveMic ? 'Tap to stop / send' : isSpeaking ? 'Tap to interrupt' : 'Tap to talk'}
        >
          <div
            style={{ transform: `scale(${ringScale})` }}
            className={`absolute w-44 h-44 rounded-full border transition-transform duration-150 ${
              isActiveMic
                ? 'border-amber-400/50 bg-amber-500/10'
                : isSpeaking
                ? 'border-emerald-400/50 bg-emerald-500/10'
                : isProcessing
                ? 'border-amber-400/35 bg-amber-500/5'
                : 'border-zinc-700/35 bg-transparent'
            }`}
          />
          <div
            className={`relative w-32 h-32 sm:w-36 sm:h-36 rounded-full border-2 flex items-center justify-center overflow-hidden transition-colors duration-200 shadow-lg ${
              isActiveMic
                ? 'border-amber-400 bg-[#1a140a]'
                : isSpeaking
                ? 'border-emerald-400 bg-[#0b1914]'
                : isProcessing
                ? 'border-amber-500/60 bg-[#141420]'
                : 'border-[#2c2c3e] bg-[#11111a] hover:border-amber-500/40'
            }`}
          >
            {activePersona?.image ? (
              <img
                src={activePersona.image}
                alt={activePersona.name}
                className={`w-full h-full object-cover object-top transition-opacity ${
                  isProcessing ? 'opacity-65' : 'opacity-95'
                }`}
              />
            ) : (
              <Sun
                className={`w-11 h-11 sm:w-12 sm:h-12 transition-colors duration-200 ${
                  isActiveMic
                    ? 'text-amber-300'
                    : isSpeaking
                    ? 'text-emerald-300'
                    : isProcessing
                    ? 'text-amber-400 animate-spin'
                    : 'text-zinc-400'
                }`}
              />
            )}
          </div>
        </button>

        {/* Live Status & Transcript */}
        <div className="space-y-3 w-full px-2">
          <span className="text-xs font-mono uppercase tracking-wider text-amber-400 font-semibold block">
            {isRecording
              ? autoSendSilence
                ? `Listening (${recordingSeconds}s) — auto-sends on pause (or tap orb)`
                : `Recording (${recordingSeconds}s) — tap orb to send`
              : isListening
              ? wakeWordMode
                ? 'Standby — say “Hey Ra” followed by your question...'
                : 'Listening — speak freely...'
              : isProcessing
              ? 'Ra is responding...'
              : isSpeaking
              ? `${useNeuralTts ? voiceName : 'Ra'} speaking (tap orb to interrupt)`
              : inputEngine === 'recorder'
              ? autoSendSilence
                ? 'Tap the orb to talk (sends when you pause)'
                : 'Tap the orb to record, then tap again to send'
              : 'Tap the orb or microphone to talk'}
          </span>

          {transcript && (
            <div className="p-3 rounded-2xl bg-[#161622] border border-amber-500/30 text-sm text-zinc-100">
              {transcript}
            </div>
          )}

          {!transcript && lastUserSpeech && (
            <div className="text-xs text-zinc-400">
              <span className="text-zinc-500">You:</span> {lastUserSpeech}
            </div>
          )}

          {lastResponse && (
            <div className="p-3.5 rounded-2xl bg-[#111118] border border-[#232331] text-sm text-zinc-200 max-h-36 overflow-y-auto text-left leading-relaxed">
              {lastResponse}
            </div>
          )}

          {voiceError && (
            <div className="text-xs text-amber-300 bg-amber-950/30 border border-amber-800/50 rounded-xl px-3 py-2">
              {voiceError}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Controls + Type-to-Speak Fallback */}
      <div className="w-full max-w-lg flex flex-col items-center gap-3 shrink-0">
        {(hasNativeSpeechRecognition || hasMediaRecorder) && (
          <button
            type="button"
            onClick={handleOrbTap}
            disabled={isProcessing}
            className={`w-16 h-16 rounded-full flex items-center justify-center transition-colors shadow-lg cursor-pointer disabled:opacity-40 ${
              isActiveMic
                ? 'bg-red-500 hover:bg-red-600 text-white'
                : 'bg-white hover:bg-zinc-200 text-black font-bold'
            }`}
            title={isActiveMic ? 'Stop & Send' : 'Start Speaking'}
          >
            {isRecording ? (
              <Square className="w-5 h-5 fill-current" />
            ) : isListening ? (
              <MicOff className="w-6 h-6" />
            ) : (
              <Mic className="w-6 h-6" />
            )}
          </button>
        )}

        <form
          onSubmit={handleTypedSubmit}
          className="w-full flex items-center gap-2 bg-[#14141f] border border-[#28283a] rounded-full px-3 py-1.5"
        >
          <input
            type="text"
            value={typedFallback}
            onChange={e => setTypedFallback(e.target.value)}
            placeholder="Or type to hear Ra answer in your chosen voice..."
            autoCapitalize="sentences"
            autoCorrect="on"
            enterKeyHint="send"
            className="flex-1 min-h-[38px] bg-transparent text-base sm:text-sm text-zinc-100 placeholder-zinc-500 outline-none px-2 py-1"
          />
          <button
            type="submit"
            disabled={!typedFallback.trim() || isProcessing}
            className="w-10 h-10 rounded-full bg-amber-500 hover:bg-amber-400 text-black flex items-center justify-center disabled:opacity-30 cursor-pointer transition shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>
    </div>
  );
};
