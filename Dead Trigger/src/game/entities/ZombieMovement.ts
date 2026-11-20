import * as THREE from 'three';
import { globals } from '../globals';
import {
    MIN_CHUNK_RENDER_DISTANCE,
    MAX_CHUNK_RENDER_DISTANCE,
    clampCoordToWorldBounds,
    getRenderRadiusMeters,
    isPointWithinCircularRenderDistance
} from '../environment/VoxelBlocks';
import { activeStoneBarricades } from './ZombieProjectiles';

export const ZOMBIE_OUT_OF_RENDER_TELEPORT_SECONDS = 5.0;

const ZOMBIE_GRAVITY = 32.0;
const ZOMBIE_JUMP_APEX = 1.60;
const ZOMBIE_JUMP_VY = Math.sqrt(2 * ZOMBIE_GRAVITY * ZOMBIE_JUMP_APEX);
const GROUND_STEP_UP = 0.55;
const AIR_STEP_UP = 0.08;

const _horzDir = new THREE.Vector3();

function pushOutOfBoxXZ(
    pos: THREE.Vector3,
    radius: number,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number
): boolean {
    const cx = Math.max(minX, Math.min(pos.x, maxX));
    const cz = Math.max(minZ, Math.min(pos.z, maxZ));
    const dx = pos.x - cx;
    const dz = pos.z - cz;
    const distSq = dx * dx + dz * dz;
    if (distSq >= radius * radius) return false;

    if (distSq > 1e-6) {
        const d = Math.sqrt(distSq);
        const push = radius - d;
        pos.x += (dx / d) * push;
        pos.z += (dz / d) * push;
    } else {
        pos.x = minX - radius;
    }
    return true;
}

export function updateZombieMovementAndPhysics(
    z: any,
    desiredMoveDir: THREE.Vector3 | null,
    moveSpeed: number,
    delta: number
): void {
    const chunkWorld = globals.chunkWorld;
    const pos = z.mesh.position as THREE.Vector3;
    const radius = z.radius || 0.55;
    const height = z.height || 2.0;

    if (z.vy === undefined) z.vy = 0;
    if (z.lastJumpTime === undefined) z.lastJumpTime = 0;

    if (z.archetype === 'phantom') {
        if (desiredMoveDir && moveSpeed > 0) {
            pos.addScaledVector(desiredMoveDir, moveSpeed * delta);
        }
        const terrainTop = chunkWorld ? chunkWorld.getTopYAt(pos.x, pos.z) : 0;
        const targetAlt = terrainTop + 3.8 + Math.sin((z.animTime || 0) * 1.6) * 0.45;
        pos.y = THREE.MathUtils.lerp(pos.y, targetAlt, delta * 4.0);
        return;
    }

    const groundNow = chunkWorld
        ? chunkWorld.getSurfaceHeightAt(pos.x, pos.z, pos.y, radius, GROUND_STEP_UP)
        : 0;
    const isGrounded = pos.y <= groundNow + 0.08 && z.vy <= 0.1;
    if (isGrounded && pos.y < groundNow) {
        pos.y = groundNow;
    }

    const stepUp = isGrounded ? GROUND_STEP_UP : AIR_STEP_UP;
    let movedHoriz = false;

    if (desiredMoveDir && moveSpeed > 0 && desiredMoveDir.lengthSq() > 1e-5) {
        _horzDir.set(desiredMoveDir.x, 0, desiredMoveDir.z).normalize();
        movedHoriz = true;

        // Check jump triggers while grounded: 1.5-block step or 1-block gap
        if (isGrounded && chunkWorld) {
            const now = Date.now();
            if (now - z.lastJumpTime > 380) {
                const nearX = pos.x + _horzDir.x * (radius + 0.45);
                const nearZ = pos.z + _horzDir.z * (radius + 0.45);
                const nearTop = chunkWorld.getObstacleTopAt(nearX, nearZ, pos.y, height);
                const nearDelta = nearTop - pos.y;

                let shouldJump = false;
                if (nearDelta > GROUND_STEP_UP && nearDelta <= 1.58) {
                    shouldJump = true;
                } else if (nearDelta < -0.65) {
                    // Potential gap: check 1 block further ahead
                    const farX = pos.x + _horzDir.x * (radius + 1.45);
                    const farZ = pos.z + _horzDir.z * (radius + 1.45);
                    const farTop = chunkWorld.getObstacleTopAt(farX, farZ, pos.y, height);
                    const farDelta = farTop - pos.y;
                    if (farDelta >= -0.55 && farDelta <= 1.58) {
                        shouldJump = true;
                    }
                }

                if (shouldJump) {
                    z.vy = ZOMBIE_JUMP_VY;
                    z.lastJumpTime = now;
                }
            }
        }

        pos.x += _horzDir.x * moveSpeed * delta;
        pos.z += _horzDir.z * moveSpeed * delta;
    }

    // Apply vertical gravity & integrate Y
    z.vy -= ZOMBIE_GRAVITY * delta;
    pos.y += z.vy * delta;

    // Horizontal resolution against voxel blocks and destructible props
    if (chunkWorld) {
        const hitObstacle = chunkWorld.resolveHorizontalCollision(
            pos,
            radius,
            pos.y,
            height,
            stepUp
        );

        // Secondary jump check if side/corner snagged a <= 1.5-block edge
        if (hitObstacle && movedHoriz && isGrounded && z.vy <= 0.1) {
            const now = Date.now();
            if (now - z.lastJumpTime > 380) {
                const probeX = pos.x + _horzDir.x * (radius + 0.42);
                const probeZ = pos.z + _horzDir.z * (radius + 0.42);
                const aheadTop = chunkWorld.getObstacleTopAt(probeX, probeZ, pos.y, height);
                const deltaH = aheadTop - pos.y;
                if (deltaH > GROUND_STEP_UP && deltaH <= 1.58) {
                    z.vy = ZOMBIE_JUMP_VY;
                    z.lastJumpTime = now;
                }
            }
        }
    }

    // Horizontal resolution against Orc Stone Barricades (2.4-2.8m tall, unjumpable)
    for (let b = 0; b < activeStoneBarricades.length; b++) {
        const bar = activeStoneBarricades[b];
        for (let c = 0; c < bar.colliders.length; c++) {
            const box = bar.colliders[c];
            if (box.max.y <= pos.y + stepUp || box.min.y >= pos.y + height) continue;
            pushOutOfBoxXZ(pos, radius, box.min.x, box.max.x, box.min.z, box.max.z);
        }
    }

    // Settle onto ground surface after horizontal resolution
    const postStepUp = z.vy > 0.1 ? AIR_STEP_UP : stepUp;
    const postGround = chunkWorld
        ? chunkWorld.getSurfaceHeightAt(pos.x, pos.z, pos.y, radius, postStepUp)
        : 0;

    if (pos.y <= postGround) {
        pos.y = postGround;
        if (z.vy < 0) z.vy = 0;
    }

    pos.x = clampCoordToWorldBounds(pos.x, radius + 0.1);
    pos.z = clampCoordToWorldBounds(pos.z, radius + 0.1);
}

export function isWithinChunkRenderDistance(
    x: number,
    z: number,
    playerX: number,
    playerZ: number,
    renderDistance: number
): boolean {
    return isPointWithinCircularRenderDistance(x, z, playerX, playerZ, renderDistance);
}

export function pickTeleportSpotAroundPlayer(
    playerX: number,
    playerZ: number,
    renderDistance: number,
    rand: () => number = Math.random
): { x: number; z: number } {
    const N = Math.max(MIN_CHUNK_RENDER_DISTANCE, Math.min(MAX_CHUNK_RENDER_DISTANCE, Math.round(renderDistance)));
    const radiusMeters = getRenderRadiusMeters(N);

    const minDist = Math.min(18, Math.max(6, radiusMeters * 0.25));
    const maxDist = Math.min(34, Math.max(12, Math.min(radiusMeters - 2, radiusMeters * 0.65)));
    const angle = rand() * Math.PI * 2;
    const dist = minDist + rand() * Math.max(1, maxDist - minDist);

    const x = clampCoordToWorldBounds(playerX + Math.cos(angle) * dist, 2);
    const z = clampCoordToWorldBounds(playerZ + Math.sin(angle) * dist, 2);
    return { x, z };
}

export function updateZombieOutOfRenderTeleport(
    z: any,
    playerX: number,
    playerZ: number,
    renderDistance: number,
    delta: number
): boolean {
    const pos = z.mesh.position as THREE.Vector3;
    if (isWithinChunkRenderDistance(pos.x, pos.z, playerX, playerZ, renderDistance)) {
        z.outOfRenderTime = 0;
        return false;
    }

    z.outOfRenderTime = (z.outOfRenderTime || 0) + delta;
    if (z.outOfRenderTime <= ZOMBIE_OUT_OF_RENDER_TELEPORT_SECONDS) {
        return false;
    }

    const chunkWorld = globals.chunkWorld;
    const radius = z.radius || 0.55;
    const height = z.height || 2.0;

    let chosen = pickTeleportSpotAroundPlayer(playerX, playerZ, renderDistance);
    let chosenY = chunkWorld ? chunkWorld.getTopYAt(chosen.x, chosen.z) : 0;

    if (chunkWorld) {
        for (let attempt = 0; attempt < 8; attempt++) {
            const candidate = attempt === 0 ? chosen : pickTeleportSpotAroundPlayer(playerX, playerZ, renderDistance);
            const topY = chunkWorld.getTopYAt(candidate.x, candidate.z);
            if (chunkWorld.hasHeadroomAt(candidate.x, candidate.z, topY, height, radius)) {
                chosen = candidate;
                chosenY = topY;
                break;
            }
        }
    }

    const finalY = z.archetype === 'phantom' ? chosenY + 3.8 : chosenY;
    pos.set(chosen.x, finalY, chosen.z);
    z.vy = 0;
    z.outOfRenderTime = 0;
    z.spawnProgress = 1.0;
    return true;
}
