import * as THREE from 'three';
import {
  createCrinkleEnamelTextures,
  createKeycapTexture,
  createNameplateTexture,
  createRulerTexture,
  createWalnutDeskTextures,
  createContactShadowTexture,
} from './typewriterTextures';

export const PLATEN_Y = 1.72;
export const PLATEN_Z = -0.92;
export const PLATEN_R = 0.34;
export const PAPER_W = 3.72;

// C1-tangent continuous paper profile:
// paper leaves the platen roller at angle === tiltBack (0.18 rad) with ZERO kink or UV stretch!
const PAPER_R = PLATEN_R + 0.016;
const PAPER_BOTTOM_ANGLE = -0.82; // tucked cleanly under platen curve
const PAPER_TILT_BACK = 0.18; // ~10.3 deg ergonomic recline facing player
const PAPER_TOP_ARC_ANGLE = PAPER_TILT_BACK;
const PAPER_ARC_LEN = PAPER_R * (PAPER_TOP_ARC_ANGLE - PAPER_BOTTOM_ANGLE); // 0.356 units
const PAPER_FLAT_LEN = 2.48; // flat upright viewing sheet
export const PAPER_TOTAL_S = PAPER_ARC_LEN + PAPER_FLAT_LEN; // 2.836 units (matches 1024x780 canvas 1:1!)

// Physical strike point on the flat upright sheet corresponding to STRIKE_CANVAS_Y = 556 on 780px canvas
const STRIKE_S = PAPER_TOTAL_S * (1 - 556 / 780); // ~0.815 units from bottom
const STRIKE_FLAT_DIST = Math.max(0, STRIKE_S - PAPER_ARC_LEN);
const PAPER_START_Y = PLATEN_Y + PAPER_R * Math.sin(PAPER_TOP_ARC_ANGLE);
const PAPER_START_Z = PLATEN_Z + PAPER_R * Math.cos(PAPER_TOP_ARC_ANGLE);

export const STRIKE_Y = PAPER_START_Y + STRIKE_FLAT_DIST * Math.cos(PAPER_TILT_BACK);
export const STRIKE_Z = PAPER_START_Z - STRIKE_FLAT_DIST * Math.sin(PAPER_TILT_BACK);
export const VIBRATOR_REST_Y = 1.78;

export interface KeyRig {
  char: string;
  mesh: THREE.Group;
  restY: number;
  pressOffset: number;
  pressTarget: number;
}

export interface TypebarRig {
  pivot: THREE.Group;
  restPitch: number;
  strikePitch: number;
  progress: number;
  phase: 'idle' | 'up' | 'down';
  inkTint: 'neutral' | 'green' | 'red';
}

export interface TypewriterRig {
  root: THREE.Group;
  chassisGroup: THREE.Group;
  carriageGroup: THREE.Group;
  platenGroup: THREE.Group;
  returnLeverGroup: THREE.Group;
  paperMesh: THREE.Mesh;
  vibratorGroup: THREE.Group;
  vibratorRibbonMesh: THREE.Mesh;
  spoolLeft: THREE.Group;
  spoolRight: THREE.Group;
  keys: Map<string, KeyRig>;
  spaceKey: KeyRig;
  typebars: Map<string, TypebarRig>;
  typebarOrder: TypebarRig[];
  disposables: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
    textures: THREE.Texture[];
  };
}

const KEY_ROWS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-'],
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', ';', "'"],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M', ',', '.', '/'],
];

const BASKET_CHARS = "QWERTYUIOPASDFGHJKLZXCVBNM,.';-".split('');

function buildUniformArcLengthPaperGeometry(): THREE.BufferGeometry {
  const segX = 1;
  const segY = 64;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= segY; iy++) {
    // True arc-length parameterization: v = s / PAPER_TOTAL_S everywhere!
    const v = iy / segY;
    const s = v * PAPER_TOTAL_S;
    let y = 0;
    let z = 0;

    if (s <= PAPER_ARC_LEN) {
      const angle = PAPER_BOTTOM_ANGLE + s / PAPER_R;
      y = PLATEN_Y + PAPER_R * Math.sin(angle);
      z = PLATEN_Z + PAPER_R * Math.cos(angle);
    } else {
      const d = s - PAPER_ARC_LEN;
      y = PAPER_START_Y + d * Math.cos(PAPER_TILT_BACK);
      z = PAPER_START_Z - d * Math.sin(PAPER_TILT_BACK);
    }

    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX;
      const x = (u - 0.5) * PAPER_W;
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * (segX + 1) + ix;
      const b = a + 1;
      const c = (iy + 1) * (segX + 1) + ix;
      const d = c + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildTypewriterRig(
  paperTexture: THREE.CanvasTexture,
  maxAnisotropy: number
): TypewriterRig {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  const enamel = createCrinkleEnamelTextures(maxAnisotropy);
  trackTex(enamel.map);
  trackTex(enamel.bumpMap);

  const walnut = createWalnutDeskTextures(maxAnisotropy);
  trackTex(walnut.map);
  trackTex(walnut.roughnessMap);

  const nameplateTex = trackTex(createNameplateTexture(maxAnisotropy));
  const rulerTex = trackTex(createRulerTexture(maxAnisotropy));
  const contactShadowTex = trackTex(createContactShadowTexture());

  const enamelMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: enamel.map,
      bumpMap: enamel.bumpMap,
      bumpScale: 0.022,
      metalness: 0.34,
      roughness: 0.6,
      clearcoat: 0.24,
      clearcoatRoughness: 0.44,
    })
  );

  const matteDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x151412,
      metalness: 0.18,
      roughness: 0.88,
    })
  );

  const rubberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x121213,
      metalness: 0.04,
      roughness: 0.94,
    })
  );

  const chromeMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xd4d0c4,
      metalness: 0.94,
      roughness: 0.2,
      clearcoat: 0.32,
      clearcoatRoughness: 0.16,
    })
  );

  const brushedSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x99958c,
      metalness: 0.9,
      roughness: 0.34,
    })
  );

  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc29848,
      metalness: 0.92,
      roughness: 0.28,
    })
  );

  const feltMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4b1518,
      metalness: 0.0,
      roughness: 0.98,
    })
  );

  // Bright, crisp aged paper material with subtle warm bounce so text reads effortlessly from any angle
  const paperMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: paperTexture,
      roughness: 0.94,
      metalness: 0.0,
      emissive: 0xffffff,
      emissiveMap: paperTexture,
      emissiveIntensity: 0.36,
      side: THREE.DoubleSide,
    })
  );

  const deskMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: walnut.map,
      roughnessMap: walnut.roughnessMap,
      roughness: 0.82,
      metalness: 0.05,
    })
  );

  const root = new THREE.Group();

  const desk = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(42, 42)), deskMat);
  desk.rotation.x = -Math.PI / 2;
  desk.position.y = 0;
  desk.receiveShadow = true;
  root.add(desk);

  const blotter = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(7.6, 0.03, 6.2)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x101216, roughness: 0.88, metalness: 0.04 }))
  );
  blotter.position.set(0, 0.015, 0.35);
  blotter.receiveShadow = true;
  root.add(blotter);

  const contactShadow = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(7.0, 6.0)),
    trackMat(
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.78,
      })
    )
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0, 0.032, 0.3);
  root.add(contactShadow);

  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  const footGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.28, 0.12, 20));
  [
    [-2.05, 0.09, -1.35],
    [2.05, 0.09, -1.35],
    [-2.05, 0.09, 2.02],
    [2.05, 0.09, 2.02],
  ].forEach(([fx, fy, fz]) => {
    const foot = new THREE.Mesh(footGeo, rubberMat);
    foot.position.set(fx, fy, fz);
    foot.castShadow = true;
    foot.receiveShadow = true;
    chassisGroup.add(foot);
  });

  const basePlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.78, 0.2, 4.18)), enamelMat);
  basePlate.position.set(0, 0.24, 0.34);
  basePlate.castShadow = true;
  basePlate.receiveShadow = true;
  chassisGroup.add(basePlate);

  const keyWellFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.2, 0.16, 2.0)), matteDarkMat);
  keyWellFloor.position.set(0, 0.38, 1.38);
  keyWellFloor.receiveShadow = true;
  chassisGroup.add(keyWellFloor);

  const cheekShape = new THREE.Shape();
  cheekShape.moveTo(-1.72, 0.34);
  cheekShape.lineTo(2.4, 0.34);
  cheekShape.lineTo(2.4, 0.56);
  cheekShape.lineTo(0.82, 0.96);
  cheekShape.quadraticCurveTo(0.55, 1.34, 0.2, 1.38);
  cheekShape.lineTo(-1.55, 1.38);
  cheekShape.quadraticCurveTo(-1.72, 1.38, -1.72, 1.18);
  cheekShape.closePath();

  const cheekGeo = trackGeo(
    new THREE.ExtrudeGeometry(cheekShape, {
      depth: 0.3,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.035,
      bevelSegments: 4,
    })
  );
  cheekGeo.rotateY(-Math.PI / 2);

  const leftCheek = new THREE.Mesh(cheekGeo, enamelMat);
  leftCheek.position.set(-2.06, 0, 0);
  leftCheek.castShadow = true;
  leftCheek.receiveShadow = true;
  chassisGroup.add(leftCheek);

  const rightCheek = new THREE.Mesh(cheekGeo, enamelMat);
  rightCheek.position.set(2.36, 0, 0);
  rightCheek.castShadow = true;
  rightCheek.receiveShadow = true;
  chassisGroup.add(rightCheek);

  const backWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.42, 1.04, 0.42)), enamelMat);
  backWall.position.set(0, 0.85, -1.5);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  chassisGroup.add(backWall);

  const frontLip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.56, 0.14, 0.18)), enamelMat);
  frontLip.position.set(0, 0.4, 2.36);
  frontLip.castShadow = true;
  chassisGroup.add(frontLip);

  const frontTrim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.6, 0.032, 0.04)), brassMat);
  frontTrim.position.set(0, 0.49, 2.43);
  chassisGroup.add(frontTrim);

  const bridgeTilt = -0.42;
  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(0, 0.96, 0.68);
  bridgeGroup.rotation.x = bridgeTilt;
  chassisGroup.add(bridgeGroup);

  const bridgeBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.14, 0.34, 0.2)), enamelMat);
  bridgeBody.castShadow = true;
  bridgeBody.receiveShadow = true;
  bridgeGroup.add(bridgeBody);

  const nameplate = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(2.05, 0.3)),
    trackMat(
      new THREE.MeshStandardMaterial({
        map: nameplateTex,
        roughness: 0.38,
        metalness: 0.48,
      })
    )
  );
  nameplate.position.set(0, 0, 0.104);
  bridgeGroup.add(nameplate);

  [-1.5, 1.5].forEach((bx) => {
    const stripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.7, 0.022, 0.015)), brassMat);
    stripe.position.set(bx, 0, 0.104);
    bridgeGroup.add(stripe);
  });

  const createRibbonSpool = (xPos: number) => {
    const housing = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.42, 0.45, 0.42, 32, 1, true)), enamelMat);
    housing.position.set(xPos, 1.24, -0.02);
    housing.castShadow = true;
    chassisGroup.add(housing);

    const rim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.42, 0.03, 12, 32)), brassMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(xPos, 1.45, -0.02);
    chassisGroup.add(rim);

    const floorCup = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.42, 28)), matteDarkMat);
    floorCup.rotation.x = -Math.PI / 2;
    floorCup.position.set(xPos, 1.06, -0.02);
    chassisGroup.add(floorCup);

    const spool = new THREE.Group();
    spool.position.set(xPos, 1.32, -0.02);

    const topFlange = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.34, 0.34, 0.026, 28)), brushedSteelMat);
    topFlange.position.y = 0.085;
    spool.add(topFlange);

    const botFlange = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.34, 0.34, 0.026, 28)), brushedSteelMat);
    botFlange.position.y = -0.085;
    spool.add(botFlange);

    const ribbonCoil = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.15, 24)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x161c18, roughness: 0.9, metalness: 0.05 }))
    );
    spool.add(ribbonCoil);

    const thumbNut = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.068, 0.088, 0.11, 16)), brassMat);
    thumbNut.position.y = 0.14;
    spool.add(thumbNut);

    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI * 2) / 3;
      const spoke = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.055, 0.032, 0.2)), matteDarkMat);
      spoke.position.set(Math.sin(a) * 0.19, 0.088, Math.cos(a) * 0.19);
      spoke.rotation.y = a;
      spool.add(spoke);
    }

    chassisGroup.add(spool);
    return spool;
  };

  const spoolLeft = createRibbonSpool(-1.62);
  const spoolRight = createRibbonSpool(1.62);

  const basketWell = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 0.12, 1.45)), matteDarkMat);
  basketWell.position.set(0, 0.9, -0.2);
  chassisGroup.add(basketWell);

  // Brass segment & crimson felt rest arc matched cleanly to typebars striking (0, STRIKE_Y, STRIKE_Z)
  const segCenterZ = -0.8;
  const segY = 1.18;
  const segR = 0.38;

  const segmentArc = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(segR, 0.058, 12, 32, Math.PI * 0.88)),
    brassMat
  );
  segmentArc.rotation.x = Math.PI / 2;
  segmentArc.rotation.z = Math.PI * 0.06;
  segmentArc.position.set(0, segY, segCenterZ);
  chassisGroup.add(segmentArc);

  const restArc = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.16, 0.068, 12, 36, Math.PI * 0.88)),
    feltMat
  );
  restArc.rotation.x = Math.PI / 2;
  restArc.rotation.z = Math.PI * 0.06;
  restArc.position.set(0, 1.29, segCenterZ);
  chassisGroup.add(restArc);

  const typebars = new Map<string, TypebarRig>();
  const typebarOrder: TypebarRig[] = [];
  const barCount = BASKET_CHARS.length;

  const armShaftGeo = trackGeo(new THREE.BoxGeometry(0.02, 0.032, 1.0));
  const slugGeo = trackGeo(new THREE.BoxGeometry(0.058, 0.088, 0.072));

  BASKET_CHARS.forEach((ch, idx) => {
    const t = barCount > 1 ? idx / (barCount - 1) : 0.5;
    const fanAngle = (t - 0.5) * Math.PI * 0.82;
    const px = segR * Math.sin(fanAngle);
    const pz = segCenterZ + segR * Math.cos(fanAngle);

    const dx = 0 - px;
    const dz = STRIKE_Z - pz;
    const horizDist = Math.hypot(dx, dz);
    const dy = STRIKE_Y - segY;
    const armLen = Math.hypot(horizDist, dy);
    const yaw = Math.atan2(dx, dz);
    const strikePitch = Math.atan2(dy, horizDist);
    const restPitch = Math.PI - 0.16;

    const pivot = new THREE.Group();
    pivot.position.set(px, segY, pz);
    pivot.rotation.order = 'YXZ';
    pivot.rotation.y = yaw;
    pivot.rotation.x = -restPitch;

    const arm = new THREE.Mesh(armShaftGeo, chromeMat);
    arm.scale.z = armLen;
    arm.position.set(0, 0, armLen * 0.5);
    arm.castShadow = true;
    pivot.add(arm);

    const slug = new THREE.Mesh(slugGeo, brushedSteelMat);
    slug.position.set(0, 0.015, armLen);
    pivot.add(slug);

    chassisGroup.add(pivot);

    const rig: TypebarRig = {
      pivot,
      restPitch,
      strikePitch,
      progress: 0,
      phase: 'idle',
      inkTint: 'neutral',
    };
    typebars.set(ch, rig);
    typebarOrder.push(rig);
  });

  // Compact ribbon vibrator resting below the lower prompt line, rising briefly on strike
  const vibratorGroup = new THREE.Group();
  vibratorGroup.position.set(0, VIBRATOR_REST_Y, STRIKE_Z + 0.11);

  const forkLeft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.022, 0.12, 0.016)), chromeMat);
  forkLeft.position.set(-0.085, 0, 0);
  vibratorGroup.add(forkLeft);

  const forkRight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.022, 0.12, 0.016)), chromeMat);
  forkRight.position.set(0.085, 0, 0);
  vibratorGroup.add(forkRight);

  const vibratorRibbonMesh = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.24, 0.052, 0.012)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x0f7a3d, roughness: 0.9, metalness: 0.05 }))
  );
  vibratorRibbonMesh.position.set(0, 0.01, 0.01);
  vibratorGroup.add(vibratorRibbonMesh);

  chassisGroup.add(vibratorGroup);

  const makeRibbonStrand = (fromX: number, fromY: number, fromZ: number, toX: number, toY: number, toZ: number) => {
    const start = new THREE.Vector3(fromX, fromY, fromZ);
    const end = new THREE.Vector3(toX, toY, toZ);
    const mid = start.clone().add(end).multiplyScalar(0.5);
    const len = start.distanceTo(end);
    const strand = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.012, 0.055, len)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x18251d, roughness: 0.92, metalness: 0.04 }))
    );
    strand.position.copy(mid);
    strand.lookAt(end);
    chassisGroup.add(strand);
  };
  makeRibbonStrand(-1.32, 1.34, -0.06, -0.1, VIBRATOR_REST_Y + 0.01, STRIKE_Z + 0.11);
  makeRibbonStrand(1.32, 1.34, -0.06, 0.1, VIBRATOR_REST_Y + 0.01, STRIKE_Z + 0.11);

  // Fixed inner chassis support bar beneath the full-travel carriage
  const railGeo = trackGeo(new THREE.CylinderGeometry(0.062, 0.062, 4.72, 20));
  railGeo.rotateZ(Math.PI / 2);
  const railFront = new THREE.Mesh(railGeo, chromeMat);
  railFront.position.set(0, 1.38, -0.94);
  chassisGroup.add(railFront);

  const railBack = new THREE.Mesh(railGeo, chromeMat);
  railBack.position.set(0, 1.38, -1.28);
  chassisGroup.add(railBack);

  const carriageGroup = new THREE.Group();
  root.add(carriageGroup);

  // Moving carriage rack rails riding across the fixed chassis bars
  const rackRailGeo = trackGeo(new THREE.CylinderGeometry(0.044, 0.044, 4.58, 16));
  rackRailGeo.rotateZ(Math.PI / 2);
  const rackFront = new THREE.Mesh(rackRailGeo, brushedSteelMat);
  rackFront.position.set(0, 1.44, -0.94);
  carriageGroup.add(rackFront);

  const rackBack = new THREE.Mesh(rackRailGeo, brushedSteelMat);
  rackBack.position.set(0, 1.44, -1.28);
  carriageGroup.add(rackBack);

  const endCapGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.72, 0.92));
  const leftEnd = new THREE.Mesh(endCapGeo, enamelMat);
  leftEnd.position.set(-2.28, PLATEN_Y - 0.02, PLATEN_Z - 0.04);
  leftEnd.castShadow = true;
  carriageGroup.add(leftEnd);

  const rightEnd = new THREE.Mesh(endCapGeo, enamelMat);
  rightEnd.position.set(2.28, PLATEN_Y - 0.02, PLATEN_Z - 0.04);
  rightEnd.castShadow = true;
  carriageGroup.add(rightEnd);

  const platenGroup = new THREE.Group();
  platenGroup.position.set(0, PLATEN_Y, PLATEN_Z);
  carriageGroup.add(platenGroup);

  const rollerGeo = trackGeo(new THREE.CylinderGeometry(PLATEN_R, PLATEN_R, 4.34, 36));
  rollerGeo.rotateZ(Math.PI / 2);
  const platenRoller = new THREE.Mesh(rollerGeo, rubberMat);
  platenRoller.castShadow = true;
  platenRoller.receiveShadow = true;
  platenGroup.add(platenRoller);

  const axleGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 5.32, 16));
  axleGeo.rotateZ(Math.PI / 2);
  platenGroup.add(new THREE.Mesh(axleGeo, chromeMat));

  const knobGeo = trackGeo(new THREE.CylinderGeometry(0.25, 0.25, 0.34, 24));
  knobGeo.rotateZ(Math.PI / 2);
  const knobCapGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.38, 16));
  knobCapGeo.rotateZ(Math.PI / 2);
  const knurlGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.03, 0.03));

  [-2.74, 2.74].forEach((kx) => {
    const knob = new THREE.Mesh(knobGeo, rubberMat);
    knob.position.set(kx, 0, 0);
    platenGroup.add(knob);

    const cap = new THREE.Mesh(knobCapGeo, brassMat);
    cap.position.set(kx, 0, 0);
    platenGroup.add(cap);

    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI * 2) / 8;
      const ridge = new THREE.Mesh(knurlGeo, matteDarkMat);
      ridge.position.set(kx, Math.sin(a) * 0.255, Math.cos(a) * 0.255);
      platenGroup.add(ridge);
    }
  });

  // Angled paper backing table sitting cleanly 0.095 units behind the flat upright paper sheet
  const midD = PAPER_FLAT_LEN * 0.48;
  const tableY = PAPER_START_Y + midD * Math.cos(PAPER_TILT_BACK);
  const tableZ = PAPER_START_Z - midD * Math.sin(PAPER_TILT_BACK) - 0.095;

  const paperTable = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.2, PAPER_FLAT_LEN * 0.96, 0.07)), enamelMat);
  paperTable.position.set(0, tableY, tableZ);
  paperTable.rotation.x = -PAPER_TILT_BACK;
  paperTable.castShadow = true;
  paperTable.receiveShadow = true;
  carriageGroup.add(paperTable);

  const tableTrim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.22, 0.04, 0.085)), brassMat);
  tableTrim.position.set(
    0,
    PAPER_START_Y + PAPER_FLAT_LEN * 0.96 * Math.cos(PAPER_TILT_BACK),
    PAPER_START_Z - PAPER_FLAT_LEN * 0.96 * Math.sin(PAPER_TILT_BACK) - 0.095
  );
  tableTrim.rotation.x = -PAPER_TILT_BACK;
  carriageGroup.add(tableTrim);

  // Uniform 1:1 arc-length curved + flat paper sheet
  const paperMesh = new THREE.Mesh(trackGeo(buildUniformArcLengthPaperGeometry()), paperMat);
  paperMesh.receiveShadow = true;
  carriageGroup.add(paperMesh);

  // Chrome paper bail bar tucked cleanly on lower curve (never blocks text)
  const bailAngle = -0.58;
  const bailY = PLATEN_Y + PAPER_R * Math.sin(bailAngle);
  const bailZ = PLATEN_Z + PAPER_R * Math.cos(bailAngle) + 0.04;
  const bailGeo = trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 4.3, 14));
  bailGeo.rotateZ(Math.PI / 2);
  const bailBar = new THREE.Mesh(bailGeo, chromeMat);
  bailBar.position.set(0, bailY, bailZ);
  carriageGroup.add(bailBar);

  [-1.35, 1.35].forEach((bx) => {
    const roller = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.05, 0.05, 0.18, 16)).rotateZ(Math.PI / 2),
      rubberMat
    );
    roller.position.set(bx, bailY, bailZ);
    carriageGroup.add(roller);
  });

  // Brass alignment scale ruler tucked cleanly below the bend (never blocks active or upcoming text)
  const rulerAngle = -0.26;
  const ruler = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.96, 0.1, 0.024)),
    trackMat(new THREE.MeshStandardMaterial({ map: rulerTex, metalness: 0.72, roughness: 0.34 }))
  );
  ruler.position.set(
    0,
    PLATEN_Y + (PAPER_R + 0.04) * Math.sin(rulerAngle),
    PLATEN_Z + (PAPER_R + 0.04) * Math.cos(rulerAngle)
  );
  ruler.rotation.x = -0.24;
  carriageGroup.add(ruler);

  // Carriage Return Lever
  const returnLeverGroup = new THREE.Group();
  returnLeverGroup.position.set(-2.28, PLATEN_Y + 0.24, PLATEN_Z + 0.18);
  const leverCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-0.34, 0.2, 0.15),
    new THREE.Vector3(-0.42, 0.26, 0.72),
    new THREE.Vector3(-0.18, 0.26, 1.06),
  ]);
  const leverMesh = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(leverCurve, 20, 0.042, 10, false)), chromeMat);
  leverMesh.castShadow = true;
  returnLeverGroup.add(leverMesh);

  const leverPaddle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.22, 0.055)), chromeMat);
  leverPaddle.position.set(-0.18, 0.26, 1.09);
  leverPaddle.rotation.y = 0.35;
  returnLeverGroup.add(leverPaddle);
  carriageGroup.add(returnLeverGroup);

  // Staggered 4-Row Vintage Round Keys
  const keys = new Map<string, KeyRig>();
  const ringGeo = trackGeo(new THREE.CylinderGeometry(0.146, 0.146, 0.064, 24));
  const stemGeo = trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.45, 8));
  const topGeo = trackGeo(new THREE.CircleGeometry(0.126, 24));

  KEY_ROWS.forEach((row, rIdx) => {
    const zBase = 1.02 + rIdx * 0.335;
    const yBase = 0.87 - rIdx * 0.095;
    const staggerX = rIdx * 0.11 - 0.16;
    const spacing = 0.345;
    const startX = -((row.length - 1) * spacing) / 2 + staggerX;

    row.forEach((label, cIdx) => {
      const kGroup = new THREE.Group();
      kGroup.position.set(startX + cIdx * spacing, yBase, zBase);

      const stem = new THREE.Mesh(stemGeo, chromeMat);
      stem.position.y = -0.22;
      kGroup.add(stem);

      const ring = new THREE.Mesh(ringGeo, brassMat);
      ring.castShadow = true;
      kGroup.add(ring);

      const capTex = trackTex(createKeycapTexture(label, maxAnisotropy));
      const cap = new THREE.Mesh(
        topGeo,
        trackMat(new THREE.MeshStandardMaterial({ map: capTex, roughness: 0.28, metalness: 0.1 }))
      );
      cap.rotation.x = -Math.PI / 2;
      cap.position.y = 0.033;
      kGroup.add(cap);

      chassisGroup.add(kGroup);
      keys.set(label, { char: label, mesh: kGroup, restY: yBase, pressOffset: 0, pressTarget: 0 });
    });
  });

  const spaceGroup = new THREE.Group();
  const spaceRestY = 0.47;
  spaceGroup.position.set(0, spaceRestY, 2.26);
  const spaceBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.38, 0.088, 0.22)), rubberMat);
  spaceBar.castShadow = true;
  spaceGroup.add(spaceBar);

  [-0.86, 0.86].forEach((sx) => {
    const sStem = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.028, 0.028, 0.24, 8)), chromeMat);
    sStem.position.set(sx, -0.1, 0);
    spaceGroup.add(sStem);
  });
  chassisGroup.add(spaceGroup);
  const spaceKey: KeyRig = { char: ' ', mesh: spaceGroup, restY: spaceRestY, pressOffset: 0, pressTarget: 0 };

  const penBody = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.044, 0.038, 2.25, 16)).rotateZ(Math.PI / 2),
    brassMat
  );
  penBody.position.set(3.25, 0.072, 1.35);
  penBody.rotation.y = 0.92;
  penBody.castShadow = true;
  root.add(penBody);

  return {
    root,
    chassisGroup,
    carriageGroup,
    platenGroup,
    returnLeverGroup,
    paperMesh,
    vibratorGroup,
    vibratorRibbonMesh,
    spoolLeft,
    spoolRight,
    keys,
    spaceKey,
    typebars,
    typebarOrder,
    disposables: { geometries, materials, textures },
  };
}
