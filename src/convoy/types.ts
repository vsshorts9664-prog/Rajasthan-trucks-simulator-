import type { MissionJob, TruckId } from '../game/types';

export type ConvoyMemberStatus = 'lobby' | 'driving' | 'delivered' | 'failed';

export interface ConvoyTruckPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speedKmh: number;
  progressRatio: number;
  distanceRemainingKm: number;
  gear: number;
}

export interface ConvoyMember {
  id: string;
  name: string;
  truckId: TruckId;
  color: string;
  isLeader: boolean;
  isAi?: boolean;
  status: ConvoyMemberStatus;
  speaking: boolean;
  voiceJoined: boolean;
  pose: ConvoyTruckPose;
  rewardEarned?: number;
}

export interface ConvoyRoomState {
  code: string;
  leaderId: string;
  maxPlayers: number;
  members: ConvoyMember[];
  activeMission: MissionJob | null;
  missionStartedAt: number | null;
  createdAt: number;
}

export interface HindiVoiceLine {
  id: string;
  trigger: 'start' | 'cruise' | 'curve' | 'fuel' | 'behind' | 'ahead' | 'near' | 'delivered' | 'collision';
  hindi: string;
  roman: string;
  english: string;
}

export interface ActiveRadioCallout {
  driverName: string;
  hindi: string;
  roman: string;
  english: string;
  timestamp: number;
}

export interface RtcIceConfig {
  iceServers: RTCIceServer[];
  hasTurnServer: boolean;
  mode?: 'stun-testing' | 'turn';
  maxPlayers?: number;
}

// Client -> Server WebSocket messages
export type ClientConvoyMessage =
  | { type: 'room:create'; name: string; truckId: TruckId; color: string }
  | { type: 'room:join'; code: string; name: string; truckId: TruckId; color: string }
  | { type: 'room:leave' }
  | { type: 'member:update'; name?: string; truckId?: TruckId; color?: string; status?: ConvoyMemberStatus }
  | { type: 'truck:pose'; pose: ConvoyTruckPose }
  | { type: 'mission:start'; job: MissionJob }
  | { type: 'mission:complete'; success: boolean; rewardEarned: number }
  | { type: 'voice:state'; joined: boolean; speaking: boolean }
  | { type: 'rtc:offer'; targetId: string; sdp: RTCSessionDescriptionInit }
  | { type: 'rtc:answer'; targetId: string; sdp: RTCSessionDescriptionInit }
  | { type: 'rtc:ice'; targetId: string; candidate: RTCIceCandidateInit }
  | { type: 'safety:report'; targetId: string; reason: string };

// Server -> Client WebSocket messages
export type ServerConvoyMessage =
  | { type: 'welcome'; clientId: string }
  | { type: 'room:state'; room: ConvoyRoomState }
  | { type: 'room:left' }
  | { type: 'room:error'; message: string }
  | { type: 'truck:pose'; memberId: string; pose: ConvoyTruckPose }
  | { type: 'mission:started'; job: MissionJob; startedAt: number }
  | { type: 'voice:state'; memberId: string; joined: boolean; speaking: boolean }
  | { type: 'rtc:offer'; fromId: string; sdp: RTCSessionDescriptionInit }
  | { type: 'rtc:answer'; fromId: string; sdp: RTCSessionDescriptionInit }
  | { type: 'rtc:ice'; fromId: string; candidate: RTCIceCandidateInit }
  | { type: 'safety:reported'; reportId: string };
