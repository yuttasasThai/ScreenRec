export const MAX_RECORDING_SECONDS = 90;

export type CameraFacing = 'user' | 'environment';

export type FitMode = 'cover' | 'contain';

export type AspectPresetId = '16:9' | '1:1' | '9:16';

export type ClipSide = 'left' | 'right';

export type CameraResId = '360p' | '480p' | '720p' | '1080p';

export type VideoResId = '480p' | '720p' | '1080p';

export type RecordingFps = 24 | 30;

export interface CameraResPreset {
  id: CameraResId;
  label: string;
  width: number;
  height: number;
  maxFps: number;
  hint: string;
}

export const CAMERA_RES_PRESETS: Record<CameraResId, CameraResPreset> = {
  '360p': {
    id: '360p',
    label: '360p',
    width: 640,
    height: 360,
    maxFps: 24,
    hint: 'เบาเครื่องสุด เหมาะกับเครื่องที่ค้างง่ายหรือเปิด 2 กล้อง',
  },
  '480p': {
    id: '480p',
    label: '480p',
    width: 854,
    height: 480,
    maxFps: 24,
    hint: 'สมดุลและลื่นไหล แนะนำสำหรับมือถือ',
  },
  '720p': {
    id: '720p',
    label: '720p',
    width: 1280,
    height: 720,
    maxFps: 30,
    hint: 'คมชัดมาตรฐาน',
  },
  '1080p': {
    id: '1080p',
    label: '1080p',
    width: 1920,
    height: 1080,
    maxFps: 30,
    hint: 'คมชัดสูงสุด (ใช้ทรัพยากรเครื่องมาก)',
  },
};

export interface VideoResPreset {
  id: VideoResId;
  label: string;
  bitrate: number;
  bitrateLabel: string;
  hint: string;
  dimensions: Record<AspectPresetId, { width: number; height: number }>;
}

export const VIDEO_RES_PRESETS: Record<VideoResId, VideoResPreset> = {
  '480p': {
    id: '480p',
    label: '480p',
    bitrate: 1_200_000,
    bitrateLabel: '1.2 Mbps',
    hint: 'เบาเครื่อง ไม่ค้าง ไฟล์เล็ก',
    dimensions: {
      '16:9': { width: 854, height: 480 },
      '1:1': { width: 640, height: 640 },
      '9:16': { width: 480, height: 854 },
    },
  },
  '720p': {
    id: '720p',
    label: '720p',
    bitrate: 2_500_000,
    bitrateLabel: '2.5 Mbps',
    hint: 'ชัดกำลังดี เหมาะกับลงโซเชียล',
    dimensions: {
      '16:9': { width: 1280, height: 720 },
      '1:1': { width: 720, height: 720 },
      '9:16': { width: 720, height: 1280 },
    },
  },
  '1080p': {
    id: '1080p',
    label: '1080p',
    bitrate: 4_000_000,
    bitrateLabel: '4.0 Mbps',
    hint: 'คมชัดสูงสุด (แนะนำสำหรับคอมพิวเตอร์)',
    dimensions: {
      '16:9': { width: 1920, height: 1080 },
      '1:1': { width: 1080, height: 1080 },
      '9:16': { width: 1080, height: 1920 },
    },
  },
};

export interface AspectPreset {
  id: AspectPresetId;
  label: string;
  width: number;
  height: number;
  aspectClass: string;
}

export const ASPECT_PRESETS: Record<AspectPresetId, AspectPreset> = {
  '16:9': {
    id: '16:9',
    label: '16:9',
    width: 1280,
    height: 720,
    aspectClass: 'aspect-video',
  },
  '1:1': {
    id: '1:1',
    label: '1:1',
    width: 1080,
    height: 1080,
    aspectClass: 'aspect-square',
  },
  '9:16': {
    id: '9:16',
    label: '9:16',
    width: 720,
    height: 1280,
    aspectClass: 'aspect-[9/16]',
  },
};

export interface RecordedTake {
  id: string;
  url: string;
  blob: Blob;
  filename: string;
  mimeType: string;
  durationSec: number;
  sizeBytes: number;
  width: number;
  height: number;
  createdAt: Date;
}

export type CameraStatus = 'idle' | 'starting' | 'active' | 'error';

export type RecorderStatus = 'idle' | 'recording' | 'paused' | 'finalizing';

export type PrimaryCameraMode = 'split' | 'float';

export interface PipRect {
  /** Normalized 0..1 relative to stage width */
  x: number;
  /** Normalized 0..1 relative to stage height */
  y: number;
  /** Normalized width relative to stage width */
  w: number;
  /** Normalized height relative to stage height */
  h: number;
}
