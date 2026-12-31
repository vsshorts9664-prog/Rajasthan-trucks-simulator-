import React, { useState } from 'react';
import {
  Ban,
  Bot,
  Check,
  Copy,
  Crown,
  Flag,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { DISTRICT_BY_ID } from '../data/rajasthanMap';
import { CARGO_BY_ID } from '../data/trucksAndCargo';
import type { ConvoyMember, ConvoyRoomState } from '../convoy/types';
import type { MissionJob } from '../game/types';

interface ConvoyPanelProps {
  connected: boolean;
  clientId: string;
  playerName: string;
  room: ConvoyRoomState | null;
  aiMembers: ConvoyMember[];
  availableJobs: MissionJob[];
  blockedIds: Set<string>;
  voiceStatus: {
    joined: boolean;
    muted: boolean;
    pushToTalkActive: boolean;
    hasTurnServer: boolean;
    error: string | null;
  };
  errorMessage: string | null;
  onChangeName: (name: string) => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
  onAddAiDriver: () => void;
  onRemoveAiDriver: (id: string) => void;
  onStartConvoyMission: (job: MissionJob) => void;
  onStartSoloAiConvoy: (job: MissionJob) => void;
  onJoinVoice: () => void;
  onLeaveVoice: () => void;
  onToggleVoiceMute: () => void;
  onPushToTalk: (active: boolean) => void;
  onToggleBlock: (memberId: string) => void;
  onReportMember: (memberId: string, name: string) => void;
  onClose: () => void;
}

export const ConvoyPanel: React.FC<ConvoyPanelProps> = ({
  connected,
  clientId,
  playerName,
  room,
  aiMembers,
  availableJobs,
  blockedIds,
  voiceStatus,
  errorMessage,
  onChangeName,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onAddAiDriver,
  onRemoveAiDriver,
  onStartConvoyMission,
  onStartSoloAiConvoy,
  onJoinVoice,
  onLeaveVoice,
  onToggleVoiceMute,
  onPushToTalk,
  onToggleBlock,
  onReportMember,
  onClose,
}) => {
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [selectedJobId, setSelectedJobId] = useState(availableJobs[0]?.id ?? '');

  const isLeader = room ? room.leaderId === clientId : true;
  const selectedJob = availableJobs.find((j) => j.id === selectedJobId) ?? availableJobs[0];
  const combinedMembers = [...(room?.members ?? []), ...aiMembers];
  const canAddAi = combinedMembers.length < 5;

  const handleCopyCode = async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/78 flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-md border border-amber-200/25 bg-[#17110d] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="font-display font-bold text-xl text-amber-300 leading-none">
                Convoy Multiplayer & AI Drivers
              </h2>
              <div className="text-[11px] text-[#cbb99f] mt-0.5">
                {connected ? 'Live server connected' : 'Connecting to convoy server…'} · Max 5 trucks · Private invite-only rooms
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-md border border-white/15 hover:bg-white/10 flex items-center justify-center text-[#f8f1e4]"
            aria-label="Close convoy panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto scroll-thin p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Left column: Private Room Controls + Member Roster */}
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="convoy-driver-name" className="text-xs font-medium text-[#e5d4ba]">
                Your Callsign
              </label>
              <input
                id="convoy-driver-name"
                value={playerName}
                onChange={(e) => onChangeName(e.target.value)}
                maxLength={24}
                className="rounded-sm border border-white/15 bg-[#120d0a] px-2.5 py-1.5 text-xs text-[#f8f1e4] focus:outline-none focus:border-amber-400 w-48"
              />
            </div>

            {!room ? (
              <div className="rounded-sm border border-amber-200/18 bg-[#120d0a] p-4 flex flex-col gap-3">
                <div className="text-xs font-semibold text-amber-300">Private Invite-Only Room</div>
                <button
                  onClick={onCreateRoom}
                  disabled={!connected}
                  className="w-full py-2.5 rounded-md bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-[#17110d] font-bold text-xs"
                >
                  Create Private Convoy Room
                </button>
                <div className="flex items-center gap-2">
                  <input
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
                    placeholder="Enter 6-char code"
                    className="flex-1 rounded-sm border border-white/15 bg-[#17110d] px-3 py-2 text-xs font-mono tracking-widest text-[#f8f1e4] placeholder:tracking-normal focus:outline-none focus:border-amber-400"
                  />
                  <button
                    onClick={() => onJoinRoom(joinCode)}
                    disabled={!connected || joinCode.length < 4}
                    className="px-4 py-2 rounded-md border border-amber-300/40 bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-45 text-amber-200 font-semibold text-xs whitespace-nowrap"
                  >
                    Join Room
                  </button>
                </div>
                {errorMessage && (
                  <div className="text-xs text-rose-300">{errorMessage}</div>
                )}
              </div>
            ) : (
              <div className="rounded-sm border border-amber-300/35 bg-[#120d0a] p-3.5 flex items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] text-[#cbb99f]">Invite Code (Private Room)</div>
                  <div className="font-mono text-2xl font-bold tracking-widest text-amber-300 tabular-nums">
                    {room.code}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleCopyCode}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-sm border border-white/15 bg-white/5 hover:bg-white/10 text-xs text-[#f8f1e4]"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    onClick={onLeaveRoom}
                    className="px-3 py-2 rounded-sm border border-rose-500/40 bg-rose-500/12 hover:bg-rose-500/22 text-xs text-rose-300"
                  >
                    Leave
                  </button>
                </div>
              </div>
            )}

            {/* Roster: Real Players + AI Teammates */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-amber-300 tabular-nums">
                  Convoy Roster ({combinedMembers.length}/5)
                </span>
                <button
                  onClick={onAddAiDriver}
                  disabled={!canAddAi}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-sm border border-amber-200/25 bg-white/5 hover:bg-white/10 disabled:opacity-40 text-[11px] font-medium text-[#f8f1e4]"
                >
                  <Bot className="w-3.5 h-3.5 text-amber-400" />
                  <span>Add AI Driver</span>
                </button>
              </div>

              <div className="divide-y divide-white/8 border-t border-b border-white/8">
                {combinedMembers.length === 0 && (
                  <div className="py-4 text-xs text-[#b5a48e]">
                    Create a room or add AI truck drivers to form a convoy with Hindi radio callouts.
                  </div>
                )}
                {combinedMembers.map((m) => {
                  const isMe = m.id === clientId;
                  const blocked = blockedIds.has(m.id);
                  return (
                    <div key={m.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-3 h-3 rounded-full shrink-0 border border-white/30"
                          style={{ backgroundColor: m.color }}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#f8f1e4] truncate">
                            {m.isLeader && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                            {m.isAi && <Bot className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                            <span className="truncate">
                              {m.name} {isMe ? '(You)' : ''}
                            </span>
                            {m.speaking && !blocked && (
                              <span className="text-[10px] text-emerald-300 font-bold">· Speaking</span>
                            )}
                          </div>
                          <div className="text-[10px] text-[#cbb99f] tabular-nums">
                            {m.status} · {Math.round(m.pose.progressRatio * 100)}% route · {m.pose.speedKmh} km/h
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {m.isAi ? (
                          <button
                            onClick={() => onRemoveAiDriver(m.id)}
                            className="px-2 py-1 rounded-sm text-[10px] border border-white/15 hover:bg-white/10 text-[#d5c3a8]"
                          >
                            Remove
                          </button>
                        ) : !isMe ? (
                          <>
                            <button
                              onClick={() => onToggleBlock(m.id)}
                              title={blocked ? 'Unblock voice' : 'Block voice'}
                              className={`p-1.5 rounded-sm border text-[10px] ${
                                blocked
                                  ? 'border-rose-400 bg-rose-500/20 text-rose-300'
                                  : 'border-white/15 hover:bg-white/10 text-[#d5c3a8]'
                              }`}
                            >
                              <Ban className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => onReportMember(m.id, m.name)}
                              title="Report player"
                              className="p-1.5 rounded-sm border border-white/15 hover:bg-rose-500/20 text-[#d5c3a8] hover:text-rose-300"
                            >
                              <Flag className="w-3.5 h-3.5" />
                            </button>
                          </>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right column: WebRTC Live Voice Chat + Shared Convoy Mission Picker */}
          <div className="flex flex-col gap-4">
            {/* Voice Chat Card */}
            <div className="rounded-sm border border-amber-200/18 bg-[#120d0a] p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                  <Radio className="w-4 h-4" />
                  <span>Live Voice Chat (WebRTC)</span>
                </div>
                <span className="flex items-center gap-1 text-[10px] text-emerald-300">
                  <ShieldCheck className="w-3 h-3" />
                  No recording
                </span>
              </div>
              <p className="text-[11px] text-[#cbb99f] leading-snug">
                Peer-to-peer Push-to-Talk voice strictly inside your private convoy room. Audio is never recorded or stored.
              </p>

              {!voiceStatus.joined ? (
                <button
                  onClick={onJoinVoice}
                  disabled={!room}
                  className="w-full py-2.5 rounded-md bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white font-bold text-xs flex items-center justify-center gap-2"
                >
                  <Mic className="w-4 h-4" />
                  <span>{room ? 'Allow Mic & Join Voice Chat' : 'Join/Create a Room First'}</span>
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onPointerDown={() => onPushToTalk(true)}
                    onPointerUp={() => onPushToTalk(false)}
                    onPointerLeave={() => onPushToTalk(false)}
                    onPointerCancel={() => onPushToTalk(false)}
                    className={`flex-1 py-2.5 px-3 rounded-md font-bold text-xs touch-none ${
                      voiceStatus.pushToTalkActive && !voiceStatus.muted
                        ? 'bg-emerald-500 text-[#0e1912]'
                        : 'bg-amber-500 text-[#17110d]'
                    }`}
                  >
                    {voiceStatus.pushToTalkActive && !voiceStatus.muted ? 'Speaking…' : 'Hold to Talk (PTT)'}
                  </button>
                  <button
                    onClick={onToggleVoiceMute}
                    className={`px-3 py-2.5 rounded-md border text-xs font-medium flex items-center gap-1.5 ${
                      voiceStatus.muted
                        ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                        : 'border-white/15 bg-white/5 text-[#f8f1e4]'
                    }`}
                  >
                    {voiceStatus.muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                    <span>{voiceStatus.muted ? 'Unmute' : 'Mute'}</span>
                  </button>
                  <button
                    onClick={onLeaveVoice}
                    className="px-3 py-2.5 rounded-md border border-rose-500/40 bg-rose-500/12 text-rose-200 text-xs font-medium flex items-center gap-1.5"
                  >
                    <PhoneOff className="w-4 h-4" />
                    <span>Leave</span>
                  </button>
                </div>
              )}

              {voiceStatus.error && (
                <div className="text-[11px] text-rose-300">{voiceStatus.error}</div>
              )}
              {voiceStatus.hasTurnServer ? (
                <div className="text-[10px] text-emerald-300/90">
                  TURN Relay Ready · 5-truck group voice configured for strict mobile 4G/5G networks.
                </div>
              ) : (
                <div className="text-[10px] text-[#cbb99f] leading-relaxed">
                  <span className="font-semibold text-amber-300">STUN Testing Mode</span> · 5-truck voice works without TURN credentials on Wi-Fi or open networks. Add optional <span className="font-mono text-[#f8f1e4]">TURN_URL</span>, <span className="font-mono text-[#f8f1e4]">TURN_USERNAME</span>, and <span className="font-mono text-[#f8f1e4]">TURN_CREDENTIAL</span> in server env later for full 4G/5G production relay.
                </div>
              )}
            </div>

            {/* Shared Convoy Mission Launcher */}
            <div className="rounded-sm border border-amber-200/18 bg-[#120d0a] p-4 flex flex-col gap-3">
              <div className="text-xs font-semibold text-amber-300">Shared Convoy Mission</div>
              <div className="max-h-48 overflow-y-auto scroll-thin divide-y divide-white/8">
                {availableJobs.slice(0, 6).map((job) => {
                  const dest = DISTRICT_BY_ID[job.toDistrictId];
                  const active = selectedJob?.id === job.id;
                  return (
                    <button
                      key={job.id}
                      onClick={() => setSelectedJobId(job.id)}
                      className={`w-full text-left py-2 px-2 rounded-sm ${
                        active ? 'bg-amber-500/18' : 'hover:bg-white/5'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#f8f1e4]">
                          {DISTRICT_BY_ID[job.fromDistrictId]?.name} → {dest?.name}
                        </span>
                        <span className="font-mono text-emerald-300 tabular-nums">
                          ₹{job.reward.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div className="text-[10px] text-[#cbb99f] tabular-nums">
                        {CARGO_BY_ID[job.cargoId].name} · {job.highway} · {job.distanceKm} km
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedJob && (
                <button
                  onClick={() =>
                    room ? onStartConvoyMission(selectedJob) : onStartSoloAiConvoy(selectedJob)
                  }
                  disabled={Boolean(room && !isLeader)}
                  className="w-full py-2.5 rounded-md bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-[#17110d] font-bold text-xs"
                >
                  {room
                    ? isLeader
                      ? 'Launch Convoy Mission for All'
                      : 'Waiting for Convoy Leader…'
                    : 'Drive Mission with AI Teammates'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
