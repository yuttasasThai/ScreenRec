import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Columns2,
  Film,
  LayoutGrid,
  MonitorUp,
  Pause,
  PictureInPicture2,
  Play,
  Plus,
  SlidersHorizontal,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AdminAuthModal } from './components/AdminAuthModal';
import { AdminPanel } from './components/AdminPanel';
import { AudioMixerModal } from './components/AudioMixerModal';
import { BranchAccessGate } from './components/BranchAccessGate';
import { CameraPane } from './components/CameraPane';
import { ClipPane } from './components/ClipPane';
import { ControlDock } from './components/ControlDock';
import { ExpiryAlertPopup } from './components/ExpiryAlertPopup';
import { FloatingCameraWindow } from './components/FloatingCameraWindow';
import { FloatingVideoWindow } from './components/FloatingVideoWindow';
import { PreviewModal } from './components/PreviewModal';
import { ResolutionModal } from './components/ResolutionModal';
import { ScreenRecordModal } from './components/ScreenRecordModal';
import { SplashScreen } from './components/SplashScreen';
import { StudioHeader } from './components/StudioHeader';
import { useBranchStore } from './hooks/useBranchStore';
import { useCameraStream } from './hooks/useCameraStream';
import { useScreenRecorder } from './hooks/useScreenRecorder';
import { useSplitRecorder } from './hooks/useSplitRecorder';
import { isBranchExpired } from './types/branch';
import { formatTime, getVideoFileDuration } from './utils/media';
import {
  ASPECT_PRESETS,
  CAMERA_RES_PRESETS,
  MAX_RECORDING_SECONDS,
  MAX_TOTAL_SOURCES,
  MAX_VIDEO_CLIPS,
  VIDEO_RES_PRESETS,
  type AspectPresetId,
  type CameraFacing,
  type CameraResId,
  type ClipSide,
  type FitMode,
  type FloatingLayerId,
  type PipRect,
  type PrimaryCameraMode,
  type PrimaryClipMode,
  type RecordedTake,
  type RecordingFps,
  type VideoClipSlot,
  type VideoResId,
} from './types/studio';

function getInitialAspect(): AspectPresetId {
  if (typeof window !== 'undefined' && window.innerWidth < 640) {
    return '1:1';
  }
  return '16:9';
}

function isNarrowMobile(): boolean {
  return typeof window !== 'undefined' && window.innerWidth < 640;
}

function getBranchSlugFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const val = params.get('branch')?.trim();
    return val ? val : null;
  } catch {
    return null;
  }
}

const AUDIO_PREFS_KEY = 'views_rec_audio_prefs_v1';

interface AudioPrefs {
  micVolume: number;
  cameraSpeakerVolume: number;
  clipSpeakerVolume: number;
  clipRecordVolume: number;
}

function loadAudioPrefs(): AudioPrefs {
  const defaults: AudioPrefs = {
    micVolume: 1,
    cameraSpeakerVolume: 0,
    clipSpeakerVolume: 1,
    clipRecordVolume: 1,
  };
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(AUDIO_PREFS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<AudioPrefs>;
    const clamp = (v: unknown, min: number, max: number, fb: number) =>
      typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fb;
    return {
      micVolume: clamp(parsed.micVolume, 0, 2, 1),
      cameraSpeakerVolume: clamp(parsed.cameraSpeakerVolume, 0, 1, 0),
      clipSpeakerVolume: clamp(parsed.clipSpeakerVolume, 0, 1, 1),
      clipRecordVolume: clamp(parsed.clipRecordVolume, 0, 1.5, 1),
    };
  } catch {
    return defaults;
  }
}

const DEFAULT_PRIMARY_PIP: PipRect = {
  x: 0.62,
  y: 0.04,
  w: 0.34,
  h: 0.4,
};

const DEFAULT_EXTRA_PIP: PipRect = {
  x: 0.62,
  y: 0.54,
  w: 0.34,
  h: 0.4,
};

const DEFAULT_PRIMARY_CLIP_RECT: PipRect = {
  x: 0.03,
  y: 0.05,
  w: 0.44,
  h: 0.44,
};

const DEFAULT_EXTRA_CLIP_RECTS: PipRect[] = [
  { x: 0.04, y: 0.52, w: 0.32, h: 0.38 },
  { x: 0.38, y: 0.52, w: 0.30, h: 0.38 },
  { x: 0.36, y: 0.06, w: 0.30, h: 0.38 },
];

export default function App() {
  const [aspectId, setAspectId] = useState<AspectPresetId>(getInitialAspect);
  const [clipSide, setClipSide] = useState<ClipSide>('left');
  const [splitRatio, setSplitRatio] = useState<number>(0.5);
  const [isResizingSplit, setIsResizingSplit] = useState<boolean>(false);
  const [clipFit, setClipFit] = useState<FitMode>('contain');
  const [cameraFit, setCameraFit] = useState<FitMode>('cover');

  const [primaryCameraMode, setPrimaryCameraMode] = useState<PrimaryCameraMode>('split');
  const [primaryPipRect, setPrimaryPipRect] = useState<PipRect>(DEFAULT_PRIMARY_PIP);
  const [primaryClipMode, setPrimaryClipMode] = useState<PrimaryClipMode>('base');
  const [primaryClipRect, setPrimaryClipRect] = useState<PipRect>(DEFAULT_PRIMARY_CLIP_RECT);
  const [extraClips, setExtraClips] = useState<VideoClipSlot[]>([]);

  const [extraCameraEnabled, setExtraCameraEnabled] = useState<boolean>(false);
  const [extraCameraFacing, setExtraCameraFacing] = useState<CameraFacing>('environment');
  const [extraCameraMirror, setExtraCameraMirror] = useState<boolean>(false);
  const [extraCameraPipRect, setExtraCameraPipRect] = useState<PipRect>(DEFAULT_EXTRA_PIP);
  const [floatingZOrder, setFloatingZOrder] = useState<FloatingLayerId[]>([
    'clip-0',
    'clip-1',
    'clip-2',
    'clip-3',
    'primary-cam',
    'extra-cam',
  ]);

  const [cameraFacing, setCameraFacing] = useState<CameraFacing>('user');
  const [mirrorCamera, setMirrorCamera] = useState<boolean>(true);
  const [micEnabled, setMicEnabled] = useState<boolean>(true);
  const [clipAudioEnabled, setClipAudioEnabled] = useState<boolean>(true);
  const [initialAudioPrefs] = useState<AudioPrefs>(loadAudioPrefs);
  const [micVolume, setMicVolume] = useState<number>(initialAudioPrefs.micVolume);
  const [cameraSpeakerVolume, setCameraSpeakerVolume] = useState<number>(
    initialAudioPrefs.cameraSpeakerVolume
  );
  const [clipSpeakerVolume, setClipSpeakerVolume] = useState<number>(
    initialAudioPrefs.clipSpeakerVolume
  );
  const [clipRecordVolume, setClipRecordVolume] = useState<number>(
    initialAudioPrefs.clipRecordVolume
  );
  const [primaryClipVolume, setPrimaryClipVolume] = useState<number>(1);
  const [primaryClipAudioEnabled, setPrimaryClipAudioEnabled] = useState<boolean>(true);
  const [audioModalOpen, setAudioModalOpen] = useState<boolean>(false);

  const [clipUrl, setClipUrl] = useState<string | null>(null);
  const [clipName, setClipName] = useState<string | null>(null);
  const [clipDimensions, setClipDimensions] = useState<{ width: number; height: number } | null>(null);
  const [primaryClipRes, setPrimaryClipRes] = useState<VideoResId>('vga');
  const [fallbackCameraUrl, setFallbackCameraUrl] = useState<string | null>(null);
  const [fallbackCameraRes, setFallbackCameraRes] = useState<VideoResId>('vga');
  const [extraFallbackUrl, setExtraFallbackUrl] = useState<string | null>(null);
  const [extraFallbackRes, setExtraFallbackRes] = useState<VideoResId>('vga');
  const [allPlaying, setAllPlaying] = useState<boolean>(false);

  const [cameraResId, setCameraResId] = useState<CameraResId>('480p');
  const [videoResId, setVideoResId] = useState<VideoResId>('vga');
  const [recordingFps, setRecordingFps] = useState<RecordingFps>(() => (isNarrowMobile() ? 15 : 24));
  const [resolutionModalOpen, setResolutionModalOpen] = useState<boolean>(false);

  // Boot splash screen (3.5s)
  const [showSplash, setShowSplash] = useState<boolean>(true);
  const handleSplashFinish = useCallback(() => setShowSplash(false), []);

  // Admin & branch access state (kept strictly in JS memory — auto-locks when tab closes)
  const [activeBranchSlug] = useState<string | null>(getBranchSlugFromUrl);
  const [branchSessionAuthed, setBranchSessionAuthed] = useState<boolean>(false);
  const [isAdminAuthed, setIsAdminAuthed] = useState<boolean>(false);
  const [adminAuthModalOpen, setAdminAuthModalOpen] = useState<boolean>(false);
  const [adminPanelOpen, setAdminPanelOpen] = useState<boolean>(false);

  const branchStore = useBranchStore(activeBranchSlug);

  const [takes, setTakes] = useState<RecordedTake[]>([]);
  const [activeTakeId, setActiveTakeId] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [screenModalOpen, setScreenModalOpen] = useState<boolean>(false);
  const [presentationMode, setPresentationMode] = useState<boolean>(false);
  const [countdownSec, setCountdownSec] = useState<number | null>(null);
  const [presentationRemainingSec, setPresentationRemainingSec] = useState<number | null>(null);
  const countdownTimerRef = useRef<number | null>(null);
  const presentationTimerRef = useRef<number | null>(null);

  const clipVideoRef = useRef<HTMLVideoElement | null>(null);
  const extraClipVideoElsRef = useRef<Record<string, HTMLVideoElement | null>>({});
  const addClipsInputRef = useRef<HTMLInputElement | null>(null);
  const toolbarCamToVideoRef = useRef<HTMLInputElement | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const extraCameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const stageAreaRef = useRef<HTMLDivElement | null>(null);
  const stageBoxRef = useRef<HTMLDivElement | null>(null);
  const splitDragRef = useRef<{ startX: number; stageW: number; originRatio: number } | null>(null);
  const takesRef = useRef<RecordedTake[]>([]);
  const clipUrlRef = useRef<string | null>(null);
  const extraClipsRef = useRef<VideoClipSlot[]>([]);
  const fallbackCameraUrlRef = useRef<string | null>(null);
  const extraFallbackUrlRef = useRef<string | null>(null);

  const [stageBox, setStageBox] = useState<{ width: number; height: number } | null>(null);

  const aspectPreset = ASPECT_PRESETS[aspectId];
  const activeCamPreset = CAMERA_RES_PRESETS[cameraResId];
  const activeVidPreset = VIDEO_RES_PRESETS[videoResId];
  const outputPreset = {
    ...aspectPreset,
    ...activeVidPreset.dimensions[aspectId],
  };
  const effectiveCamFps = Math.min(recordingFps, activeCamPreset.maxFps);

  useEffect(() => {
    takesRef.current = takes;
  }, [takes]);

  useEffect(() => {
    clipUrlRef.current = clipUrl;
  }, [clipUrl]);

  useEffect(() => {
    extraClipsRef.current = extraClips;
  }, [extraClips]);

  useEffect(() => {
    fallbackCameraUrlRef.current = fallbackCameraUrl;
  }, [fallbackCameraUrl]);

  useEffect(() => {
    extraFallbackUrlRef.current = extraFallbackUrl;
  }, [extraFallbackUrl]);

  // Revoke object URLs only on unmount
  useEffect(() => {
    return () => {
      if (clipUrlRef.current) {
        URL.revokeObjectURL(clipUrlRef.current);
      }
      extraClipsRef.current.forEach((slot) => URL.revokeObjectURL(slot.url));
      if (fallbackCameraUrlRef.current) {
        URL.revokeObjectURL(fallbackCameraUrlRef.current);
      }
      if (extraFallbackUrlRef.current) {
        URL.revokeObjectURL(extraFallbackUrlRef.current);
      }
      if (countdownTimerRef.current !== null) {
        window.clearInterval(countdownTimerRef.current);
      }
      if (presentationTimerRef.current !== null) {
        window.clearInterval(presentationTimerRef.current);
      }
      takesRef.current.forEach((t) => URL.revokeObjectURL(t.url));
    };
  }, []);

  // Measure the available stage area to keep exact split-screen output aspect ratio without clipping
  useEffect(() => {
    const el = stageAreaRef.current;
    if (!el) return;

    const computeSize = () => {
      const rect = el.getBoundingClientRect();
      const padX = window.innerWidth < 640 ? 12 : 32;
      const padY = window.innerWidth < 640 ? 10 : 20;
      const availW = Math.max(120, rect.width - padX);
      const availH = Math.max(120, rect.height - padY);
      const targetRatio = aspectPreset.width / aspectPreset.height;

      let width = availW;
      let height = width / targetRatio;
      if (height > availH) {
        height = availH;
        width = height * targetRatio;
      }

      setStageBox({
        width: Math.floor(width),
        height: Math.floor(height),
      });
    };

    computeSize();
    const ro = new ResizeObserver(computeSize);
    ro.observe(el);
    window.addEventListener('resize', computeSize);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', computeSize);
    };
  }, [aspectPreset.height, aspectPreset.width]);

  // Primary camera stream (with microphone audio)
  const camera = useCameraStream({
    facing: cameraFacing,
    micEnabled,
    includeAudio: true,
    preferredWidth: activeCamPreset.width,
    preferredHeight: activeCamPreset.height,
    preferredFps: effectiveCamFps,
  });

  // Secondary rear camera stream (video-only, low-bandwidth dual-cam negotiation + primary downgrade retry)
  const extraCamera = useCameraStream({
    facing: extraCameraFacing,
    micEnabled: false,
    includeAudio: false,
    excludeDeviceId: camera.activeDeviceId,
    preferDistinctDevice: true,
    preferredWidth: Math.min(activeCamPreset.width, 640),
    preferredHeight: Math.min(activeCamPreset.height, 480),
    preferredFps: Math.min(effectiveCamFps, 24),
    onRequestPrimaryDowngrade: camera.reduceBandwidth,
  });

  // Auto-start silently on load only if camera permission is already granted
  const hasAutoStartedRef = useRef(false);
  useEffect(() => {
    if (hasAutoStartedRef.current) return;
    hasAutoStartedRef.current = true;
    camera.tryAutoStart();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist audio mixer preferences locally
  useEffect(() => {
    try {
      window.localStorage.setItem(
        AUDIO_PREFS_KEY,
        JSON.stringify({ micVolume, cameraSpeakerVolume, clipSpeakerVolume, clipRecordVolume })
      );
    } catch {
      // ignore storage errors
    }
  }, [cameraSpeakerVolume, clipRecordVolume, clipSpeakerVolume, micVolume]);

  // Sync camera speaker volume to fallback camera video elements
  useEffect(() => {
    const vol = Math.max(0, Math.min(1, cameraSpeakerVolume));
    if (fallbackCameraUrl && camera.status !== 'active' && cameraVideoRef.current) {
      cameraVideoRef.current.volume = vol;
      cameraVideoRef.current.muted = vol <= 0;
    }
    if (extraFallbackUrl && extraCamera.status !== 'active' && extraCameraVideoRef.current) {
      extraCameraVideoRef.current.volume = vol;
      extraCameraVideoRef.current.muted = vol <= 0;
    }
  }, [camera.status, cameraSpeakerVolume, extraCamera.status, extraFallbackUrl, fallbackCameraUrl]);

  // Safe live camera speaker monitor (only active when user explicitly turns camera speaker > 0%)
  const camMonitorCtxRef = useRef<AudioContext | null>(null);
  const camMonitorGainRef = useRef<GainNode | null>(null);
  useEffect(() => {
    const hasAudio = Boolean(camera.stream && camera.stream.getAudioTracks().length > 0);
    const shouldMonitor = hasAudio && micEnabled && cameraSpeakerVolume > 0 && camera.status === 'active';

    if (!shouldMonitor) {
      if (camMonitorCtxRef.current && camMonitorCtxRef.current.state !== 'closed') {
        camMonitorCtxRef.current.close().catch(() => {});
      }
      camMonitorCtxRef.current = null;
      camMonitorGainRef.current = null;
      return;
    }

    if (camMonitorGainRef.current && camMonitorCtxRef.current && camMonitorCtxRef.current.state !== 'closed') {
      camMonitorGainRef.current.gain.setTargetAtTime(
        Math.max(0, Math.min(1, cameraSpeakerVolume)),
        camMonitorCtxRef.current.currentTime,
        0.02
      );
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx || !camera.stream) return;

    const ctx = new AudioCtx();
    const src = ctx.createMediaStreamSource(new MediaStream(camera.stream.getAudioTracks()));
    const gain = ctx.createGain();
    gain.gain.value = Math.max(0, Math.min(1, cameraSpeakerVolume));
    src.connect(gain);
    gain.connect(ctx.destination);
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    camMonitorCtxRef.current = ctx;
    camMonitorGainRef.current = gain;

    return () => {
      if (ctx.state !== 'closed') {
        ctx.close().catch(() => {});
      }
      if (camMonitorCtxRef.current === ctx) {
        camMonitorCtxRef.current = null;
        camMonitorGainRef.current = null;
      }
    };
  }, [camera.status, camera.stream, cameraSpeakerVolume, micEnabled]);

  const handleTakeCreated = useCallback((take: RecordedTake) => {
    setTakes((prev) => [take, ...prev]);
    setActiveTakeId(take.id);
    setErrorBanner(null);
  }, []);

  const handleRecordingError = useCallback((message: string) => {
    setErrorBanner(message);
  }, []);

  const bringLayerToFront = useCallback((id: FloatingLayerId) => {
    setFloatingZOrder((prev) => [...prev.filter((item) => item !== id), id]);
  }, []);

  const getLayerZIndex = useCallback(
    (id: FloatingLayerId) => {
      const idx = floatingZOrder.indexOf(id);
      return 18 + (idx === -1 ? 0 : idx);
    },
    [floatingZOrder]
  );

  const recorder = useSplitRecorder({
    clipVideoRef,
    extraClipVideoElsRef,
    cameraVideoRef,
    extraCameraVideoRef,
    cameraStream: camera.stream,
    extraCameraStream: extraCameraEnabled ? extraCamera.stream : null,
    aspectPreset: outputPreset,
    clipSide,
    splitRatio,
    clipFit,
    cameraFit,
    mirrorCamera,
    primaryCameraMode,
    primaryPipRect,
    primaryClipMode,
    primaryClipRect,
    primaryClipRes,
    fallbackCameraRes,
    extraFallbackRes,
    extraClips,
    extraCameraEnabled,
    extraCameraMirror,
    extraCameraFit: 'cover',
    extraCameraPipRect,
    floatingZOrder,
    micEnabled,
    micVolume,
    clipAudioEnabled,
    clipVolume: clipRecordVolume,
    primaryClipVolume: primaryClipAudioEnabled ? primaryClipVolume : 0,
    hasClip: Boolean(clipUrl || extraClips.length > 0 || fallbackCameraUrl),
    targetFps: recordingFps,
    videoBitrate: activeVidPreset.bitrate,
    onTakeCreated: handleTakeCreated,
    onRecordingError: handleRecordingError,
  });

  const playAllVideos = useCallback(() => {
    const clipVid = clipVideoRef.current;
    if (clipVid && clipUrl) {
      if (clipVid.ended) clipVid.currentTime = 0;
      clipVid.muted = !(clipAudioEnabled && primaryClipAudioEnabled);
      clipVid.volume = Math.max(0, Math.min(1, clipSpeakerVolume * primaryClipVolume));
      clipVid.play().catch(() => {});
    }

    extraClips.forEach((slot) => {
      const vid = extraClipVideoElsRef.current[slot.id];
      if (!vid) return;
      if (vid.ended) vid.currentTime = 0;
      vid.muted = !(clipAudioEnabled && slot.audioEnabled);
      vid.volume = Math.max(0, Math.min(1, clipSpeakerVolume * slot.volume));
      vid.play().catch(() => {});
    });

    if (fallbackCameraUrl && camera.status !== 'active' && cameraVideoRef.current) {
      const camVid = cameraVideoRef.current;
      if (camVid.ended) camVid.currentTime = 0;
      camVid.play().catch(() => {});
    }

    if (
      extraCameraEnabled &&
      extraFallbackUrl &&
      extraCamera.status !== 'active' &&
      extraCameraVideoRef.current
    ) {
      const extraVid = extraCameraVideoRef.current;
      if (extraVid.ended) extraVid.currentTime = 0;
      extraVid.play().catch(() => {});
    }
  }, [
    camera.status,
    clipAudioEnabled,
    clipSpeakerVolume,
    clipUrl,
    extraCamera.status,
    extraCameraEnabled,
    extraClips,
    extraFallbackUrl,
    fallbackCameraUrl,
    primaryClipAudioEnabled,
    primaryClipVolume,
  ]);

  // Keep primary clip element volume synced when adjusted from either ClipPane or AudioMixerModal
  useEffect(() => {
    const el = clipVideoRef.current;
    if (!el) return;
    el.volume = Math.max(0, Math.min(1, clipSpeakerVolume * primaryClipVolume));
  }, [clipSpeakerVolume, clipUrl, primaryClipVolume]);

  const pauseAllVideos = useCallback(() => {
    if (clipVideoRef.current && !clipVideoRef.current.paused) {
      clipVideoRef.current.pause();
    }
    Object.values(extraClipVideoElsRef.current).forEach((vid) => {
      if (vid && !vid.paused) vid.pause();
    });
    if (
      fallbackCameraUrl &&
      camera.status !== 'active' &&
      cameraVideoRef.current &&
      !cameraVideoRef.current.paused
    ) {
      cameraVideoRef.current.pause();
    }
    if (
      extraFallbackUrl &&
      extraCamera.status !== 'active' &&
      extraCameraVideoRef.current &&
      !extraCameraVideoRef.current.paused
    ) {
      extraCameraVideoRef.current.pause();
    }
  }, [camera.status, extraCamera.status, extraFallbackUrl, fallbackCameraUrl]);

  const screenRecorder = useScreenRecorder({
    cameraStream: camera.stream,
    micEnabled,
    micVolume,
    screenAudioVolume: clipAudioEnabled ? clipRecordVolume : 0,
    targetFps: recordingFps,
    videoBitrate: activeVidPreset.bitrate,
    onBeforeRecordStart: playAllVideos,
    onRecordStop: pauseAllVideos,
    onTakeCreated: handleTakeCreated,
    onRecordingError: handleRecordingError,
    onUnsupported: () => setScreenModalOpen(true),
  });

  const isScreenRecording = screenRecorder.status === 'recording';
  const isRecording = recorder.status === 'recording';
  const isActiveRec = recorder.status === 'recording' || recorder.status === 'paused';

  const cameraSourceCount =
    (camera.status === 'active' || Boolean(fallbackCameraUrl) ? 1 : 0) +
    (extraCameraEnabled ? 1 : 0);

  const checkVideoDurationLimit = useCallback(async (file: File) => {
    const duration = await getVideoFileDuration(file);
    if (duration !== null && duration > MAX_RECORDING_SECONDS + 0.5) {
      return { ok: false as const, duration };
    }
    return { ok: true as const, duration };
  }, []);

  const handleSelectFile = useCallback(
    async (file: File) => {
      if (!file.type.startsWith('video/')) {
        setErrorBanner('ไฟล์ที่เลือกไม่ใช่วีดีโอ กรุณาเลือกไฟล์ MP4, MOV หรือ WebM');
        return;
      }
      if (!clipUrlRef.current) {
        const currentTotal = extraClipsRef.current.length + cameraSourceCount;
        if (currentTotal >= MAX_TOTAL_SOURCES) {
          setErrorBanner(
            `เพิ่มได้สูงสุด ${MAX_TOTAL_SOURCES} ไฟล์รวมกล้อง (ปิดกล้องเสริมหรือลบวีดีโอก่อนเพิ่มใหม่)`
          );
          return;
        }
      }
      const check = await checkVideoDurationLimit(file);
      if (!check.ok) {
        setErrorBanner(
          `ความยาววีดีโอ "${file.name}" (${formatTime(check.duration ?? 0)}) เกิน ${MAX_RECORDING_SECONDS} วินาที กรุณาตัดคลิปให้ไม่เกิน ${formatTime(MAX_RECORDING_SECONDS)}`
        );
        return;
      }
      if (!clipUrlRef.current && extraClipsRef.current.length + cameraSourceCount >= MAX_TOTAL_SOURCES) {
        setErrorBanner(
          `เพิ่มได้สูงสุด ${MAX_TOTAL_SOURCES} ไฟล์รวมกล้อง (ปิดกล้องเสริมหรือลบวีดีโอก่อนเพิ่มใหม่)`
        );
        return;
      }
      setErrorBanner(null);
      setClipDimensions(null);
      setClipUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(file);
      });
      setClipName(file.name);
      setPrimaryClipRes('vga');
    },
    [cameraSourceCount, checkVideoDurationLimit]
  );

  const handleRemoveClip = useCallback(() => {
    setClipUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setClipName(null);
    setClipDimensions(null);
    setPrimaryClipMode('base');
  }, []);

  const handleAddMultipleVideoFiles = useCallback(
    async (incoming: File[]) => {
      const validType = incoming.filter((f) => f.type.startsWith('video/'));
      if (validType.length === 0) {
        setErrorBanner('ไฟล์ที่เลือกไม่ใช่วีดีโอ กรุณาเลือกไฟล์ MP4, MOV หรือ WebM');
        return;
      }

      const checked = await Promise.all(
        validType.map(async (file) => ({
          file,
          check: await checkVideoDurationLimit(file),
        }))
      );
      const valid = checked.filter((item) => item.check.ok).map((item) => item.file);
      const tooLong = checked.filter((item) => !item.check.ok);

      if (valid.length === 0) {
        const first = tooLong[0];
        setErrorBanner(
          tooLong.length === 1
            ? `ความยาววีดีโอ "${first.file.name}" (${formatTime(first.check.duration ?? 0)}) เกิน ${MAX_RECORDING_SECONDS} วินาที กรุณาตัดคลิปให้ไม่เกิน ${formatTime(MAX_RECORDING_SECONDS)}`
            : `ไฟล์ที่เลือก (${tooLong.length} ไฟล์) มีความยาวเกิน ${MAX_RECORDING_SECONDS} วินาที กรุณาตัดคลิปให้ไม่เกิน ${formatTime(MAX_RECORDING_SECONDS)}`
        );
        return;
      }

      const currentClips = (clipUrlRef.current ? 1 : 0) + extraClipsRef.current.length;
      const availableTotal = Math.max(0, MAX_TOTAL_SOURCES - cameraSourceCount - currentClips);

      if (availableTotal <= 0) {
        setErrorBanner(
          `เพิ่มได้สูงสุด ${MAX_TOTAL_SOURCES} ไฟล์รวมกล้อง (ปิดกล้องเสริมหรือลบวีดีโอก่อนเพิ่มใหม่)`
        );
        return;
      }

      const limited = valid.slice(0, availableTotal);
      const messages: string[] = [];
      if (tooLong.length > 0) {
        const first = tooLong[0];
        messages.push(
          `ข้าม ${tooLong.length} ไฟล์ที่ยาวเกิน ${MAX_RECORDING_SECONDS} วินาที (เช่น "${first.file.name}" ${formatTime(first.check.duration ?? 0)})`
        );
      }
      if (valid.length > limited.length) {
        messages.push(`เพิ่มได้สูงสุด ${MAX_TOTAL_SOURCES} ไฟล์รวมกล้อง (เพิ่มได้ ${limited.length} ไฟล์)`);
      }
      setErrorBanner(messages.length > 0 ? messages.join(' · ') : null);

      let remaining = [...limited];
      const hasPrimary = Boolean(clipUrlRef.current);

      if (!hasPrimary && remaining.length > 0) {
        const first = remaining.shift()!;
        setClipDimensions(null);
        setClipUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return URL.createObjectURL(first);
        });
        setClipName(first.name);
        setPrimaryClipRes('vga');
      }

      if (remaining.length > 0) {
        setExtraClips((prev) => {
          const usedIndexes = new Set(prev.map((c) => c.index));
          const availableIndexes = [1, 2, 3].filter((idx) => !usedIndexes.has(idx));
          const maxForExtra = Math.min(availableIndexes.length, remaining.length);
          if (maxForExtra === 0) {
            setErrorBanner(`เพิ่มได้สูงสุด ${MAX_VIDEO_CLIPS} ไฟล์รวมกล้อง`);
            return prev;
          }

          const toAdd = remaining.slice(0, maxForExtra);
          const addedSlots: VideoClipSlot[] = toAdd.map((file, i) => {
            const slotIndex = availableIndexes[i];
            const id = `clip-${slotIndex}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
            return {
              id,
              index: slotIndex,
              url: URL.createObjectURL(file),
              name: file.name,
              dimensions: null,
              fit: 'contain',
              audioEnabled: true,
              volume: 1,
              resolution: 'vga',
              rect: DEFAULT_EXTRA_CLIP_RECTS[(slotIndex - 1) % DEFAULT_EXTRA_CLIP_RECTS.length],
            };
          });

          const lastIdx = addedSlots[addedSlots.length - 1]?.index;
          if (lastIdx !== undefined) {
            bringLayerToFront(`clip-${lastIdx}` as FloatingLayerId);
          }

          return [...prev, ...addedSlots].sort((a, b) => a.index - b.index);
        });
      }
    },
    [bringLayerToFront, cameraSourceCount, checkVideoDurationLimit]
  );

  const handleLowerAllClips = useCallback((nextRes: VideoResId) => {
    setPrimaryClipRes(nextRes);
    setFallbackCameraRes(nextRes);
    setExtraFallbackRes(nextRes);
    setExtraClips((prev) => prev.map((slot) => ({ ...slot, resolution: nextRes })));
  }, []);

  const handleReplaceExtraClip = useCallback(
    async (id: string, file: File) => {
      if (!file.type.startsWith('video/')) {
        setErrorBanner('ไฟล์ที่เลือกไม่ใช่วีดีโอ กรุณาเลือกไฟล์ MP4, MOV หรือ WebM');
        return;
      }
      const check = await checkVideoDurationLimit(file);
      if (!check.ok) {
        setErrorBanner(
          `ความยาววีดีโอ "${file.name}" (${formatTime(check.duration ?? 0)}) เกิน ${MAX_RECORDING_SECONDS} วินาที กรุณาตัดคลิปให้ไม่เกิน ${formatTime(MAX_RECORDING_SECONDS)}`
        );
        return;
      }
      setErrorBanner(null);
      setExtraClips((prev) =>
        prev.map((slot) => {
          if (slot.id !== id) return slot;
          URL.revokeObjectURL(slot.url);
          return {
            ...slot,
            url: URL.createObjectURL(file),
            name: file.name,
            dimensions: null,
          };
        })
      );
    },
    [checkVideoDurationLimit]
  );

  const handleRemoveExtraClip = useCallback((id: string) => {
    delete extraClipVideoElsRef.current[id];
    setExtraClips((prev) => {
      const target = prev.find((c) => c.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((c) => c.id !== id);
    });
  }, []);

  const handleUpdateExtraClip = useCallback(
    (id: string, updater: (slot: VideoClipSlot) => VideoClipSlot) => {
      setExtraClips((prev) => prev.map((slot) => (slot.id === id ? updater(slot) : slot)));
    },
    []
  );

  const handleTileAllVideos = useCallback(() => {
    const count = (clipUrl ? 1 : 0) + extraClips.length;
    if (count < 2) return;

    setPrimaryClipMode('float');
    if (count === 2) {
      setPrimaryClipRect({ x: 0.02, y: 0.08, w: 0.46, h: 0.84 });
      setExtraClips((prev) =>
        prev.map((slot, i) => ({
          ...slot,
          rect: i === 0 ? { x: 0.52, y: 0.08, w: 0.46, h: 0.84 } : slot.rect,
        }))
      );
      return;
    }

    const slots: PipRect[] = [
      { x: 0.02, y: 0.03, w: 0.47, h: 0.45 },
      { x: 0.51, y: 0.03, w: 0.47, h: 0.45 },
      { x: 0.02, y: 0.52, w: 0.47, h: 0.45 },
      { x: 0.51, y: 0.52, w: 0.47, h: 0.45 },
    ];
    let cursor = 0;
    if (clipUrl) {
      setPrimaryClipRect(slots[cursor++]);
    }
    setExtraClips((prev) =>
      prev.map((slot) => {
        const nextRect = slots[cursor++] ?? slot.rect;
        return { ...slot, rect: nextRect };
      })
    );
  }, [clipUrl, extraClips.length]);

  const startSplitResize = (e: React.PointerEvent<HTMLDivElement>) => {
    const stage = stageBoxRef.current;
    if (!stage) return;
    const bounds = stage.getBoundingClientRect();
    if (bounds.width <= 0) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsResizingSplit(true);
    splitDragRef.current = {
      startX: e.clientX,
      stageW: bounds.width,
      originRatio: splitRatio,
    };
  };

  const moveSplitResize = (e: React.PointerEvent<HTMLDivElement>) => {
    const ds = splitDragRef.current;
    if (!ds) return;
    const dx = (e.clientX - ds.startX) / ds.stageW;
    setSplitRatio(Math.max(0.25, Math.min(0.75, ds.originRatio + dx)));
  };

  const endSplitResize = () => {
    if (!splitDragRef.current) return;
    splitDragRef.current = null;
    setIsResizingSplit(false);
  };

  const handleCameraResChange = useCallback(
    (nextId: CameraResId) => {
      setCameraResId(nextId);
      const preset = CAMERA_RES_PRESETS[nextId];
      const nextFps = Math.min(recordingFps, preset.maxFps);
      if (camera.status === 'active') {
        camera.applyResolution(preset.width, preset.height, nextFps);
      }
      if (extraCameraEnabled && extraCamera.status === 'active') {
        extraCamera.applyResolution(
          Math.min(preset.width, 640),
          Math.min(preset.height, 480),
          Math.min(nextFps, 24)
        );
      }
    },
    [camera, extraCamera, extraCameraEnabled, recordingFps]
  );

  const handleFpsChange = useCallback(
    (nextFps: RecordingFps) => {
      setRecordingFps(nextFps);
      const camFps = Math.min(nextFps, activeCamPreset.maxFps);
      if (camera.status === 'active') {
        camera.applyResolution(activeCamPreset.width, activeCamPreset.height, camFps);
      }
      if (extraCameraEnabled && extraCamera.status === 'active') {
        extraCamera.applyResolution(
          Math.min(activeCamPreset.width, 640),
          Math.min(activeCamPreset.height, 480),
          Math.min(camFps, 24)
        );
      }
    },
    [activeCamPreset.height, activeCamPreset.maxFps, activeCamPreset.width, camera, extraCamera, extraCameraEnabled]
  );

  const handleStartPrimaryCamera = useCallback(
    (overrideFacing?: CameraFacing) => {
      const primaryAlreadyCounted = camera.status === 'active' || Boolean(fallbackCameraUrl);
      const currentClips = (clipUrlRef.current ? 1 : 0) + extraClipsRef.current.length;
      const totalNow = currentClips + cameraSourceCount;
      if (!primaryAlreadyCounted && totalNow >= MAX_TOTAL_SOURCES) {
        setErrorBanner(
          `มีสื่อครบ ${MAX_TOTAL_SOURCES} ไฟล์รวมกล้องแล้ว กรุณาลบวีดีโอออก 1 ไฟล์ก่อนเปิดกล้องสด`
        );
        return;
      }
      setErrorBanner(null);
      camera.startCamera(overrideFacing);
    },
    [camera, cameraSourceCount, fallbackCameraUrl]
  );

  const handleCaptureFallbackFile = useCallback(
    async (file: File) => {
      if (!file.type.startsWith('video/')) {
        setErrorBanner('ไฟล์ที่เลือกไม่ใช่วีดีโอ กรุณาเลือกไฟล์ MP4, MOV หรือ WebM');
        return;
      }
      const primaryAlreadyCounted = camera.status === 'active' || Boolean(fallbackCameraUrl);
      const currentClips = (clipUrlRef.current ? 1 : 0) + extraClipsRef.current.length;
      if (!primaryAlreadyCounted && currentClips + cameraSourceCount >= MAX_TOTAL_SOURCES) {
        setErrorBanner(
          `ครบสูงสุด ${MAX_TOTAL_SOURCES} ไฟล์รวมกล้องแล้ว กรุณาลบวีดีโอออกก่อนเพิ่มคลิปแทนกล้อง`
        );
        return;
      }
      const check = await checkVideoDurationLimit(file);
      if (!check.ok) {
        setErrorBanner(
          `ความยาววีดีโอ "${file.name}" (${formatTime(check.duration ?? 0)}) เกิน ${MAX_RECORDING_SECONDS} วินาที กรุณาตัดคลิปให้ไม่เกิน ${formatTime(MAX_RECORDING_SECONDS)}`
        );
        return;
      }
      setErrorBanner(null);
      // Stop live camera stream to save CPU/RAM while using a video file in place of camera
      camera.stopCamera();
      setFallbackCameraRes((prev) =>
        primaryClipRes === '144p' || primaryClipRes === '240p' || primaryClipRes === '360p'
          ? primaryClipRes
          : prev
      );
      setFallbackCameraUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(file);
      });
    },
    [camera, cameraSourceCount, checkVideoDurationLimit, fallbackCameraUrl, primaryClipRes]
  );

  const handleClearFallbackClip = useCallback(() => {
    setFallbackCameraUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    camera.startCamera(cameraFacing);
  }, [camera, cameraFacing]);

  const handleSelectFacing = useCallback(
    (nextFacing: CameraFacing) => {
      setCameraFacing(nextFacing);
      setMirrorCamera(nextFacing === 'user');
      if (camera.status === 'active' || camera.status === 'starting') {
        camera.startCamera(nextFacing);
      }
    },
    [camera]
  );

  const handleToggleFacing = useCallback(() => {
    const nextFacing: CameraFacing = cameraFacing === 'user' ? 'environment' : 'user';
    setCameraFacing(nextFacing);
    setMirrorCamera(nextFacing === 'user');
    handleStartPrimaryCamera(nextFacing);
  }, [cameraFacing, handleStartPrimaryCamera]);

  const handleToggleExtraCamera = useCallback(() => {
    if (extraCameraEnabled) {
      extraCamera.stopCamera();
      setExtraCameraEnabled(false);
    } else {
      const currentClips = (clipUrlRef.current ? 1 : 0) + extraClipsRef.current.length;
      if (currentClips + cameraSourceCount >= MAX_TOTAL_SOURCES) {
        setErrorBanner(
          `ครบสูงสุด ${MAX_TOTAL_SOURCES} ไฟล์รวมกล้องแล้ว กรุณาลบวีดีโอออกก่อนเพิ่มกล้องเสริม`
        );
        return;
      }
      const nextFacing: CameraFacing = cameraFacing === 'environment' ? 'user' : 'environment';
      setExtraCameraFacing(nextFacing);
      setExtraCameraMirror(nextFacing === 'user');
      setExtraCameraEnabled(true);
      bringLayerToFront('extra-cam');
      extraCamera.startCamera(nextFacing);
    }
  }, [bringLayerToFront, cameraFacing, cameraSourceCount, extraCamera, extraCameraEnabled]);

  const handleToggleExtraFacing = useCallback(() => {
    const nextFacing: CameraFacing = extraCameraFacing === 'user' ? 'environment' : 'user';
    setExtraCameraFacing(nextFacing);
    setExtraCameraMirror(nextFacing === 'user');
    extraCamera.startCamera(nextFacing);
  }, [extraCamera, extraCameraFacing]);

  const handleCaptureExtraFallbackFile = useCallback(
    async (file: File) => {
      if (!file.type.startsWith('video/')) {
        setErrorBanner('ไฟล์ที่เลือกไม่ใช่วีดีโอ กรุณาเลือกไฟล์ MP4, MOV หรือ WebM');
        return;
      }
      const check = await checkVideoDurationLimit(file);
      if (!check.ok) {
        setErrorBanner(
          `ความยาววีดีโอ "${file.name}" (${formatTime(check.duration ?? 0)}) เกิน ${MAX_RECORDING_SECONDS} วินาที กรุณาตัดคลิปให้ไม่เกิน ${formatTime(MAX_RECORDING_SECONDS)}`
        );
        return;
      }
      setErrorBanner(null);
      extraCamera.stopCamera();
      setExtraFallbackRes('vga');
      setExtraFallbackUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(file);
      });
    },
    [checkVideoDurationLimit, extraCamera]
  );

  const handleClearExtraFallbackClip = useCallback(() => {
    setExtraFallbackUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    extraCamera.startCamera(extraCameraFacing);
  }, [extraCamera, extraCameraFacing]);

  const handleStartCountdownPlay = useCallback(() => {
    setScreenModalOpen(false);
    setErrorBanner(null);

    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    if (presentationTimerRef.current !== null) {
      window.clearInterval(presentationTimerRef.current);
      presentationTimerRef.current = null;
    }

    // Unlock video elements within user tap gesture for reliable mobile playback after countdown
    [
      clipVideoRef.current,
      ...Object.values(extraClipVideoElsRef.current),
      cameraVideoRef.current,
      extraCameraVideoRef.current,
    ].forEach((vid) => {
      if (!vid || (!vid.currentSrc && !vid.src)) return;
      vid.currentTime = 0;
      const wasMuted = vid.muted;
      vid.muted = true;
      vid
        .play()
        .then(() => {
          vid.pause();
          vid.currentTime = 0;
          vid.muted = wasMuted;
        })
        .catch(() => {
          vid.muted = wasMuted;
        });
    });

    setPresentationMode(true);
    setCountdownSec(3);
    setPresentationRemainingSec(MAX_RECORDING_SECONDS);

    let remaining = 3;
    countdownTimerRef.current = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        if (countdownTimerRef.current !== null) {
          window.clearInterval(countdownTimerRef.current);
          countdownTimerRef.current = null;
        }
        setCountdownSec(null);
        playAllVideos();

        // Start 90-second playback countdown for mobile screen recorder mode
        let clipRemaining = MAX_RECORDING_SECONDS;
        setPresentationRemainingSec(clipRemaining);
        presentationTimerRef.current = window.setInterval(() => {
          clipRemaining -= 1;
          if (clipRemaining <= 0) {
            if (presentationTimerRef.current !== null) {
              window.clearInterval(presentationTimerRef.current);
              presentationTimerRef.current = null;
            }
            setPresentationRemainingSec(0);
            pauseAllVideos();
          } else {
            setPresentationRemainingSec(clipRemaining);
          }
        }, 1000);
      } else {
        setCountdownSec(remaining);
      }
    }, 1000);
  }, [pauseAllVideos, playAllVideos]);

  const handleExitPresentation = useCallback(() => {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    if (presentationTimerRef.current !== null) {
      window.clearInterval(presentationTimerRef.current);
      presentationTimerRef.current = null;
    }
    setCountdownSec(null);
    setPresentationRemainingSec(null);
    setPresentationMode(false);
    pauseAllVideos();
  }, [pauseAllVideos]);

  const handleScreenRecordClick = useCallback(() => {
    setErrorBanner(null);
    if (isActiveRec) {
      setErrorBanner('กรุณาหยุดการบันทึกเฟรมปัจจุบันก่อนเริ่มบันทึกหน้าจอ');
      return;
    }
    if (screenRecorder.status === 'recording') {
      screenRecorder.stopScreenRecording();
    } else if (screenRecorder.status === 'idle') {
      screenRecorder.startScreenRecording();
    }
  }, [isActiveRec, screenRecorder]);

  const handleRecordClick = useCallback(() => {
    setErrorBanner(null);
    if (isScreenRecording) {
      screenRecorder.stopScreenRecording();
      return;
    }
    if (isActiveRec) {
      pauseAllVideos();
      recorder.stopRecording();
    } else {
      // Play fallback camera videos immediately; let useSplitRecorder start clipVideoRef right AFTER AudioContext routing is ready to avoid stalling playback
      if (fallbackCameraUrl && camera.status !== 'active' && cameraVideoRef.current) {
        const camVid = cameraVideoRef.current;
        if (camVid.ended) camVid.currentTime = 0;
        camVid.play().catch(() => {});
      }
      if (
        extraCameraEnabled &&
        extraFallbackUrl &&
        extraCamera.status !== 'active' &&
        extraCameraVideoRef.current
      ) {
        const extraVid = extraCameraVideoRef.current;
        if (extraVid.ended) extraVid.currentTime = 0;
        extraVid.play().catch(() => {});
      }
      recorder.startRecording();
    }
  }, [
    camera.status,
    extraCamera.status,
    extraCameraEnabled,
    extraFallbackUrl,
    fallbackCameraUrl,
    isActiveRec,
    isScreenRecording,
    pauseAllVideos,
    recorder,
    screenRecorder,
  ]);

  const handleDeleteTake = useCallback(
    (id: string) => {
      setTakes((prev) => {
        const target = prev.find((t) => t.id === id);
        if (target) {
          URL.revokeObjectURL(target.url);
        }
        const next = prev.filter((t) => t.id !== id);
        if (activeTakeId === id) {
          setActiveTakeId(next.length > 0 ? next[0].id : null);
        }
        return next;
      });
    },
    [activeTakeId]
  );

  // Keyboard shortcuts for desktop ergonomics
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (adminAuthModalOpen) {
        if (e.key === 'Escape') setAdminAuthModalOpen(false);
        return;
      }
      if (adminPanelOpen) {
        if (e.key === 'Escape') setAdminPanelOpen(false);
        return;
      }
      if (audioModalOpen) {
        if (e.key === 'Escape') setAudioModalOpen(false);
        return;
      }
      if (resolutionModalOpen) {
        if (e.key === 'Escape') setResolutionModalOpen(false);
        return;
      }
      if (activeTakeId) {
        if (e.key === 'Escape') setActiveTakeId(null);
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;

      if (e.code === 'Space' && clipUrl && clipVideoRef.current) {
        e.preventDefault();
        const vid = clipVideoRef.current;
        if (vid.paused) {
          if (vid.ended) vid.currentTime = 0;
          vid.play().catch(() => {});
        } else {
          vid.pause();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTakeId, adminAuthModalOpen, adminPanelOpen, audioModalOpen, clipUrl, resolutionModalOpen]);

  const activeTake = takes.find((t) => t.id === activeTakeId) ?? null;
  const totalLoadedClips = (clipUrl ? 1 : 0) + extraClips.length;
  const totalActiveSources = totalLoadedClips + cameraSourceCount;
  const totalPlayableVideos =
    totalLoadedClips +
    (fallbackCameraUrl && camera.status !== 'active' ? 1 : 0) +
    (extraCameraEnabled && extraFallbackUrl && extraCamera.status !== 'active' ? 1 : 0);
  const anyFloatingActive =
    primaryCameraMode === 'float' ||
    extraCameraEnabled ||
    primaryClipMode === 'float' ||
    extraClips.length > 0;
  const activeBranch = activeBranchSlug ? branchStore.activeBranchDoc : null;
  const expiredBranchesForAdmin = isAdminAuthed
    ? branchStore.branches.filter((b) => branchStore.expiredAlertIds.includes(b.id) && isBranchExpired(b))
    : [];
  const adminExpiredCount = isAdminAuthed
    ? branchStore.branches.filter((b) => isBranchExpired(b)).length
    : 0;
  // Touch expiryEpoch so branch gate re-evaluates immediately when a branch expires or toggles
  void branchStore.expiryEpoch;

  const clipNode = (
    <ClipPane
      videoRef={clipVideoRef}
      clipUrl={clipUrl}
      clipName={clipName}
      fit={clipFit}
      sideLabel={primaryCameraMode === 'float' ? 'เต็มจอ' : clipSide === 'left' ? 'ซ้าย' : 'ขวา'}
      clipIndexLabel={totalLoadedClips > 1 ? 'คลิป 1' : 'คลิป'}
      resolutionBadge={VIDEO_RES_PRESETS[primaryClipRes].label}
      resolution={primaryClipRes}
      onResolutionChange={setPrimaryClipRes}
      isRecording={isActiveRec}
      audioEnabled={clipAudioEnabled && primaryClipAudioEnabled}
      speakerVolume={primaryClipVolume}
      onSpeakerVolumeChange={(vol) => {
        setPrimaryClipVolume(vol);
        if (clipVideoRef.current) {
          clipVideoRef.current.volume = Math.max(0, Math.min(1, vol * clipSpeakerVolume));
        }
      }}
      onToggleAudio={() => {
        if (!clipAudioEnabled) {
          setClipAudioEnabled(true);
          setPrimaryClipAudioEnabled(true);
        } else {
          setPrimaryClipAudioEnabled((prev) => !prev);
        }
      }}
      onToggleFit={() => setClipFit((prev) => (prev === 'cover' ? 'contain' : 'cover'))}
      onSelectFile={handleSelectFile}
      onSelectMultipleFiles={handleAddMultipleVideoFiles}
      onFloatWindow={
        clipUrl
          ? () => {
              setPrimaryClipMode('float');
              bringLayerToFront('clip-0');
            }
          : undefined
      }
      onRemoveClip={handleRemoveClip}
      onMetadataDimensions={setClipDimensions}
    />
  );

  const cameraNode = (
    <CameraPane
      videoRef={cameraVideoRef}
      stream={camera.stream}
      status={camera.status}
      errorMessage={camera.errorMessage}
      hasAudioTrack={camera.hasAudioTrack}
      facing={cameraFacing}
      mirror={mirrorCamera}
      fit={cameraFit}
      sideLabel={primaryClipMode === 'float' ? 'เต็มจอ' : clipSide === 'left' ? 'ขวา' : 'ซ้าย'}
      fallbackClipUrl={fallbackCameraUrl}
      fallbackResolution={fallbackCameraRes}
      onFallbackResolutionChange={setFallbackCameraRes}
      micEnabled={micEnabled}
      micVolume={micVolume}
      cameraSpeakerVolume={cameraSpeakerVolume}
      onToggleMic={() => setMicEnabled((prev) => !prev)}
      onMicVolumeChange={setMicVolume}
      onCameraSpeakerVolumeChange={setCameraSpeakerVolume}
      onToggleFacing={handleToggleFacing}
      onSelectFacing={handleSelectFacing}
      onToggleMirror={() => setMirrorCamera((prev) => !prev)}
      onToggleFit={() => setCameraFit((prev) => (prev === 'cover' ? 'contain' : 'cover'))}
      onStartCamera={handleStartPrimaryCamera}
      onCaptureFallbackFile={handleCaptureFallbackFile}
      onClearFallbackClip={handleClearFallbackClip}
      onFloatWindow={() => {
        setPrimaryCameraMode('float');
        bringLayerToFront('primary-cam');
      }}
    />
  );

  const extraLabel = extraCameraFacing === 'environment' ? 'กล้องหลัง' : 'กล้องหน้าเสริม';

  return (
    <div className="h-dvh w-full flex flex-col bg-[#0c0c0e] text-[#f4f4f6] overflow-hidden">
      {!presentationMode && (
        <>
          <StudioHeader
            aspectId={aspectId}
            onAspectChange={setAspectId}
            onSwapSides={() => {
              if (primaryCameraMode === 'float') {
                setPrimaryPipRect((prev) => ({ ...prev, x: Math.max(0, 1 - prev.x - prev.w) }));
              } else {
                setClipSide((prev) => (prev === 'left' ? 'right' : 'left'));
              }
            }}
            hideAdminButton={Boolean(activeBranchSlug)}
            adminExpiredBadge={adminExpiredCount}
            onOpenAdmin={() => {
              if (isAdminAuthed) {
                setAdminPanelOpen(true);
              } else {
                setAdminAuthModalOpen(true);
              }
            }}
            disabled={isActiveRec || isScreenRecording}
          />

          {/* Compact studio layout bar: Split / Floating Camera + Add Rear Camera + Full Screen Record */}
          <div className="shrink-0 h-11 px-3 sm:px-6 border-b border-[#1f1f26] bg-[#0f0f13] flex items-center justify-between gap-2 overflow-x-auto">
            <div className="flex items-center gap-1.5 shrink-0">
              <div
                className="flex items-center gap-0.5 p-0.5 rounded-lg bg-[#18181f] border border-[#262630]"
                role="group"
                aria-label="รูปแบบหน้าต่างกล้อง"
              >
                <button
                  type="button"
                  onClick={() => setPrimaryCameraMode('split')}
                  className={`min-h-[30px] px-2.5 flex items-center gap-1.5 text-[11px] sm:text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    primaryCameraMode === 'split'
                      ? 'bg-[#2a2a35] text-white'
                      : 'text-[#9898a3] hover:text-white'
                  }`}
                >
                  <Columns2 className="w-3.5 h-3.5 shrink-0" />
                  <span>แบ่งครึ่ง</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPrimaryCameraMode('float');
                    bringLayerToFront('primary-cam');
                  }}
                  className={`min-h-[30px] px-2.5 flex items-center gap-1.5 text-[11px] sm:text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    primaryCameraMode === 'float'
                      ? 'bg-[#2a2a35] text-white'
                      : 'text-[#9898a3] hover:text-white'
                  }`}
                >
                  <PictureInPicture2 className="w-3.5 h-3.5 shrink-0" />
                  <span>กล้องลอย</span>
                </button>
              </div>

              <input
                ref={addClipsInputRef}
                type="file"
                accept="video/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? []);
                  if (files.length > 0) handleAddMultipleVideoFiles(files);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => addClipsInputRef.current?.click()}
                disabled={isActiveRec || isScreenRecording || totalActiveSources >= MAX_TOTAL_SOURCES}
                className="min-h-[32px] px-2.5 sm:px-3 flex items-center gap-1.5 rounded-lg border bg-[#18181f] border-[#262630] text-[#e4e4ea] hover:bg-[#23232e] text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-45"
                title="เพิ่มไฟล์วีดีโอและกล้องรวมกันได้สูงสุด 4 หน้าต่าง"
              >
                <Film className="w-3.5 h-3.5 shrink-0 text-[#38bdf8]" />
                <span>
                  เพิ่มวีดีโอ <span className="font-mono tabular-nums">{totalActiveSources}/{MAX_TOTAL_SOURCES}</span>
                </span>
              </button>

              <input
                ref={toolbarCamToVideoRef}
                type="file"
                accept="video/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleCaptureFallbackFile(file);
                  e.target.value = '';
                }}
              />
              {!fallbackCameraUrl ? (
                <button
                  type="button"
                  onClick={() => toolbarCamToVideoRef.current?.click()}
                  disabled={
                    isActiveRec ||
                    isScreenRecording ||
                    (camera.status !== 'active' && totalActiveSources >= MAX_TOTAL_SOURCES)
                  }
                  className="min-h-[32px] px-2.5 sm:px-3 flex items-center gap-1.5 rounded-lg border bg-[#2a1f10] border-[#614722] text-[#fde68a] hover:bg-[#3a2b15] text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-45"
                  title="เปลี่ยนจากกล้องหลักเป็นไฟล์วีดีโอเพื่อทดสอบบันทึกพร้อมกันทั้ง 4 วีดีโอ"
                >
                  <Film className="w-3.5 h-3.5 shrink-0 text-[#f59e0b]" />
                  <span className="sm:hidden">กล้อง→วีดีโอ</span>
                  <span className="hidden sm:inline">เปลี่ยนกล้องเป็นวีดีโอ</span>
                </button>
              ) : (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => toolbarCamToVideoRef.current?.click()}
                    disabled={isActiveRec || isScreenRecording}
                    className="min-h-[32px] px-2.5 flex items-center gap-1 rounded-lg border bg-[#2a1f10] border-[#614722] text-[#fde68a] hover:bg-[#3a2b15] text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-45"
                    title="เปลี่ยนไฟล์วีดีโอที่ใช้แทนกล้อง"
                  >
                    <Film className="w-3.5 h-3.5 shrink-0 text-[#f59e0b]" />
                    <span className="hidden sm:inline">เปลี่ยนคลิปกล้อง</span>
                    <span className="sm:hidden">คลิปกล้อง</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleClearFallbackClip}
                    disabled={isActiveRec || isScreenRecording}
                    className="min-h-[32px] px-2.5 flex items-center gap-1 rounded-lg border bg-[#18181f] border-[#262630] text-[#e4e4ea] hover:bg-[#23232e] text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-45"
                    title="สลับกลับไปใช้กล้องสด"
                  >
                    <Camera className="w-3.5 h-3.5 shrink-0 text-[#ef4444]" />
                    <span className="hidden sm:inline">กลับเป็นกล้อง</span>
                  </button>
                </div>
              )}

              {totalPlayableVideos >= 2 && (
                <button
                  type="button"
                  onClick={() => {
                    if (allPlaying) {
                      pauseAllVideos();
                      setAllPlaying(false);
                    } else {
                      playAllVideos();
                      setAllPlaying(true);
                    }
                  }}
                  className={`min-h-[32px] px-2.5 flex items-center gap-1 rounded-lg border text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    allPlaying
                      ? 'bg-[#2a1719] border-[#522327] text-[#fca5a5] hover:bg-[#361c1f]'
                      : 'bg-[#17281d] border-[#295436] text-[#86efac] hover:bg-[#1e3525]'
                  }`}
                  title="เล่นหรือหยุดทุกวีดีโอพร้อมกัน"
                >
                  {allPlaying ? (
                    <>
                      <Pause className="w-3.5 h-3.5 fill-current shrink-0" />
                      <span className="hidden sm:inline">หยุดทั้งหมด</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                      <span className="hidden sm:inline">เล่นพร้อมกัน</span>
                    </>
                  )}
                </button>
              )}

              {totalLoadedClips >= 2 && (
                <button
                  type="button"
                  onClick={handleTileAllVideos}
                  className="min-h-[32px] px-2.5 flex items-center gap-1 rounded-lg border bg-[#18181f] border-[#262630] text-[#e4e4ea] hover:bg-[#23232e] text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                  title="จัดเรียงวีดีโอทั้งหมดเป็นตารางอัตโนมัติ"
                >
                  <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">จัดเรียง</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleToggleExtraCamera}
                disabled={!extraCameraEnabled && totalActiveSources >= MAX_TOTAL_SOURCES}
                className={`min-h-[32px] px-2.5 sm:px-3 flex items-center gap-1.5 rounded-lg border text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 ${
                  extraCameraEnabled
                    ? 'bg-[#2a1719] border-[#522327] text-[#fca5a5] hover:bg-[#361c1f]'
                    : 'bg-[#18181f] border-[#262630] text-[#e4e4ea] hover:bg-[#23232e]'
                }`}
              >
                {extraCameraEnabled ? (
                  <>
                    <X className="w-3.5 h-3.5 shrink-0" />
                    <span>ปิด{extraLabel}</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5 shrink-0" />
                    <span>เพิ่ม{cameraFacing === 'environment' ? 'กล้องหน้า' : 'กล้องหลัง'}</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {anyFloatingActive && (
                <span className="hidden lg:inline text-[11px] text-[#8a8a96] whitespace-nowrap shrink-0 mr-1">
                  ลากย้ายตำแหน่ง · ดึงมุมขวาล่างปรับขนาด
                </span>
              )}

              <button
                type="button"
                onClick={() => setAudioModalOpen(true)}
                className="min-h-[32px] px-2.5 sm:px-3 flex items-center gap-1.5 rounded-lg bg-[#18181f] border border-[#2c2c38] text-[#e4e4ea] hover:bg-[#242430] text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                title="ปรับเสียงไมค์ ลำโพงกล้อง และลำโพงวีดีโอ"
                aria-label="ปรับเสียงไมค์ ลำโพงกล้อง และลำโพงวีดีโอ"
              >
                {micEnabled || clipAudioEnabled ? (
                  <Volume2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 shrink-0 text-[#f87171]" />
                )}
                <span className="hidden sm:inline">เสียง</span>
              </button>

              <button
                type="button"
                onClick={() => setResolutionModalOpen(true)}
                className="min-h-[32px] px-2.5 sm:px-3 flex items-center gap-1.5 rounded-lg bg-[#18181f] border border-[#2c2c38] text-[#e4e4ea] hover:bg-[#242430] text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                title="ตั้งค่าความละเอียดวีดีโอและกล้อง"
                aria-label="ตั้งค่าความละเอียดวีดีโอและกล้อง"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">ความละเอียด</span>
                <span className="font-mono tabular-nums text-[#a1a1aa]">{VIDEO_RES_PRESETS[videoResId].label}</span>
              </button>

              <button
                type="button"
                onClick={handleScreenRecordClick}
                disabled={screenRecorder.status === 'finalizing'}
                className={`min-h-[32px] px-2.5 sm:px-3 flex items-center gap-1.5 rounded-lg border text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 ${
                  isScreenRecording
                    ? 'bg-[#ef4444] border-[#ef4444] text-white hover:bg-[#dc2626]'
                    : 'bg-[#18181f] border-[#2c2c38] text-[#f4f4f6] hover:bg-[#242430]'
                }`}
                title="บันทึกทั้งหน้าจอพร้อมเล่นวีดีโออัตโนมัติ"
              >
                {isScreenRecording ? (
                  <>
                    <Square className="w-3 h-3 fill-current shrink-0" />
                    <span className="font-mono tabular-nums">
                      หยุด · เหลือ {formatTime(Math.max(0, MAX_RECORDING_SECONDS - screenRecorder.elapsedSec))}
                    </span>
                  </>
                ) : (
                  <>
                    <MonitorUp className="w-3.5 h-3.5 shrink-0" />
                    <span>บันทึกหน้าจอ</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </>
      )}

      {/* Non-blocking error notice when needed */}
      {!presentationMode && errorBanner && (
        <div
          role="alert"
          className="shrink-0 mx-3 sm:mx-6 mt-2 px-3.5 py-2.5 rounded-xl bg-[#2a1719] border border-[#522327] text-[#fecaca] text-xs sm:text-sm flex items-center justify-between gap-3"
        >
          <div className="flex items-start sm:items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0 text-[#f87171] mt-0.5 sm:mt-0" />
            <span className="break-words leading-snug">{errorBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg hover:bg-white/10 transition-colors shrink-0"
            aria-label="ปิดข้อความแจ้งเตือน"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Split-Screen & Floating PiP Studio Stage */}
      <main
        ref={stageAreaRef}
        className="relative flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden bg-[#0c0c0e]"
      >
        <div
          ref={stageBoxRef}
          style={
            stageBox
              ? { width: `${stageBox.width}px`, height: `${stageBox.height}px` }
              : undefined
          }
          className={`relative rounded-xl sm:rounded-2xl overflow-hidden bg-[#0c0c0e] border transition-colors ${
            stageBox ? '' : 'w-full h-full max-w-6xl max-h-full'
          } ${
            isRecording || isScreenRecording
              ? 'border-[#ef4444]/80'
              : recorder.status === 'paused'
              ? 'border-[#f59e0b]/70'
              : 'border-[#25252d]'
          }`}
        >
          {/* Base Layer: Resizable Split OR Full-bleed Camera/Clip depending on float modes */}
          {primaryClipMode === 'float' && primaryCameraMode === 'split' ? (
            <div className="w-full h-full relative">{cameraNode}</div>
          ) : primaryCameraMode === 'split' && primaryClipMode === 'base' ? (
            <div className="relative w-full h-full flex">
              <div
                style={{ width: `${splitRatio * 100}%` }}
                className="relative h-full min-w-0 min-h-0 overflow-hidden"
              >
                {clipSide === 'left' ? clipNode : cameraNode}
              </div>
              <div
                style={{ width: `${(1 - splitRatio) * 100}%` }}
                className="relative h-full min-w-0 min-h-0 overflow-hidden"
              >
                {clipSide === 'left' ? cameraNode : clipNode}
              </div>

              {/* Draggable split divider to resize video vs camera pane */}
              {!presentationMode && (
                <div
                  role="separator"
                  aria-orientation="vertical"
                  aria-label="ลากเพื่อปรับขนาดหน้าต่างวีดีโอและกล้อง"
                  style={{ left: `${splitRatio * 100}%` }}
                  onPointerDown={startSplitResize}
                  onPointerMove={moveSplitResize}
                  onPointerUp={endSplitResize}
                  onPointerCancel={endSplitResize}
                  className="absolute inset-y-0 -translate-x-1/2 w-5 z-10 cursor-col-resize touch-none flex items-center justify-center group"
                  title="ลากซ้าย/ขวาเพื่อปรับขนาดหน้าต่างวีดีโอ"
                >
                  <div
                    className={`w-1 h-12 rounded-full transition-colors ${
                      isResizingSplit
                        ? 'bg-[#38bdf8] shadow-[0_0_8px_rgba(56,189,248,0.8)]'
                        : 'bg-white/35 group-hover:bg-white/80'
                    }`}
                  />
                </div>
              )}
            </div>
          ) : primaryClipMode === 'base' ? (
            <div className="w-full h-full relative">{clipNode}</div>
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-[#0c0c0e] text-[#6d6d7a] text-xs">
              หน้าต่างลอยทั้งหมด · ลากย้ายและปรับขนาดได้อิสระ
            </div>
          )}

          {/* Floating Primary Clip 1 Window (draggable & resizable) */}
          {primaryClipMode === 'float' && clipUrl && (
            <FloatingVideoWindow
              videoRef={(el) => {
                clipVideoRef.current = el;
              }}
              clipUrl={clipUrl}
              clipName={clipName ?? 'คลิป 1'}
              titleLabel="คลิป 1"
              fit={clipFit}
              rect={primaryClipRect}
              zIndex={getLayerZIndex('clip-0')}
              audioEnabled={clipAudioEnabled && primaryClipAudioEnabled}
              speakerVolume={clipSpeakerVolume}
              slotVolume={primaryClipVolume}
              isRecording={isActiveRec}
              resolutionBadge={VIDEO_RES_PRESETS[primaryClipRes].label}
              resolution={primaryClipRes}
              onResolutionChange={setPrimaryClipRes}
              containerRef={stageBoxRef}
              onChangeRect={setPrimaryClipRect}
              onFocus={() => bringLayerToFront('clip-0')}
              onToggleFit={() => setClipFit((prev) => (prev === 'cover' ? 'contain' : 'cover'))}
              onToggleAudio={() => {
                if (!clipAudioEnabled) {
                  setClipAudioEnabled(true);
                  setPrimaryClipAudioEnabled(true);
                } else {
                  setPrimaryClipAudioEnabled((prev) => !prev);
                }
              }}
              onSlotVolumeChange={setPrimaryClipVolume}
              onReplaceFile={handleSelectFile}
              onDockToBase={() => setPrimaryClipMode('base')}
              onRemove={handleRemoveClip}
              onMetadataDimensions={setClipDimensions}
            />
          )}

          {/* Floating Extra Video Windows (Clips 2..4 — draggable & resizable) */}
          {extraClips.map((slot) => {
            const layerId = `clip-${slot.index}` as FloatingLayerId;
            return (
              <FloatingVideoWindow
                key={slot.id}
                videoRef={(el) => {
                  if (el) {
                    extraClipVideoElsRef.current[slot.id] = el;
                  } else {
                    delete extraClipVideoElsRef.current[slot.id];
                  }
                }}
                clipUrl={slot.url}
                clipName={slot.name}
                titleLabel={`คลิป ${slot.index + 1}`}
                fit={slot.fit}
                rect={slot.rect}
                zIndex={getLayerZIndex(layerId)}
                audioEnabled={clipAudioEnabled && slot.audioEnabled}
                speakerVolume={clipSpeakerVolume}
                slotVolume={slot.volume}
                isRecording={isActiveRec}
                resolutionBadge={VIDEO_RES_PRESETS[slot.resolution].label}
                resolution={slot.resolution}
                onResolutionChange={(nextRes) =>
                  handleUpdateExtraClip(slot.id, (prev) => ({
                    ...prev,
                    resolution: nextRes,
                  }))
                }
                containerRef={stageBoxRef}
                onChangeRect={(nextRect) =>
                  handleUpdateExtraClip(slot.id, (prev) => ({ ...prev, rect: nextRect }))
                }
                onFocus={() => bringLayerToFront(layerId)}
                onToggleFit={() =>
                  handleUpdateExtraClip(slot.id, (prev) => ({
                    ...prev,
                    fit: prev.fit === 'cover' ? 'contain' : 'cover',
                  }))
                }
                onToggleAudio={() =>
                  handleUpdateExtraClip(slot.id, (prev) => ({
                    ...prev,
                    audioEnabled: !prev.audioEnabled,
                  }))
                }
                onSlotVolumeChange={(nextVol) =>
                  handleUpdateExtraClip(slot.id, (prev) => ({
                    ...prev,
                    volume: nextVol,
                  }))
                }
                onReplaceFile={(file) => handleReplaceExtraClip(slot.id, file)}
                onRemove={() => handleRemoveExtraClip(slot.id)}
                onMetadataDimensions={(dims) =>
                  handleUpdateExtraClip(slot.id, (prev) => ({ ...prev, dimensions: dims }))
                }
              />
            );
          })}

          {/* Floating Primary Camera Window (draggable & resizable) */}
          {primaryCameraMode === 'float' && (
            <FloatingCameraWindow
              videoRef={cameraVideoRef}
              stream={camera.stream}
              status={camera.status}
              errorMessage={camera.errorMessage}
              facing={cameraFacing}
              mirror={mirrorCamera}
              fit={cameraFit}
              rect={primaryPipRect}
              titleLabel={cameraFacing === 'user' ? 'กล้องหน้า' : 'กล้องหลัง'}
              zIndex={getLayerZIndex('primary-cam')}
              containerRef={stageBoxRef}
              micEnabled={micEnabled}
              micVolume={micVolume}
              cameraSpeakerVolume={cameraSpeakerVolume}
              fallbackResolution={fallbackCameraRes}
              onFallbackResolutionChange={setFallbackCameraRes}
              onToggleMic={() => setMicEnabled((prev) => !prev)}
              onMicVolumeChange={setMicVolume}
              onCameraSpeakerVolumeChange={setCameraSpeakerVolume}
              onChangeRect={setPrimaryPipRect}
              onFocus={() => bringLayerToFront('primary-cam')}
              onToggleMirror={() => setMirrorCamera((prev) => !prev)}
              onToggleFacing={handleToggleFacing}
              onStartCamera={handleStartPrimaryCamera}
              onCaptureFallbackFile={handleCaptureFallbackFile}
              onClearFallbackClip={handleClearFallbackClip}
              onDockToSplit={() => setPrimaryCameraMode('split')}
              fallbackClipUrl={fallbackCameraUrl}
            />
          )}

          {/* Floating Secondary Rear Camera Window (draggable & resizable) */}
          {extraCameraEnabled && (
            <FloatingCameraWindow
              videoRef={extraCameraVideoRef}
              stream={extraCamera.stream}
              status={extraCamera.status}
              errorMessage={extraCamera.errorMessage}
              facing={extraCameraFacing}
              mirror={extraCameraMirror}
              fit="cover"
              rect={extraCameraPipRect}
              titleLabel={extraLabel}
              zIndex={getLayerZIndex('extra-cam')}
              containerRef={stageBoxRef}
              cameraSpeakerVolume={cameraSpeakerVolume}
              fallbackResolution={extraFallbackRes}
              onFallbackResolutionChange={setExtraFallbackRes}
              onCameraSpeakerVolumeChange={setCameraSpeakerVolume}
              onChangeRect={setExtraCameraPipRect}
              onFocus={() => bringLayerToFront('extra-cam')}
              onToggleMirror={() => setExtraCameraMirror((prev) => !prev)}
              onToggleFacing={handleToggleExtraFacing}
              onStartCamera={extraCamera.startCamera}
              onCaptureFallbackFile={handleCaptureExtraFallbackFile}
              onClearFallbackClip={handleClearExtraFallbackClip}
              fallbackClipUrl={extraFallbackUrl}
              onClose={() => {
                extraCamera.stopCamera();
                setExtraCameraEnabled(false);
              }}
            />
          )}
        </div>

        {/* Clean Presentation Mode Exit Button, 90s Remaining Countdown & 3-2-1 Start Overlay */}
        {presentationMode && (
          <>
            {countdownSec === null && presentationRemainingSec !== null && (
              <div
                className={`fixed top-[max(0.75rem,env(safe-area-inset-top))] left-3 z-40 min-h-[38px] px-3 rounded-full bg-black/60 border border-white/20 text-xs font-mono tabular-nums font-semibold flex items-center gap-1.5 backdrop-blur-sm ${
                  presentationRemainingSec <= 5
                    ? 'text-[#f87171]'
                    : presentationRemainingSec <= 15
                    ? 'text-[#fcd34d]'
                    : 'text-white/95'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    presentationRemainingSec > 0 ? 'bg-[#ef4444] animate-pulse' : 'bg-[#6b7280]'
                  }`}
                  aria-hidden="true"
                />
                <span>
                  {presentationRemainingSec > 0
                    ? `เหลือ ${formatTime(presentationRemainingSec)}`
                    : 'ครบ 90 วินาที'}
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={handleExitPresentation}
              className="fixed top-[max(0.75rem,env(safe-area-inset-top))] right-3 z-40 min-h-[38px] px-3 rounded-full bg-black/55 hover:bg-black/80 border border-white/20 text-white/90 text-xs font-medium flex items-center gap-1.5 backdrop-blur-sm transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              <span>ออก</span>
            </button>

            {countdownSec !== null && (
              <div className="fixed inset-0 z-30 bg-black/50 backdrop-blur-[2px] flex flex-col items-center justify-center pointer-events-none">
                <span className="font-mono tabular-nums text-7xl sm:text-8xl font-bold text-white drop-shadow-2xl">
                  {countdownSec}
                </span>
                <p className="text-sm sm:text-base text-white/90 mt-3 font-medium drop-shadow">
                  กำลังเริ่มเล่นวีดีโอ (สูงสุด 90 วินาที)
                </p>
              </div>
            )}
          </>
        )}
      </main>

      {/* Ergonomic Bottom Transport Dock */}
      {!presentationMode && (
        <ControlDock
          recorderStatus={isScreenRecording ? 'recording' : recorder.status}
          elapsedSec={isScreenRecording ? screenRecorder.elapsedSec : recorder.elapsedSec}
          canPause={!isScreenRecording && recorder.canPause}
          cameraFacing={cameraFacing}
          cameraStatus={camera.status}
          micEnabled={micEnabled}
          micLevel={camera.micLevel}
          clipAudioEnabled={clipAudioEnabled}
          hasClip={Boolean(clipUrl || extraClips.length > 0)}
          hasFallbackVideo={Boolean(
            fallbackCameraUrl || (extraCameraEnabled && (extraCamera.status === 'active' || extraFallbackUrl))
          )}
          takesCount={takes.length}
          onRecordClick={handleRecordClick}
          onTogglePause={recorder.togglePauseRecording}
          onToggleMic={() => setMicEnabled((prev) => !prev)}
          onToggleClipAudio={() => setClipAudioEnabled((prev) => !prev)}
          onToggleFacing={handleToggleFacing}
          onOpenCamera={() => camera.startCamera(cameraFacing)}
          onOpenTakes={() => {
            if (takes.length > 0) setActiveTakeId(takes[0].id);
          }}
        />
      )}

      {/* Mobile Screen Recording Guide Modal (shown when browser doesn't support getDisplayMedia) */}
      <ScreenRecordModal
        isOpen={screenModalOpen}
        onStartCountdownPlay={handleStartCountdownPlay}
        onRecordInApp={() => {
          setScreenModalOpen(false);
          handleRecordClick();
        }}
        onClose={() => setScreenModalOpen(false)}
      />

      {/* Audio Mixer Modal (Mic gain, camera speaker, clip speaker & recording volume) */}
      <AudioMixerModal
        isOpen={audioModalOpen}
        micEnabled={micEnabled}
        micVolume={micVolume}
        micLevel={camera.micLevel}
        cameraSpeakerVolume={cameraSpeakerVolume}
        clipAudioEnabled={clipAudioEnabled}
        clipSpeakerVolume={clipSpeakerVolume}
        clipRecordVolume={clipRecordVolume}
        clipItems={[
          ...(clipUrl
            ? [
                {
                  id: 'primary-clip-0',
                  label: 'คลิป 1',
                  name: clipName ?? 'คลิปหลัก',
                  enabled: primaryClipAudioEnabled,
                  volume: primaryClipVolume,
                  onToggle: () => setPrimaryClipAudioEnabled((prev) => !prev),
                  onVolumeChange: setPrimaryClipVolume,
                },
              ]
            : []),
          ...extraClips.map((slot) => ({
            id: slot.id,
            label: `คลิป ${slot.index + 1}`,
            name: slot.name,
            enabled: slot.audioEnabled,
            volume: slot.volume,
            onToggle: () =>
              handleUpdateExtraClip(slot.id, (prev) => ({
                ...prev,
                audioEnabled: !prev.audioEnabled,
              })),
            onVolumeChange: (val: number) =>
              handleUpdateExtraClip(slot.id, (prev) => ({ ...prev, volume: val })),
          })),
        ]}
        hasLiveCameraAudio={camera.status === 'active' && camera.hasAudioTrack}
        hasFallbackCameraVideo={Boolean(
          (fallbackCameraUrl && camera.status !== 'active') ||
            (extraCameraEnabled && extraFallbackUrl && extraCamera.status !== 'active')
        )}
        onToggleMic={() => setMicEnabled((prev) => !prev)}
        onMicVolumeChange={setMicVolume}
        onCameraSpeakerVolumeChange={setCameraSpeakerVolume}
        onToggleClipAudio={() => setClipAudioEnabled((prev) => !prev)}
        onClipSpeakerVolumeChange={setClipSpeakerVolume}
        onClipRecordVolumeChange={setClipRecordVolume}
        onClose={() => setAudioModalOpen(false)}
      />

      {/* Resolution & FPS Settings Modal */}
      <ResolutionModal
        isOpen={resolutionModalOpen}
        aspectId={aspectId}
        cameraResId={cameraResId}
        videoResId={videoResId}
        fps={recordingFps}
        clipDimensions={clipDimensions}
        loadedClipCount={totalActiveSources}
        disabled={isActiveRec || isScreenRecording}
        onCameraResChange={handleCameraResChange}
        onVideoResChange={setVideoResId}
        onFpsChange={handleFpsChange}
        onLowerAllClips={handleLowerAllClips}
        onClose={() => setResolutionModalOpen(false)}
      />

      {/* Recorded Video Preview & Download Modal */}
      <PreviewModal
        take={activeTake}
        takes={takes}
        onSelectTake={(take) => setActiveTakeId(take.id)}
        onDeleteTake={handleDeleteTake}
        onClose={() => setActiveTakeId(null)}
      />

      {/* Admin Passcode Gate (never shows digits) */}
      {!activeBranchSlug && (
        <AdminAuthModal
          isOpen={adminAuthModalOpen}
          onSuccess={() => {
            setAdminAuthModalOpen(false);
            setIsAdminAuthed(true);
            setAdminPanelOpen(true);
            branchStore.triggerExpiredAlertCheck();
          }}
          onClose={() => setAdminAuthModalOpen(false)}
        />
      )}

      {/* Admin-Only Branch Link Manager */}
      {!activeBranchSlug && isAdminAuthed && (
        <AdminPanel
          isOpen={adminPanelOpen}
          branches={branchStore.branches}
          isCloudAdmin={branchStore.isCloudAdmin}
          adminEmail={branchStore.firebaseUser?.email ?? null}
          cloudLoading={branchStore.cloudLoading}
          cloudError={branchStore.cloudError}
          legacyLocalCount={branchStore.legacyLocalCount}
          onConnectGoogle={branchStore.connectAdminGoogle}
          onConnectGoogleRedirect={branchStore.connectAdminGoogleRedirect}
          onDisconnectGoogle={branchStore.disconnectAdminGoogle}
          onMigrateLegacy={branchStore.migrateLegacyBranchesToCloud}
          onCreateBranch={branchStore.createBranch}
          onToggleInstantExpire={branchStore.toggleInstantExpire}
          onAdjustExpiryDays={branchStore.adjustExpiryDays}
          onSetCustomExpiry={branchStore.setCustomExpiry}
          onResetPassword={branchStore.resetBranchPassword}
          onDeleteBranch={branchStore.deleteBranch}
          onReplaceBranches={branchStore.replaceBranches}
          onLogout={() => {
            setIsAdminAuthed(false);
            setAdminPanelOpen(false);
          }}
          onClose={() => setAdminPanelOpen(false)}
        />
      )}

      {/* Admin-Only Real-Time Expiry Popup Alert */}
      {!activeBranchSlug && isAdminAuthed && expiredBranchesForAdmin.length > 0 && (
        <ExpiryAlertPopup
          expiredBranches={expiredBranchesForAdmin}
          onRenewMonth={(id) => {
            void branchStore.adjustExpiryDays(id, 30).catch(() => {});
          }}
          onOpenAdmin={() => setAdminPanelOpen(true)}
          onDismiss={() => branchStore.dismissAlerts(expiredBranchesForAdmin.map((b) => b.id))}
        />
      )}

      {/* Branch Link User Login & Real-Time Expiry Lock Gate */}
      {activeBranchSlug && (
        <BranchAccessGate
          slug={activeBranchSlug}
          branch={activeBranch}
          loading={branchStore.branchLoading}
          isAuthenticated={branchSessionAuthed}
          onAuthenticated={() => setBranchSessionAuthed(true)}
        />
      )}

      {/* Boot Splash Screen (3.5s) */}
      {showSplash && <SplashScreen onFinish={handleSplashFinish} durationMs={3500} />}
    </div>
  );
}
