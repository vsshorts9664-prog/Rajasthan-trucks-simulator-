export type DivisionId =
  | 'bikaner'
  | 'jodhpur'
  | 'ajmer'
  | 'jaipur'
  | 'bharatpur'
  | 'kota'
  | 'udaipur';

export type BiomeType =
  | 'thar-desert'
  | 'semi-arid'
  | 'aravalli-hills'
  | 'eastern-plains'
  | 'hadoti-plateau'
  | 'river-basin';

export type LandmarkKind =
  | 'fort-red'
  | 'fort-gold'
  | 'fort-hill'
  | 'palace-pink'
  | 'palace-white'
  | 'temple'
  | 'lake-palace'
  | 'tower'
  | 'stepwell'
  | 'dunes'
  | 'dam'
  | 'gate';

export interface FamousPlace {
  name: string;
  town?: string;
  kind: LandmarkKind;
  description: string;
}

export interface DistrictData {
  id: string;
  name: string;
  hq: string;
  division: DivisionId;
  lat: number;
  lon: number;
  biome: BiomeType;
  signatureColor: string;
  roadSurface: 'highway' | 'desert' | 'mountain' | 'rural';
  unlockTier: number;
  famousPlaces: FamousPlace[];
  majorTowns: string[];
  dhabas: string[];
}

export interface RouteConnection {
  from: string;
  to: string;
  highway: string;
  distanceKm: number;
  roadType: 'NH' | 'SH' | 'Desert' | 'Mountain';
}

export type CargoId =
  | 'food'
  | 'building'
  | 'cement'
  | 'furniture'
  | 'agriculture'
  | 'machinery'
  | 'water-tanker'
  | 'parcels';

export interface CargoSpec {
  id: CargoId;
  name: string;
  weightTons: number;
  rewardMultiplier: number;
  fragility: number; // 0.1 - 1.0
  minTruckTier: number;
  color: string;
  description: string;
}

export type TruckId =
  | 'chota-chetak'
  | 'marwar-epro'
  | 'tharline-1618'
  | 'bharatking-2823'
  | 'hawahaul-4928'
  | 'rajputana-55t';

export type WheelStyleId = 'steel' | 'radial' | 'desert' | 'chrome';
export type DecorStyleId = 'none' | 'garland' | 'carrier' | 'royal';

export interface TruckSpec {
  id: TruckId;
  name: string;
  brand: string;
  styleClass: 'pickup' | 'eicher' | 'leyland' | 'bharatbenz' | 'tata' | 'trailer';
  price: number;
  unlockXp: number;
  tier: number;
  topSpeedKmh: number;
  enginePower: number;
  brakePower: number;
  fuelCapacityL: number;
  fuelEfficiency: number; // L per 100km scaled
  cargoCapacityT: number;
  lengthM: number;
  widthM: number;
  description: string;
  defaultColor: string;
}

export interface TruckCustomization {
  color: string;
  engineLevel: number; // 1-4
  brakeLevel: number; // 1-4
  wheelStyle: WheelStyleId;
  decorStyle: DecorStyleId;
  fuel: number; // liters
  damage: number; // 0 (mint) to 100 (wrecked)
}

export interface MissionJob {
  id: string;
  fromDistrictId: string;
  toDistrictId: string;
  destinationLandmark: string;
  landmarkKind: LandmarkKind;
  highway: string;
  distanceKm: number;
  roadType: 'NH' | 'SH' | 'Desert' | 'Mountain';
  cargoId: CargoId;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  reward: number;
  xpReward: number;
  timeLimitSec: number;
  isFreeDrive?: boolean;
}

export interface CompletedMissionRecord {
  id: string;
  fromName: string;
  toName: string;
  cargoName: string;
  reward: number;
  xp: number;
  damagePct: number;
  timestamp: number;
}

export type GraphicsQuality = 'low' | 'medium' | 'high';
export type TransmissionMode = 'auto' | 'manual';
export type TimeOfDayPreset = 'cycle' | 'morning' | 'noon' | 'sunset' | 'night';
export type WeatherPreset = 'clear' | 'dust' | 'rain';
export type CameraMode = 'chase' | 'far' | 'cockpit';
export type GameScreen = 'title' | 'playing' | 'garage' | 'map';

export interface GameSettings {
  graphics: GraphicsQuality;
  transmission: TransmissionMode;
  timeOfDay: TimeOfDayPreset;
  weather: WeatherPreset;
  muted: boolean;
}

export interface SaveState {
  version: number;
  companyName: string;
  money: number;
  xp: number;
  currentDistrictId: string;
  unlockedDistrictIds: string[];
  visitedDistrictIds: string[];
  visitedLandmarks: string[];
  ownedTruckIds: TruckId[];
  selectedTruckId: TruckId;
  truckConfigs: Record<TruckId, TruckCustomization>;
  completedMissions: number;
  totalDistanceKm: number;
  missionHistory: CompletedMissionRecord[];
  settings: GameSettings;
  lastAdBonusAt: number;
}

export interface DrivingInputState {
  steer: number; // -1 (left) to +1 (right)
  throttle: number; // 0 to 1
  brake: number; // 0 to 1
  handbrake: boolean;
  horn: boolean;
  headlights: boolean;
}

export type NearbyZoneType = 'none' | 'petrol' | 'dhaba' | 'delivery';

export interface DrivingTelemetry {
  speedKmh: number;
  rpmRatio: number; // 0..1
  gear: number; // -1=R, 0=N, 1..5
  fuelL: number;
  fuelCapacityL: number;
  damagePct: number;
  distanceRemainingKm: number;
  distanceTraveledKm: number;
  totalRouteKm: number;
  elapsedSec: number;
  timeLimitSec: number;
  headingDeg: number;
  progressRatio: number; // 0..1 along route
  lateralOffsetM: number; // offset from road center
  nearbyZone: NearbyZoneType;
  nearbyZoneLabel: string;
  headlightsOn: boolean;
  cameraMode: CameraMode;
  inReverseBayBonus: boolean;
  isDaytime: boolean;
  timeHour: number; // 0..24
  offRoad: boolean;
}

export interface DeliveryOutcome {
  success: boolean;
  reason?: 'fuel' | 'damage' | 'time';
  job: MissionJob;
  baseReward: number;
  speedBonus: number;
  conditionBonus: number;
  parkingBonus: number;
  totalReward: number;
  xpEarned: number;
  damageTaken: number;
  elapsedSec: number;
  newlyUnlockedDistrictIds: string[];
}
