import * as THREE from 'three';
import { globals } from '../globals';
import { state } from '../state';
import { playSound } from '../audio/AudioSys';
import { BEDROCK_Y, BlockType, MAX_TERRAIN_Y, clampCoordToWorldBounds } from '../environment/VoxelBlocks';
import { STEP_UP_MAX } from '../environment/WorldCollision';
import { activeStoneBarricades } from './ZombieProjectiles';
import { createPlayerModel } from './PlayerModelFactory';

export const PLAYER_RADIUS = 0.42;
export const PLAYER_STAND_HEIGHT = 1.9;
export const PLAYER_STAND_EYE = 1.75;
export const PLAYER_CROUCH_HEIGHT = 1.3;
export const PLAYER_CROUCH_EYE = 1.15;
export const PLAYER_SLIDE_HEIGHT = 1.0;
export const PLAYER_SLIDE_EYE = 0.88;

let localBodyAnimTime = 0;

export function initLocalPlayerBody(): void {
    if (!globals.scene) return;
    if (globals.localPlayerBody) {
        globals.scene.remove(globals.localPlayerBody.root);
        globals.localPlayerBody = null;
    }

    const body = createPlayerModel('local', 'OPERATIVE', false);
    body.root.userData.isLocalPlayer = true;
    body.pivots.head.visible = false;
    body.pivots.leftArm.visible = false;
    body.pivots.rightArm.visible = false;
    body.healthBarGroup.visible = false;
    body.nameTextSprite.visible = false;
    if (body.weaponMesh) body.weaponMesh.visible = false;

    for (const child of body.pivots.body.children) {
        if (child !== body.pivots.leftLeg && child !== body.pivots.rightLeg) {
            child.visible = false;
        }
    }

    globals.scene.add(body.root);
    globals.localPlayerBody = body;
}

export function syncLocalPlayerBody(
    x: number,
    feetY: number,
    z: number,
    yaw: number,
    isMoving: boolean,
    isRunning: boolean,
    isSliding: boolean,
    isCrouching: boolean,
    delta: number
): void {
    const body = globals.localPlayerBody;
    if (!body) return;

    body.root.position.set(x, feetY, z);
    body.root.rotation.y = yaw + Math.PI;

    const crouchDrop = isSliding ? -0.34 : isCrouching ? -0.2 : 0;
    body.pivots.body.position.y = 0.95 + crouchDrop;

    if (isSliding) {
        body.pivots.leftLeg.rotation.x = -0.95;
        body.pivots.rightLeg.rotation.x = -0.35;
        return;
    }

    if (isMoving && state.player.grounded) {
        const rate = isRunning ? 13.5 : 9.0;
        const stride = isRunning ? 0.72 : 0.52;
        localBodyAnimTime += delta * rate;
        body.pivots.leftLeg.rotation.x = Math.sin(localBodyAnimTime) * stride;
        body.pivots.rightLeg.rotation.x = -Math.sin(localBodyAnimTime) * stride;
    } else if (!state.player.grounded) {
        body.pivots.leftLeg.rotation.x = THREE.MathUtils.lerp(body.pivots.leftLeg.rotation.x, 0.25, delta * 10);
        body.pivots.rightLeg.rotation.x = THREE.MathUtils.lerp(body.pivots.rightLeg.rotation.x, -0.2, delta * 10);
    } else {
        body.pivots.leftLeg.rotation.x = THREE.MathUtils.lerp(body.pivots.leftLeg.rotation.x, 0, delta * 10);
        body.pivots.rightLeg.rotation.x = THREE.MathUtils.lerp(body.pivots.rightLeg.rotation.x, 0, delta * 10);
    }
}

export function getPlayerFeetY(): number {
    if (typeof state.player.feetY === 'number' && !Number.isNaN(state.player.feetY)) {
        return state.player.feetY;
    }
    return globals.yawObj ? globals.yawObj.position.y - PLAYER_STAND_EYE : 0;
}

export function getPlayerFeetPos(): THREE.Vector3 {
    const x = globals.yawObj ? globals.yawObj.position.x : 0;
    const z = globals.yawObj ? globals.yawObj.position.z : 0;
    return new THREE.Vector3(x, getPlayerFeetY(), z);
}

export function getPlayerCenterPos(): THREE.Vector3 {
    const x = globals.yawObj ? globals.yawObj.position.x : 0;
    const z = globals.yawObj ? globals.yawObj.position.z : 0;
    const h = state.player.bodyHeight || PLAYER_STAND_HEIGHT;
    return new THREE.Vector3(x, getPlayerFeetY() + h * 0.55, z);
}

export function getPlayerHitboxBox3(padRadius = 0): THREE.Box3 {
    const x = globals.yawObj ? globals.yawObj.position.x : 0;
    const z = globals.yawObj ? globals.yawObj.position.z : 0;
    const r = (state.player.radius || PLAYER_RADIUS) + padRadius;
    const minY = getPlayerFeetY();
    const maxY = minY + (state.player.bodyHeight || PLAYER_STAND_HEIGHT);
    return new THREE.Box3(
        new THREE.Vector3(x - r, minY, z - r),
        new THREE.Vector3(x + r, maxY, z + r)
    );
}

export function resetPlayerPhysicsAt(x: number, feetY: number, z: number): void {
    state.player.feetY = feetY;
    state.player.bodyHeight = PLAYER_STAND_HEIGHT;
    state.player.eyeHeight = PLAYER_STAND_EYE;
    state.player.radius = PLAYER_RADIUS;
    state.player.grounded = true;
    state.player.sliding = false;
    state.player.slideTime = 0;
    state.player.slideLock = false;
    state.player.velocity.set(0, 0, 0);

    if (globals.yawObj) {
        globals.yawObj.position.set(x, feetY + PLAYER_STAND_EYE, z);
    }
    syncLocalPlayerBody(x, feetY, z, globals.yawObj ? globals.yawObj.rotation.y : 0, false, false, false, false, 0.016);
}

function getCombinedSurfaceHeightAt(x: number, z: number, currentFeetY: number, radius: number, stepUpMax: number): number {
    let surf = globals.chunkWorld
        ? globals.chunkWorld.getSurfaceHeightAt(x, z, currentFeetY, radius, stepUpMax)
        : 0;

    const minYBound = currentFeetY + stepUpMax;
    for (let i = 0; i < activeStoneBarricades.length; i++) {
        const bar = activeStoneBarricades[i];
        for (let j = 0; j < bar.colliders.length; j++) {
            const c = bar.colliders[j];
            if (x + radius > c.min.x && x - radius < c.max.x && z + radius > c.min.z && z - radius < c.max.z) {
                if (c.max.y <= minYBound && c.max.y > surf) {
                    surf = c.max.y;
                }
            }
        }
    }
    return surf;
}

function resolveBarricadeHorizontal(pos: { x: number; z: number }, radius: number, feetY: number, bodyHeight: number, stepUpMax: number): void {
    const bodyTop = feetY + bodyHeight;
    for (let i = 0; i < activeStoneBarricades.length; i++) {
        const bar = activeStoneBarricades[i];
        for (let j = 0; j < bar.colliders.length; j++) {
            const c = bar.colliders[j];
            if (c.max.y <= feetY + stepUpMax + 1e-4 || c.min.y >= bodyTop - 1e-4) continue;
            const cx = Math.max(c.min.x, Math.min(pos.x, c.max.x));
            const cz = Math.max(c.min.z, Math.min(pos.z, c.max.z));
            const dx = pos.x - cx;
            const dz = pos.z - cz;
            const distSq = dx * dx + dz * dz;
            if (distSq < radius * radius) {
                if (distSq > 1e-6) {
                    const dist = Math.sqrt(distSq);
                    const push = radius - dist;
                    pos.x += (dx / dist) * push;
                    pos.z += (dz / dist) * push;
                } else {
                    const pL = Math.abs(pos.x - c.min.x);
                    const pR = Math.abs(c.max.x - pos.x);
                    const pB = Math.abs(pos.z - c.min.z);
                    const pF = Math.abs(c.max.z - pos.z);
                    const m = Math.min(pL, pR, pB, pF);
                    if (m === pL) pos.x = c.min.x - radius;
                    else if (m === pR) pos.x = c.max.x + radius;
                    else if (m === pB) pos.z = c.min.z - radius;
                    else pos.z = c.max.z + radius;
                }
            }
        }
    }
}

export function updatePlayerPhysics(
    delta: number,
    isRunning: boolean,
    isCrouching: boolean,
    inputDir: THREE.Vector3,
    speedMultiplier: number
): void {
    if (!globals.yawObj) return;

    const posXZ = { x: globals.yawObj.position.x, z: globals.yawObj.position.z };
    let feetY = getPlayerFeetY();
    const radius = state.player.radius || PLAYER_RADIUS;

    let desiredBodyHeight = state.player.sliding
        ? PLAYER_SLIDE_HEIGHT
        : isCrouching
            ? PLAYER_CROUCH_HEIGHT
            : PLAYER_STAND_HEIGHT;
    let desiredEyeHeight = state.player.sliding
        ? PLAYER_SLIDE_EYE
        : isCrouching
            ? PLAYER_CROUCH_EYE
            : PLAYER_STAND_EYE;

    if (globals.chunkWorld && desiredBodyHeight > state.player.bodyHeight) {
        if (!globals.chunkWorld.hasHeadroomAt(posXZ.x, posXZ.z, feetY, desiredBodyHeight, radius)) {
            if (
                desiredBodyHeight > PLAYER_CROUCH_HEIGHT &&
                globals.chunkWorld.hasHeadroomAt(posXZ.x, posXZ.z, feetY, PLAYER_CROUCH_HEIGHT, radius)
            ) {
                desiredBodyHeight = PLAYER_CROUCH_HEIGHT;
                desiredEyeHeight = PLAYER_CROUCH_EYE;
            } else {
                desiredBodyHeight = state.player.bodyHeight;
                desiredEyeHeight = state.player.sliding ? PLAYER_SLIDE_EYE : PLAYER_CROUCH_EYE;
            }
        }
    }

    state.player.bodyHeight = desiredBodyHeight;
    state.player.eyeHeight = THREE.MathUtils.lerp(state.player.eyeHeight, desiredEyeHeight, Math.min(1, delta * 16));

    if ((state.player.dashTimer || 0) > 0) {
        state.player.dashTimer = Math.max(0, state.player.dashTimer - delta);
    }

    const eHeld = !!state.keys['e'];
    const spaceHeld = !!state.keys[' '];
    const shiftHeld = !!state.keys['shift'];

    if (eHeld && spaceHeld) {
        state.player.jumpCharge = (state.player.jumpCharge || 0) + delta * 1.25;
    } else if (!spaceHeld && (state.player.jumpCharge || 0) > 0) {
        state.player.velocity.y = computeSuperJumpVelocity(state.player.jumpCharge);
        state.player.grounded = false;
        if (state.player.sliding) {
            state.player.sliding = false;
            state.player.slideLock = true;
        }
        state.player.jumpCharge = 0;
        playSound('jump');
    }

    if (eHeld && shiftHeld) {
        state.player.dashCharge = (state.player.dashCharge || 0) + delta * 1.25;
    } else if (!shiftHeld && (state.player.dashCharge || 0) > 0) {
        const dashSpeed = computeSuperDashSpeed(state.player.dashCharge);
        const dir = computeCrosshairDirection(globals.yawObj.rotation.y, globals.pitchObj ? globals.pitchObj.rotation.x : 0);
        state.player.velocity.x = dir.x * dashSpeed;
        state.player.velocity.z = dir.z * dashSpeed;
        state.player.velocity.y = dir.y >= -0.05 ? Math.max(4.0, dir.y * dashSpeed) : dir.y * dashSpeed;
        state.player.grounded = false;
        state.player.dashTimer = 0.35;
        if (state.player.sliding) {
            state.player.sliding = false;
            state.player.slideLock = true;
        }
        state.player.dashCharge = 0;
        playSound('jump');
    }

    updateChargeHudDOM();

    const preSurfaceY = getCombinedSurfaceHeightAt(posXZ.x, posXZ.z, feetY, radius, state.player.grounded ? STEP_UP_MAX : 0.08);
    const wasGrounded = feetY <= preSurfaceY + 0.06 && state.player.velocity.y <= 0.1;

    if ((state.player.dashTimer || 0) <= 0) {
        if (wasGrounded) {
            if (inputDir.z !== 0 || inputDir.x !== 0) {
                const worldDir = inputDir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), globals.yawObj.rotation.y);
                state.player.velocity.x = THREE.MathUtils.lerp(state.player.velocity.x, worldDir.x * speedMultiplier, delta * 15);
                state.player.velocity.z = THREE.MathUtils.lerp(state.player.velocity.z, worldDir.z * speedMultiplier, delta * 15);
            } else {
                state.player.velocity.x = THREE.MathUtils.lerp(state.player.velocity.x, 0, delta * 15);
                state.player.velocity.z = THREE.MathUtils.lerp(state.player.velocity.z, 0, delta * 15);
            }
        } else {
            if (inputDir.z !== 0 || inputDir.x !== 0) {
                const worldDir = inputDir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), globals.yawObj.rotation.y);
                const currentHorizSpeed = Math.hypot(state.player.velocity.x, state.player.velocity.z);
                const targetSpeed = Math.max(currentHorizSpeed, speedMultiplier);
                state.player.velocity.x = THREE.MathUtils.lerp(state.player.velocity.x, worldDir.x * targetSpeed, delta * 3.0);
                state.player.velocity.z = THREE.MathUtils.lerp(state.player.velocity.z, worldDir.z * targetSpeed, delta * 3.0);
            } else {
                const airDrag = Math.exp(-0.1 * delta);
                state.player.velocity.x *= airDrag;
                state.player.velocity.z *= airDrag;
            }
        }
    }

    if (state.keys[' '] && !eHeld && (state.player.jumpCharge || 0) === 0 && wasGrounded) {
        if (state.player.sliding) {
            state.player.sliding = false;
            state.player.slideLock = true;
        }
        state.player.velocity.y = 15;
        state.player.grounded = false;
        playSound('jump');
    }

    const totalHorizMove = Math.hypot(state.player.velocity.x, state.player.velocity.z) * delta;
    const totalVertMove = Math.abs(state.player.velocity.y * delta);
    const totalDisp = Math.max(totalHorizMove, totalVertMove);
    const substeps = Math.max(1, Math.min(120, Math.ceil(totalDisp / 0.2)));
    const subDt = delta / substeps;

    let grounded = wasGrounded;

    for (let s = 0; s < substeps; s++) {
        const prevSubX = posXZ.x;
        const prevSubZ = posXZ.z;
        posXZ.x += state.player.velocity.x * subDt;
        posXZ.z += state.player.velocity.z * subDt;

        const canStepUp = (grounded || state.player.sliding) && state.player.velocity.y <= 0.1;
        const stepAllow = canStepUp ? STEP_UP_MAX : 0.08;
        if (globals.chunkWorld) {
            globals.chunkWorld.resolveHorizontalCollision(
                posXZ,
                radius,
                feetY,
                state.player.bodyHeight,
                stepAllow
            );
        }
        resolveBarricadeHorizontal(posXZ, radius, feetY, state.player.bodyHeight, stepAllow);

        if (canStepUp) {
            const stepSurfY = getCombinedSurfaceHeightAt(posXZ.x, posXZ.z, feetY, radius, STEP_UP_MAX);
            if (stepSurfY > feetY && stepSurfY <= feetY + STEP_UP_MAX) {
                const hasHead = !globals.chunkWorld || globals.chunkWorld.hasHeadroomAt(posXZ.x, posXZ.z, stepSurfY, state.player.bodyHeight, radius);
                if (hasHead) {
                    feetY = stepSurfY;
                    state.player.velocity.y = 0;
                    grounded = true;
                } else {
                    posXZ.x = prevSubX;
                    posXZ.z = prevSubZ;
                    if (globals.chunkWorld) {
                        globals.chunkWorld.resolveHorizontalCollision(posXZ, radius, feetY, state.player.bodyHeight, 0.08);
                    }
                    resolveBarricadeHorizontal(posXZ, radius, feetY, state.player.bodyHeight, 0.08);
                }
            }
        }

        state.player.velocity.y = Math.max(-45, state.player.velocity.y - 40 * subDt);
        let nextFeetY = feetY + state.player.velocity.y * subDt;

        if (state.player.velocity.y > 0 && globals.chunkWorld) {
            const ceilY = globals.chunkWorld.getCeilingHeightAt(posXZ.x, posXZ.z, feetY, radius);
            if (nextFeetY + state.player.bodyHeight > ceilY) {
                nextFeetY = Math.max(feetY, ceilY - state.player.bodyHeight);
                state.player.velocity.y = 0;
            }
        }

        const groundStepAllow = state.player.velocity.y > 0.1 ? 0.08 : ((grounded || state.player.sliding) ? STEP_UP_MAX : 0.08);
        const surfY = getCombinedSurfaceHeightAt(posXZ.x, posXZ.z, feetY, radius, groundStepAllow);

        if (nextFeetY <= surfY && state.player.velocity.y <= 0) {
            nextFeetY = surfY;
            state.player.velocity.y = 0;
            grounded = true;
        } else {
            grounded = nextFeetY <= surfY + 0.06 && state.player.velocity.y <= 0.1;
        }

        const bedrockFloor = BEDROCK_Y + 1;
        if (nextFeetY < bedrockFloor) {
            nextFeetY = bedrockFloor;
            if (state.player.velocity.y < 0) state.player.velocity.y = 0;
            grounded = true;
        }

        feetY = nextFeetY;
    }

    if (globals.chunkWorld) {
        const bx = Math.floor(posXZ.x);
        const bz = Math.floor(posXZ.z);
        const feetVoxelY = Math.floor(feetY + 0.25);
        const headVoxelY = Math.floor(feetY + state.player.bodyHeight - 0.15);
        if (
            globals.chunkWorld.getBlock(bx, feetVoxelY, bz) !== BlockType.AIR ||
            globals.chunkWorld.getBlock(bx, headVoxelY, bz) !== BlockType.AIR
        ) {
            for (let y = Math.max(BEDROCK_Y + 1, feetVoxelY); y <= MAX_TERRAIN_Y + 4; y++) {
                if (
                    globals.chunkWorld.getBlock(bx, y, bz) === BlockType.AIR &&
                    globals.chunkWorld.getBlock(bx, y + 1, bz) === BlockType.AIR
                ) {
                    feetY = y;
                    if (state.player.velocity.y < 0) state.player.velocity.y = 0;
                    grounded = true;
                    break;
                }
            }
        }
    }

    posXZ.x = clampCoordToWorldBounds(posXZ.x, radius + 0.1);
    posXZ.z = clampCoordToWorldBounds(posXZ.z, radius + 0.1);

    state.player.feetY = feetY;
    state.player.grounded = grounded;
    globals.yawObj.position.set(posXZ.x, feetY + state.player.eyeHeight, posXZ.z);

    const horizSpeed = Math.hypot(state.player.velocity.x, state.player.velocity.z);
    syncLocalPlayerBody(
        posXZ.x,
        feetY,
        posXZ.z,
        globals.yawObj.rotation.y,
        horizSpeed > 0.4,
        isRunning,
        state.player.sliding,
        isCrouching,
        delta
    );
}

export function computeVerticalGap(aMinY: number, aMaxY: number, bMinY: number, bMaxY: number): number {
    return Math.max(0, aMinY - bMaxY, bMinY - aMaxY);
}

export function canMeleeReachVertical(
    pMinY: number,
    pMaxY: number,
    zMinY: number,
    zMaxY: number,
    maxVerticalGap = 0.45
): boolean {
    return computeVerticalGap(pMinY, pMaxY, zMinY, zMaxY) <= maxVerticalGap;
}

export function canZombieMeleeHitPlayer(
    z: { mesh: THREE.Object3D; radius?: number; height?: number },
    extraReach = 1.5,
    maxVerticalGap = 0.45
): boolean {
    if (!globals.yawObj || !z?.mesh) return false;

    const px = globals.yawObj.position.x;
    const pz = globals.yawObj.position.z;
    const horizDist = Math.hypot(px - z.mesh.position.x, pz - z.mesh.position.z);
    const maxHoriz = (z.radius || 0.6) + extraReach;
    if (horizDist >= maxHoriz) return false;

    const pMinY = getPlayerFeetY();
    const pMaxY = pMinY + (state.player.bodyHeight || PLAYER_STAND_HEIGHT);
    const zMinY = z.mesh.position.y;
    const zMaxY = zMinY + (z.height || 2.0);

    if (!canMeleeReachVertical(pMinY, pMaxY, zMinY, zMaxY, maxVerticalGap)) {
        return false;
    }

    if (globals.chunkWorld && (Math.abs(pMinY - zMinY) > 0.35 || horizDist > 1.0)) {
        const zChest = new THREE.Vector3(z.mesh.position.x, zMinY + (z.height || 2.0) * 0.55, z.mesh.position.z);
        const pCenter = getPlayerCenterPos();
        const toPlayer = new THREE.Vector3().subVectors(pCenter, zChest);
        const dist3D = toPlayer.length();
        if (dist3D > 0.25) {
            toPlayer.divideScalar(dist3D);
            const hit = globals.chunkWorld.raycastWorld(zChest, toPlayer, dist3D - 0.15, globals.environmentMeshes);
            if (hit) return false;
        }
    }

    return true;
}

export function isExplosionThreatToPlayer(
    origin: THREE.Vector3,
    maxRadius: number
): { hit: boolean; dist: number } {
    if (!globals.yawObj) return { hit: false, dist: Infinity };
    const pBox = getPlayerHitboxBox3();
    const boxDist = pBox.distanceToPoint(origin);
    if (boxDist > maxRadius) return { hit: false, dist: boxDist };

    const pCenter = getPlayerCenterPos();
    if (globals.chunkWorld) {
        const toPlayer = new THREE.Vector3().subVectors(pCenter, origin);
        const centerDist = toPlayer.length();
        if (centerDist > 0.4) {
            toPlayer.divideScalar(centerDist);
            const hit = globals.chunkWorld.raycastWorld(origin, toPlayer, centerDist - 0.25, globals.environmentMeshes);
            if (hit && Math.abs(origin.y - pCenter.y) > 1.35) {
                return { hit: false, dist: boxDist };
            }
        }
    }
    return { hit: true, dist: boxDist };
}

export function computeSuperJumpVelocity(chargeSeconds: number): number {
    return 15 + Math.max(0, chargeSeconds) * 28;
}

export function computeSuperDashSpeed(chargeSeconds: number): number {
    return 24 + Math.max(0, chargeSeconds) * 42;
}

export function computeCrosshairDirection(
    yawRad: number,
    pitchRad: number
): { x: number; y: number; z: number } {
    const cosPitch = Math.cos(pitchRad);
    return {
        x: -Math.sin(yawRad) * cosPitch,
        y: Math.sin(pitchRad),
        z: -Math.cos(yawRad) * cosPitch
    };
}

function updateChargeHudDOM(): void {
    const el = document.getElementById('hudChargeIndicator');
    if (!el) return;
    const jCharge = state.player.jumpCharge || 0;
    const dCharge = state.player.dashCharge || 0;
    if (jCharge <= 0 && dCharge <= 0) {
        el.style.display = 'none';
        return;
    }
    el.style.display = 'flex';
    const parts: string[] = [];
    if (jCharge > 0) parts.push(`SUPER JUMP ${jCharge.toFixed(1)}s`);
    if (dCharge > 0) parts.push(`SUPER DASH ${dCharge.toFixed(1)}s`);
    el.innerText = parts.join('  |  ');
}
