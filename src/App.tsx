import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Columns2, MonitorUp, PictureInPicture2, Plus, SlidersHorizontal, Square, X } from 'lucide-react';
import { AdminAuthModal } from './components/AdminAuthModal';
import { AdminPanel } from './components/AdminPanel';
import { BranchAccessGate } from './components/BranchAccessGate';
import { CameraPane } from './components/CameraPane';
import { ClipPane } from './components/ClipPane';
import { ControlDock } from './components/ControlDock';
import { ExpiryAlertPopup } from './components/ExpiryAlertPopup';
import { FloatingCameraWindow } from './components/FloatingCameraWindow';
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
import { formatTime } from './utils/media';
import {
  ASPECT_PRESETS,
  CAMERA_RES_PRESETS,
  MAX_RECORDING_SECONDS,
  VIDEO_RES_PRESETS,
  type AspectPresetId,
  type CameraFacing,
  type CameraResId,
  type ClipSide,
  type FitMode,
  type PipRect,
  type PrimaryCameraMode,
  type RecordedTake,
  type RecordingFps,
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

export default function App() {
  const [aspectId, setAspectId] = useState<AspectPresetId>(getInitialAspect);
  const [clipSide, setClipSide] = useState<ClipSide>('left');
  const [clipFit, setClipFit] = useState<FitMode>('contain');
  const [cameraFit, setCameraFit] = useState<FitMode>('cover');

  const [primaryCameraMode, setPrimaryCameraMode] = useState<PrimaryCameraMode>('split');
  const [primaryPipRect, setPrimaryPipRect] = useState<PipRect>(DEFAULT_PRIMARY_PIP);

  const [extraCameraEnabled, setExtraCameraEnabled] = useState<boolean>(false);
  const [extraCameraFacing, setExtraCameraFacing] = useState<CameraFacing>('environment');
  const [extraCameraMirror, setExtraCameraMirror] = useState<boolean>(false);
  const [extraCameraPipRect, setExtraCameraPipRect] = useState<PipRect>(DEFAULT_EXTRA_PIP);
  const [topFloatingLayer, setTopFloatingLayer] = useState<'primary' | 'extra'>('extra');

  const [cameraFacing, setCameraFacing] = useState<CameraFacing>('user');
  const [mirrorCamera, setMirrorCamera] = useState<boolean>(true);
  const [micEnabled, setMicEnabled] = useState<boolean>(true);
  const [clipAudioEnabled, setClipAudioEnabled] = useState<boolean>(true);

  const [clipUrl, setClipUrl] = useState<string | null>(null);
  const [clipName, setClipName] = useState<string | null>(null);
  const [clipDimensions, setClipDimensions] = useState<{ width: number; height: number } | null>(null);
  const [fallbackCameraUrl, setFallbackCameraUrl] = useState<string | null>(null);
  const [extraFallbackUrl, setExtraFallbackUrl] = useState<string | null>(null);

  const [cameraResId, setCameraResId] = useState<CameraResId>(() => (isNarrowMobile() ? '480p' : '720p'));
  const [videoResId, setVideoResId] = useState<VideoResId>(() => (isNarrowMobile() ? '480p' : '720p'));
  const [recordingFps, setRecordingFps] = useState<RecordingFps>(() => (isNarrowMobile() ? 24 : 30));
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
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const extraCameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const stageAreaRef = useRef<HTMLDivElement | null>(null);
  const stageBoxRef = useRef<HTMLDivElement | null>(null);
  const takesRef = useRef<RecordedTake[]>([]);
  const clipUrlRef = useRef<string | null>(null);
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

  const handleTakeCreated = useCallback((take: RecordedTake) => {
    setTakes((prev) => [take, ...prev]);
    setActiveTakeId(take.id);
    setErrorBanner(null);
  }, []);

  const handleRecordingError = useCallback((message: string) => {
    setErrorBanner(message);
  }, []);

  const recorder = useSplitRecorder({
    clipVideoRef,
    cameraVideoRef,
    extraCameraVideoRef,
    cameraStream: camera.stream,
    extraCameraStream: extraCameraEnabled ? extraCamera.stream : null,
    aspectPreset: outputPreset,
    clipSide,
    clipFit,
    cameraFit,
    mirrorCamera,
    primaryCameraMode,
    primaryPipRect,
    extraCameraEnabled,
    extraCameraMirror,
    extraCameraFit: 'cover',
    extraCameraPipRect,
    topFloatingLayer,
    micEnabled,
    clipAudioEnabled,
    hasClip: Boolean(clipUrl || fallbackCameraUrl),
    targetFps: recordingFps,
    videoBitrate: activeVidPreset.bitrate,
    onTakeCreated: handleTakeCreated,
    onRecordingError: handleRecordingError,
  });

  const playAllVideos = useCallback(() => {
    const clipVid = clipVideoRef.current;
    if (clipVid && clipUrl) {
      if (clipVid.ended) clipVid.currentTime = 0;
      clipVid.muted = !clipAudioEnabled;
      clipVid.play().catch(() => {});
    }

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
    clipUrl,
    extraCamera.status,
    extraCameraEnabled,
    extraFallbackUrl,
    fallbackCameraUrl,
  ]);

  const pauseAllVideos = useCallback(() => {
    if (clipVideoRef.current && !clipVideoRef.current.paused) {
      clipVideoRef.current.pause();
    }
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

  const handleSelectFile = useCallback((file: File) => {
    if (!file.type.startsWith('video/')) {
      setErrorBanner('ไฟล์ที่เลือกไม่ใช่วีดีโอ กรุณาเลือกไฟล์ MP4, MOV หรือ WebM');
      return;
    }
    setErrorBanner(null);
    setClipDimensions(null);
    setClipUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
    setClipName(file.name);
  }, []);

  const handleRemoveClip = useCallback(() => {
    setClipUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setClipName(null);
    setClipDimensions(null);
  }, []);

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

  const handleCaptureFallbackFile = useCallback((file: File) => {
    if (!file.type.startsWith('video/')) {
      setErrorBanner('ไฟล์จากกล้องไม่ใช่วีดีโอ กรุณาลองถ่ายใหม่อีกครั้ง');
      return;
    }
    setErrorBanner(null);
    setFallbackCameraUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
  }, []);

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
    camera.startCamera(nextFacing);
  }, [camera, cameraFacing]);

  const handleToggleExtraCamera = useCallback(() => {
    if (extraCameraEnabled) {
      extraCamera.stopCamera();
      setExtraCameraEnabled(false);
    } else {
      const nextFacing: CameraFacing = cameraFacing === 'environment' ? 'user' : 'environment';
      setExtraCameraFacing(nextFacing);
      setExtraCameraMirror(nextFacing === 'user');
      setExtraCameraEnabled(true);
      setTopFloatingLayer('extra');
      extraCamera.startCamera(nextFacing);
    }
  }, [cameraFacing, extraCamera, extraCameraEnabled]);

  const handleToggleExtraFacing = useCallback(() => {
    const nextFacing: CameraFacing = extraCameraFacing === 'user' ? 'environment' : 'user';
    setExtraCameraFacing(nextFacing);
    setExtraCameraMirror(nextFacing === 'user');
    extraCamera.startCamera(nextFacing);
  }, [extraCamera, extraCameraFacing]);

  const handleCaptureExtraFallbackFile = useCallback((file: File) => {
    if (!file.type.startsWith('video/')) {
      setErrorBanner('ไฟล์ที่เลือกไม่ใช่วีดีโอ กรุณาเลือกไฟล์ MP4, MOV หรือ WebM');
      return;
    }
    setErrorBanner(null);
    setExtraFallbackUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
  }, []);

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
    [clipVideoRef.current, cameraVideoRef.current, extraCameraVideoRef.current].forEach((vid) => {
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
  }, [activeTakeId, adminAuthModalOpen, adminPanelOpen, clipUrl, resolutionModalOpen]);

  const activeTake = takes.find((t) => t.id === activeTakeId) ?? null;
  const anyFloatingActive = primaryCameraMode === 'float' || extraCameraEnabled;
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
      isRecording={isActiveRec}
      audioEnabled={clipAudioEnabled}
      onToggleAudio={() => setClipAudioEnabled((prev) => !prev)}
      onToggleFit={() => setClipFit((prev) => (prev === 'cover' ? 'contain' : 'cover'))}
      onSelectFile={handleSelectFile}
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
      sideLabel={clipSide === 'left' ? 'ขวา' : 'ซ้าย'}
      fallbackClipUrl={fallbackCameraUrl}
      onToggleFacing={handleToggleFacing}
      onSelectFacing={handleSelectFacing}
      onToggleMirror={() => setMirrorCamera((prev) => !prev)}
      onToggleFit={() => setCameraFit((prev) => (prev === 'cover' ? 'contain' : 'cover'))}
      onStartCamera={camera.startCamera}
      onCaptureFallbackFile={handleCaptureFallbackFile}
      onClearFallbackClip={handleClearFallbackClip}
      onFloatWindow={() => {
        setPrimaryCameraMode('float');
        setTopFloatingLayer('primary');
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
                    setTopFloatingLayer('primary');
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

              <button
                type="button"
                onClick={handleToggleExtraCamera}
                className={`min-h-[32px] px-2.5 sm:px-3 flex items-center gap-1.5 rounded-lg border text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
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
                onClick={() => setResolutionModalOpen(true)}
                className="min-h-[32px] px-2.5 sm:px-3 flex items-center gap-1.5 rounded-lg bg-[#18181f] border border-[#2c2c38] text-[#e4e4ea] hover:bg-[#242430] text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                title="ตั้งค่าความละเอียดวีดีโอและกล้อง"
                aria-label="ตั้งค่าความละเอียดวีดีโอและกล้อง"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">ความละเอียด</span>
                <span className="font-mono tabular-nums text-[#a1a1aa]">{videoResId}</span>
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
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0 text-[#f87171]" />
            <span className="truncate">{errorBanner}</span>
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
          {/* Base Layer: 50/50 Split OR Full-bleed Clip when primary camera floats */}
          {primaryCameraMode === 'split' ? (
            <div className="w-full h-full grid grid-cols-2">
              <div className="relative w-full h-full min-w-0 min-h-0 overflow-hidden border-r border-[#0c0c0e]">
                {clipSide === 'left' ? clipNode : cameraNode}
              </div>
              <div className="relative w-full h-full min-w-0 min-h-0 overflow-hidden border-l border-[#0c0c0e]">
                {clipSide === 'left' ? cameraNode : clipNode}
              </div>
            </div>
          ) : (
            <div className="w-full h-full relative">{clipNode}</div>
          )}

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
              zIndex={topFloatingLayer === 'primary' ? 25 : 20}
              containerRef={stageBoxRef}
              onChangeRect={setPrimaryPipRect}
              onFocus={() => setTopFloatingLayer('primary')}
              onToggleMirror={() => setMirrorCamera((prev) => !prev)}
              onToggleFacing={handleToggleFacing}
              onStartCamera={camera.startCamera}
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
              zIndex={topFloatingLayer === 'extra' ? 25 : 20}
              containerRef={stageBoxRef}
              onChangeRect={setExtraCameraPipRect}
              onFocus={() => setTopFloatingLayer('extra')}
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
          hasClip={Boolean(clipUrl)}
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

      {/* Resolution & FPS Settings Modal */}
      <ResolutionModal
        isOpen={resolutionModalOpen}
        aspectId={aspectId}
        cameraResId={cameraResId}
        videoResId={videoResId}
        fps={recordingFps}
        clipDimensions={clipDimensions}
        disabled={isActiveRec || isScreenRecording}
        onCameraResChange={handleCameraResChange}
        onVideoResChange={setVideoResId}
        onFpsChange={handleFpsChange}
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
