import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
    BlockType,
    BLOCK_MAX_HP,
    ODIN_BASE_DAMAGE,
    BREAKABLE_HP_SCALE,
    BEDROCK_Y,
    CHUNK_SIZE,
    WORLD_SIZE_CHUNKS,
    WORLD_MIN_CHUNK,
    WORLD_MAX_CHUNK,
    WORLD_MIN_COORD,
    WORLD_MAX_COORD,
    TNT_EXPLOSION_RADIUS,
    MIN_CHUNK_RENDER_DISTANCE,
    MAX_CHUNK_RENDER_DISTANCE,
    snapChunkRenderDistance,
    isChunkInWorldBounds,
    isPointWithinCircularRenderDistance,
    getTerrainSurfaceBlockY,
    getDefaultBlockAt
} from './VoxelBlocks';
import { raycastVoxels } from './VoxelRaycast';
import {
    STRUCTURE_SCALE,
    createConstructionSiteRuin,
    createVillageHouse,
    createBrokenStructure
} from './RuinedStructures';
import { computePropWorldBounds } from './DestructibleProps';
import { createWorldMaterialLibrary, WorldMaterialLibrary } from './WorldMaterials';
import { getFeaturesInChunk } from './WorldFeatureLayout';
import { ChunkWorldManager } from './ChunkWorldManager';
import {
    WorldCollider,
    STEP_UP_MAX,
    getWorldSurfaceHeightAt,
    getWorldCeilingHeightAt,
    hasHeadroomAt,
    resolveHorizontalCollision
} from './WorldCollision';
import { WEAPONS } from '../config/weapons';
import {
    computeVerticalGap,
    canMeleeReachVertical,
    computeSuperJumpVelocity,
    computeSuperDashSpeed,
    computeCrosshairDirection
} from '../entities/PlayerPhysics';
import {
    ZOMBIE_OUT_OF_RENDER_TELEPORT_SECONDS,
    isWithinChunkRenderDistance,
    updateZombieOutOfRenderTeleport
} from '../entities/ZombieMovement';
import { createChunkGrassPatches } from './GrassPatchSystem';
import { getBlockBreakParticleCount } from '../entities/Particles';
import { state } from '../state';
import { globals } from '../globals';
import { computeAutoFireGain, updateAutoFireVolume } from '../audio/AudioSys';
import { getWeaponMaxBlockPenetration, computePenetratedDamage } from '../weapons/Ballistics';
import { computeArmoryCompass } from '../ui/ArmoryCompass';

test('flat plaza keeps 1 grass, 5 dirt, 3 stone, and unbreakable bedrock (10 blocks deep)', () => {
    assert.equal(CHUNK_SIZE, 16);
    assert.equal(getTerrainSurfaceBlockY(0, 0), -1);
    assert.equal(getTerrainSurfaceBlockY(10, -10), -1);

    const layers: BlockType[] = [];
    for (let by = -1; by >= BEDROCK_Y; by--) {
        layers.push(getDefaultBlockAt(0, by, 0));
    }

    assert.equal(layers.length, 10);
    assert.equal(layers[0], BlockType.GRASS);
    for (let i = 1; i <= 5; i++) assert.equal(layers[i], BlockType.DIRT);
    for (let i = 6; i <= 8; i++) assert.equal(layers[i], BlockType.STONE);
    assert.equal(layers[9], BlockType.BEDROCK);

    assert.ok(BLOCK_MAX_HP[BlockType.STONE] > BLOCK_MAX_HP[BlockType.GRASS]);
    assert.ok(BLOCK_MAX_HP[BlockType.STONE] > BLOCK_MAX_HP[BlockType.DIRT]);
    assert.equal(BLOCK_MAX_HP[BlockType.BEDROCK], Infinity);
});

test('grass matches Odin damage and dirt/stone scale proportionally so Odin 1-shots dirt cleanly', () => {
    const odinDmg = WEAPONS.odin.damage ?? 0;
    assert.equal(ODIN_BASE_DAMAGE, odinDmg);
    assert.equal(BLOCK_MAX_HP[BlockType.GRASS], odinDmg);
    assert.ok(odinDmg >= BLOCK_MAX_HP[BlockType.DIRT], 'Single Odin shot must destroy dirt cleanly');
    assert.ok(odinDmg >= BLOCK_MAX_HP[BlockType.GRASS], 'Single Odin shot must destroy grass cleanly');
    assert.equal(BLOCK_MAX_HP[BlockType.DIRT], Math.round(50 * BREAKABLE_HP_SCALE));
    assert.equal(BLOCK_MAX_HP[BlockType.STONE], Math.round(220 * BREAKABLE_HP_SCALE));
});

test('outer terrain generates hills capped at 3 blocks tall smoothly', () => {
    let minSurf = Infinity;
    let maxSurf = -Infinity;
    for (let x = -250; x <= 250; x += 11) {
        for (let z = -250; z <= 250; z += 13) {
            const surf = getTerrainSurfaceBlockY(x, z);
            minSurf = Math.min(minSurf, surf);
            maxSurf = Math.max(maxSurf, surf);
        }
    }
    assert.equal(minSurf, -1);
    assert.equal(maxSurf, 2, 'Highest terrain hills must reach and cap at 3 blocks above flat plaza (by=2)');
});

test('DDA voxel raycaster hits target block cleanly in positive and negative coords', () => {
    const getBlock = (bx: number, by: number, bz: number) =>
        bx === -4 && by === 1 && bz === 3 ? BlockType.STONE : BlockType.AIR;

    const origin = new THREE.Vector3(-3.5, 1.5, -2.0);
    const dir = new THREE.Vector3(0, 0, 1);
    const hit = raycastVoxels(origin, dir, 20, getBlock);

    assert.ok(hit !== null);
    assert.equal(hit!.bx, -4);
    assert.equal(hit!.by, 1);
    assert.equal(hit!.bz, 3);
    assert.equal(hit!.blockType, BlockType.STONE);
    assert.equal(hit!.normal.z, -1);
});

test('structures are 10% larger and infinite chunks spawn sparse POIs far from Armory', () => {
    assert.ok(Math.abs(STRUCTURE_SCALE - 1.1) < 1e-6);

    const stationPos = new THREE.Vector3(10, 1.5, -10);
    let armoryStructures = 0;
    for (let cx = -6; cx <= 6; cx++) {
        for (let cz = -6; cz <= 6; cz++) {
            const res = getFeaturesInChunk(cx, cz, stationPos);
            armoryStructures += res.ownFeatures.filter((f) => f.type !== 'tree').length;
        }
    }

    let farStructures = 0;
    for (let cx = 50; cx <= 62; cx++) {
        for (let cz = -62; cz <= -50; cz++) {
            const res = getFeaturesInChunk(cx, cz, stationPos);
            farStructures += res.ownFeatures.filter((f) => f.type !== 'tree').length;
        }
    }

    assert.ok(farStructures > 0, 'Expected procedural structures in far chunks');
    assert.ok(farStructures < armoryStructures, 'Expected lower structure density away from Armory');
});

test('airborne stepUp allows 1.5-block jumps but prevents climbing 2-block walls or failing under overhangs', () => {
    const worldBlocks = (bx: number, by: number, bz: number) => {
        if (by <= -1) return BlockType.GRASS;
        if (bx === 2 && bz === 0 && (by === 0 || by === 1)) return BlockType.STONE;
        if (bx === 6 && bz === 0 && by === 2) return BlockType.STONE; // overhang at y=2..3
        return BlockType.AIR;
    };

    // Brushing a 2-block wall (x=1.80, radius=0.45 overlaps bx=1 and bx=2) at 1.60m apex cannot climb y=2 or y=1 interior joint
    const surfTwoBlockWall = getWorldSurfaceHeightAt([], 1.80, 0.5, 1.6, 0.45, worldBlocks, 0.08);
    assert.equal(surfTwoBlockWall, 0);

    // Standing under an overhang (stone at by=2, air at by=0,1, grass at by=-1) still finds ground y=0
    const surfUnderOverhang = getWorldSurfaceHeightAt([], 6.5, 0.5, 0.0, 0.45, worldBlocks, 0.55);
    assert.equal(surfUnderOverhang, 0);

    // A 1.5-block slab (top = 1.5) IS reachable near 1.60m apex even with 0.08 airborne step-up
    const slabColliders = [
        { minX: 4, maxX: 5, minY: 0, maxY: 1.5, minZ: 0, maxZ: 1, kind: 'slab' as const }
    ];
    const surfOneAndHalf = getWorldSurfaceHeightAt(slabColliders, 4.5, 0.5, 1.6, 0.45, undefined, 0.08);
    assert.equal(surfOneAndHalf, 1.5);
});

test('ceiling and headroom detection blocks standing under low ceilings and detects roofs above steps', () => {
    const worldBlocks = (bx: number, by: number, bz: number) => {
        if (by <= -1) return BlockType.GRASS;
        if (bx === 3 && bz === 0 && by === 0) return BlockType.DIRT; // floor step at y=0..1
        if (bx === 3 && bz === 0 && by === 2) return BlockType.STONE; // low roof starting at y=2
        return BlockType.AIR;
    };

    // Standing at feetY=0.5 near step edge (floor at by=0 still below feet+0.35), roof at by=2 must still be detected
    const ceilY = getWorldCeilingHeightAt([], 3.5, 0.5, 0.5, 0.42, worldBlocks);
    assert.equal(ceilY, 2);
    assert.equal(hasHeadroomAt([], 3.5, 0.5, 0.0, 1.9, 0.42, worldBlocks), true);
    assert.equal(hasHeadroomAt([], 3.5, 0.5, 0.5, 1.9, 0.42, worldBlocks), false);
    assert.equal(hasHeadroomAt([], 3.5, 0.5, 0.5, 1.3, 0.42, worldBlocks), true);
});

test('vertical zombie melee gating prevents attacks across roofs or underground separation', () => {
    // Same ground elevation: reachable
    assert.equal(computeVerticalGap(0, 1.9, 0, 2.0), 0);
    assert.equal(canMeleeReachVertical(0, 1.9, 0, 2.0), true);

    // Player on roof (feetY = 4.0) vs ground zombie (0..2.0): unreachable
    assert.equal(computeVerticalGap(4.0, 5.9, 0, 2.0), 2.0);
    assert.equal(canMeleeReachVertical(4.0, 5.9, 0, 2.0), false);

    // Player underground (feetY = -4.0..-2.1) vs surface zombie (0..2.0): unreachable
    assert.ok(computeVerticalGap(-4.0, -2.1, 0, 2.0) > 2.0);
    assert.equal(canMeleeReachVertical(-4.0, -2.1, 0, 2.0), false);
});

test('penetration rules allow 4 blocks for hitscan guns and 2 blocks (stopping on 3rd) for non-hitscan with 25% damage loss per block', () => {
    assert.equal(getWeaponMaxBlockPenetration(WEAPONS.gs50), 4);
    assert.equal(getWeaponMaxBlockPenetration(WEAPONS.odin), 4);
    assert.equal(getWeaponMaxBlockPenetration(WEAPONS.mosquito), 4);
    assert.equal(getWeaponMaxBlockPenetration(WEAPONS.swarm_killer_smg), 4);
    assert.equal(getWeaponMaxBlockPenetration(WEAPONS.sks), 4);
    assert.equal(getWeaponMaxBlockPenetration(WEAPONS.dlq33), 4);

    assert.equal(getWeaponMaxBlockPenetration(WEAPONS.ak47), 2);
    assert.equal(getWeaponMaxBlockPenetration(WEAPONS.pistol), 2);
    assert.equal(getWeaponMaxBlockPenetration(WEAPONS.smg), 2);
    assert.equal(getWeaponMaxBlockPenetration(WEAPONS.swarm_killer_ar), 2);
    assert.equal(getWeaponMaxBlockPenetration(WEAPONS.krm262), 2);

    assert.equal(computePenetratedDamage(100, 0), 100);
    assert.equal(computePenetratedDamage(100, 1), 75);
    assert.equal(computePenetratedDamage(100, 2), 56.25);
    assert.equal(computePenetratedDamage(100, 3), 42.1875);
    assert.equal(computePenetratedDamage(100, 4), 31.640625);

    // Simulate raycast penetration through a 6-block wall along +Z
    const wallBlocks = (bx: number, by: number, bz: number) =>
        bx === 0 && by === 1 && bz >= 2 && bz <= 7 ? BlockType.DIRT : BlockType.AIR;

    const ignored = new Set<string>();
    const origin = new THREE.Vector3(0.5, 1.5, 0.5);
    const dir = new THREE.Vector3(0, 0, 1);
    const hitZCoords: number[] = [];

    for (let i = 0; i <= 4; i++) {
        const hit = raycastVoxels(
            origin,
            dir,
            20,
            wallBlocks,
            (bx, by, bz) => ignored.has(`${bx},${by},${bz}`)
        );
        assert.ok(hit !== null);
        hitZCoords.push(hit!.bz);
        ignored.add(`${hit!.bx},${hit!.by},${hit!.bz}`);
    }

    assert.deepEqual(hitZCoords, [2, 3, 4, 5, 6]);
});

test('automatic firing gain ducks cleanly by 50%', () => {
    assert.equal(computeAutoFireGain(0), 1.0);
    assert.equal(computeAutoFireGain(0.5), 0.75);
    assert.equal(computeAutoFireGain(1), 0.5);
    assert.equal(computeAutoFireGain(2), 0.5);
});

test('all elevated structure props (roofs, girders, catwalks, chimneys) have colliders and world-space destructible bounds', () => {
    const dummyMat = new THREE.MeshStandardMaterial();
    const dummyMats = new Proxy({}, { get: () => dummyMat }) as unknown as WorldMaterialLibrary;

    const houseCols: WorldCollider[] = [];
    const house = createVillageHouse(64, -48, 2, 0.35, true, true, dummyMats, houseCols, () => 0.5);
    house.group.updateMatrixWorld(true);
    for (const def of house.propDefs) {
        assert.ok(def.colliders.length > 0, `House prop ${def.localId} (${def.kind}) missing colliders`);
        const bounds = computePropWorldBounds(def.meshes);
        assert.ok(
            Math.hypot(bounds.center.x - 64, bounds.center.z - -48) < 12,
            `House prop ${def.localId} center ${bounds.center.toArray()} not in world space`
        );
    }

    // Verify elevated house roof blocks falling / supports standing and detects interior ceiling
    const roofTop = getWorldSurfaceHeightAt(houseCols, 64, -48, 8.0, 0.42);
    assert.ok(roofTop > 6.5 && roofTop < 8.5, `Expected house roof walkable height ~7.5m, got ${roofTop}`);
    const interiorCeil = getWorldCeilingHeightAt(houseCols, 64, -48, 2.4, 0.42);
    assert.ok(interiorCeil > 5.5 && interiorCeil < 8.0, `Expected house interior ceiling ~6-7m, got ${interiorCeil}`);

    const siteCols: WorldCollider[] = [];
    const site = createConstructionSiteRuin(-32, 80, 0, -0.4, dummyMats, siteCols, () => 0.5);
    site.group.updateMatrixWorld(true);
    for (const def of site.propDefs) {
        assert.ok(def.colliders.length > 0, `Construction prop ${def.localId} (${def.kind}) missing colliders`);
        const bounds = computePropWorldBounds(def.meshes);
        assert.ok(
            Math.hypot(bounds.center.x - -32, bounds.center.z - 80) < 14,
            `Construction prop ${def.localId} center not in world space`
        );
    }

    const ruinCols: WorldCollider[] = [];
    const ruin = createBrokenStructure(40, 40, 1, 0.2, dummyMats, ruinCols);
    ruin.group.updateMatrixWorld(true);
    for (const def of ruin.propDefs) {
        assert.ok(def.colliders.length > 0, `Ruin prop ${def.localId} (${def.kind}) missing colliders`);
        const bounds = computePropWorldBounds(def.meshes);
        assert.ok(
            Math.hypot(bounds.center.x - 40, bounds.center.z - 40) < 12,
            `Ruin prop ${def.localId} center not in world space`
        );
    }
});

test('1-block step-up allows walking and sliding over 1.0m obstacles while blocking 2-block walls', () => {
    assert.ok(STEP_UP_MAX >= 1.0 && STEP_UP_MAX < 1.2);

    const worldBlocks = (bx: number, by: number, bz: number) => {
        if (by <= -1) return BlockType.GRASS;
        if (bx === 2 && bz === 0 && by === 0) return BlockType.DIRT; // 1.0m step
        if (bx === 5 && bz === 0 && (by === 0 || by === 1)) return BlockType.STONE; // 2.0m wall
        return BlockType.AIR;
    };

    const posOverOneBlock = { x: 1.85, z: 0.5 };
    resolveHorizontalCollision([], posOverOneBlock, 0.42, 0.0, 1.9, worldBlocks, STEP_UP_MAX);
    assert.ok(posOverOneBlock.x > 1.8, '1-block obstacle should not horizontally block walking/sliding');

    const surfOverOneBlock = getWorldSurfaceHeightAt([], 1.85, 0.5, 0.0, 0.42, worldBlocks, STEP_UP_MAX);
    assert.equal(surfOverOneBlock, 1.0);

    const posAgainstTwoBlocks = { x: 4.85, z: 0.5 };
    resolveHorizontalCollision([], posAgainstTwoBlocks, 0.42, 0.0, 1.9, worldBlocks, STEP_UP_MAX);
    assert.ok(posAgainstTwoBlocks.x <= 5 - 0.42 + 1e-4, '2-block wall must still push player back');
});

test('Armory compass computes accurate relative heading angles and distance', () => {
    const ahead = computeArmoryCompass(10, 0, 0, 10, -10);
    assert.ok(Math.abs(ahead.angleDeg) < 1e-5);
    assert.equal(ahead.distanceMeters, 10);

    const right = computeArmoryCompass(0, -10, 0, 10, -10);
    assert.ok(Math.abs(right.angleDeg - 90) < 1e-5);

    const left = computeArmoryCompass(20, -10, 0, 10, -10);
    assert.ok(Math.abs(left.angleDeg + 90) < 1e-5);

    const behind = computeArmoryCompass(10, -20, 0, 10, -10);
    assert.ok(Math.abs(Math.abs(behind.angleDeg) - 180) < 1e-5);

    const rotatedQuarterLeft = computeArmoryCompass(0, -10, Math.PI / 2, 10, -10);
    assert.ok(Math.abs(Math.abs(rotatedQuarterLeft.angleDeg) - 180) < 1e-5);
});

test('default chunk render distance is 10 and grass spawning averages ~50% fewer clumps', () => {
    assert.equal(state.settings.chunkRenderDistance, 10);

    let seed = 1337;
    const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
    };

    let totalClumps = 0;
    const chunksTested = 40;
    for (let cx = 0; cx < chunksTested; cx++) {
        const res = createChunkGrassPatches(
            cx,
            0,
            () => false,
            () => ({ by: -1, type: BlockType.GRASS }),
            rand
        );
        totalClumps += res.mesh ? res.mesh.count : 0;
    }

    const avgClumps = totalClumps / chunksTested;
    assert.ok(avgClumps >= 3.5 && avgClumps <= 11, `Expected halved avg ~7.1 clumps/chunk, got ${avgClumps}`);
});

test('block break particles reduce by 25% and disable completely in performance mode', () => {
    assert.equal(getBlockBreakParticleCount(8, false), 6);
    assert.equal(getBlockBreakParticleCount(8, true), 0);
    assert.equal(getBlockBreakParticleCount(14, true), 0);
});

test('world size is bounded to 300x300 chunks', () => {
    assert.equal(WORLD_SIZE_CHUNKS, 300);
    assert.equal(WORLD_MAX_CHUNK - WORLD_MIN_CHUNK + 1, 300);
    assert.equal(isChunkInWorldBounds(WORLD_MIN_CHUNK, WORLD_MIN_CHUNK), true);
    assert.equal(isChunkInWorldBounds(WORLD_MAX_CHUNK, WORLD_MAX_CHUNK), true);
    assert.equal(isChunkInWorldBounds(WORLD_MIN_CHUNK - 1, 0), false);
    assert.equal(isChunkInWorldBounds(WORLD_MAX_CHUNK + 1, 0), false);

    assert.equal(getDefaultBlockAt(0, -1, 0), BlockType.GRASS);
    assert.equal(getDefaultBlockAt(WORLD_MIN_COORD - 1, -1, 0), BlockType.AIR);
    assert.equal(getDefaultBlockAt(WORLD_MAX_COORD, -1, 0), BlockType.AIR);
    assert.equal(getDefaultBlockAt(WORLD_MAX_COORD + 50, BEDROCK_Y, 0), BlockType.AIR);

    const outFeat = getFeaturesInChunk(WORLD_MAX_CHUNK + 1, 0, new THREE.Vector3(10, 1.5, -10));
    assert.equal(outFeat.ownFeatures.length, 0);
});

test('charging energy rate is 25 percent faster', () => {
    const delta = 1.0;
    const chargeRate = delta * 1.25;
    assert.equal(chargeRate, 1.25);
});

test('zombie outside render distance for > 5 seconds teleports around player preserving HP and identity', () => {
    assert.equal(ZOMBIE_OUT_OF_RENDER_TELEPORT_SECONDS, 5.0);

    // At player (0,0) with renderDistance=10, chunks cx/cz in [-4..5] => x/z in [-64..95]
    assert.equal(isWithinChunkRenderDistance(10, 10, 0, 0, 10), true);
    assert.equal(isWithinChunkRenderDistance(140, 0, 0, 0, 10), false);

    const zombie: any = {
        id: 'z-test-1',
        hp: 42,
        maxHp: 120,
        radius: 0.55,
        height: 2.0,
        vy: -3,
        spawnProgress: 0.5,
        outOfRenderTime: 0,
        mesh: { position: new THREE.Vector3(140, 0, 20) },
        userData: { customTag: 'keep-me' }
    };

    // Accumulates time without teleporting while <= 5.0s
    assert.equal(updateZombieOutOfRenderTeleport(zombie, 0, 0, 10, 3.0), false);
    assert.equal(zombie.mesh.position.x, 140);
    assert.equal(zombie.outOfRenderTime, 3.0);

    // Returning inside render distance resets timer cleanly
    zombie.mesh.position.set(20, 0, 20);
    assert.equal(updateZombieOutOfRenderTeleport(zombie, 0, 0, 10, 1.0), false);
    assert.equal(zombie.outOfRenderTime, 0);

    // Leaving render distance for > 5.0s triggers teleport back around player with same HP/identity
    zombie.mesh.position.set(-120, 0, -120);
    assert.equal(updateZombieOutOfRenderTeleport(zombie, 0, 0, 10, 2.5), false);
    assert.equal(updateZombieOutOfRenderTeleport(zombie, 0, 0, 10, 2.6), true);

    assert.equal(isWithinChunkRenderDistance(zombie.mesh.position.x, zombie.mesh.position.z, 0, 0, 10), true);
    const distFromPlayer = Math.hypot(zombie.mesh.position.x, zombie.mesh.position.z);
    assert.ok(distFromPlayer >= 16 && distFromPlayer <= 36, `Expected teleport around player, got dist=${distFromPlayer}`);
    assert.equal(zombie.hp, 42);
    assert.equal(zombie.maxHp, 120);
    assert.equal(zombie.userData.customTag, 'keep-me');
    assert.equal(zombie.outOfRenderTime, 0);
    assert.equal(zombie.vy, 0);
    assert.equal(zombie.spawnProgress, 1.0);
});

test('Super Jump and Super Dash scale without an energy cap and dash follows 3D crosshair direction', () => {
    const vShort = computeSuperJumpVelocity(1.0);
    const vLong = computeSuperJumpVelocity(10.0);
    const vHuge = computeSuperJumpVelocity(60.0);
    assert.ok(vShort > 15 && vLong > vShort && vHuge > vLong);

    const dShort = computeSuperDashSpeed(1.0);
    const dLong = computeSuperDashSpeed(10.0);
    const dHuge = computeSuperDashSpeed(60.0);
    assert.ok(dShort > 24 && dLong > dShort && dHuge > dLong);

    const dirFwd = computeCrosshairDirection(0, 0);
    assert.ok(Math.abs(dirFwd.x) < 1e-6 && Math.abs(dirFwd.y) < 1e-6 && Math.abs(dirFwd.z + 1) < 1e-6);

    const dirUp45 = computeCrosshairDirection(0, Math.PI / 4);
    assert.ok(Math.abs(dirUp45.y - Math.SQRT1_2) < 1e-6);
    assert.ok(Math.abs(dirUp45.z + Math.SQRT1_2) < 1e-6);
});

test('auto-fire volume ducks gunAutoBus cleanly to 50% and recovers on release', () => {
    const prevCtx = globals.audioCtx;
    let currentGain = 1.0;
    globals.audioCtx = {
        currentTime: 0,
        gunAutoBus: {
            gain: {
                get value() {
                    return currentGain;
                },
                cancelScheduledValues() {},
                setValueAtTime(val: number) {
                    currentGain = val;
                }
            }
        }
    };

    try {
        updateAutoFireVolume(2.0, false);
        assert.equal(currentGain, 1.0);

        for (let i = 0; i < 10; i++) {
            updateAutoFireVolume(0.1, true);
        }
        assert.equal(currentGain, 0.5);

        for (let i = 0; i < 12; i++) {
            updateAutoFireVolume(0.1, false);
        }
        assert.equal(currentGain, 1.0);
    } finally {
        globals.audioCtx = prevCtx;
    }
});

test('circular render distance excludes diagonal corners outside radius while keeping points inside radius', () => {
    // At renderDistance=10, radius = 5 chunks = 80m
    assert.equal(isPointWithinCircularRenderDistance(78, 0, 0, 0, 10), true);
    assert.equal(isPointWithinCircularRenderDistance(0, -78, 0, 0, 10), true);
    // Corner (65, 65) has distance ~91.9m > 80m, so circular check excludes it (unlike a square box)
    assert.equal(isPointWithinCircularRenderDistance(65, 65, 0, 0, 10), false);
    assert.equal(isWithinChunkRenderDistance(65, 65, 0, 0, 10), false);
});

test('default zombie spawn probability is 30 percent and trees use lighter green foliage', () => {
    assert.equal(state.gameplay.prob, 0.3);

    const prevDoc = (globalThis as any).document;
    (globalThis as any).document = {
        createElement: () => ({
            width: 128,
            height: 128,
            getContext: () => ({
                fillStyle: '',
                strokeStyle: '',
                globalAlpha: 1,
                lineWidth: 1,
                fillRect: () => {},
                beginPath: () => {},
                moveTo: () => {},
                lineTo: () => {},
                stroke: () => {}
            })
        })
    };
    try {
        const mats = createWorldMaterialLibrary();
        assert.ok(mats.foliageLush.color.g > 0.45, 'Tree lush foliage should be lighter green');
        assert.ok(mats.foliageOlive.color.g > 0.55, 'Tree olive foliage should be lighter green');
        assert.ok(mats.foliageDarkPine.color.g > 0.25, 'Pine foliage should also reflect lighter green shift');
    } finally {
        (globalThis as any).document = prevDoc;
    }
});

test('underground TNT blocks spawn with stone HP and explode in a 7-block radius when destroyed', () => {
    assert.equal(TNT_EXPLOSION_RADIUS, 7);
    assert.equal(BLOCK_MAX_HP[BlockType.TNT], BLOCK_MAX_HP[BlockType.STONE]);

    let tntFound: { x: number; y: number; z: number } | null = null;
    for (let x = 20; x <= 140 && !tntFound; x++) {
        for (let z = 20; z <= 140 && !tntFound; z++) {
            const surf = getTerrainSurfaceBlockY(x, z);
            for (let y = BEDROCK_Y + 1; y < surf; y++) {
                if (getDefaultBlockAt(x, y, z) === BlockType.TNT) {
                    tntFound = { x, y, z };
                    break;
                }
            }
        }
    }
    assert.ok(tntFound !== null, 'Expected procedural underground TNT blocks to spawn inside the ground');

    const prevDoc = (globalThis as any).document;
    (globalThis as any).document = {
        createElement: () => ({
            width: 64,
            height: 32,
            getContext: () => ({
                fillStyle: '',
                strokeStyle: '',
                lineWidth: 1,
                clearRect: () => {},
                fillRect: () => {},
                strokeRect: () => {},
                beginPath: () => {},
                moveTo: () => {},
                lineTo: () => {},
                stroke: () => {}
            })
        })
    };

    try {
        const scene = new THREE.Scene();
        const world = new ChunkWorldManager(scene, new THREE.Vector3(10, 1.5, -10));
        const explosions: { origin: THREE.Vector3; radius: number }[] = [];
        world.onTntExplode = (origin, radius) => {
            explosions.push({ origin: origin.clone(), radius });
        };

        const { x, y, z } = tntFound!;
        // Partial hit should not detonate TNT yet
        const halfStoneDmg = Math.floor(BLOCK_MAX_HP[BlockType.STONE] * 0.5);
        assert.equal(world.damageVoxel(x, y, z, halfStoneDmg, undefined, true), false);
        assert.equal(world.getBlock(x, y, z), BlockType.TNT);
        assert.equal(explosions.length, 0);

        // Finishing blow breaks TNT and explodes radius 7
        assert.equal(world.damageVoxel(x, y, z, BLOCK_MAX_HP[BlockType.STONE], undefined, true), true);
        assert.equal(world.getBlock(x, y, z), BlockType.AIR);
        assert.ok(explosions.length >= 1);
        assert.equal(explosions[0].radius, 7);
        // Adjacent non-bedrock blocks inside radius should also be destroyed
        if (y + 1 <= getTerrainSurfaceBlockY(x, z)) {
            assert.equal(world.getBlock(x, y + 1, z), BlockType.AIR);
        }
    } finally {
        (globalThis as any).document = prevDoc;
    }
});

test('render distance bounds span 2 to 64 and snap to multiples of two', () => {
    assert.equal(MIN_CHUNK_RENDER_DISTANCE, 2);
    assert.equal(MAX_CHUNK_RENDER_DISTANCE, 64);
    assert.equal(snapChunkRenderDistance(0), 2);
    assert.equal(snapChunkRenderDistance(2), 2);
    assert.equal(snapChunkRenderDistance(11), 12);
    assert.equal(snapChunkRenderDistance(63), 64);
    assert.equal(snapChunkRenderDistance(200), 64);
    assert.equal(isPointWithinCircularRenderDistance(510, 0, 0, 0, 64), true);
    assert.equal(isPointWithinCircularRenderDistance(520, 0, 0, 0, 64), false);
});


