import { BlockType, BEDROCK_Y, MAX_TERRAIN_Y } from './VoxelBlocks';

export interface WorldCollider {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    minZ: number;
    maxZ: number;
    kind: 'wall' | 'trunk' | 'vehicle' | 'ruin' | 'slab';
    active?: boolean;
}

export const STEP_UP_MAX = 1.05;
const BEDROCK_FLOOR_Y = BEDROCK_Y + 1;

export type VoxelGetter = (bx: number, by: number, bz: number) => BlockType;

export function getWorldSurfaceHeightAt(
    colliders: WorldCollider[],
    x: number,
    z: number,
    currentFeetY: number,
    radius = 0.42,
    getBlock?: VoxelGetter,
    stepUpMax = STEP_UP_MAX
): number {
    let highest = BEDROCK_FLOOR_Y;

    if (getBlock) {
        const minBx = Math.floor(x - radius + 1e-4);
        const maxBx = Math.floor(x + radius - 1e-4);
        const minBz = Math.floor(z - radius + 1e-4);
        const maxBz = Math.floor(z + radius - 1e-4);
        const maxCheckY = Math.min(MAX_TERRAIN_Y, Math.floor(currentFeetY + stepUpMax));

        for (let bx = minBx; bx <= maxBx; bx++) {
            for (let bz = minBz; bz <= maxBz; bz++) {
                for (let by = maxCheckY; by >= BEDROCK_Y; by--) {
                    if (getBlock(bx, by, bz) !== BlockType.AIR) {
                        const topY = by + 1;
                        const aboveClear = by + 1 > MAX_TERRAIN_Y || getBlock(bx, by + 1, bz) === BlockType.AIR;
                        if (aboveClear && topY <= currentFeetY + stepUpMax) {
                            if (topY > highest) {
                                highest = topY;
                            }
                            break;
                        }
                    }
                }
            }
        }
    } else {
        highest = 0;
    }

    for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (c.active === false) continue;
        if (
            x + radius > c.minX &&
            x - radius < c.maxX &&
            z + radius > c.minZ &&
            z - radius < c.maxZ
        ) {
            if (c.maxY <= currentFeetY + stepUpMax && c.maxY > highest) {
                highest = c.maxY;
            }
        }
    }
    return highest;
}

export function getWorldCeilingHeightAt(
    colliders: WorldCollider[],
    x: number,
    z: number,
    currentFeetY: number,
    radius = 0.42,
    getBlock?: VoxelGetter
): number {
    let lowest = Infinity;
    const minCheckY = currentFeetY + 0.35;

    if (getBlock) {
        const minBx = Math.floor(x - radius + 1e-4);
        const maxBx = Math.floor(x + radius - 1e-4);
        const minBz = Math.floor(z - radius + 1e-4);
        const maxBz = Math.floor(z + radius - 1e-4);
        const startBy = Math.max(BEDROCK_Y, Math.ceil(minCheckY));

        for (let bx = minBx; bx <= maxBx; bx++) {
            for (let bz = minBz; bz <= maxBz; bz++) {
                for (let by = startBy; by <= MAX_TERRAIN_Y; by++) {
                    if (getBlock(bx, by, bz) !== BlockType.AIR) {
                        if (by < lowest) {
                            lowest = by;
                        }
                        break;
                    }
                }
            }
        }
    }

    for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (c.active === false) continue;
        if (
            x + radius > c.minX &&
            x - radius < c.maxX &&
            z + radius > c.minZ &&
            z - radius < c.maxZ
        ) {
            if (c.minY >= minCheckY && c.minY < lowest) {
                lowest = c.minY;
            }
        }
    }
    return lowest;
}

export function hasHeadroomAt(
    colliders: WorldCollider[],
    x: number,
    z: number,
    feetY: number,
    requiredHeight: number,
    radius = 0.42,
    getBlock?: VoxelGetter
): boolean {
    const ceilY = getWorldCeilingHeightAt(colliders, x, z, feetY, radius, getBlock);
    return ceilY >= feetY + requiredHeight - 0.02;
}

function pushOutOfAABB(
    pos: { x: number; z: number },
    radius: number,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number
): boolean {
    const closestX = Math.max(minX, Math.min(pos.x, maxX));
    const closestZ = Math.max(minZ, Math.min(pos.z, maxZ));
    const dx = pos.x - closestX;
    const dz = pos.z - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq >= radius * radius) return false;

    if (distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        pos.x += (dx / dist) * push;
        pos.z += (dz / dist) * push;
    } else {
        const penLeft = Math.abs(pos.x - minX);
        const penRight = Math.abs(maxX - pos.x);
        const penBack = Math.abs(pos.z - minZ);
        const penFront = Math.abs(maxZ - pos.z);
        const minPen = Math.min(penLeft, penRight, penBack, penFront);
        if (minPen === penLeft) pos.x = minX - radius;
        else if (minPen === penRight) pos.x = maxX + radius;
        else if (minPen === penBack) pos.z = minZ - radius;
        else pos.z = maxZ + radius;
    }
    return true;
}

export function resolveHorizontalCollision(
    colliders: WorldCollider[],
    pos: { x: number; z: number },
    radius: number,
    feetY: number,
    bodyHeight = 1.9,
    getBlock?: VoxelGetter,
    stepUpMax = STEP_UP_MAX
): boolean {
    let collided = false;
    const bodyTop = feetY + bodyHeight;
    const minBy = Math.max(BEDROCK_Y, Math.floor(feetY + stepUpMax + 1e-4));
    const maxBy = Math.min(MAX_TERRAIN_Y, Math.floor(bodyTop - 1e-4));

    for (let pass = 0; pass < 3; pass++) {
        if (getBlock) {
            const minBx = Math.floor(pos.x - radius);
            const maxBx = Math.floor(pos.x + radius);
            const minBz = Math.floor(pos.z - radius);
            const maxBz = Math.floor(pos.z + radius);

            for (let bx = minBx; bx <= maxBx; bx++) {
                for (let bz = minBz; bz <= maxBz; bz++) {
                    let blocked = false;
                    for (let by = minBy; by <= maxBy; by++) {
                        if (getBlock(bx, by, bz) !== BlockType.AIR) {
                            const bMinY = by;
                            const bMaxY = by + 1;
                            if (bMaxY > feetY + stepUpMax + 1e-4 && bMinY < bodyTop - 1e-4) {
                                blocked = true;
                                break;
                            }
                        }
                    }
                    if (blocked) {
                        if (pushOutOfAABB(pos, radius, bx, bx + 1, bz, bz + 1)) {
                            collided = true;
                        }
                    }
                }
            }
        }

        for (let i = 0; i < colliders.length; i++) {
            const c = colliders[i];
            if (c.active === false) continue;
            if (c.maxY <= feetY + stepUpMax + 1e-4 || c.minY >= bodyTop - 1e-4) {
                continue;
            }
            if (pushOutOfAABB(pos, radius, c.minX, c.maxX, c.minZ, c.maxZ)) {
                collided = true;
            }
        }
    }

    return collided;
}

export function addColliderBox(
    colliders: WorldCollider[],
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    kind: WorldCollider['kind'],
    yaw = 0
): WorldCollider {
    const halfX = sx * 0.5;
    const halfZ = sz * 0.5;
    const cos = Math.abs(Math.cos(yaw));
    const sin = Math.abs(Math.sin(yaw));
    const rotHalfX = halfX * cos + halfZ * sin;
    const rotHalfZ = halfX * sin + halfZ * cos;

    const collider: WorldCollider = {
        minX: cx - rotHalfX,
        maxX: cx + rotHalfX,
        minY: cy - sy * 0.5,
        maxY: cy + sy * 0.5,
        minZ: cz - rotHalfZ,
        maxZ: cz + rotHalfZ,
        kind,
        active: true
    };
    colliders.push(collider);
    return collider;
}
