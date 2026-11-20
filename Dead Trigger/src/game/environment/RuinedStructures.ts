import * as THREE from 'three';
import { WorldMaterialLibrary } from './WorldMaterials';
import { WorldCollider, addColliderBox } from './WorldCollision';
import { DestructiblePropDef } from './DestructibleProps';
import { BREAKABLE_HP_SCALE } from './VoxelBlocks';

export type CarVariant = 'sedan' | 'pickup' | 'van';

export const STRUCTURE_SCALE = 1.10;

export interface SpawnedStructureResult {
    group: THREE.Group;
    solidMeshes: THREE.Object3D[];
    propDefs: DestructiblePropDef[];
}

function addWorldRotatedCollider(
    colliders: WorldCollider[],
    originX: number,
    baseY: number,
    originZ: number,
    rotY: number,
    localX: number,
    localY: number,
    localZ: number,
    sx: number,
    sy: number,
    sz: number,
    kind: WorldCollider['kind']
): WorldCollider {
    const s = STRUCTURE_SCALE;
    const lx = localX * s;
    const ly = localY * s;
    const lz = localZ * s;
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    const wx = originX + lx * cos + lz * sin;
    const wz = originZ - lx * sin + lz * cos;
    return addColliderBox(colliders, wx, baseY + ly, wz, sx * s, sy * s, sz * s, kind, rotY);
}

const _segQuat = new THREE.Quaternion();
const _segEuler = new THREE.Euler();
const _segVec = new THREE.Vector3();
const _segMat = new THREE.Matrix4();

function addSegmentedBoxColliders(
    colliders: WorldCollider[],
    originX: number,
    baseY: number,
    originZ: number,
    rotY: number,
    px: number,
    py: number,
    pz: number,
    bw: number,
    bh: number,
    bd: number,
    rx: number,
    ry: number,
    rz: number,
    kind: WorldCollider['kind'],
    nx: number,
    ny: number,
    nz: number
): WorldCollider[] {
    _segEuler.set(rx, ry, rz);
    _segQuat.setFromEuler(_segEuler);
    _segMat.makeRotationFromQuaternion(_segQuat);
    const e = _segMat.elements;

    const cw = (bw / nx) * (nx > 1 ? 1.06 : 1.0);
    const ch = Math.max(0.22, (bh / ny) * (ny > 1 ? 1.06 : 1.0));
    const cd = (bd / nz) * (nz > 1 ? 1.06 : 1.0);

    const sx = Math.abs(e[0]) * cw + Math.abs(e[4]) * ch + Math.abs(e[8]) * cd;
    const sy = Math.abs(e[1]) * cw + Math.abs(e[5]) * ch + Math.abs(e[9]) * cd;
    const sz = Math.abs(e[2]) * cw + Math.abs(e[6]) * ch + Math.abs(e[10]) * cd;

    const out: WorldCollider[] = [];
    for (let ix = 0; ix < nx; ix++) {
        const ox = nx === 1 ? 0 : ((ix + 0.5) / nx - 0.5) * bw;
        for (let iy = 0; iy < ny; iy++) {
            const oy = ny === 1 ? 0 : ((iy + 0.5) / ny - 0.5) * bh;
            for (let iz = 0; iz < nz; iz++) {
                const oz = nz === 1 ? 0 : ((iz + 0.5) / nz - 0.5) * bd;
                _segVec.set(ox, oy, oz).applyQuaternion(_segQuat);
                out.push(
                    addWorldRotatedCollider(
                        colliders,
                        originX,
                        baseY,
                        originZ,
                        rotY,
                        px + _segVec.x,
                        py + _segVec.y,
                        pz + _segVec.z,
                        sx,
                        sy,
                        sz,
                        kind
                    )
                );
            }
        }
    }
    return out;
}

function enableShadowsRecursive(group: THREE.Object3D) {
    group.traverse((child) => {
        if (child instanceof THREE.Mesh) {
            child.castShadow = true;
            child.receiveShadow = true;
        }
    });
}

export function createConstructionSiteRuin(
    x: number,
    z: number,
    baseY: number,
    rotY: number,
    mats: WorldMaterialLibrary,
    colliders: WorldCollider[],
    rand: () => number
): SpawnedStructureResult {
    const group = new THREE.Group();
    group.position.set(x, baseY, z);
    group.rotation.y = rotY;
    group.scale.setScalar(STRUCTURE_SCALE);

    const solidMeshes: THREE.Object3D[] = [];
    const propDefs: DestructiblePropDef[] = [];
    let partSeq = 0;

    const addPart = (
        geo: THREE.BufferGeometry,
        mat: THREE.Material,
        px: number,
        py: number,
        pz: number,
        rx = 0,
        ry = 0,
        rz = 0
    ) => {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(px, py, pz);
        m.rotation.set(rx, ry, rz);
        group.add(m);
        solidMeshes.push(m);
        return m;
    };

    const registerProp = (
        kind: DestructiblePropDef['kind'],
        maxHp: number,
        meshes: THREE.Object3D[],
        partColliders: WorldCollider[],
        particleColor: number
    ) => {
        propDefs.push({
            localId: `c_${partSeq++}`,
            kind,
            maxHp: Math.round(maxHp * BREAKABLE_HP_SCALE),
            meshes,
            colliders: partColliders,
            particleColor
        });
    };

    // 1. Concrete foundation slab + buried footing skirt for hilly ground
    const slabMesh = addPart(new THREE.BoxGeometry(13.0, 2.36, 11.0), mats.concrete, 0, -0.82, 0);
    const slabCol = addWorldRotatedCollider(colliders, x, baseY, z, rotY, 0, 0.18, 0, 13.0, 0.36, 11.0, 'slab');
    registerProp('slab', 520, [slabMesh], [slabCol], 0x7f8387);

    // 2. Six reinforced concrete columns + rebar (each individual pillar destructible)
    const colPositions: [number, number, number][] = [
        [-5.6, -4.6, 6.4],
        [0.0, -4.6, 5.2],
        [5.6, -4.6, 6.8],
        [-5.6, 4.6, 4.3],
        [0.0, 4.6, 3.1],
        [5.6, 4.6, 5.8]
    ];

    colPositions.forEach(([cx, cz, ch]) => {
        const meshes: THREE.Object3D[] = [];
        meshes.push(addPart(new THREE.BoxGeometry(0.75, ch, 0.75), mats.concreteCracked, cx, 0.36 + ch * 0.5, cz));
        const col = addWorldRotatedCollider(colliders, x, baseY, z, rotY, cx, 0.36 + ch * 0.5, cz, 0.75, ch, 0.75, 'ruin');

        for (let r = 0; r < 4; r++) {
            const rxOff = (r % 2 === 0 ? -0.18 : 0.18);
            const rzOff = (r < 2 ? -0.18 : 0.18);
            meshes.push(
                addPart(
                    new THREE.CylinderGeometry(0.03, 0.03, 0.9 + rand() * 0.5, 5),
                    mats.rebarRust,
                    cx + rxOff,
                    0.36 + ch + 0.35,
                    cz + rzOff,
                    (rand() - 0.5) * 0.45,
                    0,
                    (rand() - 0.5) * 0.45
                )
            );
        }
        registerProp('pillar', 340, meshes, [col], 0x686c70);
    });

    // 3. Individual cinderblock & concrete shear walls
    const backWall = addPart(new THREE.BoxGeometry(5.1, 2.8, 0.45), mats.cinderblock, -2.8, 0.36 + 1.4, -4.6);
    const backWallCol = addWorldRotatedCollider(colliders, x, baseY, z, rotY, -2.8, 0.36 + 1.4, -4.6, 5.1, 2.8, 0.45, 'wall');
    registerProp('wall', 280, [backWall], [backWallCol], 0x9aa0a6);

    const eastWall1 = addPart(new THREE.BoxGeometry(0.45, 3.4, 3.8), mats.cinderblock, 5.6, 0.36 + 1.7, -2.3);
    const eastWall1Col = addWorldRotatedCollider(colliders, x, baseY, z, rotY, 5.6, 0.36 + 1.7, -2.3, 0.45, 3.4, 3.8, 'wall');
    registerProp('wall', 290, [eastWall1], [eastWall1Col], 0x9aa0a6);

    const eastWall2 = addPart(new THREE.BoxGeometry(0.45, 1.35, 3.4), mats.cinderblock, 5.6, 0.36 + 0.675, 2.5);
    const eastWall2Col = addWorldRotatedCollider(colliders, x, baseY, z, rotY, 5.6, 0.36 + 0.675, 2.5, 0.45, 1.35, 3.4, 'wall');
    registerProp('wall', 210, [eastWall2], [eastWall2Col], 0x9aa0a6);

    const westWall = addPart(new THREE.BoxGeometry(0.45, 1.85, 5.2), mats.concreteCracked, -5.6, 0.36 + 0.925, -1.6);
    const westWallCol = addWorldRotatedCollider(colliders, x, baseY, z, rotY, -5.6, 0.36 + 0.925, -1.6, 0.45, 1.85, 5.2, 'wall');
    registerProp('wall', 270, [westWall], [westWallCol], 0x686c70);

    // 4. Overhead steel girders + collapsed concrete deck (individual roof/beam sections)
    const girder1 = addPart(new THREE.BoxGeometry(11.6, 0.42, 0.36), mats.rebarRust, 0, 5.9, -4.6);
    const girder1Cols = addSegmentedBoxColliders(colliders, x, baseY, z, rotY, 0, 5.9, -4.6, 11.6, 0.42, 0.36, 0, 0, 0, 'slab', 5, 1, 1);
    registerProp('roof', 260, [girder1], girder1Cols, 0x733a22);

    const girder2 = addPart(new THREE.BoxGeometry(0.36, 0.42, 9.6), mats.rebarRust, 5.6, 5.6, 0);
    const girder2Cols = addSegmentedBoxColliders(colliders, x, baseY, z, rotY, 5.6, 5.6, 0, 0.36, 0.42, 9.6, 0, 0, 0, 'slab', 1, 1, 4);
    registerProp('roof', 260, [girder2], girder2Cols, 0x733a22);

    const collapsedDeck = addPart(new THREE.BoxGeometry(5.6, 0.38, 4.4), mats.concreteCracked, 2.6, 2.25, -2.2, 0.42, 0.08, -0.32);
    const deckCols = addSegmentedBoxColliders(colliders, x, baseY, z, rotY, 2.6, 2.25, -2.2, 5.6, 0.38, 4.4, 0.42, 0.08, -0.32, 'slab', 5, 1, 4);
    registerProp('roof', 310, [collapsedDeck], deckCols, 0x686c70);

    // 5. Construction scaffolding tower + catwalk
    const scafX = -4.2;
    const scafZ = 2.6;
    const scafMeshes: THREE.Object3D[] = [];
    const scafCols: WorldCollider[] = [];
    const postOffsets: [number, number][] = [[-1.1, -1.3], [1.1, -1.3], [-1.1, 1.3], [1.1, 1.3]];
    postOffsets.forEach(([px, pz]) => {
        scafMeshes.push(addPart(new THREE.CylinderGeometry(0.06, 0.06, 4.4, 6), mats.scaffoldSteel, scafX + px, 0.36 + 2.2, scafZ + pz));
        scafCols.push(addWorldRotatedCollider(colliders, x, baseY, z, rotY, scafX + px, 0.36 + 2.2, scafZ + pz, 0.22, 4.4, 0.22, 'ruin'));
    });
    scafMeshes.push(addPart(new THREE.BoxGeometry(2.3, 0.14, 2.7), mats.woodPlank, scafX, 2.65, scafZ));
    scafCols.push(addWorldRotatedCollider(colliders, x, baseY, z, rotY, scafX, 2.65, scafZ, 2.3, 0.22, 2.7, 'slab'));
    scafMeshes.push(addPart(new THREE.BoxGeometry(2.3, 0.08, 0.08), mats.scaffoldSteel, scafX, 3.6, scafZ + 1.3));
    scafCols.push(addWorldRotatedCollider(colliders, x, baseY, z, rotY, scafX, 3.6, scafZ + 1.3, 2.3, 0.16, 0.16, 'ruin'));
    scafMeshes.push(addPart(new THREE.BoxGeometry(0.08, 0.08, 2.7), mats.scaffoldSteel, scafX - 1.1, 3.6, scafZ));
    scafCols.push(addWorldRotatedCollider(colliders, x, baseY, z, rotY, scafX - 1.1, 3.6, scafZ, 0.16, 0.16, 2.7, 'ruin'));
    registerProp('pillar', 180, scafMeshes, scafCols, 0xc27b1d);

    // 6. Concrete Jersey barrier + stacked steel pipes
    const barrier = addPart(new THREE.BoxGeometry(3.4, 1.05, 0.72), mats.hazardBarrier, -2.8, 0.525, 6.4, 0, 0.12, 0);
    const barrierCol = addWorldRotatedCollider(colliders, x, baseY, z, rotY, -2.8, 0.525, 6.4, 3.4, 1.05, 0.72, 'ruin');
    registerProp('barrier', 300, [barrier], [barrierCol], 0xb86621);

    const pipeMeshes: THREE.Object3D[] = [];
    for (let p = 0; p < 3; p++) {
        pipeMeshes.push(
            addPart(
                new THREE.CylinderGeometry(0.2, 0.2, 3.8, 8),
                mats.chromeMetal,
                2.6 + (p % 2) * 0.42,
                0.36 + 0.2 + (p === 2 ? 0.34 : 0),
                2.9,
                0,
                0,
                Math.PI * 0.5
            )
        );
    }
    const pipeCols = addSegmentedBoxColliders(colliders, x, baseY, z, rotY, 2.81, 0.36 + 0.37, 2.9, 3.8, 0.74, 0.86, 0, 0, 0, 'slab', 3, 1, 1);
    registerProp('crate', 240, pipeMeshes, pipeCols, 0x8d959e);

    enableShadowsRecursive(group);
    return { group, solidMeshes, propDefs };
}

export function createBrokenDownCar(
    variant: CarVariant,
    x: number,
    z: number,
    baseY: number,
    rotY: number,
    mats: WorldMaterialLibrary,
    colliders: WorldCollider[],
    rand: () => number
): SpawnedStructureResult {
    const group = new THREE.Group();
    group.position.set(x, baseY, z);
    group.rotation.y = rotY;
    group.rotation.z = (rand() - 0.5) * 0.07;
    group.scale.setScalar(STRUCTURE_SCALE);

    const solidMeshes: THREE.Object3D[] = [];
    const carMeshes: THREE.Object3D[] = [];

    const bodyMats = [mats.carBodyRed, mats.carBodyBlue, mats.carBodyTan, mats.carBodyOlive];
    const paintMat = bodyMats[Math.floor(rand() * bodyMats.length)];

    const addPart = (
        geo: THREE.BufferGeometry,
        mat: THREE.Material,
        px: number,
        py: number,
        pz: number,
        rx = 0,
        ry = 0,
        rz = 0
    ) => {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(px, py, pz);
        m.rotation.set(rx, ry, rz);
        group.add(m);
        solidMeshes.push(m);
        carMeshes.push(m);
        return m;
    };

    const carLen = variant === 'van' ? 5.1 : variant === 'pickup' ? 4.95 : 4.5;
    const carW = 2.02;

    const wheelOffsets: [number, number, boolean][] = [
        [-carW * 0.48, carLen * 0.31, false],
        [carW * 0.48, carLen * 0.31, false],
        [-carW * 0.48, -carLen * 0.31, false],
        [carW * 0.48, -carLen * 0.31, rand() < 0.35]
    ];
    wheelOffsets.forEach(([wx, wz, skewed]) => {
        const tire = addPart(
            new THREE.CylinderGeometry(0.38, 0.38, 0.28, 12),
            mats.rubberTire,
            wx,
            0.36,
            wz,
            0,
            0,
            Math.PI * 0.5 + (skewed ? 0.25 : 0)
        );
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.3, 8), mats.chromeMetal);
        tire.add(rim);
    });

    addPart(new THREE.BoxGeometry(carW * 0.86, 0.22, carLen * 0.94), mats.rebarRust, 0, 0.42, 0);
    addPart(new THREE.BoxGeometry(carW * 1.02, 0.22, 0.24), mats.chromeMetal, 0, 0.52, carLen * 0.5);
    addPart(new THREE.BoxGeometry(carW * 1.02, 0.22, 0.24), mats.chromeMetal, 0, 0.52, -carLen * 0.5);

    if (variant === 'sedan') {
        addPart(new THREE.BoxGeometry(carW, 0.58, carLen), paintMat, 0, 0.78, 0);
        addPart(new THREE.BoxGeometry(carW * 0.84, 0.56, 2.05), mats.brokenGlass, 0, 1.32, -0.15);
        addPart(new THREE.BoxGeometry(carW * 0.86, 0.1, 2.1), paintMat, 0, 1.62, -0.15);
        [[-0.8, 0.8], [0.8, 0.8], [-0.8, -0.15], [0.8, -0.15], [-0.8, -1.1], [0.8, -1.1]].forEach(([px, pz]) => {
            addPart(new THREE.BoxGeometry(0.1, 0.58, 0.14), paintMat, px, 1.34, pz);
        });
        addPart(new THREE.BoxGeometry(1.1, 0.4, 0.9), mats.rebarRust, 0, 0.95, 1.45);
        addPart(new THREE.BoxGeometry(carW * 0.92, 0.08, 1.35), paintMat, 0, 1.35, 1.38, -0.45, 0, 0);
    } else if (variant === 'pickup') {
        addPart(new THREE.BoxGeometry(carW, 0.68, 2.3), paintMat, 0, 0.85, 1.25);
        addPart(new THREE.BoxGeometry(carW * 0.9, 0.68, 1.45), mats.brokenGlass, 0, 1.48, 0.45);
        addPart(new THREE.BoxGeometry(carW * 0.92, 0.11, 1.55), paintMat, 0, 1.85, 0.45);
        addPart(new THREE.BoxGeometry(carW, 0.18, 2.3), paintMat, 0, 0.62, -1.25);
        addPart(new THREE.BoxGeometry(0.14, 0.58, 2.3), paintMat, -carW * 0.46, 0.98, -1.25);
        addPart(new THREE.BoxGeometry(0.14, 0.58, 2.3), paintMat, carW * 0.46, 0.98, -1.25);
        addPart(new THREE.BoxGeometry(carW * 0.96, 0.52, 0.12), paintMat, 0, 0.58, -2.42, 0.9, 0, 0);
    } else {
        addPart(new THREE.BoxGeometry(carW, 0.72, carLen), paintMat, 0, 0.86, 0);
        addPart(new THREE.BoxGeometry(carW * 0.95, 0.88, carLen * 0.74), paintMat, 0, 1.64, -0.58);
        addPart(new THREE.BoxGeometry(carW * 0.88, 0.72, 0.9), mats.brokenGlass, 0, 1.54, 1.55);
        addPart(new THREE.BoxGeometry(carW * 0.94, 0.12, 1.15), paintMat, 0, 1.98, 1.6);
    }

    addPart(new THREE.BoxGeometry(0.32, 0.18, 0.12), mats.brokenGlass, -0.68, 0.82, carLen * 0.49);
    addPart(new THREE.BoxGeometry(0.32, 0.18, 0.12), mats.brokenGlass, 0.68, 0.82, carLen * 0.49);

    const carCol = addWorldRotatedCollider(colliders, x, baseY, z, rotY, 0, 0.9, 0, carW + 0.15, 1.8, carLen + 0.15, 'vehicle');
    const propDefs: DestructiblePropDef[] = [
        {
            localId: 'car_0',
            kind: 'car',
            maxHp: Math.round(440 * BREAKABLE_HP_SCALE),
            meshes: carMeshes,
            colliders: [carCol],
            particleColor: 0x5d646b
        }
    ];

    enableShadowsRecursive(group);
    return { group, solidMeshes, propDefs };
}

export function createVillageHouse(
    x: number,
    z: number,
    baseY: number,
    rotY: number,
    isRuinedRoof: boolean,
    useBrick: boolean,
    mats: WorldMaterialLibrary,
    colliders: WorldCollider[],
    rand: () => number
): SpawnedStructureResult {
    const group = new THREE.Group();
    group.position.set(x, baseY, z);
    group.rotation.y = rotY;
    group.scale.setScalar(STRUCTURE_SCALE);

    const solidMeshes: THREE.Object3D[] = [];
    const propDefs: DestructiblePropDef[] = [];
    let partSeq = 0;

    const addPart = (
        geo: THREE.BufferGeometry,
        mat: THREE.Material,
        px: number,
        py: number,
        pz: number,
        rx = 0,
        ry = 0,
        rz = 0
    ) => {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(px, py, pz);
        m.rotation.set(rx, ry, rz);
        group.add(m);
        solidMeshes.push(m);
        return m;
    };

    const registerProp = (
        kind: DestructiblePropDef['kind'],
        maxHp: number,
        meshes: THREE.Object3D[],
        partColliders: WorldCollider[],
        particleColor: number
    ) => {
        propDefs.push({
            localId: `h_${partSeq++}`,
            kind,
            maxHp: Math.round(maxHp * BREAKABLE_HP_SCALE),
            meshes,
            colliders: partColliders,
            particleColor
        });
    };

    const wallMat = useBrick ? mats.brickWall : mats.stuccoWall;
    const roofMat = useBrick ? mats.roofShingle : mats.roofTin;
    const wallParticleColor = useBrick ? 0x864230 : 0xc4b9a3;
    const roofParticleColor = useBrick ? 0x4f3529 : 0x5c6873;

    const w = 7.8;
    const d = 6.6;
    const wallH = 3.4;
    const thick = 0.36;
    const baseH = 0.32;

    // 1. Stone/concrete foundation + buried footing skirt + front doorstep
    const slabMesh = addPart(new THREE.BoxGeometry(w + 0.4, baseH + 2.0, d + 0.4), mats.concrete, 0, baseH * 0.5 - 1.0, 0);
    const stepMesh = addPart(new THREE.BoxGeometry(2.2, 0.2, 0.9), mats.concreteCracked, 0, 0.1, d * 0.5 + 0.55);
    const slabCol = addWorldRotatedCollider(colliders, x, baseY, z, rotY, 0, baseH * 0.5, 0, w + 0.4, baseH, d + 0.4, 'slab');
    registerProp('slab', 480, [slabMesh, stepMesh], [slabCol], 0x7f8387);

    // 2. Front wall (+Z): individual left wall, right wall, and doorway transom header
    const doorW = 1.6;
    const sideFrontW = (w - doorW) * 0.5;
    const fLeft = addPart(new THREE.BoxGeometry(sideFrontW, wallH, thick), wallMat, -(doorW * 0.5 + sideFrontW * 0.5), baseH + wallH * 0.5, d * 0.5);
    const fLeftCol = addWorldRotatedCollider(colliders, x, baseY, z, rotY, -(doorW * 0.5 + sideFrontW * 0.5), baseH + wallH * 0.5, d * 0.5, sideFrontW, wallH, thick, 'wall');
    registerProp('wall', 270, [fLeft], [fLeftCol], wallParticleColor);

    const fRight = addPart(new THREE.BoxGeometry(sideFrontW, wallH, thick), wallMat, doorW * 0.5 + sideFrontW * 0.5, baseH + wallH * 0.5, d * 0.5);
    const fRightCol = addWorldRotatedCollider(colliders, x, baseY, z, rotY, doorW * 0.5 + sideFrontW * 0.5, baseH + wallH * 0.5, d * 0.5, sideFrontW, wallH, thick, 'wall');
    registerProp('wall', 270, [fRight], [fRightCol], wallParticleColor);

    const fHeader = addPart(new THREE.BoxGeometry(doorW, 0.85, thick), wallMat, 0, baseH + wallH - 0.425, d * 0.5);
    const fHeaderCol = addWorldRotatedCollider(colliders, x, baseY, z, rotY, 0, baseH + wallH - 0.425, d * 0.5, doorW, 0.85, thick, 'wall');
    registerProp('wall', 160, [fHeader], [fHeaderCol], wallParticleColor);

    // 3. Back wall (-Z): left pier, right pier, lower window sill + upper header (individual destructible pieces)
    const backSideW = 2.6;
    const bLeft = addPart(new THREE.BoxGeometry(backSideW, wallH, thick), wallMat, -(w * 0.5 - backSideW * 0.5), baseH + wallH * 0.5, -d * 0.5);
    const bLeftCol = addWorldRotatedCollider(colliders, x, baseY, z, rotY, -(w * 0.5 - backSideW * 0.5), baseH + wallH * 0.5, -d * 0.5, backSideW, wallH, thick, 'wall');
    registerProp('wall', 270, [bLeft], [bLeftCol], wallParticleColor);

    const bRight = addPart(new THREE.BoxGeometry(backSideW, wallH, thick), wallMat, w * 0.5 - backSideW * 0.5, baseH + wallH * 0.5, -d * 0.5);
    const bRightCol = addWorldRotatedCollider(colliders, x, baseY, z, rotY, w * 0.5 - backSideW * 0.5, baseH + wallH * 0.5, -d * 0.5, backSideW, wallH, thick, 'wall');
    registerProp('wall', 270, [bRight], [bRightCol], wallParticleColor);

    const backMidW = w - backSideW * 2;
    const bLow = addPart(new THREE.BoxGeometry(backMidW, 1.1, thick), wallMat, 0, baseH + 0.55, -d * 0.5);
    const bHigh = addPart(new THREE.BoxGeometry(backMidW, 0.8, thick), wallMat, 0, baseH + wallH - 0.4, -d * 0.5);
    const bPlank = addPart(new THREE.BoxGeometry(2.7, 0.22, 0.08), mats.woodPlank, 0, baseH + 1.8, -d * 0.5 + 0.2, 0, 0, 0.18);
    const bMidCol = addWorldRotatedCollider(colliders, x, baseY, z, rotY, 0, baseH + wallH * 0.5, -d * 0.5, backMidW, wallH, thick, 'wall');
    registerProp('wall', 210, [bLow, bHigh, bPlank], [bMidCol], wallParticleColor);

    // 4. Left (-X) and Right (+X) walls: back pier, front pier, window section
    [-1, 1].forEach((side) => {
        const wx = side * (w * 0.5);
        const p1 = addPart(new THREE.BoxGeometry(thick, wallH, 2.0), wallMat, wx, baseH + wallH * 0.5, -2.3);
        const p1Col = addWorldRotatedCollider(colliders, x, baseY, z, rotY, wx, baseH + wallH * 0.5, -2.3, thick, wallH, 2.0, 'wall');
        registerProp('wall', 260, [p1], [p1Col], wallParticleColor);

        const p2 = addPart(new THREE.BoxGeometry(thick, wallH, 2.0), wallMat, wx, baseH + wallH * 0.5, 2.3);
        const p2Col = addWorldRotatedCollider(colliders, x, baseY, z, rotY, wx, baseH + wallH * 0.5, 2.3, thick, wallH, 2.0, 'wall');
        registerProp('wall', 260, [p2], [p2Col], wallParticleColor);

        const winLow = addPart(new THREE.BoxGeometry(thick, 1.1, 2.6), wallMat, wx, baseH + 0.55, 0);
        const winHigh = addPart(new THREE.BoxGeometry(thick, 0.85, 2.6), wallMat, wx, baseH + wallH - 0.425, 0);
        const winSill = addPart(new THREE.BoxGeometry(thick + 0.16, 0.1, 2.7), mats.woodPlank, wx, baseH + 1.1, 0);
        const winCol = addWorldRotatedCollider(colliders, x, baseY, z, rotY, wx, baseH + wallH * 0.5, 0, thick, wallH, 2.6, 'wall');
        registerProp('wall', 200, [winLow, winHigh, winSill], [winCol], wallParticleColor);
    });

    // 5. Individual roof slopes, ridge beam & brick chimney
    const roofPeakY = baseH + wallH + 1.65;
    const slopeLen = Math.hypot(w * 0.5 + 0.55, 1.65);
    const roofAngle = Math.atan2(1.65, w * 0.5);

    const leftRoof = addPart(new THREE.BoxGeometry(slopeLen, 0.16, d + 0.9), roofMat, -w * 0.25 - 0.15, baseH + wallH + 0.8, 0, 0, 0, roofAngle);
    const leftRoofCols = addSegmentedBoxColliders(colliders, x, baseY, z, rotY, -w * 0.25 - 0.15, baseH + wallH + 0.8, 0, slopeLen, 0.16, d + 0.9, 0, 0, roofAngle, 'slab', 5, 1, 3);
    registerProp('roof', 220, [leftRoof], leftRoofCols, roofParticleColor);

    if (!isRuinedRoof) {
        const rightRoof = addPart(new THREE.BoxGeometry(slopeLen, 0.16, d + 0.9), roofMat, w * 0.25 + 0.15, baseH + wallH + 0.8, 0, 0, 0, -roofAngle);
        const rightRoofCols = addSegmentedBoxColliders(colliders, x, baseY, z, rotY, w * 0.25 + 0.15, baseH + wallH + 0.8, 0, slopeLen, 0.16, d + 0.9, 0, 0, -roofAngle, 'slab', 5, 1, 3);
        registerProp('roof', 220, [rightRoof], rightRoofCols, roofParticleColor);
    } else {
        const rightHalf = addPart(new THREE.BoxGeometry(slopeLen, 0.16, d * 0.46), roofMat, w * 0.25 + 0.15, baseH + wallH + 0.8, -d * 0.26, 0, 0, -roofAngle);
        const rightHalfCols = addSegmentedBoxColliders(colliders, x, baseY, z, rotY, w * 0.25 + 0.15, baseH + wallH + 0.8, -d * 0.26, slopeLen, 0.16, d * 0.46, 0, 0, -roofAngle, 'slab', 5, 1, 2);
        registerProp('roof', 170, [rightHalf], rightHalfCols, roofParticleColor);
        const rafters: THREE.Object3D[] = [];
        const rafterCols: WorldCollider[] = [];
        for (let r = 0; r < 3; r++) {
            const rzOff = 0.4 + r * 1.2;
            rafters.push(addPart(new THREE.BoxGeometry(slopeLen, 0.12, 0.14), mats.woodPlank, w * 0.25 + 0.1, baseH + wallH + 0.78, rzOff, 0, 0, -roofAngle));
            rafterCols.push(...addSegmentedBoxColliders(colliders, x, baseY, z, rotY, w * 0.25 + 0.1, baseH + wallH + 0.78, rzOff, slopeLen, 0.16, 0.22, 0, 0, -roofAngle, 'slab', 4, 1, 1));
        }
        registerProp('roof', 110, rafters, rafterCols, 0x6c4d32);
    }

    const ridge = addPart(new THREE.BoxGeometry(0.24, 0.24, d + 0.95), mats.woodPlank, 0, roofPeakY, 0);
    const ridgeCols = addSegmentedBoxColliders(colliders, x, baseY, z, rotY, 0, roofPeakY, 0, 0.24, 0.24, d + 0.95, 0, 0, 0, 'slab', 1, 1, 3);
    registerProp('roof', 140, [ridge], ridgeCols, 0x6c4d32);

    const chimney = addPart(new THREE.BoxGeometry(0.75, 2.3, 0.75), mats.brickWall, -2.1, roofPeakY - 0.1, -1.6);
    const chimneyCol = addWorldRotatedCollider(colliders, x, baseY, z, rotY, -2.1, roofPeakY - 0.1, -1.6, 0.75, 2.3, 0.75, 'slab');
    registerProp('pillar', 250, [chimney], [chimneyCol], 0x864230);

    // 6. Interior wooden table / crate prop
    if (rand() < 0.85) {
        const crate = addPart(new THREE.BoxGeometry(1.3, 0.75, 0.9), mats.woodPlank, -2.1, baseH + 0.375, -1.4);
        const crateCol = addWorldRotatedCollider(colliders, x, baseY, z, rotY, -2.1, baseH + 0.375, -1.4, 1.3, 0.75, 0.9, 'ruin');
        registerProp('crate', 95, [crate], [crateCol], 0x6c4d32);
    }

    enableShadowsRecursive(group);
    return { group, solidMeshes, propDefs };
}

export function createBrokenStructure(
    x: number,
    z: number,
    baseY: number,
    rotY: number,
    mats: WorldMaterialLibrary,
    colliders: WorldCollider[]
): SpawnedStructureResult {
    const group = new THREE.Group();
    group.position.set(x, baseY, z);
    group.rotation.y = rotY;
    group.scale.setScalar(STRUCTURE_SCALE);

    const solidMeshes: THREE.Object3D[] = [];
    const propDefs: DestructiblePropDef[] = [];
    let partSeq = 0;

    const addPart = (
        geo: THREE.BufferGeometry,
        mat: THREE.Material,
        px: number,
        py: number,
        pz: number,
        rx = 0,
        ry = 0,
        rz = 0
    ) => {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(px, py, pz);
        m.rotation.set(rx, ry, rz);
        group.add(m);
        solidMeshes.push(m);
        return m;
    };

    const registerProp = (
        kind: DestructiblePropDef['kind'],
        maxHp: number,
        meshes: THREE.Object3D[],
        partColliders: WorldCollider[],
        particleColor: number
    ) => {
        propDefs.push({
            localId: `r_${partSeq++}`,
            kind,
            maxHp: Math.round(maxHp * BREAKABLE_HP_SCALE),
            meshes,
            colliders: partColliders,
            particleColor
        });
    };

    // Concrete floor base + footing skirt
    const floor = addPart(new THREE.BoxGeometry(8.6, 2.28, 7.4), mats.concreteCracked, 0, -0.86, 0);
    const floorCol = addWorldRotatedCollider(colliders, x, baseY, z, rotY, 0, 0.14, 0, 8.6, 0.28, 7.4, 'slab');
    registerProp('slab', 460, [floor], [floorCol], 0x686c70);

    // Jagged north brick wall (two individual wall sections)
    const nLeft = addPart(new THREE.BoxGeometry(4.4, 4.1, 0.42), mats.brickWall, -1.9, 0.28 + 2.05, -3.4);
    const nLeftCol = addWorldRotatedCollider(colliders, x, baseY, z, rotY, -1.9, 0.28 + 2.05, -3.4, 4.4, 4.1, 0.42, 'wall');
    registerProp('wall', 300, [nLeft], [nLeftCol], 0x864230);

    const nRight = addPart(new THREE.BoxGeometry(3.4, 2.2, 0.42), mats.brickWall, 2.2, 0.28 + 1.1, -3.4);
    const nRightCol = addWorldRotatedCollider(colliders, x, baseY, z, rotY, 2.2, 0.28 + 1.1, -3.4, 3.4, 2.2, 0.42, 'wall');
    registerProp('wall', 240, [nRight], [nRightCol], 0x864230);

    // West corner standing wall
    const westWall = addPart(new THREE.BoxGeometry(0.42, 3.7, 4.6), mats.brickWall, -4.0, 0.28 + 1.85, -1.1);
    const westCol = addWorldRotatedCollider(colliders, x, baseY, z, rotY, -4.0, 0.28 + 1.85, -1.1, 0.42, 3.7, 4.6, 'wall');
    registerProp('wall', 310, [westWall], [westCol], 0x864230);

    // East broken half-wall
    const eastWall = addPart(new THREE.BoxGeometry(0.42, 2.1, 3.8), mats.cinderblock, 4.0, 0.28 + 1.05, 1.5);
    const eastCol = addWorldRotatedCollider(colliders, x, baseY, z, rotY, 4.0, 0.28 + 1.05, 1.5, 0.42, 2.1, 3.8, 'wall');
    registerProp('wall', 250, [eastWall], [eastCol], 0x9aa0a6);

    // Roof truss & tin sheet
    const truss = addPart(new THREE.BoxGeometry(4.6, 0.22, 0.22), mats.rebarRust, -1.8, 4.2, -1.6, 0.15, 0, -0.1);
    const trussCols = addSegmentedBoxColliders(colliders, x, baseY, z, rotY, -1.8, 4.2, -1.6, 4.6, 0.22, 0.22, 0.15, 0, -0.1, 'slab', 3, 1, 1);
    registerProp('roof', 200, [truss], trussCols, 0x733a22);

    const tinRoof = addPart(new THREE.BoxGeometry(4.2, 0.16, 2.8), mats.roofTin, -2.0, 4.35, -2.0, 0.08, 0, -0.14);
    const tinRoofCols = addSegmentedBoxColliders(colliders, x, baseY, z, rotY, -2.0, 4.35, -2.0, 4.2, 0.16, 2.8, 0.08, 0, -0.14, 'slab', 3, 1, 2);
    registerProp('roof', 180, [tinRoof], tinRoofCols, 0x5c6873);

    // Fallen girder inside
    const girder = addPart(new THREE.BoxGeometry(0.28, 2.6, 1.3), mats.rebarRust, 1.5, 0.42, 0.5, 0.2, 0.4, 1.48);
    const girderCols = addSegmentedBoxColliders(colliders, x, baseY, z, rotY, 1.5, 0.42, 0.5, 0.28, 2.6, 1.3, 0.2, 0.4, 1.48, 'slab', 1, 3, 2);
    registerProp('pillar', 220, [girder], girderCols, 0x733a22);

    enableShadowsRecursive(group);
    return { group, solidMeshes, propDefs };
}
