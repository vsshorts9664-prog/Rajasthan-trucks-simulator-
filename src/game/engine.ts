import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { DISTRICT_BY_ID } from '../data/rajasthanMap';
import { CARGO_BY_ID, TRUCK_BY_ID, WHEEL_STYLES } from '../data/trucksAndCargo';
import { truckAudio } from './audio';
import {
  buildBazaarRow,
  buildCamel,
  buildDeliveryArch,
  buildDesertTree,
  buildDhaba,
  buildHotel,
  buildLandmarkModel,
  buildPetrolPump,
  buildRajasthaniHouse,
  buildRoadSign,
  buildStreetLight,
  buildTrafficVehicle,
  buildTruckModel,
  type TruckRig,
} from './models';
import {
  configureTextureAnisotropy,
  disposeAllTextures,
  getAsphaltRoadTexture,
  getTerrainTexture,
} from './textures';
import type {
  CameraMode,
  CargoId,
  DeliveryOutcome,
  DrivingInputState,
  DrivingTelemetry,
  GameScreen,
  GameSettings,
  MissionJob,
  NearbyZoneType,
  TruckCustomization,
  TruckId,
} from './types';

import type { ConvoyMember, ConvoyTruckPose, HindiVoiceLine } from '../convoy/types';
import { pickHindiLine } from '../convoy/hindiVoiceLines';

interface TrafficActor {
  mesh: THREE.Group;
  z: number;
  laneOffset: number; // negative = left lane (Indian traffic toward -Z), positive = right lane (+Z)
  speedMs: number;
  direction: 1 | -1;
  radius: number;
  hitCooldown: number;
}

interface RemoteConvoyActor {
  id: string;
  name: string;
  truckId: TruckId;
  color: string;
  rig: TruckRig;
  label: THREE.Sprite;
  targetPos: THREE.Vector3;
  targetYaw: number;
  speedMs: number;
}

interface AiConvoyActor {
  member: ConvoyMember;
  rig: TruckRig;
  label: THREE.Sprite;
  z: number;
  speedMs: number;
  laneOffset: number;
  offsetFromPlayer: number;
  nextCalloutAt: number;
}

interface EngineCallbacks {
  onTelemetry: (t: DrivingTelemetry) => void;
  onDeliveryComplete: (outcome: DeliveryOutcome) => void;
  onFuelOrDamageChange: (fuelL: number, damagePct: number) => void;
  onZonePrompt: (zone: NearbyZoneType, label: string) => void;
  onEnterDistrict?: (districtId: string) => void;
  onLocalPose?: (pose: ConvoyTruckPose) => void;
  onAiConvoyUpdate?: (members: ConvoyMember[]) => void;
  onAiVoiceCallout?: (driverName: string, line: HindiVoiceLine) => void;
}

const ROAD_WIDTH = 12.8;
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class RajasthanTruckEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private fog: THREE.FogExp2;
  private skyMesh: THREE.Mesh;
  private starsPoints: THREE.Points;

  private worldGroup = new THREE.Group();
  private rainPoints: THREE.Points | null = null;
  private dustParticles: Array<{ mesh: THREE.Mesh; life: number; vx: number; vy: number; vz: number }> = [];

  private truckRig: TruckRig | null = null;
  private currentTruckId: TruckId = 'chota-chetak';
  private currentConfig: TruckCustomization;
  private activeJob: MissionJob | null = null;
  private settings: GameSettings;
  private mode: GameScreen = 'title';
  private paused = false;

  // Route geometry parameters
  private routeLenM = 1200;
  private curveAmp1 = 18;
  private curveAmp2 = 9;
  private isMountain = false;
  private petrolZ = -420;
  private dhabaZ = -780;
  private deliveryZ = -1140;

  // Traffic & Convoy actors
  private traffic: TrafficActor[] = [];
  private remoteConvoy = new Map<string, RemoteConvoyActor>();
  private aiConvoy: AiConvoyActor[] = [];
  private aiSyncTimer = 0;
  private convoyGroup = new THREE.Group();
  private aiStartSpoken = false;
  private aiNearSpoken = false;
  private aiFuelSpoken = false;

  // Truck kinematics
  private truckPos = new THREE.Vector3(0, 0, 0);
  private truckYaw = 0; // 0 = facing -Z
  private speedMs = 0;
  private steerAngle = 0;
  private wheelSpin = 0;
  private gear = 1; // -1 R, 0 N, 1..5
  private rpmRatio = 0.15;
  private trailerAngle = 0;
  private bodyPitch = 0;
  private bodyRoll = 0;
  private fuelL = 65;
  private damagePct = 0;
  private startDamagePct = 0;
  private elapsedSec = 0;
  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private brakeHissCooldown = 0;
  private outcomeTriggered = false;
  private enteredDestDistrict = false;
  private prevHeadlights = false;
  private headlightsOn = false;
  private cameraMode: CameraMode = 'chase';
  private timeHour = 8.5; // Start in crisp golden Rajasthan morning!

  // Smooth camera & showcase orbit
  private camPos = new THREE.Vector3(8, 5, 11);
  private camLook = new THREE.Vector3(0, 2, 0);
  private orbitYaw = 0.58;
  private orbitPitch = 0.22;
  private orbitDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Input state (keyboard + touch merged)
  private keys = new Set<string>();
  private touchInput: DrivingInputState = {
    steer: 0,
    throttle: 0,
    brake: 0,
    handbrake: false,
    horn: false,
    headlights: false,
  };

  // Loop
  private frameId = 0;
  private lastTimeMs = 0;
  private telemetryTimer = 0;
  private disposed = false;

  private activeZone: NearbyZoneType = 'none';
  private activeZoneLabel = '';

  constructor(
    container: HTMLElement,
    initialTruckId: TruckId,
    initialConfig: TruckCustomization,
    initialSettings: GameSettings,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.currentTruckId = initialTruckId;
    this.currentConfig = { ...initialConfig };
    this.settings = { ...initialSettings };
    this.fuelL = initialConfig.fuel;
    this.damagePct = initialConfig.damage;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.settings.graphics !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    configureTextureAnisotropy(this.renderer);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xe3b888);
    this.fog = new THREE.FogExp2(0xe3b888, 0.0024);
    this.scene.fog = this.fog;

    // Mandatory studio environment map for metallic/glass PBR realism
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(62, w / Math.max(1, h), 0.25, 650);

    // Three-point warm/cool outdoor rig
    this.hemiLight = new THREE.HemisphereLight(0xbfd8f5, 0xc29258, 0.78);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe4b8, 2.0);
    this.sunLight.position.set(55, 72, 42);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    const d = 46;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 210;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x9dc4f0, 0.45);
    this.rimLight.position.set(-40, 28, -50);
    this.scene.add(this.rimLight);

    // Sky dome + stars
    const skyGeo = new THREE.SphereGeometry(520, 24, 16);
    const skyMat = new THREE.MeshBasicMaterial({ color: 0xe6bf92, side: THREE.BackSide, fog: false });
    this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyMesh);

    const starCoords = new Float32Array(260 * 3);
    for (let i = 0; i < 260; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.42;
      const r = 460;
      starCoords[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      starCoords[i * 3 + 1] = Math.cos(phi) * r + 20;
      starCoords[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starCoords, 3));
    this.starsPoints = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xfff8dc, size: 1.9, transparent: true, opacity: 0, fog: false })
    );
    this.scene.add(this.starsPoints);

    this.scene.add(this.worldGroup);
    this.initDustPool();
    this.buildShowcaseEnvironment();
    this.rebuildTruck(initialTruckId, initialConfig, 'parcels');
    this.applySettings(initialSettings);

    // Attach listeners
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('webglcontextlost', this.handleContextLost, false);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTimeMs = performance.now();
    this.scheduleNextFrame();
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
  };

  private initDustPool(): void {
    const geo = new THREE.DodecahedronGeometry(0.45, 0);
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xd4a66a,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.dustParticles.push({ mesh, life: 0, vx: 0, vy: 0, vz: 0 });
    }
  }

  private spawnDust(x: number, y: number, z: number): void {
    const p = this.dustParticles.find((d) => d.life <= 0);
    if (!p) return;
    p.life = 0.55 + Math.random() * 0.35;
    p.vx = (Math.random() - 0.5) * 2.2;
    p.vy = 0.8 + Math.random() * 1.4;
    p.vz = (Math.random() - 0.5) * 2.2;
    p.mesh.position.set(x, y + 0.35, z);
    p.mesh.scale.setScalar(0.5 + Math.random() * 0.45);
    p.mesh.visible = true;
    (p.mesh.material as THREE.MeshBasicMaterial).opacity = 0.42;
  }

  private clearWorldGroup(): void {
    this.worldGroup.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
        else if (child.material) {
          // Keep cached canvas textures alive; only dispose materials
          child.material.dispose();
        }
      }
    });
    this.worldGroup.clear();
    this.traffic = [];
    if (this.rainPoints) {
      this.scene.remove(this.rainPoints);
      this.rainPoints.geometry.dispose();
      (this.rainPoints.material as THREE.Material).dispose();
      this.rainPoints = null;
    }
  }

  private buildRainEffect(): void {
    if (this.rainPoints) {
      this.scene.remove(this.rainPoints);
      this.rainPoints.geometry.dispose();
      (this.rainPoints.material as THREE.Material).dispose();
      this.rainPoints = null;
    }
    if (this.settings.weather !== 'rain') return;
    const count = this.settings.graphics === 'high' ? 650 : 320;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 60;
      pos[i * 3 + 1] = Math.random() * 28;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 60;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xcbe4f7,
      size: 0.22,
      transparent: true,
      opacity: 0.72,
    });
    this.rainPoints = new THREE.Points(geo, mat);
    this.scene.add(this.rainPoints);
  }

  private roadCenterX(z: number): number {
    if (this.mode !== 'playing') return 0;
    const t = Math.max(0, Math.min(1, -z / Math.max(1, this.routeLenM)));
    // Keep start & delivery bays straight for clean parking/spawning
    const envelope = Math.sin(t * Math.PI);
    return (
      Math.sin(z * 0.0062) * this.curveAmp1 * envelope +
      Math.sin(z * 0.014) * this.curveAmp2 * envelope
    );
  }

  private roadHeightY(z: number): number {
    if (this.mode !== 'playing' || !this.isMountain) return 0;
    const t = Math.max(0, Math.min(1, -z / Math.max(1, this.routeLenM)));
    const envelope = Math.sin(t * Math.PI);
    return Math.sin(z * 0.0085) * 4.2 * envelope;
  }

  private roadTangentAngle(z: number): number {
    const dx = this.roadCenterX(z - 2) - this.roadCenterX(z + 2);
    return Math.atan2(-dx, 4);
  }

  private buildShowcaseEnvironment(): void {
    this.clearWorldGroup();
    this.routeLenM = 1200;
    this.isMountain = false;
    this.curveAmp1 = 0;
    this.curveAmp2 = 0;

    // Expansive Thar desert ground
    const terrainTex = getTerrainTexture('thar-desert');
    terrainTex.wrapS = THREE.RepeatWrapping;
    terrainTex.wrapT = THREE.RepeatWrapping;
    terrainTex.repeat.set(16, 16);
    terrainTex.needsUpdate = true;
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(780, 780),
      new THREE.MeshStandardMaterial({
        map: terrainTex,
        roughness: 0.94,
        metalness: 0.02,
      })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.08;
    ground.receiveShadow = true;
    this.worldGroup.add(ground);

    // Hero Bikaner NH-62 highway strip
    const roadTex = getAsphaltRoadTexture('desert');
    roadTex.wrapT = THREE.RepeatWrapping;
    roadTex.repeat.set(1, 22);
    roadTex.needsUpdate = true;
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(ROAD_WIDTH, 320),
      new THREE.MeshStandardMaterial({
        map: roadTex,
        roughness: 0.85,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.y = 0.04;
    road.receiveShadow = true;
    this.worldGroup.add(road);

    // Iconic Bikaner Junagarh Fort majestically framing the truck
    const junagarh = buildLandmarkModel('fort-red', 'Junagarh Fort · Bikaner');
    junagarh.position.set(-14, 0, -48);
    junagarh.rotation.y = 0.28;
    this.worldGroup.add(junagarh);

    // Roadside desert ambiance: dunes, khejri trees, camels, Rajasthani houses & dhaba
    const duneMat = new THREE.MeshStandardMaterial({ color: 0xd29c57, roughness: 0.96 });
    const duneCoords: Array<[number, number, number, number]> = [
      [38, -28, 28, 6.5],
      [-52, -16, 32, 7.2],
      [55, -75, 40, 10],
      [-65, -90, 44, 12],
      [44, 24, 26, 6],
    ];
    for (const [dx, dz, r, h] of duneCoords) {
      const dune = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 10), duneMat);
      dune.scale.set(1.5, h / r, 1.0);
      dune.position.set(dx, -1.6, dz);
      this.worldGroup.add(dune);
    }

    const dhaba = buildDhaba('Bikaji Highway Dhaba');
    dhaba.position.set(16, 0, -18);
    dhaba.rotation.y = -Math.PI * 0.48;
    this.worldGroup.add(dhaba);

    const bikanerHotel = buildHotel('Bikaner Palace', '#d9a476');
    bikanerHotel.position.set(21, 0, -48);
    bikanerHotel.rotation.y = -Math.PI * 0.5;
    this.worldGroup.add(bikanerHotel);

    const bikanerBazaar = buildBazaarRow('Bikaner', '#b45309');
    bikanerBazaar.position.set(-19, 0, -14);
    bikanerBazaar.rotation.y = Math.PI * 0.5;
    this.worldGroup.add(bikanerBazaar);

    for (let z = 12; z >= -72; z -= 22) {
      for (const side of [-1, 1]) {
        const lamp = buildStreetLight();
        lamp.position.set(side * 8.2, 0, z);
        lamp.rotation.y = side === -1 ? 0 : Math.PI;
        this.worldGroup.add(lamp);
      }
    }

    const sign = buildRoadSign('BIKANER NH-62', 'JODHPUR 242 KM · JAISALMER 330 KM');
    sign.position.set(9.5, 0, -4);
    sign.rotation.y = -0.35;
    this.worldGroup.add(sign);

    const houseColors = ['#e6ccb2', '#d48d68', '#c96f5b', '#e3d5ca'];
    for (let i = 0; i < 8; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const h = buildRajasthaniHouse(houseColors[i % houseColors.length]);
      h.position.set(side * (24 + (i % 3) * 7), 0, 14 - i * 11);
      h.rotation.y = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
      this.worldGroup.add(h);
    }

    for (let i = 0; i < 16; i++) {
      const tree = buildDesertTree(false);
      const side = i % 2 === 0 ? -1 : 1;
      tree.position.set(side * (12 + Math.random() * 28), 0, 26 - i * 7);
      this.worldGroup.add(tree);
    }

    for (let i = 0; i < 2; i++) {
      const camel = buildCamel();
      camel.position.set(15 + i * 4.2, 0, -34 - i * 3);
      camel.rotation.y = -1.1;
      this.worldGroup.add(camel);
    }

    this.truckPos.set(-1.5, 0, 0);
    this.truckYaw = 0.16;
    if (this.truckRig) {
      this.truckRig.root.position.copy(this.truckPos);
      this.truckRig.root.rotation.set(0, this.truckYaw, 0);
    }
    this.buildRainEffect();
  }

  private buildRouteEnvironment(job: MissionJob): void {
    this.clearWorldGroup();
    const fromD = DISTRICT_BY_ID[job.fromDistrictId];
    const toD = DISTRICT_BY_ID[job.toDistrictId];

    // Scaled driving length: brisk & rewarding on mobile (950m - 1550m in 3D representing full km route)
    this.routeLenM = Math.round(920 + Math.min(260, job.distanceKm) * 2.4);
    this.isMountain = job.roadType === 'Mountain' || toD.biome === 'aravalli-hills';
    this.curveAmp1 = job.roadType === 'Mountain' ? 28 : job.roadType === 'Desert' ? 16 : 12;
    this.curveAmp2 = job.roadType === 'Mountain' ? 14 : 6;
    this.petrolZ = -Math.round(this.routeLenM * 0.34);
    this.dhabaZ = -Math.round(this.routeLenM * 0.66);
    this.deliveryZ = -(this.routeLenM - 56);

    const biome = toD.biome;
    const isLush = biome === 'eastern-plains' || biome === 'river-basin' || biome === 'hadoti-plateau' || biome === 'aravalli-hills';

    // Seamless wide terrain strip extending beyond playable perimeter
    const terrainTex = getTerrainTexture(biome);
    terrainTex.wrapS = THREE.RepeatWrapping;
    terrainTex.wrapT = THREE.RepeatWrapping;
    terrainTex.repeat.set(18, 42);
    terrainTex.needsUpdate = true;
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(760, this.routeLenM + 520),
      new THREE.MeshStandardMaterial({ map: terrainTex, roughness: 0.94, metalness: 0.02 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, this.isMountain ? -5.4 : -0.18, -this.routeLenM * 0.5);
    ground.receiveShadow = true;
    this.worldGroup.add(ground);

    // Build curved 3D highway ribbon matching roadCenterX(z) and roadHeightY(z)
    const segLen = 8;
    const steps = Math.ceil((this.routeLenM + 140) / segLen);
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const shoulderPos: number[] = [];
    const shoulderIdx: number[] = [];

    for (let i = 0; i <= steps; i++) {
      const z = 70 - i * segLen;
      const cx = this.roadCenterX(z);
      const cy = this.roadHeightY(z);
      const half = ROAD_WIDTH * 0.5;
      const halfSh = half + 3.2;

      positions.push(cx - half, cy + 0.08, z);
      positions.push(cx + half, cy + 0.08, z);
      uvs.push(0, i * 0.55);
      uvs.push(1, i * 0.55);

      shoulderPos.push(cx - halfSh, cy + 0.02, z);
      shoulderPos.push(cx + halfSh, cy + 0.02, z);

      if (i < steps) {
        const a = i * 2;
        // Counter-clockwise winding when viewed from above (+Y normal)
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        shoulderIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }

    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    roadGeo.setIndex(indices);
    roadGeo.computeVertexNormals();

    const roadTex = getAsphaltRoadTexture(toD.roadSurface);
    roadTex.wrapT = THREE.RepeatWrapping;
    roadTex.repeat.set(1, 1);
    roadTex.needsUpdate = true;
    const roadMesh = new THREE.Mesh(
      roadGeo,
      new THREE.MeshStandardMaterial({
        map: roadTex,
        roughness: this.settings.weather === 'rain' ? 0.32 : 0.84,
        metalness: this.settings.weather === 'rain' ? 0.28 : 0.04,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    roadMesh.receiveShadow = true;
    roadMesh.frustumCulled = false;
    this.worldGroup.add(roadMesh);

    const shGeo = new THREE.BufferGeometry();
    shGeo.setAttribute('position', new THREE.Float32BufferAttribute(shoulderPos, 3));
    shGeo.setIndex(shoulderIdx);
    shGeo.computeVertexNormals();
    const shMat = new THREE.MeshStandardMaterial({
      color: isLush ? 0x9b8e64 : 0xc99c62,
      roughness: 0.96,
      side: THREE.DoubleSide,
    });
    const shMesh = new THREE.Mesh(shGeo, shMat);
    shMesh.receiveShadow = true;
    shMesh.frustumCulled = false;
    this.worldGroup.add(shMesh);

    // Lightweight instanced highway edge reflector posts for crisp road readability
    const postSpacing = 36;
    const postZList: number[] = [];
    for (let z = 30; z > this.deliveryZ - 20; z -= postSpacing) {
      if (Math.abs(z - this.petrolZ) < 16 || Math.abs(z - this.dhabaZ) < 16) continue;
      postZList.push(z);
    }
    if (postZList.length > 0) {
      const postCount = postZList.length * 2;
      const postGeo = new THREE.BoxGeometry(0.24, 0.95, 0.16);
      const postMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.6 });
      const posts = new THREE.InstancedMesh(postGeo, postMat, postCount);
      const capGeo = new THREE.BoxGeometry(0.26, 0.2, 0.19);
      const capMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
      const caps = new THREE.InstancedMesh(capGeo, capMat, postCount);
      const dummy = new THREE.Object3D();
      const postOffset = ROAD_WIDTH * 0.5 + 0.55;
      let idx = 0;
      for (const z of postZList) {
        const cx = this.roadCenterX(z);
        const cy = this.roadHeightY(z);
        const yaw = this.roadTangentAngle(z);
        for (const side of [-1, 1]) {
          dummy.position.set(cx + side * postOffset, cy + 0.5, z);
          dummy.rotation.set(0, yaw, 0);
          dummy.updateMatrix();
          posts.setMatrixAt(idx, dummy.matrix);
          dummy.position.set(cx + side * postOffset, cy + 0.88, z);
          dummy.updateMatrix();
          caps.setMatrixAt(idx, dummy.matrix);
          idx++;
        }
      }
      posts.instanceMatrix.needsUpdate = true;
      caps.instanceMatrix.needsUpdate = true;
      posts.frustumCulled = false;
      caps.frustumCulled = false;
      this.worldGroup.add(posts, caps);
    }

    // Departure Landmark behind start plaza
    const startPlace = fromD.famousPlaces[0];
    const startMonument = buildLandmarkModel(startPlace.kind, `${startPlace.name} · ${fromD.name}`);
    startMonument.position.set(-22, 0, 12);
    startMonument.rotation.y = 0.52;
    this.worldGroup.add(startMonument);

    const startSign = buildRoadSign(`${fromD.name.toUpperCase()} → ${toD.name.toUpperCase()}`, `${job.highway} · ${job.distanceKm} KM`);
    startSign.position.set(9.5, this.roadHeightY(-22), -22);
    this.worldGroup.add(startSign);

    // Petrol Pump Station (Midway stop 1)
    const pump = buildPetrolPump();
    const px = this.roadCenterX(this.petrolZ) + 15.2;
    pump.position.set(px, this.roadHeightY(this.petrolZ), this.petrolZ);
    pump.rotation.y = -Math.PI * 0.5;
    this.worldGroup.add(pump);

    // Refuel bay ground marker
    const fuelBay = new THREE.Mesh(
      new THREE.PlaneGeometry(8.5, 16),
      new THREE.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.28, depthWrite: false })
    );
    fuelBay.rotation.x = -Math.PI / 2;
    fuelBay.position.set(this.roadCenterX(this.petrolZ) + 8.6, this.roadHeightY(this.petrolZ) + 0.12, this.petrolZ);
    this.worldGroup.add(fuelBay);

    // Roadside Dhaba (Midway stop 2)
    const dhabaName = toD.dhabas[0] ?? `${toD.name} Highway Dhaba`;
    const dhaba = buildDhaba(dhabaName);
    dhaba.position.set(this.roadCenterX(this.dhabaZ) - 15.8, this.roadHeightY(this.dhabaZ), this.dhabaZ);
    dhaba.rotation.y = Math.PI * 0.5;
    this.worldGroup.add(dhaba);

    const dhabaBay = new THREE.Mesh(
      new THREE.PlaneGeometry(8.5, 16),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.28, depthWrite: false })
    );
    dhabaBay.rotation.x = -Math.PI / 2;
    dhabaBay.position.set(this.roadCenterX(this.dhabaZ) - 8.6, this.roadHeightY(this.dhabaZ) + 0.12, this.dhabaZ);
    this.worldGroup.add(dhabaBay);

    // Destination Welcome Arch + Iconic Famous Landmark + Glowing Parking/Delivery Bay
    const dx = this.roadCenterX(this.deliveryZ);
    const dy = this.roadHeightY(this.deliveryZ);
    const arch = buildDeliveryArch(toD.name, job.destinationLandmark);
    arch.position.set(dx, dy, this.deliveryZ + 22);
    this.worldGroup.add(arch);

    const destMonument = buildLandmarkModel(job.landmarkKind, job.destinationLandmark);
    destMonument.position.set(dx - 24, dy, this.deliveryZ - 14);
    destMonument.rotation.y = 0.65;
    this.worldGroup.add(destMonument);

    // Delivery Parking Zone Box
    const bayMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(ROAD_WIDTH * 0.72, 20),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.34, depthWrite: false })
    );
    bayMesh.rotation.x = -Math.PI / 2;
    bayMesh.position.set(dx, dy + 0.13, this.deliveryZ);
    this.worldGroup.add(bayMesh);

    const borderMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    for (const side of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, 20), borderMat);
      strip.position.set(dx + side * (ROAD_WIDTH * 0.36), dy + 0.15, this.deliveryZ);
      this.worldGroup.add(strip);
    }

    // Highway Mileposts every ~250m
    for (let z = -220; z > this.deliveryZ + 60; z -= 240) {
      const remKm = Math.max(5, Math.round(job.distanceKm * (1 - -z / this.routeLenM)));
      const s = buildRoadSign(`${toD.name.toUpperCase()}`, `${remKm} KM · ${job.highway}`);
      s.position.set(this.roadCenterX(z) + 9.2, this.roadHeightY(z), z);
      this.worldGroup.add(s);
    }

    // Natural perimeter: dunes or Aravalli hills
    const ridgeMat = new THREE.MeshStandardMaterial({
      color: this.isMountain ? 0x6f684e : isLush ? 0x6e8548 : 0xd4a15e,
      roughness: 0.96,
    });
    const hillCount = this.settings.graphics === 'low' ? 18 : 34;
    for (let i = 0; i < hillCount; i++) {
      const z = -i * (this.routeLenM / hillCount) + 40;
      const side = i % 2 === 0 ? -1 : 1;
      const r = this.isMountain ? 34 + Math.random() * 24 : 26 + Math.random() * 18;
      const h = this.isMountain ? 16 + Math.random() * 14 : 6 + Math.random() * 5;
      const m = new THREE.Mesh(
        this.isMountain ? new THREE.ConeGeometry(r, h, 8) : new THREE.SphereGeometry(r, 12, 8),
        ridgeMat
      );
      if (!this.isMountain) m.scale.set(1.4, h / r, 1.0);
      m.position.set(
        this.roadCenterX(z) + side * (56 + Math.random() * 55),
        this.isMountain ? h * 0.25 - 4 : -1.5,
        z
      );
      this.worldGroup.add(m);
    }

    // Rich City District Clusters: Departure City + Mid-Route Town + Destination City
    const getCityPalette = (districtId: string): string[] => {
      if (districtId === 'jodhpur') return ['#4b8ec9', '#6da8db', '#8ec0eb', '#e2ebf4'];
      if (districtId === 'jaipur') return ['#d47e77', '#e09891', '#c76962', '#efd8d2'];
      if (districtId === 'jaisalmer') return ['#dfb260', '#cea04d', '#ecd08b', '#c68f3f'];
      if (districtId === 'udaipur') return ['#efe8dc', '#e5dac7', '#d8cbb4', '#f7f2e8'];
      return ['#e6ccb2', '#d99e6a', '#c97b59', '#e3d5ca'];
    };

    const populateCityBlock = (
      cityName: string,
      districtId: string,
      centerZ: number,
      span: number,
      skipHotelSide?: -1 | 1
    ) => {
      const palette = getCityPalette(districtId);
      const hotelSide: -1 | 1 = skipHotelSide === 1 ? -1 : 1;
      const bazaarSide: -1 | 1 = hotelSide === 1 ? -1 : 1;

      const hz = centerZ - span * 0.12;
      const hotel = buildHotel(`${cityName} Palace`, palette[0]);
      hotel.position.set(this.roadCenterX(hz) + hotelSide * 19.5, this.roadHeightY(hz), hz);
      hotel.rotation.y = hotelSide > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
      this.worldGroup.add(hotel);

      const bz = centerZ + span * 0.16;
      const bazaar = buildBazaarRow(cityName, palette[2]);
      bazaar.position.set(this.roadCenterX(bz) + bazaarSide * 18.2, this.roadHeightY(bz), bz);
      bazaar.rotation.y = bazaarSide > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
      this.worldGroup.add(bazaar);

      // Traditional houses & havelis on both sides forming city streets
      const hCount = this.settings.graphics === 'low' ? 6 : 10;
      for (let i = 0; i < hCount; i++) {
        const hzRow = centerZ + span * 0.45 - (i / Math.max(1, hCount - 1)) * span;
        const side: -1 | 1 = i % 2 === 0 ? -1 : 1;
        if (side === -1 && Math.abs(hzRow - (this.deliveryZ - 14)) < 28) continue;
        if (side === 1 && Math.abs(hzRow - this.petrolZ) < 22) continue;
        // Second row behind hotel/bazaar so nothing clips
        const lateral = 29 + (i % 2) * 8;
        const h = buildRajasthaniHouse(palette[i % palette.length]);
        h.position.set(this.roadCenterX(hzRow) + side * lateral, this.roadHeightY(hzRow), hzRow);
        h.rotation.y = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
        this.worldGroup.add(h);
      }

      // Boulevard streetlights lining both sides
      for (let lz = centerZ + span * 0.5; lz >= centerZ - span * 0.5; lz -= 28) {
        for (const side of [-1, 1]) {
          const lamp = buildStreetLight();
          lamp.position.set(this.roadCenterX(lz) + side * 8.4, this.roadHeightY(lz), lz);
          lamp.rotation.y = side === -1 ? 0 : Math.PI;
          this.worldGroup.add(lamp);
        }
      }
    };

    // 1) Departure City (houses, hotel, bazaar, streetlights)
    populateCityBlock(fromD.name, fromD.id, -18, 86, -1);

    // 2) Mid-route Town near Petrol Pump
    const midTownName = toD.majorTowns[0] ?? `${toD.name} Nagar`;
    populateCityBlock(midTownName, toD.id, this.petrolZ - 42, 62, 1);

    // 3) Destination City surrounding the Famous Landmark & Welcome Arch
    populateCityBlock(toD.name, toD.id, this.deliveryZ + 12, 108, -1);

    // Highway scenery: Trees, rural village houses, and desert camels between cities
    const houseColors = getCityPalette(toD.id);
    const propCount = this.settings.graphics === 'low' ? 28 : this.settings.graphics === 'medium' ? 46 : 64;
    for (let i = 0; i < propCount; i++) {
      const z = -88 - i * ((this.routeLenM - 220) / propCount);
      if (Math.abs(z - this.petrolZ) < 42 || Math.abs(z - this.dhabaZ) < 30 || z < this.deliveryZ + 72) continue;
      const side = i % 2 === 0 ? -1 : 1;
      const rx = this.roadCenterX(z) + side * (13 + Math.random() * 24);
      const ry = this.roadHeightY(z);

      if (i % 7 === 0) {
        const house = buildRajasthaniHouse(houseColors[i % houseColors.length]);
        house.position.set(rx + side * 6, ry, z);
        house.rotation.y = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
        this.worldGroup.add(house);
      } else if (i % 9 === 0 && !isLush) {
        const camel = buildCamel();
        camel.position.set(rx + side * 3, ry, z);
        camel.rotation.y = side * 1.4;
        this.worldGroup.add(camel);
      } else {
        const tree = buildDesertTree(isLush);
        tree.position.set(rx, ry, z);
        this.worldGroup.add(tree);
      }
    }

    // Spawn AI Traffic vehicles (Indian left-hand driving)
    const trafficCount = this.settings.graphics === 'low' ? 6 : this.settings.graphics === 'medium' ? 10 : 14;
    const kinds: Array<'auto' | 'car' | 'bus' | 'truck'> = ['auto', 'car', 'car', 'bus', 'truck'];
    for (let i = 0; i < trafficCount; i++) {
      const kind = kinds[i % kinds.length];
      const mesh = buildTrafficVehicle(kind);
      const direction: 1 | -1 = i % 2 === 0 ? -1 : 1; // -1 = same way as player (-Z), 1 = oncoming (+Z)
      const laneOffset = direction === -1 ? -3.1 : 3.1;
      const z = -95 - i * ((this.routeLenM - 160) / trafficCount);
      mesh.position.set(this.roadCenterX(z) + laneOffset, this.roadHeightY(z), z);
      mesh.rotation.y = direction === -1 ? 0 : Math.PI;
      this.worldGroup.add(mesh);
      this.traffic.push({
        mesh,
        z,
        laneOffset,
        speedMs: kind === 'auto' ? 7.5 : kind === 'truck' ? 10.5 : 13.5,
        direction,
        radius: kind === 'bus' || kind === 'truck' ? 2.4 : 1.5,
        hitCooldown: 0,
      });
    }

    this.buildRainEffect();
  }

  public rebuildTruck(truckId: TruckId, config: TruckCustomization, cargoId: CargoId | null): void {
    this.currentTruckId = truckId;
    this.currentConfig = { ...config };
    this.fuelL = config.fuel;
    this.damagePct = config.damage;
    if (this.truckRig) {
      this.scene.remove(this.truckRig.root);
      this.truckRig.root.traverse((c) => {
        if (c instanceof THREE.Mesh) {
          c.geometry.dispose();
          if (Array.isArray(c.material)) c.material.forEach((m) => m.dispose());
          else c.material.dispose();
        }
      });
    }
    const spec = TRUCK_BY_ID[truckId];
    this.truckRig = buildTruckModel(spec, config, cargoId);
    this.truckRig.root.position.copy(this.truckPos);
    this.truckRig.root.rotation.set(0, this.truckYaw, 0);
    this.scene.add(this.truckRig.root);
    if (!this.convoyGroup.parent) {
      this.scene.add(this.convoyGroup);
    }
  }

  private createCallsignSprite(text: string, bgHex: string): THREE.Sprite {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = 'rgba(18, 13, 10, 0.88)';
    ctx.fillRect(8, 8, 240, 48);
    ctx.strokeStyle = bgHex;
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, 240, 48);
    ctx.fillStyle = '#fff8ec';
    ctx.font = 'bold 26px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text.slice(0, 18), 128, 33, 224);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(5.4, 1.35, 1);
    sprite.position.set(0, 5.2, 0);
    return sprite;
  }

  private disposeRig(rig: TruckRig): void {
    rig.root.traverse((c) => {
      if (c instanceof THREE.Mesh) {
        c.geometry.dispose();
        if (Array.isArray(c.material)) c.material.forEach((m) => m.dispose());
        else c.material.dispose();
      }
    });
  }

  public syncRemoteConvoyMembers(members: ConvoyMember[], localClientId: string): void {
    const activeIds = new Set<string>();
    for (const m of members) {
      if (m.isAi || m.id === localClientId) continue;
      activeIds.add(m.id);
      const existing = this.remoteConvoy.get(m.id);
      if (existing && existing.truckId === m.truckId && existing.color === m.color) {
        existing.name = m.name;
        continue;
      }
      if (existing) {
        this.convoyGroup.remove(existing.rig.root);
        this.disposeRig(existing.rig);
        existing.label.material.map?.dispose();
        existing.label.material.dispose();
        this.remoteConvoy.delete(m.id);
      }
      const spec = TRUCK_BY_ID[m.truckId] ?? TRUCK_BY_ID['chota-chetak'];
      const rig = buildTruckModel(
        spec,
        {
          color: m.color,
          engineLevel: 1,
          brakeLevel: 1,
          wheelStyle: 'radial',
          decorStyle: 'garland',
          fuel: spec.fuelCapacityL,
          damage: 0,
        },
        this.activeJob?.cargoId ?? 'parcels'
      );
      const label = this.createCallsignSprite(m.name, m.color);
      rig.root.add(label);
      rig.root.position.set(m.pose.x, m.pose.y, m.pose.z);
      rig.root.rotation.set(0, m.pose.yaw, 0);
      this.convoyGroup.add(rig.root);
      this.remoteConvoy.set(m.id, {
        id: m.id,
        name: m.name,
        truckId: m.truckId,
        color: m.color,
        rig,
        label,
        targetPos: new THREE.Vector3(m.pose.x, m.pose.y, m.pose.z),
        targetYaw: m.pose.yaw,
        speedMs: m.pose.speedKmh / 3.6,
      });
    }

    // Remove departed members
    this.remoteConvoy.forEach((actor, id) => {
      if (!activeIds.has(id)) {
        this.convoyGroup.remove(actor.rig.root);
        this.disposeRig(actor.rig);
        actor.label.material.map?.dispose();
        actor.label.material.dispose();
        this.remoteConvoy.delete(id);
      }
    });
  }

  public updateRemoteTruckPose(memberId: string, pose: ConvoyTruckPose): void {
    const actor = this.remoteConvoy.get(memberId);
    if (!actor) return;
    actor.targetPos.set(pose.x, pose.y, pose.z);
    actor.targetYaw = pose.yaw;
    actor.speedMs = pose.speedKmh / 3.6;
  }

  public setAiConvoyDrivers(aiMembers: ConvoyMember[]): void {
    // Clear previous AI actors
    for (const a of this.aiConvoy) {
      this.convoyGroup.remove(a.rig.root);
      this.disposeRig(a.rig);
      a.label.material.map?.dispose();
      a.label.material.dispose();
    }
    this.aiConvoy = [];
    this.aiStartSpoken = false;
    this.aiNearSpoken = false;
    this.aiFuelSpoken = false;

    aiMembers.forEach((m, idx) => {
      const spec = TRUCK_BY_ID[m.truckId] ?? TRUCK_BY_ID['tharline-1618'];
      const rig = buildTruckModel(
        spec,
        {
          color: m.color,
          engineLevel: 2,
          brakeLevel: 2,
          wheelStyle: 'desert',
          decorStyle: 'garland',
          fuel: spec.fuelCapacityL,
          damage: 0,
        },
        this.activeJob?.cargoId ?? 'parcels'
      );
      const label = this.createCallsignSprite(m.name, '#f59e0b');
      rig.root.add(label);
      const offsetFromPlayer = idx === 0 ? -16 : idx === 1 ? 15 : idx === 2 ? -32 : 29;
      const startZ = -6 + offsetFromPlayer;
      const laneOffset = idx % 2 === 0 ? -3.1 : -3.55;
      rig.root.position.set(this.roadCenterX(startZ) + laneOffset, this.roadHeightY(startZ), startZ);
      this.convoyGroup.add(rig.root);
      this.aiConvoy.push({
        member: { ...m, status: this.mode === 'playing' ? 'driving' : 'lobby' },
        rig,
        label,
        z: startZ,
        speedMs: 0,
        laneOffset,
        offsetFromPlayer,
        nextCalloutAt: 10 + idx * 14,
      });
    });
  }

  private stepConvoyActors(dt: number): void {
    // Interpolate remote real players smoothly
    this.remoteConvoy.forEach((actor) => {
      actor.rig.root.visible = this.mode === 'playing';
      if (this.mode !== 'playing') return;
      actor.rig.root.position.lerp(actor.targetPos, 1 - Math.exp(-8 * dt));
      const yawDiff = Math.atan2(
        Math.sin(actor.targetYaw - actor.rig.root.rotation.y),
        Math.cos(actor.targetYaw - actor.rig.root.rotation.y)
      );
      actor.rig.root.rotation.y += yawDiff * (1 - Math.exp(-8 * dt));
      const spinDelta = (actor.speedMs / 0.48) * dt;
      actor.rig.rollingWheels.forEach((w) => {
        w.rotation.x -= spinDelta;
      });
    });

    // Update AI convoy teammate trucks following highway rules
    if (this.aiConvoy.length === 0) return;
    if (this.mode !== 'playing' || !this.activeJob) {
      this.aiConvoy.forEach((a) => {
        a.rig.root.visible = false;
      });
      return;
    }

    if (!this.aiStartSpoken && this.elapsedSec > 1.8) {
      this.aiStartSpoken = true;
      this.callbacks.onAiVoiceCallout?.(this.aiConvoy[0].member.name, pickHindiLine('start'));
    }

    const totalDistM = Math.max(1, -this.deliveryZ);
    const totalKm = this.activeJob.distanceKm;

    this.aiConvoy.forEach((a) => {
      a.rig.root.visible = true;
      if (!this.paused && a.member.status === 'driving') {
        const targetZ = Math.max(this.deliveryZ + 4, this.truckPos.z + a.offsetFromPlayer);
        const gap = a.z - targetZ; // positive = AI is behind target
        const cruiseSpeed = Math.max(7.5, Math.min(23, Math.abs(this.speedMs) + 1.2 + gap * 0.25));
        const desiredSpeed = a.z <= this.deliveryZ + 6 ? 0 : cruiseSpeed;
        a.speedMs = THREE.MathUtils.damp(a.speedMs, desiredSpeed, 2.2, dt);
        a.z -= a.speedMs * dt;
        a.z = Math.max(this.deliveryZ + 2, a.z);

        const rx = this.roadCenterX(a.z) + a.laneOffset;
        const ry = this.roadHeightY(a.z);
        a.rig.root.position.set(rx, ry, a.z);
        a.rig.root.rotation.set(0, this.roadTangentAngle(a.z), 0);
        const spin = (a.speedMs / 0.48) * dt;
        a.rig.rollingWheels.forEach((w) => {
          w.rotation.x -= spin;
        });

        const progress = THREE.MathUtils.clamp((-a.z) / totalDistM, 0, 1);
        a.member.pose = {
          x: rx,
          y: ry,
          z: a.z,
          yaw: a.rig.root.rotation.y,
          speedKmh: Math.round(a.speedMs * 3.6),
          progressRatio: progress,
          distanceRemainingKm: Math.max(0, Number((totalKm * (1 - progress)).toFixed(1))),
          gear: a.speedMs > 16 ? 5 : a.speedMs > 10 ? 4 : a.speedMs > 5 ? 3 : 1,
        };

        if (progress >= 0.985) {
          a.member.status = 'delivered';
          this.callbacks.onAiVoiceCallout?.(a.member.name, pickHindiLine('delivered'));
        }

        // Contextual Hindi radio callouts
        if (!this.aiFuelSpoken && Math.abs(this.truckPos.z - this.petrolZ) < 65 && this.fuelL < 28) {
          this.aiFuelSpoken = true;
          this.callbacks.onAiVoiceCallout?.(a.member.name, pickHindiLine('fuel'));
        } else if (!this.aiNearSpoken && progress > 0.85) {
          this.aiNearSpoken = true;
          this.callbacks.onAiVoiceCallout?.(a.member.name, pickHindiLine('near'));
        } else if (this.elapsedSec > a.nextCalloutAt) {
          a.nextCalloutAt = this.elapsedSec + 22 + Math.random() * 14;
          const trig = gap > 22 ? 'behind' : gap < -22 ? 'ahead' : Math.abs(this.roadCenterX(a.z)) > 14 ? 'curve' : 'cruise';
          this.callbacks.onAiVoiceCallout?.(a.member.name, pickHindiLine(trig));
        }
      }
    });

    this.aiSyncTimer += dt;
    if (this.aiSyncTimer >= 0.25) {
      this.aiSyncTimer = 0;
      this.callbacks.onAiConvoyUpdate?.(this.aiConvoy.map((a) => ({ ...a.member })));
    }
  }

  public setMode(mode: GameScreen): void {
    this.mode = mode;
    this.paused = false;
    truckAudio.setActive(mode === 'playing');
    if (mode === 'title' || mode === 'garage') {
      this.buildShowcaseEnvironment();
      this.orbitYaw = mode === 'garage' ? 0.72 : 0.42;
      this.orbitPitch = 0.22;
      this.camPos.set(9, 4.5, 11);
      this.camLook.set(0, 1.8, -2);
    }
  }

  public startMission(job: MissionJob, truckId: TruckId, config: TruckCustomization): void {
    this.activeJob = job;
    this.mode = 'playing';
    this.paused = false;
    this.outcomeTriggered = false;
    this.enteredDestDistrict = job.fromDistrictId === job.toDistrictId;
    this.elapsedSec = 0;
    this.speedMs = 0;
    this.steerAngle = 0;
    this.wheelSpin = 0;
    this.gear = 1;
    this.trailerAngle = 0;
    this.fuelL = Math.max(8, config.fuel);
    this.damagePct = config.damage;
    this.startDamagePct = config.damage;

    this.buildRouteEnvironment(job);
    const startX = this.roadCenterX(-6) - 3.1; // Indian left-hand lane
    this.truckPos.set(startX, this.roadHeightY(-6), -6);
    this.truckYaw = this.roadTangentAngle(-6);
    this.rebuildTruck(truckId, { ...config, fuel: this.fuelL }, job.isFreeDrive ? 'parcels' : job.cargoId);

    this.camPos.set(startX + 4, 6.2, 8);
    this.camLook.set(startX, 2.2, -16);
    this.aiConvoy.forEach((a, idx) => {
      a.member.status = 'driving';
      a.offsetFromPlayer = idx === 0 ? -16 : idx === 1 ? 15 : idx === 2 ? -32 : 29;
      a.z = -6 + a.offsetFromPlayer;
      a.speedMs = 0;
      a.nextCalloutAt = 14 + idx * 14;
    });
    this.aiStartSpoken = false;
    this.aiNearSpoken = false;
    this.aiFuelSpoken = false;
    truckAudio.unlock();
    truckAudio.setActive(true);
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    truckAudio.setActive(this.mode === 'playing' && !paused);
  }

  public applySettings(settings: GameSettings): void {
    const weatherChanged = settings.weather !== this.settings.weather;
    this.settings = { ...settings };
    truckAudio.setMuted(settings.muted);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && settings.graphics !== 'low';
    if (settings.timeOfDay === 'morning') this.timeHour = 8.5;
    else if (settings.timeOfDay === 'noon') this.timeHour = 13.0;
    else if (settings.timeOfDay === 'sunset') this.timeHour = 18.2;
    else if (settings.timeOfDay === 'night') this.timeHour = 22.5;
    if (weatherChanged) this.buildRainEffect();
    this.updateLightingAndSky(0);
  }

  public setTouchInput(partial: Partial<DrivingInputState>): void {
    Object.assign(this.touchInput, partial);
  }

  public shiftGear(deltaOrAbsolute: number | 'R' | 'N' | 'D'): void {
    const prev = this.gear;
    if (deltaOrAbsolute === 'R') this.gear = -1;
    else if (deltaOrAbsolute === 'N') this.gear = 0;
    else if (deltaOrAbsolute === 'D') this.gear = Math.max(1, this.gear <= 0 ? 1 : this.gear);
    else this.gear = Math.max(-1, Math.min(5, this.gear + deltaOrAbsolute));
    if (this.gear !== prev) truckAudio.playGearShift();
  }

  public cycleCamera(): CameraMode {
    const order: CameraMode[] = ['chase', 'far', 'cockpit'];
    this.cameraMode = order[(order.indexOf(this.cameraMode) + 1) % order.length];
    return this.cameraMode;
  }

  public toggleHeadlights(): boolean {
    this.headlightsOn = !this.headlightsOn;
    return this.headlightsOn;
  }

  public refuelFull(): void {
    const spec = TRUCK_BY_ID[this.currentTruckId];
    this.fuelL = spec.fuelCapacityL;
    this.currentConfig.fuel = this.fuelL;
    truckAudio.playServiceChime();
    this.callbacks.onFuelOrDamageChange(this.fuelL, this.damagePct);
  }

  public emergencyBoostFuelAndRepair(): void {
    const spec = TRUCK_BY_ID[this.currentTruckId];
    this.fuelL = Math.max(this.fuelL, spec.fuelCapacityL * 0.55);
    this.damagePct = Math.max(0, this.damagePct - 45);
    this.currentConfig.fuel = this.fuelL;
    this.currentConfig.damage = this.damagePct;
    truckAudio.playServiceChime();
    this.callbacks.onFuelOrDamageChange(this.fuelL, this.damagePct);
  }

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    truckAudio.unlock();
    this.keys.add(e.code);
    if (this.mode === 'playing' && !this.paused) {
      if (e.code === 'KeyC') this.cycleCamera();
      else if (e.code === 'KeyL') this.toggleHeadlights();
      else if (e.code === 'KeyQ' && this.settings.transmission === 'manual') this.shiftGear(-1);
      else if (e.code === 'KeyE' && this.settings.transmission === 'manual') this.shiftGear(1);
      else if (e.code === 'KeyR') this.shiftGear(this.gear === -1 ? 'D' : 'R');
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handleBlur = () => {
    this.keys.clear();
    this.touchInput.throttle = 0;
    this.touchInput.brake = 0;
    this.touchInput.horn = false;
  };

  private handlePointerDown = (e: PointerEvent) => {
    if (this.mode !== 'garage') return;
    this.orbitDragging = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.orbitDragging || this.mode !== 'garage') return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.orbitYaw -= dx * 0.008;
    this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + dy * 0.006, 0.08, 0.62);
  };

  private handlePointerUp = () => {
    this.orbitDragging = false;
  };

  private updateLightingAndSky(dt: number): void {
    if (this.settings.timeOfDay === 'cycle' && this.mode === 'playing' && !this.paused) {
      this.timeHour = (this.timeHour + dt * 0.14) % 24;
    }

    const h = this.timeHour;
    const isNight = h < 5.6 || h > 19.6;
    const isSunset = (h >= 16.8 && h <= 19.6) || (h >= 5.6 && h <= 7.4);

    let skyColor = 0x8fc0e6;
    let sunColor = 0xfff0d4;
    let sunInt = 2.0;
    let hemiInt = 0.85;
    let fogDensity = 0.0022;

    if (isNight) {
      skyColor = 0x0f1624;
      sunColor = 0x8fa8d4;
      sunInt = 0.35;
      hemiInt = 0.25;
      fogDensity = 0.0038;
      if (!this.prevHeadlights) {
        this.headlightsOn = true;
        this.prevHeadlights = true;
      }
    } else if (isSunset) {
      skyColor = 0xda8b56;
      sunColor = 0xffb36c;
      sunInt = 1.65;
      hemiInt = 0.58;
      fogDensity = 0.0028;
    } else if (h < 10.5) {
      skyColor = 0xe3b888;
      sunColor = 0xffe4b8;
      sunInt = 1.95;
      hemiInt = 0.78;
    }

    if (this.settings.weather === 'dust') {
      skyColor = 0xc99c62;
      sunInt *= 0.72;
      fogDensity = 0.0095;
    } else if (this.settings.weather === 'rain') {
      skyColor = isNight ? 0x0b101b : 0x5c6d7d;
      sunInt *= 0.55;
      fogDensity = 0.0052;
    }

    (this.skyMesh.material as THREE.MeshBasicMaterial).color.setHex(skyColor);
    (this.scene.background as THREE.Color).setHex(skyColor);
    this.fog.color.setHex(skyColor);
    this.fog.density = fogDensity;
    this.sunLight.color.setHex(sunColor);
    this.sunLight.intensity = sunInt;
    this.hemiLight.intensity = hemiInt;
    (this.starsPoints.material as THREE.PointsMaterial).opacity = isNight ? 0.85 : 0;

    // Position sun arc relative to player truck for tight shadow frustum
    const angle = ((h - 6) / 12) * Math.PI;
    const sunX = Math.cos(angle) * 62;
    const sunY = Math.max(16, Math.abs(Math.sin(angle)) * 84);
    this.sunLight.position.set(this.truckPos.x + sunX, this.truckPos.y + sunY, this.truckPos.z + 32);
    this.sunLight.target.position.copy(this.truckPos);

    if (this.truckRig) {
      for (const spot of this.truckRig.headlightSpots) {
        spot.intensity = this.headlightsOn ? (isNight ? 3.8 : 0.9) : 0;
      }
      for (const mesh of this.truckRig.headlightMeshes) {
        (mesh.material as THREE.MeshStandardMaterial).emissiveIntensity = this.headlightsOn ? 2.1 : 0.4;
      }
    }
  }

  private stepDrivingPhysics(dt: number): void {
    if (!this.truckRig || !this.activeJob || this.paused || this.outcomeTriggered) return;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    const spec = TRUCK_BY_ID[this.currentTruckId];
    const cargo = CARGO_BY_ID[this.activeJob.cargoId];
    const wheelGrip = WHEEL_STYLES.find((w) => w.id === this.currentConfig.wheelStyle)?.gripBonus ?? 0;

    // Merge keyboard + touch controls
    const keySteer = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
                     (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    const steerInput = Math.abs(this.touchInput.steer) > 0.05 ? this.touchInput.steer : keySteer;
    const throttleInput = Math.max(
      this.touchInput.throttle,
      this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0
    );
    const brakeInput = Math.max(
      this.touchInput.brake,
      this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0
    );
    const handbrake = this.touchInput.handbrake || this.keys.has('Space');
    const horn = this.touchInput.horn || this.keys.has('KeyH');

    this.elapsedSec += dt;

    // Engine & Brake upgrade multipliers
    const engMult = 1 + (this.currentConfig.engineLevel - 1) * 0.14;
    const brkMult = 1 + (this.currentConfig.brakeLevel - 1) * 0.16;
    const weightFactor = 1 / (1 + (this.activeJob.isFreeDrive ? 0.03 : cargo.weightTons / Math.max(12, spec.cargoCapacityT * 2.6)));

    const maxSpeedMs = (spec.topSpeedKmh / 3.6) * (1.02 + (this.currentConfig.engineLevel - 1) * 0.06);
    const accelForce = 8.4 * spec.enginePower * engMult * weightFactor;
    const brakeForce = 11.5 * spec.brakePower * brkMult * (1 + wheelGrip);

    // Surface detection
    const roadX = this.roadCenterX(this.truckPos.z);
    const lateral = this.truckPos.x - roadX;
    const offRoad = Math.abs(lateral) > ROAD_WIDTH * 0.5 + 1.2;

    // Automatic transmission shifting & brake-to-reverse
    if (this.settings.transmission === 'auto') {
      if (this.speedMs < 0.8 && brakeInput > 0.25 && throttleInput < 0.1) {
        this.gear = -1;
      } else if (this.gear === -1 && throttleInput > 0.2 && this.speedMs > -0.6) {
        this.gear = 1;
      } else if (this.gear >= 1) {
        const speedKmh = Math.abs(this.speedMs * 3.6);
        const targetGear = Math.min(5, Math.max(1, Math.ceil(speedKmh / (spec.topSpeedKmh / 5))));
        if (targetGear !== this.gear && throttleInput > 0.1) {
          this.gear = targetGear;
        }
      }
    }

    // Driving force
    if (this.fuelL > 0 && this.gear !== 0) {
      if (this.gear > 0) {
        const gearTop = this.gear === 5 ? maxSpeedMs : maxSpeedMs * (this.gear / 5 + 0.14);
        if (throttleInput > 0 && this.speedMs < gearTop) {
          this.speedMs += accelForce * throttleInput * dt;
        }
        if (brakeInput > 0) {
          this.speedMs -= brakeForce * brakeInput * dt;
          if (this.speedMs < 0) this.speedMs = 0;
        }
      } else {
        // Reverse gear
        const revInput = brakeInput > 0.1 ? brakeInput : throttleInput;
        if (revInput > 0 && this.speedMs > -12.5) {
          this.speedMs -= accelForce * 0.62 * revInput * dt;
        }
        if (brakeInput > 0 && throttleInput > 0.1 && this.speedMs < 0) {
          this.speedMs += brakeForce * dt;
        }
      }
    } else {
      if (brakeInput > 0) {
        this.speedMs -= Math.sign(this.speedMs) * brakeForce * dt;
      }
    }

    if (handbrake) {
      const drop = brakeForce * 1.15 * dt;
      if (Math.abs(this.speedMs) <= drop) this.speedMs = 0;
      else this.speedMs -= Math.sign(this.speedMs) * drop;
    }

    // Air brake sound on firm deceleration
    this.brakeHissCooldown = Math.max(0, this.brakeHissCooldown - dt);
    if ((brakeInput > 0.8 || handbrake) && Math.abs(this.speedMs) > 6 && this.brakeHissCooldown <= 0) {
      truckAudio.playAirBrake();
      this.brakeHissCooldown = 1.4;
    }

    // Drag & off-road sand resistance
    const drag = (offRoad ? 0.45 : 0.10) * (this.settings.weather === 'rain' ? 0.88 : 1.0);
    this.speedMs -= this.speedMs * drag * dt;
    if (Math.abs(this.speedMs) < 0.05 && throttleInput === 0 && brakeInput === 0) this.speedMs = 0;

    // Steering response
    this.steerAngle = THREE.MathUtils.damp(this.steerAngle, -steerInput * 0.48, 8.5, dt);
    const speedFactor = Math.min(1, Math.abs(this.speedMs) / 4.5);
    const dirSign = this.speedMs >= -0.05 ? 1 : -1;
    const turnRate = (1.55 / Math.max(0.8, spec.lengthM / 5.8)) * (1 - Math.min(0.45, Math.abs(this.speedMs) / 38));
    this.truckYaw += this.steerAngle * turnRate * speedFactor * dirSign * dt;

    // Advance world position (-Z forward)
    this.truckPos.x += -Math.sin(this.truckYaw) * this.speedMs * dt;
    this.truckPos.z += -Math.cos(this.truckYaw) * this.speedMs * dt;

    // Soft highway corridor bounds so player never falls into void
    const maxLat = 34;
    const newRoadX = this.roadCenterX(this.truckPos.z);
    if (Math.abs(this.truckPos.x - newRoadX) > maxLat) {
      this.truckPos.x = newRoadX + Math.sign(this.truckPos.x - newRoadX) * maxLat;
      this.speedMs *= 0.82;
    }
    this.truckPos.z = THREE.MathUtils.clamp(this.truckPos.z, this.deliveryZ - 26, 22);
    this.truckPos.y = this.roadHeightY(this.truckPos.z);

    // Fuel consumption
    if (Math.abs(this.speedMs) > 0.4) {
      const burn = (spec.fuelEfficiency / 100) * (Math.abs(this.speedMs) * dt * 0.068) * (0.65 + throttleInput * 0.75);
      this.fuelL = Math.max(0, this.fuelL - burn);
    }

    // RPM ratio
    const speedKmh = Math.abs(this.speedMs * 3.6);
    const gearRef = Math.max(1, Math.abs(this.gear));
    this.rpmRatio = THREE.MathUtils.clamp(
      0.14 + ((speedKmh / (spec.topSpeedKmh / 5 * gearRef)) * 0.78) + throttleInput * 0.14,
      0.12,
      1.0
    );

    // Articulated trailer sway & body suspension pitch/roll
    const targetPitch = (brakeInput * 0.035) - (throttleInput * 0.022);
    const targetRoll = this.steerAngle * Math.min(1, Math.abs(this.speedMs) / 16) * 0.08;
    this.bodyPitch = THREE.MathUtils.damp(this.bodyPitch, targetPitch, 7, dt);
    this.bodyRoll = THREE.MathUtils.damp(this.bodyRoll, targetRoll, 7, dt);
    this.trailerAngle = THREE.MathUtils.damp(this.trailerAngle, -this.steerAngle * 0.42 * speedFactor, 3.2, dt);

    // Apply visual transforms
    this.truckRig.root.position.copy(this.truckPos);
    this.truckRig.root.rotation.set(0, this.truckYaw, 0);
    this.truckRig.bodyGroup.rotation.set(this.bodyPitch, 0, this.bodyRoll);
    if (this.truckRig.trailerPivot) {
      this.truckRig.trailerPivot.rotation.y = this.trailerAngle;
    }
    this.truckRig.frontWheelPivots.forEach((p) => {
      p.rotation.y = this.steerAngle;
    });
    this.wheelSpin += (this.speedMs / 0.48) * dt;
    this.truckRig.rollingWheels.forEach((w) => {
      w.rotation.x = -this.wheelSpin;
    });
    this.truckRig.steeringWheel.rotation.z = this.steerAngle * 2.8;
    this.truckRig.brakeLightMeshes.forEach((bl) => {
      (bl.material as THREE.MeshStandardMaterial).emissiveIntensity = brakeInput > 0.1 || handbrake ? 2.4 : 0.35;
    });

    // Pooled dust particles when moving fast or off-road
    if ((offRoad || this.settings.weather === 'dust') && Math.abs(this.speedMs) > 4.5 && Math.random() < 0.48) {
      this.spawnDust(this.truckPos.x + (Math.random() - 0.5) * 2.2, this.truckPos.y, this.truckPos.z + 2.6);
    }

    // Update Traffic & Collision check
    for (const actor of this.traffic) {
      actor.z += actor.direction * actor.speedMs * dt;
      if (actor.z < this.deliveryZ - 20) actor.z = -18;
      if (actor.z > 20) actor.z = this.deliveryZ + 20;
      const ax = this.roadCenterX(actor.z) + actor.laneOffset;
      const ay = this.roadHeightY(actor.z);
      actor.mesh.position.set(ax, ay, actor.z);
      actor.mesh.rotation.y = this.roadTangentAngle(actor.z) + (actor.direction === -1 ? 0 : Math.PI);

      actor.hitCooldown = Math.max(0, actor.hitCooldown - dt);
      const dx = this.truckPos.x - ax;
      const dz = this.truckPos.z - actor.z;
      const minDist = actor.radius + spec.widthM * 0.6;
      if (dx * dx + dz * dz < (minDist * minDist + 1.8) && Math.abs(dz) < 4.2 && actor.hitCooldown <= 0) {
        actor.hitCooldown = 1.2;
        const impact = Math.min(1, Math.abs(this.speedMs) / 20 + 0.25);
        this.damagePct = Math.min(100, this.damagePct + impact * (11 + cargo.fragility * 8));
        this.speedMs *= 0.42;
        this.truckPos.x += Math.sign(dx || 1) * 1.4;
        this.hitstopTimer = 0.045;
        this.shakeIntensity = 0.55 * impact;
        truckAudio.playImpact(impact);
        this.callbacks.onFuelOrDamageChange(this.fuelL, this.damagePct);
      }
    }

    // Nearby zone detection (Petrol Pump / Dhaba / Delivery Bay)
    let nextZone: NearbyZoneType = 'none';
    let nextLabel = '';
    if (Math.abs(this.truckPos.z - this.petrolZ) < 16 && this.truckPos.x - this.roadCenterX(this.petrolZ) > 2.5) {
      nextZone = 'petrol';
      nextLabel = 'Petrol Pump · Refuel Diesel';
    } else if (Math.abs(this.truckPos.z - this.dhabaZ) < 16 && this.truckPos.x - this.roadCenterX(this.dhabaZ) < -2.5) {
      nextZone = 'dhaba';
      nextLabel = 'Highway Dhaba · Tea & Rest';
    } else if (Math.abs(this.truckPos.z - this.deliveryZ) < 13.5 && Math.abs(this.truckPos.x - this.roadCenterX(this.deliveryZ)) < 6.0) {
      nextZone = 'delivery';
      nextLabel = this.activeJob.isFreeDrive ? 'Reached Destination!' : 'Delivery Bay · Stop to Unload';
    }
    if (nextZone !== this.activeZone || nextLabel !== this.activeZoneLabel) {
      this.activeZone = nextZone;
      this.activeZoneLabel = nextLabel;
      this.callbacks.onZonePrompt(nextZone, nextLabel);
    }

    // Trigger immediate map update as soon as truck crosses into the destination district
    const routeProgress = THREE.MathUtils.clamp((-this.truckPos.z) / Math.max(1, -this.deliveryZ), 0, 1);
    if (!this.enteredDestDistrict && routeProgress >= 0.52) {
      this.enteredDestDistrict = true;
      this.callbacks.onEnterDistrict?.(this.activeJob.toDistrictId);
    }

    // Update sound
    truckAudio.update(dt, this.rpmRatio, throttleInput, this.gear, horn, speedKmh);

    // Check Delivery Success
    if (nextZone === 'delivery' && Math.abs(this.speedMs) < 2.1) {
      this.completeDelivery(true);
      return;
    }

    // Check Failure Conditions (Out of fuel / Destroyed / Time expired in career)
    if (this.fuelL <= 0 && Math.abs(this.speedMs) < 0.25) {
      this.completeDelivery(false, 'fuel');
    } else if (this.damagePct >= 100) {
      this.completeDelivery(false, 'damage');
    } else if (!this.activeJob.isFreeDrive && this.elapsedSec > this.activeJob.timeLimitSec) {
      this.completeDelivery(false, 'time');
    }
  }

  private completeDelivery(success: boolean, reason?: 'fuel' | 'damage' | 'time'): void {
    if (!this.activeJob || this.outcomeTriggered) return;
    this.outcomeTriggered = true;
    truckAudio.setActive(false);

    const job = this.activeJob;
    const damageTaken = Math.max(0, Math.round(this.damagePct - this.startDamagePct));
    const speedBonus = success && !job.isFreeDrive && this.elapsedSec < job.timeLimitSec * 0.72
      ? Math.round(job.reward * 0.2)
      : 0;
    const conditionBonus = success && !job.isFreeDrive && damageTaken <= 5
      ? Math.round(job.reward * 0.15)
      : 0;
    const parkingBonus = success && !job.isFreeDrive && this.gear === -1
      ? Math.round(job.reward * 0.1)
      : 0;
    const totalReward = success ? job.reward + speedBonus + conditionBonus + parkingBonus : 0;

    if (success) truckAudio.playSuccessChime();
    else truckAudio.playImpact(0.9);

    this.callbacks.onDeliveryComplete({
      success,
      reason,
      job,
      baseReward: success ? job.reward : 0,
      speedBonus,
      conditionBonus,
      parkingBonus,
      totalReward,
      xpEarned: success ? job.xpReward : 0,
      damageTaken,
      elapsedSec: Math.round(this.elapsedSec),
      newlyUnlockedDistrictIds: [],
    });
  }

  private updateParticles(dt: number): void {
    for (const p of this.dustParticles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.scale.addScalar(dt * 1.4);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, p.life * 0.55);
    }

    if (this.rainPoints) {
      this.rainPoints.position.set(this.truckPos.x, this.truckPos.y, this.truckPos.z);
      const posAttr = this.rainPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        let y = posAttr.getY(i) - 34 * dt;
        if (y < 0) y = 26;
        posAttr.setY(i, y);
      }
      posAttr.needsUpdate = true;
    }
  }

  private updateCamera(dt: number, elapsedTime: number): void {
    if (this.mode === 'title') {
      const a = 0.45 + Math.sin(elapsedTime * 0.2) * 0.34;
      const dist = 12.6;
      const targetPos = _v1.set(
        this.truckPos.x + Math.sin(a) * dist,
        this.truckPos.y + 4.0 + Math.sin(elapsedTime * 0.28) * 0.35,
        this.truckPos.z + Math.cos(a) * dist
      );
      this.camPos.lerp(targetPos, 1 - Math.exp(-3.0 * dt));
      this.camLook.lerp(_v2.set(this.truckPos.x - 1.5, 2.5, this.truckPos.z - 8), 1 - Math.exp(-3.0 * dt));
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 54, 4, dt);
      this.camera.updateProjectionMatrix();
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      return;
    }

    if (this.mode === 'garage') {
      const dist = this.currentTruckId === 'rajputana-55t' ? 14.5 : 10.2;
      const targetPos = _v1.set(
        this.truckPos.x + Math.sin(this.orbitYaw) * Math.cos(this.orbitPitch) * dist,
        this.truckPos.y + 1.8 + Math.sin(this.orbitPitch) * dist,
        this.truckPos.z + Math.cos(this.orbitYaw) * Math.cos(this.orbitPitch) * dist
      );
      this.camPos.lerp(targetPos, 1 - Math.exp(-7.5 * dt));
      this.camLook.lerp(_v2.set(this.truckPos.x, 1.85, this.truckPos.z + (this.currentTruckId === 'rajputana-55t' ? 1.8 : 0)), 1 - Math.exp(-7.5 * dt));
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 50, 5, dt);
      this.camera.updateProjectionMatrix();
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      return;
    }

    if (!this.truckRig) return;

    // Camera Shake decay
    this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 8, dt);
    const sx = (Math.random() - 0.5) * this.shakeIntensity;
    const sy = (Math.random() - 0.5) * this.shakeIntensity;

    const speedNorm = Math.min(1, Math.abs(this.speedMs) / 36);
    const backX = Math.sin(this.truckYaw);
    const backZ = Math.cos(this.truckYaw);

    if (this.cameraMode === 'cockpit') {
      this.truckRig.cockpitAnchor.getWorldPosition(_v1);
      this.camera.position.set(_v1.x + sx * 0.2, _v1.y + sy * 0.2, _v1.z);
      _v2.set(
        _v1.x - backX * 28,
        _v1.y - 0.35 + this.bodyPitch * 12,
        _v1.z - backZ * 28
      );
      this.camera.lookAt(_v2);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 68 + speedNorm * 8, 5, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    const isFar = this.cameraMode === 'far';
    const dist = (isFar ? 15.8 : 10.6) + (this.currentTruckId === 'rajputana-55t' ? 4.2 : 0) + speedNorm * 1.6;
    const height = isFar ? 6.8 : 4.4;

    const desiredPos = _v1.set(
      this.truckPos.x + backX * dist,
      this.truckPos.y + height,
      this.truckPos.z + backZ * dist
    );
    this.camPos.lerp(desiredPos, 1 - Math.exp(-6.2 * dt));

    const desiredLook = _v2.set(
      this.truckPos.x - backX * 14,
      this.truckPos.y + 2.0,
      this.truckPos.z - backZ * 14
    );
    this.camLook.lerp(desiredLook, 1 - Math.exp(-7.8 * dt));

    this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z);
    this.camera.lookAt(this.camLook);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 60 + speedNorm * 11, 5, dt);
    this.camera.updateProjectionMatrix();
  }

  private pushTelemetry(dt: number): void {
    if (this.mode !== 'playing' || !this.activeJob) return;
    this.telemetryTimer += dt;
    if (this.telemetryTimer < 0.065) return; // ~15Hz UI updates so React never stalls WebGL
    this.telemetryTimer = 0;

    const spec = TRUCK_BY_ID[this.currentTruckId];
    const progress = THREE.MathUtils.clamp((-this.truckPos.z) / Math.max(1, -this.deliveryZ), 0, 1);
    const totalKm = this.activeJob.distanceKm;
    const headingDeg = ((THREE.MathUtils.radToDeg(-this.truckYaw) % 360) + 360) % 360;
    const lateral = this.truckPos.x - this.roadCenterX(this.truckPos.z);

    this.callbacks.onTelemetry({
      speedKmh: Math.round(Math.abs(this.speedMs * 3.6)),
      rpmRatio: this.rpmRatio,
      gear: this.gear,
      fuelL: this.fuelL,
      fuelCapacityL: spec.fuelCapacityL,
      damagePct: Math.round(this.damagePct),
      distanceRemainingKm: Math.max(0, Number((totalKm * (1 - progress)).toFixed(1))),
      distanceTraveledKm: Number((totalKm * progress).toFixed(1)),
      totalRouteKm: totalKm,
      elapsedSec: Math.round(this.elapsedSec),
      timeLimitSec: this.activeJob.timeLimitSec,
      headingDeg: Math.round(headingDeg),
      progressRatio: progress,
      lateralOffsetM: lateral,
      nearbyZone: this.activeZone,
      nearbyZoneLabel: this.activeZoneLabel,
      headlightsOn: this.headlightsOn,
      cameraMode: this.cameraMode,
      inReverseBayBonus: this.activeZone === 'delivery' && this.gear === -1,
      isDaytime: this.timeHour >= 6 && this.timeHour <= 19,
      timeHour: this.timeHour,
      offRoad: Math.abs(lateral) > ROAD_WIDTH * 0.5 + 1.2,
    });

    this.callbacks.onLocalPose?.({
      x: this.truckPos.x,
      y: this.truckPos.y,
      z: this.truckPos.z,
      yaw: this.truckYaw,
      speedKmh: Math.round(Math.abs(this.speedMs * 3.6)),
      progressRatio: progress,
      distanceRemainingKm: Math.max(0, Number((totalKm * (1 - progress)).toFixed(1))),
      gear: this.gear,
    });
  }

  private tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTimeMs) / 1000;
    this.lastTimeMs = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.updateLightingAndSky(dt);
    if (this.mode === 'playing') {
      this.stepDrivingPhysics(dt);
    }
    this.stepConvoyActors(dt);
    this.updateParticles(dt);
    this.updateCamera(dt, now * 0.001);
    this.pushTelemetry(dt);

    // Subtle steering preview during showcase idle
    if (this.mode !== 'playing' && this.truckRig) {
      _v3.set(0, 0, 0);
      this.truckRig.bodyGroup.rotation.set(0, 0, 0);
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  };

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync && gl.deleteSync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(this.tick, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    truckAudio.setActive(false);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);

    this.remoteConvoy.forEach((actor) => {
      this.disposeRig(actor.rig);
      actor.label.material.map?.dispose();
      actor.label.material.dispose();
    });
    this.remoteConvoy.clear();
    this.aiConvoy.forEach((actor) => {
      this.disposeRig(actor.rig);
      actor.label.material.map?.dispose();
      actor.label.material.dispose();
    });
    this.aiConvoy = [];
    this.clearWorldGroup();
    disposeAllTextures();
    this.renderer.dispose();
  }
}
