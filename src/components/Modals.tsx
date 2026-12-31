import React from 'react';
import { Award, CheckCircle2, Download, Play, RotateCcw, Truck, X, XCircle } from 'lucide-react';
import { getApiUrl } from '../config/serverUrl';
import { DISTRICT_BY_ID } from '../data/rajasthanMap';
import { CARGO_BY_ID } from '../data/trucksAndCargo';
import type {
  DeliveryOutcome,
  GameSettings,
  GraphicsQuality,
  MissionJob,
  SaveState,
  TimeOfDayPreset,
  TransmissionMode,
  WeatherPreset,
} from '../game/types';

export const CareerJobsModal: React.FC<{
  currentDistrictId: string;
  jobs: MissionJob[];
  onAcceptJob: (job: MissionJob) => void;
  onOpenMap: () => void;
  onClose: () => void;
}> = ({ currentDistrictId, jobs, onAcceptJob, onOpenMap, onClose }) => {
  const fromD = DISTRICT_BY_ID[currentDistrictId] ?? DISTRICT_BY_ID.bikaner;
  return (
    <div className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-md border border-amber-200/25 bg-[#17110d] overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
          <div>
            <h2 className="font-display font-bold text-xl text-amber-300 leading-none">
              Career Dispatch · {fromD.name}
            </h2>
            <div className="text-xs text-[#dfd0b8]/80 mt-1">
              Select a cargo contract to haul across Rajasthan
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-md border border-white/15 hover:bg-white/10 flex items-center justify-center text-[#f8f1e4]"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto scroll-thin divide-y divide-white/8">
          {jobs.map((job) => {
            const dest = DISTRICT_BY_ID[job.toDistrictId];
            const cargo = CARGO_BY_ID[job.cargoId];
            return (
              <div key={job.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-[210px]">
                  <div className="flex items-center gap-2">
                    <Truck className="w-4 h-4 text-amber-400" />
                    <span className="font-display font-bold text-lg text-[#fff8ec]">
                      {fromD.name} → {dest.name}
                    </span>
                    <span className="text-xs text-amber-300/90 font-medium">
                      · {job.difficulty}
                    </span>
                  </div>
                  <div className="text-xs text-[#cbb99f] mt-0.5 tabular-nums">
                    {cargo.name} ({cargo.weightTons}T) · {job.highway} · {job.distanceKm} km · Landmark: {job.destinationLandmark}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right tabular-nums">
                    <div className="font-mono text-sm font-bold text-emerald-300">
                      ₹{job.reward.toLocaleString('en-IN')}
                    </div>
                    <div className="text-[11px] text-amber-300/80">
                      +{job.xpReward} XP · {Math.round(job.timeLimitSec / 60)}m limit
                    </div>
                  </div>
                  <button
                    onClick={() => onAcceptJob(job)}
                    className="px-4 py-2 rounded-md bg-amber-500 hover:bg-amber-400 text-[#17110d] font-bold text-xs whitespace-nowrap"
                  >
                    Accept Job
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="px-5 py-3 border-t border-white/10 flex items-center justify-between bg-[#140e0b]">
          <span className="text-xs text-[#cbb99f]">Want to inspect all 41 districts?</span>
          <button
            onClick={onOpenMap}
            className="text-xs font-semibold text-amber-300 hover:text-amber-200"
          >
            Open Full Rajasthan Map →
          </button>
        </div>
      </div>
    </div>
  );
};

export const SettingsModal: React.FC<{
  settings: GameSettings;
  companyName: string;
  onUpdateSettings: (next: GameSettings) => void;
  onUpdateCompanyName: (name: string) => void;
  onResetSave: () => void;
  onClose: () => void;
}> = ({
  settings,
  companyName,
  onUpdateSettings,
  onUpdateCompanyName,
  onResetSave,
  onClose,
}) => {
  const Segmented = <T extends string>({
    label,
    value,
    options,
    onChange,
  }: {
    label: string;
    value: T;
    options: Array<{ id: T; label: string }>;
    onChange: (val: T) => void;
  }) => (
    <div className="flex flex-wrap items-center justify-between gap-2 py-2.5 border-b border-white/8">
      <span className="text-xs font-medium text-[#e5d4ba]">{label}</span>
      <div className="flex items-center gap-1 bg-[#120d0a] p-1 rounded-sm border border-white/10">
        {options.map((opt) => (
          <button
            key={opt.id}
            onClick={() => onChange(opt.id)}
            className={`px-2.5 py-1 text-xs rounded-sm font-medium whitespace-nowrap ${
              value === opt.id ? 'bg-amber-500 text-[#17110d] font-bold' : 'text-[#cbb99f] hover:text-white'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-md border border-amber-200/25 bg-[#17110d] overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
          <h2 className="font-display font-bold text-xl text-amber-300">Settings</h2>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-md border border-white/15 hover:bg-white/10 flex items-center justify-center"
            aria-label="Close settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 flex flex-col">
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/8">
            <label className="text-xs font-medium text-[#e5d4ba]" htmlFor="company-name">
              Transport Company
            </label>
            <input
              id="company-name"
              value={companyName}
              onChange={(e) => onUpdateCompanyName(e.target.value)}
              maxLength={32}
              className="rounded-sm border border-white/15 bg-[#120d0a] px-2.5 py-1.5 text-xs text-[#f8f1e4] focus:outline-none focus:border-amber-400 w-52"
            />
          </div>

          <Segmented<GraphicsQuality>
            label="Graphics Quality"
            value={settings.graphics}
            options={[
              { id: 'low', label: 'Low' },
              { id: 'medium', label: 'Medium' },
              { id: 'high', label: 'High' },
            ]}
            onChange={(graphics) => onUpdateSettings({ ...settings, graphics })}
          />

          <Segmented<TransmissionMode>
            label="Transmission"
            value={settings.transmission}
            options={[
              { id: 'auto', label: 'Automatic' },
              { id: 'manual', label: 'Manual (1-5)' },
            ]}
            onChange={(transmission) => onUpdateSettings({ ...settings, transmission })}
          />

          <Segmented<TimeOfDayPreset>
            label="Time of Day"
            value={settings.timeOfDay}
            options={[
              { id: 'cycle', label: 'Cycle' },
              { id: 'morning', label: 'Morning' },
              { id: 'noon', label: 'Noon' },
              { id: 'sunset', label: 'Sunset' },
              { id: 'night', label: 'Night' },
            ]}
            onChange={(timeOfDay) => onUpdateSettings({ ...settings, timeOfDay })}
          />

          <Segmented<WeatherPreset>
            label="Weather"
            value={settings.weather}
            options={[
              { id: 'clear', label: 'Clear' },
              { id: 'dust', label: 'Dust' },
              { id: 'rain', label: 'Monsoon' },
            ]}
            onChange={(weather) => onUpdateSettings({ ...settings, weather })}
          />

          <div className="flex items-center justify-between gap-3 py-3 border-b border-white/8">
            <div className="flex flex-col">
              <span className="text-xs font-medium text-[#e5d4ba]">Android APK Project</span>
              <span className="text-[10px] text-[#b8a58c]">
                Capacitor Android Studio project + signed APK guide
              </span>
            </div>
            <a
              href={getApiUrl('/api/download/android-project')}
              download="rajasthan-truck-simulator-android.zip"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 text-xs font-medium whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download ZIP</span>
            </a>
          </div>

          <div className="flex items-center justify-between pt-4">
            <button
              onClick={() => onUpdateSettings({ ...settings, muted: !settings.muted })}
              className="px-3.5 py-2 rounded-sm border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium text-[#f8f1e4]"
            >
              Audio: {settings.muted ? 'Muted' : 'On'}
            </button>
            <button
              onClick={onResetSave}
              className="px-3.5 py-2 rounded-sm border border-rose-500/40 bg-rose-500/12 hover:bg-rose-500/22 text-xs font-medium text-rose-300"
            >
              Reset Career Save
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const PauseModal: React.FC<{
  onResume: () => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  onMainMenu: () => void;
}> = ({ onResume, onRestart, onOpenSettings, onMainMenu }) => (
  <div className="fixed inset-0 z-40 bg-black/70 flex items-center justify-center p-4">
    <div className="w-full max-w-xs rounded-md border border-amber-200/25 bg-[#17110d] p-5 flex flex-col gap-2.5">
      <h2 className="font-display font-bold text-2xl text-amber-300 text-center mb-1">Paused</h2>
      <button
        onClick={onResume}
        className="w-full py-2.5 rounded-md bg-amber-500 hover:bg-amber-400 text-[#17110d] font-bold text-xs flex items-center justify-center gap-2"
      >
        <Play className="w-4 h-4 fill-current" />
        Resume Driving
      </button>
      <button
        onClick={onRestart}
        className="w-full py-2.5 rounded-md border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium text-[#f8f1e4] flex items-center justify-center gap-2"
      >
        <RotateCcw className="w-4 h-4" />
        Restart Route
      </button>
      <button
        onClick={onOpenSettings}
        className="w-full py-2.5 rounded-md border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium text-[#f8f1e4]"
      >
        Settings
      </button>
      <button
        onClick={onMainMenu}
        className="w-full py-2.5 rounded-md border border-white/10 hover:bg-white/5 text-xs font-medium text-[#cbb99f]"
      >
        Exit to Main Menu
      </button>
    </div>
  </div>
);

export const OutcomeModal: React.FC<{
  outcome: DeliveryOutcome;
  save: SaveState;
  onNextJobs: () => void;
  onOpenGarage: () => void;
  onRetry: () => void;
  onWatchAdRescue: () => void;
  onMainMenu: () => void;
}> = ({
  outcome,
  onNextJobs,
  onOpenGarage,
  onRetry,
  onWatchAdRescue,
  onMainMenu,
}) => {
  const dest = DISTRICT_BY_ID[outcome.job.toDistrictId];
  const reasonLabel =
    outcome.reason === 'fuel'
      ? 'Ran out of diesel on the highway.'
      : outcome.reason === 'damage'
        ? 'Truck sustained heavy collision damage.'
        : 'Delivery deadline expired.';

  return (
    <div className="fixed inset-0 z-40 bg-black/78 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-md border border-amber-200/25 bg-[#17110d] p-5 flex flex-col gap-4">
        <div className="flex items-center gap-3">
          {outcome.success ? (
            <CheckCircle2 className="w-8 h-8 text-emerald-400 shrink-0" />
          ) : (
            <XCircle className="w-8 h-8 text-rose-400 shrink-0" />
          )}
          <div>
            <h2 className="font-display font-bold text-2xl text-[#fff8ec] leading-none">
              {outcome.success
                ? outcome.job.isFreeDrive
                  ? `Arrived in ${dest?.name}`
                  : 'Cargo Delivered!'
                : 'Trip Interrupted'}
            </h2>
            <p className="text-xs text-[#cbb99f] mt-1">
              {outcome.success
                ? `${outcome.job.destinationLandmark} · ${outcome.job.distanceKm} km in ${outcome.elapsedSec}s`
                : reasonLabel}
            </p>
          </div>
        </div>

        {outcome.success && !outcome.job.isFreeDrive && (
          <div className="rounded-sm bg-[#120d0a] border border-white/10 p-3 flex flex-col gap-1.5 text-xs tabular-nums">
            <div className="flex justify-between text-[#dfd0b8]">
              <span>Base Freight Pay</span>
              <span>₹{outcome.baseReward.toLocaleString('en-IN')}</span>
            </div>
            {outcome.speedBonus > 0 && (
              <div className="flex justify-between text-emerald-300">
                <span>Fast Arrival Bonus</span>
                <span>+₹{outcome.speedBonus.toLocaleString('en-IN')}</span>
              </div>
            )}
            {outcome.conditionBonus > 0 && (
              <div className="flex justify-between text-emerald-300">
                <span>Safe Cargo Bonus</span>
                <span>+₹{outcome.conditionBonus.toLocaleString('en-IN')}</span>
              </div>
            )}
            {outcome.parkingBonus > 0 && (
              <div className="flex justify-between text-amber-300">
                <span>Reverse Parking Bonus</span>
                <span>+₹{outcome.parkingBonus.toLocaleString('en-IN')}</span>
              </div>
            )}
            <div className="h-px bg-white/10 my-1" />
            <div className="flex justify-between text-sm font-bold text-amber-300">
              <span>Total Earned</span>
              <span>
                ₹{outcome.totalReward.toLocaleString('en-IN')} · +{outcome.xpEarned} XP
              </span>
            </div>
          </div>
        )}

        {outcome.newlyUnlockedDistrictIds.length > 0 && (
          <div className="flex items-center gap-2 rounded-sm bg-emerald-500/12 border border-emerald-400/35 px-3 py-2 text-xs text-emerald-200">
            <Award className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>
              New routes unlocked:{' '}
              <strong>
                {outcome.newlyUnlockedDistrictIds.map((id) => DISTRICT_BY_ID[id]?.name ?? id).join(', ')}
              </strong>
            </span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          {outcome.success ? (
            <>
              <button
                onClick={onNextJobs}
                className="py-2.5 px-4 rounded-md bg-amber-500 hover:bg-amber-400 text-[#17110d] font-bold text-xs"
              >
                Next Cargo Job
              </button>
              <button
                onClick={onOpenGarage}
                className="py-2.5 px-4 rounded-md border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium text-[#f8f1e4]"
              >
                Visit Garage
              </button>
            </>
          ) : (
            <>
              <button
                onClick={onWatchAdRescue}
                className="py-2.5 px-3 rounded-md bg-emerald-500 hover:bg-emerald-400 text-[#0f1712] font-bold text-xs"
              >
                Rewarded Ad · Tow & Fuel
              </button>
              <button
                onClick={onRetry}
                className="py-2.5 px-4 rounded-md bg-amber-500 hover:bg-amber-400 text-[#17110d] font-bold text-xs"
              >
                Retry Trip
              </button>
            </>
          )}
        </div>
        <button
          onClick={onMainMenu}
          className="text-xs text-[#cbb99f] hover:text-white text-center"
        >
          Return to Main Menu
        </button>
      </div>
    </div>
  );
};
