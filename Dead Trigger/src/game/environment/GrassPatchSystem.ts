import * as THREE from 'three';
import { BlockType, CHUNK_SIZE } from './VoxelBlocks';

let sharedGrassGeo: THREE.BufferGeometry | null = null;
let sharedGrassMat: THREE.MeshStandardMaterial | null = null;

function buildGrassClumpGeometry(): THREE.BufferGeometry {
    const blades = 7;
    const positions: number[] = [];
    const normals: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i < blades; i++) {
        const angle = (i / blades) * Math.PI * 2 + (i % 2) * 0.25;
        const offsetR = i === 0 ? 0 : 0.14 + (i % 3) * 0.08;
        const cx = Math.cos(angle) * offsetR;
        const cz = Math.sin(angle) * offsetR;

        const bladeW = 0.085;
        const bladeH = i === 0 ? 1.15 : 0.85 + (i % 3) * 0.14;
        const lean = i === 0 ? 0.05 : 0.18 + (i % 2) * 0.12;

        const dirX = Math.cos(angle);
        const dirZ = Math.sin(angle);
        const sideX = -dirZ * bladeW;
        const sideZ = dirX * bladeW;

        const nx = dirX;
        const nz = dirZ;
        const baseIdx = i * 5;

        positions.push(
            cx - sideX, 0, cz - sideZ,
            cx + sideX, 0, cz + sideZ,
            cx + dirX * lean * 0.45 - sideX * 0.58, bladeH * 0.55, cz + dirZ * lean * 0.45 - sideZ * 0.58,
            cx + dirX * lean * 0.45 + sideX * 0.58, bladeH * 0.55, cz + dirZ * lean * 0.45 + sideZ * 0.58,
            cx + dirX * lean, bladeH, cz + dirZ * lean
        );

        for (let k = 0; k < 5; k++) {
            normals.push(nx * 0.4, 0.9, nz * 0.4);
        }

        indices.push(
            baseIdx, baseIdx + 1, baseIdx + 3,
            baseIdx, baseIdx + 3, baseIdx + 2,
            baseIdx + 2, baseIdx + 3, baseIdx + 4
        );
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
}

export function getSharedGrassResources(): {
    geometry: THREE.BufferGeometry;
    material: THREE.MeshStandardMaterial;
} {
    if (!sharedGrassGeo) {
        sharedGrassGeo = buildGrassClumpGeometry();
    }
    if (!sharedGrassMat) {
        sharedGrassMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            roughness: 0.88,
            metalness: 0.0,
            side: THREE.DoubleSide
        });
    }
    return { geometry: sharedGrassGeo, material: sharedGrassMat };
}

export interface ChunkGrassResult {
    mesh: THREE.InstancedMesh | null;
    blockToInstances: Map<string, number[]>;
}

const GRASS_PALETTE = [
    new THREE.Color(0x5eb838),
    new THREE.Color(0x6dc945),
    new THREE.Color(0x7cd652),
    new THREE.Color(0x88de5c),
    new THREE.Color(0x52ab2e)
];

const _dummy = new THREE.Object3D();

export function createChunkGrassPatches(
    cx: number,
    cz: number,
    isBlockedSpot: (x: number, z: number, pad: number) => boolean,
    getSurfaceBlock: (bx: number, bz: number) => { by: number; type: BlockType } | null,
    rand: () => number
): ChunkGrassResult {
    const blockToInstances = new Map<string, number[]>();
    const placements: {
        x: number;
        y: number;
        z: number;
        rx: number;
        ry: number;
        rz: number;
        wScale: number;
        hScale: number;
        color: THREE.Color;
        blockKey: string;
    }[] = [];

    const startX = cx * CHUNK_SIZE;
    const startZ = cz * CHUNK_SIZE;
    const patchCount = rand() < 0.75 ? 1 : 0;

    for (let p = 0; p < patchCount; p++) {
        const px = startX + 1.5 + rand() * (CHUNK_SIZE - 3);
        const pz = startZ + 1.5 + rand() * (CHUNK_SIZE - 3);
        if (isBlockedSpot(px, pz, 2.2)) continue;

        const baseTint = GRASS_PALETTE[Math.floor(rand() * GRASS_PALETTE.length)];
        const radius = 2.0 + rand() * 3.0;
        const clumps = 5 + Math.floor(rand() * 10);

        for (let c = 0; c < clumps; c++) {
            const r = Math.sqrt(rand()) * radius;
            const theta = rand() * Math.PI * 2;
            const gx = px + Math.cos(theta) * r;
            const gz = pz + Math.sin(theta) * r;
            const bx = Math.floor(gx);
            const bz = Math.floor(gz);

            // Keep grass inside owning chunk so chunk disposal cleanly removes it
            if (bx < startX || bx >= startX + CHUNK_SIZE || bz < startZ || bz >= startZ + CHUNK_SIZE) {
                continue;
            }
            if (isBlockedSpot(gx, gz, 0.8)) continue;

            const surf = getSurfaceBlock(bx, bz);
            if (!surf || surf.type !== BlockType.GRASS) continue;

            const blockKey = `${bx},${surf.by},${bz}`;
            const color = baseTint
                .clone()
                .offsetHSL((rand() - 0.5) * 0.03, (rand() - 0.5) * 0.08, (rand() - 0.5) * 0.08);

            placements.push({
                x: gx,
                y: surf.by + 1,
                z: gz,
                rx: (rand() - 0.5) * 0.14,
                ry: rand() * Math.PI * 2,
                rz: (rand() - 0.5) * 0.14,
                wScale: 0.9 + rand() * 0.5,
                hScale: 0.95 + rand() * 0.65,
                color,
                blockKey
            });
        }
    }

    if (placements.length === 0) {
        return { mesh: null, blockToInstances };
    }

    const { geometry, material } = getSharedGrassResources();
    const instanced = new THREE.InstancedMesh(geometry, material, placements.length);
    instanced.receiveShadow = true;
    instanced.castShadow = false;

    for (let i = 0; i < placements.length; i++) {
        const pl = placements[i];
        _dummy.position.set(pl.x, pl.y, pl.z);
        _dummy.rotation.set(pl.rx, pl.ry, pl.rz);
        _dummy.scale.set(pl.wScale, pl.hScale, pl.wScale);
        _dummy.updateMatrix();

        instanced.setMatrixAt(i, _dummy.matrix);
        instanced.setColorAt(i, pl.color);

        const list = blockToInstances.get(pl.blockKey);
        if (list) list.push(i);
        else blockToInstances.set(pl.blockKey, [i]);
    }

    instanced.instanceMatrix.needsUpdate = true;
    if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true;
    instanced.computeBoundingSphere();

    return { mesh: instanced, blockToInstances };
}
