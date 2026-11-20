import * as THREE from 'three';
import { CHUNK_SIZE, isChunkInWorldBounds } from './VoxelBlocks';
import { CarVariant } from './RuinedStructures';
import { TreeVariant } from './TreeGenerator';

export interface OccupiedCircle {
    x: number;
    z: number;
    r: number;
}

export interface WorldFeaturePlacement {
    id: string;
    type: 'house' | 'construction' | 'ruin' | 'car' | 'tree';
    x: number;
    z: number;
    rotY: number;
    seed: number;
    occupiedRadius: number;
    carVariant?: CarVariant;
    treeVariant?: TreeVariant;
    treeScale?: number;
    isRuinedRoof?: boolean;
    useBrick?: boolean;
}

export const MACRO_CELL_SIZE = 56;
const ARMORY_ZONE_RADIUS = 95;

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

export function hashCoords(x: number, z: number, salt = 0): number {
    let n = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(salt, 1442695041);
    n = (n ^ (n >>> 13)) >>> 0;
    n = Math.imul(n, 1274126177) >>> 0;
    return (n ^ (n >>> 16)) >>> 0;
}

interface NeighborhoodData {
    features: WorldFeaturePlacement[];
    occupied: OccupiedCircle[];
}

let cachedNeighborhood: NeighborhoodData | null = null;
let cachedStationKey = '';

function getNeighborhoodData(stationPos: THREE.Vector3): NeighborhoodData {
    const key = `${stationPos.x},${stationPos.z}`;
    if (cachedNeighborhood && cachedStationKey === key) {
        return cachedNeighborhood;
    }

    const rand = createMulberry32(20261113);
    const features: WorldFeaturePlacement[] = [];
    const occupied: OccupiedCircle[] = [
        { x: 0, z: 0, r: 10.5 },
        { x: stationPos.x, z: stationPos.z, r: 9.5 }
    ];
    let seq = 0;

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

    const carTypes: CarVariant[] = ['sedan', 'pickup', 'van'];

    for (const village of villageCenters) {
        for (const [ox, oz, rotY] of village.houses) {
            const hx = village.x + ox;
            const hz = village.z + oz;
            features.push({
                id: `nb_${seq++}`,
                type: 'house',
                x: hx,
                z: hz,
                rotY,
                isRuinedRoof: rand() < 0.45,
                useBrick: rand() < 0.55,
                seed: Math.floor(rand() * 1e9),
                occupiedRadius: 7.0
            });
            occupied.push({ x: hx, z: hz, r: 7.0 });
        }

        const carVar = carTypes[Math.floor(rand() * carTypes.length)];
        const cx = village.x + (rand() - 0.5) * 4;
        const cz = village.z + (rand() - 0.5) * 4;
        if (!isBlocked(cx, cz, 3.6)) {
            features.push({
                id: `nb_${seq++}`,
                type: 'car',
                x: cx,
                z: cz,
                rotY: rand() * Math.PI * 2,
                carVariant: carVar,
                seed: Math.floor(rand() * 1e9),
                occupiedRadius: 3.8
            });
            occupied.push({ x: cx, z: cz, r: 3.8 });
        }
    }

    const loneHouses: [number, number, number][] = [
        [28, 66, -2.2],
        [-74, -4, 1.4]
    ];
    for (const [hx, hz, rot] of loneHouses) {
        if (!isBlocked(hx, hz, 6.8)) {
            features.push({
                id: `nb_${seq++}`,
                type: 'house',
                x: hx,
                z: hz,
                rotY: rot,
                isRuinedRoof: true,
                useBrick: rand() < 0.5,
                seed: Math.floor(rand() * 1e9),
                occupiedRadius: 7.0
            });
            occupied.push({ x: hx, z: hz, r: 7.0 });
        }
    }

    const constructionSpots: [number, number, number][] = [
        [48, -46, -0.55],
        [-40, 26, 0.85],
        [78, -14, -1.9]
    ];
    for (const [cx, cz, rot] of constructionSpots) {
        if (!isBlocked(cx, cz, 9.0)) {
            features.push({
                id: `nb_${seq++}`,
                type: 'construction',
                x: cx,
                z: cz,
                rotY: rot,
                seed: Math.floor(rand() * 1e9),
                occupiedRadius: 9.6
            });
            occupied.push({ x: cx, z: cz, r: 9.6 });
        }
    }

    const ruinSpots: [number, number, number][] = [
        [-22, -16, 0.4],
        [34, 18, -1.1],
        [-14, 52, 2.3],
        [14, -66, 0.9],
        [84, 72, -2.5]
    ];
    for (const [rx, rz, rot] of ruinSpots) {
        if (!isBlocked(rx, rz, 6.0)) {
            features.push({
                id: `nb_${seq++}`,
                type: 'ruin',
                x: rx,
                z: rz,
                rotY: rot,
                seed: Math.floor(rand() * 1e9),
                occupiedRadius: 6.4
            });
            occupied.push({ x: rx, z: rz, r: 6.4 });
        }
    }

    const fixedCarSpots: [number, number][] = [
        [-16, 12],
        [26, -24],
        [24, 34],
        [-28, -56],
        [62, -28]
    ];
    for (const [vx, vz] of fixedCarSpots) {
        if (!isBlocked(vx, vz, 3.6)) {
            features.push({
                id: `nb_${seq++}`,
                type: 'car',
                x: vx,
                z: vz,
                rotY: rand() * Math.PI * 2,
                carVariant: carTypes[Math.floor(rand() * carTypes.length)],
                seed: Math.floor(rand() * 1e9),
                occupiedRadius: 3.8
            });
            occupied.push({ x: vx, z: vz, r: 3.8 });
        }
    }
    for (let c = 0; c < 6; c++) {
        const dist = 25 + rand() * 68;
        const ang = rand() * Math.PI * 2;
        const vx = Math.cos(ang) * dist;
        const vz = Math.sin(ang) * dist;
        if (isBlocked(vx, vz, 3.8)) continue;
        features.push({
            id: `nb_${seq++}`,
            type: 'car',
            x: vx,
            z: vz,
            rotY: rand() * Math.PI * 2,
            carVariant: carTypes[Math.floor(rand() * carTypes.length)],
            seed: Math.floor(rand() * 1e9),
            occupiedRadius: 3.8
        });
        occupied.push({ x: vx, z: vz, r: 3.8 });
    }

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
        if (rand() < 0.5) continue;
        if (isBlocked(tx, tz, 4.5)) continue;
        features.push({
            id: `nb_${seq++}`,
            type: 'tree',
            x: tx,
            z: tz,
            rotY: rand() * Math.PI * 2,
            treeVariant: 'giant_oak',
            treeScale: 1.0 + rand() * 0.35,
            seed: Math.floor(rand() * 1e9),
            occupiedRadius: 4.5
        });
        occupied.push({ x: tx, z: tz, r: 4.5 });
    }

    cachedNeighborhood = { features, occupied };
    cachedStationKey = key;
    return cachedNeighborhood;
}

const macroCellCache = new Map<string, WorldFeaturePlacement[]>();

function getMacroCellFeatures(mcx: number, mcz: number): WorldFeaturePlacement[] {
    const key = `${mcx},${mcz}`;
    const existing = macroCellCache.get(key);
    if (existing) return existing;

    const rand = createMulberry32(hashCoords(mcx, mcz, 918273));
    const cellCenterX = mcx * MACRO_CELL_SIZE + MACRO_CELL_SIZE * 0.5;
    const cellCenterZ = mcz * MACRO_CELL_SIZE + MACRO_CELL_SIZE * 0.5;
    const list: WorldFeaturePlacement[] = [];

    // Keep dense Armory neighborhood managed exclusively by getNeighborhoodData
    if (Math.hypot(cellCenterX, cellCenterZ) < ARMORY_ZONE_RADIUS + 20) {
        macroCellCache.set(key, list);
        return list;
    }

    const roll = rand();
    // Lower frequency than Armory area (~42% of 56x56m macro cells spawn a POI)
    if (roll < 0.07) {
        // Sparse 2-3 house wilderness village + optional car
        const vx = cellCenterX + (rand() - 0.5) * 10;
        const vz = cellCenterZ + (rand() - 0.5) * 10;
        const offsets: [number, number, number][] = [
            [-9, -8, 0.25 + (rand() - 0.5) * 0.4],
            [9, -7, -0.5 + (rand() - 0.5) * 0.4],
            [0, 10, Math.PI + (rand() - 0.5) * 0.4]
        ];
        const count = rand() < 0.5 ? 2 : 3;
        for (let i = 0; i < count; i++) {
            const [ox, oz, rot] = offsets[i];
            list.push({
                id: `mc_${mcx}_${mcz}_vh_${i}`,
                type: 'house',
                x: vx + ox,
                z: vz + oz,
                rotY: rot,
                isRuinedRoof: rand() < 0.55,
                useBrick: rand() < 0.5,
                seed: Math.floor(rand() * 1e9),
                occupiedRadius: 7.2
            });
        }
        if (rand() < 0.7) {
            const cars: CarVariant[] = ['sedan', 'pickup', 'van'];
            list.push({
                id: `mc_${mcx}_${mcz}_vc`,
                type: 'car',
                x: vx + (rand() - 0.5) * 4,
                z: vz + (rand() - 0.5) * 4,
                rotY: rand() * Math.PI * 2,
                carVariant: cars[Math.floor(rand() * cars.length)],
                seed: Math.floor(rand() * 1e9),
                occupiedRadius: 3.8
            });
        }
    } else if (roll < 0.16) {
        const px = cellCenterX + (rand() - 0.5) * 24;
        const pz = cellCenterZ + (rand() - 0.5) * 24;
        list.push({
            id: `mc_${mcx}_${mcz}_cot`,
            type: 'house',
            x: px,
            z: pz,
            rotY: rand() * Math.PI * 2,
            isRuinedRoof: rand() < 0.65,
            useBrick: rand() < 0.5,
            seed: Math.floor(rand() * 1e9),
            occupiedRadius: 7.2
        });
    } else if (roll < 0.24) {
        const px = cellCenterX + (rand() - 0.5) * 20;
        const pz = cellCenterZ + (rand() - 0.5) * 20;
        list.push({
            id: `mc_${mcx}_${mcz}_con`,
            type: 'construction',
            x: px,
            z: pz,
            rotY: rand() * Math.PI * 2,
            seed: Math.floor(rand() * 1e9),
            occupiedRadius: 9.8
        });
    } else if (roll < 0.34) {
        const px = cellCenterX + (rand() - 0.5) * 24;
        const pz = cellCenterZ + (rand() - 0.5) * 24;
        list.push({
            id: `mc_${mcx}_${mcz}_ruin`,
            type: 'ruin',
            x: px,
            z: pz,
            rotY: rand() * Math.PI * 2,
            seed: Math.floor(rand() * 1e9),
            occupiedRadius: 6.4
        });
    } else if (roll < 0.43) {
        const px = cellCenterX + (rand() - 0.5) * 28;
        const pz = cellCenterZ + (rand() - 0.5) * 28;
        const cars: CarVariant[] = ['sedan', 'pickup', 'van'];
        list.push({
            id: `mc_${mcx}_${mcz}_car`,
            type: 'car',
            x: px,
            z: pz,
            rotY: rand() * Math.PI * 2,
            carVariant: cars[Math.floor(rand() * cars.length)],
            seed: Math.floor(rand() * 1e9),
            occupiedRadius: 3.8
        });
    }

    if (macroCellCache.size > 1500) macroCellCache.clear();
    macroCellCache.set(key, list);
    return list;
}

export function getFeaturesInChunk(
    cx: number,
    cz: number,
    stationPos: THREE.Vector3
): { ownFeatures: WorldFeaturePlacement[]; nearbyOccupied: OccupiedCircle[] } {
    if (!isChunkInWorldBounds(cx, cz)) {
        return { ownFeatures: [], nearbyOccupied: [] };
    }
    const minX = cx * CHUNK_SIZE;
    const maxX = minX + CHUNK_SIZE;
    const minZ = cz * CHUNK_SIZE;
    const maxZ = minZ + CHUNK_SIZE;

    const nb = getNeighborhoodData(stationPos);
    const ownFeatures: WorldFeaturePlacement[] = [];
    const nearbyOccupied: OccupiedCircle[] = [
        { x: 0, z: 0, r: 10.5 },
        { x: stationPos.x, z: stationPos.z, r: 9.5 }
    ];

    for (let i = 0; i < nb.features.length; i++) {
        const f = nb.features[i];
        if (f.x >= minX && f.x < maxX && f.z >= minZ && f.z < maxZ) {
            ownFeatures.push(f);
        }
        if (
            f.x + f.occupiedRadius >= minX - 6 &&
            f.x - f.occupiedRadius <= maxX + 6 &&
            f.z + f.occupiedRadius >= minZ - 6 &&
            f.z - f.occupiedRadius <= maxZ + 6
        ) {
            nearbyOccupied.push({ x: f.x, z: f.z, r: f.occupiedRadius });
        }
    }

    const minMcx = Math.floor((minX - 24) / MACRO_CELL_SIZE);
    const maxMcx = Math.floor((maxX + 24) / MACRO_CELL_SIZE);
    const minMcz = Math.floor((minZ - 24) / MACRO_CELL_SIZE);
    const maxMcz = Math.floor((maxZ + 24) / MACRO_CELL_SIZE);

    for (let mcx = minMcx; mcx <= maxMcx; mcx++) {
        for (let mcz = minMcz; mcz <= maxMcz; mcz++) {
            const cellFeats = getMacroCellFeatures(mcx, mcz);
            for (let i = 0; i < cellFeats.length; i++) {
                const f = cellFeats[i];
                if (f.x >= minX && f.x < maxX && f.z >= minZ && f.z < maxZ) {
                    ownFeatures.push(f);
                }
                if (
                    f.x + f.occupiedRadius >= minX - 6 &&
                    f.x - f.occupiedRadius <= maxX + 6 &&
                    f.z + f.occupiedRadius >= minZ - 6 &&
                    f.z - f.occupiedRadius <= maxZ + 6
                ) {
                    nearbyOccupied.push({ x: f.x, z: f.z, r: f.occupiedRadius });
                }
            }
        }
    }

    return { ownFeatures, nearbyOccupied };
}
