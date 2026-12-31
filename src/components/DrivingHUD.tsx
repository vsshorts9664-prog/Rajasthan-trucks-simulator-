import React, { useCallback, useRef, useState } from 'react';
import {
  Camera,
  Fuel,
  Lightbulb,
  Map as MapIcon,
  Mic,
  MicOff,
  Pause,
  Radio,
  Users,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import { DISTRICT_BY_ID } from '../data/rajasthanMap';
import { CARGO_BY_ID } from '../data/trucksAndCargo';
import type { ActiveRadioCallout, ConvoyMember } from '../convoy/types';
import type {
  DrivingInputState,
  DrivingTelemetry,
  MissionJob,
  NearbyZoneType,
  TransmissionMode,
} from '../game/types';

interface DrivingHUDProps {
  job: MissionJob;
  telemetry: DrivingTelemetry;
  money: number;
  transmission: TransmissionMode;
  muted: boolean;
  zonePrompt: { zone: NearbyZoneType; label: string };
  convoyMembers?: ConvoyMember[];
  voiceJoined?: boolean;
  voiceMuted?: boolean;
  pttActive?: boolean;
  radioCallout?: ActiveRadioCallout | null;
  onTouchInput: (partial: Partial<DrivingInputState>) => void;
  onShiftGear: (val: number | 'R' | 'N' | 'D') => void;
  onCycleCamera: () => void;
  onToggleHeadlights: () => void;
  onToggleMute: () => void;
  onOpenMap: () => void;
  onOpenConvoy: () => void;
  onPushToTalk: (active: boolean) => void;
  onToggleVoiceMute: () => void;
  onPause: () => void;
  onZoneAction: (zone: NearbyZoneType) => void;
}

export const DrivingHUD: React.FC<DrivingHUDProps> = ({
  job,
  telemetry,
  money,
  transmission,
  muted,
  zonePrompt,
  convoyMembers = [],
  voiceJoined = false,
  voiceMuted = false,
  pttActive = false,
  radioCallout = null,
  onTouchInput,
  onShiftGear,
  onCycleCamera,
  onToggleHeadlights,
  onToggleMute,
  onOpenMap,
  onOpenConvoy,
  onPushToTalk,
  onToggleVoiceMute,
  onPause,
  onZoneAction,
}) => {
  const dest = DISTRICT_BY_ID[job.toDistrictId];
  const cargo = CARGO_BY_ID[job.cargoId];
  const fuelPct = Math.round((telemetry.fuelL / Math.max(1, telemetry.fuelCapacityL)) * 100);
  const timeLeft = Math.max(0, job.timeLimitSec - telemetry.elapsedSec);
  const mins = Math.floor(timeLeft / 60);
  const secs = timeLeft % 60;

  // Interactive rotary touch steering wheel
  const [wheelAngle, setWheelAngle] = useState(0);
  const dragRef = useRef<{ active: boolean; pointerId: number; startX: number }>({
    active: false,
    pointerId: -1,
    startX: 0,
  });

  const handleWheelDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { active: true, pointerId: e.pointerId, startX: e.clientX };
  }, []);

  const handleWheelMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
      const dx = e.clientX - dragRef.current.startX;
      const steer = Math.max(-1, Math.min(1, dx / 70));
      setWheelAngle(steer * 85);
      onTouchInput({ steer });
    },
    [onTouchInput]
  );

  const handleWheelUp = useCallback(() => {
    dragRef.current.active = false;
    setWheelAngle(0);
    onTouchInput({ steer: 0 });
  }, [onTouchInput]);

  // SVG Speedometer arc math (0..160 km/h)
  const speedRatio = Math.min(1, telemetry.speedKmh / 160);
  const arcLen = 126;
  const strokeOffset = arcLen - speedRatio * arcLen;
  const gearLabel = telemetry.gear === -1 ? 'R' : telemetry.gear === 0 ? 'N' : `${telemetry.gear}`;
  const inDestDistrict = telemetry.progressRatio >= 0.52;
  const currentDistrictLabel = inDestDistrict
    ? (DISTRICT_BY_ID[job.toDistrictId]?.name ?? job.toDistrictId)
    : (DISTRICT_BY_ID[job.fromDistrictId]?.name ?? job.fromDistrictId);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
      {/* TOP BAR: Mission info (left) + Quick controls & wallet (right) */}
      <div className="flex items-start justify-between gap-3">
        {/* Left: Compact Mission & Navigation card */}
        <div className="pointer-events-auto rounded-md border border-amber-200/20 bg-[#140f0b]/88 px-3 py-2 min-w-[205px] max-w-[300px]">
          <div className="flex items-center justify-between gap-3">
            <span className="font-display font-bold text-base tracking-wide text-amber-300 truncate">
              {dest?.name ?? job.toDistrictId}
            </span>
            <span className="font-mono text-xs font-semibold text-[#f8f1e4] tabular-nums whitespace-nowrap">
              {telemetry.distanceRemainingKm.toFixed(1)} km
            </span>
          </div>
          <div className="text-[11px] text-[#e3d3ba]/85 truncate">
            {job.isFreeDrive ? 'Free Drive' : cargo.name} · {job.highway} · {job.destinationLandmark}
          </div>
          {/* Route progress bar */}
          <div className="mt-1.5 h-1.5 w-full rounded-sm bg-white/10 overflow-hidden">
            <div
              className="h-full bg-amber-400 transition-transform duration-150 origin-left"
              style={{ transform: `scaleX(${Math.max(0.02, telemetry.progressRatio)})` }}
            />
          </div>
          <div className="mt-1 flex items-center justify-between text-[10px] text-[#d5c3a8] tabular-nums">
            <span className={inDestDistrict ? 'text-emerald-300 font-semibold' : ''}>
              Now: {currentDistrictLabel}
            </span>
            <span>
              {job.isFreeDrive
                ? `${Math.floor(telemetry.timeHour).toString().padStart(2, '0')}:00`
                : `Time ${mins}:${secs.toString().padStart(2, '0')}`}
            </span>
          </div>

          {/* Compact Convoy Roster inside mission card */}
          {convoyMembers.length > 0 && (
            <div className="mt-2 pt-1.5 border-t border-white/10 flex flex-col gap-1">
              {convoyMembers.slice(0, 4).map((m) => (
                <div key={m.id} className="flex items-center justify-between text-[10px] tabular-nums">
                  <span className="truncate text-[#e7d8c0] flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full inline-block" style={{ backgroundColor: m.color }} />
                    {m.name.split(' ')[0]}
                    {m.speaking ? <span className="text-emerald-300 font-bold">· Talk</span> : null}
                  </span>
                  <span className="text-amber-300 font-mono">
                    {m.status === 'delivered' ? 'Done' : `${Math.round(m.pose.progressRatio * 100)}%`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Center Top: Contextual interactive zone prompt + Hindi AI Radio Callout */}
        <div className="flex flex-col items-center gap-1.5">
          {zonePrompt.zone !== 'none' && (
            <button
              onClick={() => onZoneAction(zonePrompt.zone)}
              className="pointer-events-auto rounded-md border border-amber-300/60 bg-[#1a120d]/95 hover:bg-[#2a1d14] px-4 py-2 text-xs font-bold text-amber-300 shadow-lg flex items-center gap-2 whitespace-nowrap"
            >
              {zonePrompt.zone === 'petrol' && <Fuel className="w-4 h-4 text-sky-400" />}
              {zonePrompt.zone === 'dhaba' && <Wrench className="w-4 h-4 text-amber-400" />}
              <span>{zonePrompt.label}</span>
              {zonePrompt.zone === 'petrol' && (
                <span className="text-white/90 font-normal">· Tap to Refuel</span>
              )}
              {zonePrompt.zone === 'dhaba' && (
                <span className="text-white/90 font-normal">· Tap to Rest & Top-Up</span>
              )}
            </button>
          )}
          {radioCallout && (
            <div className="pointer-events-none rounded-md border border-amber-400/45 bg-[#140f0b]/92 px-3.5 py-1.5 text-center shadow-lg max-w-sm">
              <div className="text-[10px] font-semibold text-amber-300 flex items-center justify-center gap-1">
                <Radio className="w-3 h-3" />
                {radioCallout.driverName}
              </div>
              <div className="text-xs font-bold text-[#fff8ec]">{radioCallout.hindi}</div>
              <div className="text-[10px] text-[#cbb99f]">{radioCallout.english}</div>
            </div>
          )}
        </div>

        {/* Right: Money + Compact icon toolbar */}
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          <div className="flex items-center gap-1.5">
            <button
              onClick={onOpenConvoy}
              title="Convoy & Voice Chat"
              className="w-10 h-10 rounded-md border border-amber-300/35 bg-[#140f0b]/88 hover:bg-[#261b14] flex items-center justify-center text-amber-300"
            >
              <Users className="w-4 h-4" />
            </button>
            {voiceJoined && (
              <>
                <button
                  onPointerDown={() => onPushToTalk(true)}
                  onPointerUp={() => onPushToTalk(false)}
                  onPointerLeave={() => onPushToTalk(false)}
                  onPointerCancel={() => onPushToTalk(false)}
                  title="Hold to Talk (PTT)"
                  className={`px-2.5 h-10 rounded-md border text-[11px] font-bold flex items-center gap-1 touch-none ${
                    pttActive && !voiceMuted
                      ? 'border-emerald-300 bg-emerald-500 text-[#0f1712]'
                      : 'border-amber-400/50 bg-[#140f0b]/88 text-amber-300'
                  }`}
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>PTT</span>
                </button>
                <button
                  onClick={onToggleVoiceMute}
                  title={voiceMuted ? 'Unmute Mic' : 'Mute Mic'}
                  className="w-10 h-10 rounded-md border border-amber-200/20 bg-[#140f0b]/88 flex items-center justify-center text-[#f8f1e4]"
                >
                  {voiceMuted ? <MicOff className="w-4 h-4 text-rose-400" /> : <Mic className="w-4 h-4 text-emerald-400" />}
                </button>
              </>
            )}
            <button
              onClick={onOpenMap}
              title="Rajasthan Map"
              className="w-10 h-10 rounded-md border border-amber-200/20 bg-[#140f0b]/88 hover:bg-[#261b14] flex items-center justify-center text-amber-300"
            >
              <MapIcon className="w-4 h-4" />
            </button>
            <button
              onClick={onCycleCamera}
              title="Switch Camera (C)"
              className="w-10 h-10 rounded-md border border-amber-200/20 bg-[#140f0b]/88 hover:bg-[#261b14] flex items-center justify-center text-[#f8f1e4]"
            >
              <Camera className="w-4 h-4" />
            </button>
            <button
              onClick={onToggleHeadlights}
              title="Headlights (L)"
              className={`w-10 h-10 rounded-md border flex items-center justify-center ${
                telemetry.headlightsOn
                  ? 'border-amber-400 bg-amber-500/25 text-amber-300'
                  : 'border-amber-200/20 bg-[#140f0b]/88 text-[#f8f1e4]'
              }`}
            >
              <Lightbulb className="w-4 h-4" />
            </button>
            <button
              onClick={onToggleMute}
              title={muted ? 'Unmute' : 'Mute'}
              className="w-10 h-10 rounded-md border border-amber-200/20 bg-[#140f0b]/88 hover:bg-[#261b14] flex items-center justify-center text-[#f8f1e4]"
            >
              {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              onClick={onPause}
              title="Pause (Esc)"
              className="w-10 h-10 rounded-md border border-amber-200/20 bg-[#140f0b]/88 hover:bg-[#261b14] flex items-center justify-center text-[#f8f1e4]"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>
          <div className="text-xs font-mono font-semibold text-amber-300 bg-[#140f0b]/82 px-2.5 py-1 rounded-sm border border-amber-200/15 tabular-nums">
            ₹{money.toLocaleString('en-IN')} · {telemetry.cameraMode.toUpperCase()}
          </div>
        </div>
      </div>

      {/* BOTTOM CONTROLS: Steering Wheel (left) | Instrument Cluster (center) | Pedals & Gear (right) */}
      <div className="flex items-end justify-between gap-2">
        {/* Bottom-Left: Draggable touch steering wheel */}
        <div
          onPointerDown={handleWheelDown}
          onPointerMove={handleWheelMove}
          onPointerUp={handleWheelUp}
          onPointerCancel={handleWheelUp}
          className="pointer-events-auto relative w-28 h-28 sm:w-32 sm:h-32 rounded-full border-4 border-amber-500/45 bg-[#140f0b]/78 flex items-center justify-center touch-none cursor-grab active:cursor-grabbing"
          aria-label="Steering Wheel"
        >
          <svg
            viewBox="0 0 120 120"
            className="w-24 h-24 sm:w-28 sm:h-28 transition-transform duration-75"
            style={{ transform: `rotate(${wheelAngle}deg)` }}
          >
            <circle cx="60" cy="60" r="46" fill="none" stroke="#f59e0b" strokeWidth="9" />
            <circle cx="60" cy="60" r="14" fill="#2b211a" stroke="#e7d8c0" strokeWidth="3" />
            <line x1="16" y1="60" x2="46" y2="60" stroke="#e7d8c0" strokeWidth="7" strokeLinecap="round" />
            <line x1="74" y1="60" x2="104" y2="60" stroke="#e7d8c0" strokeWidth="7" strokeLinecap="round" />
            <line x1="60" y1="74" x2="60" y2="103" stroke="#e7d8c0" strokeWidth="7" strokeLinecap="round" />
            <rect x="55" y="9" width="10" height="10" rx="2" fill="#ef4444" />
          </svg>
        </div>

        {/* Bottom-Center: Compact Instrument Cluster (Speedometer + Fuel + Damage + Off-Road notice) */}
        <div className="pointer-events-auto flex sm:hidden items-center gap-3 rounded-md border border-amber-200/20 bg-[#140f0b]/90 px-3 py-1.5 text-xs tabular-nums">
          <div>
            <span className="font-mono text-lg font-bold text-[#fff8ec]">{telemetry.speedKmh}</span>
            <span className="text-[9px] text-[#d5c3a8] ml-0.5">km/h</span>
          </div>
          <span className="text-white/20">|</span>
          <span className={fuelPct < 20 ? 'text-rose-400 font-semibold' : 'text-amber-300'}>
            Fuel {fuelPct}%
          </span>
          <span className="text-white/20">|</span>
          <span className="font-mono font-bold text-amber-300">{gearLabel}</span>
        </div>

        <div className="pointer-events-auto hidden sm:flex items-center gap-4 rounded-md border border-amber-200/20 bg-[#140f0b]/90 px-4 py-2">
          <div className="relative w-24 h-14 flex flex-col items-center justify-end">
            <svg viewBox="0 0 100 58" className="w-24 h-14 overflow-visible">
              <path
                d="M10 52 A 40 40 0 0 1 90 52"
                fill="none"
                stroke="rgba(255,255,255,0.14)"
                strokeWidth="8"
                strokeLinecap="round"
              />
              <path
                d="M10 52 A 40 40 0 0 1 90 52"
                fill="none"
                stroke={telemetry.speedKmh > 85 ? '#ef4444' : '#f59e0b'}
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={arcLen}
                strokeDashoffset={strokeOffset}
              />
            </svg>
            <div className="absolute bottom-0 text-center leading-none">
              <div className="font-mono text-2xl font-bold text-[#fff8ec] tabular-nums">
                {telemetry.speedKmh}
              </div>
              <div className="text-[9px] text-[#d5c3a8]">km/h</div>
            </div>
          </div>

          <div className="h-10 w-px bg-white/12" />

          <div className="flex flex-col gap-1.5 min-w-[96px]">
            <div className="flex items-center justify-between text-[11px] tabular-nums">
              <span className="text-[#d5c3a8]">Fuel</span>
              <span className={fuelPct < 20 ? 'text-rose-400 font-semibold' : 'text-amber-300'}>
                {fuelPct}%
              </span>
            </div>
            <div className="h-1.5 w-full rounded-sm bg-white/10 overflow-hidden">
              <div
                className={`h-full origin-left ${fuelPct < 20 ? 'bg-rose-500' : 'bg-amber-400'}`}
                style={{ transform: `scaleX(${Math.max(0, fuelPct / 100)})` }}
              />
            </div>

            <div className="flex items-center justify-between text-[11px] tabular-nums">
              <span className="text-[#d5c3a8]">Damage</span>
              <span className={telemetry.damagePct > 65 ? 'text-rose-400 font-semibold' : 'text-emerald-300'}>
                {telemetry.damagePct}%
              </span>
            </div>
            <div className="h-1.5 w-full rounded-sm bg-white/10 overflow-hidden">
              <div
                className={`h-full origin-left ${telemetry.damagePct > 65 ? 'bg-rose-500' : 'bg-emerald-400'}`}
                style={{ transform: `scaleX(${Math.max(0, telemetry.damagePct / 100)})` }}
              />
            </div>
          </div>

          <div className="h-10 w-px bg-white/12" />

          <div className="flex flex-col items-center">
            <span className="text-[10px] text-[#d5c3a8]">Gear</span>
            <span className="font-mono text-xl font-bold text-amber-300 tabular-nums">
              {gearLabel}
            </span>
            {telemetry.inReverseBayBonus && (
              <span className="text-[9px] text-emerald-300 font-semibold">REV +10%</span>
            )}
          </div>
        </div>

        {/* Bottom-Right: Gear Selector, Horn, Brake & Accelerator Pedals */}
        <div className="pointer-events-auto flex items-end gap-2">
          <div className="flex flex-col gap-1.5">
            {/* Horn button */}
            <button
              onPointerDown={() => onTouchInput({ horn: true })}
              onPointerUp={() => onTouchInput({ horn: false })}
              onPointerLeave={() => onTouchInput({ horn: false })}
              onPointerCancel={() => onTouchInput({ horn: false })}
              className="px-3 py-2 rounded-md border border-amber-400/50 bg-[#1a130d]/92 active:bg-amber-500 active:text-[#17110d] text-amber-300 text-xs font-bold whitespace-nowrap"
            >
              Horn
            </button>

            {/* Gear Selector */}
            {transmission === 'auto' ? (
              <div className="flex items-center gap-1 rounded-md border border-amber-200/20 bg-[#140f0b]/90 p-1">
                {(['R', 'N', 'D'] as const).map((g) => {
                  const active =
                    (g === 'R' && telemetry.gear === -1) ||
                    (g === 'N' && telemetry.gear === 0) ||
                    (g === 'D' && telemetry.gear >= 1);
                  return (
                    <button
                      key={g}
                      onClick={() => onShiftGear(g)}
                      className={`w-7 h-7 rounded text-xs font-mono font-bold ${
                        active ? 'bg-amber-500 text-[#17110d]' : 'text-[#e5d4ba] hover:bg-white/10'
                      }`}
                    >
                      {g}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex items-center gap-1 rounded-md border border-amber-200/20 bg-[#140f0b]/90 p-1">
                <button
                  onClick={() => onShiftGear(-1)}
                  className="px-2 h-7 rounded text-xs font-bold bg-white/10 text-[#f8f1e4]"
                >
                  −
                </button>
                <span className="w-6 text-center font-mono text-xs font-bold text-amber-300">
                  {gearLabel}
                </span>
                <button
                  onClick={() => onShiftGear(1)}
                  className="px-2 h-7 rounded text-xs font-bold bg-white/10 text-[#f8f1e4]"
                >
                  +
                </button>
              </div>
            )}
          </div>

          {/* Brake Pedal */}
          <button
            onPointerDown={() => onTouchInput({ brake: 1 })}
            onPointerUp={() => onTouchInput({ brake: 0 })}
            onPointerLeave={() => onTouchInput({ brake: 0 })}
            onPointerCancel={() => onTouchInput({ brake: 0 })}
            className="w-16 h-20 sm:w-[70px] sm:h-24 rounded-md border-2 border-rose-500/60 bg-[#2a1414]/90 active:bg-rose-600 text-rose-200 font-display font-bold text-sm flex flex-col items-center justify-center touch-none"
          >
            <span>BRAKE</span>
          </button>

          {/* Accelerator Pedal */}
          <button
            onPointerDown={() => onTouchInput({ throttle: 1 })}
            onPointerUp={() => onTouchInput({ throttle: 0 })}
            onPointerLeave={() => onTouchInput({ throttle: 0 })}
            onPointerCancel={() => onTouchInput({ throttle: 0 })}
            className="w-16 h-24 sm:w-[74px] sm:h-28 rounded-md border-2 border-emerald-500/65 bg-[#12261b]/90 active:bg-emerald-600 text-emerald-200 font-display font-bold text-sm flex flex-col items-center justify-center touch-none"
          >
            <span>GAS</span>
          </button>
        </div>
      </div>
    </div>
  );
};
