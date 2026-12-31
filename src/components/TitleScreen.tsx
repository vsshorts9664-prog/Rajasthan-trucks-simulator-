import React from 'react';
import { Compass, Map as MapIcon, Play, Settings, Users, Wrench } from 'lucide-react';
import { DISTRICT_BY_ID, getTotalDistrictCount } from '../data/rajasthanMap';
import { getCompanyRank } from '../data/trucksAndCargo';
import type { SaveState } from '../game/types';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleScreenProps {
  save: SaveState;
  onStartCareer: () => void;
  onFreeDrive: () => void;
  onOpenConvoy: () => void;
  onOpenMap: () => void;
  onOpenGarage: () => void;
  onOpenSettings: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  save,
  onStartCareer,
  onFreeDrive,
  onOpenConvoy,
  onOpenMap,
  onOpenGarage,
  onOpenSettings,
}) => {
  const currentDistrict = DISTRICT_BY_ID[save.currentDistrictId] ?? DISTRICT_BY_ID.bikaner;
  const totalDistricts = getTotalDistrictCount();

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-5 sm:p-8">
      {/* Subtle measured edge scrim so typography pops against bright desert sky while center truck stays crystal clear */}
      <div
        className="pointer-events-none fixed inset-0 -z-10"
        style={{
          background:
            'linear-gradient(95deg, rgba(16,11,8,0.82) 0%, rgba(16,11,8,0.34) 44%, rgba(16,11,8,0.06) 100%)',
        }}
      />

      {/* Top row: quiet company summary (unboxed metadata) */}
      <div className="flex items-start justify-between gap-4">
        <div className="pointer-events-auto text-xs sm:text-sm text-[#f4e6ce]/90 flex flex-wrap items-center gap-2 font-medium">
          <span>{save.companyName}</span>
          <span aria-hidden="true" className="text-amber-400/70">·</span>
          <span className="text-amber-300 tabular-nums">₹{save.money.toLocaleString('en-IN')}</span>
          <span aria-hidden="true" className="text-amber-400/70">·</span>
          <span>{getCompanyRank(save.xp)}</span>
          <span aria-hidden="true" className="text-amber-400/70">·</span>
          <span className="tabular-nums">
            {save.unlockedDistrictIds.length}/{totalDistricts} Districts
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton />
          <button
            onClick={onOpenSettings}
            aria-label="Settings"
            className="pointer-events-auto flex items-center gap-2 px-3.5 py-2 rounded-md border border-amber-200/25 bg-[#17110d]/90 hover:bg-[#241a13] text-[#f8f1e4] text-xs font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <Settings className="w-4 h-4 text-amber-400" />
            <span>Settings</span>
          </button>
        </div>
      </div>

      {/* Left-anchored title lockup + crisp landscape mobile main menu */}
      <div className="pointer-events-auto max-w-md flex flex-col gap-5 my-auto">
        <div className="flex flex-col gap-2">
          {/* Bespoke inline SVG crest lockup */}
          <div className="flex items-center gap-3">
            <svg width="48" height="36" viewBox="0 0 48 36" fill="none" aria-hidden="true">
              <path d="M4 28H44V31H4V28Z" fill="#f59e0b" />
              <path d="M10 28V16L14 12L18 16V28H10Z" fill="#d97706" />
              <path d="M18 28V12L24 6L30 12V28H18Z" fill="#f8f1e4" />
              <path d="M30 28V16L34 12L38 16V28H30Z" fill="#d97706" />
              <path d="M21 28V20C21 18.3 22.3 17 24 17C25.7 17 27 18.3 27 20V28H21Z" fill="#17110d" />
              <circle cx="24" cy="11.5" r="2" fill="#f59e0b" />
            </svg>
            <div className="text-xs font-medium tracking-wider text-amber-300/95">
              Base HQ · {currentDistrict.name}
            </div>
          </div>

          <h1
            className="font-display font-extrabold tracking-tight text-[#fff8ec] leading-[0.94] drop-shadow"
            style={{ fontSize: 'clamp(2.65rem, 6vw, 4.4rem)', textWrap: 'balance' }}
          >
            Rajasthan
            <span className="block text-amber-400">Truck Simulator</span>
          </h1>
          <p className="text-sm text-[#e7d8c0]/90 max-w-sm leading-snug">
            Haul freight across all 41 official districts of Rajasthan solo, with AI Hindi-speaking teammates, or in 5-player private convoys.
          </p>
        </div>

        {/* Main menu buttons: primary CTA + clean secondary grid */}
        <div className="flex flex-col gap-2.5 max-w-sm">
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={onStartCareer}
              className="flex items-center justify-center gap-2 px-4 py-3.5 rounded-md bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-[#17110d] font-bold text-sm tracking-wide transition-colors shadow-lg whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Career Mode</span>
            </button>
            <button
              onClick={onOpenConvoy}
              className="flex items-center justify-center gap-2 px-4 py-3.5 rounded-md border border-amber-400/60 bg-[#231911]/95 hover:bg-[#332417] text-amber-300 font-bold text-sm tracking-wide transition-colors shadow-lg whitespace-nowrap"
            >
              <Users className="w-4 h-4" />
              <span>Convoy (5P)</span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              onClick={onFreeDrive}
              className="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-md border border-amber-200/20 bg-[#17110d]/90 hover:bg-[#261b14] text-[#f8f1e4] text-xs font-medium transition-colors whitespace-nowrap"
            >
              <Compass className="w-4 h-4 text-amber-400" />
              <span>Free Drive</span>
            </button>
            <button
              onClick={onOpenMap}
              className="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-md border border-amber-200/20 bg-[#17110d]/90 hover:bg-[#261b14] text-[#f8f1e4] text-xs font-medium transition-colors whitespace-nowrap"
            >
              <MapIcon className="w-4 h-4 text-amber-400" />
              <span>Map (41)</span>
            </button>
            <button
              onClick={onOpenGarage}
              className="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-md border border-amber-200/20 bg-[#17110d]/90 hover:bg-[#261b14] text-[#f8f1e4] text-xs font-medium transition-colors whitespace-nowrap"
            >
              <Wrench className="w-4 h-4 text-amber-400" />
              <span>Garage</span>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom flat control hint line */}
      <div className="text-xs text-[#e5d4ba]/80 font-medium">
        WASD / Arrows Drive · Space Brake · H Horn · C Camera · L Lights · Q/E Shift · Enter Start
      </div>
    </div>
  );
};
