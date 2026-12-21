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

function createBeveledBoxGeometry(
  width: number,
  height: number,
  depth: number,
  cornerRadius: number,
  bevelSize: number
): THREE.ExtrudeGeometry {
  const hw = Math.max(0.02, width / 2 - bevelSize);
  const hh = Math.max(0.02, height / 2 - bevelSize);
  const r = Math.min(cornerRadius, hw * 0.45, hh * 0.45);
  const innerDepth = Math.max(0.01, depth - bevelSize * 2);

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: true,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 3,
    curveSegments: 6,
  });
  geo.center();
  return geo;
}

function createKeyBezelGeometry(): THREE.LatheGeometry {
  const points = [
    new THREE.Vector2(0.08, -0.036),
    new THREE.Vector2(0.132, -0.036),
    new THREE.Vector2(0.148, -0.024),
    new THREE.Vector2(0.15, 0.018),
    new THREE.Vector2(0.142, 0.034),
    new THREE.Vector2(0.128, 0.038),
    new THREE.Vector2(0.124, 0.031),
  ];
  return new THREE.LatheGeometry(points, 28);
}

function createPlatenKnobGeometry(): THREE.LatheGeometry {
  const points = [
    new THREE.Vector2(0.055, -0.17),
    new THREE.Vector2(0.12, -0.16),
    new THREE.Vector2(0.18, -0.12),
    new THREE.Vector2(0.245, -0.09),
    new THREE.Vector2(0.258, -0.03),
    new THREE.Vector2(0.258, 0.09),
    new THREE.Vector2(0.236, 0.14),
    new THREE.Vector2(0.18, 0.165),
    new THREE.Vector2(0.145, 0.165),
    new THREE.Vector2(0.135, 0.148),
    new THREE.Vector2(0.0, 0.148),
  ];
  return new THREE.LatheGeometry(points, 32);
}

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
      bumpScale: 0.024,
      metalness: 0.36,
      roughness: 0.56,
      clearcoat: 0.32,
      clearcoatRoughness: 0.38,
    })
  );

  const matteDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x151412,
      metalness: 0.16,
      roughness: 0.9,
    })
  );

  const rubberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x121213,
      metalness: 0.04,
      roughness: 0.94,
    })
  );

  const keyGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.14,
      roughness: 0.08,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      reflectivity: 0.9,
      depthWrite: false,
    })
  );

  const chromeMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xd8d4c8,
      metalness: 0.95,
      roughness: 0.16,
      clearcoat: 0.4,
      clearcoatRoughness: 0.12,
    })
  );

  const brushedSteelMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xa29d93,
      metalness: 0.92,
      roughness: 0.3,
      anisotropy: 0.65,
    })
  );

  const brassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xc89e4e,
      metalness: 0.93,
      roughness: 0.24,
      clearcoat: 0.22,
      clearcoatRoughness: 0.18,
    })
  );

  const feltMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x52161a,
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
      roughness: 0.8,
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
    trackGeo(createBeveledBoxGeometry(7.7, 0.036, 6.25, 0.18, 0.012)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x111318,
        roughness: 0.84,
        metalness: 0.05,
      })
    )
  );
  blotter.position.set(0, 0.018, 0.35);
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
  contactShadow.position.set(0, 0.038, 0.3);
  root.add(contactShadow);

  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  const footGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.29, 0.12, 24));
  const footRingGeo = trackGeo(new THREE.CylinderGeometry(0.25, 0.25, 0.03, 24));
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

    const collar = new THREE.Mesh(footRingGeo, brassMat);
    collar.position.set(fx, fy + 0.055, fz);
    chassisGroup.add(collar);
  });

  const basePlate = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(4.82, 0.22, 4.22, 0.14, 0.03)),
    enamelMat
  );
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
      bevelThickness: 0.045,
      bevelSize: 0.038,
      bevelSegments: 5,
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

  // Subtle brass pinstripe accents along the outer cheek shoulders
  const cheekTrimGeo = trackGeo(createBeveledBoxGeometry(0.024, 0.028, 1.64, 0.008, 0.006));
  [-2.4, 2.4].forEach((cx) => {
    const trim = new THREE.Mesh(cheekTrimGeo, brassMat);
    trim.position.set(cx, 1.24, -0.66);
    chassisGroup.add(trim);
  });

  const backWall = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(4.48, 1.06, 0.44, 0.08, 0.035)),
    enamelMat
  );
  backWall.position.set(0, 0.85, -1.5);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  chassisGroup.add(backWall);

  const frontLip = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(4.62, 0.15, 0.2, 0.05, 0.025)),
    enamelMat
  );
  frontLip.position.set(0, 0.4, 2.36);
  frontLip.castShadow = true;
  chassisGroup.add(frontLip);

  const frontTrim = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(4.64, 0.034, 0.044, 0.012, 0.008)),
    brassMat
  );
  frontTrim.position.set(0, 0.49, 2.43);
  chassisGroup.add(frontTrim);

  const bridgeTilt = -0.42;
  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(0, 0.96, 0.68);
  bridgeGroup.rotation.x = bridgeTilt;
  chassisGroup.add(bridgeGroup);

  const bridgeBody = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(4.18, 0.36, 0.22, 0.06, 0.03)),
    enamelMat
  );
  bridgeBody.castShadow = true;
  bridgeBody.receiveShadow = true;
  bridgeGroup.add(bridgeBody);

  const nameplate = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(2.05, 0.3)),
    trackMat(
      new THREE.MeshStandardMaterial({
        map: nameplateTex,
        roughness: 0.34,
        metalness: 0.54,
      })
    )
  );
  nameplate.position.set(0, 0, 0.114);
  bridgeGroup.add(nameplate);

  // Brass corner rivets pinning the nameplate escutcheon
  const rivetGeo = trackGeo(new THREE.SphereGeometry(0.017, 10, 8));
  [
    [-0.95, 0.1],
    [0.95, 0.1],
    [-0.95, -0.1],
    [0.95, -0.1],
  ].forEach(([rx, ry]) => {
    const rivet = new THREE.Mesh(rivetGeo, brassMat);
    rivet.position.set(rx, ry, 0.114);
    bridgeGroup.add(rivet);
  });

  [-1.5, 1.5].forEach((bx) => {
    const stripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.7, 0.022, 0.016)), brassMat);
    stripe.position.set(bx, 0, 0.114);
    bridgeGroup.add(stripe);
  });

  const createRibbonSpool = (xPos: number) => {
    const housing = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.42, 0.45, 0.42, 36, 1, true)),
      enamelMat
    );
    housing.position.set(xPos, 1.24, -0.02);
    housing.castShadow = true;
    chassisGroup.add(housing);

    const rim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.425, 0.032, 14, 36)), brassMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(xPos, 1.45, -0.02);
    chassisGroup.add(rim);

    const floorCup = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.42, 28)), matteDarkMat);
    floorCup.rotation.x = -Math.PI / 2;
    floorCup.position.set(xPos, 1.06, -0.02);
    chassisGroup.add(floorCup);

    const spool = new THREE.Group();
    spool.position.set(xPos, 1.32, -0.02);

    const topFlange = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.34, 0.34, 0.026, 32)), brushedSteelMat);
    topFlange.position.y = 0.085;
    spool.add(topFlange);

    const botFlange = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.34, 0.34, 0.026, 32)), brushedSteelMat);
    botFlange.position.y = -0.085;
    spool.add(botFlange);

    const ribbonCoil = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.15, 28)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x161c18, roughness: 0.92, metalness: 0.04 }))
    );
    spool.add(ribbonCoil);

    const thumbNut = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.064, 0.092, 0.11, 20)), brassMat);
    thumbNut.position.y = 0.14;
    spool.add(thumbNut);

    const thumbCrown = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.072, 0.072, 0.028, 20)), chromeMat);
    thumbCrown.position.y = 0.2;
    spool.add(thumbCrown);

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

  // Small chrome ribbon-guide posts turning the ribbon cleanly toward the vibrator fork
  const postGeo = trackGeo(new THREE.CylinderGeometry(0.026, 0.03, 0.42, 14));
  const postCapGeo = trackGeo(new THREE.SphereGeometry(0.032, 12, 10));
  [-1.24, 1.24].forEach((px) => {
    const post = new THREE.Mesh(postGeo, chromeMat);
    post.position.set(px, 1.38, -0.14);
    chassisGroup.add(post);
    const cap = new THREE.Mesh(postCapGeo, brassMat);
    cap.position.set(px, 1.6, -0.14);
    chassisGroup.add(cap);
  });

  const basketWell = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 0.12, 1.45)), matteDarkMat);
  basketWell.position.set(0, 0.9, -0.2);
  chassisGroup.add(basketWell);

  // Brass segment & crimson felt rest arc matched cleanly to typebars striking (0, STRIKE_Y, STRIKE_Z)
  const segCenterZ = -0.8;
  const segY = 1.18;
  const segR = 0.38;

  const segmentArc = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(segR, 0.06, 14, 36, Math.PI * 0.88)),
    brassMat
  );
  segmentArc.rotation.x = Math.PI / 2;
  segmentArc.rotation.z = Math.PI * 0.06;
  segmentArc.position.set(0, segY, segCenterZ);
  chassisGroup.add(segmentArc);

  const restArc = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.16, 0.072, 14, 40, Math.PI * 0.88)),
    feltMat
  );
  restArc.rotation.x = Math.PI / 2;
  restArc.rotation.z = Math.PI * 0.06;
  restArc.position.set(0, 1.29, segCenterZ);
  chassisGroup.add(restArc);

  const typebars = new Map<string, TypebarRig>();
  const typebarOrder: TypebarRig[] = [];
  const barCount = BASKET_CHARS.length;

  const armShaftGeo = trackGeo(new THREE.BoxGeometry(0.018, 0.032, 1.0));
  const slugGeo = trackGeo(new THREE.BoxGeometry(0.056, 0.088, 0.074));
  const slugCollarGeo = trackGeo(new THREE.BoxGeometry(0.042, 0.052, 0.042));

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

    const slugCollar = new THREE.Mesh(slugCollarGeo, brassMat);
    slugCollar.position.set(0, 0.008, armLen - 0.03);
    pivot.add(slugCollar);

    const slug = new THREE.Mesh(slugGeo, brushedSteelMat);
    slug.position.set(0, 0.016, armLen);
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

  // Compact chrome V-guide alignment fork just below strike line
  const vGuideLeft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.016, 0.08, 0.016)), chromeMat);
  vGuideLeft.position.set(-0.048, STRIKE_Y - 0.18, STRIKE_Z + 0.08);
  vGuideLeft.rotation.z = 0.24;
  chassisGroup.add(vGuideLeft);

  const vGuideRight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.016, 0.08, 0.016)), chromeMat);
  vGuideRight.position.set(0.048, STRIKE_Y - 0.18, STRIKE_Z + 0.08);
  vGuideRight.rotation.z = -0.24;
  chassisGroup.add(vGuideRight);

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

  const makeRibbonStrand = (
    fromX: number,
    fromY: number,
    fromZ: number,
    toX: number,
    toY: number,
    toZ: number
  ) => {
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
  makeRibbonStrand(-1.32, 1.34, -0.06, -1.24, 1.46, -0.14);
  makeRibbonStrand(-1.24, 1.46, -0.14, -0.1, VIBRATOR_REST_Y + 0.01, STRIKE_Z + 0.11);
  makeRibbonStrand(1.32, 1.34, -0.06, 1.24, 1.46, -0.14);
  makeRibbonStrand(1.24, 1.46, -0.14, 0.1, VIBRATOR_REST_Y + 0.01, STRIKE_Z + 0.11);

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

  const endCapGeo = trackGeo(createBeveledBoxGeometry(0.24, 0.76, 0.96, 0.12, 0.03));
  const collarGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 20)).rotateZ(Math.PI / 2);

  [-2.28, 2.28].forEach((ex) => {
    const endCap = new THREE.Mesh(endCapGeo, enamelMat);
    endCap.position.set(ex, PLATEN_Y - 0.02, PLATEN_Z - 0.04);
    endCap.castShadow = true;
    endCap.receiveShadow = true;
    carriageGroup.add(endCap);

    const bushing = new THREE.Mesh(collarGeo, brassMat);
    bushing.position.set(ex + Math.sign(ex) * 0.12, PLATEN_Y, PLATEN_Z);
    carriageGroup.add(bushing);
  });

  // Small chrome carriage release tabs tucked neatly on the upper outer shoulders of the end plates
  const releaseTabGeo = trackGeo(createBeveledBoxGeometry(0.1, 0.16, 0.22, 0.03, 0.01));
  [-2.28, 2.28].forEach((rx) => {
    const tab = new THREE.Mesh(releaseTabGeo, chromeMat);
    tab.position.set(rx + Math.sign(rx) * 0.06, PLATEN_Y + 0.36, PLATEN_Z - 0.26);
    tab.rotation.x = -0.25;
    carriageGroup.add(tab);
  });

  const platenGroup = new THREE.Group();
  platenGroup.position.set(0, PLATEN_Y, PLATEN_Z);
  carriageGroup.add(platenGroup);

  const rollerGeo = trackGeo(new THREE.CylinderGeometry(PLATEN_R, PLATEN_R, 4.34, 40));
  rollerGeo.rotateZ(Math.PI / 2);
  const platenRoller = new THREE.Mesh(rollerGeo, rubberMat);
  platenRoller.castShadow = true;
  platenRoller.receiveShadow = true;
  platenGroup.add(platenRoller);

  const axleGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 5.36, 16));
  axleGeo.rotateZ(Math.PI / 2);
  platenGroup.add(new THREE.Mesh(axleGeo, chromeMat));

  const knobGeo = trackGeo(createPlatenKnobGeometry());
  const knobCapGeo = trackGeo(new THREE.CylinderGeometry(0.132, 0.132, 0.04, 24)).rotateZ(Math.PI / 2);
  const knurlGeo = trackGeo(new THREE.BoxGeometry(0.15, 0.024, 0.024));

  [-2.74, 2.74].forEach((kx) => {
    const side = Math.sign(kx);
    const knob = new THREE.Mesh(knobGeo, rubberMat);
    knob.position.set(kx, 0, 0);
    knob.rotation.z = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    knob.castShadow = true;
    platenGroup.add(knob);

    const cap = new THREE.Mesh(knobCapGeo, brassMat);
    cap.position.set(kx + side * 0.145, 0, 0);
    platenGroup.add(cap);

    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI * 2) / 10;
      const ridge = new THREE.Mesh(knurlGeo, matteDarkMat);
      ridge.position.set(kx + side * 0.02, Math.sin(a) * 0.258, Math.cos(a) * 0.258);
      platenGroup.add(ridge);
    }
  });

  // Angled paper backing table sitting cleanly 0.095 units behind the flat upright paper sheet
  const midD = PAPER_FLAT_LEN * 0.48;
  const tableY = PAPER_START_Y + midD * Math.cos(PAPER_TILT_BACK);
  const tableZ = PAPER_START_Z - midD * Math.sin(PAPER_TILT_BACK) - 0.095;

  const paperTable = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(4.24, PAPER_FLAT_LEN * 0.96, 0.078, 0.06, 0.016)),
    enamelMat
  );
  paperTable.position.set(0, tableY, tableZ);
  paperTable.rotation.x = -PAPER_TILT_BACK;
  paperTable.castShadow = true;
  paperTable.receiveShadow = true;
  carriageGroup.add(paperTable);

  const tableTrim = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(4.26, 0.044, 0.09, 0.015, 0.008)),
    brassMat
  );
  tableTrim.position.set(
    0,
    PAPER_START_Y + PAPER_FLAT_LEN * 0.96 * Math.cos(PAPER_TILT_BACK),
    PAPER_START_Z - PAPER_FLAT_LEN * 0.96 * Math.sin(PAPER_TILT_BACK) - 0.095
  );
  tableTrim.rotation.x = -PAPER_TILT_BACK;
  carriageGroup.add(tableTrim);

  // Sliding brass margin stops perched cleanly on the upper paper-table rail (never occluding text)
  const stopGeo = trackGeo(createBeveledBoxGeometry(0.11, 0.095, 0.115, 0.015, 0.008));
  [-1.78, 1.78].forEach((mx) => {
    const stop = new THREE.Mesh(stopGeo, chromeMat);
    stop.position.set(
      mx,
      PAPER_START_Y + PAPER_FLAT_LEN * 0.97 * Math.cos(PAPER_TILT_BACK),
      PAPER_START_Z - PAPER_FLAT_LEN * 0.97 * Math.sin(PAPER_TILT_BACK) - 0.095
    );
    stop.rotation.x = -PAPER_TILT_BACK;
    carriageGroup.add(stop);
  });

  // Chrome wire paper-support arch tucked strictly behind the paper table
  const supportStartD = PAPER_FLAT_LEN * 0.72;
  const supportTopD = PAPER_FLAT_LEN * 1.13;
  const archCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.78, PAPER_START_Y + supportStartD * Math.cos(PAPER_TILT_BACK), PAPER_START_Z - supportStartD * Math.sin(PAPER_TILT_BACK) - 0.155),
    new THREE.Vector3(-0.62, PAPER_START_Y + supportTopD * Math.cos(PAPER_TILT_BACK), PAPER_START_Z - supportTopD * Math.sin(PAPER_TILT_BACK) - 0.155),
    new THREE.Vector3(0.62, PAPER_START_Y + supportTopD * Math.cos(PAPER_TILT_BACK), PAPER_START_Z - supportTopD * Math.sin(PAPER_TILT_BACK) - 0.155),
    new THREE.Vector3(0.78, PAPER_START_Y + supportStartD * Math.cos(PAPER_TILT_BACK), PAPER_START_Z - supportStartD * Math.sin(PAPER_TILT_BACK) - 0.155),
  ]);
  const supportArch = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(archCurve, 24, 0.018, 8, false)), chromeMat);
  carriageGroup.add(supportArch);

  // Uniform 1:1 arc-length curved + flat paper sheet
  const paperMesh = new THREE.Mesh(trackGeo(buildUniformArcLengthPaperGeometry()), paperMat);
  paperMesh.receiveShadow = true;
  carriageGroup.add(paperMesh);

  // Chrome paper bail bar tucked cleanly on lower curve (never blocks text) + side mounting arms
  const bailAngle = -0.58;
  const bailY = PLATEN_Y + PAPER_R * Math.sin(bailAngle);
  const bailZ = PLATEN_Z + PAPER_R * Math.cos(bailAngle) + 0.04;
  const bailGeo = trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 4.38, 16));
  bailGeo.rotateZ(Math.PI / 2);
  const bailBar = new THREE.Mesh(bailGeo, chromeMat);
  bailBar.position.set(0, bailY, bailZ);
  carriageGroup.add(bailBar);

  [-2.17, 2.17].forEach((bx) => {
    const bracket = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.055, 0.4)), chromeMat);
    bracket.position.set(bx, bailY + 0.03, bailZ - 0.18);
    bracket.rotation.x = 0.2;
    carriageGroup.add(bracket);
  });

  [-1.35, 1.35].forEach((bx) => {
    const roller = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.052, 0.052, 0.19, 18)).rotateZ(Math.PI / 2),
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

  // Carriage Return Lever with machined collar hub & contoured paddle
  const returnLeverGroup = new THREE.Group();
  returnLeverGroup.position.set(-2.28, PLATEN_Y + 0.24, PLATEN_Z + 0.18);

  const leverHub = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.09, 0.11, 0.09, 20)), chromeMat);
  leverHub.position.set(0, -0.02, 0);
  returnLeverGroup.add(leverHub);

  const leverCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-0.34, 0.2, 0.15),
    new THREE.Vector3(-0.42, 0.26, 0.72),
    new THREE.Vector3(-0.18, 0.26, 1.06),
  ]);
  const leverMesh = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(leverCurve, 24, 0.044, 12, false)), chromeMat);
  leverMesh.castShadow = true;
  returnLeverGroup.add(leverMesh);

  const leverPaddle = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.25, 0.23, 0.06, 0.04, 0.014)),
    chromeMat
  );
  leverPaddle.position.set(-0.18, 0.26, 1.09);
  leverPaddle.rotation.y = 0.35;
  leverPaddle.castShadow = true;
  returnLeverGroup.add(leverPaddle);
  carriageGroup.add(returnLeverGroup);

  // Staggered 4-Row Vintage Round Keys with Lathe brass bezels, mechanical levers & domed glass caps
  const keys = new Map<string, KeyRig>();
  const bezelGeo = trackGeo(createKeyBezelGeometry());
  const stemGeo = trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.45, 10));
  const armLeverGeo = trackGeo(new THREE.BoxGeometry(0.022, 0.026, 0.85));
  const topGeo = trackGeo(new THREE.CircleGeometry(0.125, 28));
  const glassDomeGeo = trackGeo(
    new THREE.SphereGeometry(0.126, 20, 8, 0, Math.PI * 2, 0, 0.38)
  );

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

      const keyArm = new THREE.Mesh(armLeverGeo, brushedSteelMat);
      keyArm.position.set(0, -0.36, -0.38);
      keyArm.rotation.x = -0.14;
      kGroup.add(keyArm);

      const ring = new THREE.Mesh(bezelGeo, brassMat);
      ring.castShadow = true;
      kGroup.add(ring);

      const capTex = trackTex(createKeycapTexture(label, maxAnisotropy));
      const cap = new THREE.Mesh(
        topGeo,
        trackMat(new THREE.MeshStandardMaterial({ map: capTex, roughness: 0.24, metalness: 0.12 }))
      );
      cap.rotation.x = -Math.PI / 2;
      cap.position.y = 0.032;
      kGroup.add(cap);

      const dome = new THREE.Mesh(glassDomeGeo, keyGlassMat);
      dome.scale.y = 0.42;
      dome.position.y = -0.015;
      kGroup.add(dome);

      chassisGroup.add(kGroup);
      keys.set(label, { char: label, mesh: kGroup, restY: yBase, pressOffset: 0, pressTarget: 0 });
    });
  });

  const spaceGroup = new THREE.Group();
  const spaceRestY = 0.47;
  spaceGroup.position.set(0, spaceRestY, 2.26);
  const spaceBar = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(2.4, 0.095, 0.23, 0.055, 0.02)),
    rubberMat
  );
  spaceBar.castShadow = true;
  spaceGroup.add(spaceBar);

  const spaceCapGeo = trackGeo(createBeveledBoxGeometry(0.06, 0.1, 0.24, 0.02, 0.008));
  [-1.18, 1.18].forEach((sx) => {
    const cap = new THREE.Mesh(spaceCapGeo, brassMat);
    cap.position.set(sx, 0, 0);
    spaceGroup.add(cap);
  });

  [-0.86, 0.86].forEach((sx) => {
    const sStem = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.028, 0.028, 0.24, 10)), chromeMat);
    sStem.position.set(sx, -0.1, 0);
    spaceGroup.add(sStem);
  });
  chassisGroup.add(spaceGroup);
  const spaceKey: KeyRig = { char: ' ', mesh: spaceGroup, restY: spaceRestY, pressOffset: 0, pressTarget: 0 };

  // Composite vintage brass fountain pen resting off to the right side of the walnut desk
  const penGroup = new THREE.Group();
  penGroup.position.set(3.25, 0.072, 1.35);
  penGroup.rotation.y = 0.92;

  const penBarrel = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.044, 0.036, 1.65, 20)).rotateZ(Math.PI / 2),
    brassMat
  );
  penBarrel.castShadow = true;
  penGroup.add(penBarrel);

  const penBand = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.047, 0.047, 0.08, 20)).rotateZ(Math.PI / 2),
    chromeMat
  );
  penBand.position.x = -0.32;
  penGroup.add(penBand);

  const penGrip = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.038, 0.03, 0.34, 18)).rotateZ(Math.PI / 2),
    matteDarkMat
  );
  penGrip.position.x = -0.96;
  penGrip.castShadow = true;
  penGroup.add(penGrip);

  const penNib = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.024, 0.22, 14)).rotateZ(Math.PI / 2),
    brassMat
  );
  penNib.position.x = -1.22;
  penNib.castShadow = true;
  penGroup.add(penNib);

  const penClip = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.58, 0.014, 0.022, 0.005, 0.003)),
    chromeMat
  );
  penClip.position.set(0.32, 0.052, 0);
  penGroup.add(penClip);

  root.add(penGroup);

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
