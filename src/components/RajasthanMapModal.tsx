import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Landmark,
  Lock,
  Minus,
  Navigation,
  Plus,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import {
  DISTRICT_BY_ID,
  DISTRICT_COORDS,
  DIVISION_META,
  getConnectedRoutes,
  MAP_HEIGHT,
  MAP_WIDTH,
  RAJASTHAN_BORDER_POINTS,
  RAJASTHAN_DISTRICTS,
  RAJASTHAN_ROUTES,
} from '../data/rajasthanMap';
import { CARGO_BY_ID, createFreeDriveJob, generateJobsForDistrict, TRUCK_BY_ID } from '../data/trucksAndCargo';
import type { DrivingTelemetry, MissionJob, SaveState } from '../game/types';
import type { ConvoyMember } from '../convoy/types';

interface RajasthanMapModalProps {
  save: SaveState;
  activeJob?: MissionJob | null;
  telemetry?: DrivingTelemetry | null;
  convoyMembers?: ConvoyMember[];
  convoyMission?: MissionJob | null;
  onAcceptJob: (job: MissionJob) => void;
  onClose: () => void;
}

export const RajasthanMapModal: React.FC<RajasthanMapModalProps> = ({
  save,
  activeJob = null,
  telemetry = null,
  convoyMembers = [],
  convoyMission = null,
  onAcceptJob,
  onClose,
}) => {
  const [selectedId, setSelectedId] = useState<string>(save.currentDistrictId);
  const [search, setSearch] = useState('');
  const [zoom, setZoom] = useState(1.0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ active: boolean; sx: number; sy: number; px: number; py: number }>({
    active: false,
    sx: 0,
    sy: 0,
    px: 0,
    py: 0,
  });

  const unlockedSet = useMemo(() => new Set(save.unlockedDistrictIds), [save.unlockedDistrictIds]);
  const visitedSet = useMemo(() => new Set(save.visitedDistrictIds ?? [save.currentDistrictId]), [save.visitedDistrictIds, save.currentDistrictId]);
  const visitedLandmarkSet = useMemo(() => new Set(save.visitedLandmarks ?? []), [save.visitedLandmarks]);
  const truckTier = TRUCK_BY_ID[save.selectedTruckId].tier;

  const jobsFromCurrent = useMemo(
    () => generateJobsForDistrict(save.currentDistrictId, truckTier, save.completedMissions),
    [save.currentDistrictId, truckTier, save.completedMissions]
  );

  const selectedDistrict = DISTRICT_BY_ID[selectedId] ?? DISTRICT_BY_ID.bikaner;
  const isSelectedUnlocked = unlockedSet.has(selectedDistrict.id);
  const connectedRoutes = useMemo(() => getConnectedRoutes(selectedDistrict.id), [selectedDistrict.id]);
  const directJob = jobsFromCurrent.find((j) => j.toDistrictId === selectedDistrict.id);

  const filteredDistricts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return RAJASTHAN_DISTRICTS.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.division.toLowerCase().includes(q) ||
        d.famousPlaces.some((p) => p.name.toLowerCase().includes(q))
    ).slice(0, 6);
  }, [search]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragRef.current = { active: true, sx: e.clientX, sy: e.clientY, px: pan.x, py: pan.y };
  };
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    setPan({
      x: dragRef.current.px + (e.clientX - dragRef.current.sx),
      y: dragRef.current.py + (e.clientY - dragRef.current.sy),
    });
  };
  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  return (
    <div className="fixed inset-0 z-40 bg-[#120d0a]/96 flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between gap-4 px-4 sm:px-6 py-3 border-b border-amber-200/15 bg-[#17110d]">
        <div>
          <h2 className="font-display font-bold text-xl text-amber-300 leading-none">
            Rajasthan Highway Map
          </h2>
          <div className="text-xs text-[#dfd0b8]/80 mt-0.5 tabular-nums">
            {RAJASTHAN_DISTRICTS.length} Districts · {visitedSet.size} Visited · {visitedLandmarkSet.size} Landmarks · Current: <span className="text-emerald-400 font-semibold">{DISTRICT_BY_ID[save.currentDistrictId]?.name}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-1.5 rounded-md border border-amber-200/20 bg-[#120d0a] px-2.5 py-1.5">
            <Search className="w-3.5 h-3.5 text-amber-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Find district or fort..."
              className="bg-transparent text-xs text-[#f8f1e4] placeholder:text-[#a89882] focus:outline-none w-36"
            />
          </div>
          <button
            onClick={onClose}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-amber-200/20 bg-[#211812] hover:bg-[#2d2118] text-xs font-medium text-[#f8f1e4]"
          >
            <X className="w-4 h-4" />
            <span>Close</span>
          </button>
        </div>
      </div>

      {/* Main Split: Interactive SVG Map (left/center) + District Inspector & Jobs (right) */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1fr_340px]">
        {/* Interactive Zoomable Panning SVG Map */}
        <div
          className="relative overflow-hidden bg-[#1a130e] cursor-grab active:cursor-grabbing select-none"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
        >
          {/* Search matches dropdown */}
          {filteredDistricts.length > 0 && (
            <div className="absolute top-3 left-3 z-20 w-60 rounded-md border border-amber-200/25 bg-[#17110d] shadow-xl overflow-hidden">
              {filteredDistricts.map((d) => (
                <button
                  key={d.id}
                  onClick={() => {
                    setSelectedId(d.id);
                    setSearch('');
                  }}
                  className="w-full text-left px-3 py-2 text-xs hover:bg-amber-500/20 border-b border-white/5 last:border-b-0 flex items-center justify-between"
                >
                  <span className="font-semibold text-[#f8f1e4]">{d.name}</span>
                  <span className="text-[10px] text-amber-300/80">{DIVISION_META[d.division].name.replace(' Division', '')}</span>
                </button>
              ))}
            </div>
          )}

          {/* Zoom Controls */}
          <div className="absolute bottom-3 left-3 z-10 flex items-center gap-1 rounded-md border border-amber-200/20 bg-[#17110d]/95 p-1">
            <button
              onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.2).toFixed(2))))}
              className="w-8 h-8 rounded flex items-center justify-center hover:bg-white/10 text-[#f8f1e4]"
              aria-label="Zoom out"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="text-xs font-mono px-1.5 text-amber-300 tabular-nums">
              {Math.round(zoom * 100)}%
            </span>
            <button
              onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.2).toFixed(2))))}
              className="w-8 h-8 rounded flex items-center justify-center hover:bg-white/10 text-[#f8f1e4]"
              aria-label="Zoom in"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              className="w-8 h-8 rounded flex items-center justify-center hover:bg-white/10 text-[#f8f1e4]"
              aria-label="Reset view"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Status & division legend strip */}
          <div className="hidden md:flex flex-col gap-1.5 absolute top-3 right-3 z-10 max-w-xs rounded-md border border-amber-200/15 bg-[#17110d]/92 px-3 py-2 text-[10px]">
            <div className="flex items-center gap-3 text-[#f8f1e4] border-b border-white/10 pb-1">
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 inline-block" />
                Current
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-400 inline-block" />
                Visited
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-amber-400 inline-block" />
                Unlocked
              </span>
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              {Object.entries(DIVISION_META).map(([id, meta]) => (
                <span key={id} className="flex items-center gap-1 text-[#dfd0b8]">
                  <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: meta.color }} />
                  {meta.name.replace(' Division', '')}
                </span>
              ))}
            </div>
          </div>

          {/* SVG Map Canvas */}
          <div
            className="w-full h-full flex items-center justify-center"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: 'center center',
            }}
          >
            <svg viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} className="w-full h-full max-w-[920px] max-h-[820px]">
              {/* Subtle graticule grid */}
              {[150, 300, 450, 600, 750].map((gx) => (
                <line key={`gx-${gx}`} x1={gx} y1={20} x2={gx} y2={840} stroke="rgba(255,255,255,0.035)" strokeWidth="1" />
              ))}
              {[150, 300, 450, 600, 750].map((gy) => (
                <line key={`gy-${gy}`} x1={20} y1={gy} x2={980} y2={gy} stroke="rgba(255,255,255,0.035)" strokeWidth="1" />
              ))}

              {/* Rajasthan state outline polygon */}
              <polygon
                points={RAJASTHAN_BORDER_POINTS}
                fill="#291f16"
                stroke="#d99a4a"
                strokeWidth="3"
                strokeLinejoin="round"
              />

              {/* Highway route connections */}
              {RAJASTHAN_ROUTES.map((route) => {
                const a = DISTRICT_COORDS[route.from];
                const b = DISTRICT_COORDS[route.to];
                if (!a || !b) return null;
                const bothUnlocked = unlockedSet.has(route.from) && unlockedSet.has(route.to);
                const touchesCurrent = route.from === save.currentDistrictId || route.to === save.currentDistrictId;
                const touchesSelected = route.from === selectedId || route.to === selectedId;

                return (
                  <line
                    key={`${route.from}-${route.to}`}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={
                      touchesSelected
                        ? '#facc15'
                        : touchesCurrent
                          ? '#f59e0b'
                          : bothUnlocked
                            ? '#a38050'
                            : 'rgba(180,160,130,0.22)'
                    }
                    strokeWidth={touchesSelected ? 3.5 : touchesCurrent ? 2.6 : bothUnlocked ? 1.8 : 1.1}
                    strokeDasharray={bothUnlocked ? undefined : '5,5'}
                  />
                );
              })}

              {/* All 41 Official District Nodes */}
              {RAJASTHAN_DISTRICTS.map((d) => {
                const pt = DISTRICT_COORDS[d.id];
                const divColor = DIVISION_META[d.division].color;
                const unlocked = unlockedSet.has(d.id);
                const visited = visitedSet.has(d.id);
                const isCurrent = d.id === save.currentDistrictId;
                const isSelected = d.id === selectedId;

                return (
                  <g
                    key={d.id}
                    transform={`translate(${pt.x}, ${pt.y})`}
                    className="cursor-pointer"
                    onClick={() => setSelectedId(d.id)}
                  >
                    {(isCurrent || isSelected || visited) && (
                      <circle
                        r={isSelected ? 17 : isCurrent ? 15 : 11}
                        fill="none"
                        stroke={isCurrent ? '#22c55e' : isSelected ? '#facc15' : '#38bdf8'}
                        strokeWidth={isSelected ? 2.8 : isCurrent ? 2.4 : 1.5}
                      />
                    )}
                    <circle
                      r={isCurrent ? 8.5 : visited ? 7 : unlocked ? 6.5 : 5}
                      fill={isCurrent ? '#22c55e' : visited ? '#38bdf8' : unlocked ? divColor : '#574c41'}
                      stroke="#140f0b"
                      strokeWidth="2"
                    />
                    <text
                      y={-12}
                      textAnchor="middle"
                      fontSize={isCurrent || isSelected ? 13 : 10.5}
                      fontWeight={isCurrent || isSelected || visited ? 700 : 600}
                      fill={isCurrent ? '#86efac' : isSelected ? '#fde047' : visited ? '#bae6fd' : unlocked ? '#f8f1e4' : '#a89a88'}
                      style={{ paintOrder: 'stroke', stroke: '#120d0a', strokeWidth: 3 }}
                    >
                      {d.name}
                    </text>
                  </g>
                );
              })}

              {/* Live Player Truck Pin on Map */}
              {(() => {
                let px = DISTRICT_COORDS[save.currentDistrictId]?.x ?? 300;
                let py = DISTRICT_COORDS[save.currentDistrictId]?.y ?? 250;
                let label = 'YOU';
                if (activeJob && telemetry) {
                  const a = DISTRICT_COORDS[activeJob.fromDistrictId];
                  const b = DISTRICT_COORDS[activeJob.toDistrictId];
                  if (a && b) {
                    const t = Math.max(0, Math.min(1, telemetry.progressRatio));
                    px = a.x + (b.x - a.x) * t;
                    py = a.y + (b.y - a.y) * t;
                    label = `TRUCK ${Math.round(t * 100)}%`;
                  }
                }
                return (
                  <g transform={`translate(${px}, ${py})`}>
                    <circle r={13} fill="rgba(34,197,94,0.28)" stroke="#4ade80" strokeWidth={2} />
                    <rect x={-9} y={-6} width={18} height={12} rx={3} fill="#22c55e" stroke="#ffffff" strokeWidth={2} />
                    <text
                      y={21}
                      textAnchor="middle"
                      fontSize={11}
                      fontWeight={800}
                      fill="#86efac"
                      style={{ paintOrder: 'stroke', stroke: '#120d0a', strokeWidth: 3 }}
                    >
                      {label}
                    </text>
                  </g>
                );
              })()}

              {/* Real-time Convoy Truck Markers along active mission route */}
              {convoyMission &&
                convoyMembers.map((m) => {
                  const fromPt = DISTRICT_COORDS[convoyMission.fromDistrictId];
                  const toPt = DISTRICT_COORDS[convoyMission.toDistrictId];
                  if (!fromPt || !toPt) return null;
                  const t = Math.max(0, Math.min(1, m.pose.progressRatio));
                  const cx = fromPt.x + (toPt.x - fromPt.x) * t;
                  const cy = fromPt.y + (toPt.y - fromPt.y) * t;
                  return (
                    <g key={`convoy-pin-${m.id}`} transform={`translate(${cx}, ${cy})`}>
                      <rect
                        x={-8}
                        y={-6}
                        width={16}
                        height={12}
                        rx={3}
                        fill={m.color}
                        stroke="#fff8ec"
                        strokeWidth={2}
                      />
                      <text
                        y={16}
                        textAnchor="middle"
                        fontSize={10}
                        fontWeight={700}
                        fill="#fde047"
                        style={{ paintOrder: 'stroke', stroke: '#120d0a', strokeWidth: 3 }}
                      >
                        {m.name.split(' ')[0]} {Math.round(t * 100)}%
                      </text>
                    </g>
                  );
                })}
            </svg>
          </div>
        </div>

        {/* Right Panel: Selected District Details, Famous Places & Mission Dispatch */}
        <div className="border-t lg:border-t-0 lg:border-l border-amber-200/15 bg-[#17110d] p-4 flex flex-col gap-4 overflow-y-auto scroll-thin">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-amber-300">
                {DIVISION_META[selectedDistrict.division].name}
              </span>
              <span className="text-[11px] font-medium text-[#d5c3a8] flex items-center gap-1">
                {isSelectedUnlocked ? (
                  'Unlocked'
                ) : (
                  <>
                    <Lock className="w-3 h-3" />
                    Locked (Complete nearby route)
                  </>
                )}
              </span>
            </div>
            <h3 className="font-display font-bold text-2xl text-[#fff8ec] mt-0.5">
              {selectedDistrict.name}
            </h3>
            <div className="text-xs text-[#dfd0b8]/80">
              HQ: {selectedDistrict.hq} · Road: {selectedDistrict.roadSurface} · {selectedDistrict.biome.replace('-', ' ')}
            </div>
          </div>

          {/* Primary Action: Accept Career Job or Free Drive */}
          {selectedDistrict.id !== save.currentDistrictId && (
            <div className="flex flex-col gap-2">
              {directJob && isSelectedUnlocked ? (
                <button
                  onClick={() => onAcceptJob(directJob)}
                  className="w-full py-2.5 px-4 rounded-md bg-amber-500 hover:bg-amber-400 text-[#17110d] font-bold text-xs flex items-center justify-center gap-2"
                >
                  <Navigation className="w-4 h-4" />
                  <span>
                    Deliver {CARGO_BY_ID[directJob.cargoId].name} · ₹{directJob.reward.toLocaleString('en-IN')} ({directJob.distanceKm} km)
                  </span>
                </button>
              ) : directJob ? (
                <button
                  onClick={() => onAcceptJob(directJob)}
                  className="w-full py-2.5 px-4 rounded-md bg-amber-500/90 hover:bg-amber-400 text-[#17110d] font-bold text-xs flex items-center justify-center gap-2"
                >
                  <Navigation className="w-4 h-4" />
                  <span>
                    Unlock Route · {CARGO_BY_ID[directJob.cargoId].name} · ₹{directJob.reward.toLocaleString('en-IN')}
                  </span>
                </button>
              ) : null}

              <button
                onClick={() => onAcceptJob(createFreeDriveJob(save.currentDistrictId, selectedDistrict.id))}
                className="w-full py-2 px-4 rounded-md border border-amber-200/25 bg-[#231912] hover:bg-[#2f2218] text-[#f8f1e4] text-xs font-medium flex items-center justify-center gap-2"
              >
                <Compass className="w-4 h-4 text-amber-400" />
                <span>Free Drive to {selectedDistrict.name}</span>
              </button>
            </div>
          )}

          {/* Famous Places in District — drive directly to EVERY landmark */}
          <div>
            <h4 className="text-xs font-semibold text-amber-300 flex items-center justify-between gap-1.5 mb-2">
              <span className="flex items-center gap-1.5">
                <Landmark className="w-3.5 h-3.5" />
                <span>Famous Places & Landmarks</span>
              </span>
              <span className="text-[10px] font-mono text-sky-300 tabular-nums">
                {selectedDistrict.famousPlaces.filter((p) => visitedLandmarkSet.has(`${selectedDistrict.id}:${p.name}`)).length}/{selectedDistrict.famousPlaces.length} visited
              </span>
            </h4>
            <div className="divide-y divide-white/8 border-t border-b border-white/8">
              {selectedDistrict.famousPlaces.map((place) => {
                const isPlaceVisited = visitedLandmarkSet.has(`${selectedDistrict.id}:${place.name}`);
                return (
                  <div key={place.name} className="py-2.5 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#f8f1e4] flex items-center gap-1.5 flex-wrap">
                        <span>{place.name}</span>
                        {place.town ? <span className="text-[#c9b79c] font-normal">· {place.town}</span> : null}
                        {isPlaceVisited && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        )}
                      </div>
                      <div className="text-[11px] text-[#cbb99f] leading-snug mt-0.5">
                        {place.description}
                      </div>
                    </div>
                    <button
                      onClick={() =>
                        onAcceptJob(createFreeDriveJob(save.currentDistrictId, selectedDistrict.id, place.name))
                      }
                      className="shrink-0 mt-0.5 px-2.5 py-1.5 rounded bg-amber-500/90 hover:bg-amber-400 text-[#17110d] font-bold text-[10px] flex items-center gap-1"
                    >
                      <Navigation className="w-3 h-3" />
                      <span>Drive</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Connected Highways */}
          <div>
            <h4 className="text-xs font-semibold text-amber-300 mb-2">Connected Highways</h4>
            <div className="flex flex-col gap-1.5">
              {connectedRoutes.map((r) => {
                const nb = DISTRICT_BY_ID[r.neighborId];
                return (
                  <button
                    key={r.neighborId}
                    onClick={() => setSelectedId(r.neighborId)}
                    className="flex items-center justify-between text-left px-2.5 py-2 rounded-sm bg-[#221912] hover:bg-[#2e2219] text-xs"
                  >
                    <span className="font-medium text-[#f8f1e4]">{nb.name}</span>
                    <span className="font-mono text-[11px] text-amber-300/90 tabular-nums">
                      {r.highway} · {r.distanceKm} km
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Major towns & dhabas */}
          <div className="text-[11px] text-[#cbb99f] leading-relaxed">
            <span className="text-[#f8f1e4] font-semibold">Towns: </span>
            {selectedDistrict.majorTowns.join(' · ')}
            <br />
            <span className="text-[#f8f1e4] font-semibold">Dhabas: </span>
            {selectedDistrict.dhabas.join(' · ')}
          </div>
        </div>
      </div>
    </div>
  );
};
