import { INITIAL_UNLOCKED_DISTRICTS } from '../data/rajasthanMap';
import { createDefaultTruckConfig, TRUCK_SPECS } from '../data/trucksAndCargo';
import type { SaveState, TruckCustomization, TruckId } from './types';

const STORAGE_KEY = 'rajasthan_truck_sim_save_v1';

export function createDefaultSave(): SaveState {
  const truckConfigs = {} as Record<TruckId, TruckCustomization>;
  for (const t of TRUCK_SPECS) {
    truckConfigs[t.id] = createDefaultTruckConfig(t.id);
  }
  return {
    version: 1,
    companyName: 'Bikaner Desert Transport',
    money: 12500,
    xp: 0,
    currentDistrictId: 'bikaner',
    unlockedDistrictIds: [...INITIAL_UNLOCKED_DISTRICTS],
    visitedDistrictIds: ['bikaner'],
    visitedLandmarks: [],
    ownedTruckIds: ['chota-chetak'],
    selectedTruckId: 'chota-chetak',
    truckConfigs,
    completedMissions: 0,
    totalDistanceKm: 0,
    missionHistory: [],
    settings: {
      graphics: 'high',
      transmission: 'auto',
      timeOfDay: 'morning',
      weather: 'clear',
      muted: false,
    },
    lastAdBonusAt: 0,
  };
}

export function loadSaveState(): SaveState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<SaveState>;
    const defaults = createDefaultSave();
    const truckConfigs: Record<TruckId, TruckCustomization> = {
      ...defaults.truckConfigs,
      ...(parsed.truckConfigs ?? {}),
    };
    return {
      ...defaults,
      ...parsed,
      truckConfigs,
      unlockedDistrictIds: Array.isArray(parsed.unlockedDistrictIds) && parsed.unlockedDistrictIds.length > 0
        ? Array.from(new Set([...INITIAL_UNLOCKED_DISTRICTS, ...parsed.unlockedDistrictIds]))
        : defaults.unlockedDistrictIds,
      visitedDistrictIds: Array.isArray(parsed.visitedDistrictIds) && parsed.visitedDistrictIds.length > 0
        ? Array.from(new Set(['bikaner', parsed.currentDistrictId ?? 'bikaner', ...parsed.visitedDistrictIds]))
        : defaults.visitedDistrictIds,
      visitedLandmarks: Array.isArray(parsed.visitedLandmarks)
        ? Array.from(new Set(parsed.visitedLandmarks))
        : [],
      ownedTruckIds: Array.isArray(parsed.ownedTruckIds) && parsed.ownedTruckIds.length > 0
        ? parsed.ownedTruckIds
        : defaults.ownedTruckIds,
      settings: {
        ...defaults.settings,
        ...(parsed.settings ?? {}),
      },
      missionHistory: Array.isArray(parsed.missionHistory) ? parsed.missionHistory.slice(0, 20) : [],
    };
  } catch {
    return createDefaultSave();
  }
}

export function persistSaveState(state: SaveState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function clearSaveState(): SaveState {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  return createDefaultSave();
}
