/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ConvoyPanel } from './components/ConvoyPanel';
import { DrivingHUD } from './components/DrivingHUD';
import { GarageModal } from './components/GarageModal';
import { CareerJobsModal, OutcomeModal, PauseModal, SettingsModal } from './components/Modals';
import { RajasthanMapModal } from './components/RajasthanMapModal';
import { OfflineIndicator } from './components/PWAInstallButton';
import { TitleScreen } from './components/TitleScreen';
import { ConvoyClient } from './convoy/convoyClient';
import { createAiMember, speakHindiCallout } from './convoy/hindiVoiceLines';
import { ConvoyVoiceManager } from './convoy/voiceManager';
import type { ActiveRadioCallout, ConvoyMember, ConvoyRoomState } from './convoy/types';
import { DISTRICT_BY_ID, getConnectedRoutes } from './data/rajasthanMap';
import {
  CARGO_BY_ID,
  createFreeDriveJob,
  DECOR_STYLES,
  generateJobsForDistrict,
  getUpgradeCost,
  TRUCK_BY_ID,
  WHEEL_STYLES,
} from './data/trucksAndCargo';
import { truckAudio } from './game/audio';
import { RajasthanTruckEngine } from './game/engine';
import { clearSaveState, loadSaveState, persistSaveState } from './game/storage';
import type {
  DecorStyleId,
  DeliveryOutcome,
  DrivingInputState,
  DrivingTelemetry,
  GameScreen,
  GameSettings,
  MissionJob,
  NearbyZoneType,
  SaveState,
  TruckId,
  WheelStyleId,
} from './game/types';

const DEFAULT_TELEMETRY: DrivingTelemetry = {
  speedKmh: 0,
  rpmRatio: 0.15,
  gear: 1,
  fuelL: 65,
  fuelCapacityL: 65,
  damagePct: 0,
  distanceRemainingKm: 115,
  distanceTraveledKm: 0,
  totalRouteKm: 115,
  elapsedSec: 0,
  timeLimitSec: 180,
  headingDeg: 0,
  progressRatio: 0,
  lateralOffsetM: 0,
  nearbyZone: 'none',
  nearbyZoneLabel: '',
  headlightsOn: false,
  cameraMode: 'chase',
  inReverseBayBonus: false,
  isDaytime: true,
  timeHour: 8.5,
  offRoad: false,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RajasthanTruckEngine | null>(null);
  const saveRef = useRef<SaveState>(loadSaveState());

  const [save, setSave] = useState<SaveState>(saveRef.current);
  const [screen, setScreen] = useState<GameScreen>('title');
  const [activeJob, setActiveJob] = useState<MissionJob | null>(null);
  const [telemetry, setTelemetry] = useState<DrivingTelemetry>(DEFAULT_TELEMETRY);
  const [zonePrompt, setZonePrompt] = useState<{ zone: NearbyZoneType; label: string }>({
    zone: 'none',
    label: '',
  });
  const [showJobsModal, setShowJobsModal] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showMapOverlay, setShowMapOverlay] = useState(false);
  const [paused, setPaused] = useState(false);
  const [outcome, setOutcome] = useState<DeliveryOutcome | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Multiplayer + AI Convoy State
  const convoyClientRef = useRef<ConvoyClient | null>(null);
  const voiceRef = useRef<ConvoyVoiceManager | null>(null);
  const [convoyConnected, setConvoyConnected] = useState(false);
  const [convoyClientId, setConvoyClientId] = useState('');
  const [convoyRoom, setConvoyRoom] = useState<ConvoyRoomState | null>(null);
  const [aiMembers, setAiMembers] = useState<ConvoyMember[]>([]);
  const [showConvoyPanel, setShowConvoyPanel] = useState(false);
  const [convoyError, setConvoyError] = useState<string | null>(null);
  const [playerCallsign, setPlayerCallsign] = useState<string>(() => saveRef.current.companyName.slice(0, 18) || 'Rajasthani Driver');
  const [blockedIds, setBlockedIds] = useState<Set<string>>(new Set());
  const [radioCallout, setRadioCallout] = useState<ActiveRadioCallout | null>(null);
  const [voiceStatus, setVoiceStatus] = useState<{
    joined: boolean;
    muted: boolean;
    pushToTalkActive: boolean;
    hasTurnServer: boolean;
    error: string | null;
  }>({ joined: false, muted: false, pushToTalkActive: false, hasTurnServer: false, error: null });

  const flashToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  const commitSave = useCallback((updater: (prev: SaveState) => SaveState) => {
    setSave((prev) => {
      const next = updater(prev);
      saveRef.current = next;
      persistSaveState(next);
      return next;
    });
  }, []);

  // Initialize isolated Three.js engine once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;
    const initial = saveRef.current;
    const engine = new RajasthanTruckEngine(
      mount,
      initial.selectedTruckId,
      initial.truckConfigs[initial.selectedTruckId],
      initial.settings,
      {
        onTelemetry: (t) => setTelemetry(t),
        onZonePrompt: (zone, label) => setZonePrompt({ zone, label }),
        onEnterDistrict: (districtId) => {
          const dName = DISTRICT_BY_ID[districtId]?.name ?? districtId;
          commitSave((prev) => ({
            ...prev,
            currentDistrictId: districtId,
            unlockedDistrictIds: Array.from(new Set([...prev.unlockedDistrictIds, districtId])),
            visitedDistrictIds: Array.from(new Set([...(prev.visitedDistrictIds ?? ['bikaner']), districtId])),
          }));
          flashToast(`Entered ${dName} District! Marked on Map`);
        },
        onFuelOrDamageChange: (fuelL, damagePct) => {
          commitSave((prev) => {
            const tid = prev.selectedTruckId;
            return {
              ...prev,
              truckConfigs: {
                ...prev.truckConfigs,
                [tid]: {
                  ...prev.truckConfigs[tid],
                  fuel: Math.max(0, Math.round(fuelL * 10) / 10),
                  damage: Math.min(100, Math.round(damagePct)),
                },
              },
            };
          });
        },
        onLocalPose: (pose) => {
          convoyClientRef.current?.sendPoseThrottled(pose);
        },
        onAiConvoyUpdate: (members) => {
          setAiMembers(members);
        },
        onAiVoiceCallout: (driverName, line) => {
          setRadioCallout({
            driverName,
            hindi: line.hindi,
            roman: line.roman,
            english: line.english,
            timestamp: Date.now(),
          });
          speakHindiCallout(line, saveRef.current.settings.muted);
          window.setTimeout(() => {
            setRadioCallout((prev) => (prev && Date.now() - prev.timestamp >= 4400 ? null : prev));
          }, 4600);
        },
        onDeliveryComplete: (rawOutcome) => {
          convoyClientRef.current?.reportMissionComplete(rawOutcome.success, rawOutcome.totalReward);
          if (rawOutcome.success) {
            const newlyUnlocked: string[] = [];
            commitSave((prev) => {
              const unlockedSet = new Set(prev.unlockedDistrictIds);
              if (!unlockedSet.has(rawOutcome.job.toDistrictId)) {
                unlockedSet.add(rawOutcome.job.toDistrictId);
                newlyUnlocked.push(rawOutcome.job.toDistrictId);
              }
              // Unlock neighbor districts connected to destination progressively
              const neighbors = getConnectedRoutes(rawOutcome.job.toDistrictId);
              for (const n of neighbors.slice(0, 2)) {
                if (!unlockedSet.has(n.neighborId)) {
                  unlockedSet.add(n.neighborId);
                  newlyUnlocked.push(n.neighborId);
                }
              }
              const fromName = DISTRICT_BY_ID[rawOutcome.job.fromDistrictId]?.name ?? rawOutcome.job.fromDistrictId;
              const toName = DISTRICT_BY_ID[rawOutcome.job.toDistrictId]?.name ?? rawOutcome.job.toDistrictId;
              const cargoName = CARGO_BY_ID[rawOutcome.job.cargoId]?.name ?? 'Cargo';

              const landmarkKey = `${rawOutcome.job.toDistrictId}:${rawOutcome.job.destinationLandmark}`;
              return {
                ...prev,
                money: prev.money + rawOutcome.totalReward,
                xp: prev.xp + rawOutcome.xpEarned,
                currentDistrictId: rawOutcome.job.toDistrictId,
                unlockedDistrictIds: Array.from(unlockedSet),
                visitedDistrictIds: Array.from(
                  new Set([...(prev.visitedDistrictIds ?? ['bikaner']), rawOutcome.job.toDistrictId])
                ),
                visitedLandmarks: Array.from(
                  new Set([...(prev.visitedLandmarks ?? []), landmarkKey])
                ),
                completedMissions: prev.completedMissions + (rawOutcome.job.isFreeDrive ? 0 : 1),
                totalDistanceKm: prev.totalDistanceKm + rawOutcome.job.distanceKm,
                missionHistory: rawOutcome.job.isFreeDrive
                  ? prev.missionHistory
                  : [
                      {
                        id: `${Date.now()}`,
                        fromName,
                        toName,
                        cargoName,
                        reward: rawOutcome.totalReward,
                        xp: rawOutcome.xpEarned,
                        damagePct: rawOutcome.damageTaken,
                        timestamp: Date.now(),
                      },
                      ...prev.missionHistory.slice(0, 19),
                    ],
              };
            });
            setOutcome({ ...rawOutcome, newlyUnlockedDistrictIds: newlyUnlocked });
          } else {
            setOutcome(rawOutcome);
          }
        },
      }
    );
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [commitSave]);

  // Connect real-time Convoy WebSocket & WebRTC Voice manager
  useEffect(() => {
    const client = new ConvoyClient({
      onWelcome: (id) => setConvoyClientId(id),
      onConnectionChange: (conn) => setConvoyConnected(conn),
      onRoomState: (room) => {
        setConvoyRoom(room);
        setConvoyError(null);
        const myId = client.getClientId();
        engineRef.current?.syncRemoteConvoyMembers(room.members, myId);
        voiceRef.current?.syncPeers(room.members.filter((m) => m.id !== myId).map((m) => m.id));
      },
      onRoomLeft: () => {
        setConvoyRoom(null);
        engineRef.current?.syncRemoteConvoyMembers([], '');
        voiceRef.current?.leave();
      },
      onError: (msg) => {
        setConvoyError(msg);
        flashToast(msg);
      },
      onRemotePose: (memberId, pose) => {
        engineRef.current?.updateRemoteTruckPose(memberId, pose);
        setConvoyRoom((prev) =>
          prev
            ? {
                ...prev,
                members: prev.members.map((m) => (m.id === memberId ? { ...m, pose } : m)),
              }
            : prev
        );
      },
      onMissionStarted: (job) => {
        const s = saveRef.current;
        const spec = TRUCK_BY_ID[s.selectedTruckId];
        const cfg = {
          ...s.truckConfigs[s.selectedTruckId],
          fuel: Math.max(spec.fuelCapacityL * 0.55, s.truckConfigs[s.selectedTruckId].fuel),
        };
        setActiveJob(job);
        setOutcome(null);
        setPaused(false);
        setShowConvoyPanel(false);
        setShowJobsModal(false);
        setShowMapOverlay(false);
        setScreen('playing');
        engineRef.current?.startMission(job, s.selectedTruckId, cfg);
        flashToast(`Convoy mission started: ${DISTRICT_BY_ID[job.toDistrictId]?.name}`);
      },
      onVoiceState: (memberId, joined, speaking) => {
        setConvoyRoom((prev) =>
          prev
            ? {
                ...prev,
                members: prev.members.map((m) =>
                  m.id === memberId ? { ...m, voiceJoined: joined, speaking } : m
                ),
              }
            : prev
        );
      },
      onRtcSignal: (msg) => {
        void voiceRef.current?.handleSignal(msg);
      },
      onSafetyReported: (reportId) => {
        flashToast(`Report submitted (${reportId}). Thank you.`);
      },
    });
    const voice = new ConvoyVoiceManager({
      sendSignal: (msg) => client.send(msg),
      sendVoiceState: (joined, speaking) => client.sendVoiceState(joined, speaking),
      onStatusChange: (status) => setVoiceStatus(status),
    });
    convoyClientRef.current = client;
    voiceRef.current = voice;
    void voice.fetchIceConfig();
    client.connect();

    return () => {
      voice.leave();
      client.disconnect();
      convoyClientRef.current = null;
      voiceRef.current = null;
    };
  }, [flashToast]);

  const currentJobs = useMemo(() => {
    const tier = TRUCK_BY_ID[save.selectedTruckId].tier;
    return generateJobsForDistrict(save.currentDistrictId, tier, save.completedMissions);
  }, [save.currentDistrictId, save.selectedTruckId, save.completedMissions]);

  const startJob = useCallback(
    (job: MissionJob) => {
      const s = saveRef.current;
      const spec = TRUCK_BY_ID[s.selectedTruckId];
      const cfg = {
        ...s.truckConfigs[s.selectedTruckId],
        fuel: Math.max(spec.fuelCapacityL * 0.45, s.truckConfigs[s.selectedTruckId].fuel),
      };
      setActiveJob(job);
      setOutcome(null);
      setPaused(false);
      setShowJobsModal(false);
      setShowMapOverlay(false);
      setZonePrompt({ zone: 'none', label: '' });
      setScreen('playing');
      engineRef.current?.startMission(job, s.selectedTruckId, cfg);
    },
    []
  );

  const handleEnterTitle = useCallback(() => {
    setScreen('title');
    setPaused(false);
    setOutcome(null);
    setShowMapOverlay(false);
    setShowJobsModal(false);
    engineRef.current?.setMode('title');
    const s = saveRef.current;
    engineRef.current?.rebuildTruck(s.selectedTruckId, s.truckConfigs[s.selectedTruckId], 'parcels');
  }, []);

  const handleOpenGarage = useCallback(() => {
    setScreen('garage');
    setPaused(false);
    setOutcome(null);
    setShowMapOverlay(false);
    setShowJobsModal(false);
    engineRef.current?.setMode('garage');
    const s = saveRef.current;
    engineRef.current?.rebuildTruck(s.selectedTruckId, s.truckConfigs[s.selectedTruckId], 'parcels');
  }, []);

  // Keyboard shortcuts for Title / Pause
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        if (showSettings) setShowSettings(false);
        else if (showMapOverlay) setShowMapOverlay(false);
        else if (showJobsModal) setShowJobsModal(false);
        else if (screen === 'playing' && !outcome) {
          setPaused((p) => {
            const next = !p;
            engineRef.current?.setPaused(next);
            return next;
          });
        }
      } else if (e.code === 'Enter' && screen === 'title' && !showJobsModal && !showSettings && !showMapOverlay) {
        setShowJobsModal(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, showSettings, showMapOverlay, showJobsModal, outcome]);

  // Garage actions
  const handleSelectTruck = useCallback(
    (truckId: TruckId) => {
      commitSave((prev) => ({ ...prev, selectedTruckId: truckId }));
      const cfg = saveRef.current.truckConfigs[truckId];
      engineRef.current?.rebuildTruck(truckId, cfg, 'parcels');
    },
    [commitSave]
  );

  const handleBuyTruck = useCallback(
    (truckId: TruckId) => {
      const spec = TRUCK_BY_ID[truckId];
      if (saveRef.current.money < spec.price || saveRef.current.xp < spec.unlockXp) return;
      commitSave((prev) => ({
        ...prev,
        money: prev.money - spec.price,
        ownedTruckIds: prev.ownedTruckIds.includes(truckId)
          ? prev.ownedTruckIds
          : [...prev.ownedTruckIds, truckId],
        selectedTruckId: truckId,
      }));
      truckAudio.playSuccessChime();
      engineRef.current?.rebuildTruck(truckId, saveRef.current.truckConfigs[truckId], 'parcels');
      flashToast(`Purchased ${spec.name}`);
    },
    [commitSave, flashToast]
  );

  const handleChangeColor = useCallback(
    (truckId: TruckId, hex: string) => {
      commitSave((prev) => ({
        ...prev,
        truckConfigs: {
          ...prev.truckConfigs,
          [truckId]: { ...prev.truckConfigs[truckId], color: hex },
        },
      }));
      engineRef.current?.rebuildTruck(truckId, { ...saveRef.current.truckConfigs[truckId], color: hex }, 'parcels');
    },
    [commitSave]
  );

  const handleUpgrade = useCallback(
    (truckId: TruckId, kind: 'engine' | 'brake') => {
      const cfg = saveRef.current.truckConfigs[truckId];
      const lvl = kind === 'engine' ? cfg.engineLevel : cfg.brakeLevel;
      const cost = getUpgradeCost(lvl, kind);
      if (lvl >= 4 || saveRef.current.money < cost) return;
      commitSave((prev) => ({
        ...prev,
        money: prev.money - cost,
        truckConfigs: {
          ...prev.truckConfigs,
          [truckId]: {
            ...prev.truckConfigs[truckId],
            engineLevel: kind === 'engine' ? lvl + 1 : prev.truckConfigs[truckId].engineLevel,
            brakeLevel: kind === 'brake' ? lvl + 1 : prev.truckConfigs[truckId].brakeLevel,
          },
        },
      }));
      truckAudio.playServiceChime();
      flashToast(`${kind === 'engine' ? 'Engine' : 'Brakes'} upgraded to Level ${lvl + 1}`);
    },
    [commitSave, flashToast]
  );

  const handleSelectWheel = useCallback(
    (truckId: TruckId, style: WheelStyleId) => {
      const spec = WHEEL_STYLES.find((w) => w.id === style)!;
      const cur = saveRef.current.truckConfigs[truckId];
      if (cur.wheelStyle === style) return;
      if (saveRef.current.money < spec.price) {
        flashToast('Not enough rupees for these wheels.');
        return;
      }
      commitSave((prev) => ({
        ...prev,
        money: prev.money - spec.price,
        truckConfigs: {
          ...prev.truckConfigs,
          [truckId]: { ...prev.truckConfigs[truckId], wheelStyle: style },
        },
      }));
      engineRef.current?.rebuildTruck(truckId, { ...saveRef.current.truckConfigs[truckId], wheelStyle: style }, 'parcels');
      truckAudio.playServiceChime();
    },
    [commitSave, flashToast]
  );

  const handleSelectDecor = useCallback(
    (truckId: TruckId, style: DecorStyleId) => {
      const spec = DECOR_STYLES.find((d) => d.id === style)!;
      const cur = saveRef.current.truckConfigs[truckId];
      if (cur.decorStyle === style) return;
      if (saveRef.current.money < spec.price) {
        flashToast('Not enough rupees for this decoration.');
        return;
      }
      commitSave((prev) => ({
        ...prev,
        money: prev.money - spec.price,
        truckConfigs: {
          ...prev.truckConfigs,
          [truckId]: { ...prev.truckConfigs[truckId], decorStyle: style },
        },
      }));
      engineRef.current?.rebuildTruck(truckId, { ...saveRef.current.truckConfigs[truckId], decorStyle: style }, 'parcels');
      truckAudio.playServiceChime();
    },
    [commitSave, flashToast]
  );

  const handleRepairTruck = useCallback(
    (truckId: TruckId) => {
      const cfg = saveRef.current.truckConfigs[truckId];
      const cost = Math.round(cfg.damage * 45);
      if (cfg.damage <= 0 || saveRef.current.money < cost) return;
      commitSave((prev) => ({
        ...prev,
        money: prev.money - cost,
        truckConfigs: {
          ...prev.truckConfigs,
          [truckId]: { ...prev.truckConfigs[truckId], damage: 0 },
        },
      }));
      truckAudio.playServiceChime();
      flashToast('Truck repaired to 100%');
    },
    [commitSave, flashToast]
  );

  const handleRefuelTruck = useCallback(
    (truckId: TruckId) => {
      const spec = TRUCK_BY_ID[truckId];
      const cfg = saveRef.current.truckConfigs[truckId];
      const missing = Math.max(0, Math.round(spec.fuelCapacityL - cfg.fuel));
      const cost = Math.round(missing * 92);
      if (missing <= 0 || saveRef.current.money < cost) return;
      commitSave((prev) => ({
        ...prev,
        money: prev.money - cost,
        truckConfigs: {
          ...prev.truckConfigs,
          [truckId]: { ...prev.truckConfigs[truckId], fuel: spec.fuelCapacityL },
        },
      }));
      truckAudio.playServiceChime();
      flashToast('Diesel tank topped up!');
    },
    [commitSave, flashToast]
  );

  const handleUpdateSettings = useCallback(
    (next: GameSettings) => {
      commitSave((prev) => ({ ...prev, settings: next }));
      engineRef.current?.applySettings(next);
    },
    [commitSave]
  );

  const handleZoneAction = useCallback(
    (zone: NearbyZoneType) => {
      const tid = saveRef.current.selectedTruckId;
      const spec = TRUCK_BY_ID[tid];
      if (zone === 'petrol') {
        const missing = Math.max(0, Math.round(spec.fuelCapacityL - telemetry.fuelL));
        const cost = Math.min(saveRef.current.money, Math.round(missing * 80));
        commitSave((prev) => ({
          ...prev,
          money: Math.max(0, prev.money - cost),
          truckConfigs: {
            ...prev.truckConfigs,
            [tid]: { ...prev.truckConfigs[tid], fuel: spec.fuelCapacityL },
          },
        }));
        engineRef.current?.refuelFull();
        flashToast(`Refueled at Highway Pump (−₹${cost})`);
      } else if (zone === 'dhaba') {
        commitSave((prev) => ({
          ...prev,
          truckConfigs: {
            ...prev.truckConfigs,
            [tid]: {
              ...prev.truckConfigs[tid],
              damage: Math.max(0, prev.truckConfigs[tid].damage - 15),
            },
          },
        }));
        engineRef.current?.emergencyBoostFuelAndRepair();
        flashToast('Dhaba tea break! Fuel & condition restored.');
      }
    },
    [commitSave, flashToast, telemetry.fuelL]
  );

  const handleTouchInput = useCallback((partial: Partial<DrivingInputState>) => {
    truckAudio.unlock();
    engineRef.current?.setTouchInput(partial);
  }, []);

  const handleClaimAdBonus = useCallback(() => {
    commitSave((prev) => ({
      ...prev,
      money: prev.money + 2500,
      lastAdBonusAt: Date.now(),
    }));
    truckAudio.playSuccessChime();
    flashToast('Optional rewarded ad bonus: +₹2,500!');
  }, [commitSave, flashToast]);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#120d0a]">
      {/* Isolated full-viewport WebGL container */}
      <div ref={canvasMountRef} className="fixed inset-0 w-full h-full" />

      {/* Title Screen Main Menu */}
      {screen === 'title' && (
        <TitleScreen
          save={save}
          onStartCareer={() => setShowJobsModal(true)}
          onFreeDrive={() => {
            const firstRoute = getConnectedRoutes(save.currentDistrictId)[0];
            const destId = firstRoute?.neighborId ?? 'nagaur';
            startJob(createFreeDriveJob(save.currentDistrictId, destId));
          }}
          onOpenConvoy={() => setShowConvoyPanel(true)}
          onOpenMap={() => setShowMapOverlay(true)}
          onOpenGarage={handleOpenGarage}
          onOpenSettings={() => setShowSettings(true)}
        />
      )}

      {/* Active Driving HUD */}
      {screen === 'playing' && activeJob && (
        <DrivingHUD
          job={activeJob}
          telemetry={telemetry}
          money={save.money}
          transmission={save.settings.transmission}
          muted={save.settings.muted}
          zonePrompt={zonePrompt}
          convoyMembers={[...(convoyRoom?.members ?? []), ...aiMembers]}
          voiceJoined={voiceStatus.joined}
          voiceMuted={voiceStatus.muted}
          pttActive={voiceStatus.pushToTalkActive}
          radioCallout={radioCallout}
          onTouchInput={handleTouchInput}
          onShiftGear={(v) => engineRef.current?.shiftGear(v)}
          onCycleCamera={() => engineRef.current?.cycleCamera()}
          onToggleHeadlights={() => engineRef.current?.toggleHeadlights()}
          onToggleMute={() => handleUpdateSettings({ ...save.settings, muted: !save.settings.muted })}
          onOpenMap={() => {
            setPaused(true);
            engineRef.current?.setPaused(true);
            setShowMapOverlay(true);
          }}
          onOpenConvoy={() => setShowConvoyPanel(true)}
          onPushToTalk={(active) => voiceRef.current?.setPushToTalk(active)}
          onToggleVoiceMute={() => voiceRef.current?.setMuted(!voiceStatus.muted)}
          onPause={() => {
            setPaused(true);
            engineRef.current?.setPaused(true);
          }}
          onZoneAction={handleZoneAction}
        />
      )}

      {/* Live 3D Garage Overlay */}
      {screen === 'garage' && (
        <GarageModal
          save={save}
          onSelectTruck={handleSelectTruck}
          onBuyTruck={handleBuyTruck}
          onChangeColor={handleChangeColor}
          onUpgradeEngine={(id) => handleUpgrade(id, 'engine')}
          onUpgradeBrake={(id) => handleUpgrade(id, 'brake')}
          onSelectWheel={handleSelectWheel}
          onSelectDecor={handleSelectDecor}
          onRepairTruck={handleRepairTruck}
          onRefuelTruck={handleRefuelTruck}
          onClaimAdBonus={handleClaimAdBonus}
          onBack={handleEnterTitle}
        />
      )}

      {/* Interactive 41-District Rajasthan Map */}
      {showMapOverlay && (
        <RajasthanMapModal
          save={save}
          activeJob={screen === 'playing' ? activeJob : null}
          telemetry={screen === 'playing' ? telemetry : null}
          convoyMembers={[...(convoyRoom?.members ?? []), ...aiMembers]}
          convoyMission={convoyRoom?.activeMission ?? activeJob}
          onAcceptJob={(job) => startJob(job)}
          onClose={() => {
            setShowMapOverlay(false);
            if (screen === 'playing' && !outcome) {
              setPaused(false);
              engineRef.current?.setPaused(false);
            }
          }}
        />
      )}

      {/* Multiplayer + AI Convoy Lobby & Voice Chat Panel */}
      {showConvoyPanel && (
        <ConvoyPanel
          connected={convoyConnected}
          clientId={convoyClientId}
          playerName={playerCallsign}
          room={convoyRoom}
          aiMembers={aiMembers}
          availableJobs={currentJobs}
          blockedIds={blockedIds}
          voiceStatus={voiceStatus}
          errorMessage={convoyError}
          onChangeName={(name) => {
            setPlayerCallsign(name);
            convoyClientRef.current?.updateMember({ name });
          }}
          onCreateRoom={() => {
            const cfg = saveRef.current.truckConfigs[saveRef.current.selectedTruckId];
            convoyClientRef.current?.createRoom(playerCallsign, saveRef.current.selectedTruckId, cfg.color);
          }}
          onJoinRoom={(code) => {
            const cfg = saveRef.current.truckConfigs[saveRef.current.selectedTruckId];
            convoyClientRef.current?.joinRoom(code, playerCallsign, saveRef.current.selectedTruckId, cfg.color);
          }}
          onLeaveRoom={() => {
            convoyClientRef.current?.leaveRoom();
            voiceRef.current?.leave();
          }}
          onAddAiDriver={() => {
            setAiMembers((prev) => {
              const roomCount = convoyRoom?.members.length ?? 1;
              if (prev.length + roomCount >= 5) return prev;
              const next = [...prev, createAiMember(prev.length)];
              engineRef.current?.setAiConvoyDrivers(next);
              return next;
            });
          }}
          onRemoveAiDriver={(id) => {
            setAiMembers((prev) => {
              const next = prev.filter((a) => a.id !== id);
              engineRef.current?.setAiConvoyDrivers(next);
              return next;
            });
          }}
          onStartConvoyMission={(job) => {
            convoyClientRef.current?.startConvoyMission(job);
          }}
          onStartSoloAiConvoy={(job) => {
            if (aiMembers.length === 0) {
              const seeded = [createAiMember(0), createAiMember(1)];
              setAiMembers(seeded);
              engineRef.current?.setAiConvoyDrivers(seeded);
            }
            setShowConvoyPanel(false);
            startJob(job);
          }}
          onJoinVoice={() => {
            const peers = (convoyRoom?.members ?? [])
              .filter((m) => m.id !== convoyClientId && !blockedIds.has(m.id))
              .map((m) => m.id);
            void voiceRef.current?.join(peers);
          }}
          onLeaveVoice={() => voiceRef.current?.leave()}
          onToggleVoiceMute={() => voiceRef.current?.setMuted(!voiceStatus.muted)}
          onPushToTalk={(active) => voiceRef.current?.setPushToTalk(active)}
          onToggleBlock={(memberId) => {
            setBlockedIds((prev) => {
              const next = new Set(prev);
              const willBlock = !next.has(memberId);
              if (willBlock) next.add(memberId);
              else next.delete(memberId);
              voiceRef.current?.setBlocked(memberId, willBlock);
              flashToast(willBlock ? 'Player voice blocked.' : 'Player voice unblocked.');
              return next;
            });
          }}
          onReportMember={(memberId, name) => {
            convoyClientRef.current?.reportPlayer(memberId, `Reported convoy member ${name}`);
          }}
          onClose={() => setShowConvoyPanel(false)}
        />
      )}

      {/* Career Job Dispatch Board */}
      {showJobsModal && (
        <CareerJobsModal
          currentDistrictId={save.currentDistrictId}
          jobs={currentJobs}
          onAcceptJob={(job) => startJob(job)}
          onOpenMap={() => {
            setShowJobsModal(false);
            setShowMapOverlay(true);
          }}
          onClose={() => setShowJobsModal(false)}
        />
      )}

      {/* Settings Modal */}
      {showSettings && (
        <SettingsModal
          settings={save.settings}
          companyName={save.companyName}
          onUpdateSettings={handleUpdateSettings}
          onUpdateCompanyName={(companyName) => commitSave((prev) => ({ ...prev, companyName }))}
          onResetSave={() => {
            const fresh = clearSaveState();
            saveRef.current = fresh;
            setSave(fresh);
            engineRef.current?.applySettings(fresh.settings);
            engineRef.current?.rebuildTruck(fresh.selectedTruckId, fresh.truckConfigs[fresh.selectedTruckId], 'parcels');
            setShowSettings(false);
            handleEnterTitle();
            flashToast('Career save reset to Bikaner.');
          }}
          onClose={() => setShowSettings(false)}
        />
      )}

      {/* Pause Modal */}
      {paused && !showMapOverlay && !showSettings && screen === 'playing' && !outcome && (
        <PauseModal
          onResume={() => {
            setPaused(false);
            engineRef.current?.setPaused(false);
          }}
          onRestart={() => activeJob && startJob(activeJob)}
          onOpenSettings={() => setShowSettings(true)}
          onMainMenu={handleEnterTitle}
        />
      )}

      {/* Delivery Outcome Modal */}
      {outcome && (
        <OutcomeModal
          outcome={outcome}
          save={save}
          onNextJobs={() => {
            setOutcome(null);
            setScreen('title');
            engineRef.current?.setMode('title');
            setShowJobsModal(true);
          }}
          onOpenGarage={handleOpenGarage}
          onRetry={() => activeJob && startJob(activeJob)}
          onWatchAdRescue={() => {
            if (!activeJob) return;
            const tid = save.selectedTruckId;
            const spec = TRUCK_BY_ID[tid];
            commitSave((prev) => ({
              ...prev,
              truckConfigs: {
                ...prev.truckConfigs,
                [tid]: {
                  ...prev.truckConfigs[tid],
                  fuel: spec.fuelCapacityL * 0.7,
                  damage: Math.max(0, prev.truckConfigs[tid].damage - 50),
                },
              },
            }));
            flashToast('Tow service & diesel rescue complete!');
            startJob(activeJob);
          }}
          onMainMenu={handleEnterTitle}
        />
      )}

      {/* Toast Feedback Banner */}
      {toast && (
        <div className="pointer-events-none fixed top-16 left-1/2 -translate-x-1/2 z-50 rounded-md border border-amber-400/50 bg-[#17110d]/95 px-4 py-2 text-xs font-semibold text-amber-200 shadow-lg whitespace-nowrap">
          {toast}
        </div>
      )}

      {/* Offline Connectivity Banner */}
      <OfflineIndicator />
    </div>
  );
}
