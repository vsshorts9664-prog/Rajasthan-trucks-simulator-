import * as THREE from 'three';
import type {
  CargoId,
  LandmarkKind,
  TruckCustomization,
  TruckSpec,
  WheelStyleId,
} from './types';
import {
  getContactShadowTexture,
  getIndianMudflapTexture,
  getIndianNumberPlateTexture,
  getIndianTruckBackArtTexture,
  getRajasthaniSidePanelTexture,
  getRajasthaniSunVisorTexture,
  getSandstoneTexture,
  getSignTexture,
} from './textures';

export interface TruckRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  trailerPivot?: THREE.Group;
  frontWheelPivots: THREE.Group[];
  rollingWheels: THREE.Mesh[];
  steeringWheel: THREE.Group;
  headlightMeshes: THREE.Mesh[];
  headlightSpots: THREE.SpotLight[];
  brakeLightMeshes: THREE.Mesh[];
  cockpitAnchor: THREE.Object3D;
}

function getRimColor(style: WheelStyleId): { color: number; metalness: number; roughness: number } {
  switch (style) {
    case 'chrome':
      return { color: 0xe8edf2, metalness: 0.96, roughness: 0.14 };
    case 'desert':
      return { color: 0x3b352e, metalness: 0.35, roughness: 0.58 };
    case 'radial':
      return { color: 0x8b939b, metalness: 0.72, roughness: 0.3 };
    default:
      return { color: 0xb8b2a6, metalness: 0.45, roughness: 0.46 };
  }
}

function addContactShadow(parent: THREE.Group, width: number, length: number, y = 0.03): void {
  const mat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, length), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  parent.add(mesh);
}

function buildWheel(radius: number, width: number, wheelStyle: WheelStyleId): THREE.Mesh {
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x1c1c1e,
    roughness: 0.88,
    metalness: 0.06,
  });
  const rimCfg = getRimColor(wheelStyle);
  const rimMat = new THREE.MeshStandardMaterial({
    color: rimCfg.color,
    metalness: rimCfg.metalness,
    roughness: rimCfg.roughness,
  });

  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 18), tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;

  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, width + 0.03, 14),
    rimMat
  );
  tire.add(rim);

  // Rajasthani painted crimson-gold wheel ring accent
  const ringColor = wheelStyle === 'chrome' ? 0xfacc15 : wheelStyle === 'desert' ? 0xf97316 : 0xb91c1c;
  const ring = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.64, radius * 0.64, width + 0.02, 14),
    new THREE.MeshStandardMaterial({ color: ringColor, roughness: 0.42, metalness: 0.35 })
  );
  tire.add(ring);

  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.24, radius * 0.24, width + 0.08, 10),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.65, roughness: 0.28 })
  );
  tire.add(hub);

  // Subtle lug-nut bar so wheel spin reads clearly
  const bar = new THREE.Mesh(
    new THREE.BoxGeometry(radius * 0.85, width + 0.055, radius * 0.11),
    new THREE.MeshStandardMaterial({ color: 0x3b352f, metalness: 0.5, roughness: 0.45 })
  );
  tire.add(bar);

  return tire;
}

function buildCargoLoad(
  cargoId: CargoId,
  bedW: number,
  bedLen: number,
  bedY: number
): THREE.Group {
  const g = new THREE.Group();
  const w = bedW - 0.32;
  const l = bedLen - 0.36;

  if (cargoId === 'water-tanker') {
    const tank = new THREE.Mesh(
      new THREE.CylinderGeometry(w * 0.48, w * 0.48, l * 0.96, 18),
      new THREE.MeshPhysicalMaterial({
        color: 0x0369a1,
        metalness: 0.45,
        roughness: 0.28,
        clearcoat: 0.65,
      })
    );
    tank.rotation.x = Math.PI / 2;
    tank.position.set(0, bedY + w * 0.5, 0);
    tank.castShadow = true;
    g.add(tank);
    // White band & top hatch
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(w * 0.495, w * 0.495, l * 0.16, 18),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.45, metalness: 0.1 })
    );
    band.rotation.x = Math.PI / 2;
    band.position.set(0, bedY + w * 0.5, 0);
    g.add(band);
    const hatch = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.3, 0.22, 12),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.4, metalness: 0.5 })
    );
    hatch.position.set(0, bedY + w * 0.98, 0);
    g.add(hatch);
    return g;
  }

  if (cargoId === 'cement' || cargoId === 'food' || cargoId === 'agriculture') {
    const bagColor =
      cargoId === 'cement' ? 0x7a7e82 : cargoId === 'food' ? 0xd4a448 : 0x759944;
    const bagMat = new THREE.MeshStandardMaterial({ color: bagColor, roughness: 0.92, metalness: 0.02 });
    const rows = Math.max(2, Math.floor(l / 1.1));
    const cols = 2;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        for (let h = 0; h < 2; h++) {
          const sack = new THREE.Mesh(
            new THREE.BoxGeometry(w * 0.44, 0.48, (l / rows) * 0.86),
            bagMat
          );
          sack.position.set(
            (c - 0.5) * w * 0.48,
            bedY + 0.26 + h * 0.49,
            (r - (rows - 1) / 2) * (l / rows)
          );
          sack.rotation.y = ((r + c + h) % 2 === 0 ? 1 : -1) * 0.03;
          sack.castShadow = true;
          g.add(sack);
        }
      }
    }
    return g;
  }

  if (cargoId === 'machinery') {
    const gen = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.82, 1.35, l * 0.72),
      new THREE.MeshStandardMaterial({ color: 0xb91c1c, metalness: 0.58, roughness: 0.36 })
    );
    gen.position.set(0, bedY + 0.68, 0);
    gen.castShadow = true;
    g.add(gen);
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.88, 0.16, l * 0.78),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.4 })
    );
    frame.position.set(0, bedY + 0.08, 0);
    g.add(frame);
    const vent = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.9, 10),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.22 })
    );
    vent.position.set(0, bedY + 1.48, l * 0.12);
    g.add(vent);
    return g;
  }

  if (cargoId === 'building') {
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xb48a6b, roughness: 0.88, metalness: 0.05 });
    const stack1 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.45, 0.95, l * 0.42), stoneMat);
    stack1.position.set(-w * 0.24, bedY + 0.48, l * 0.2);
    stack1.castShadow = true;
    g.add(stack1);

    const pipeMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.8, roughness: 0.32 });
    for (let i = 0; i < 3; i++) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, l * 0.92, 10), pipeMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(w * 0.22, bedY + 0.16 + i * 0.26, 0);
      pipe.castShadow = true;
      g.add(pipe);
    }
    return g;
  }

  // Parcels & Furniture: layered timber crates with strap bands
  const crateMat = new THREE.MeshStandardMaterial({
    color: cargoId === 'furniture' ? 0x7c4322 : 0xb5814c,
    roughness: 0.78,
    metalness: 0.05,
  });
  const tarpMat = new THREE.MeshStandardMaterial({
    color: cargoId === 'furniture' ? 0x1e40af : 0x0f766e,
    roughness: 0.86,
    metalness: 0.02,
  });
  const crateA = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 1.05, l * 0.56), crateMat);
  crateA.position.set(0, bedY + 0.53, -l * 0.16);
  crateA.castShadow = true;
  g.add(crateA);
  const crateB = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 0.85, l * 0.34), tarpMat);
  crateB.position.set(0, bedY + 0.43, l * 0.28);
  crateB.castShadow = true;
  g.add(crateB);
  return g;
}

export function buildTruckModel(
  spec: TruckSpec,
  config: TruckCustomization,
  cargoId: CargoId | null
): TruckRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const isPickup = spec.styleClass === 'pickup';
  const isTrailer = spec.styleClass === 'trailer';
  const isHeavy = spec.tier >= 4;

  const width = spec.widthM;
  const wheelRadius = isPickup ? 0.38 : isHeavy ? 0.56 : 0.48;
  const wheelWidth = isPickup ? 0.26 : 0.36;
  const chassisY = wheelRadius + 0.26;
  const cabLen = isPickup ? 1.85 : isHeavy ? 2.35 : 2.05;
  const cabH = isPickup ? 1.45 : isHeavy ? 2.2 : 1.9;
  const bedLen = isTrailer ? 7.6 : Math.max(2.6, spec.lengthM - cabLen - 0.55);

  // Materials with clear roughness/metalness contrast
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(config.color),
    metalness: 0.32,
    roughness: 0.36,
    clearcoat: 0.55,
    clearcoatRoughness: 0.22,
  });
  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x202224,
    metalness: 0.55,
    roughness: 0.62,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd9e1e8,
    metalness: 0.92,
    roughness: 0.16,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x9ac6de,
    metalness: 0.05,
    roughness: 0.08,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
  });
  const woodBedMat = new THREE.MeshStandardMaterial({
    color: 0x6e4728,
    roughness: 0.85,
    metalness: 0.04,
  });
  const backArtMat = new THREE.MeshStandardMaterial({
    map: getIndianTruckBackArtTexture(),
    roughness: 0.46,
    metalness: 0.12,
  });
  const sideArtMat = new THREE.MeshStandardMaterial({
    map: getRajasthaniSidePanelTexture(config.color),
    roughness: 0.48,
    metalness: 0.12,
  });
  const visorArtMat = new THREE.MeshStandardMaterial({
    map: getRajasthaniSunVisorTexture(),
    roughness: 0.46,
    metalness: 0.12,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    map: getIndianNumberPlateTexture('RJ-07 GA-4821'),
    roughness: 0.38,
    metalness: 0.18,
  });
  const mudflapMat = new THREE.MeshStandardMaterial({
    map: getIndianMudflapTexture(),
    roughness: 0.86,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    metalness: 0.82,
    roughness: 0.24,
  });
  const maroonTrimMat = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d,
    roughness: 0.46,
    metalness: 0.16,
  });

  // Main ground orientation: truck faces -Z
  const cabZ = isTrailer ? -1.4 : -spec.lengthM * 0.5 + cabLen * 0.5 + 0.35;

  // Chassis frame rails
  const frameLen = isTrailer ? 5.6 : spec.lengthM - 0.3;
  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.66, 0.24, frameLen),
    chassisMat
  );
  frame.position.set(0, chassisY, isTrailer ? 0.3 : 0);
  frame.castShadow = true;
  bodyGroup.add(frame);

  // Fuel tank side cylinders
  const tankMat = new THREE.MeshStandardMaterial({ color: 0x374151, metalness: 0.72, roughness: 0.38 });
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.05, 12), tankMat);
  tank.rotation.x = Math.PI / 2;
  tank.position.set(width * 0.41, chassisY - 0.06, cabZ + cabLen * 0.8);
  bodyGroup.add(tank);

  // Front Bumper + Chrome Bullbar + Reflective Stripes + RJ-07 Plate + Nimbu-Mirchi
  const bumperZ = cabZ - cabLen * 0.5 - 0.16;
  const bumper = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.12, isPickup ? 0.36 : 0.48, 0.32),
    maroonTrimMat
  );
  bumper.position.set(0, chassisY + 0.02, bumperZ);
  bumper.castShadow = true;
  bodyGroup.add(bumper);

  // Bumper hazard stripes (red/white/yellow)
  const stripeCount = 8;
  const sw = (width + 0.08) / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    const s = new THREE.Mesh(
      new THREE.BoxGeometry(sw * 0.94, 0.11, 0.04),
      new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xfacc15 : 0xdc2626 })
    );
    s.position.set((i - (stripeCount - 1) / 2) * sw, chassisY - 0.12, bumperZ - 0.16);
    bodyGroup.add(s);
  }

  // Chrome Bullbar tubular guard
  const bullH = isPickup ? 0.58 : 0.78;
  const bullTop = new THREE.Mesh(new THREE.BoxGeometry(width * 0.86, 0.07, 0.07), chromeMat);
  bullTop.position.set(0, chassisY + 0.16 + bullH, bumperZ - 0.22);
  bodyGroup.add(bullTop);
  const bullMid = new THREE.Mesh(new THREE.BoxGeometry(width * 0.92, 0.06, 0.06), chromeMat);
  bullMid.position.set(0, chassisY + 0.16 + bullH * 0.52, bumperZ - 0.22);
  bodyGroup.add(bullMid);
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, bullH + 0.18, 0.07), chromeMat);
    post.position.set(side * (width * 0.36), chassisY + 0.12 + bullH * 0.5, bumperZ - 0.22);
    bodyGroup.add(post);
    // Bumper red paranda tassels
    const tassel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.065, 0.34, 8),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.9 })
    );
    tassel.position.set(side * (width * 0.48), chassisY - 0.24, bumperZ - 0.16);
    bodyGroup.add(tassel);
  }

  // Front yellow commercial number plate (RJ-07 Bikaner)
  const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.19, 0.05), plateMat);
  frontPlate.position.set(0, chassisY + 0.06, bumperZ - 0.18);
  bodyGroup.add(frontPlate);

  // Iconic hanging Nimbu-Mirchi (lemon + 3 green chillies charm)
  const stringMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.32, 6), chassisMat);
  stringMesh.position.set(0, chassisY - 0.24, bumperZ - 0.2);
  bodyGroup.add(stringMesh);
  const lemon = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.5 })
  );
  lemon.position.set(0, chassisY - 0.28, bumperZ - 0.2);
  bodyGroup.add(lemon);
  const chilliMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.48 });
  for (let i = 0; i < 3; i++) {
    const chilli = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.11, 6), chilliMat);
    chilli.rotation.x = Math.PI;
    chilli.position.set((i - 1) * 0.022, chassisY - 0.38 - (i === 1 ? 0.03 : 0), bumperZ - 0.2);
    bodyGroup.add(chilli);
  }

  // Lower cab body
  const lowerCabH = cabH * 0.52;
  const lowerCab = new THREE.Mesh(
    new THREE.BoxGeometry(width, lowerCabH, cabLen),
    paintMat
  );
  lowerCab.position.set(0, chassisY + 0.12 + lowerCabH * 0.5, cabZ);
  lowerCab.castShadow = true;
  lowerCab.receiveShadow = true;
  bodyGroup.add(lowerCab);

  // Upper cab greenhouse (leaves clear interior for Cockpit view)
  const upperH = cabH * 0.48;
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.96, 0.16, cabLen * 0.9),
    paintMat
  );
  roof.position.set(0, chassisY + 0.12 + lowerCabH + upperH, cabZ + 0.05);
  roof.castShadow = true;
  bodyGroup.add(roof);

  // Cab rear wall
  const rearWall = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.96, upperH, 0.14),
    paintMat
  );
  rearWall.position.set(0, chassisY + 0.12 + lowerCabH + upperH * 0.5, cabZ + cabLen * 0.45);
  bodyGroup.add(rearWall);

  // A-pillars & B-pillars
  const pillarGeo = new THREE.BoxGeometry(0.11, upperH, 0.14);
  for (const side of [-1, 1]) {
    const aPillar = new THREE.Mesh(pillarGeo, paintMat);
    aPillar.position.set(side * (width * 0.45), chassisY + 0.12 + lowerCabH + upperH * 0.5, cabZ - cabLen * 0.38);
    aPillar.rotation.x = -0.18;
    bodyGroup.add(aPillar);

    const bPillar = new THREE.Mesh(pillarGeo, paintMat);
    bPillar.position.set(side * (width * 0.45), chassisY + 0.12 + lowerCabH + upperH * 0.5, cabZ + cabLen * 0.05);
    bodyGroup.add(bPillar);

    // Side mirrors + colorful Rajasthani mirror tassels (paranda)
    const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.05), chassisMat);
    mirrorArm.position.set(side * (width * 0.58), chassisY + lowerCabH + upperH * 0.55, cabZ - cabLen * 0.25);
    bodyGroup.add(mirrorArm);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.18), chromeMat);
    mirror.position.set(side * (width * 0.68), chassisY + lowerCabH + upperH * 0.48, cabZ - cabLen * 0.24);
    bodyGroup.add(mirror);
    const mTassel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.055, 0.28, 6),
      new THREE.MeshStandardMaterial({ color: side === -1 ? 0xf97316 : 0xec4899, roughness: 0.9 })
    );
    mTassel.position.set(side * (width * 0.68), chassisY + lowerCabH + upperH * 0.22, cabZ - cabLen * 0.24);
    bodyGroup.add(mTassel);

    // Painted cab door saffron stripe
    const doorStripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.18, cabLen * 0.78),
      brassMat
    );
    doorStripe.position.set(side * (width * 0.5 + 0.01), chassisY + 0.12 + lowerCabH * 0.68, cabZ);
    bodyGroup.add(doorStripe);
  }

  // Windshield glass (transparent so cockpit view sees highway cleanly)
  const windshield = new THREE.Mesh(
    new THREE.PlaneGeometry(width * 0.86, upperH * 0.88),
    glassMat
  );
  windshield.position.set(0, chassisY + 0.12 + lowerCabH + upperH * 0.52, cabZ - cabLen * 0.42);
  windshield.rotation.x = -0.16;
  windshield.rotation.y = Math.PI;
  windshield.renderOrder = 2;
  bodyGroup.add(windshield);

  // Interior dashboard + steering wheel (Indian right-hand drive!)
  const dash = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.86, 0.24, 0.42),
    new THREE.MeshStandardMaterial({ color: 0x1e1d1c, roughness: 0.72, metalness: 0.15 })
  );
  dash.position.set(0, chassisY + 0.16 + lowerCabH, cabZ - cabLen * 0.25);
  bodyGroup.add(dash);

  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(width * 0.22, chassisY + 0.36 + lowerCabH, cabZ - cabLen * 0.06);
  steeringWheel.rotation.x = -0.45;
  const swRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.22, 0.032, 8, 20),
    new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.55 })
  );
  steeringWheel.add(swRim);
  const swSpoke = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.04, 0.03),
    chromeMat
  );
  steeringWheel.add(swSpoke);
  bodyGroup.add(steeringWheel);

  // Cockpit camera anchor (positioned at Indian right-hand driver seat!)
  const cockpitAnchor = new THREE.Object3D();
  cockpitAnchor.position.set(width * 0.22, chassisY + 0.28 + lowerCabH + upperH * 0.45, cabZ + cabLen * 0.18);
  bodyGroup.add(cockpitAnchor);

  // Grille slats
  const grilleY = chassisY + 0.12 + lowerCabH * 0.44;
  const grille = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.64, lowerCabH * 0.52, 0.08),
    chassisMat
  );
  grille.position.set(0, grilleY, cabZ - cabLen * 0.5 - 0.02);
  bodyGroup.add(grille);
  for (let i = 0; i < 3; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(width * 0.58, 0.06, 0.1), chromeMat);
    slat.position.set(0, grilleY + (i - 1) * (lowerCabH * 0.14), cabZ - cabLen * 0.5 - 0.03);
    bodyGroup.add(slat);
  }

  // Headlights
  const headlightMeshes: THREE.Mesh[] = [];
  const headlightSpots: THREE.SpotLight[] = [];
  for (const side of [-1, 1]) {
    const hlMat = new THREE.MeshStandardMaterial({
      color: 0xfff3c4,
      emissive: 0xffe49e,
      emissiveIntensity: 0.6,
      roughness: 0.15,
    });
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.09), hlMat);
    hl.position.set(side * (width * 0.36), chassisY + 0.12 + lowerCabH * 0.34, cabZ - cabLen * 0.5 - 0.04);
    bodyGroup.add(hl);
    headlightMeshes.push(hl);

    // One combined forward spotlight center for performance on mobile
    if (side === -1) {
      const spot = new THREE.SpotLight(0xffe7b3, 0, 58, Math.PI / 5.2, 0.55, 1.4);
      spot.position.set(0, chassisY + 0.55, cabZ - cabLen * 0.55);
      spot.target.position.set(0, 0.2, cabZ - 26);
      bodyGroup.add(spot);
      bodyGroup.add(spot.target);
      headlightSpots.push(spot);
    }
  }

  // Vertical chrome exhaust stack(s) behind cab (classic Indian highway style)
  if (!isPickup) {
    for (const side of [-1, 1]) {
      const exhaust = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.075, cabH + 0.62, 10),
        chromeMat
      );
      exhaust.position.set(side * (width * 0.5 + 0.04), chassisY + cabH * 0.62, cabZ + cabLen * 0.48);
      bodyGroup.add(exhaust);
    }
  } else {
    const exhaust = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.055, cabH + 0.38, 10),
      chromeMat
    );
    exhaust.position.set(-width * 0.5 - 0.04, chassisY + cabH * 0.52, cabZ + cabLen * 0.44);
    bodyGroup.add(exhaust);
  }

  // Ornate painted Rajasthani windshield sun-visor banner & cab crown (standard on ALL trucks!)
  const roofY = chassisY + 0.2 + lowerCabH + upperH;
  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(width * 1.02, isPickup ? 0.24 : 0.3, 0.12),
    visorArtMat
  );
  visor.position.set(0, roofY - 0.02, cabZ - cabLen * 0.46);
  visor.rotation.x = 0.22;
  bodyGroup.add(visor);

  // Built-in miniature Rajasthani roof marker bulbs across the brow
  const markerColors = [0xfacc15, 0x22c55e, 0xef4444, 0x38bdf8, 0xf97316];
  for (let i = 0; i < 5; i++) {
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.048, 6, 6),
      new THREE.MeshBasicMaterial({ color: markerColors[i % markerColors.length] })
    );
    bulb.position.set((i - 2) * (width * 0.19), roofY + 0.14, cabZ - cabLen * 0.42);
    bodyGroup.add(bulb);
  }

  // Painted wooden Rajasthani Taj (cab forehead) on all trucks
  const tajBase = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.94, isPickup ? 0.2 : 0.34, cabLen * 0.42),
    maroonTrimMat
  );
  tajBase.position.set(0, roofY + (isPickup ? 0.16 : 0.24), cabZ - cabLen * 0.12);
  tajBase.castShadow = true;
  bodyGroup.add(tajBase);
  const tajGoldTrim = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.98, 0.06, cabLen * 0.44),
    brassMat
  );
  tajGoldTrim.position.set(0, roofY + (isPickup ? 0.26 : 0.41), cabZ - cabLen * 0.12);
  bodyGroup.add(tajGoldTrim);

  // Indian truck decorations (Garland / Carrier / Royal Crown)
  if (config.decorStyle === 'garland' || config.decorStyle === 'royal') {
    const garlandColors = [0xf97316, 0xfacc15, 0xef4444];
    for (let i = 0; i < 9; i++) {
      const t = (i / 8 - 0.5) * width * 0.92;
      const flower = new THREE.Mesh(
        new THREE.SphereGeometry(0.088, 8, 8),
        new THREE.MeshStandardMaterial({ color: garlandColors[i % garlandColors.length], roughness: 0.78 })
      );
      flower.position.set(t, chassisY + 0.28 - Math.cos(t * 1.4) * 0.14, bumperZ - 0.28);
      bodyGroup.add(flower);
    }
  }
  if (config.decorStyle === 'carrier' || config.decorStyle === 'royal') {
    const rack = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.9, 0.18, cabLen * 0.44),
      brassMat
    );
    rack.position.set(0, roofY + (isPickup ? 0.18 : 0.22), cabZ + cabLen * 0.24);
    bodyGroup.add(rack);
  }
  if (config.decorStyle === 'royal') {
    // Iconic painted Indian truck crown arch + twin saffron flags perched cleanly atop the Taj
    const crownY = roofY + (isPickup ? 0.48 : 0.62);
    const crown = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.92, 0.34, 0.16),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4, metalness: 0.2 })
    );
    crown.position.set(0, crownY, cabZ - cabLen * 0.24);
    bodyGroup.add(crown);
    const bulbColors = [0x22c55e, 0xfacc15, 0xef4444, 0x38bdf8];
    for (let i = 0; i < 5; i++) {
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.058, 6, 6),
        new THREE.MeshBasicMaterial({ color: bulbColors[i % bulbColors.length] })
      );
      bulb.position.set((i - 2) * (width * 0.18), crownY + 0.22, cabZ - cabLen * 0.24);
      bodyGroup.add(bulb);
    }
    for (const side of [-1, 1]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.9, 6), chromeMat);
      pole.position.set(side * (width * 0.46), crownY + 0.15, cabZ - cabLen * 0.24);
      bodyGroup.add(pole);
      const flag = new THREE.Mesh(
        new THREE.BoxGeometry(0.03, 0.28, 0.44),
        new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.8 })
      );
      flag.position.set(side * (width * 0.46), crownY + 0.42, cabZ - cabLen * 0.24 + 0.22);
      bodyGroup.add(flag);
    }
  }

  // Front steerable wheel pivots & rolling wheels
  const frontWheelPivots: THREE.Group[] = [];
  const rollingWheels: THREE.Mesh[] = [];
  const frontZ = cabZ - cabLen * 0.12;
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * (width * 0.46), wheelRadius, frontZ);
    const w = buildWheel(wheelRadius, wheelWidth, config.wheelStyle);
    pivot.add(w);
    bodyGroup.add(pivot);
    frontWheelPivots.push(pivot);
    rollingWheels.push(w);
  }

  // Rear axle wheels on tractor / rigid truck
  const rearAxlesZ = isTrailer
    ? [1.3, 2.55]
    : spec.tier >= 5
      ? [spec.lengthM * 0.5 - 1.15, spec.lengthM * 0.5 - 2.35]
      : [spec.lengthM * 0.5 - 1.35];

  for (const rz of rearAxlesZ) {
    for (const side of [-1, 1]) {
      const w = buildWheel(wheelRadius, wheelWidth * (isPickup ? 1 : 1.35), config.wheelStyle);
      w.position.set(side * (width * 0.45), wheelRadius, rz);
      bodyGroup.add(w);
      rollingWheels.push(w);
    }
  }

  const brakeLightMeshes: THREE.Mesh[] = [];

  // Cargo Bed / Articulated Trailer
  let trailerPivot: THREE.Group | undefined;
  const addCargoBed = (parent: THREE.Group, bedZ: number, len: number) => {
    const bedY = chassisY + 0.18;
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.04, 0.18, len),
      woodBedMat
    );
    floor.position.set(0, bedY, bedZ);
    floor.castShadow = true;
    floor.receiveShadow = true;
    parent.add(floor);

    const sideH = isPickup ? 0.96 : isTrailer ? 1.08 : 1.72;
    for (const side of [-1, 1]) {
      // Painted Rajasthani wooden side panels (ALL trucks!)
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, sideH, len), sideArtMat);
      rail.position.set(side * (width * 0.5 - 0.04), bedY + sideH * 0.5 + 0.06, bedZ);
      rail.castShadow = true;
      parent.add(rail);

      // Ornate top wooden rail cap painted gold-brass
      const topCap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, len + 0.04), brassMat);
      topCap.position.set(side * (width * 0.5 - 0.04), bedY + sideH + 0.09, bedZ);
      parent.add(topCap);

      // Vertical corner posts with brass finials
      for (const end of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, sideH + 0.22, 0.18), maroonTrimMat);
        post.position.set(side * (width * 0.5 - 0.03), bedY + sideH * 0.5 + 0.1, bedZ + end * (len * 0.5 - 0.08));
        parent.add(post);
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), brassMat);
        knob.position.set(side * (width * 0.5 - 0.03), bedY + sideH + 0.25, bedZ + end * (len * 0.5 - 0.08));
        parent.add(knob);
      }

      // Rear rubber mudflap reading RJ-07 BIKANER
      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.46, 0.04), mudflapMat);
      flap.position.set(side * (width * 0.42), wheelRadius * 0.56, bedZ + len * 0.5 - 0.18);
      parent.add(flap);

      // Side amber reflector markers along bed
      for (let m = -1; m <= 1; m++) {
        const ref = new THREE.Mesh(
          new THREE.BoxGeometry(0.04, 0.08, 0.24),
          new THREE.MeshBasicMaterial({ color: m === 1 ? 0xef4444 : 0xfacc15 })
        );
        ref.position.set(side * (width * 0.5 + 0.04), bedY + 0.08, bedZ + m * (len * 0.34));
        parent.add(ref);
      }
    }

    // Front headboard behind cab painted in maroon + gold trim
    const headBoard = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.06, sideH + 0.24, 0.14),
      maroonTrimMat
    );
    headBoard.position.set(0, bedY + (sideH + 0.24) * 0.5 + 0.06, bedZ - len * 0.5 + 0.06);
    headBoard.castShadow = true;
    parent.add(headBoard);

    // Classic overhead steel rope/tarp bow arches on cargo bed (signature Rajasthan truck silhouette!)
    const bowCount = isPickup ? 2 : 3;
    for (let b = 0; b < bowCount; b++) {
      const bz = bedZ + (b / Math.max(1, bowCount - 1) - 0.5) * (len * 0.72);
      const archGeo = new THREE.TorusGeometry(width * 0.49, 0.04, 6, 16, Math.PI);
      const arch = new THREE.Mesh(archGeo, brassMat);
      arch.position.set(0, bedY + sideH + 0.08, bz);
      parent.add(arch);
    }

    // Rear tailgate featuring authentic Indian painted truck art on ALL trucks!
    const tailgate = new THREE.Mesh(
      new THREE.BoxGeometry(width, sideH, 0.14),
      backArtMat
    );
    tailgate.position.set(0, bedY + sideH * 0.5 + 0.06, bedZ + len * 0.5 - 0.06);
    tailgate.castShadow = true;
    parent.add(tailgate);

    // Rear yellow commercial RJ-07 number plate
    const rearPlate = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.19, 0.05), plateMat);
    rearPlate.position.set(0, bedY - 0.05, bedZ + len * 0.5 + 0.06);
    parent.add(rearPlate);

    // Brake lights
    for (const side of [-1, 1]) {
      const blMat = new THREE.MeshStandardMaterial({
        color: 0xb91c1c,
        emissive: 0xef4444,
        emissiveIntensity: 0.35,
        roughness: 0.25,
      });
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.08), blMat);
      bl.position.set(side * (width * 0.38), bedY - 0.04, bedZ + len * 0.5 + 0.06);
      parent.add(bl);
      brakeLightMeshes.push(bl);
    }

    if (cargoId) {
      const cargo = buildCargoLoad(cargoId, width, len, bedY + 0.08);
      cargo.position.z = bedZ;
      parent.add(cargo);
    }
  };

  if (isTrailer) {
    trailerPivot = new THREE.Group();
    trailerPivot.position.set(0, 0, 1.9);
    addCargoBed(trailerPivot, 3.6, bedLen);
    // Trailer rear wheels
    for (const rz of [5.8, 7.0]) {
      for (const side of [-1, 1]) {
        const w = buildWheel(wheelRadius, wheelWidth * 1.35, config.wheelStyle);
        w.position.set(side * (width * 0.46), wheelRadius, rz);
        trailerPivot.add(w);
        rollingWheels.push(w);
      }
    }
    addContactShadow(trailerPivot, width + 1.2, bedLen + 1.2, 0.03);
    root.add(trailerPivot);
    addContactShadow(bodyGroup, width + 1.0, 6.2, 0.03);
  } else {
    const bedZ = cabZ + cabLen * 0.5 + bedLen * 0.5 + 0.22;
    addCargoBed(bodyGroup, bedZ, bedLen);
    addContactShadow(bodyGroup, width + 1.1, spec.lengthM + 1.1, 0.03);
  }

  return {
    root,
    bodyGroup,
    trailerPivot,
    frontWheelPivots,
    rollingWheels,
    steeringWheel,
    headlightMeshes,
    headlightSpots,
    brakeLightMeshes,
    cockpitAnchor,
  };
}

export function buildTrafficVehicle(kind: 'auto' | 'car' | 'bus' | 'truck'): THREE.Group {
  const g = new THREE.Group();
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e1e1f, roughness: 0.88 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x456070, roughness: 0.18, metalness: 0.45 });

  if (kind === 'auto') {
    // Classic Indian green-and-yellow auto-rickshaw
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 0.72, 2.3),
      new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.48, metalness: 0.2 })
    );
    body.position.y = 0.62;
    body.castShadow = true;
    g.add(body);
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(1.26, 0.68, 1.9),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.58 })
    );
    canopy.position.set(0, 1.32, 0.1);
    canopy.castShadow = true;
    g.add(canopy);
    for (const [x, z] of [[0, -0.88], [-0.58, 0.76], [0.58, 0.76]]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 10), darkMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(x, 0.24, z);
      g.add(w);
    }
    return g;
  }

  if (kind === 'bus') {
    const busColor = Math.random() > 0.5 ? 0xb91c1c : 0x1d4ed8;
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(2.55, 2.65, 9.2),
      new THREE.MeshStandardMaterial({ color: busColor, roughness: 0.42, metalness: 0.24 })
    );
    body.position.y = 1.85;
    body.castShadow = true;
    g.add(body);
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(2.59, 0.62, 8.8),
      glassMat
    );
    strip.position.y = 2.3;
    g.add(strip);
    for (const z of [-2.9, 2.6]) {
      for (const side of [-1, 1]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.34, 12), darkMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(side * 1.16, 0.46, z);
        g.add(w);
      }
    }
    return g;
  }

  if (kind === 'truck') {
    const cab = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 2.1, 2.0),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.46, metalness: 0.25 })
    );
    cab.position.set(0, 1.55, -2.4);
    cab.castShadow = true;
    g.add(cab);
    const cargo = new THREE.Mesh(
      new THREE.BoxGeometry(2.35, 2.3, 4.9),
      new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.72, metalness: 0.1 })
    );
    cargo.position.set(0, 1.75, 1.2);
    cargo.castShadow = true;
    g.add(cargo);
    for (const z of [-2.4, 2.3]) {
      for (const side of [-1, 1]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.34, 12), darkMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(side * 1.1, 0.46, z);
        g.add(w);
      }
    }
    return g;
  }

  // Indian highway sedan/cab
  const carPalette = [0xf1f5f9, 0x94a3b8, 0xb91c1c, 0x1e3a8a, 0xd4a373];
  const color = carPalette[Math.floor(Math.random() * carPalette.length)];
  const chassis = new THREE.Mesh(
    new THREE.BoxGeometry(1.78, 0.65, 4.1),
    new THREE.MeshPhysicalMaterial({ color, roughness: 0.3, metalness: 0.35, clearcoat: 0.5 })
  );
  chassis.position.y = 0.64;
  chassis.castShadow = true;
  g.add(chassis);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.58, 2.1), glassMat);
  cabin.position.set(0, 1.2, 0.15);
  g.add(cabin);
  for (const z of [-1.25, 1.25]) {
    for (const side of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 10), darkMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(side * 0.85, 0.32, z);
      g.add(w);
    }
  }
  return g;
}

export function buildLandmarkModel(kind: LandmarkKind, name: string): THREE.Group {
  const g = new THREE.Group();

  const redStone = new THREE.MeshStandardMaterial({
    map: getSandstoneTexture('#a94d38'),
    roughness: 0.84,
    metalness: 0.04,
  });
  const goldStone = new THREE.MeshStandardMaterial({
    map: getSandstoneTexture('#d4a652'),
    roughness: 0.82,
    metalness: 0.05,
  });
  const pinkStone = new THREE.MeshStandardMaterial({
    map: getSandstoneTexture('#cc7167'),
    roughness: 0.78,
    metalness: 0.04,
  });
  const whiteMarble = new THREE.MeshStandardMaterial({
    map: getSandstoneTexture('#efe8db'),
    roughness: 0.42,
    metalness: 0.08,
  });
  const domeTrim = new THREE.MeshStandardMaterial({ color: 0xdfb15b, metalness: 0.72, roughness: 0.28 });

  const addDome = (x: number, y: number, z: number, r: number, mat: THREE.Material) => {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), mat);
    dome.position.set(x, y, z);
    dome.castShadow = true;
    g.add(dome);
    const finial = new THREE.Mesh(new THREE.ConeGeometry(r * 0.16, r * 0.6, 8), domeTrim);
    finial.position.set(x, y + r * 1.15, z);
    g.add(finial);
  };

  if (kind === 'fort-red' || kind === 'fort-gold' || kind === 'fort-hill') {
    const mat = kind === 'fort-gold' ? goldStone : kind === 'fort-red' ? redStone : new THREE.MeshStandardMaterial({
      map: getSandstoneTexture('#b6784f'),
      roughness: 0.85,
    });
    const baseH = kind === 'fort-hill' ? 10 : 1.5;
    if (kind === 'fort-hill') {
      const rock = new THREE.Mesh(
        new THREE.ConeGeometry(28, 13, 9),
        new THREE.MeshStandardMaterial({ color: 0x7c654d, roughness: 0.94 })
      );
      rock.scale.set(1.4, 1, 0.9);
      rock.position.y = 5.5;
      g.add(rock);
    }
    // Main rampart wall
    const wall = new THREE.Mesh(new THREE.BoxGeometry(36, 13, 14), mat);
    wall.position.y = baseH + 6.5;
    wall.castShadow = true;
    wall.receiveShadow = true;
    g.add(wall);
    // Corner bastions + domed chhatris
    for (const side of [-1, 1]) {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 5.4, 17, 14), mat);
      tower.position.set(side * 18, baseH + 8.5, 4);
      tower.castShadow = true;
      g.add(tower);
      addDome(side * 18, baseH + 17.5, 4, 3.6, mat);
    }
    // Central grand gateway palace
    const central = new THREE.Mesh(new THREE.BoxGeometry(14, 18, 10), mat);
    central.position.set(0, baseH + 9, -1);
    central.castShadow = true;
    g.add(central);
    addDome(0, baseH + 18.2, -1, 4.2, whiteMarble);
    // Grand dark archway
    const arch = new THREE.Mesh(
      new THREE.BoxGeometry(5.5, 7.5, 1.2),
      new THREE.MeshStandardMaterial({ color: 0x241610, roughness: 0.9 })
    );
    arch.position.set(0, baseH + 3.75, 7.1);
    g.add(arch);
    // Crenellations
    for (let i = -14; i <= 14; i += 4) {
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.8, 1.2), mat);
      merlon.position.set(i, baseH + 13.8, 6.4);
      g.add(merlon);
    }
  } else if (kind === 'palace-pink' || kind === 'palace-white') {
    const mat = kind === 'palace-pink' ? pinkStone : whiteMarble;
    const tiers = kind === 'palace-pink' ? 4 : 3;
    for (let i = 0; i < tiers; i++) {
      const w = 28 - i * 4.6;
      const h = 5.4;
      const tier = new THREE.Mesh(new THREE.BoxGeometry(w, h, 8 - i * 0.8), mat);
      tier.position.y = i * h + h * 0.5;
      tier.castShadow = true;
      g.add(tier);
      // Iconic arched jharokha windows
      const wins = Math.max(3, Math.floor(w / 3.8));
      for (let j = 0; j < wins; j++) {
        const wx = (j - (wins - 1) / 2) * 3.4;
        const win = new THREE.Mesh(
          new THREE.BoxGeometry(1.2, 2.2, 0.4),
          new THREE.MeshStandardMaterial({ color: 0x3b221e, roughness: 0.7 })
        );
        win.position.set(wx, i * h + h * 0.5, (8 - i * 0.8) * 0.5 + 0.08);
        g.add(win);
      }
    }
    const topY = tiers * 5.4;
    addDome(0, topY + 0.5, 0, 3.8, mat);
    addDome(-6, topY - 1.2, 0, 2.2, mat);
    addDome(6, topY - 1.2, 0, 2.2, mat);
  } else if (kind === 'temple') {
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(24, 3, 20), whiteMarble);
    plinth.position.y = 1.5;
    plinth.castShadow = true;
    g.add(plinth);
    const hall = new THREE.Mesh(new THREE.BoxGeometry(16, 7.5, 14), whiteMarble);
    hall.position.y = 6.75;
    hall.castShadow = true;
    g.add(hall);
    // Tall shikhara spire
    const shikhara = new THREE.Mesh(new THREE.ConeGeometry(5.2, 16, 8), whiteMarble);
    shikhara.position.y = 17.5;
    shikhara.castShadow = true;
    g.add(shikhara);
    const flag = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 2.5, 4.2),
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.75 })
    );
    flag.position.set(0, 25.5, 2.1);
    g.add(flag);
    addDome(-5.5, 10.6, 4.2, 2.2, whiteMarble);
    addDome(5.5, 10.6, 4.2, 2.2, whiteMarble);
  } else if (kind === 'lake-palace') {
    const water = new THREE.Mesh(
      new THREE.CircleGeometry(28, 32),
      new THREE.MeshPhysicalMaterial({ color: 0x1d6b8a, roughness: 0.14, metalness: 0.2, clearcoat: 0.85 })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.y = 0.22;
    g.add(water);
    const island = new THREE.Mesh(new THREE.BoxGeometry(18, 8.5, 12), whiteMarble);
    island.position.y = 4.25;
    island.castShadow = true;
    g.add(island);
    addDome(0, 8.8, 0, 3.4, whiteMarble);
    addDome(-6, 8.4, 2, 2.0, whiteMarble);
    addDome(6, 8.4, 2, 2.0, whiteMarble);
  } else if (kind === 'tower') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(10, 4, 10), goldStone);
    base.position.y = 2;
    g.add(base);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 4.0, 24, 12), goldStone);
    shaft.position.y = 16;
    shaft.castShadow = true;
    g.add(shaft);
    addDome(0, 28, 0, 2.9, whiteMarble);
  } else if (kind === 'stepwell') {
    const rim = new THREE.Mesh(new THREE.BoxGeometry(28, 2.5, 24), goldStone);
    rim.position.y = 1.25;
    g.add(rim);
    const inner = new THREE.Mesh(new THREE.BoxGeometry(22, 6, 18), redStone);
    inner.position.y = 3;
    g.add(inner);
    addDome(-10, 4.2, 8, 2.2, goldStone);
    addDome(10, 4.2, 8, 2.2, goldStone);
  } else if (kind === 'dunes') {
    for (let i = 0; i < 4; i++) {
      const dune = new THREE.Mesh(
        new THREE.SphereGeometry(18 + i * 3, 18, 12),
        new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0xdfb168 : 0xcea052, roughness: 0.94 })
      );
      dune.scale.set(1.8, 0.42, 1.0);
      dune.position.set((i - 1.5) * 14, -2.5, (i % 2) * 8);
      g.add(dune);
    }
  } else {
    // Dam / Royal Gate
    const wall = new THREE.Mesh(new THREE.BoxGeometry(34, 11, 6), redStone);
    wall.position.y = 5.5;
    wall.castShadow = true;
    g.add(wall);
    addDome(-13, 11.5, 0, 2.8, whiteMarble);
    addDome(13, 11.5, 0, 2.8, whiteMarble);
    const opening = new THREE.Mesh(
      new THREE.BoxGeometry(9, 7.5, 6.4),
      new THREE.MeshStandardMaterial({ color: 0x261a14 })
    );
    opening.position.y = 3.75;
    g.add(opening);
  }

  // Grounded monument nameplate facing the highway
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(14, 4.6, 0.5),
    new THREE.MeshStandardMaterial({
      map: getSignTexture(name.toUpperCase(), 'HERITAGE LANDMARK · RAJASTHAN', '#78350f', '#fef3c7'),
      roughness: 0.5,
    })
  );
  board.position.set(0, 3.2, 16);
  g.add(board);

  return g;
}

export function buildDhaba(label: string): THREE.Group {
  const g = new THREE.Group();
  // Mud-sandstone building
  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(13, 4.2, 7.5),
    new THREE.MeshStandardMaterial({ color: 0xd6b07c, roughness: 0.88 })
  );
  wall.position.y = 2.1;
  wall.castShadow = true;
  g.add(wall);

  // Shaded corrugated tin awning
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(15.5, 0.3, 11.5),
    new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.65, metalness: 0.3 })
  );
  roof.position.set(0, 4.15, 2.0);
  roof.rotation.x = 0.08;
  roof.castShadow = true;
  g.add(roof);

  // Support poles
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.7 });
  for (const x of [-6.8, -2.2, 2.2, 6.8]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 3.9, 8), poleMat);
    pole.position.set(x, 1.95, 6.8);
    g.add(pole);
  }

  // Painted highway dhaba sign
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(11, 2.6, 0.3),
    new THREE.MeshStandardMaterial({
      map: getSignTexture(label, 'TEA · FOOD · TRUCK PARKING', '#b45309', '#fef08a'),
      roughness: 0.45,
    })
  );
  sign.position.set(0, 5.6, 5.2);
  g.add(sign);

  // Warm string bulb strip for dusk/night atmosphere
  for (let i = -6; i <= 6; i += 2) {
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xfde047 })
    );
    bulb.position.set(i, 3.7, 7.2);
    g.add(bulb);
  }

  return g;
}

export function buildPetrolPump(): THREE.Group {
  const g = new THREE.Group();
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.38, metalness: 0.25 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.35, metalness: 0.2 });

  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(15, 0.18, 12),
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85 })
  );
  pad.position.y = 0.09;
  g.add(pad);

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(14, 1.15, 10), canopyMat);
  canopy.position.y = 5.6;
  canopy.castShadow = true;
  g.add(canopy);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(14.1, 0.35, 10.1), trimMat);
  stripe.position.y = 5.25;
  g.add(stripe);

  const pillarMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
  for (const x of [-4.6, 4.6]) {
    for (const z of [-2.8, 2.8]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.65, 5.2, 0.65), pillarMat);
      col.position.set(x, 2.6, z);
      g.add(col);
    }
  }

  // Fuel dispenser islands
  for (const x of [-2.1, 2.1]) {
    const pump = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 2.0, 0.6),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 })
    );
    pump.position.set(x, 1.1, 0);
    g.add(pump);
  }

  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(9.5, 2.4, 0.3),
    new THREE.MeshStandardMaterial({
      map: getSignTexture('DIESEL · PETROL', '24 HR HIGHWAY FUEL STATION', '#1e3a8a', '#ffffff'),
      roughness: 0.4,
    })
  );
  sign.position.set(0, 7.2, 4.9);
  g.add(sign);

  return g;
}

export function buildDeliveryArch(districtName: string, landmarkName: string): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    map: getSandstoneTexture('#c96a42'),
    roughness: 0.78,
  });
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 9.5, 2.2), mat);
    pillar.position.set(side * 9.6, 4.75, 0);
    pillar.castShadow = true;
    g.add(pillar);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1.4, 12, 8), mat);
    dome.position.set(side * 9.6, 10.1, 0);
    g.add(dome);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(21.4, 2.6, 1.4), mat);
  beam.position.set(0, 9.2, 0);
  beam.castShadow = true;
  g.add(beam);

  const banner = new THREE.Mesh(
    new THREE.BoxGeometry(16, 2.1, 0.3),
    new THREE.MeshStandardMaterial({
      map: getSignTexture(`WELCOME TO ${districtName.toUpperCase()}`, landmarkName, '#7c2d12', '#fef3c7'),
      roughness: 0.45,
    })
  );
  banner.position.set(0, 9.2, 0.85);
  g.add(banner);
  const bannerBack = banner.clone();
  bannerBack.position.z = -0.85;
  bannerBack.rotation.y = Math.PI;
  g.add(bannerBack);

  return g;
}

export function buildRajasthaniHouse(colorHex: string): THREE.Group {
  const g = new THREE.Group();
  const w = 5.2 + Math.random() * 2.5;
  const h = 3.6 + Math.random() * 1.8;
  const d = 4.6 + Math.random() * 2.2;
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.86 })
  );
  body.position.y = h * 0.5;
  body.castShadow = true;
  g.add(body);
  const parapet = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.35, 0.55, d + 0.35),
    new THREE.MeshStandardMaterial({ color: 0xe6dac5, roughness: 0.8 })
  );
  parapet.position.y = h + 0.25;
  g.add(parapet);
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 2.0, 0.2),
    new THREE.MeshStandardMaterial({ color: 0x3b2316, roughness: 0.82 })
  );
  door.position.set(0, 1.0, d * 0.5 + 0.05);
  g.add(door);
  return g;
}

export function buildDesertTree(isLush: boolean): THREE.Group {
  const g = new THREE.Group();
  const trunkH = 3.2 + Math.random() * 1.8;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.34, trunkH, 7),
    new THREE.MeshStandardMaterial({ color: 0x5c432c, roughness: 0.94 })
  );
  trunk.position.y = trunkH * 0.5;
  trunk.castShadow = true;
  g.add(trunk);

  const foliageColor = isLush ? 0x4f7537 : 0x667844;
  const foliageMat = new THREE.MeshStandardMaterial({ color: foliageColor, roughness: 0.9 });
  const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.1 + Math.random() * 0.9, 1), foliageMat);
  crown.scale.set(1.35, 0.55, 1.2);
  crown.position.y = trunkH + 0.4;
  crown.castShadow = true;
  g.add(crown);
  return g;
}

export function buildCamel(): THREE.Group {
  const g = new THREE.Group();
  const coat = new THREE.MeshStandardMaterial({ color: 0xc2955d, roughness: 0.92 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.95, 1.9), coat);
  body.position.y = 1.65;
  body.castShadow = true;
  g.add(body);
  const hump = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 8), coat);
  hump.position.set(0, 2.22, 0.05);
  g.add(hump);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 1.15, 7), coat);
  neck.position.set(0, 2.25, -0.95);
  neck.rotation.x = 0.55;
  g.add(neck);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.62), coat);
  head.position.set(0, 2.7, -1.35);
  g.add(head);
  for (const [lx, lz] of [[-0.28, -0.68], [0.28, -0.68], [-0.28, 0.68], [0.28, 0.68]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.3, 6), coat);
    leg.position.set(lx, 0.65, lz);
    g.add(leg);
  }
  return g;
}

export function buildRoadSign(title: string, subtitle: string): THREE.Group {
  const g = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.65, roughness: 0.35 });
  for (const sx of [-1.8, 1.8]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4.6, 8), postMat);
    post.position.set(sx, 2.3, 0);
    g.add(post);
  }
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(5.2, 2.0, 0.16),
    new THREE.MeshStandardMaterial({
      map: getSignTexture(title, subtitle, '#15803d', '#ffffff'),
      roughness: 0.45,
    })
  );
  board.position.set(0, 4.2, 0.08);
  g.add(board);
  return g;
}

export function buildHotel(name: string, wallHex = '#e6c69c'): THREE.Group {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({
    map: getSandstoneTexture(wallHex),
    roughness: 0.78,
    metalness: 0.04,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.56 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.65, roughness: 0.3 });
  const winGlow = new THREE.MeshBasicMaterial({ color: 0xfde68a });

  // Ground lobby + upper hotel floor
  const body = new THREE.Mesh(new THREE.BoxGeometry(15.5, 9.2, 9.5), wallMat);
  body.position.y = 4.6;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Decorative parapet cornice & twin corner chhatri domes
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(16.2, 0.75, 10.2), trimMat);
  cornice.position.y = 9.35;
  g.add(cornice);
  for (const sx of [-5.8, 5.8]) {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1.5, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), wallMat);
    dome.position.set(sx, 9.9, 2.2);
    g.add(dome);
    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.85, 6), goldMat);
    finial.position.set(sx, 11.6, 2.2);
    g.add(finial);
  }

  // Entrance canopy
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.4, 3.8), trimMat);
  canopy.position.set(0, 3.4, 6.2);
  g.add(canopy);
  for (const sx of [-2.8, 2.8]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 3.4, 8), goldMat);
    col.position.set(sx, 1.7, 7.6);
    g.add(col);
  }

  // Glowing hotel windows (2 floors)
  for (const floorY of [2.1, 6.3]) {
    for (let i = -2; i <= 2; i++) {
      if (floorY === 2.1 && i === 0) continue; // doorway
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.85, 0.16), winGlow);
      win.position.set(i * 2.6, floorY, 4.78);
      g.add(win);
    }
  }
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 2.8, 0.2),
    new THREE.MeshStandardMaterial({ color: 0x2a1810, roughness: 0.7 })
  );
  door.position.set(0, 1.4, 4.8);
  g.add(door);

  // Illuminated rooftop hotel sign
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(12.2, 2.4, 0.35),
    new THREE.MeshStandardMaterial({
      map: getSignTexture(`HOTEL ${name.toUpperCase()}`, 'AC ROOMS · RESTAURANT · PARKING', '#7f1d1d', '#fde047'),
      roughness: 0.35,
      emissive: 0x451a03,
      emissiveIntensity: 0.35,
    })
  );
  sign.position.set(0, 11.1, 4.2);
  g.add(sign);

  return g;
}

export function buildBazaarRow(cityName: string, accentHex = '#c2410c'): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(16.5, 4.8, 6.2),
    new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.84 })
  );
  base.position.y = 2.4;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const parapet = new THREE.Mesh(
    new THREE.BoxGeometry(17.0, 0.55, 6.6),
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.75 })
  );
  parapet.position.y = 5.05;
  g.add(parapet);

  const awningColors = [0xdc2626, 0x0f766e, 0xd97706];
  const shutterColors = [0x1e293b, 0x451a03, 0x064e3b];
  for (let i = 0; i < 3; i++) {
    const sx = (i - 1) * 5.2;
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(4.5, 0.18, 2.4),
      new THREE.MeshStandardMaterial({ color: awningColors[i], roughness: 0.65 })
    );
    awning.position.set(sx, 3.25, 3.9);
    awning.rotation.x = 0.25;
    g.add(awning);

    const shopFront = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 2.5, 0.16),
      new THREE.MeshStandardMaterial({
        color: shutterColors[i],
        emissive: 0xfde68a,
        emissiveIntensity: 0.18,
      })
    );
    shopFront.position.set(sx, 1.35, 3.12);
    g.add(shopFront);
  }

  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(13.2, 1.9, 0.28),
    new THREE.MeshStandardMaterial({
      map: getSignTexture(`${cityName.toUpperCase()} BAZAAR`, 'SWEETS · SPICES · HANDICRAFTS · TEA', '#065f46', '#fef08a'),
      roughness: 0.42,
    })
  );
  sign.position.set(0, 6.1, 3.0);
  g.add(sign);

  return g;
}

export function buildStreetLight(): THREE.Group {
  const g = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.72, roughness: 0.32 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 6.4, 7), poleMat);
  pole.position.y = 3.2;
  g.add(pole);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 0.12), poleMat);
  arm.position.set(0.7, 6.3, 0);
  g.add(arm);
  const lamp = new THREE.Mesh(
    new THREE.BoxGeometry(0.65, 0.18, 0.34),
    new THREE.MeshBasicMaterial({ color: 0xfff3c4 })
  );
  lamp.position.set(1.35, 6.16, 0);
  g.add(lamp);
  return g;
}
