import * as THREE from 'three';
import { createWorldMaterialLibrary } from './WorldMaterials';
import { WorldCollider } from './WorldCollision';
import { createTree, TreeVariant } from './TreeGenerator';
import { createChunkGrassPatches, getSharedGrassResources } from './GrassPatchSystem';
import { BlockType } from './VoxelBlocks';
import {
    createConstructionSiteRuin,
    createBrokenDownCar,
    createVillageHouse,
    createBrokenStructure,
    CarVariant
} from './RuinedStructures';

export interface WorldGenerationResult {
    worldGroup: THREE.Group;
    colliders: WorldCollider[];
    hittableMeshes: THREE.Object3D[];
    grassMesh: THREE.InstancedMesh;
}

interface OccupiedCircle {
    x: number;
    z: number;
    r: number;
}

function createMulberry32(seed: number) {
    let a = seed >>> 0;
    return () => {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function generateWorldEnvironment(
    scene: THREE.Scene,
    stationPos: THREE.Vector3
): WorldGenerationResult {
    const rand = createMulberry32(20261113);
    const mats = createWorldMaterialLibrary();
    const worldGroup = new THREE.Group();
    worldGroup.name = 'WorldEnvironmentProps';
    scene.add(worldGroup);

    const colliders: WorldCollider[] = [];
    const hittableMeshes: THREE.Object3D[] = [];
    const occupied: OccupiedCircle[] = [
        // Keep player initial spawn (0, 0) and Armory Station (10, -10) clear
        { x: 0, z: 0, r: 10.5 },
        { x: stationPos.x, z: stationPos.z, r: 9.5 }
    ];

    const isBlocked = (x: number, z: number, pad: number): boolean => {
        for (let i = 0; i < occupied.length; i++) {
            const o = occupied[i];
            const dx = x - o.x;
            const dz = z - o.z;
            const minD = o.r + pad;
            if (dx * dx + dz * dz < minD * minD) return true;
        }
        return false;
    };

    // 1. Small Villages (clusters of 3-4 enterable houses + wrecked village cars)
    const villageCenters: { x: number; z: number; houses: [number, number, number][] }[] = [
        {
            x: -44,
            z: -38,
            houses: [
                [-10, -8, 0.35],
                [9, -10, -0.45],
                [-11, 10, 2.75],
                [10, 9, -2.65]
            ]
        },
        {
            x: 54,
            z: 48,
            houses: [
                [-9, -9, 0.15],
                [10, -7, -1.2],
                [-8, 11, 2.9]
            ]
        },
        {
            x: -58,
            z: 64,
            houses: [
                [-10, -6, 0.6],
                [8, -9, -0.8],
                [1, 12, Math.PI]
            ]
        }
    ];

    for (const village of villageCenters) {
        for (const [ox, oz, rotY] of village.houses) {
            const hx = village.x + ox;
            const hz = village.z + oz;
            const res = createVillageHouse(
                hx,
                hz,
                0,
                rotY,
                rand() < 0.45,
                rand() < 0.55,
                mats,
                colliders,
                rand
            );
            worldGroup.add(res.group);
            hittableMeshes.push(...res.solidMeshes);
            occupied.push({ x: hx, z: hz, r: 6.4 });
        }

        // Village lane wreck
        const carTypes: CarVariant[] = ['sedan', 'pickup', 'van'];
        const carVar = carTypes[Math.floor(rand() * carTypes.length)];
        const cx = village.x + (rand() - 0.5) * 4;
        const cz = village.z + (rand() - 0.5) * 4;
        if (!isBlocked(cx, cz, 3.2)) {
            const car = createBrokenDownCar(carVar, cx, cz, 0, rand() * Math.PI * 2, mats, colliders, rand);
            worldGroup.add(car.group);
            hittableMeshes.push(...car.solidMeshes);
            occupied.push({ x: cx, z: cz, r: 3.4 });
        }
    }

    // 2 isolated countryside cottages
    const loneHouses: [number, number, number][] = [
        [28, 66, -2.2],
        [-74, -4, 1.4]
    ];
    for (const [hx, hz, rot] of loneHouses) {
        if (!isBlocked(hx, hz, 6.2)) {
            const res = createVillageHouse(hx, hz, 0, rot, true, rand() < 0.5, mats, colliders, rand);
            worldGroup.add(res.group);
            hittableMeshes.push(...res.solidMeshes);
            occupied.push({ x: hx, z: hz, r: 6.4 });
        }
    }

    // 2. Ruins of Construction Sites
    const constructionSpots: [number, number, number][] = [
        [48, -46, -0.55],
        [-40, 26, 0.85],
        [78, -14, -1.9]
    ];
    for (const [cx, cz, rot] of constructionSpots) {
        if (!isBlocked(cx, cz, 8.2)) {
            const site = createConstructionSiteRuin(cx, cz, 0, rot, mats, colliders, rand);
            worldGroup.add(site.group);
            hittableMeshes.push(...site.solidMeshes);
            occupied.push({ x: cx, z: cz, r: 8.8 });
        }
    }

    // 3. Broken-Down Structures (ruined brick checkpoints / derelict garages)
    const ruinSpots: [number, number, number][] = [
        [-22, -16, 0.4],
        [34, 18, -1.1],
        [-14, 52, 2.3],
        [14, -66, 0.9],
        [84, 72, -2.5]
    ];
    for (const [rx, rz, rot] of ruinSpots) {
        if (!isBlocked(rx, rz, 5.5)) {
            const ruin = createBrokenStructure(rx, rz, 0, rot, mats, colliders);
            worldGroup.add(ruin.group);
            hittableMeshes.push(...ruin.solidMeshes);
            occupied.push({ x: rx, z: rz, r: 5.8 });
        }
    }

    // 4. Broken-Down Cars & Trucks along open ground and near ruins
    const carVariants: CarVariant[] = ['sedan', 'pickup', 'van'];
    const fixedCarSpots: [number, number][] = [
        [-16, 12],
        [26, -24],
        [24, 34],
        [-28, -56],
        [62, -28]
    ];
    for (const [vx, vz] of fixedCarSpots) {
        if (!isBlocked(vx, vz, 3.3)) {
            const v = carVariants[Math.floor(rand() * carVariants.length)];
            const car = createBrokenDownCar(v, vx, vz, 0, rand() * Math.PI * 2, mats, colliders, rand);
            worldGroup.add(car.group);
            hittableMeshes.push(...car.solidMeshes);
            occupied.push({ x: vx, z: vz, r: 3.4 });
        }
    }
    for (let c = 0; c < 8; c++) {
        const dist = 25 + rand() * 125;
        const ang = rand() * Math.PI * 2;
        const vx = Math.cos(ang) * dist;
        const vz = Math.sin(ang) * dist;
        if (isBlocked(vx, vz, 3.5)) continue;
        const v = carVariants[Math.floor(rand() * carVariants.length)];
        const car = createBrokenDownCar(v, vx, vz, 0, rand() * Math.PI * 2, mats, colliders, rand);
        worldGroup.add(car.group);
        hittableMeshes.push(...car.solidMeshes);
        occupied.push({ x: vx, z: vz, r: 3.4 });
    }

    // 5. Diverse Trees (including Massive Ancient Canopy Giants)
    // Guaranteed landmark massive trees at distinct directions
    const giantSpots: [number, number][] = [
        [-26, 4],
        [44, 14],
        [-18, -68],
        [66, -72],
        [-84, 32],
        [24, 88],
        [-92, -78],
        [108, 42],
        [-115, 110]
    ];
    for (const [tx, tz] of giantSpots) {
        if (isBlocked(tx, tz, 4.5)) continue;
        const scale = 1.0 + rand() * 0.35; // 18m - 25m massive giants
        const tree = createTree('giant_oak', tx, tz, 0, scale, rand() * Math.PI * 2, mats, colliders, rand);
        worldGroup.add(tree.group);
        hittableMeshes.push(...tree.trunkMeshes);
        occupied.push({ x: tx, z: tz, r: 4.5 });
    }

    // Varied oak, pine, and dead snag trees across arena and outer woodland perimeter
    const treeTarget = 78;
    let treeAttempts = 0;
    let treePlaced = 0;
    while (treePlaced < treeTarget && treeAttempts < 600) {
        treeAttempts++;
        const dist = 16 + Math.pow(rand(), 0.78) * 190;
        const ang = rand() * Math.PI * 2;
        const tx = Math.cos(ang) * dist;
        const tz = Math.sin(ang) * dist;

        const roll = rand();
        let variant: TreeVariant = 'oak';
        let scale = 0.85 + rand() * 0.55;
        let pad = 2.6;

        if (roll < 0.06) {
            variant = 'giant_oak';
            scale = 0.95 + rand() * 0.35;
            pad = 4.5;
        } else if (roll < 0.42) {
            variant = 'pine';
            scale = 0.85 + rand() * 0.65;
            pad = 2.6;
        } else if (roll < 0.80) {
            variant = 'oak';
            scale = 0.8 + rand() * 0.55;
            pad = 2.8;
        } else {
            variant = 'dead_tree';
            scale = 0.85 + rand() * 0.45;
            pad = 2.2;
        }

        if (isBlocked(tx, tz, pad)) continue;
        const tree = createTree(variant, tx, tz, 0, scale, rand() * Math.PI * 2, mats, colliders, rand);
        worldGroup.add(tree.group);
        hittableMeshes.push(...tree.trunkMeshes);
        occupied.push({ x: tx, z: tz, r: pad });
        treePlaced++;
    }

    const grassRes = createChunkGrassPatches(0, 0, isBlocked, () => ({ by: -1, type: BlockType.GRASS }), rand);
    const sharedGrass = getSharedGrassResources();
    const grassMesh = grassRes.mesh || new THREE.InstancedMesh(sharedGrass.geometry, sharedGrass.material, 0);
    if (grassMesh.count > 0) worldGroup.add(grassMesh);

    return {
        worldGroup,
        colliders,
        hittableMeshes,
        grassMesh
    };
}
