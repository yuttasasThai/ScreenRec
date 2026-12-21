import {
  Mic,
  MicOff,
  Minus,
  Plus,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

export interface AudioMixerClipItem {
  id: string;
  label: string;
  name: string;
  enabled: boolean;
  volume: number; // 0..1
  onToggle: () => void;
  onVolumeChange: (val: number) => void;
}

interface AudioMixerModalProps {
  isOpen: boolean;
  micEnabled: boolean;
  micVolume: number; // 0..2 (0%..200%)
  micLevel: number; // 0..1
  cameraSpeakerVolume: number; // 0..1 (0%..100%)
  clipAudioEnabled: boolean;
  clipSpeakerVolume: number; // 0..1 (0%..100%)
  clipRecordVolume: number; // 0..1.5 (0%..150%)
  clipItems?: AudioMixerClipItem[];
  hasLiveCameraAudio: boolean;
  hasFallbackCameraVideo: boolean;
  onToggleMic: () => void;
  onMicVolumeChange: (val: number) => void;
  onCameraSpeakerVolumeChange: (val: number) => void;
  onToggleClipAudio: () => void;
  onClipSpeakerVolumeChange: (val: number) => void;
  onClipRecordVolumeChange: (val: number) => void;
  onClose: () => void;
}

interface VolumeRowProps {
  icon: React.ReactNode;
  label: string;
  sublabel: string;
  valuePct: number;
  minPct?: number;
  maxPct: number;
  stepPct?: number;
  muted?: boolean;
  onToggleMute?: () => void;
  onChangePct: (pct: number) => void;
  accentClass?: string;
  extra?: React.ReactNode;
}

function VolumeRow({
  icon,
  label,
  sublabel,
  valuePct,
  minPct = 0,
  maxPct,
  stepPct = 5,
  muted = false,
  onToggleMute,
  onChangePct,
  accentClass = 'accent-[#ef4444]',
  extra,
}: VolumeRowProps) {
  const effectivePct = muted ? 0 : Math.round(valuePct);

  return (
    <div className="p-3.5 rounded-xl bg-[#0e0e13] border border-[#24242f] space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {onToggleMute ? (
            <button
              type="button"
              onClick={onToggleMute}
              className={`min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border transition-colors shrink-0 ${
                muted || effectivePct === 0
                  ? 'bg-[#2a1719] border-[#5c2529] text-[#f87171]'
                  : 'bg-[#1b1b24] border-[#2e2e3d] text-[#f4f4f6] hover:bg-[#252532]'
              }`}
              title={muted ? `เปิด${label}` : `ปิด${label}`}
              aria-label={muted ? `เปิด${label}` : `ปิด${label}`}
            >
              {icon}
            </button>
          ) : (
            <div
              className={`min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border shrink-0 ${
                effectivePct === 0
                  ? 'bg-[#1b1b22] border-[#2b2b36] text-[#8e8e9c]'
                  : 'bg-[#1b1b24] border-[#2e2e3d] text-[#f4f4f6]'
              }`}
            >
              {icon}
            </div>
          )}
          <div className="min-w-0">
            <div className="text-sm font-medium text-[#f4f4f6] truncate">{label}</div>
            <div className="text-[11px] text-[#9898a3] truncate">{sublabel}</div>
          </div>
        </div>

        <span className="font-mono text-sm font-semibold tabular-nums text-white shrink-0 w-12 text-right">
          {effectivePct}%
        </span>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onChangePct(Math.max(minPct, effectivePct - stepPct))}
          className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg bg-[#1a1a22] hover:bg-[#252530] border border-[#2c2c38] text-[#e4e4ea] shrink-0"
          aria-label={`ลด${label}`}
        >
          <Minus className="w-3.5 h-3.5" />
        </button>

        <input
          type="range"
          min={minPct}
          max={maxPct}
          step={1}
          value={effectivePct}
          onChange={(e) => onChangePct(Number(e.target.value))}
          aria-label={label}
          className={`flex-1 h-2 rounded-lg bg-[#252532] cursor-pointer ${accentClass}`}
        />

        <button
          type="button"
          onClick={() => onChangePct(Math.min(maxPct, effectivePct + stepPct))}
          className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg bg-[#1a1a22] hover:bg-[#252530] border border-[#2c2c38] text-[#e4e4ea] shrink-0"
          aria-label={`เพิ่ม${label}`}
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      {extra}
    </div>
  );
}

export function AudioMixerModal({
  isOpen,
  micEnabled,
  micVolume,
  micLevel,
  cameraSpeakerVolume,
  clipAudioEnabled,
  clipSpeakerVolume,
  clipRecordVolume,
  clipItems = [],
  hasLiveCameraAudio,
  hasFallbackCameraVideo,
  onToggleMic,
  onMicVolumeChange,
  onCameraSpeakerVolumeChange,
  onToggleClipAudio,
  onClipSpeakerVolumeChange,
  onClipRecordVolumeChange,
  onClose,
}: AudioMixerModalProps) {
  if (!isOpen) return null;

  const micPct = Math.round(micVolume * 100);
  const camSpeakerPct = Math.round(cameraSpeakerVolume * 100);
  const clipSpeakerPct = Math.round(clipSpeakerVolume * 100);
  const clipRecordPct = Math.round(clipRecordVolume * 100);
  const visualMicLevel = micEnabled ? Math.min(1, micLevel * micVolume) : 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="ตั้งค่าเสียงไมค์และลำโพง"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md max-h-[90dvh] bg-[#141419] border border-[#282832] rounded-2xl overflow-hidden shadow-2xl flex flex-col">
        <header className="shrink-0 px-5 py-4 border-b border-[#24242e] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#1e1e28] border border-[#2d2d3b] flex items-center justify-center text-[#f4f4f6] shrink-0">
              <Volume2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-[#f4f4f6] truncate">
                ปรับระดับเสียงไมค์ &amp; ลำโพง
              </h2>
              <p className="text-[11px] text-[#9898a3] truncate">
                ปรับได้สดๆ ทั้งขณะเล่นและขณะบันทึก
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#9898a3] hover:text-white hover:bg-[#22222b] transition-colors shrink-0"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
          {/* 1. Microphone Recording Volume */}
          <VolumeRow
            icon={micEnabled && micPct > 0 ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
            label="เสียงไมค์ของกล้อง"
            sublabel="เพิ่ม/ลดความดังเสียงพูดที่บันทึกลงคลิป (สูงสุด 200%)"
            valuePct={micPct}
            maxPct={200}
            stepPct={10}
            muted={!micEnabled}
            onToggleMute={onToggleMic}
            onChangePct={(pct) => {
              if (!micEnabled && pct > 0) onToggleMic();
              onMicVolumeChange(pct / 100);
            }}
            accentClass="accent-[#22c55e]"
            extra={
              <div className="space-y-1">
                <div className="h-1.5 w-full rounded-full bg-[#1e1e28] overflow-hidden">
                  <div
                    className={`h-full transition-all duration-75 ${
                      visualMicLevel > 0.85 ? 'bg-[#ef4444]' : 'bg-[#22c55e]'
                    }`}
                    style={{ width: `${Math.round(visualMicLevel * 100)}%` }}
                  />
                </div>
                {!hasLiveCameraAudio && (
                  <p className="text-[10px] text-[#9898a3]">
                    เปิดกล้องเพื่อทดสอบระดับเสียงไมค์สด
                  </p>
                )}
              </div>
            }
          />

          {/* 2. Camera Speaker / Monitor Volume */}
          <VolumeRow
            icon={camSpeakerPct > 0 ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            label="เสียงลำโพงของกล้อง"
            sublabel={
              hasFallbackCameraVideo
                ? 'ความดังเสียงลำโพงของคลิปที่ถ่ายจากกล้อง'
                : 'ฟังเสียงไมค์/กล้องออกลำโพงหรือหูฟังแบบสด'
            }
            valuePct={camSpeakerPct}
            maxPct={100}
            stepPct={5}
            onToggleMute={() => onCameraSpeakerVolumeChange(camSpeakerPct > 0 ? 0 : 0.6)}
            onChangePct={(pct) => onCameraSpeakerVolumeChange(pct / 100)}
            accentClass="accent-[#f59e0b]"
            extra={
              camSpeakerPct > 0 && !hasFallbackCameraVideo ? (
                <p className="text-[10px] text-[#fcd34d]">
                  แนะนำใส่หูฟังเมื่อเปิดลำโพงกล้องสด เพื่อป้องกันเสียงหอน
                </p>
              ) : null
            }
          />

          {/* 3. Video Clip Speaker Volume */}
          <VolumeRow
            icon={
              clipAudioEnabled && clipSpeakerPct > 0 ? (
                <Volume2 className="w-4 h-4" />
              ) : (
                <VolumeX className="w-4 h-4" />
              )
            }
            label="เสียงลำโพงวีดีโอ"
            sublabel="เพิ่ม/ลดเสียงคลิปวีดีโอที่ออกทางลำโพงเครื่อง"
            valuePct={clipSpeakerPct}
            maxPct={100}
            stepPct={5}
            muted={!clipAudioEnabled}
            onToggleMute={onToggleClipAudio}
            onChangePct={(pct) => {
              if (!clipAudioEnabled && pct > 0) onToggleClipAudio();
              onClipSpeakerVolumeChange(pct / 100);
            }}
            accentClass="accent-[#38bdf8]"
          />

          {/* 4. Video Clip Recording Volume */}
          <VolumeRow
            icon={
              clipAudioEnabled && clipRecordPct > 0 ? (
                <Volume2 className="w-4 h-4" />
              ) : (
                <VolumeX className="w-4 h-4" />
              )
            }
            label="เสียงวีดีโอที่บันทึกลงคลิป"
            sublabel="ปรับบาลานซ์เสียงคลิปเทียบกับเสียงพูดตอนบันทึก"
            valuePct={clipRecordPct}
            maxPct={150}
            stepPct={10}
            muted={!clipAudioEnabled}
            onToggleMute={onToggleClipAudio}
            onChangePct={(pct) => {
              if (!clipAudioEnabled && pct > 0) onToggleClipAudio();
              onClipRecordVolumeChange(pct / 100);
            }}
            accentClass="accent-[#ef4444]"
            extra={
              clipSpeakerPct === 0 && clipRecordPct > 0 ? (
                <p className="text-[10px] text-[#9898a3]">
                  หมายเหตุ: บนมือถือบางรุ่นหากลดเสียงลำโพงวีดีโอเหลือ 0% อาจทำให้เสียงที่บันทึกเบาลงด้วย
                </p>
              ) : null
            }
          />

          {/* 5. Individual speaker volume sliders per loaded video (up to 4) */}
          {clipItems.length > 0 && (
            <div className="pt-2 space-y-2.5 border-t border-[#24242f]">
              <p className="text-xs font-medium text-[#c4c4d0]">
                เสียงลำโพงแยกตามวีดีโอ ({clipItems.length}/4 ไฟล์)
              </p>
              {clipItems.map((item) => {
                const itemPct = Math.round(item.volume * 100);
                const isItemActive = clipAudioEnabled && item.enabled && itemPct > 0;
                return (
                  <VolumeRow
                    key={item.id}
                    icon={isItemActive ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                    label={`ลำโพง${item.label}`}
                    sublabel={item.name}
                    valuePct={itemPct}
                    maxPct={100}
                    stepPct={5}
                    muted={!clipAudioEnabled || !item.enabled}
                    onToggleMute={() => {
                      if (!clipAudioEnabled) onToggleClipAudio();
                      else item.onToggle();
                    }}
                    onChangePct={(pct) => {
                      if (!clipAudioEnabled && pct > 0) onToggleClipAudio();
                      if (!item.enabled && pct > 0) item.onToggle();
                      item.onVolumeChange(pct / 100);
                    }}
                    accentClass="accent-[#38bdf8]"
                  />
                );
              })}
            </div>
          )}
        </div>

        {/* Quick presets footer */}
        <footer className="shrink-0 px-4 sm:px-5 py-3 border-t border-[#24242e] bg-[#111116] flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => {
                onMicVolumeChange(1.2);
                onCameraSpeakerVolumeChange(0);
                onClipSpeakerVolumeChange(0.6);
                onClipRecordVolumeChange(0.7);
              }}
              className="min-h-[34px] px-2.5 rounded-lg bg-[#1d281f] hover:bg-[#253628] border border-[#2f5235] text-[#86efac] text-[11px] font-medium whitespace-nowrap"
            >
              เน้นเสียงพูด (แนะนำ)
            </button>
            <button
              type="button"
              onClick={() => {
                onMicVolumeChange(0);
                onCameraSpeakerVolumeChange(0);
                onClipSpeakerVolumeChange(0);
                onClipRecordVolumeChange(0);
              }}
              className="min-h-[34px] px-2.5 rounded-lg bg-[#2a1719] hover:bg-[#361c1f] border border-[#522327] text-[#fca5a5] text-[11px] font-medium whitespace-nowrap"
            >
              เงียบทั้งหมด
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              onMicVolumeChange(1);
              onCameraSpeakerVolumeChange(0);
              onClipSpeakerVolumeChange(1);
              onClipRecordVolumeChange(1);
            }}
            className="min-h-[34px] px-2.5 inline-flex items-center gap-1 rounded-lg bg-[#1b1b24] hover:bg-[#252532] border border-[#2f2f3d] text-[#e4e4ea] text-[11px] font-medium whitespace-nowrap"
          >
            <RotateCcw className="w-3 h-3" />
            <span>รีเซ็ต</span>
          </button>
        </footer>
      </div>
    </div>
  );
}
