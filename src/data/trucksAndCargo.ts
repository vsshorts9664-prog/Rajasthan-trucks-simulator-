import type {
  CargoId,
  CargoSpec,
  DecorStyleId,
  MissionJob,
  TruckCustomization,
  TruckId,
  TruckSpec,
  WheelStyleId,
} from '../game/types';
import { DISTRICT_BY_ID, getConnectedRoutes, RAJASTHAN_ROUTES } from './rajasthanMap';

export const TRUCK_SPECS: TruckSpec[] = [
  {
    id: 'chota-chetak',
    name: 'Chota Chetak 1.5T',
    brand: 'Marwar Motors',
    styleClass: 'pickup',
    price: 0,
    unlockXp: 0,
    tier: 1,
    topSpeedKmh: 118,
    enginePower: 1.25,
    brakePower: 1.0,
    fuelCapacityL: 65,
    fuelEfficiency: 12,
    cargoCapacityT: 2,
    lengthM: 4.8,
    widthM: 1.95,
    description: 'Agile desert pickup ideal for starter Bikaner parcel and farm deliveries.',
    defaultColor: '#d97706',
  },
  {
    id: 'marwar-epro',
    name: 'Marwar E-Pro 1110',
    brand: 'Marwar Commercial',
    styleClass: 'eicher',
    price: 28000,
    unlockXp: 180,
    tier: 2,
    topSpeedKmh: 126,
    enginePower: 1.42,
    brakePower: 1.15,
    fuelCapacityL: 130,
    fuelEfficiency: 16,
    cargoCapacityT: 8,
    lengthM: 6.4,
    widthM: 2.25,
    description: 'Dependable medium-duty cargo truck built for inter-district highways.',
    defaultColor: '#1d6f8a',
  },
  {
    id: 'tharline-1618',
    name: 'Tharline AL 1618',
    brand: 'Tharline Auto',
    styleClass: 'leyland',
    price: 62000,
    unlockXp: 450,
    tier: 3,
    topSpeedKmh: 134,
    enginePower: 1.6,
    brakePower: 1.3,
    fuelCapacityL: 210,
    fuelEfficiency: 20,
    cargoCapacityT: 16,
    lengthM: 7.4,
    widthM: 2.4,
    description: 'Classic painted Indian highway lorry with heavy-duty desert springs.',
    defaultColor: '#c2410c',
  },
  {
    id: 'bharatking-2823',
    name: 'BharatKing 2823',
    brand: 'BharatKing Heavy',
    styleClass: 'bharatbenz',
    price: 118000,
    unlockXp: 850,
    tier: 4,
    topSpeedKmh: 142,
    enginePower: 1.82,
    brakePower: 1.5,
    fuelCapacityL: 290,
    fuelEfficiency: 23,
    cargoCapacityT: 24,
    lengthM: 8.2,
    widthM: 2.5,
    description: 'Modern heavy-duty highway hauler engineered for Aravalli ghat climbs.',
    defaultColor: '#0f766e',
  },
  {
    id: 'hawahaul-4928',
    name: 'HawaHaul Prima 4928',
    brand: 'HawaHaul India',
    styleClass: 'tata',
    price: 185000,
    unlockXp: 1400,
    tier: 5,
    topSpeedKmh: 150,
    enginePower: 2.04,
    brakePower: 1.65,
    fuelCapacityL: 360,
    fuelEfficiency: 26,
    cargoCapacityT: 32,
    lengthM: 8.8,
    widthM: 2.55,
    description: 'Flagship multi-axle long-haul truck for lucrative heavy freight contracts.',
    defaultColor: '#b91c1c',
  },
  {
    id: 'rajputana-55t',
    name: 'Rajputana Titan 55T',
    brand: 'Rajputana Heavy',
    styleClass: 'trailer',
    price: 295000,
    unlockXp: 2200,
    tier: 6,
    topSpeedKmh: 145,
    enginePower: 2.35,
    brakePower: 1.85,
    fuelCapacityL: 460,
    fuelEfficiency: 31,
    cargoCapacityT: 48,
    lengthM: 12.2,
    widthM: 2.58,
    description: 'Articulated heavy tractor-trailer commanding maximum payouts across Rajasthan.',
    defaultColor: '#334155',
  },
];

export const TRUCK_BY_ID: Record<TruckId, TruckSpec> = Object.fromEntries(
  TRUCK_SPECS.map((t) => [t.id, t])
) as Record<TruckId, TruckSpec>;

export const PAINT_SWATCHES: Array<{ name: string; hex: string }> = [
  { name: 'Marigold Saffron', hex: '#d97706' },
  { name: 'Desert Crimson', hex: '#b91c1c' },
  { name: 'Jodhpur Blue', hex: '#2563eb' },
  { name: 'Jaipur Terracotta', hex: '#c25e5c' },
  { name: 'Highway Emerald', hex: '#0f766e' },
  { name: 'Peacock Teal', hex: '#1d6f8a' },
  { name: 'Royal Ivory', hex: '#e7dfd0' },
  { name: 'Granite Slate', hex: '#334155' },
];

export const WHEEL_STYLES: Array<{
  id: WheelStyleId;
  name: string;
  price: number;
  gripBonus: number;
  description: string;
}> = [
  { id: 'steel', name: 'Standard Steel', price: 0, gripBonus: 0, description: 'Factory painted steel rims.' },
  { id: 'radial', name: 'Highway Radial', price: 4500, gripBonus: 0.08, description: 'Lower rolling resistance on NH tarmac.' },
  { id: 'desert', name: 'Thar All-Terrain', price: 8500, gripBonus: 0.14, description: 'Reinforced deep-tread desert tires.' },
  { id: 'chrome', name: 'Royal Chrome Alloy', price: 14000, gripBonus: 0.18, description: 'Mirror-finished hubs with premium grip.' },
];

export const DECOR_STYLES: Array<{
  id: DecorStyleId;
  name: string;
  price: number;
  description: string;
}> = [
  { id: 'none', name: 'Factory Clean', price: 0, description: 'Unadorned standard highway trim.' },
  { id: 'garland', name: 'Marigold Garland', price: 1800, description: 'Classic orange-and-gold bumper toran.' },
  { id: 'carrier', name: 'Brass Roof Carrier', price: 4200, description: 'Overhead luggage rack with highway lamps.' },
  { id: 'royal', name: 'Royal Highway Crown', price: 9500, description: 'Painted arch crown, twin flags, lights & garland.' },
];

export const CARGO_SPECS: CargoSpec[] = [
  {
    id: 'parcels',
    name: 'Parcel Delivery',
    weightTons: 1.5,
    rewardMultiplier: 1.0,
    fragility: 0.35,
    minTruckTier: 1,
    color: '#c28b52',
    description: 'Mixed courier boxes and regional bazaar parcels.',
  },
  {
    id: 'food',
    name: 'Food Supplies',
    weightTons: 2.0,
    rewardMultiplier: 1.08,
    fragility: 0.45,
    minTruckTier: 1,
    color: '#eab308',
    description: 'Grain sacks, spices, and Bikaneri dry rations.',
  },
  {
    id: 'agriculture',
    name: 'Agricultural Goods',
    weightTons: 4.5,
    rewardMultiplier: 1.15,
    fragility: 0.25,
    minTruckTier: 1,
    color: '#84cc16',
    description: 'Mustard harvest, guar gum, and cotton bales.',
  },
  {
    id: 'building',
    name: 'Building Materials',
    weightTons: 7.0,
    rewardMultiplier: 1.24,
    fragility: 0.2,
    minTruckTier: 1,
    color: '#9ca3af',
    description: 'Sandstone blocks, timber beams, and steel rods.',
  },
  {
    id: 'cement',
    name: 'Cement',
    weightTons: 10.0,
    rewardMultiplier: 1.32,
    fragility: 0.3,
    minTruckTier: 2,
    color: '#6b7280',
    description: 'Palletized 50kg Portland cement sacks.',
  },
  {
    id: 'furniture',
    name: 'Furniture',
    weightTons: 5.5,
    rewardMultiplier: 1.38,
    fragility: 0.75,
    minTruckTier: 2,
    color: '#92400e',
    description: 'Carved Sheesham wooden tables and heritage chairs.',
  },
  {
    id: 'water-tanker',
    name: 'Water Tankers',
    weightTons: 12.0,
    rewardMultiplier: 1.45,
    fragility: 0.55,
    minTruckTier: 2,
    color: '#0284c7',
    description: 'Pressurized drinking water supply for desert towns.',
  },
  {
    id: 'machinery',
    name: 'Machinery',
    weightTons: 16.0,
    rewardMultiplier: 1.65,
    fragility: 0.65,
    minTruckTier: 3,
    color: '#dc2626',
    description: 'Heavy industrial generators and turbine crates.',
  },
];

export const CARGO_BY_ID: Record<CargoId, CargoSpec> = Object.fromEntries(
  CARGO_SPECS.map((c) => [c.id, c])
) as Record<CargoId, CargoSpec>;

export function createDefaultTruckConfig(truckId: TruckId): TruckCustomization {
  const spec = TRUCK_BY_ID[truckId];
  return {
    color: spec.defaultColor,
    engineLevel: 1,
    brakeLevel: 1,
    wheelStyle: 'steel',
    decorStyle: truckId === 'chota-chetak' ? 'royal' : 'carrier',
    fuel: spec.fuelCapacityL,
    damage: 0,
  };
}

export function getUpgradeCost(currentLevel: number, kind: 'engine' | 'brake'): number {
  const base = kind === 'engine' ? 6500 : 4800;
  return Math.round(base * Math.pow(1.9, currentLevel - 1));
}

export function getCompanyRank(xp: number): string {
  if (xp >= 2500) return 'Rajasthan Freight Baron';
  if (xp >= 1500) return 'State Fleet Director';
  if (xp >= 800) return 'Highway Logistics Chief';
  if (xp >= 380) return 'Regional Contractor';
  if (xp >= 140) return 'Licensed Hauler';
  return 'Bikaner Rookie Driver';
}

// Deterministic pseudo-random helper for repeatable mission offers per district
function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function generateJobsForDistrict(
  fromDistrictId: string,
  truckTier: number,
  seedOffset = 0
): MissionJob[] {
  const routes = getConnectedRoutes(fromDistrictId);
  const availableCargo = CARGO_SPECS.filter((c) => c.minTruckTier <= Math.max(1, truckTier));

  return routes.map((route, idx) => {
    const dest = DISTRICT_BY_ID[route.neighborId];
    const h = hashSeed(`${fromDistrictId}-${route.neighborId}-${idx}-${seedOffset}`);
    const cargo = availableCargo[h % availableCargo.length];
    const landmark = dest.famousPlaces[h % dest.famousPlaces.length];

    const difficulty: 'Easy' | 'Medium' | 'Hard' =
      route.distanceKm > 170 || route.roadType === 'Mountain'
        ? 'Hard'
        : route.distanceKm > 105 || route.roadType === 'Desert'
          ? 'Medium'
          : 'Easy';

    const diffMult = difficulty === 'Hard' ? 1.38 : difficulty === 'Medium' ? 1.15 : 1.0;
    const baseReward = Math.round((2400 + route.distanceKm * 42) * cargo.rewardMultiplier * diffMult);
    const xpReward = Math.round((45 + route.distanceKm * 0.65) * diffMult);
    // Generous yet brisk time limit for gameplay feel
    const timeLimitSec = Math.round(95 + route.distanceKm * 0.9);

    return {
      id: `job-${fromDistrictId}-${dest.id}-${cargo.id}`,
      fromDistrictId,
      toDistrictId: dest.id,
      destinationLandmark: landmark.name,
      landmarkKind: landmark.kind,
      highway: route.highway,
      distanceKm: route.distanceKm,
      roadType: route.roadType,
      cargoId: cargo.id,
      difficulty,
      reward: baseReward,
      xpReward,
      timeLimitSec,
    };
  });
}

export function createFreeDriveJob(
  fromDistrictId: string,
  toDistrictId: string,
  targetLandmarkName?: string
): MissionJob {
  const sameDistrict = fromDistrictId === toDistrictId;
  const route = RAJASTHAN_ROUTES.find(
    (r) =>
      (r.from === fromDistrictId && r.to === toDistrictId) ||
      (r.from === toDistrictId && r.to === fromDistrictId)
  );
  const dest = DISTRICT_BY_ID[toDistrictId] ?? DISTRICT_BY_ID[fromDistrictId];
  const landmark =
    (targetLandmarkName
      ? dest.famousPlaces.find((p) => p.name === targetLandmarkName)
      : undefined) ?? dest.famousPlaces[0];
  const slug = landmark.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 20);
  return {
    id: `free-${fromDistrictId}-${toDistrictId}-${slug}`,
    fromDistrictId,
    toDistrictId: dest.id,
    destinationLandmark: landmark.name,
    landmarkKind: landmark.kind,
    highway: sameDistrict ? 'CITY RD' : (route?.highway ?? 'NH-62'),
    distanceKm: sameDistrict ? 24 : (route?.distanceKm ?? 120),
    roadType: sameDistrict ? 'SH' : (route?.roadType ?? 'NH'),
    cargoId: 'parcels',
    difficulty: 'Easy',
    reward: 0,
    xpReward: sameDistrict ? 25 : 40,
    timeLimitSec: 9999,
    isFreeDrive: true,
  };
}
