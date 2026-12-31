import React, { useState } from 'react';
import { ArrowLeft, Check, Fuel, Palette, Shield, Wrench } from 'lucide-react';
import {
  DECOR_STYLES,
  getUpgradeCost,
  PAINT_SWATCHES,
  TRUCK_SPECS,
  WHEEL_STYLES,
} from '../data/trucksAndCargo';
import type { DecorStyleId, SaveState, TruckId, WheelStyleId } from '../game/types';

interface GarageModalProps {
  save: SaveState;
  onSelectTruck: (truckId: TruckId) => void;
  onBuyTruck: (truckId: TruckId) => void;
  onChangeColor: (truckId: TruckId, hex: string) => void;
  onUpgradeEngine: (truckId: TruckId) => void;
  onUpgradeBrake: (truckId: TruckId) => void;
  onSelectWheel: (truckId: TruckId, style: WheelStyleId) => void;
  onSelectDecor: (truckId: TruckId, style: DecorStyleId) => void;
  onRepairTruck: (truckId: TruckId) => void;
  onRefuelTruck: (truckId: TruckId) => void;
  onClaimAdBonus: () => void;
  onBack: () => void;
}

type GarageTab = 'paint' | 'upgrades' | 'wheels' | 'decor' | 'service';

export const GarageModal: React.FC<GarageModalProps> = ({
  save,
  onSelectTruck,
  onBuyTruck,
  onChangeColor,
  onUpgradeEngine,
  onUpgradeBrake,
  onSelectWheel,
  onSelectDecor,
  onRepairTruck,
  onRefuelTruck,
  onClaimAdBonus,
  onBack,
}) => {
  const [tab, setTab] = useState<GarageTab>('paint');
  const [viewedId, setViewedId] = useState<TruckId>(save.selectedTruckId);

  const spec = TRUCK_SPECS.find((t) => t.id === viewedId) ?? TRUCK_SPECS[0];
  const cfg = save.truckConfigs[viewedId];
  const owned = save.ownedTruckIds.includes(viewedId);
  const canBuy = save.money >= spec.price && save.xp >= spec.unlockXp;

  const repairCost = Math.round(cfg.damage * 45);
  const missingFuel = Math.max(0, Math.round(spec.fuelCapacityL - cfg.fuel));
  const refuelCost = Math.round(missingFuel * 92);
  const adCooldownReady = Date.now() - save.lastAdBonusAt > 120_000;

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-3 sm:p-5">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3">
        <button
          onClick={onBack}
          className="pointer-events-auto flex items-center gap-2 px-3.5 py-2 rounded-md border border-amber-200/25 bg-[#16100c]/92 hover:bg-[#241a13] text-xs font-semibold text-[#f8f1e4]"
        >
          <ArrowLeft className="w-4 h-4 text-amber-400" />
          <span>Back to Menu</span>
        </button>

        <div className="pointer-events-auto rounded-md border border-amber-200/20 bg-[#16100c]/92 px-4 py-2 text-xs flex items-center gap-3">
          <span className="font-display font-bold text-base text-amber-300">{spec.name}</span>
          <span className="text-[#c9b79c]">·</span>
          <span className="font-mono font-bold text-[#f8f1e4] tabular-nums">
            ₹{save.money.toLocaleString('en-IN')}
          </span>
          <span className="text-[#c9b79c]">·</span>
          <span className="text-amber-300/90 tabular-nums">{save.xp} XP</span>
        </div>
      </div>

      {/* Middle: Left Truck Selector Rail (center 3D truck stays unobstructed for drag orbit!) */}
      <div className="flex items-center justify-between gap-4 my-auto min-h-0">
        <div className="pointer-events-auto w-56 max-h-[54vh] overflow-y-auto scroll-thin rounded-md border border-amber-200/20 bg-[#16100c]/90 p-2 flex flex-col gap-1.5">
          <div className="px-2 pt-1 pb-1 text-[11px] font-semibold text-amber-300">
            Fleet & Showroom
          </div>
          {TRUCK_SPECS.map((t) => {
            const isOwned = save.ownedTruckIds.includes(t.id);
            const isActive = t.id === viewedId;
            return (
              <button
                key={t.id}
                onClick={() => {
                  setViewedId(t.id);
                  if (isOwned) onSelectTruck(t.id);
                }}
                className={`text-left px-2.5 py-2 rounded-sm transition-colors ${
                  isActive
                    ? 'bg-amber-500/22 border border-amber-400/60'
                    : 'hover:bg-white/6 border border-transparent'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#f8f1e4] truncate">{t.name}</span>
                  {save.selectedTruckId === t.id && (
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  )}
                </div>
                <div className="text-[10px] text-[#cbb99f] flex items-center justify-between mt-0.5 tabular-nums">
                  <span>{t.cargoCapacityT}T · {t.topSpeedKmh} km/h</span>
                  <span className={isOwned ? 'text-emerald-300' : 'text-amber-300'}>
                    {isOwned ? 'Owned' : `₹${t.price.toLocaleString('en-IN')}`}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Right quiet hint for drag orbit */}
        <div className="hidden md:block text-[11px] text-[#f4e6ce]/80 bg-[#16100c]/75 px-3 py-1.5 rounded-sm border border-amber-200/15">
          Drag truck to rotate 360°
        </div>
      </div>

      {/* Bottom Dock: Customization Tabs & Actions */}
      <div className="pointer-events-auto mx-auto w-full max-w-3xl rounded-md border border-amber-200/25 bg-[#16100c]/94 p-3">
        {!owned ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-display font-bold text-lg text-[#fff8ec]">
                {spec.name} · {spec.brand}
              </div>
              <div className="text-xs text-[#dfd0b8]">
                {spec.description} · Requires {spec.unlockXp} XP
              </div>
            </div>
            <button
              onClick={() => onBuyTruck(spec.id)}
              disabled={!canBuy}
              className={`px-5 py-2.5 rounded-md font-bold text-xs whitespace-nowrap ${
                canBuy
                  ? 'bg-amber-500 hover:bg-amber-400 text-[#17110d]'
                  : 'bg-white/10 text-[#9c8c79] cursor-not-allowed'
              }`}
            >
              {save.xp < spec.unlockXp
                ? `Need ${spec.unlockXp} XP`
                : `Buy Truck · ₹${spec.price.toLocaleString('en-IN')}`}
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {/* Tab Selector */}
            <div className="flex items-center gap-1 border-b border-white/10 pb-2 overflow-x-auto">
              {(
                [
                  { id: 'paint', label: 'Paint', icon: Palette },
                  { id: 'upgrades', label: 'Engine & Brakes', icon: Wrench },
                  { id: 'wheels', label: 'Wheels', icon: Shield },
                  { id: 'decor', label: 'Decor', icon: Check },
                  { id: 'service', label: 'Repair & Fuel', icon: Fuel },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  onClick={() => setTab(id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-medium whitespace-nowrap ${
                    tab === id
                      ? 'bg-amber-500 text-[#17110d] font-bold'
                      : 'text-[#dfd0b8] hover:bg-white/8'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {tab === 'paint' && (
              <div className="flex flex-wrap items-center gap-2.5">
                {PAINT_SWATCHES.map((swatch) => (
                  <button
                    key={swatch.hex}
                    onClick={() => onChangeColor(viewedId, swatch.hex)}
                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded-sm border text-xs ${
                      cfg.color === swatch.hex
                        ? 'border-amber-400 bg-amber-500/15 text-[#fff8ec]'
                        : 'border-white/12 bg-white/5 text-[#dfd0b8]'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-sm border border-white/25"
                      style={{ backgroundColor: swatch.hex }}
                    />
                    <span>{swatch.name}</span>
                  </button>
                ))}
              </div>
            )}

            {tab === 'upgrades' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex items-center justify-between gap-3 rounded-sm bg-white/5 p-3">
                  <div>
                    <div className="text-xs font-semibold text-[#f8f1e4]">
                      Engine Level {cfg.engineLevel}/4
                    </div>
                    <div className="text-[11px] text-[#cbb99f]">+14% torque & top speed per tier</div>
                  </div>
                  <button
                    onClick={() => onUpgradeEngine(viewedId)}
                    disabled={cfg.engineLevel >= 4 || save.money < getUpgradeCost(cfg.engineLevel, 'engine')}
                    className={`px-3 py-1.5 rounded-sm text-xs font-bold whitespace-nowrap ${
                      cfg.engineLevel >= 4
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : save.money >= getUpgradeCost(cfg.engineLevel, 'engine')
                          ? 'bg-amber-500 text-[#17110d]'
                          : 'bg-white/10 text-[#9c8c79]'
                    }`}
                  >
                    {cfg.engineLevel >= 4
                      ? 'Maxed'
                      : `₹${getUpgradeCost(cfg.engineLevel, 'engine').toLocaleString('en-IN')}`}
                  </button>
                </div>
                <div className="flex items-center justify-between gap-3 rounded-sm bg-white/5 p-3">
                  <div>
                    <div className="text-xs font-semibold text-[#f8f1e4]">
                      Brakes Level {cfg.brakeLevel}/4
                    </div>
                    <div className="text-[11px] text-[#cbb99f]">+16% stopping power on hill ghats</div>
                  </div>
                  <button
                    onClick={() => onUpgradeBrake(viewedId)}
                    disabled={cfg.brakeLevel >= 4 || save.money < getUpgradeCost(cfg.brakeLevel, 'brake')}
                    className={`px-3 py-1.5 rounded-sm text-xs font-bold whitespace-nowrap ${
                      cfg.brakeLevel >= 4
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : save.money >= getUpgradeCost(cfg.brakeLevel, 'brake')
                          ? 'bg-amber-500 text-[#17110d]'
                          : 'bg-white/10 text-[#9c8c79]'
                    }`}
                  >
                    {cfg.brakeLevel >= 4
                      ? 'Maxed'
                      : `₹${getUpgradeCost(cfg.brakeLevel, 'brake').toLocaleString('en-IN')}`}
                  </button>
                </div>
              </div>
            )}

            {tab === 'wheels' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {WHEEL_STYLES.map((w) => {
                  const active = cfg.wheelStyle === w.id;
                  return (
                    <button
                      key={w.id}
                      onClick={() => onSelectWheel(viewedId, w.id)}
                      className={`text-left p-2.5 rounded-sm border text-xs ${
                        active
                          ? 'border-amber-400 bg-amber-500/20 text-[#fff8ec]'
                          : 'border-white/12 bg-white/5 text-[#dfd0b8] hover:bg-white/10'
                      }`}
                    >
                      <div className="font-semibold">{w.name}</div>
                      <div className="text-[10px] text-amber-300 mt-0.5 tabular-nums">
                        {active ? 'Equipped' : w.price === 0 ? 'Free' : `₹${w.price.toLocaleString('en-IN')}`}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {tab === 'decor' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {DECOR_STYLES.map((d) => {
                  const active = cfg.decorStyle === d.id;
                  return (
                    <button
                      key={d.id}
                      onClick={() => onSelectDecor(viewedId, d.id)}
                      className={`text-left p-2.5 rounded-sm border text-xs ${
                        active
                          ? 'border-amber-400 bg-amber-500/20 text-[#fff8ec]'
                          : 'border-white/12 bg-white/5 text-[#dfd0b8] hover:bg-white/10'
                      }`}
                    >
                      <div className="font-semibold">{d.name}</div>
                      <div className="text-[10px] text-amber-300 mt-0.5 tabular-nums">
                        {active ? 'Fitted' : d.price === 0 ? 'Free' : `₹${d.price.toLocaleString('en-IN')}`}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {tab === 'service' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  onClick={() => onRepairTruck(viewedId)}
                  disabled={cfg.damage <= 0 || save.money < repairCost}
                  className="p-2.5 rounded-sm border border-amber-200/20 bg-white/5 hover:bg-white/10 disabled:opacity-45 text-left"
                >
                  <div className="text-xs font-semibold text-[#f8f1e4]">Repair Damage ({Math.round(cfg.damage)}%)</div>
                  <div className="text-[11px] text-amber-300 tabular-nums">
                    {cfg.damage <= 0 ? 'Mint Condition' : `₹${repairCost.toLocaleString('en-IN')}`}
                  </div>
                </button>
                <button
                  onClick={() => onRefuelTruck(viewedId)}
                  disabled={missingFuel <= 0 || save.money < refuelCost}
                  className="p-2.5 rounded-sm border border-amber-200/20 bg-white/5 hover:bg-white/10 disabled:opacity-45 text-left"
                >
                  <div className="text-xs font-semibold text-[#f8f1e4]">Refuel Tank ({missingFuel}L short)</div>
                  <div className="text-[11px] text-amber-300 tabular-nums">
                    {missingFuel <= 0 ? 'Full Tank' : `₹${refuelCost.toLocaleString('en-IN')}`}
                  </div>
                </button>
                <button
                  onClick={onClaimAdBonus}
                  disabled={!adCooldownReady}
                  className="p-2.5 rounded-sm border border-emerald-400/40 bg-emerald-500/12 hover:bg-emerald-500/22 disabled:opacity-45 text-left"
                >
                  <div className="text-xs font-semibold text-emerald-300">Watch Ad Bonus</div>
                  <div className="text-[11px] text-[#e5d4ba]">
                    {adCooldownReady ? '+₹2,500 Optional Reward' : 'Available soon'}
                  </div>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
