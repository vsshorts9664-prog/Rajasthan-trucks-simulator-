import type { RtcIceConfig } from './types';
import { getApiUrl } from '../config/serverUrl';

interface VoiceCallbacks {
  sendSignal: (
    msg:
      | { type: 'rtc:offer'; targetId: string; sdp: RTCSessionDescriptionInit }
      | { type: 'rtc:answer'; targetId: string; sdp: RTCSessionDescriptionInit }
      | { type: 'rtc:ice'; targetId: string; candidate: RTCIceCandidateInit }
  ) => void;
  sendVoiceState: (joined: boolean, speaking: boolean) => void;
  onStatusChange: (status: {
    joined: boolean;
    muted: boolean;
    pushToTalkActive: boolean;
    hasTurnServer: boolean;
    error: string | null;
  }) => void;
}

const DEFAULT_PUBLIC_STUN_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

// 5-truck convoy = local driver + up to 4 remote peer connections
const MAX_REMOTE_PEERS = 4;

// Peer-to-peer WebRTC mesh voice manager (STUN testing mode by default; ready for optional TURN relay).
// Never records, saves, or uploads audio conversations.
export class ConvoyVoiceManager {
  private callbacks: VoiceCallbacks;
  private localStream: MediaStream | null = null;
  private peers = new Map<string, RTCPeerConnection>();
  private audioElements = new Map<string, HTMLAudioElement>();
  private pendingIce = new Map<string, RTCIceCandidateInit[]>();
  private blockedIds = new Set<string>();
  private iceServers: RTCIceServer[] = [...DEFAULT_PUBLIC_STUN_SERVERS];
  private hasTurnServer = false;

  private joined = false;
  private muted = false;
  private pttActive = false;
  private lastError: string | null = null;

  constructor(callbacks: VoiceCallbacks) {
    this.callbacks = callbacks;
  }

  private emitStatus(): void {
    this.callbacks.onStatusChange({
      joined: this.joined,
      muted: this.muted,
      pushToTalkActive: this.pttActive,
      hasTurnServer: this.hasTurnServer,
      error: this.lastError,
    });
  }

  public async fetchIceConfig(): Promise<void> {
    try {
      const res = await fetch(getApiUrl('/api/rtc-config'));
      if (!res.ok) {
        this.emitStatus();
        return;
      }
      const data = (await res.json()) as RtcIceConfig;
      if (Array.isArray(data.iceServers) && data.iceServers.length > 0) {
        this.iceServers = data.iceServers;
        this.hasTurnServer = Boolean(data.hasTurnServer);
      }
    } catch {
      // Non-blocking fallback to public STUN servers for testing mode
      this.iceServers = [...DEFAULT_PUBLIC_STUN_SERVERS];
      this.hasTurnServer = false;
    }
    this.emitStatus();
  }

  public async join(peerIds: string[]): Promise<boolean> {
    if (this.joined) return true;
    this.lastError = null;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.lastError = 'Microphone API unavailable in this browser.';
      this.emitStatus();
      return false;
    }

    await this.fetchIceConfig();

    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      // Push-to-Talk starts disabled until user holds PTT
      this.localStream.getAudioTracks().forEach((t) => {
        t.enabled = false;
      });
      this.joined = true;
      this.muted = false;
      this.pttActive = false;
      this.callbacks.sendVoiceState(true, false);
      this.emitStatus();

      const targets = peerIds.filter((id) => !this.blockedIds.has(id)).slice(0, MAX_REMOTE_PEERS);
      for (const peerId of targets) {
        await this.initiateOffer(peerId);
      }
      return true;
    } catch {
      this.lastError = 'Microphone permission denied. Allow mic access to join convoy voice.';
      this.emitStatus();
      return false;
    }
  }

  public leave(): void {
    this.joined = false;
    this.pttActive = false;
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    this.peers.forEach((pc) => pc.close());
    this.peers.clear();
    this.pendingIce.clear();
    this.audioElements.forEach((el) => {
      el.pause();
      el.srcObject = null;
    });
    this.audioElements.clear();
    this.callbacks.sendVoiceState(false, false);
    this.emitStatus();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncTrackEnabled();
    this.emitStatus();
  }

  public setPushToTalk(active: boolean): void {
    if (!this.joined) return;
    this.pttActive = active;
    this.syncTrackEnabled();
    this.emitStatus();
  }

  private syncTrackEnabled(): void {
    const transmitting = this.joined && this.pttActive && !this.muted;
    if (this.localStream) {
      this.localStream.getAudioTracks().forEach((t) => {
        t.enabled = transmitting;
      });
    }
    this.callbacks.sendVoiceState(this.joined, transmitting);
  }

  public setBlocked(peerId: string, blocked: boolean): void {
    if (blocked) {
      this.blockedIds.add(peerId);
      this.cleanupPeer(peerId);
    } else {
      this.blockedIds.delete(peerId);
    }
  }

  private cleanupPeer(peerId: string): void {
    const pc = this.peers.get(peerId);
    if (pc) {
      pc.close();
      this.peers.delete(peerId);
    }
    this.pendingIce.delete(peerId);
    const audio = this.audioElements.get(peerId);
    if (audio) {
      audio.pause();
      audio.muted = true;
      audio.srcObject = null;
      this.audioElements.delete(peerId);
    }
  }

  private async flushPendingIce(peerId: string, pc: RTCPeerConnection): Promise<void> {
    const queue = this.pendingIce.get(peerId);
    if (!queue || queue.length === 0) return;
    this.pendingIce.delete(peerId);
    for (const candidate of queue) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // Ignore stale ICE candidates
      }
    }
  }

  private getOrCreatePeer(peerId: string): RTCPeerConnection | null {
    const existing = this.peers.get(peerId);
    if (existing) return existing;
    if (this.peers.size >= MAX_REMOTE_PEERS) return null;

    const pc = new RTCPeerConnection({
      iceServers: this.iceServers,
      iceCandidatePoolSize: 4,
    });

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        pc.addTrack(track, this.localStream!);
      });
    }

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        this.callbacks.sendSignal({
          type: 'rtc:ice',
          targetId: peerId,
          candidate: e.candidate.toJSON(),
        });
      }
    };

    pc.ontrack = (e) => {
      if (this.blockedIds.has(peerId)) return;
      let audio = this.audioElements.get(peerId);
      if (!audio) {
        audio = new Audio();
        audio.autoplay = true;
        audio.setAttribute('playsinline', 'true');
        this.audioElements.set(peerId, audio);
      }
      audio.srcObject = e.streams[0];
      audio.muted = false;
      void audio.play().catch(() => {});
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        this.peers.delete(peerId);
        this.pendingIce.delete(peerId);
      }
    };

    this.peers.set(peerId, pc);
    return pc;
  }

  public async initiateOffer(peerId: string): Promise<void> {
    if (!this.joined || this.blockedIds.has(peerId)) return;
    try {
      const pc = this.getOrCreatePeer(peerId);
      if (!pc) return;
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      this.callbacks.sendSignal({
        type: 'rtc:offer',
        targetId: peerId,
        sdp: offer,
      });
    } catch {
      // Ignore transient negotiation errors
    }
  }

  public async handleSignal(
    msg:
      | { type: 'rtc:offer'; fromId: string; sdp: RTCSessionDescriptionInit }
      | { type: 'rtc:answer'; fromId: string; sdp: RTCSessionDescriptionInit }
      | { type: 'rtc:ice'; fromId: string; candidate: RTCIceCandidateInit }
  ): Promise<void> {
    if (!this.joined || this.blockedIds.has(msg.fromId)) return;
    try {
      const pc = this.getOrCreatePeer(msg.fromId);
      if (!pc) return;
      if (msg.type === 'rtc:offer') {
        if (pc.signalingState !== 'stable') {
          try {
            await pc.setLocalDescription({ type: 'rollback' });
          } catch {
            return;
          }
        }
        await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        await this.flushPendingIce(msg.fromId, pc);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.callbacks.sendSignal({
          type: 'rtc:answer',
          targetId: msg.fromId,
          sdp: answer,
        });
      } else if (msg.type === 'rtc:answer') {
        if (pc.signalingState !== 'have-local-offer') return;
        await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        await this.flushPendingIce(msg.fromId, pc);
      } else if (msg.type === 'rtc:ice' && msg.candidate) {
        if (pc.remoteDescription && pc.remoteDescription.type) {
          await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
        } else {
          const queue = this.pendingIce.get(msg.fromId) ?? [];
          if (queue.length < 32) {
            queue.push(msg.candidate);
            this.pendingIce.set(msg.fromId, queue);
          }
        }
      }
    } catch {
      // Ignore malformed/stale candidates
    }
  }

  public syncPeers(remoteMemberIds: string[]): void {
    const alive = new Set(remoteMemberIds);
    Array.from(this.peers.keys()).forEach((id) => {
      if (!alive.has(id) || this.blockedIds.has(id)) {
        this.cleanupPeer(id);
      }
    });
  }
}
