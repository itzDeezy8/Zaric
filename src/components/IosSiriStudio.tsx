import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  Download,
  Copy,
  Check,
  Volume2,
  Sun,
  RefreshCw,
  Code2,
  ExternalLink,
  Layers,
  X,
  Play,
  Smartphone,
  Repeat,
  Share2,
  Wifi,
  ShieldCheck,
  KeyRound,
  Trash2,
  CheckCircle2,
  Lock,
  Cpu,
  FlaskConical,
  Globe,
} from 'lucide-react';
import { api } from '../api.js';
import {
  PhoneSyncStatusState,
  PhoneSyncVerificationSummary,
} from '../hooks/usePhoneSelfUpdate.js';
import { publishPhoneSyncDoc, User } from '../lib/firebase.js';
import { ArchitectTestVerificationResult } from '../types.js';
import { PWAInstallButton } from './PWAInstallButton.js';

function getSafeHttpUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

type WidgetPreviewMode = 'medium' | 'small' | 'lockscreen' | 'siri';
type NeuralVoiceName = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';

const NEURAL_VOICES: Array<{ id: NeuralVoiceName; label: string; character: string }> = [
  { id: 'Kore', label: 'Kore', character: 'Warm & Clear' },
  { id: 'Puck', label: 'Puck', character: 'Upbeat & Bright' },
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

export const IosSiriStudio: React.FC<{
  isAdmin?: boolean;
  firebaseUser?: User | null;
  themeColor?: string;
  autoApplyPhoneUpdates?: boolean;
  onToggleAutoApplyPhoneUpdates?: (next: boolean) => void;
  phoneSyncState?: PhoneSyncStatusState | null;
  onOpenSignIn?: () => void;
  onLaunchVoice?: () => void;
}> = ({
  isAdmin = false,
  firebaseUser = null,
  themeColor,
  autoApplyPhoneUpdates = true,
  onToggleAutoApplyPhoneUpdates,
  phoneSyncState = null,
  onOpenSignIn,
  onLaunchVoice,
}) => {
  const [serverUrl, setServerUrl] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.origin : ''
  );
  const [previewMode, setPreviewMode] = useState<WidgetPreviewMode>('siri');

  // Voice & Siri Assistant settings
  const [voiceName, setVoiceName] = useState<NeuralVoiceName>('Kore');
  const [voiceStyle, setVoiceStyle] = useState<string>(VOICE_STYLES[0]);
  const [continuousMode, setContinuousMode] = useState(true);
  const [useNeuralTts, setUseNeuralTts] = useState(true);
  const [previewingVoice, setPreviewingVoice] = useState<NeuralVoiceName | null>(null);

  const [widgetData, setWidgetData] = useState<{
    appName: string;
    status: string;
    memoryCount: number;
    creativeDraftCount: number;
    latestMemory: string;
    latestDraftTitle: string | null;
    quickPrompts: string[];
    voiceLaunchUrl: string;
    updatedAt: string;
  } | null>(null);

  const [kitPreview, setKitPreview] = useState<{
    scriptableWidgetCode: string;
    xcodeFiles: Record<string, string>;
  } | null>(null);

  const [selectedCodeTab, setSelectedCodeTab] = useState<string>('RaSolarWidget.js');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isLoadingData, setIsLoadingData] = useState(true);

  // Live Siri query tester
  const [siriQuery, setSiriQuery] = useState('Write a short two-line poem about late-night focus');
  const [siriResult, setSiriResult] = useState<{
    speechText: string;
    latencyMs: number;
    modelId?: string;
    audioDataUrl?: string;
  } | null>(null);
  const [isTestingSiri, setIsTestingSiri] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Signed iPhone Profile & Settings Pairing state
  const [signingStatus, setSigningStatus] = useState<{
    opensslAvailable: boolean;
    ready: boolean;
    mode: 'custom_ca' | 'ra_local_ca';
    subject: string;
    issuer: string;
    validTo: string;
    fingerprintSha256: string;
    hasCustomChain: boolean;
  } | null>(null);
  const [pairedProfiles, setPairedProfiles] = useState<
    Array<{
      id: string;
      deviceLabel: string;
      createdAt: string;
      lastUsedAt?: string;
      revoked: boolean;
    }>
  >([]);
  const [deviceLabelInput, setDeviceLabelInput] = useState('My iPhone');
  const [targetProfileServerUrl, setTargetProfileServerUrl] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.origin : ''
  );
  const [isIssuingProfile, setIsIssuingProfile] = useState(false);
  const [isIssuingCodePack, setIsIssuingCodePack] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [showCustomCertForm, setShowCustomCertForm] = useState(false);
  const [customCertPem, setCustomCertPem] = useState('');
  const [customKeyPem, setCustomKeyPem] = useState('');
  const [customChainPem, setCustomChainPem] = useState('');
  const [isSavingCert, setIsSavingCert] = useState(false);

  // Phone-to-App Live Self-Update Bridge + External PWA Brain state
  const [phoneUpdatePrompt, setPhoneUpdatePrompt] = useState('');
  const [isPushingPhoneUpdate, setIsPushingPhoneUpdate] = useState(false);
  const [phonePairLink, setPhonePairLink] = useState<string | null>(null);
  const [phoneSyncFeedback, setPhoneSyncFeedback] = useState<string | null>(null);
  const [externalPwaUrl, setExternalPwaUrl] = useState<string>(
    phoneSyncState?.externalPwaUrl || ''
  );
  const [phoneIsBrain, setPhoneIsBrain] = useState<boolean>(
    phoneSyncState?.phoneIsBrain ?? true
  );
  const [savingExternalPwa, setSavingExternalPwa] = useState(false);
  const [testUntilWorking, setTestUntilWorking] = useState(true);
  const [lastTestVerification, setLastTestVerification] = useState<
    PhoneSyncVerificationSummary | ArchitectTestVerificationResult | null
  >(phoneSyncState?.lastTestVerification || null);

  useEffect(() => {
    if (!phoneSyncState) return;
    if (typeof phoneSyncState.externalPwaUrl === 'string' && !externalPwaUrl) {
      setExternalPwaUrl(phoneSyncState.externalPwaUrl);
    }
    if (typeof phoneSyncState.phoneIsBrain === 'boolean') {
      setPhoneIsBrain(phoneSyncState.phoneIsBrain);
    }
    if (phoneSyncState.lastTestVerification) {
      setLastTestVerification(phoneSyncState.lastTestVerification);
    }
  }, [phoneSyncState?.revision]);

  useEffect(() => {
    loadIosData();
    return () => {
      if (audioRef.current) {
        try {
          audioRef.current.pause();
        } catch {}
      }
    };
  }, []);

  useEffect(() => {
    if (isAdmin) {
      loadSigningStatus();
    } else {
      setSigningStatus(null);
      setPairedProfiles([]);
    }
  }, [isAdmin]);

  const loadSigningStatus = async () => {
    try {
      const res = await api.getIosSigningStatus();
      setSigningStatus(res.signing);
      setPairedProfiles(res.pairedProfiles);
    } catch {
      // ignore if session locked
    }
  };

  const handleDownloadSignedOwnerProfile = async () => {
    setErrorMsg(null);
    setProfileNotice(null);
    setIsIssuingProfile(true);
    try {
      const targetUrl =
        targetProfileServerUrl.trim().replace(/\/+$/, '') ||
        cleanServerUrl ||
        window.location.origin;
      const res = await api.createOwnerProfileTicket({
        deviceLabel: deviceLabelInput.trim() || 'My iPhone',
        serverUrl: targetUrl,
      });
      await loadSigningStatus();
      setProfileNotice('Downloading signed profile — open iPhone Settings → Profile Downloaded → Install.');
      // Native top-level navigation triggers iOS Settings Profile install dialog cleanly
      window.location.assign(res.downloadPath);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not generate signed Owner iPhone profile.');
    } finally {
      setIsIssuingProfile(false);
    }
  };

  const handleDownloadPhoneProfileAndCode = async () => {
    setErrorMsg(null);
    setProfileNotice(null);
    setIsIssuingCodePack(true);
    try {
      const targetUrl =
        targetProfileServerUrl.trim().replace(/\/+$/, '') ||
        cleanServerUrl ||
        window.location.origin;
      const res = await api.createPhoneProfileCodeTicket({
        deviceLabel: deviceLabelInput.trim() || 'My iPhone',
        serverUrl: targetUrl,
        includeData: true,
      });
      await loadSigningStatus();
      setProfileNotice(
        'Downloading Zaric-iPhone-Profile-And-Full-Code.zip to your phone — contains your signed .mobileconfig profiles, Root CA trust cert, and complete self-updating codebase.'
      );
      window.location.assign(res.downloadPath);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not assemble combined phone profile + app code bundle.');
    } finally {
      setIsIssuingCodePack(false);
    }
  };

  const handleRevokeProfile = async (id: string) => {
    setErrorMsg(null);
    try {
      const res = await api.revokeIosPairedProfile(id);
      setPairedProfiles(res.pairedProfiles);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to revoke profile.');
    }
  };

  const handleSaveCustomCert = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setProfileNotice(null);
    setIsSavingCert(true);
    try {
      const res = await api.uploadIosSigningCert({
        certPem: customCertPem,
        keyPem: customKeyPem,
        chainPem: customChainPem || undefined,
      });
      setSigningStatus(res.signing);
      setCustomCertPem('');
      setCustomKeyPem('');
      setCustomChainPem('');
      setShowCustomCertForm(false);
      setProfileNotice('Custom trusted signing certificate activated.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not validate signing certificate.');
    } finally {
      setIsSavingCert(false);
    }
  };

  const handleResetCustomCert = async () => {
    setErrorMsg(null);
    setIsSavingCert(true);
    try {
      const res = await api.resetIosSigningCert();
      setSigningStatus(res.signing);
      setProfileNotice('Reverted to Ra Local Root CA profile signer.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to reset signing certificate.');
    } finally {
      setIsSavingCert(false);
    }
  };

  const handleSaveExternalPwa = async () => {
    setErrorMsg(null);
    setPhoneSyncFeedback(null);
    const trimmed = externalPwaUrl.trim();
    if (trimmed && !getSafeHttpUrl(trimmed)) {
      setErrorMsg('External PWA URL must start with https:// or http://.');
      return;
    }
    setSavingExternalPwa(true);
    try {
      const res = await api.saveExternalPwaConfig({
        externalPwaUrl: trimmed,
        phoneIsBrain,
      });
      setExternalPwaUrl(res.sync.externalPwaUrl || '');
      setPhoneIsBrain(res.sync.phoneIsBrain ?? true);
      setPhoneSyncFeedback(
        trimmed
          ? `External PWA Brain linked to ${trimmed} (phone brain ${
              res.sync.phoneIsBrain ? 'active' : 'standby'
            }).`
          : 'External PWA host preference cleared.'
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Sign in as Owner Admin first to save External PWA settings.');
    } finally {
      setSavingExternalPwa(false);
    }
  };

  const handlePushPhoneStateNow = async (withPrompt?: string) => {
    setErrorMsg(null);
    setPhoneSyncFeedback(null);
    setIsPushingPhoneUpdate(true);
    try {
      const cleanPrompt = withPrompt?.trim() || undefined;
      const cleanExternalUrl = getSafeHttpUrl(externalPwaUrl) || undefined;
      const res = await api.pushPhoneSync({
        sourceLabel: deviceLabelInput.trim() || 'My Phone',
        themeColor,
        voiceProfile: {
          voiceName,
          voiceStyle,
          continuousMode,
          useNeuralTts,
        },
        externalPwaUrl: cleanExternalUrl,
        phoneIsBrain,
        selfUpdatePrompt: cleanPrompt,
        testUntilWorking,
      });
      if (res.testVerification) {
        setLastTestVerification(res.testVerification);
      }
      if (firebaseUser && firebaseUser.emailVerified) {
        await publishPhoneSyncDoc(firebaseUser, {
          revision: res.sync.revision,
          themeColor,
          voiceName,
          voiceStyle,
          lastSummary: res.summary,
          selfUpdatePrompt: cleanPrompt,
          sourceLabel: deviceLabelInput.trim() || 'My Phone',
        }).catch(() => {});
      }
      if (cleanPrompt) {
        setPhoneUpdatePrompt('');
      }
      setPhoneSyncFeedback(res.summary || `Synced revision #${res.sync.revision}`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not push phone self-update.');
    } finally {
      setIsPushingPhoneUpdate(false);
    }
  };

  const handleCreatePhoneSyncLink = async () => {
    setErrorMsg(null);
    setPhoneSyncFeedback(null);
    try {
      const res = await api.createPhonePairToken({
        deviceLabel: deviceLabelInput.trim() || 'My iPhone',
        serverUrl: cleanServerUrl || window.location.origin,
      });
      setPhonePairLink(res.syncUrl);
      await handleCopy(res.syncUrl, 'phonePairUrl');
      setPhoneSyncFeedback(`1-tap sync link copied for ${res.deviceLabel}.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Sign in as Owner Admin first to create a phone pairing link.');
    }
  };

  const loadIosData = async (customUrl?: string) => {
    setIsLoadingData(true);
    setErrorMsg(null);
    try {
      const targetUrl = (customUrl ?? serverUrl).trim();
      const [wRes, kRes, vRes, pRes] = await Promise.all([
        api.getIosWidgetData(),
        api.getIosKitPreview(targetUrl || undefined),
        api.getVoiceProfile(),
        api.getPhoneSyncStatus().catch(() => null),
      ]);
      setWidgetData(wRes);
      setKitPreview({
        scriptableWidgetCode: kRes.scriptableWidgetCode,
        xcodeFiles: kRes.xcodeFiles,
      });
      if (vRes.voiceProfile) {
        setVoiceName(vRes.voiceProfile.voiceName);
        setVoiceStyle(vRes.voiceProfile.voiceStyle);
        setContinuousMode(vRes.voiceProfile.continuousMode);
        setUseNeuralTts(vRes.voiceProfile.useNeuralTts);
      }
      if (pRes?.sync) {
        if (typeof pRes.sync.externalPwaUrl === 'string') {
          setExternalPwaUrl(pRes.sync.externalPwaUrl);
        }
        if (typeof pRes.sync.phoneIsBrain === 'boolean') {
          setPhoneIsBrain(pRes.sync.phoneIsBrain);
        }
        if (pRes.sync.lastTestVerification) {
          setLastTestVerification(pRes.sync.lastTestVerification);
        }
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Unable to load iPhone & Siri configuration.');
    } finally {
      setIsLoadingData(false);
    }
  };

  const handleSaveVoice = async (patch: {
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
    } catch (err: any) {
      setErrorMsg(err.message || 'Unable to save voice preference.');
    }
  };

  const playAudioDataUrl = async (dataUrl: string, fallbackText?: string) => {
    if (audioRef.current) {
      try {
        audioRef.current.pause();
      } catch {}
    }
    try {
      const audio = new Audio(dataUrl);
      audioRef.current = audio;
      await audio.play();
    } catch {
      if (fallbackText) speakBrowserFallback(fallbackText);
    }
  };

  const speakBrowserFallback = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.0;
    window.speechSynthesis.speak(utterance);
  };

  const handlePreviewVoice = async (targetVoice: NeuralVoiceName) => {
    setPreviewingVoice(targetVoice);
    setErrorMsg(null);
    await handleSaveVoice({ voiceName: targetVoice, useNeuralTts: true });
    try {
      const sampleLine = `Hey Joshua, this is ${targetVoice}. I am installed on your phone and ready whenever you want to talk.`;
      const res = await api.speakText(sampleLine, targetVoice, voiceStyle);
      await playAudioDataUrl(res.audioDataUrl, sampleLine);
    } catch {
      speakBrowserFallback(`Hey Joshua, this is ${targetVoice} preview.`);
    } finally {
      setPreviewingVoice(null);
    }
  };

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setErrorMsg('Clipboard copy unavailable in this browser context.');
    }
  };

  const handleSendToNextPhone = async () => {
    const shareUrl = cleanServerUrl || window.location.origin;
    const voiceUrl = `${shareUrl}/?action=voice`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Ra AI Voice Assistant',
          text: 'Open Ra AI on your phone and add it to your Home Screen or Voice Shortcuts:',
          url: voiceUrl,
        });
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }
    await handleCopy(voiceUrl, 'sendPhone');
  };

  const handleTestSiri = async (overrideQuery?: string) => {
    const q = (overrideQuery ?? siriQuery).trim();
    if (!q || isTestingSiri) return;
    if (overrideQuery) setSiriQuery(overrideQuery);
    setIsTestingSiri(true);
    setErrorMsg(null);
    setPreviewMode('siri');

    try {
      const res = await api.askSiri(q, false);
      let audioDataUrl: string | undefined;

      if (autoSpeak && useNeuralTts) {
        try {
          const ttsRes = await api.speakText(res.speechText, voiceName, voiceStyle);
          audioDataUrl = ttsRes.audioDataUrl;
        } catch {
          // fallback below
        }
      }

      setSiriResult({
        speechText: res.speechText,
        latencyMs: res.latencyMs,
        modelId: res.modelId,
        audioDataUrl,
      });

      if (autoSpeak) {
        if (audioDataUrl) {
          await playAudioDataUrl(audioDataUrl, res.speechText);
        } else {
          speakBrowserFallback(res.speechText);
        }
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Siri voice test failed.');
    } finally {
      setIsTestingSiri(false);
    }
  };

  const cleanServerUrl = serverUrl.replace(/\/+$/, '');
  const siriAskEndpoint = `${cleanServerUrl}/api/siri/ask`;
  const siriAudioEndpoint = `${cleanServerUrl}/api/siri/ask-audio`;
  const voiceDeepLink = `${cleanServerUrl}/?action=voice`;
  const mobileConfigHref = `/api/ios/ra-assistant.mobileconfig${
    cleanServerUrl ? `?serverUrl=${encodeURIComponent(cleanServerUrl)}` : ''
  }`;
  const scriptableDownloadHref = `/api/ios/scriptable-widget.js${
    cleanServerUrl ? `?serverUrl=${encodeURIComponent(cleanServerUrl)}` : ''
  }`;
  const nativeZipDownloadHref = `/api/ios/native-kit.zip${
    cleanServerUrl ? `?serverUrl=${encodeURIComponent(cleanServerUrl)}` : ''
  }`;

  const codeFiles: Record<string, string> = kitPreview
    ? {
        'RaSolarWidget.js': kitPreview.scriptableWidgetCode,
        ...kitPreview.xcodeFiles,
      }
    : {};
  const activeCodeContent = codeFiles[selectedCodeTab] || '';

  return (
    <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain px-3 sm:px-6 py-4 sm:py-6 max-w-7xl w-full mx-auto space-y-5">
      {/* Studio Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#1f1f2e] pb-4">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-100">
            Download Zaric to iPhone &amp; Voice Assistant
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 max-w-2xl">
            Install Zaric directly onto your iPhone alongside Ra (separate Zaric icon, launch screen, and profile ID so it never overwrites Ra), with low-power connection resume and Siri shortcuts.
          </p>
          {widgetData && (
            <div className="text-xs text-zinc-500 pt-0.5 tabular-nums">
              Active voice: {voiceName} · {widgetData.memoryCount} memories · {widgetData.creativeDraftCount} adaptive drafts · Status {widgetData.status}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={mobileConfigHref}
            download="Zaric-iPhone-App.mobileconfig"
            className="min-h-[42px] flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs transition cursor-pointer whitespace-nowrap shrink-0"
            title="Download Zaric iPhone Profile to install beside Ra onto your Home Screen"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>Download Zaric iPhone App (.mobileconfig)</span>
          </a>

          <PWAInstallButton compact={false} />

          <a
            href={scriptableDownloadHref}
            download="RaSolarWidget.js"
            className="min-h-[42px] flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#181825] hover:bg-[#222234] border border-[#2d2d42] text-xs font-medium text-amber-300 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-amber-400" />
            <span>Widget (.js)</span>
          </a>

          <button
            onClick={handleSendToNextPhone}
            className="min-h-[42px] flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#181825] hover:bg-[#222234] border border-[#2d2d42] text-xs font-medium text-emerald-300 transition cursor-pointer whitespace-nowrap shrink-0"
            title="Send Zaric directly to another phone via AirDrop, Messages, or share link"
          >
            {copiedKey === 'sendPhone' ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Share2 className="w-3.5 h-3.5 text-emerald-400" />
            )}
            <span>{copiedKey === 'sendPhone' ? 'Link Copied to Send' : 'Send to Next Phone'}</span>
          </button>

          <a
            href={nativeZipDownloadHref}
            download="Zaric-iOS-Widget-Siri-Kit.zip"
            className="min-h-[42px] flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#181825] hover:bg-[#222234] border border-[#2d2d42] text-xs font-medium text-zinc-200 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-zinc-400" />
            <span>Xcode Kit (.zip)</span>
          </a>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border border-red-800/70 bg-red-950/40 text-xs text-red-200">
          <span>{errorMsg}</span>
          <button
            onClick={() => setErrorMsg(null)}
            className="p-1 text-zinc-400 hover:text-zinc-200 cursor-pointer"
            aria-label="Dismiss error"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Voice Picker Bar (Global for iPhone App, Siri Audio & Voice Chat) */}
      <section className="bg-[#111118] border border-[#232331] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">
              Pick Ra’s Voice for Your Phone
            </h2>
            <p className="text-xs text-zinc-400">
              Tap <strong>Hear</strong> to audition each neural voice. Your selected voice is used in Voice Mode and when Siri / Apple Shortcuts play Ra’s spoken replies.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={() => handleSaveVoice({ continuousMode: !continuousMode })}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 cursor-pointer transition ${
                continuousMode
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-[#161622] border-[#282838] text-zinc-400'
              }`}
            >
              <Repeat className="w-3.5 h-3.5" />
              <span>Hands-Free Loop: {continuousMode ? 'On' : 'Off'}</span>
            </button>

            {onLaunchVoice && (
              <button
                onClick={onLaunchVoice}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs flex items-center gap-1.5 cursor-pointer transition"
              >
                <Mic className="w-3.5 h-3.5" />
                <span>Talk Now</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {NEURAL_VOICES.map(v => {
            const isSelected = voiceName === v.id;
            const isAuditioning = previewingVoice === v.id;
            return (
              <div
                key={v.id}
                className={`rounded-xl border p-3 flex flex-col justify-between gap-2.5 transition ${
                  isSelected
                    ? 'bg-amber-500/12 border-amber-500/55'
                    : 'bg-[#0a0a10] border-[#222232]'
                }`}
              >
                <button
                  onClick={() => handleSaveVoice({ voiceName: v.id })}
                  className="text-left cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-100">{v.label}</span>
                    {isSelected && (
                      <span className="text-[10px] font-medium text-amber-400">Active</span>
                    )}
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-0.5">{v.character}</div>
                </button>

                <button
                  onClick={() => handlePreviewVoice(v.id)}
                  disabled={previewingVoice !== null}
                  className="min-h-[34px] w-full rounded-lg bg-[#181826] hover:bg-[#222236] border border-[#2c2c40] text-[11px] font-medium text-amber-300 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Play className="w-3 h-3" />
                  <span>{isAuditioning ? 'Speaking...' : 'Hear Voice'}</span>
                </button>
              </div>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
          <label className="text-xs text-zinc-400 shrink-0">Speaking Personality:</label>
          <select
            value={voiceStyle}
            onChange={e => handleSaveVoice({ voiceStyle: e.target.value })}
            className="flex-1 bg-[#09090e] border border-[#252536] rounded-xl px-3 py-2 text-xs text-zinc-200 outline-none"
          >
            {VOICE_STYLES.map(style => (
              <option key={style} value={style}>
                {style}
              </option>
            ))}
          </select>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: Interactive iPhone Widget & Siri Preview + Live Voice Tester */}
        <div className="lg:col-span-5 space-y-4">
          <section className="bg-[#111118] border border-[#232331] rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-zinc-100">
                iPhone &amp; Siri Live Preview
              </h2>
              <button
                onClick={() => loadIosData()}
                disabled={isLoadingData}
                className="min-h-[36px] flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#181825] hover:bg-[#222234] border border-[#2a2a3d] text-xs text-zinc-300 transition cursor-pointer"
                title="Refresh live widget snapshot"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingData ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>

            {/* Mode Switcher */}
            <div className="grid grid-cols-4 gap-1 p-1 bg-[#09090e] border border-[#20202e] rounded-xl">
              {(
                [
                  { id: 'siri', label: 'Siri' },
                  { id: 'medium', label: 'Medium' },
                  { id: 'small', label: 'Small' },
                  { id: 'lockscreen', label: 'Lock' },
                ] as const
              ).map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setPreviewMode(tab.id)}
                  className={`min-h-[36px] rounded-lg text-xs font-medium transition cursor-pointer ${
                    previewMode === tab.id
                      ? 'bg-amber-500 text-black font-semibold'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Mock iPhone Wallpaper Backdrop */}
            <div className="rounded-3xl bg-gradient-to-b from-[#121220] via-[#0b0b12] to-[#07070b] border border-[#252538] p-5 min-h-[260px] flex flex-col items-center justify-center relative overflow-hidden">
              {previewMode === 'medium' && (
                <div className="w-full max-w-[330px] rounded-[22px] bg-[#0c0c14] border border-[#2a2a3e] p-4 shadow-xl space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <Sun className="w-3.5 h-3.5 text-purple-400" />
                      <span className="font-solar font-bold text-xs text-purple-300 tracking-wider">
                        ZARIC
                      </span>
                    </div>
                    <span className="text-[11px] font-medium text-emerald-400">
                      {widgetData?.status === 'active' ? 'Active' : 'Ready'}
                    </span>
                  </div>

                  <div className="text-sm font-semibold text-zinc-100 truncate">
                    {widgetData?.latestDraftTitle
                      ? `Draft: ${widgetData.latestDraftTitle}`
                      : `Voice: ${voiceName} · Ready`}
                  </div>

                  <p className="text-xs text-zinc-400 line-clamp-2 leading-relaxed">
                    {widgetData?.latestMemory ||
                      'Tap to launch Zaric voice, live updates, or Book One drafting.'}
                  </p>

                  <div className="pt-1 flex items-center justify-between text-[11px] border-t border-[#1c1c2a]">
                    <span className="text-zinc-500 tabular-nums">
                      {widgetData?.memoryCount ?? 0} memories · {widgetData?.creativeDraftCount ?? 0} drafts
                    </span>
                    {onLaunchVoice ? (
                      <button
                        onClick={onLaunchVoice}
                        className="font-semibold text-amber-400 hover:underline cursor-pointer"
                      >
                        Ask Zaric →
                      </button>
                    ) : (
                      <span className="font-semibold text-amber-400">Ask Zaric →</span>
                    )}
                  </div>
                </div>
              )}

              {previewMode === 'small' && (
                <div className="w-[162px] h-[162px] rounded-[24px] bg-[#0c0c14] border border-[#2a2a3e] p-3.5 shadow-xl flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <Sun className="w-4 h-4 text-purple-400" />
                    <span className="text-[10px] font-medium text-emerald-400">Ready</span>
                  </div>
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-zinc-100">Tap to Ask Zaric</div>
                    <p className="text-[11px] text-zinc-400 line-clamp-3 leading-snug">
                      {widgetData?.latestMemory || 'Voice & memory connected.'}
                    </p>
                  </div>
                  <div className="text-[10px] font-medium text-amber-400">
                    Voice: {voiceName}
                  </div>
                </div>
              )}

              {previewMode === 'lockscreen' && (
                <div className="w-full max-w-[280px] flex flex-col items-center space-y-5 py-2">
                  <div className="text-center">
                    <div className="text-[11px] text-zinc-400">Sunday, November 15</div>
                    <div className="text-5xl font-bold tracking-tight text-zinc-100 tabular-nums">
                      3:04
                    </div>
                  </div>
                  <div className="w-full rounded-2xl bg-[#161624]/95 border border-white/15 px-3.5 py-2.5 text-left space-y-0.5">
                    <div className="text-[11px] font-semibold text-zinc-100">
                      ZARIC AI · {voiceName.toUpperCase()} READY
                    </div>
                    <div className="text-[11px] text-zinc-300 line-clamp-2">
                      {widgetData?.latestMemory || 'Tap to speak with Zaric'}
                    </div>
                  </div>
                </div>
              )}

              {previewMode === 'siri' && (
                <div className="w-full max-w-[330px] space-y-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-full bg-amber-500/20 border border-amber-400/50 flex items-center justify-center shrink-0">
                      <Mic className="w-4 h-4 text-amber-300" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] text-zinc-400">
                        “Hey Siri, Ask Ra” · Voice: {voiceName}
                      </div>
                      <div className="text-xs font-medium text-zinc-100 truncate">
                        {siriQuery}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#10101a] border border-[#2a2a3f] p-3.5 text-xs text-zinc-200 leading-relaxed space-y-2">
                    {isTestingSiri ? (
                      <div className="text-zinc-400">
                        Generating answer &amp; {voiceName} voice...
                      </div>
                    ) : siriResult ? (
                      <>
                        <p>{siriResult.speechText}</p>
                        <div className="flex items-center justify-between pt-2 border-t border-[#1e1e2e] text-[11px] text-zinc-500 tabular-nums">
                          <span>{siriResult.latencyMs}ms · {voiceName}</span>
                          <button
                            onClick={() =>
                              siriResult.audioDataUrl
                                ? playAudioDataUrl(siriResult.audioDataUrl, siriResult.speechText)
                                : speakBrowserFallback(siriResult.speechText)
                            }
                            className="flex items-center gap-1 text-amber-400 hover:underline cursor-pointer font-medium"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>Play {voiceName}</span>
                          </button>
                        </div>
                      </>
                    ) : (
                      <p className="text-zinc-400">
                        Ask a question below to hear Ra respond in your selected {voiceName} voice.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Live Siri Endpoint Tester */}
            <div className="space-y-2.5 pt-1 border-t border-[#1d1d2b]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-300">
                  Test “Hey Siri, Ask Ra”
                </span>
                <label className="flex items-center gap-1.5 text-[11px] text-zinc-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoSpeak}
                    onChange={e => setAutoSpeak(e.target.checked)}
                    className="accent-amber-500"
                  />
                  <span>Speak aloud in {voiceName}</span>
                </label>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={siriQuery}
                  onChange={e => setSiriQuery(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleTestSiri();
                    }
                  }}
                  placeholder="Ask anything as if speaking to Siri..."
                  className="flex-1 bg-[#09090e] border border-[#232331] focus:border-amber-500/50 rounded-xl px-3.5 py-2.5 text-base sm:text-xs text-zinc-100 placeholder:text-zinc-600 outline-none"
                />
                <button
                  onClick={() => handleTestSiri()}
                  disabled={isTestingSiri || !siriQuery.trim()}
                  className="min-h-[42px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs disabled:opacity-50 transition cursor-pointer shrink-0"
                >
                  {isTestingSiri ? 'Asking...' : 'Ask & Speak'}
                </button>
              </div>

              {widgetData?.quickPrompts && (
                <div className="flex flex-wrap gap-1.5">
                  {widgetData.quickPrompts.map(prompt => (
                    <button
                      key={prompt}
                      onClick={() => handleTestSiri(prompt)}
                      className="text-[11px] px-2.5 py-1.5 rounded-lg bg-[#161622] hover:bg-[#1f1f30] border border-[#262638] text-zinc-300 transition cursor-pointer text-left"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: Phone-to-App Self-Update Bridge + Standalone Phone App */}
        <div className="lg:col-span-7 space-y-4">
          {/* Phone-to-App Self-Update Bridge */}
          <section className="bg-[#111118] border border-emerald-500/30 rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-zinc-100">
                  Phone-to-App Self-Update Bridge
                </h2>
                <p className="text-xs text-zinc-400">
                  Push settings, theme, voice, or verified live code updates straight from your phone to this app.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setTestUntilWorking(prev => !prev)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${
                    testUntilWorking
                      ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                      : 'bg-[#161622] border-[#282838] text-zinc-400'
                  }`}
                  title="Runs TypeScript, full server/UI unit tests, and production bundle verification iteratively up to 3 repair passes before keeping any update"
                >
                  <FlaskConical className="w-3.5 h-3.5" />
                  <span>Test Until Working: {testUntilWorking ? 'On' : 'Off'}</span>
                </button>
                {onToggleAutoApplyPhoneUpdates && (
                  <button
                    type="button"
                    onClick={() => onToggleAutoApplyPhoneUpdates(!autoApplyPhoneUpdates)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-medium transition cursor-pointer shrink-0 ${
                      autoApplyPhoneUpdates
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                        : 'bg-[#161622] border-[#282838] text-zinc-400'
                    }`}
                  >
                    Auto-Apply Phone Updates: {autoApplyPhoneUpdates ? 'On' : 'Off'}
                  </button>
                )}
              </div>
            </div>

            {phoneSyncState && (
              <div className="text-[11px] text-zinc-400 bg-[#0a0a10] border border-[#212130] rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                <span>
                  Revision #{phoneSyncState.revision} · {phoneSyncState.lastSummary}
                </span>
                <span className="text-zinc-500">
                  {phoneSyncState.sourceLabel}
                </span>
              </div>
            )}

            {lastTestVerification && (
              <div
                className={`rounded-xl border px-3 py-2.5 text-xs space-y-1 ${
                  lastTestVerification.passed
                    ? 'bg-emerald-950/35 border-emerald-700/50 text-emerald-200'
                    : 'bg-red-950/35 border-red-700/50 text-red-200'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 font-medium">
                  <span className="inline-flex items-center gap-1.5">
                    <FlaskConical className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Verification Gate:{' '}
                      {lastTestVerification.passed ? 'All Tests Passed & Updated' : 'Auto-Reverted'}
                    </span>
                  </span>
                  <span className="font-mono text-[11px] opacity-85">
                    {lastTestVerification.attempts}/{lastTestVerification.maxAttempts} attempt(s)
                    {'passedTests' in lastTestVerification &&
                    typeof lastTestVerification.passedTests === 'number'
                      ? ` · ${lastTestVerification.passedTests}/${lastTestVerification.totalTests ?? lastTestVerification.passedTests} tests`
                      : ''}
                    {'durationMs' in lastTestVerification &&
                    typeof lastTestVerification.durationMs === 'number'
                      ? ` · ${lastTestVerification.durationMs}ms`
                      : ''}
                  </span>
                </div>
                <p className="text-[11px] opacity-90">{lastTestVerification.message}</p>
              </div>
            )}

            {phoneSyncFeedback && (
              <div className="rounded-xl bg-emerald-950/50 border border-emerald-800/70 px-3 py-2 text-xs text-emerald-200">
                {phoneSyncFeedback}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={phoneUpdatePrompt}
                onChange={e => setPhoneUpdatePrompt(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && phoneUpdatePrompt.trim() && !isPushingPhoneUpdate) {
                    e.preventDefault();
                    handlePushPhoneStateNow(phoneUpdatePrompt);
                  }
                }}
                placeholder="Send a self-update instruction from phone (e.g. add a quick dark/light toggle)..."
                className="flex-1 bg-[#09090e] border border-[#252536] focus:border-emerald-500/50 rounded-xl px-3.5 py-2.5 text-base sm:text-xs text-zinc-100 placeholder:text-zinc-600 outline-none"
              />
              <button
                type="button"
                disabled={isPushingPhoneUpdate || !phoneUpdatePrompt.trim()}
                onClick={() => handlePushPhoneStateNow(phoneUpdatePrompt)}
                className="min-h-[40px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-semibold text-xs disabled:opacity-50 transition cursor-pointer shrink-0"
              >
                {isPushingPhoneUpdate ? 'Testing & Updating...' : 'Test & Self-Update'}
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={isPushingPhoneUpdate}
                onClick={() => handlePushPhoneStateNow()}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#181825] hover:bg-[#222234] border border-[#2d2d42] text-xs font-medium text-amber-300 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isPushingPhoneUpdate ? 'animate-spin' : ''}`} />
                <span>Push Phone Settings Now</span>
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={handleCreatePhoneSyncLink}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#181825] hover:bg-[#222234] border border-[#2d2d42] text-xs font-medium text-emerald-300 flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedKey === 'phonePairUrl' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedKey === 'phonePairUrl' ? '1-Tap Sync Link Copied' : 'Copy 1-Tap Phone Sync Link'}</span>
                </button>
              )}
            </div>

            {phonePairLink && (
              <div className="text-[11px] font-mono text-zinc-400 bg-[#09090e] border border-[#202030] rounded-lg px-2.5 py-1.5 break-all">
                {phonePairLink}
              </div>
            )}
          </section>

          {/* External PWA Brain & Portable Code Export */}
          <section className="bg-[#111118] border border-amber-500/30 rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-amber-400" />
                  <h2 className="text-sm font-semibold text-zinc-100">
                    External PWA Brain &amp; Standalone Code Export
                  </h2>
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Hardware carrier eSIM chips only store cellular subscriber identity and cannot execute JS or AI code. Instead, install Zaric as a standalone <strong className="text-zinc-200">External PWA</strong> paired with your phone so your phone acts as the live controller (&ldquo;brain&rdquo;), or export the full self-updating source pack to host anywhere.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPhoneIsBrain(prev => !prev)}
                className={`min-h-[34px] px-3 py-1 rounded-xl border text-xs font-medium transition cursor-pointer shrink-0 ${
                  phoneIsBrain
                    ? 'bg-amber-500/15 border-amber-500/45 text-amber-300'
                    : 'bg-[#161622] border-[#282838] text-zinc-400'
                }`}
              >
                Phone Is Brain: {phoneIsBrain ? 'Active' : 'Standby'}
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={externalPwaUrl}
                onChange={e => setExternalPwaUrl(e.target.value)}
                placeholder="External PWA Host URL (e.g. https://zaric.yourdomain.com)"
                className="flex-1 bg-[#09090e] border border-[#252536] focus:border-amber-500/50 rounded-xl px-3.5 py-2 text-base sm:text-xs text-zinc-100 placeholder:text-zinc-600 outline-none"
              />
              <button
                type="button"
                disabled={savingExternalPwa}
                onClick={handleSaveExternalPwa}
                className="min-h-[38px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs disabled:opacity-50 transition cursor-pointer shrink-0"
              >
                {savingExternalPwa ? 'Saving...' : 'Save External PWA'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <PWAInstallButton />

              {getSafeHttpUrl(externalPwaUrl) && (
                <a
                  href={getSafeHttpUrl(externalPwaUrl)!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#181825] hover:bg-[#222234] border border-[#2d2d42] text-xs font-medium text-cyan-300 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>Open External PWA</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}

              <button
                type="button"
                disabled={isIssuingCodePack}
                onClick={() =>
                  isAdmin ? handleDownloadPhoneProfileAndCode() : onOpenSignIn?.()
                }
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-xs font-semibold text-emerald-300 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {isIssuingCodePack
                    ? 'Packaging Profile + Full Code...'
                    : isAdmin
                    ? 'Download Profile + Full App Code (.zip)'
                    : 'Sign In to Export Profile + Code (.zip)'}
                </span>
              </button>
            </div>
          </section>

          {/* Standalone Phone Architecture + Direct Install */}
          <section className="bg-[#111118] border border-[#232331] rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-zinc-100">
                Standalone Zaric iPhone App (Side-by-Side with Ra · Low-Power Net Continuity)
              </h2>
              <span className="px-2 py-0.5 rounded bg-purple-500/15 border border-purple-500/35 text-[10px] font-semibold text-purple-300">
                Distinct ID: com.zaric.companion
              </span>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Zaric uses its own dedicated Apple WebClip identifier (<code className="text-zinc-200">com.zaric.*</code>), obsidian lightning icon, and launch splash screen so you can install <strong className="text-zinc-200">Zaric</strong> and <strong className="text-zinc-200">Ra</strong> side-by-side without overwriting either app. On iPhone, Zaric automatically pauses heavy polling while idle to protect battery and immediately resumes its live SSE network stream on wake.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              <div className="bg-[#0a0a10] border border-[#212130] rounded-xl p-3.5 space-y-2">
                <div className="text-xs font-semibold text-amber-300">
                  1. Install Zaric Beside Ra on iPhone
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Download the updated <strong className="text-zinc-200">Zaric Profile (.mobileconfig)</strong> in Safari (or tap <strong>Share → Add to Home Screen</strong>) to get Zaric&apos;s distinct purple-lightning emblem &amp; launch screen without replacing Ra.
                </p>
                <div className="flex gap-2">
                  <a
                    href={mobileConfigHref}
                    download="Zaric-iPhone-App.mobileconfig"
                    className="flex-1 min-h-[38px] flex items-center justify-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs transition cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Zaric Profile</span>
                  </a>
                  <button
                    onClick={handleSendToNextPhone}
                    className="flex-1 min-h-[38px] flex items-center justify-center gap-1.5 rounded-lg bg-[#181825] hover:bg-[#222234] border border-[#2d2d42] text-xs font-medium text-emerald-300 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Send to Phone</span>
                  </button>
                </div>
              </div>

              <div className="bg-[#0a0a10] border border-[#212130] rounded-xl p-3.5 space-y-2">
                <div className="text-xs font-semibold text-amber-300">
                  2. Low-Power Net Resume &amp; Background Kit
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Uses zero tight background loops in Safari/WebClip—reconnecting instantly on <code className="text-zinc-300">visibilitychange</code>, <code className="text-zinc-300">pageshow</code>, and <code className="text-zinc-300">online</code>. For true OS-level background refresh when minimized, open the downloadable Xcode Kit (<code className="text-zinc-300">Info-BackgroundModes.plist</code> + <code className="text-zinc-300">BGAppRefreshTask</code>).
                </p>
                <button
                  onClick={() => handleCopy(voiceDeepLink, 'voiceLink')}
                  className="w-full min-h-[38px] flex items-center justify-center gap-1.5 rounded-lg bg-[#181825] hover:bg-[#222234] border border-[#2d2d42] text-xs font-medium text-zinc-200 cursor-pointer"
                >
                  {copiedKey === 'voiceLink' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedKey === 'voiceLink' ? 'Copied Voice App Link' : 'Copy Direct Voice URL'}</span>
                </button>
              </div>
            </div>
          </section>

          {/* Signed Apple Configuration Profile & Settings Login */}
          <section className="bg-[#111118] border border-amber-500/30 rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <h2 className="text-sm font-semibold text-zinc-100">
                  Signed iPhone Profile (Install &amp; Pair via iOS Settings)
                </h2>
              </div>
              <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-semibold text-emerald-300">
                CMS Signed (.mobileconfig)
              </span>
            </div>

            <p className="text-xs text-zinc-400 leading-relaxed">
              Profiles are cryptographically signed with OpenSSL PKCS#7 CMS instead of unsigned XML. When you install your <strong className="text-zinc-200">Signed Owner Profile</strong> through <strong className="text-zinc-200">iPhone Settings → Profile Downloaded</strong>, launching the installed Ra icon pairs your iPhone automatically without Safari re-login.
            </p>

            {profileNotice && (
              <div
                key={profileNotice}
                className="toast-slide-in flex items-start gap-2 rounded-xl bg-emerald-950/50 border border-emerald-800/80 px-3 py-2 text-xs text-emerald-200"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{profileNotice}</span>
              </div>
            )}

            {isAdmin ? (
              <div className="space-y-3">
                {/* Step 1: Optional Root CA Trust for Green "Verified" Badge */}
                <div className="rounded-xl bg-[#0a0a10] border border-[#222232] p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-100">
                      Step 1: Get the Green “Verified ✓” Badge in Settings
                    </span>
                    <span className="text-[10px] text-zinc-400 font-mono">
                      {signingStatus?.mode === 'custom_ca' ? 'Custom Trusted CA Active' : 'Ra Local Root CA'}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400 leading-relaxed">
                    Apple only marks profiles <strong className="text-emerald-300">Verified</strong> in green if signed by a public CA cert or a trusted Root CA on your phone. Tap below in Safari → install the CA cert in <strong>Settings</strong> → enable it under <strong>Settings → General → About → Certificate Trust Settings</strong> (or upload your own SSL/Apple cert).
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href="/api/ios/root-ca.cer"
                      download="Ra-Persistent-AI-Root-CA.cer"
                      className="min-h-[38px] px-3.5 py-2 inline-flex items-center gap-1.5 rounded-lg bg-[#181825] hover:bg-[#222234] border border-[#2d2d42] text-xs font-medium text-emerald-300"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download Ra Trust Cert (.cer)</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => setShowCustomCertForm(v => !v)}
                      className="min-h-[38px] px-3 py-2 inline-flex items-center gap-1.5 rounded-lg bg-[#161622] hover:bg-[#202032] border border-[#2b2b3e] text-xs text-zinc-300 cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                      <span>{showCustomCertForm ? 'Hide Custom Cert' : 'Use Public CA / Apple Cert'}</span>
                    </button>
                  </div>

                  {signingStatus?.ready && (
                    <div className="text-[10px] text-zinc-500 font-mono pt-1 space-y-0.5 break-all">
                      <div>Signer: {signingStatus.subject}</div>
                      <div>SHA-256: {signingStatus.fingerprintSha256}</div>
                    </div>
                  )}

                  {showCustomCertForm && (
                    <form onSubmit={handleSaveCustomCert} className="space-y-2 pt-2 border-t border-[#1e1e2c]">
                      <textarea
                        value={customCertPem}
                        onChange={e => setCustomCertPem(e.target.value)}
                        rows={3}
                        placeholder="Signing Certificate PEM (-----BEGIN CERTIFICATE-----)"
                        className="w-full bg-[#07070c] border border-[#2a2a3b] rounded-lg px-2.5 py-2 text-[11px] font-mono text-zinc-200 outline-none"
                        required
                      />
                      <textarea
                        value={customKeyPem}
                        onChange={e => setCustomKeyPem(e.target.value)}
                        rows={3}
                        placeholder="Private Key PEM (-----BEGIN PRIVATE KEY-----)"
                        className="w-full bg-[#07070c] border border-[#2a2a3b] rounded-lg px-2.5 py-2 text-[11px] font-mono text-zinc-200 outline-none"
                        required
                      />
                      <textarea
                        value={customChainPem}
                        onChange={e => setCustomChainPem(e.target.value)}
                        rows={2}
                        placeholder="Intermediate CA Chain PEM (optional)"
                        className="w-full bg-[#07070c] border border-[#2a2a3b] rounded-lg px-2.5 py-2 text-[11px] font-mono text-zinc-200 outline-none"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="submit"
                          disabled={isSavingCert}
                          className="min-h-[36px] px-3.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {isSavingCert ? 'Validating...' : 'Save Signing Cert'}
                        </button>
                        {signingStatus?.mode === 'custom_ca' && (
                          <button
                            type="button"
                            onClick={handleResetCustomCert}
                            disabled={isSavingCert}
                            className="min-h-[36px] px-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs cursor-pointer"
                          >
                            Revert to Ra Local CA
                          </button>
                        )}
                      </div>
                    </form>
                  )}
                </div>

                {/* Step 2: Generate & Download Personalized Signed Owner Profile + Full App Code */}
                <div className="rounded-xl bg-[#0a0a10] border border-amber-500/25 p-3.5 space-y-3">
                  <div className="text-xs font-semibold text-amber-300">
                    Step 2: Download Signed Owner Profile &amp; Standalone Code Pack
                  </div>
                  <p className="text-[11px] text-zinc-400 leading-relaxed">
                    Apple&apos;s <code className="text-zinc-300">.mobileconfig</code> format configures iPhone Settings and your auto-paired Home Screen app, while downloading the combined <strong className="text-zinc-200">Profile + Full App Code (.zip)</strong> saves the complete runnable Zaric/Ra codebase, autonomous update bridge (<code className="text-zinc-300">RA_SOVEREIGN_UPDATER.json</code>), and signed iPhone profiles directly onto your phone so Ra can update and run independently outside AI Studio.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="text-[10px] font-mono text-zinc-400">Device Label</label>
                      <input
                        type="text"
                        value={deviceLabelInput}
                        onChange={e => setDeviceLabelInput(e.target.value)}
                        placeholder="Device name (e.g. Joshua iPhone 16)"
                        className="w-full bg-[#07070c] border border-[#2a2a3b] focus:border-amber-500/50 rounded-xl px-3 py-2 text-[16px] sm:text-xs text-white outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-mono text-zinc-400">
                        Target Server URL (Current or Standalone Host)
                      </label>
                      <input
                        type="url"
                        value={targetProfileServerUrl}
                        onChange={e => setTargetProfileServerUrl(e.target.value)}
                        placeholder="https://your-zaric-host.run.app"
                        className="w-full bg-[#07070c] border border-[#2a2a3b] focus:border-amber-500/50 rounded-xl px-3 py-2 text-[16px] sm:text-xs font-mono text-zinc-200 outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadSignedOwnerProfile}
                      disabled={isIssuingProfile}
                      className="min-h-[40px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      <span>{isIssuingProfile ? 'Signing...' : 'Download Signed Owner Profile'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleDownloadPhoneProfileAndCode}
                      disabled={isIssuingCodePack}
                      className="min-h-[40px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                      title="Save signed .mobileconfig profiles + full standalone Zaric/Ra codebase to your iPhone"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>
                        {isIssuingCodePack ? 'Packing Code & Profile...' : 'Download Profile + Full App Code (.zip)'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Paired Device Profiles & Revocation */}
                {pairedProfiles.length > 0 && (
                  <div className="rounded-xl bg-[#09090e] border border-[#212130] p-3 space-y-2">
                    <div className="text-[11px] font-semibold text-zinc-300">
                      Issued Owner iPhone Profiles ({pairedProfiles.filter(p => !p.revoked).length} active)
                    </div>
                    <div className="space-y-1.5 max-h-40 overflow-y-auto">
                      {pairedProfiles.map(p => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#111118] border border-[#1f1f2e] text-[11px]"
                        >
                          <div className="min-w-0">
                            <div className="font-medium text-zinc-200 truncate">
                              {p.deviceLabel}{' '}
                              <span className="text-[10px] font-mono text-zinc-500">({p.id})</span>
                            </div>
                            <div className="text-[10px] text-zinc-500">
                              Issued {new Date(p.createdAt).toLocaleDateString()}
                              {p.lastUsedAt ? ` · Last login ${new Date(p.lastUsedAt).toLocaleDateString()}` : ''}
                            </div>
                          </div>
                          {p.revoked ? (
                            <span className="px-2 py-0.5 rounded bg-red-950/50 text-red-400 text-[10px] shrink-0">
                              Revoked
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleRevokeProfile(p.id)}
                              className="px-2.5 py-1 rounded-lg bg-red-950/40 hover:bg-red-900/60 border border-red-800/50 text-red-300 text-[10px] inline-flex items-center gap-1 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Revoke</span>
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl bg-[#0a0a10] border border-[#222232] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 text-xs text-zinc-400">
                  <Lock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    Sign in as <strong className="text-zinc-200">Owner Admin</strong> once in Safari to download your personalized Signed Owner iPhone Profile and trust certificate.
                  </span>
                </div>
                {onOpenSignIn && (
                  <button
                    type="button"
                    onClick={onOpenSignIn}
                    className="min-h-[38px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-semibold cursor-pointer shrink-0"
                  >
                    Sign In as Owner
                  </button>
                )}
              </div>
            )}
          </section>

          {/* Optional Siri Audio Bridge + Home Screen Widget */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <section className="bg-[#111118] border border-[#232331] rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Mic className="w-4 h-4 text-amber-400" />
                <h3 className="text-sm font-semibold text-zinc-100">
                  Optional: Lock-Screen Siri Audio Hook
                </h3>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">
                You don’t need Apple Shortcuts to use Ra—only use this if you also want to invoke Ra via <strong className="text-zinc-200">“Hey Siri, Ask Ra”</strong> when the phone is locked:
              </p>
              <ol className="space-y-1.5 text-xs text-zinc-300 leading-relaxed">
                <li>
                  <strong className="text-zinc-100">1.</strong> Create Shortcut named <strong>Ask Ra</strong> → add <strong>Dictate Text</strong>.
                </li>
                <li>
                  <strong className="text-zinc-100">2.</strong> Add <strong>Get Contents of URL</strong> → <strong>POST</strong>{' '}
                  <code className="text-amber-300 break-all">{siriAudioEndpoint}</code> with JSON key{' '}
                  <code className="text-amber-300">query</code> = Dictated Text.
                </li>
                <li>
                  <strong className="text-zinc-100">3.</strong> Add <strong>Play Sound</strong> to hear {voiceName}’s WAV voice directly.
                </li>
              </ol>
              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => handleCopy(siriAudioEndpoint, 'siriAudioUrl')}
                  className="flex-1 min-h-[38px] flex items-center justify-center gap-1.5 rounded-xl bg-[#181825] hover:bg-[#222234] border border-[#2e2e42] text-xs font-medium text-zinc-200 cursor-pointer"
                >
                  {copiedKey === 'siriAudioUrl' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedKey === 'siriAudioUrl' ? 'Copied Audio URL' : 'Copy Audio URL'}</span>
                </button>
                <button
                  onClick={() => handleCopy(siriAskEndpoint, 'shortcutUrl')}
                  className="min-h-[38px] px-3 flex items-center justify-center gap-1.5 rounded-xl bg-[#161622] hover:bg-[#202032] border border-[#2b2b3e] text-xs text-zinc-300 cursor-pointer"
                  title="Copy JSON text endpoint"
                >
                  {copiedKey === 'shortcutUrl' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <span>JSON URL</span>
                  )}
                </button>
              </div>
            </section>

            <section className="bg-[#111118] border border-[#232331] rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-amber-400" />
                <h3 className="text-sm font-semibold text-zinc-100">
                  Home &amp; Lock Screen Widget
                </h3>
              </div>
              <ol className="space-y-2 text-xs text-zinc-300 leading-relaxed">
                <li>
                  <strong className="text-zinc-100">1.</strong> Install free <strong>Scriptable</strong> on the iPhone App Store.
                </li>
                <li>
                  <strong className="text-zinc-100">2.</strong> Tap <strong>Download RaSolarWidget.js</strong> below and open it in Scriptable.
                </li>
                <li>
                  <strong className="text-zinc-100">3.</strong> Add a Small, Medium, or Lock Screen Scriptable widget — tapping it launches Ra straight into hands-free Voice Mode.
                </li>
              </ol>
              <div className="flex gap-2 pt-1">
                <a
                  href={scriptableDownloadHref}
                  download="RaSolarWidget.js"
                  className="flex-1 min-h-[38px] flex items-center justify-center gap-1.5 rounded-xl bg-[#181825] hover:bg-[#222234] border border-[#2e2e42] text-xs font-medium text-amber-300 transition cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Widget (.js)</span>
                </a>
                <a
                  href="shortcuts://create-shortcut"
                  className="min-h-[38px] px-3.5 flex items-center justify-center gap-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-xs font-semibold text-amber-300 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Shortcuts</span>
                </a>
              </div>
            </section>
          </div>

          {/* Dual-SIM Instant Failover & Radio Refresh (iPhone) */}
          <section className="bg-[#111118] border border-[#232331] rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wifi className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-semibold text-zinc-100">
                  Dual-SIM Fast Failover &amp; Tower Refresh Shortcuts
                </h3>
              </div>
              <a
                href="shortcuts://create-shortcut"
                className="min-h-[34px] px-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-xs font-semibold text-emerald-300"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Create in Apple Shortcuts</span>
              </a>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              iOS locks cellular radio firmware so no web app can directly flip SIMs inside Safari—but Apple’s <strong className="text-zinc-200">Shortcuts</strong> app can execute hardware SIM &amp; radio switches in under a second via your Action Button, Back Tap, or Siri:
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
              <div className="rounded-xl bg-[#09090e] border border-[#222232] p-3 space-y-1">
                <div className="font-semibold text-amber-300">1. Instant Data SIM Flip</div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Add <strong className="text-zinc-200">Set Default Voice &amp; Data Line / Cellular Data</strong> to switch between SIM 1 (AT&amp;T) and SIM 2 immediately instead of waiting for auto-switching.
                </p>
              </div>
              <div className="rounded-xl bg-[#09090e] border border-[#222232] p-3 space-y-1">
                <div className="font-semibold text-amber-300">2. 3s Tower Re-Lock</div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Add <strong className="text-zinc-200">Airplane Mode On → Wait 3s → Airplane Mode Off</strong> → <strong className="text-zinc-200">Get Contents of URL</strong> (<code className="text-amber-300">/api/health</code>) to force a clean tower re-attach.
                </p>
              </div>
              <div className="rounded-xl bg-[#09090e] border border-[#222232] p-3 space-y-1">
                <div className="font-semibold text-amber-300">3. Dead-Zone LTE Lock</div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Add <strong className="text-zinc-200">Set Voice &amp; Data → LTE</strong> when entering weak 5G fringes so your phone locks onto steady LTE bands instead of dropping packets.
                </p>
              </div>
            </div>
          </section>

          {/* Native Swift WidgetKit & Siri AppIntents Previewer */}
          <section className="bg-[#111118] border border-[#232331] rounded-2xl overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[#1f1f2e] bg-[#0c0c13]">
              <div className="flex items-center gap-2">
                <Code2 className="w-4 h-4 text-amber-400" />
                <span className="text-xs font-semibold text-zinc-100">
                  Downloadable Widget &amp; Native Swift AppIntents Kit
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleCopy(activeCodeContent, 'code')}
                  disabled={!activeCodeContent}
                  className="min-h-[34px] flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#161622] hover:bg-[#202032] border border-[#29293b] text-xs text-zinc-200 disabled:opacity-40 cursor-pointer"
                >
                  {copiedKey === 'code' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedKey === 'code' ? 'Copied' : 'Copy File'}</span>
                </button>
                <a
                  href={nativeZipDownloadHref}
                  download="Zaric-iOS-Widget-Siri-Kit.zip"
                  className="min-h-[34px] flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Full .zip</span>
                </a>
              </div>
            </div>

            <div className="flex overflow-x-auto gap-1 px-3 py-2 border-b border-[#1b1b28] bg-[#0a0a10]">
              {Object.keys(codeFiles).map(filename => (
                <button
                  key={filename}
                  onClick={() => setSelectedCodeTab(filename)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono whitespace-nowrap shrink-0 transition cursor-pointer ${
                    selectedCodeTab === filename
                      ? 'bg-[#1b1b29] text-amber-300 border border-amber-500/40'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {filename}
                </button>
              ))}
            </div>

            <pre className="p-4 text-[11px] font-mono text-zinc-300 bg-[#08080c] overflow-x-auto max-h-[300px] leading-relaxed">
              <code>{activeCodeContent || 'Loading downloadable iOS files...'}</code>
            </pre>
          </section>
        </div>
      </div>
    </div>
  );
};
