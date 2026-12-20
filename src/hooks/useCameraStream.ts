import { useCallback, useEffect, useRef, useState } from 'react';
import type { CameraFacing, CameraStatus } from '../types/studio';

interface UseCameraStreamOptions {
  facing: CameraFacing;
  micEnabled: boolean;
  includeAudio?: boolean;
  excludeDeviceId?: string | null;
  preferDistinctDevice?: boolean;
  preferredWidth?: number;
  preferredHeight?: number;
  preferredFps?: number;
  onRequestPrimaryDowngrade?: () => Promise<void>;
}

interface UseCameraStreamResult {
  stream: MediaStream | null;
  status: CameraStatus;
  errorMessage: string | null;
  errorDetail: 'permission' | 'iframe' | 'not-found' | 'busy' | 'unsupported' | 'other' | null;
  hasAudioTrack: boolean;
  activeDeviceId: string | null;
  micLevel: number;
  hasMultipleCameras: boolean;
  startCamera: (overrideFacing?: CameraFacing) => Promise<void>;
  applyResolution: (width: number, height: number, maxFps: number) => Promise<void>;
  reduceBandwidth: () => Promise<void>;
  tryAutoStart: () => Promise<void>;
  stopCamera: () => void;
}

export function useCameraStream({
  facing,
  micEnabled,
  includeAudio = true,
  excludeDeviceId = null,
  preferDistinctDevice = false,
  preferredWidth = 1280,
  preferredHeight = 720,
  preferredFps = 30,
  onRequestPrimaryDowngrade,
}: UseCameraStreamOptions): UseCameraStreamResult {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [status, setStatus] = useState<CameraStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorDetail, setErrorDetail] = useState<UseCameraStreamResult['errorDetail']>(null);
  const [hasAudioTrack, setHasAudioTrack] = useState<boolean>(false);
  const [activeDeviceId, setActiveDeviceId] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState<number>(0);
  const [hasMultipleCameras, setHasMultipleCameras] = useState<boolean>(true);

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const mountedRef = useRef<boolean>(true);
  const requestIdRef = useRef<number>(0);

  const cleanupMeter = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    setMicLevel(0);
  }, []);

  const stopTracks = useCallback((target: MediaStream | null) => {
    if (!target) return;
    target.getTracks().forEach((track) => track.stop());
  }, []);

  const stopCamera = useCallback(() => {
    requestIdRef.current += 1;
    cleanupMeter();
    stopTracks(streamRef.current);
    streamRef.current = null;
    setStream(null);
    setHasAudioTrack(false);
    setActiveDeviceId(null);
    setStatus('idle');
    setErrorMessage(null);
    setErrorDetail(null);
  }, [cleanupMeter, stopTracks]);

  const applyResolution = useCallback(async (width: number, height: number, maxFps: number) => {
    const active = streamRef.current;
    if (!active) return;
    const videoTrack = active.getVideoTracks()[0];
    if (!videoTrack || typeof videoTrack.applyConstraints !== 'function') return;
    try {
      await videoTrack.applyConstraints({
        width: { ideal: width },
        height: { ideal: height },
        frameRate: { ideal: maxFps, max: maxFps },
      });
    } catch {
      try {
        await videoTrack.applyConstraints({
          width: { ideal: width },
          height: { ideal: height },
        });
      } catch {
        // Ignore if device refuses live constraint changes
      }
    }
  }, []);

  const reduceBandwidth = useCallback(async () => {
    await applyResolution(640, 480, 24);
  }, [applyResolution]);

  const startMeter = useCallback(
    (mediaStream: MediaStream) => {
      cleanupMeter();
      if (!includeAudio) return;
      const audioTracks = mediaStream.getAudioTracks();
      if (audioTracks.length === 0) return;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      try {
        const ctx = new AudioCtx();
        const source = ctx.createMediaStreamSource(mediaStream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.75;
        source.connect(analyser);

        audioCtxRef.current = ctx;
        analyserRef.current = analyser;

        const data = new Uint8Array(analyser.frequencyBinCount);
        let lastLevel = -1;
        let lastTick = 0;

        const tick = (now: number) => {
          if (!mountedRef.current || !analyserRef.current) return;
          if (now - lastTick >= 125) {
            lastTick = now;
            analyserRef.current.getByteFrequencyData(data);
            let sum = 0;
            for (let i = 0; i < data.length; i += 1) {
              sum += data[i];
            }
            const next = Math.min(1, Math.round((sum / data.length / 180) * 16) / 16);
            if (Math.abs(next - lastLevel) >= 0.06) {
              lastLevel = next;
              setMicLevel(next);
            }
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      } catch {
        // Level meter is non-critical
      }
    },
    [cleanupMeter, includeAudio]
  );

  const checkDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devices.filter((d) => d.kind === 'videoinput');
      if (mountedRef.current && videoInputs.length > 0) {
        setHasMultipleCameras(
          videoInputs.length > 1 || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
        );
      }
    } catch {
      // Keep default true on mobile/unknown
    }
  }, []);

  const getCandidateDeviceIds = useCallback(
    async (targetFacing: CameraFacing): Promise<string[]> => {
      if (!preferDistinctDevice || !navigator.mediaDevices?.enumerateDevices) return [];
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoInputs = devices.filter((d) => d.kind === 'videoinput');
        const others = videoInputs.filter((d) => !excludeDeviceId || d.deviceId !== excludeDeviceId);
        if (others.length === 0) return [];

        const primaryKeywords =
          targetFacing === 'environment'
            ? /back|rear|environment|facing back|camera2?\s*0\b|กล้องหลัง/i
            : /front|user|selfie|facing front|camera2?\s*1\b|กล้องหน้า/i;

        // Avoid ultrawide/macro/tele/depth aux cameras before the main rear lens
        const auxKeywords = /wide|ultra|macro|tele|depth|ir|tof/i;

        const scored = [...others].sort((a, b) => {
          const score = (label: string) => {
            let s = 0;
            if (primaryKeywords.test(label)) s += 10;
            if (auxKeywords.test(label)) s -= 3;
            return s;
          };
          return score(b.label) - score(a.label);
        });

        // Try up to 4 distinct devices
        return scored.slice(0, 4).map((d) => d.deviceId);
      } catch {
        return [];
      }
    },
    [excludeDeviceId, preferDistinctDevice]
  );

  const startCamera = useCallback(
    async (overrideFacing?: CameraFacing) => {
      const targetFacing = overrideFacing ?? facing;
      const myReqId = ++requestIdRef.current;

      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setStatus('error');
        setErrorDetail('unsupported');
        setErrorMessage('ต้องเปิดผ่าน HTTPS หรือเบราว์เซอร์ที่รองรับกล้อง');
        return;
      }

      setStatus('starting');
      setErrorMessage(null);
      setErrorDetail(null);

      // Stop old stream first so mobile devices release the lens before switching front/back
      cleanupMeter();
      stopTracks(streamRef.current);
      streamRef.current = null;
      setStream(null);
      setHasAudioTrack(false);
      setActiveDeviceId(null);

      const acquire = async (constraints: MediaStreamConstraints): Promise<MediaStream> => {
        return navigator.mediaDevices.getUserMedia(constraints);
      };

      const runAttempts = async (
        attempts: MediaStreamConstraints[]
      ): Promise<{ stream: MediaStream | null; error: unknown }> => {
        let lastErr: unknown = null;
        for (const constraints of attempts) {
          if (!mountedRef.current || myReqId !== requestIdRef.current) {
            return { stream: null, error: null };
          }
          try {
            const s = await acquire(constraints);
            return { stream: s, error: null };
          } catch (err) {
            lastErr = err;
            const domErr = err instanceof DOMException ? err : null;
            if (domErr?.name === 'NotAllowedError' || domErr?.name === 'PermissionDeniedError') {
              // Permission denied won't be fixed by switching video constraints (only audio-less retry matters)
              if (constraints.audio === false) {
                return { stream: null, error: err };
              }
            }
          }
        }
        return { stream: null, error: lastErr };
      };

      let acquiredStream: MediaStream | null = null;
      let lastError: unknown = null;

      if (preferDistinctDevice) {
        const candidateIds = await getCandidateDeviceIds(targetFacing);

        const buildDualAttempts = (w: number, h: number, fps: number): MediaStreamConstraints[] => {
          const list: MediaStreamConstraints[] = [];
          const videoDims: MediaTrackConstraints = {
            width: { ideal: w },
            height: { ideal: h },
            frameRate: { ideal: fps, max: fps },
          };

          for (const deviceId of candidateIds) {
            list.push({
              video: { ...videoDims, deviceId: { exact: deviceId } },
              audio: false,
            });
          }

          list.push(
            {
              video: { ...videoDims, facingMode: { exact: targetFacing } },
              audio: false,
            },
            {
              video: { ...videoDims, facingMode: { ideal: targetFacing } },
              audio: false,
            }
          );
          return list;
        };

        // Pass 1: Use configured light dual-camera resolution (capped at 640x480 @ 24fps)
        const dualW = Math.min(preferredWidth, 640);
        const dualH = Math.min(preferredHeight, 480);
        const dualFps = Math.min(preferredFps, 24);
        const pass1 = await runAttempts(buildDualAttempts(dualW, dualH, dualFps));
        acquiredStream = pass1.stream;
        lastError = pass1.error;

        // Pass 2: If blocked/busy, ask primary camera to drop bandwidth and retry ultra-light (320x240 @ 15fps / 640x480 @ 20fps)
        if (!acquiredStream && mountedRef.current && myReqId === requestIdRef.current) {
          const domErr = lastError instanceof DOMException ? lastError : null;
          if (domErr?.name !== 'NotAllowedError' && domErr?.name !== 'PermissionDeniedError') {
            if (onRequestPrimaryDowngrade) {
              await onRequestPrimaryDowngrade();
              await new Promise((resolve) => window.setTimeout(resolve, 200));
            }
            const pass2 = await runAttempts([
              ...buildDualAttempts(640, 480, 20),
              ...buildDualAttempts(320, 240, 15),
            ]);
            acquiredStream = pass2.stream;
            lastError = pass2.error;
          }
        }
      } else {
        const videoBase: MediaTrackConstraints = {
          width: { ideal: preferredWidth },
          height: { ideal: preferredHeight },
          frameRate: { ideal: preferredFps, max: preferredFps },
        };

        const attempts: MediaStreamConstraints[] = [];
        if (includeAudio) {
          attempts.push(
            {
              video: { ...videoBase, facingMode: { exact: targetFacing } },
              audio: {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              },
            },
            {
              video: { ...videoBase, facingMode: { ideal: targetFacing } },
              audio: {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              },
            }
          );
        }
        attempts.push(
          { video: { ...videoBase, facingMode: { exact: targetFacing } }, audio: false },
          { video: { facingMode: { ideal: targetFacing } }, audio: false },
          { video: true, audio: false }
        );

        const res = await runAttempts(attempts);
        acquiredStream = res.stream;
        lastError = res.error;
      }

      if (!mountedRef.current || myReqId !== requestIdRef.current) {
        if (acquiredStream) stopTracks(acquiredStream);
        return;
      }

      if (acquiredStream) {
        const videoTrack = acquiredStream.getVideoTracks()[0];
        const settingsDeviceId = videoTrack?.getSettings?.().deviceId ?? null;
        const audioTracks = acquiredStream.getAudioTracks();
        audioTracks.forEach((track) => {
          track.enabled = micEnabled;
        });

        streamRef.current = acquiredStream;
        setStream(acquiredStream);
        setActiveDeviceId(settingsDeviceId);
        setHasAudioTrack(audioTracks.length > 0);
        setStatus('active');
        setErrorMessage(null);
        setErrorDetail(null);
        startMeter(acquiredStream);
        checkDevices();
        return;
      }

      const name = lastError instanceof DOMException ? lastError.name : '';
      const inIframe = (() => {
        try {
          return window.self !== window.top;
        } catch {
          return true;
        }
      })();

      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        if (inIframe) {
          setErrorDetail('iframe');
          setErrorMessage('หน้าต่างนี้ยังไม่เปิดสิทธิ์กล้อง กดอนุญาตใน Chrome หรือใช้ปุ่มถ่ายจากกล้องมือถือ');
        } else {
          setErrorDetail('permission');
          setErrorMessage('สิทธิ์กล้องถูกปิดอยู่ กดไอคอนหน้าแถบ URL → สิทธิ์ → กล้อง แล้วอนุญาต');
        }
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setErrorDetail('not-found');
        setErrorMessage(
          preferDistinctDevice ? 'ไม่พบกล้องเสริมบนอุปกรณ์นี้' : 'ไม่พบกล้องบนอุปกรณ์นี้'
        );
      } else if (name === 'NotReadableError' || name === 'TrackStartError') {
        setErrorDetail('busy');
        setErrorMessage(
          preferDistinctDevice
            ? 'มือถือรุ่นนี้เปิดกล้องหน้า+หลังพร้อมกันในเว็บไม่ได้ ถ่ายหรือโหลดคลิปกล้องหลังใส่หน้าต่างนี้แทนได้เลย'
            : 'กล้องถูกแอปอื่นใช้งานอยู่ ปิดแอปนั้นแล้วลองใหม่'
        );
      } else {
        setErrorDetail('other');
        setErrorMessage(
          preferDistinctDevice
            ? 'เครื่องนี้ไม่รองรับเปิดกล้องพร้อมกัน ถ่ายหรือโหลดคลิปกล้องหลังใส่หน้าต่างนี้แทนได้เลย'
            : 'เปิดกล้องไม่สำเร็จ ลองกดอนุญาตหรือใช้กล้องมือถือ'
        );
      }
      setStatus('error');
    },
    [
      checkDevices,
      cleanupMeter,
      facing,
      getCandidateDeviceIds,
      includeAudio,
      micEnabled,
      onRequestPrimaryDowngrade,
      preferDistinctDevice,
      preferredFps,
      preferredHeight,
      preferredWidth,
      startMeter,
      stopTracks,
    ]
  );

  // Auto-start silently on load only when permission is already granted
  const tryAutoStart = useCallback(async () => {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) return;
    if (navigator.permissions?.query) {
      try {
        const perm = await navigator.permissions.query({ name: 'camera' as PermissionName });
        if (perm.state === 'granted' && mountedRef.current) {
          await startCamera(facing);
        }
      } catch {
        // Permissions API unsupported (e.g. Safari)
      }
    }
  }, [facing, startCamera]);

  // Apply mic toggle live without restarting the camera stream
  useEffect(() => {
    if (!streamRef.current) return;
    streamRef.current.getAudioTracks().forEach((track) => {
      track.enabled = micEnabled;
    });
  }, [micEnabled]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestIdRef.current += 1;
      cleanupMeter();
      stopTracks(streamRef.current);
      streamRef.current = null;
    };
  }, [cleanupMeter, stopTracks]);

  return {
    stream,
    status,
    errorMessage,
    errorDetail,
    hasAudioTrack,
    activeDeviceId,
    micLevel: micEnabled ? micLevel : 0,
    hasMultipleCameras,
    startCamera,
    applyResolution,
    reduceBandwidth,
    tryAutoStart,
    stopCamera,
  };
}
