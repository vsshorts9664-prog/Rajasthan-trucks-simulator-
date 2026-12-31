import type {
  ClientConvoyMessage,
  ConvoyMemberStatus,
  ConvoyRoomState,
  ConvoyTruckPose,
  ServerConvoyMessage,
} from './types';
import type { MissionJob, TruckId } from '../game/types';
import { getConvoyWsUrl } from '../config/serverUrl';

export interface ConvoyClientCallbacks {
  onWelcome: (clientId: string) => void;
  onConnectionChange: (connected: boolean) => void;
  onRoomState: (room: ConvoyRoomState) => void;
  onRoomLeft: () => void;
  onError: (message: string) => void;
  onRemotePose: (memberId: string, pose: ConvoyTruckPose) => void;
  onMissionStarted: (job: MissionJob, startedAt: number) => void;
  onVoiceState: (memberId: string, joined: boolean, speaking: boolean) => void;
  onRtcSignal: (
    msg:
      | { type: 'rtc:offer'; fromId: string; sdp: RTCSessionDescriptionInit }
      | { type: 'rtc:answer'; fromId: string; sdp: RTCSessionDescriptionInit }
      | { type: 'rtc:ice'; fromId: string; candidate: RTCIceCandidateInit }
  ) => void;
  onSafetyReported: (reportId: string) => void;
}

export class ConvoyClient {
  private ws: WebSocket | null = null;
  private callbacks: ConvoyClientCallbacks;
  private closedManually = false;
  private reconnectTimer = 0;
  private lastPoseSentAt = 0;
  private clientId = '';

  constructor(callbacks: ConvoyClientCallbacks) {
    this.callbacks = callbacks;
  }

  public getClientId(): string {
    return this.clientId;
  }

  public connect(): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.closedManually = false;
    const url = getConvoyWsUrl();

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        this.callbacks.onConnectionChange(true);
      };

      ws.onmessage = (event) => {
        let msg: ServerConvoyMessage;
        try {
          msg = JSON.parse(String(event.data)) as ServerConvoyMessage;
        } catch {
          return;
        }
        switch (msg.type) {
          case 'welcome':
            this.clientId = msg.clientId;
            this.callbacks.onWelcome(msg.clientId);
            break;
          case 'room:state':
            this.callbacks.onRoomState(msg.room);
            break;
          case 'room:left':
            this.callbacks.onRoomLeft();
            break;
          case 'room:error':
            this.callbacks.onError(msg.message);
            break;
          case 'truck:pose':
            this.callbacks.onRemotePose(msg.memberId, msg.pose);
            break;
          case 'mission:started':
            this.callbacks.onMissionStarted(msg.job, msg.startedAt);
            break;
          case 'voice:state':
            this.callbacks.onVoiceState(msg.memberId, msg.joined, msg.speaking);
            break;
          case 'rtc:offer':
          case 'rtc:answer':
          case 'rtc:ice':
            this.callbacks.onRtcSignal(msg);
            break;
          case 'safety:reported':
            this.callbacks.onSafetyReported(msg.reportId);
            break;
        }
      };

      ws.onclose = () => {
        this.callbacks.onConnectionChange(false);
        this.ws = null;
        if (!this.closedManually) {
          this.reconnectTimer = window.setTimeout(() => this.connect(), 2600);
        }
      };

      ws.onerror = () => {
        this.callbacks.onConnectionChange(false);
      };
    } catch {
      this.callbacks.onConnectionChange(false);
    }
  }

  public send(msg: ClientConvoyMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  public createRoom(name: string, truckId: TruckId, color: string): void {
    this.send({ type: 'room:create', name, truckId, color });
  }

  public joinRoom(code: string, name: string, truckId: TruckId, color: string): void {
    this.send({ type: 'room:join', code: code.trim().toUpperCase(), name, truckId, color });
  }

  public leaveRoom(): void {
    this.send({ type: 'room:leave' });
  }

  public updateMember(partial: {
    name?: string;
    truckId?: TruckId;
    color?: string;
    status?: ConvoyMemberStatus;
  }): void {
    this.send({ type: 'member:update', ...partial });
  }

  public sendPoseThrottled(pose: ConvoyTruckPose): void {
    const now = performance.now();
    if (now - this.lastPoseSentAt < 85) return; // ~12Hz network budget for smooth mobile performance
    this.lastPoseSentAt = now;
    this.send({ type: 'truck:pose', pose });
  }

  public startConvoyMission(job: MissionJob): void {
    this.send({ type: 'mission:start', job });
  }

  public reportMissionComplete(success: boolean, rewardEarned: number): void {
    this.send({ type: 'mission:complete', success, rewardEarned });
  }

  public sendVoiceState(joined: boolean, speaking: boolean): void {
    this.send({ type: 'voice:state', joined, speaking });
  }

  public reportPlayer(targetId: string, reason: string): void {
    this.send({ type: 'safety:report', targetId, reason });
  }

  public disconnect(): void {
    this.closedManually = true;
    window.clearTimeout(this.reconnectTimer);
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
