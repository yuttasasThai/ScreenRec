import { useCallback, useEffect, useRef, useState } from 'react';
import { MAX_RECORDING_SECONDS, type RecordedTake, type RecorderStatus } from '../types/studio';
import { buildRecordingFilename, getBestSupportedMimeType } from '../utils/media';

interface UseScreenRecorderOptions {
  cameraStream: MediaStream | null;
  micEnabled: boolean;
  targetFps?: number;
  videoBitrate?: number;
  onBeforeRecordStart: () => void;
  onRecordStop: () => void;
  onTakeCreated: (take: RecordedTake) => void;
  onRecordingError: (message: string) => void;
  onUnsupported: () => void;
}

interface UseScreenRecorderResult {
  status: RecorderStatus;
  elapsedSec: number;
  isSupported: boolean;
  startScreenRecording: () => Promise<void>;
  stopScreenRecording: () => void;
}

export function useScreenRecorder({
  cameraStream,
  micEnabled,
  targetFps = 30,
  videoBitrate = 2_500_000,
  onBeforeRecordStart,
  onRecordStop,
  onTakeCreated,
  onRecordingError,
  onUnsupported,
}: UseScreenRecorderOptions): UseScreenRecorderResult {
  const [status, setStatus] = useState<RecorderStatus>('idle');
  const [elapsedSec, setElapsedSec] = useState<number>(0);

  const displayStreamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const isSupported =
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getDisplayMedia === 'function' &&
    typeof MediaRecorder !== 'undefined';

  const stopTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const cleanupStreams = useCallback(() => {
    if (displayStreamRef.current) {
      displayStreamRef.current.getTracks().forEach((t) => t.stop());
      displayStreamRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }, []);

  const stopScreenRecording = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === 'inactive') {
      cleanupStreams();
      stopTimer();
      setStatus('idle');
      setElapsedSec(0);
      return;
    }
    stopTimer();
    setStatus('finalizing');
    try {
      recorder.stop();
    } catch {
      cleanupStreams();
      setStatus('idle');
    }
    onRecordStop();
  }, [cleanupStreams, onRecordStop, stopTimer]);

  const startScreenRecording = useCallback(async () => {
    if (status !== 'idle') return;

    if (!isSupported) {
      onUnsupported();
      return;
    }

    try {
      const safeFps = Math.max(15, Math.min(60, targetFps));
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          frameRate: { ideal: safeFps, max: safeFps },
        },
        audio: true,
      });

      displayStreamRef.current = displayStream;

      const videoTrack = displayStream.getVideoTracks()[0];
      if (!videoTrack) {
        cleanupStreams();
        onRecordingError('ไม่พบสัญญาณภาพจากหน้าจอที่เลือก กรุณาลองใหม่อีกครั้ง');
        return;
      }

      const settings = videoTrack.getSettings?.() ?? {};
      const width = typeof settings.width === 'number' && settings.width > 0 ? settings.width : 1280;
      const height =
        typeof settings.height === 'number' && settings.height > 0 ? settings.height : 720;

      const outputTracks: MediaStreamTrack[] = [videoTrack];

      // Mix screen/tab audio + microphone audio (if available & enabled)
      const screenAudioTracks = displayStream.getAudioTracks();
      const micAudioTracks =
        micEnabled && cameraStream ? cameraStream.getAudioTracks() : [];

      if (screenAudioTracks.length > 0 && micAudioTracks.length > 0) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          if (ctx.state === 'suspended') {
            await ctx.resume().catch(() => {});
          }
          const dest = ctx.createMediaStreamDestination();

          const screenSrc = ctx.createMediaStreamSource(new MediaStream(screenAudioTracks));
          screenSrc.connect(dest);

          const micSrc = ctx.createMediaStreamSource(new MediaStream(micAudioTracks));
          micSrc.connect(dest);

          audioCtxRef.current = ctx;
          dest.stream.getAudioTracks().forEach((t) => outputTracks.push(t));
        } else {
          outputTracks.push(screenAudioTracks[0]);
        }
      } else if (screenAudioTracks.length > 0) {
        outputTracks.push(screenAudioTracks[0]);
      } else if (micAudioTracks.length > 0) {
        outputTracks.push(micAudioTracks[0]);
      }

      const finalStream = new MediaStream(outputTracks);
      const mimeSel = getBestSupportedMimeType();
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
      setElapsedSec(0);

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        stopTimer();
        const durationSec = startedAtRef.current
          ? Math.max(0.1, (performance.now() - startedAtRef.current) / 1000)
          : 0.1;
        startedAtRef.current = 0;

        cleanupStreams();

        const mimeType = recorder.mimeType || mimeSel.mimeType || 'video/webm';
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
            filename: buildRecordingFilename(ext, createdAt).replace('views-rec-', 'views-screen-'),
            mimeType,
            durationSec,
            sizeBytes: blob.size,
            width,
            height,
            createdAt,
          });
        }

        setStatus('idle');
        setElapsedSec(0);
      };

      recorder.onerror = () => {
        stopTimer();
        cleanupStreams();
        setStatus('idle');
        onRecordingError('เกิดข้อผิดพลาดระหว่างบันทึกหน้าจอ กรุณาลองใหม่อีกครั้ง');
      };

      // If user clicks browser's native "Stop sharing" button, finalize cleanly
      videoTrack.onended = () => {
        stopScreenRecording();
      };

      recorder.start(1000);
      startedAtRef.current = performance.now();
      setStatus('recording');
      setElapsedSec(0);

      let lastWholeSec = 0;
      timerRef.current = window.setInterval(() => {
        const elapsedMs = performance.now() - startedAtRef.current;
        if (elapsedMs >= MAX_RECORDING_SECONDS * 1000) {
          setElapsedSec(MAX_RECORDING_SECONDS);
          stopScreenRecording();
          return;
        }
        const wholeSec = Math.floor(elapsedMs / 1000);
        if (wholeSec !== lastWholeSec) {
          lastWholeSec = wholeSec;
          setElapsedSec(wholeSec);
        }
      }, 200);

      // Immediately start playing all inserted videos in sync with screen recording
      onBeforeRecordStart();
    } catch (err) {
      cleanupStreams();
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'AbortError') {
        // Check if blocked by browser/iframe policy vs user cancel
        const inIframe = (() => {
          try {
            return window.self !== window.top;
          } catch {
            return true;
          }
        })();
        if (inIframe) {
          onUnsupported();
        }
        return;
      }
      if (name === 'NotSupportedError' || name === 'TypeError') {
        onUnsupported();
        return;
      }
      onRecordingError('ไม่สามารถเริ่มบันทึกหน้าจอได้ในขณะนี้');
    }
  }, [
    cameraStream,
    cleanupStreams,
    isSupported,
    micEnabled,
    onBeforeRecordStart,
    onRecordingError,
    onTakeCreated,
    onUnsupported,
    status,
    stopScreenRecording,
    stopTimer,
    targetFps,
    videoBitrate,
  ]);

  useEffect(() => {
    return () => {
      stopTimer();
      cleanupStreams();
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, [cleanupStreams, stopTimer]);

  return {
    status,
    elapsedSec,
    isSupported,
    startScreenRecording,
    stopScreenRecording,
  };
}
