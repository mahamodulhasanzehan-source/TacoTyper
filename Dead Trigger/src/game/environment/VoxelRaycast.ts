import * as THREE from 'three';
import { BlockType } from './VoxelBlocks';

export interface VoxelRayHit {
    bx: number;
    by: number;
    bz: number;
    blockType: BlockType;
    distance: number;
    point: THREE.Vector3;
    normal: THREE.Vector3;
}

export function raycastVoxels(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDistance: number,
    getBlock: (bx: number, by: number, bz: number) => BlockType,
    skipBlock?: (bx: number, by: number, bz: number) => boolean
): VoxelRayHit | null {
    const dx = dir.x;
    const dy = dir.y;
    const dz = dir.z;

    let bx = Math.floor(origin.x);
    let by = Math.floor(origin.y);
    let bz = Math.floor(origin.z);

    const startBlock = getBlock(bx, by, bz);
    if (startBlock !== BlockType.AIR && !(skipBlock && skipBlock(bx, by, bz))) {
        return {
            bx,
            by,
            bz,
            blockType: startBlock,
            distance: 0,
            point: origin.clone(),
            normal: new THREE.Vector3(-dx, -dy, -dz).normalize()
        };
    }

    const stepX = dx > 0 ? 1 : dx < 0 ? -1 : 0;
    const stepY = dy > 0 ? 1 : dy < 0 ? -1 : 0;
    const stepZ = dz > 0 ? 1 : dz < 0 ? -1 : 0;

    const tDeltaX = stepX !== 0 ? Math.abs(1 / dx) : Infinity;
    const tDeltaY = stepY !== 0 ? Math.abs(1 / dy) : Infinity;
    const tDeltaZ = stepZ !== 0 ? Math.abs(1 / dz) : Infinity;

    let tMaxX = stepX > 0 ? (bx + 1 - origin.x) * tDeltaX : stepX < 0 ? (origin.x - bx) * tDeltaX : Infinity;
    let tMaxY = stepY > 0 ? (by + 1 - origin.y) * tDeltaY : stepY < 0 ? (origin.y - by) * tDeltaY : Infinity;
    let tMaxZ = stepZ > 0 ? (bz + 1 - origin.z) * tDeltaZ : stepZ < 0 ? (origin.z - bz) * tDeltaZ : Infinity;

    let t = 0;
    let nx = 0;
    let ny = 0;
    let nz = 0;

    const maxSteps = Math.ceil(maxDistance * 3) + 6;
    for (let i = 0; i < maxSteps; i++) {
        if (tMaxX < tMaxY) {
            if (tMaxX < tMaxZ) {
                t = tMaxX;
                if (t > maxDistance) break;
                bx += stepX;
                tMaxX += tDeltaX;
                nx = -stepX;
                ny = 0;
                nz = 0;
            } else {
                t = tMaxZ;
                if (t > maxDistance) break;
                bz += stepZ;
                tMaxZ += tDeltaZ;
                nx = 0;
                ny = 0;
                nz = -stepZ;
            }
        } else {
            if (tMaxY < tMaxZ) {
                t = tMaxY;
                if (t > maxDistance) break;
                by += stepY;
                tMaxY += tDeltaY;
                nx = 0;
                ny = -stepY;
                nz = 0;
            } else {
                t = tMaxZ;
                if (t > maxDistance) break;
                bz += stepZ;
                tMaxZ += tDeltaZ;
                nx = 0;
                ny = 0;
                nz = -stepZ;
            }
        }

        const blockType = getBlock(bx, by, bz);
        if (blockType !== BlockType.AIR && !(skipBlock && skipBlock(bx, by, bz))) {
            return {
                bx,
                by,
                bz,
                blockType,
                distance: t,
                point: new THREE.Vector3(
                    origin.x + dx * t,
                    origin.y + dy * t,
                    origin.z + dz * t
                ),
                normal: new THREE.Vector3(nx, ny, nz)
            };
        }
    }

    return null;
}
