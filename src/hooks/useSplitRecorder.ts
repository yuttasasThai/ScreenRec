import { useCallback, useEffect, useRef, useState } from 'react';
import {
  MAX_RECORDING_SECONDS,
  VIDEO_RES_CAP_BOUNDS,
  type AspectPreset,
  type ClipSide,
  type FitMode,
  type FloatingLayerId,
  type PipRect,
  type PrimaryCameraMode,
  type PrimaryClipMode,
  type RecordedTake,
  type RecorderStatus,
  type VideoClipSlot,
  type VideoResId,
} from '../types/studio';
import {
  buildRecordingFilename,
  drawFloatingVideo,
  drawVideoWithFit,
  getBestSupportedMimeType,
} from '../utils/media';

interface RecorderParams {
  clipVideoRef: React.RefObject<HTMLVideoElement | null>;
  extraClipVideoElsRef: React.MutableRefObject<Record<string, HTMLVideoElement | null>>;
  cameraVideoRef: React.RefObject<HTMLVideoElement | null>;
  extraCameraVideoRef: React.RefObject<HTMLVideoElement | null>;
  cameraStream: MediaStream | null;
  extraCameraStream: MediaStream | null;
  aspectPreset: AspectPreset;
  clipSide: ClipSide;
  splitRatio: number;
  clipFit: FitMode;
  cameraFit: FitMode;
  mirrorCamera: boolean;
  primaryCameraMode: PrimaryCameraMode;
  primaryPipRect: PipRect;
  primaryClipMode: PrimaryClipMode;
  primaryClipRect: PipRect;
  primaryClipRes?: VideoResId;
  fallbackCameraRes?: VideoResId;
  extraFallbackRes?: VideoResId;
  extraClips: VideoClipSlot[];
  extraCameraEnabled: boolean;
  extraCameraMirror: boolean;
  extraCameraFit: FitMode;
  extraCameraPipRect: PipRect;
  floatingZOrder: FloatingLayerId[];
  micEnabled: boolean;
  micVolume?: number;
  clipAudioEnabled: boolean;
  clipVolume?: number;
  primaryClipVolume?: number;
  hasClip: boolean;
  targetFps?: number;
  videoBitrate?: number;
  onTakeCreated: (take: RecordedTake) => void;
  onRecordingError: (message: string) => void;
}

interface UseSplitRecorderResult {
  status: RecorderStatus;
  elapsedSec: number;
  startRecording: () => Promise<void>;
  stopRecording: () => void;
  togglePauseRecording: () => void;
  canPause: boolean;
}

const elementSourceCache = new WeakMap<HTMLVideoElement, MediaElementAudioSourceNode>();
const elementContextCache = new WeakMap<HTMLVideoElement, AudioContext>();

export function useSplitRecorder({
  clipVideoRef,
  extraClipVideoElsRef,
  cameraVideoRef,
  extraCameraVideoRef,
  cameraStream,
  extraCameraStream,
  aspectPreset,
  clipSide,
  splitRatio,
  clipFit,
  cameraFit,
  mirrorCamera,
  primaryCameraMode,
  primaryPipRect,
  primaryClipMode,
  primaryClipRect,
  primaryClipRes = 'vga',
  fallbackCameraRes = 'vga',
  extraFallbackRes = 'vga',
  extraClips,
  extraCameraEnabled,
  extraCameraMirror,
  extraCameraFit,
  extraCameraPipRect,
  floatingZOrder,
  micEnabled,
  micVolume = 1,
  clipAudioEnabled,
  clipVolume = 1,
  primaryClipVolume = 1,
  hasClip,
  targetFps = 30,
  videoBitrate = 2_500_000,
  onTakeCreated,
  onRecordingError,
}: RecorderParams): UseSplitRecorderResult {
  const [status, setStatus] = useState<RecorderStatus>('idle');
  const [elapsedSec, setElapsedSec] = useState<number>(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);
  const accumulatedMsRef = useRef<number>(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const clipGainRef = useRef<GainNode | null>(null);
  const extraClipGainsRef = useRef<Record<string, { gain: GainNode; slot: VideoClipSlot }>>({});
  const micGainRef = useRef<GainNode | null>(null);
  const mimeSelectionRef = useRef(getBestSupportedMimeType());

  // Latest render settings ref so moving/resizing windows updates live during recording!
  const renderConfigRef = useRef({
    clipSide,
    splitRatio,
    clipFit,
    cameraFit,
    mirrorCamera,
    aspectPreset,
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
    extraCameraFit,
    extraCameraPipRect,
    floatingZOrder,
  });

  useEffect(() => {
    renderConfigRef.current = {
      clipSide,
      splitRatio,
      clipFit,
      cameraFit,
      mirrorCamera,
      aspectPreset,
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
      extraCameraFit,
      extraCameraPipRect,
      floatingZOrder,
    };
  }, [
    aspectPreset,
    cameraFit,
    clipFit,
    clipSide,
    extraCameraEnabled,
    extraCameraFit,
    extraCameraMirror,
    extraCameraPipRect,
    extraClips,
    extraFallbackRes,
    fallbackCameraRes,
    floatingZOrder,
    mirrorCamera,
    primaryCameraMode,
    primaryClipMode,
    primaryClipRect,
    primaryClipRes,
    primaryPipRect,
    splitRatio,
  ]);

  // Live audio gain sync (supports 0%..200% mic and 0%..150% clip recording volume)
  useEffect(() => {
    if (micGainRef.current && audioCtxRef.current) {
      micGainRef.current.gain.setTargetAtTime(
        micEnabled ? Math.max(0, micVolume) : 0,
        audioCtxRef.current.currentTime,
        0.02
      );
    }
  }, [micEnabled, micVolume]);

  useEffect(() => {
    if (audioCtxRef.current) {
      if (clipGainRef.current) {
        clipGainRef.current.gain.setTargetAtTime(
          clipAudioEnabled ? Math.max(0, clipVolume * primaryClipVolume) : 0,
          audioCtxRef.current.currentTime,
          0.02
        );
      }
      extraClips.forEach((slot) => {
        const entry = extraClipGainsRef.current[slot.id];
        if (entry && audioCtxRef.current) {
          entry.slot = slot;
          entry.gain.gain.setTargetAtTime(
            clipAudioEnabled && slot.audioEnabled ? Math.max(0, clipVolume * slot.volume) : 0,
            audioCtxRef.current.currentTime,
            0.02
          );
        }
      });
    }
  }, [clipAudioEnabled, clipVolume, extraClips, primaryClipVolume]);

  const stopTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stopDrawLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const startTimer = useCallback(() => {
    stopTimer();
    startedAtRef.current = performance.now();
    let lastWholeSec = Math.floor(accumulatedMsRef.current / 1000);
    setElapsedSec(lastWholeSec);

    timerRef.current = window.setInterval(() => {
      const totalMs = accumulatedMsRef.current + (performance.now() - startedAtRef.current);
      if (totalMs >= MAX_RECORDING_SECONDS * 1000) {
        setElapsedSec(MAX_RECORDING_SECONDS);
        accumulatedMsRef.current = MAX_RECORDING_SECONDS * 1000;
        startedAtRef.current = 0;
        stopTimer();
        const activeRecorder = recorderRef.current;
        if (activeRecorder && activeRecorder.state !== 'inactive') {
          setStatus('finalizing');
          try {
            activeRecorder.stop();
          } catch {
            setStatus('idle');
          }
          if (clipVideoRef.current && !clipVideoRef.current.paused) {
            clipVideoRef.current.pause();
          }
        }
        return;
      }

      const wholeSec = Math.floor(totalMs / 1000);
      if (wholeSec !== lastWholeSec) {
        lastWholeSec = wholeSec;
        setElapsedSec(wholeSec);
      }
    }, 200);
  }, [clipVideoRef, stopTimer]);

  const drawFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const cfg = renderConfigRef.current;
    const { width, height } = cfg.aspectPreset;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'low';

    const clipEl = clipVideoRef.current;
    const camEl = cameraVideoRef.current;
    const extraEl = extraCameraVideoRef.current;
    const radius = Math.round(Math.min(width, height) * 0.025);

    ctx.fillStyle = '#0c0c0e';
    ctx.fillRect(0, 0, width, height);

    const clipCap = VIDEO_RES_CAP_BOUNDS[cfg.primaryClipRes];
    const camCap = VIDEO_RES_CAP_BOUNDS[cfg.fallbackCameraRes];
    const extraCamCap = VIDEO_RES_CAP_BOUNDS[cfg.extraFallbackRes];

    // 1. Base layer depending on split / float modes
    if (cfg.primaryClipMode === 'float' && cfg.primaryCameraMode === 'split') {
      // Camera fills background while Clip 1 floats
      drawVideoWithFit(ctx, camEl, 0, 0, width, height, cfg.cameraFit, cfg.mirrorCamera, 'กล้องปิดอยู่', camCap);
    } else if (cfg.primaryCameraMode === 'split' && cfg.primaryClipMode === 'base') {
      // Classic resizable split screen using splitRatio (0.25..0.75)
      const ratio = Math.max(0.25, Math.min(0.75, cfg.splitRatio));
      const leftW = Math.round(width * ratio);
      const rightW = width - leftW;
      const leftIsClip = cfg.clipSide === 'left';
      if (leftIsClip) {
        drawVideoWithFit(ctx, clipEl, 0, 0, leftW, height, cfg.clipFit, false, 'ยังไม่ได้โหลดคลิป', clipCap);
        drawVideoWithFit(ctx, camEl, leftW, 0, rightW, height, cfg.cameraFit, cfg.mirrorCamera, 'กล้องปิดอยู่', camCap);
      } else {
        drawVideoWithFit(ctx, camEl, 0, 0, leftW, height, cfg.cameraFit, cfg.mirrorCamera, 'กล้องปิดอยู่', camCap);
        drawVideoWithFit(ctx, clipEl, leftW, 0, rightW, height, cfg.clipFit, false, 'ยังไม่ได้โหลดคลิป', clipCap);
      }
      ctx.fillStyle = '#0c0c0e';
      ctx.fillRect(leftW - 1, 0, 2, height);
    } else if (cfg.primaryClipMode === 'base') {
      // Primary clip full-bleed behind floating cameras / extra clips
      drawVideoWithFit(ctx, clipEl, 0, 0, width, height, cfg.clipFit, false, 'ยังไม่ได้โหลดคลิป', clipCap);
    }

    // 2. Floating layers in exact preview stacking order
    const drawLayer = (layerId: FloatingLayerId) => {
      if (layerId === 'primary-cam' && cfg.primaryCameraMode === 'float') {
        const r = cfg.primaryPipRect;
        drawFloatingVideo(
          ctx,
          camEl,
          r.x * width,
          r.y * height,
          r.w * width,
          r.h * height,
          cfg.cameraFit,
          cfg.mirrorCamera,
          'กล้องปิดอยู่',
          radius,
          camCap
        );
        return;
      }

      if (layerId === 'extra-cam' && cfg.extraCameraEnabled) {
        const r = cfg.extraCameraPipRect;
        drawFloatingVideo(
          ctx,
          extraEl,
          r.x * width,
          r.y * height,
          r.w * width,
          r.h * height,
          cfg.extraCameraFit,
          cfg.extraCameraMirror,
          'กล้องเสริมปิดอยู่',
          radius,
          extraCamCap
        );
        return;
      }

      if (layerId === 'clip-0' && cfg.primaryClipMode === 'float') {
        const r = cfg.primaryClipRect;
        drawFloatingVideo(
          ctx,
          clipEl,
          r.x * width,
          r.y * height,
          r.w * width,
          r.h * height,
          cfg.clipFit,
          false,
          'คลิป 1',
          radius,
          clipCap
        );
        return;
      }

      if (layerId.startsWith('clip-')) {
        const idx = Number(layerId.replace('clip-', ''));
        const slot = cfg.extraClips.find((c) => c.index === idx);
        if (!slot) return;
        const vidEl = extraClipVideoElsRef.current[slot.id] ?? null;
        const r = slot.rect;
        drawFloatingVideo(
          ctx,
          vidEl,
          r.x * width,
          r.y * height,
          r.w * width,
          r.h * height,
          slot.fit,
          false,
          `คลิป ${slot.index + 1}`,
          radius,
          VIDEO_RES_CAP_BOUNDS[slot.resolution]
        );
      }
    };

    const allPossible: FloatingLayerId[] = [
      'clip-0',
      'clip-1',
      'clip-2',
      'clip-3',
      'primary-cam',
      'extra-cam',
    ];
    const ordered: FloatingLayerId[] = [
      ...cfg.floatingZOrder,
      ...allPossible.filter((id) => !cfg.floatingZOrder.includes(id)),
    ];
    ordered.forEach(drawLayer);
  }, [cameraVideoRef, clipVideoRef, extraCameraVideoRef, extraClipVideoElsRef]);

  const startDrawLoop = useCallback(() => {
    stopDrawLoop();
    const safeFps = Math.max(15, Math.min(60, targetFps));
    const frameIntervalMs = 1000 / safeFps;
    let lastDrawTime = 0;
    const loop = (now: number) => {
      if (recorderRef.current?.state !== 'paused') {
        const elapsed = now - lastDrawTime;
        if (elapsed >= frameIntervalMs) {
          lastDrawTime = lastDrawTime === 0 ? now : now - (elapsed % frameIntervalMs);
          drawFrame();
        }
      }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
  }, [drawFrame, stopDrawLoop, targetFps]);

  const ensureClipAudioConnected = useCallback(
    (clipEl: HTMLVideoElement | null) => {
      if (!clipEl) return null;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      let ctx = elementContextCache.get(clipEl);
      let source = elementSourceCache.get(clipEl);

      if (!ctx || ctx.state === 'closed') {
        ctx = new AudioCtx();
        elementContextCache.set(clipEl, ctx);
        source = ctx.createMediaElementSource(clipEl);
        elementSourceCache.set(clipEl, source);
      } else if (!source) {
        source = ctx.createMediaElementSource(clipEl);
        elementSourceCache.set(clipEl, source);
      }

      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      return { ctx, source };
    },
    []
  );

  const startRecording = useCallback(async () => {
    if (status !== 'idle') return;
    if (typeof MediaRecorder === 'undefined') {
      onRecordingError('เบราว์เซอร์นี้ไม่รองรับการบันทึกวีดีโอ กรุณาใช้ Chrome, Edge หรือ Safari รุ่นล่าสุด');
      return;
    }

    if (!cameraStream && !extraCameraStream && !hasClip) {
      onRecordingError('กรุณาเปิดกล้องหรือโหลดคลิปวีดีโออย่างน้อย 1 ฝั่งก่อนเริ่มบันทึก');
      return;
    }

    try {
      let canvas = canvasRef.current;
      if (!canvas) {
        canvas = document.createElement('canvas');
        canvasRef.current = canvas;
      }
      canvas.width = aspectPreset.width;
      canvas.height = aspectPreset.height;

      const clipEl = clipVideoRef.current;
      const canCaptureEl =
        clipEl &&
        (typeof (clipEl as HTMLVideoElement & { captureStream?: () => MediaStream }).captureStream ===
          'function' ||
          typeof (clipEl as HTMLVideoElement & { mozCaptureStream?: () => MediaStream })
            .mozCaptureStream === 'function');

      // Start playback right inside user gesture when using non-destructive captureStream
      if (clipEl && hasClip && (clipEl.currentSrc || clipEl.src) && clipEl.paused && canCaptureEl) {
        if (clipEl.ended) clipEl.currentTime = 0;
        clipEl.muted = !clipAudioEnabled;
        clipEl.play().catch(() => {});
      }

      // Draw initial frame synchronously so the stream starts cleanly
      drawFrame();
      startDrawLoop();

      const safeFps = Math.max(15, Math.min(60, targetFps));
      const canvasStream = canvas.captureStream(safeFps);
      const outputTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

      // Prepare Web Audio mixer for both mic and loaded clip
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

      let usedElementSourceFallback = false;
      let clipCaptureStream: MediaStream | null = null;

      if (AudioCtx) {
        const tempCtx = clipEl ? elementContextCache.get(clipEl) : undefined;
        const mixCtx = tempCtx && tempCtx.state !== 'closed' ? tempCtx : new AudioCtx();
        if (mixCtx.state === 'suspended') {
          await mixCtx.resume().catch(() => {});
        }
        audioCtxRef.current = mixCtx;

        const dest = mixCtx.createMediaStreamDestination();
        let hasAudioTrack = false;

        // 1) Microphone audio from camera stream
        if (cameraStream && cameraStream.getAudioTracks().length > 0) {
          const micSource = mixCtx.createMediaStreamSource(
            new MediaStream(cameraStream.getAudioTracks())
          );
          const micGain = mixCtx.createGain();
          micGain.gain.value = micEnabled ? Math.max(0, micVolume) : 0;
          micSource.connect(micGain);
          micGain.connect(dest);
          micGainRef.current = micGain;
          hasAudioTrack = true;
        }

        // 2) Loaded primary clip audio — prefer non-destructive captureStream() so Android/Chrome video clock NEVER freezes!
        if (clipEl && hasClip && (clipEl.currentSrc || clipEl.src)) {
          if (canCaptureEl) {
            try {
              const vidWithCapture = clipEl as HTMLVideoElement & {
                captureStream?: () => MediaStream;
                mozCaptureStream?: () => MediaStream;
              };
              clipCaptureStream = vidWithCapture.captureStream
                ? vidWithCapture.captureStream()
                : vidWithCapture.mozCaptureStream
                ? vidWithCapture.mozCaptureStream()
                : null;

              const clipAudioTracks = clipCaptureStream?.getAudioTracks() ?? [];
              if (clipAudioTracks.length > 0) {
                const clipSource = mixCtx.createMediaStreamSource(
                  new MediaStream(clipAudioTracks)
                );
                const clipGain = mixCtx.createGain();
                clipGain.gain.value = clipAudioEnabled
                  ? Math.max(0, clipVolume * primaryClipVolume)
                  : 0;
                clipSource.connect(clipGain);
                clipGain.connect(dest);
                clipGainRef.current = clipGain;
                hasAudioTrack = true;
              }
            } catch {
              clipCaptureStream = null;
            }
          } else {
            // Legacy fallback only for browsers without HTMLMediaElement.captureStream()
            const clipAudioCtxInfo = ensureClipAudioConnected(clipEl);
            if (clipAudioCtxInfo && clipAudioCtxInfo.ctx === mixCtx) {
              usedElementSourceFallback = true;
              const clipGain = mixCtx.createGain();
              clipGain.gain.value = clipAudioEnabled
                ? Math.max(0, clipVolume * primaryClipVolume)
                : 0;
              try {
                clipAudioCtxInfo.source.disconnect();
              } catch {
                // ignore
              }
              clipAudioCtxInfo.source.connect(clipGain);
              clipGain.connect(mixCtx.destination);
              clipGain.connect(dest);
              clipGainRef.current = clipGain;
              clipEl.muted = false;
              hasAudioTrack = true;
            }
          }
        }

        // 3) Extra floating video clips (slots 2..4) audio via captureStream()
        extraClipGainsRef.current = {};
        for (const slot of extraClips) {
          const extraVid = extraClipVideoElsRef.current[slot.id];
          if (!extraVid || (!extraVid.currentSrc && !extraVid.src)) continue;
          const cap = extraVid as HTMLVideoElement & {
            captureStream?: () => MediaStream;
            mozCaptureStream?: () => MediaStream;
          };
          const fn = cap.captureStream ?? cap.mozCaptureStream;
          if (typeof fn !== 'function') continue;
          try {
            const stream = fn.call(extraVid);
            const aTracks = stream?.getAudioTracks() ?? [];
            if (aTracks.length > 0) {
              const src = mixCtx.createMediaStreamSource(new MediaStream(aTracks));
              const gain = mixCtx.createGain();
              gain.gain.value =
                clipAudioEnabled && slot.audioEnabled ? Math.max(0, clipVolume * slot.volume) : 0;
              src.connect(gain);
              gain.connect(dest);
              extraClipGainsRef.current[slot.id] = { gain, slot };
              hasAudioTrack = true;
            }
          } catch {
            // Ignore cross-origin / unsupported capture errors per clip
          }
        }

        // 4) Fallback video audio when primary/extra camera slot is replaced by a video file
        const fallbackTargets: Array<{ el: HTMLVideoElement | null; live: MediaStream | null }> = [
          { el: cameraVideoRef.current, live: cameraStream },
          { el: extraCameraEnabled ? extraCameraVideoRef.current : null, live: extraCameraStream },
        ];
        for (const target of fallbackTargets) {
          if (target.live || !target.el || (!target.el.currentSrc && !target.el.src)) continue;
          const cap = target.el as HTMLVideoElement & {
            captureStream?: () => MediaStream;
            mozCaptureStream?: () => MediaStream;
          };
          const fn = cap.captureStream ?? cap.mozCaptureStream;
          if (typeof fn !== 'function') continue;
          try {
            const stream = fn.call(target.el);
            const aTracks = stream?.getAudioTracks() ?? [];
            if (aTracks.length > 0) {
              const src = mixCtx.createMediaStreamSource(new MediaStream(aTracks));
              const gain = mixCtx.createGain();
              gain.gain.value = clipAudioEnabled ? Math.max(0, clipVolume) : 0;
              src.connect(gain);
              gain.connect(dest);
              hasAudioTrack = true;
            }
          } catch {
            // Ignore unsupported capture errors
          }
        }

        if (hasAudioTrack) {
          dest.stream.getAudioTracks().forEach((t) => outputTracks.push(t));
        }
      }

      const finalStream = new MediaStream(outputTracks);
      const mimeSel = getBestSupportedMimeType();
      mimeSelectionRef.current = mimeSel;

      const options: MediaRecorderOptions = {
        videoBitsPerSecond: videoBitrate,
        audioBitsPerSecond: 128_000,
      };
      if (mimeSel.mimeType) {
        options.mimeType = mimeSel.mimeType;
      }

      const recorder = new MediaRecorder(finalStream, options);
      recorderRef.current = recorder;
      chunksRef.current = [];
      accumulatedMsRef.current = 0;
      setElapsedSec(0);

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        stopTimer();
        stopDrawLoop();
        const totalDuration =
          accumulatedMsRef.current + (startedAtRef.current ? performance.now() - startedAtRef.current : 0);
        startedAtRef.current = 0;

        if (usedElementSourceFallback) {
          // Reconnect legacy source cleanly to speakers so playback works after recording
          if (clipEl && clipGainRef.current && audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
            try {
              const source = elementSourceCache.get(clipEl);
              if (source) {
                source.disconnect();
                clipGainRef.current.disconnect();
                source.connect(audioCtxRef.current.destination);
              }
            } catch {
              // ignore
            }
          }
        } else {
          // Cleanly release temporary mixing AudioContext so mobile audio focus resets immediately
          if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
            audioCtxRef.current.close().catch(() => {});
          }
          audioCtxRef.current = null;
        }

        clipGainRef.current = null;
        extraClipGainsRef.current = {};
        micGainRef.current = null;
        clipCaptureStream = null;

        canvasStream.getTracks().forEach((t) => t.stop());

        const mimeType = recorder.mimeType || mimeSelectionRef.current.mimeType || 'video/webm';
        const isMp4 = mimeType.toLowerCase().includes('mp4');
        const ext = isMp4 ? 'mp4' : 'webm';
        const blob = new Blob(chunksRef.current, { type: mimeType });
        chunksRef.current = [];

        if (blob.size > 0) {
          const url = URL.createObjectURL(blob);
          const createdAt = new Date();
          onTakeCreated({
            id: `${createdAt.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
            url,
            blob,
            filename: buildRecordingFilename(ext, createdAt),
            mimeType,
            durationSec: Math.max(0.1, totalDuration / 1000),
            sizeBytes: blob.size,
            width: renderConfigRef.current.aspectPreset.width,
            height: renderConfigRef.current.aspectPreset.height,
            createdAt,
          });
        }

        setStatus('idle');
        setElapsedSec(0);
      };

      recorder.onerror = () => {
        stopTimer();
        stopDrawLoop();
        setStatus('idle');
        onRecordingError('เกิดข้อผิดพลาดระหว่างบันทึกวีดีโอ กรุณาลองใหม่อีกครั้ง');
      };

      recorder.start(1000);
      setStatus('recording');
      startTimer();

      // Auto-play the loaded clips AFTER AudioContext routing is ready so the video clock never stalls
      if (clipEl && hasClip && (clipEl.currentSrc || clipEl.src) && clipEl.paused) {
        if (clipEl.ended) {
          clipEl.currentTime = 0;
        }
        clipEl.play().catch(() => {});
      }
      extraClips.forEach((slot) => {
        const vid = extraClipVideoElsRef.current[slot.id];
        if (!vid || (!vid.currentSrc && !vid.src)) return;
        if (vid.ended) vid.currentTime = 0;
        vid.muted = !(clipAudioEnabled && slot.audioEnabled);
        if (vid.paused) vid.play().catch(() => {});
      });
    } catch {
      stopTimer();
      stopDrawLoop();
      setStatus('idle');
      onRecordingError('ไม่สามารถเริ่มบันทึกได้ในขณะนี้ กรุณาตรวจสอบสิทธิ์ไมโครโฟนหรือลองเปลี่ยนเบราว์เซอร์');
    }
  }, [
    aspectPreset.height,
    aspectPreset.width,
    cameraStream,
    clipAudioEnabled,
    clipVideoRef,
    clipVolume,
    drawFrame,
    ensureClipAudioConnected,
    extraCameraStream,
    extraClipVideoElsRef,
    extraClips,
    hasClip,
    micEnabled,
    micVolume,
    onRecordingError,
    onTakeCreated,
    primaryClipVolume,
    startDrawLoop,
    startTimer,
    status,
    stopDrawLoop,
    stopTimer,
    targetFps,
    videoBitrate,
  ]);

  const stopRecording = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === 'inactive') return;
    if (status === 'recording') {
      accumulatedMsRef.current += performance.now() - startedAtRef.current;
    }
    startedAtRef.current = 0;
    stopTimer();
    setStatus('finalizing');
    try {
      recorder.stop();
    } catch {
      setStatus('idle');
    }
    // Also pause all clips for a crisp stop
    if (clipVideoRef.current && !clipVideoRef.current.paused) {
      clipVideoRef.current.pause();
    }
    Object.values(extraClipVideoElsRef.current).forEach((vid) => {
      if (vid && !vid.paused) vid.pause();
    });
  }, [clipVideoRef, extraClipVideoElsRef, status, stopTimer]);

  const togglePauseRecording = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder) return;

    if (recorder.state === 'recording' && typeof recorder.pause === 'function') {
      accumulatedMsRef.current += performance.now() - startedAtRef.current;
      startedAtRef.current = 0;
      stopTimer();
      recorder.pause();
      setStatus('paused');
      if (clipVideoRef.current && !clipVideoRef.current.paused) {
        clipVideoRef.current.pause();
      }
      Object.values(extraClipVideoElsRef.current).forEach((vid) => {
        if (vid && !vid.paused) vid.pause();
      });
    } else if (recorder.state === 'paused' && typeof recorder.resume === 'function') {
      recorder.resume();
      setStatus('recording');
      startTimer();
      if (clipVideoRef.current && clipVideoRef.current.paused && !clipVideoRef.current.ended) {
        clipVideoRef.current.play().catch(() => {});
      }
      Object.values(extraClipVideoElsRef.current).forEach((vid) => {
        if (vid && vid.paused && !vid.ended) vid.play().catch(() => {});
      });
    }
  }, [clipVideoRef, extraClipVideoElsRef, startTimer, stopTimer]);

  useEffect(() => {
    return () => {
      stopTimer();
      stopDrawLoop();
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, [stopDrawLoop, stopTimer]);

  const canPause =
    typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.prototype.pause === 'function';

  return {
    status,
    elapsedSec,
    startRecording,
    stopRecording,
    togglePauseRecording,
    canPause,
  };
}
