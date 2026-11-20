import * as THREE from 'three';
import {
    BlockType,
    CHUNK_SIZE,
    BEDROCK_Y,
    MAX_TERRAIN_Y,
    WORLD_Y_SPAN,
    BLOCK_MAX_HP,
    BLOCK_PARTICLE_COLORS,
    TNT_EXPLOSION_RADIUS,
    TNT_BLOCK_DAMAGE,
    isChunkInWorldBounds,
    isBlockInWorldBounds,
    MIN_CHUNK_RENDER_DISTANCE,
    MAX_CHUNK_RENDER_DISTANCE,
    getRenderRadiusMeters,
    getDefaultBlockAt,
    createVoxelAtlasMaterial,
    createCrackMaterials
} from './VoxelBlocks';
import { buildChunkGeometry } from './VoxelChunkMesher';
import { raycastVoxels } from './VoxelRaycast';
import {
    WorldCollider,
    getWorldSurfaceHeightAt,
    getWorldCeilingHeightAt,
    hasHeadroomAt,
    resolveHorizontalCollision
} from './WorldCollision';
import { createWorldMaterialLibrary, WorldMaterialLibrary } from './WorldMaterials';
import {
    DestructibleProp,
    DestructiblePropDef,
    computePropWorldBounds,
    applyPropDamageVisuals,
    removePropFromScene
} from './DestructibleProps';
import {
    createConstructionSiteRuin,
    createBrokenDownCar,
    createVillageHouse,
    createBrokenStructure
} from './RuinedStructures';
import { createTree, TreeVariant } from './TreeGenerator';
import { createChunkGrassPatches, getSharedGrassResources } from './GrassPatchSystem';
import { getFeaturesInChunk, hashCoords, OccupiedCircle } from './WorldFeatureLayout';
import { createBlockBreakParticles } from '../entities/Particles';
import { playSound } from '../audio/AudioSys';
import { initWorldBorderWall } from './WorldBorderWall';

export const PROCEDURAL_TREE_CHUNK_CHANCE = 0.21;

export type WorldRayHit =
    | {
          kind: 'voxel';
          distance: number;
          point: THREE.Vector3;
          normal: THREE.Vector3;
          bx: number;
          by: number;
          bz: number;
          blockType: BlockType;
      }
    | {
          kind: 'prop';
          distance: number;
          point: THREE.Vector3;
          prop: DestructibleProp;
      }
    | {
          kind: 'static';
          distance: number;
          point: THREE.Vector3;
          object: THREE.Object3D;
      };

interface WorldChunk {
    cx: number;
    cz: number;
    key: string;
    blocks: Uint8Array;
    group: THREE.Group;
    voxelMesh: THREE.Mesh;
    grassMesh: THREE.InstancedMesh | null;
    grassBlockToInstances: Map<string, number[]>;
    colliders: WorldCollider[];
    props: DestructibleProp[];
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

function voxelIndex(lx: number, by: number, lz: number): number {
    const iy = by - BEDROCK_Y;
    return (iy * CHUNK_SIZE + lz) * CHUNK_SIZE + lx;
}

const _hideDummy = new THREE.Object3D();
_hideDummy.scale.set(0, 0, 0);
_hideDummy.updateMatrix();

const _zeroScaleMatrix = _hideDummy.matrix.clone();
const _raycaster = new THREE.Raycaster();
const _sphereOrigin = new THREE.Vector3();

export class ChunkWorldManager {
    private scene: THREE.Scene;
    private stationPos: THREE.Vector3;
    private worldMats: WorldMaterialLibrary;
    private voxelMat: THREE.MeshStandardMaterial;
    private voxelTex: THREE.CanvasTexture;
    private crackMats: THREE.MeshBasicMaterial[];
    private crackBoxGeo: THREE.BoxGeometry;

    private chunks = new Map<string, WorldChunk>();
    private dirtyChunks = new Set<string>();
    private blockOverrides = new Map<string, { type: BlockType; hp: number }>();
    private clearedGrassBlocks = new Set<string>();
    private propHpOverrides = new Map<string, number>();
    private destroyedPropIds = new Set<string>();
    private damagedBlockOverlays = new Map<string, { mesh: THREE.Mesh; chunkKey: string }>();

    private cachedColliders: WorldCollider[] = [];
    private cachedProps: DestructibleProp[] = [];
    private cachesDirty = true;

    public readonly getBlockBound: (bx: number, by: number, bz: number) => BlockType;
    public onTntExplode?: (origin: THREE.Vector3, radius: number) => void;

    constructor(scene: THREE.Scene, stationPos: THREE.Vector3) {
        this.scene = scene;
        this.stationPos = stationPos.clone();
        this.worldMats = createWorldMaterialLibrary();
        const atlas = createVoxelAtlasMaterial();
        this.voxelMat = atlas.material;
        this.voxelTex = atlas.texture;
        this.crackMats = createCrackMaterials();
        this.crackBoxGeo = new THREE.BoxGeometry(1.006, 1.006, 1.006);
        this.crackBoxGeo.userData.shared = true;

        this.getBlockBound = (bx: number, by: number, bz: number) => this.getBlock(bx, by, bz);
        initWorldBorderWall(scene);
    }

    public getBlock(bx: number, by: number, bz: number): BlockType {
        if (!isBlockInWorldBounds(bx, bz)) return BlockType.AIR;
        if (by <= BEDROCK_Y) return BlockType.BEDROCK;
        if (by > MAX_TERRAIN_Y) return BlockType.AIR;

        const key = `${bx},${by},${bz}`;
        const ov = this.blockOverrides.get(key);
        if (ov) return ov.type;

        const cx = Math.floor(bx / CHUNK_SIZE);
        const cz = Math.floor(bz / CHUNK_SIZE);
        const chunk = this.chunks.get(`${cx},${cz}`);
        if (chunk) {
            const lx = bx - cx * CHUNK_SIZE;
            const lz = bz - cz * CHUNK_SIZE;
            return chunk.blocks[voxelIndex(lx, by, lz)] as BlockType;
        }

        return getDefaultBlockAt(bx, by, bz);
    }

    public getTopYAt(x: number, z: number): number {
        const bx = Math.floor(x);
        const bz = Math.floor(z);
        let topY = BEDROCK_Y + 1;

        for (let by = MAX_TERRAIN_Y; by >= BEDROCK_Y; by--) {
            if (this.getBlock(bx, by, bz) !== BlockType.AIR) {
                topY = by + 1;
                break;
            }
        }

        this.syncCaches();
        for (let i = 0; i < this.cachedColliders.length; i++) {
            const c = this.cachedColliders[i];
            if (c.active === false) continue;
            if (c.kind === 'slab' && x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ) {
                if (c.maxY > topY) topY = c.maxY;
            }
        }

        return topY;
    }

    public getSurfaceHeightAt(
        x: number,
        z: number,
        currentFeetY: number,
        radius = 0.42,
        stepUpMax?: number
    ): number {
        this.syncCaches();
        return getWorldSurfaceHeightAt(
            this.cachedColliders,
            x,
            z,
            currentFeetY,
            radius,
            this.getBlockBound,
            stepUpMax
        );
    }

    public getCeilingHeightAt(
        x: number,
        z: number,
        currentFeetY: number,
        radius = 0.42
    ): number {
        this.syncCaches();
        return getWorldCeilingHeightAt(
            this.cachedColliders,
            x,
            z,
            currentFeetY,
            radius,
            this.getBlockBound
        );
    }

    public hasHeadroomAt(
        x: number,
        z: number,
        feetY: number,
        requiredHeight: number,
        radius = 0.42
    ): boolean {
        this.syncCaches();
        return hasHeadroomAt(
            this.cachedColliders,
            x,
            z,
            feetY,
            requiredHeight,
            radius,
            this.getBlockBound
        );
    }

    public getObstacleTopAt(x: number, z: number, feetY: number, bodyHeight = 2.0): number {
        this.syncCaches();
        const bx = Math.floor(x);
        const bz = Math.floor(z);
        let topY = BEDROCK_Y + 1;
        const headClearY = feetY + bodyHeight + 0.25;

        for (let by = Math.min(MAX_TERRAIN_Y, Math.floor(headClearY)); by >= BEDROCK_Y; by--) {
            if (this.getBlock(bx, by, bz) !== BlockType.AIR) {
                topY = by + 1;
                break;
            }
        }

        for (let i = 0; i < this.cachedColliders.length; i++) {
            const c = this.cachedColliders[i];
            if (c.active === false) continue;
            if (x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ) {
                if (c.minY < headClearY && c.maxY > topY) {
                    topY = c.maxY;
                }
            }
        }

        return topY;
    }

    public resolveHorizontalCollision(
        pos: { x: number; z: number },
        radius: number,
        feetY: number,
        bodyHeight = 1.9,
        stepUpMax?: number
    ): boolean {
        this.syncCaches();
        return resolveHorizontalCollision(
            this.cachedColliders,
            pos,
            radius,
            feetY,
            bodyHeight,
            this.getBlockBound,
            stepUpMax
        );
    }

    public update(playerX: number, playerZ: number, renderDistance: number, immediateAll = false): void {
        const N = Math.max(MIN_CHUNK_RENDER_DISTANCE, Math.min(MAX_CHUNK_RENDER_DISTANCE, Math.round(renderDistance)));
        const radiusMeters = getRenderRadiusMeters(N);
        const radiusMetersSq = radiusMeters * radiusMeters;
        const chunkSpan = Math.ceil(N * 0.5) + 1;

        const pcx = Math.floor(playerX / CHUNK_SIZE);
        const pcz = Math.floor(playerZ / CHUNK_SIZE);

        const needed = new Set<string>();
        const toLoad: { cx: number; cz: number; distSq: number }[] = [];

        for (let dx = -chunkSpan; dx <= chunkSpan; dx++) {
            for (let dz = -chunkSpan; dz <= chunkSpan; dz++) {
                const cx = pcx + dx;
                const cz = pcz + dz;
                if (!isChunkInWorldBounds(cx, cz)) continue;
                const chunkCenterX = (cx + 0.5) * CHUNK_SIZE;
                const chunkCenterZ = (cz + 0.5) * CHUNK_SIZE;
                const ddx = chunkCenterX - playerX;
                const ddz = chunkCenterZ - playerZ;
                const distWorldSq = ddx * ddx + ddz * ddz;
                if (distWorldSq > radiusMetersSq) continue;

                const key = `${cx},${cz}`;
                needed.add(key);
                if (!this.chunks.has(key)) {
                    toLoad.push({ cx, cz, distSq: distWorldSq });
                }
            }
        }

        for (const [key, chunk] of this.chunks.entries()) {
            if (!needed.has(key)) {
                this.unloadChunk(chunk);
            }
        }

        if (toLoad.length > 0) {
            toLoad.sort((a, b) => a.distSq - b.distSq);
            const perFrameLimit = Math.max(5, Math.ceil(N * 0.25));
            const budget = immediateAll ? toLoad.length : Math.min(perFrameLimit, toLoad.length);
            for (let i = 0; i < budget; i++) {
                this.loadChunk(toLoad[i].cx, toLoad[i].cz);
            }
        }

        if (this.dirtyChunks.size > 0) {
            for (const key of this.dirtyChunks) {
                const chunk = this.chunks.get(key);
                if (chunk) {
                    const newGeo = buildChunkGeometry(chunk.cx, chunk.cz, this.getBlockBound);
                    chunk.voxelMesh.geometry.dispose();
                    chunk.voxelMesh.geometry = newGeo;
                }
            }
            this.dirtyChunks.clear();
        }
    }

    private loadChunk(cx: number, cz: number): void {
        if (!isChunkInWorldBounds(cx, cz)) return;
        const key = `${cx},${cz}`;
        if (this.chunks.has(key)) return;

        const startX = cx * CHUNK_SIZE;
        const startZ = cz * CHUNK_SIZE;
        const blocks = new Uint8Array(CHUNK_SIZE * WORLD_Y_SPAN * CHUNK_SIZE);

        for (let lz = 0; lz < CHUNK_SIZE; lz++) {
            const wx = startX;
            const wz = startZ + lz;
            for (let lx = 0; lx < CHUNK_SIZE; lx++) {
                const bwx = wx + lx;
                for (let by = BEDROCK_Y; by <= MAX_TERRAIN_Y; by++) {
                    const ov = this.blockOverrides.get(`${bwx},${by},${wz}`);
                    const bt = ov ? ov.type : getDefaultBlockAt(bwx, by, wz);
                    blocks[voxelIndex(lx, by, lz)] = bt;

                    if (ov && ov.type !== BlockType.AIR && ov.hp < BLOCK_MAX_HP[ov.type]) {
                        this.updateBlockCrackOverlay(bwx, by, wz, ov.type, ov.hp, key);
                    }
                }
            }
        }

        const group = new THREE.Group();
        group.name = `Chunk_${key}`;

        const voxelGeo = buildChunkGeometry(cx, cz, (wx, by, wz) => {
            if (wx >= startX && wx < startX + CHUNK_SIZE && wz >= startZ && wz < startZ + CHUNK_SIZE) {
                if (by < BEDROCK_Y) return BlockType.BEDROCK;
                if (by > MAX_TERRAIN_Y) return BlockType.AIR;
                return blocks[voxelIndex(wx - startX, by, wz - startZ)] as BlockType;
            }
            return this.getBlock(wx, by, wz);
        });

        const voxelMesh = new THREE.Mesh(voxelGeo, this.voxelMat);
        voxelMesh.position.set(startX, 0, startZ);
        voxelMesh.castShadow = true;
        voxelMesh.receiveShadow = true;
        group.add(voxelMesh);

        const colliders: WorldCollider[] = [];
        const props: DestructibleProp[] = [];
        const { ownFeatures, nearbyOccupied } = getFeaturesInChunk(cx, cz, this.stationPos);

        const registerPropDefs = (prefix: string, defs: DestructiblePropDef[]) => {
            for (let i = 0; i < defs.length; i++) {
                const def = defs[i];
                const propId = `${key}:${prefix}_${def.localId}`;
                if (this.destroyedPropIds.has(propId)) {
                    for (let c = 0; c < def.colliders.length; c++) {
                        def.colliders[c].active = false;
                    }
                    for (let m = 0; m < def.meshes.length; m++) {
                        def.meshes[m].parent?.remove(def.meshes[m]);
                    }
                    continue;
                }

                const hp = this.propHpOverrides.has(propId)
                    ? this.propHpOverrides.get(propId)!
                    : def.maxHp;

                const bounds = computePropWorldBounds(def.meshes);
                const prop: DestructibleProp = {
                    id: propId,
                    chunkKey: key,
                    kind: def.kind,
                    hp,
                    maxHp: def.maxHp,
                    meshes: def.meshes,
                    colliders: def.colliders,
                    particleColor: def.particleColor,
                    destroyed: false,
                    crackOverlays: [],
                    clonedMaterials: [],
                    worldCenter: bounds.center,
                    approxRadius: bounds.radius
                };

                for (let m = 0; m < prop.meshes.length; m++) {
                    prop.meshes[m].userData.destructibleProp = prop;
                }
                if (hp < prop.maxHp) {
                    applyPropDamageVisuals(prop, this.crackMats);
                }
                props.push(prop);
            }
        };

        for (let i = 0; i < ownFeatures.length; i++) {
            const f = ownFeatures[i];
            const rand = createMulberry32(f.seed);
            const baseY = this.getVoxelTopAt(f.x, f.z);

            if (f.type === 'house') {
                const res = createVillageHouse(
                    f.x,
                    f.z,
                    baseY,
                    f.rotY,
                    !!f.isRuinedRoof,
                    !!f.useBrick,
                    this.worldMats,
                    colliders,
                    rand
                );
                res.group.updateMatrixWorld(true);
                group.add(res.group);
                registerPropDefs(f.id, res.propDefs);
            } else if (f.type === 'construction') {
                const res = createConstructionSiteRuin(
                    f.x,
                    f.z,
                    baseY,
                    f.rotY,
                    this.worldMats,
                    colliders,
                    rand
                );
                res.group.updateMatrixWorld(true);
                group.add(res.group);
                registerPropDefs(f.id, res.propDefs);
            } else if (f.type === 'ruin') {
                const res = createBrokenStructure(
                    f.x,
                    f.z,
                    baseY,
                    f.rotY,
                    this.worldMats,
                    colliders
                );
                res.group.updateMatrixWorld(true);
                group.add(res.group);
                registerPropDefs(f.id, res.propDefs);
            } else if (f.type === 'car') {
                const res = createBrokenDownCar(
                    f.carVariant || 'sedan',
                    f.x,
                    f.z,
                    baseY,
                    f.rotY,
                    this.worldMats,
                    colliders,
                    rand
                );
                res.group.updateMatrixWorld(true);
                group.add(res.group);
                registerPropDefs(f.id, res.propDefs);
            } else if (f.type === 'tree') {
                const res = createTree(
                    f.treeVariant || 'oak',
                    f.x,
                    f.z,
                    baseY,
                    f.treeScale || 1.0,
                    f.rotY,
                    this.worldMats,
                    colliders,
                    rand
                );
                res.group.updateMatrixWorld(true);
                group.add(res.group);
                registerPropDefs(f.id, [res.propDef]);
            }
        }

        // Procedural per-chunk trees
        const chunkOccupied: OccupiedCircle[] = nearbyOccupied.slice();
        const isBlockedSpot = (x: number, z: number, pad: number): boolean => {
            for (let i = 0; i < chunkOccupied.length; i++) {
                const o = chunkOccupied[i];
                const dx = x - o.x;
                const dz = z - o.z;
                const minD = o.r + pad;
                if (dx * dx + dz * dz < minD * minD) return true;
            }
            return false;
        };

        const chunkRand = createMulberry32(hashCoords(cx, cz, 55117));
        const treeCandidates = chunkRand() < PROCEDURAL_TREE_CHUNK_CHANCE ? 1 + (chunkRand() < 0.18 ? 1 : 0) : 0;

        for (let t = 0; t < treeCandidates; t++) {
            const tx = startX + 2 + chunkRand() * (CHUNK_SIZE - 4);
            const tz = startZ + 2 + chunkRand() * (CHUNK_SIZE - 4);
            const roll = chunkRand();
            let variant: TreeVariant = 'oak';
            let scale = 0.85 + chunkRand() * 0.55;
            let pad = 2.8;

            if (roll < 0.05) {
                variant = 'giant_oak';
                scale = 0.95 + chunkRand() * 0.35;
                pad = 4.5;
            } else if (roll < 0.42) {
                variant = 'pine';
                scale = 0.85 + chunkRand() * 0.65;
                pad = 2.6;
            } else if (roll < 0.80) {
                variant = 'oak';
                scale = 0.8 + chunkRand() * 0.55;
                pad = 2.8;
            } else {
                variant = 'dead_tree';
                scale = 0.85 + chunkRand() * 0.45;
                pad = 2.2;
            }

            if (isBlockedSpot(tx, tz, pad)) continue;
            const baseY = this.getVoxelTopAt(tx, tz);
            const treeRes = createTree(
                variant,
                tx,
                tz,
                baseY,
                scale,
                chunkRand() * Math.PI * 2,
                this.worldMats,
                colliders,
                chunkRand
            );
            treeRes.group.updateMatrixWorld(true);
            group.add(treeRes.group);
            registerPropDefs(`ctree_${t}`, [treeRes.propDef]);
            chunkOccupied.push({ x: tx, z: tz, r: pad });
        }

        // Tall grass patches seated on actual grass blocks
        const grassRes = createChunkGrassPatches(
            cx,
            cz,
            isBlockedSpot,
            (bx, bz) => {
                const lx = bx - startX;
                const lz = bz - startZ;
                if (lx < 0 || lx >= CHUNK_SIZE || lz < 0 || lz >= CHUNK_SIZE) return null;
                for (let by = MAX_TERRAIN_Y; by >= BEDROCK_Y; by--) {
                    const bt = blocks[voxelIndex(lx, by, lz)] as BlockType;
                    if (bt !== BlockType.AIR) {
                        return { by, type: bt };
                    }
                }
                return null;
            },
            chunkRand
        );

        if (grassRes.mesh) {
            for (const [bKey, idxs] of grassRes.blockToInstances.entries()) {
                if (this.clearedGrassBlocks.has(bKey)) {
                    for (let k = 0; k < idxs.length; k++) {
                        grassRes.mesh.setMatrixAt(idxs[k], _zeroScaleMatrix);
                    }
                }
            }
            grassRes.mesh.instanceMatrix.needsUpdate = true;
            group.add(grassRes.mesh);
        }

        this.scene.add(group);
        const chunkObj: WorldChunk = {
            cx,
            cz,
            key,
            blocks,
            group,
            voxelMesh,
            grassMesh: grassRes.mesh,
            grassBlockToInstances: grassRes.blockToInstances,
            colliders: colliders.filter((c) => c.active !== false),
            props
        };
        this.chunks.set(key, chunkObj);
        this.cachesDirty = true;

        // Neighboring loaded chunks may hide/show shared boundary faces
        this.markDirtyIfLoaded(cx - 1, cz);
        this.markDirtyIfLoaded(cx + 1, cz);
        this.markDirtyIfLoaded(cx, cz - 1);
        this.markDirtyIfLoaded(cx, cz + 1);
    }

    private getVoxelTopAt(x: number, z: number): number {
        const bx = Math.floor(x);
        const bz = Math.floor(z);
        for (let by = MAX_TERRAIN_Y; by >= BEDROCK_Y; by--) {
            if (this.getBlock(bx, by, bz) !== BlockType.AIR) {
                return by + 1;
            }
        }
        return BEDROCK_Y + 1;
    }

    private markDirtyIfLoaded(cx: number, cz: number): void {
        const key = `${cx},${cz}`;
        if (this.chunks.has(key)) {
            this.dirtyChunks.add(key);
        }
    }

    private unloadChunk(chunk: WorldChunk): void {
        for (const [bKey, entry] of this.damagedBlockOverlays.entries()) {
            if (entry.chunkKey === chunk.key) {
                this.scene.remove(entry.mesh);
                this.damagedBlockOverlays.delete(bKey);
            }
        }

        for (let i = 0; i < chunk.props.length; i++) {
            const prop = chunk.props[i];
            for (let m = 0; m < prop.clonedMaterials.length; m++) {
                prop.clonedMaterials[m].dispose();
            }
            prop.clonedMaterials.length = 0;
        }

        chunk.group.traverse((obj) => {
            if (obj instanceof THREE.InstancedMesh) {
                obj.dispose();
                return;
            }
            if (obj instanceof THREE.Mesh) {
                if (obj.geometry && !obj.geometry.userData?.shared) {
                    obj.geometry.dispose();
                }
            }
        });

        this.scene.remove(chunk.group);
        this.chunks.delete(chunk.key);
        this.dirtyChunks.delete(chunk.key);
        this.cachesDirty = true;
    }

    private syncCaches(): void {
        if (!this.cachesDirty) return;
        this.cachedColliders.length = 0;
        this.cachedProps.length = 0;
        for (const chunk of this.chunks.values()) {
            for (let i = 0; i < chunk.colliders.length; i++) {
                if (chunk.colliders[i].active !== false) {
                    this.cachedColliders.push(chunk.colliders[i]);
                }
            }
            for (let i = 0; i < chunk.props.length; i++) {
                if (!chunk.props[i].destroyed) {
                    this.cachedProps.push(chunk.props[i]);
                }
            }
        }
        this.cachesDirty = false;
    }

    public raycastWorld(
        origin: THREE.Vector3,
        dir: THREE.Vector3,
        maxDistance: number,
        staticObjects: THREE.Object3D[] = [],
        ignoredBlocks?: Set<string>,
        ignoredPropIds?: Set<string>
    ): WorldRayHit | null {
        const skipBlock = ignoredBlocks && ignoredBlocks.size > 0
            ? (bx: number, by: number, bz: number) => ignoredBlocks.has(`${bx},${by},${bz}`)
            : undefined;
        const voxelHit = raycastVoxels(origin, dir, maxDistance, this.getBlockBound, skipBlock);
        let bestDist = voxelHit ? voxelHit.distance : maxDistance;
        let bestHit: WorldRayHit | null = voxelHit
            ? {
                  kind: 'voxel',
                  distance: voxelHit.distance,
                  point: voxelHit.point,
                  normal: voxelHit.normal,
                  bx: voxelHit.bx,
                  by: voxelHit.by,
                  bz: voxelHit.bz,
                  blockType: voxelHit.blockType
              }
            : null;

        this.syncCaches();
        _raycaster.set(origin, dir);
        _raycaster.near = 0.01;
        _raycaster.far = bestDist;

        const candidates: THREE.Object3D[] = [];
        for (let i = 0; i < this.cachedProps.length; i++) {
            const p = this.cachedProps[i];
            if (p.destroyed || (ignoredPropIds && ignoredPropIds.has(p.id))) continue;
            _sphereOrigin.copy(p.worldCenter).sub(origin);
            const proj = _sphereOrigin.dot(dir);
            if (proj < -p.approxRadius || proj > bestDist + p.approxRadius) continue;
            const rad = p.approxRadius + 0.5;
            if (_raycaster.ray.distanceSqToPoint(p.worldCenter) <= rad * rad) {
                for (let m = 0; m < p.meshes.length; m++) {
                    candidates.push(p.meshes[m]);
                }
            }
        }

        if (candidates.length > 0) {
            const propHits = _raycaster.intersectObjects(candidates, false);
            if (propHits.length > 0 && propHits[0].distance < bestDist) {
                const first = propHits[0];
                const prop = first.object.userData?.destructibleProp as DestructibleProp | undefined;
                if (prop && !prop.destroyed) {
                    bestDist = first.distance;
                    bestHit = {
                        kind: 'prop',
                        distance: first.distance,
                        point: first.point.clone(),
                        prop
                    };
                }
            }
        }

        if (staticObjects.length > 0) {
            _raycaster.far = bestDist;
            const staticHits = _raycaster.intersectObjects(staticObjects, true);
            if (staticHits.length > 0 && staticHits[0].distance < bestDist) {
                bestHit = {
                    kind: 'static',
                    distance: staticHits[0].distance,
                    point: staticHits[0].point.clone(),
                    object: staticHits[0].object
                };
            }
        }

        return bestHit;
    }

    public damageVoxel(
        bx: number,
        by: number,
        bz: number,
        damage: number,
        hitPoint?: THREE.Vector3,
        silent = false,
        collectTntQueue?: THREE.Vector3[]
    ): boolean {
        const currentType = this.getBlock(bx, by, bz);
        if (currentType === BlockType.AIR) return false;

        const impactPos = hitPoint || new THREE.Vector3(bx + 0.5, by + 0.5, bz + 0.5);

        if (currentType === BlockType.BEDROCK) {
            if (!silent) createBlockBreakParticles(impactPos, BLOCK_PARTICLE_COLORS[BlockType.BEDROCK], 2);
            return false;
        }

        const key = `${bx},${by},${bz}`;
        const existing = this.blockOverrides.get(key);
        const maxHp = BLOCK_MAX_HP[currentType];
        const prevHp = existing ? existing.hp : maxHp;
        const newHp = prevHp - damage;

        const cx = Math.floor(bx / CHUNK_SIZE);
        const cz = Math.floor(bz / CHUNK_SIZE);
        const chunkKey = `${cx},${cz}`;

        if (newHp <= 0) {
            this.blockOverrides.set(key, { type: BlockType.AIR, hp: 0 });

            const chunk = this.chunks.get(chunkKey);
            if (chunk) {
                const lx = bx - cx * CHUNK_SIZE;
                const lz = bz - cz * CHUNK_SIZE;
                chunk.blocks[voxelIndex(lx, by, lz)] = BlockType.AIR;
                this.dirtyChunks.add(chunkKey);
                if (lx === 0) this.markDirtyIfLoaded(cx - 1, cz);
                if (lx === CHUNK_SIZE - 1) this.markDirtyIfLoaded(cx + 1, cz);
                if (lz === 0) this.markDirtyIfLoaded(cx, cz - 1);
                if (lz === CHUNK_SIZE - 1) this.markDirtyIfLoaded(cx, cz + 1);
            }

            const ovEntry = this.damagedBlockOverlays.get(key);
            if (ovEntry) {
                this.scene.remove(ovEntry.mesh);
                this.damagedBlockOverlays.delete(key);
            }

            if (currentType === BlockType.GRASS) {
                this.clearGrassOnBlock(key, chunkKey);
            }

            if (!silent) {
                createBlockBreakParticles(impactPos, BLOCK_PARTICLE_COLORS[currentType], 8);
                playSound('hit');
            }

            if (currentType === BlockType.TNT) {
                const tntCenter = new THREE.Vector3(bx + 0.5, by + 0.5, bz + 0.5);
                if (collectTntQueue) {
                    collectTntQueue.push(tntCenter);
                } else {
                    this.triggerTntExplosion(tntCenter);
                }
            }
            return true;
        }

        this.blockOverrides.set(key, { type: currentType, hp: newHp });
        this.updateBlockCrackOverlay(bx, by, bz, currentType, newHp, chunkKey);
        if (!silent) {
            createBlockBreakParticles(impactPos, BLOCK_PARTICLE_COLORS[currentType], 3);
        }
        return false;
    }

    public triggerTntExplosion(initialOrigin: THREE.Vector3): void {
        const MAX_CHAIN_DEPTH = 3;
        const MAX_EXPLOSIONS = 6;
        const queue: { pos: THREE.Vector3; depth: number }[] = [{ pos: initialOrigin.clone(), depth: 0 }];
        let processed = 0;

        while (queue.length > 0 && processed < MAX_EXPLOSIONS) {
            const current = queue.shift()!;
            processed++;
            const chainedPositions: THREE.Vector3[] = [];
            this.applyAreaDamage(
                current.pos,
                TNT_EXPLOSION_RADIUS,
                TNT_BLOCK_DAMAGE,
                Infinity,
                current.depth < MAX_CHAIN_DEPTH ? chainedPositions : undefined
            );
            this.onTntExplode?.(current.pos, TNT_EXPLOSION_RADIUS);

            if (current.depth < MAX_CHAIN_DEPTH) {
                for (let i = 0; i < chainedPositions.length && queue.length + processed < MAX_EXPLOSIONS; i++) {
                    queue.push({ pos: chainedPositions[i], depth: current.depth + 1 });
                }
            }
        }
    }

    private updateBlockCrackOverlay(
        bx: number,
        by: number,
        bz: number,
        blockType: BlockType,
        hp: number,
        chunkKey: string
    ): void {
        const maxHp = BLOCK_MAX_HP[blockType];
        if (!Number.isFinite(maxHp) || maxHp <= 0) return;

        const dmgFrac = Math.max(0, Math.min(0.999, 1 - hp / maxHp));
        const stage = Math.min(this.crackMats.length - 1, Math.floor(dmgFrac * this.crackMats.length));
        const key = `${bx},${by},${bz}`;
        const existing = this.damagedBlockOverlays.get(key);

        if (existing) {
            existing.mesh.material = this.crackMats[stage];
        } else {
            const mesh = new THREE.Mesh(this.crackBoxGeo, this.crackMats[stage]);
            mesh.position.set(bx + 0.5, by + 0.5, bz + 0.5);
            mesh.raycast = () => {};
            this.scene.add(mesh);
            this.damagedBlockOverlays.set(key, { mesh, chunkKey });
        }
    }

    private clearGrassOnBlock(blockKey: string, chunkKey: string): void {
        this.clearedGrassBlocks.add(blockKey);
        const chunk = this.chunks.get(chunkKey);
        if (!chunk || !chunk.grassMesh) return;
        const indices = chunk.grassBlockToInstances.get(blockKey);
        if (!indices) return;
        for (let i = 0; i < indices.length; i++) {
            chunk.grassMesh.setMatrixAt(indices[i], _zeroScaleMatrix);
        }
        chunk.grassMesh.instanceMatrix.needsUpdate = true;
    }

    public damageProp(
        prop: DestructibleProp,
        damage: number,
        hitPoint?: THREE.Vector3,
        silent = false
    ): boolean {
        if (prop.destroyed) return false;
        prop.hp -= damage;
        const impact = hitPoint || prop.worldCenter;

        if (prop.hp <= 0) {
            this.destroyedPropIds.add(prop.id);
            this.propHpOverrides.delete(prop.id);
            removePropFromScene(prop);
            this.cachesDirty = true;
            if (!silent) {
                createBlockBreakParticles(impact, prop.particleColor, 14);
                playSound('hit');
            }
            return true;
        }

        this.propHpOverrides.set(prop.id, prop.hp);
        applyPropDamageVisuals(prop, this.crackMats);
        if (!silent) {
            createBlockBreakParticles(impact, prop.particleColor, 4);
        }
        return false;
    }

    public applyAreaDamage(
        center: THREE.Vector3,
        radius: number,
        maxDamage: number,
        maxBlocksDestroyed = Infinity,
        collectTntQueue?: THREE.Vector3[]
    ): void {
        if (radius <= 0 || maxDamage <= 0) return;

        const minBx = Math.floor(center.x - radius);
        const maxBx = Math.floor(center.x + radius);
        const minBy = Math.max(BEDROCK_Y + 1, Math.floor(center.y - radius));
        const maxBy = Math.min(MAX_TERRAIN_Y, Math.floor(center.y + radius));
        const minBz = Math.floor(center.z - radius);
        const maxBz = Math.floor(center.z + radius);
        const rSq = radius * radius;

        const voxelTargets: { bx: number; by: number; bz: number; dSq: number }[] = [];
        for (let bx = minBx; bx <= maxBx; bx++) {
            for (let by = minBy; by <= maxBy; by++) {
                for (let bz = minBz; bz <= maxBz; bz++) {
                    const dx = bx + 0.5 - center.x;
                    const dy = by + 0.5 - center.y;
                    const dz = bz + 0.5 - center.z;
                    const dSq = dx * dx + dy * dy + dz * dz;
                    if (dSq > rSq) continue;

                    const bt = this.getBlock(bx, by, bz);
                    if (bt === BlockType.AIR || bt === BlockType.BEDROCK) continue;
                    voxelTargets.push({ bx, by, bz, dSq });
                }
            }
        }

        if (Number.isFinite(maxBlocksDestroyed)) {
            voxelTargets.sort((a, b) => a.dSq - b.dSq);
        }

        let destroyedBlocks = 0;
        let damagedBlocks = 0;
        const maxDamagedCap = Number.isFinite(maxBlocksDestroyed) ? Math.max(maxBlocksDestroyed, Math.ceil(maxBlocksDestroyed * 1.5)) : Infinity;

        for (let i = 0; i < voxelTargets.length; i++) {
            if (destroyedBlocks >= maxBlocksDestroyed || damagedBlocks >= maxDamagedCap) break;
            const t = voxelTargets[i];
            const dist = Math.sqrt(t.dSq);
            const falloff = 1 - dist / radius;
            const dmg = maxDamage * (0.25 + 0.75 * falloff);
            const broken = this.damageVoxel(t.bx, t.by, t.bz, dmg, undefined, true, collectTntQueue);
            damagedBlocks++;
            if (broken) destroyedBlocks++;
        }

        this.syncCaches();
        const propsSnapshot = this.cachedProps.slice();
        const propCandidates: { prop: DestructibleProp; effDist: number }[] = [];
        for (let i = 0; i < propsSnapshot.length; i++) {
            const p = propsSnapshot[i];
            if (p.destroyed) continue;
            const d = p.worldCenter.distanceTo(center);
            if (d <= radius + p.approxRadius * 0.65) {
                const effDist = Math.max(0, d - p.approxRadius * 0.4);
                if (effDist < radius) {
                    propCandidates.push({ prop: p, effDist });
                }
            }
        }

        if (Number.isFinite(maxBlocksDestroyed)) {
            propCandidates.sort((a, b) => a.effDist - b.effDist);
        }

        const maxPropsCap = Number.isFinite(maxBlocksDestroyed) ? 2 : Infinity;
        for (let i = 0; i < propCandidates.length && i < maxPropsCap; i++) {
            const { prop, effDist } = propCandidates[i];
            const dmg = maxDamage * (1 - effDist / radius);
            this.damageProp(prop, dmg, prop.worldCenter, true);
        }

        if (this.dirtyChunks.size > 0) {
            for (const key of this.dirtyChunks) {
                const chunk = this.chunks.get(key);
                if (chunk) {
                    const newGeo = buildChunkGeometry(chunk.cx, chunk.cz, this.getBlockBound);
                    chunk.voxelMesh.geometry.dispose();
                    chunk.voxelMesh.geometry = newGeo;
                }
            }
            this.dirtyChunks.clear();
        }
    }

    public applyLighting(envMapIntensity: number): void {
        this.voxelMat.envMapIntensity = envMapIntensity;
        for (const mat of Object.values(this.worldMats)) {
            if (mat instanceof THREE.MeshStandardMaterial) {
                mat.envMapIntensity = envMapIntensity;
            }
        }
        const grassMat = getSharedGrassResources().material;
        grassMat.envMapIntensity = envMapIntensity;

        for (const chunk of this.chunks.values()) {
            for (let i = 0; i < chunk.props.length; i++) {
                const mats = chunk.props[i].clonedMaterials;
                for (let m = 0; m < mats.length; m++) {
                    mats[m].envMapIntensity = envMapIntensity;
                }
            }
        }
    }
}
