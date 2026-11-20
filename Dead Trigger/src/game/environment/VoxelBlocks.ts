import * as THREE from 'three';
import { WEAPONS } from '../config/weapons';

export const CHUNK_SIZE = 16;
export const WORLD_SIZE_CHUNKS = 300;
export const WORLD_MIN_CHUNK = -150;
export const WORLD_MAX_CHUNK = 149;
export const WORLD_MIN_COORD = WORLD_MIN_CHUNK * CHUNK_SIZE;
export const WORLD_MAX_COORD = (WORLD_MAX_CHUNK + 1) * CHUNK_SIZE;
export const BEDROCK_Y = -10;
export const MIN_STONE_TOP_Y = -7;
export const MAX_TERRAIN_Y = 2;
export const WORLD_Y_SPAN = MAX_TERRAIN_Y - BEDROCK_Y + 1;

export function isChunkInWorldBounds(cx: number, cz: number): boolean {
    return cx >= WORLD_MIN_CHUNK && cx <= WORLD_MAX_CHUNK && cz >= WORLD_MIN_CHUNK && cz <= WORLD_MAX_CHUNK;
}

export function isBlockInWorldBounds(bx: number, bz: number): boolean {
    return isChunkInWorldBounds(Math.floor(bx / CHUNK_SIZE), Math.floor(bz / CHUNK_SIZE));
}

export function clampCoordToWorldBounds(coord: number, margin = 0.5): number {
    return Math.max(WORLD_MIN_COORD + margin, Math.min(WORLD_MAX_COORD - margin, coord));
}

export const MIN_CHUNK_RENDER_DISTANCE = 2;
export const MAX_CHUNK_RENDER_DISTANCE = 64;

export function snapChunkRenderDistance(renderDistance: number): number {
    const snapped = Math.round((Number.isFinite(renderDistance) ? renderDistance : 10) / 2) * 2;
    return Math.max(MIN_CHUNK_RENDER_DISTANCE, Math.min(MAX_CHUNK_RENDER_DISTANCE, snapped));
}

export function getRenderRadiusMeters(renderDistance: number): number {
    const N = Math.max(MIN_CHUNK_RENDER_DISTANCE, Math.min(MAX_CHUNK_RENDER_DISTANCE, Math.round(renderDistance)));
    return (N * 0.5) * CHUNK_SIZE;
}

export function isPointWithinCircularRenderDistance(
    x: number,
    z: number,
    playerX: number,
    playerZ: number,
    renderDistance: number
): boolean {
    const radius = getRenderRadiusMeters(renderDistance);
    const dx = x - playerX;
    const dz = z - playerZ;
    return dx * dx + dz * dz <= radius * radius;
}

export enum BlockType {
    AIR = 0,
    GRASS = 1,
    DIRT = 2,
    STONE = 3,
    BEDROCK = 4,
    TNT = 5
}

export const ODIN_BASE_DAMAGE = WEAPONS.odin?.damage || 96;
export const BREAKABLE_HP_SCALE = ODIN_BASE_DAMAGE / 55;
export const TNT_EXPLOSION_RADIUS = 7;
export const TNT_BLOCK_DAMAGE = Math.round(520 * BREAKABLE_HP_SCALE);

const STONE_MAX_HP = Math.round(220 * BREAKABLE_HP_SCALE);

export const BLOCK_MAX_HP: Record<BlockType, number> = {
    [BlockType.AIR]: 0,
    [BlockType.GRASS]: Math.round(ODIN_BASE_DAMAGE),
    [BlockType.DIRT]: Math.round(50 * BREAKABLE_HP_SCALE),
    [BlockType.STONE]: STONE_MAX_HP,
    [BlockType.BEDROCK]: Infinity,
    [BlockType.TNT]: STONE_MAX_HP
};

export const BLOCK_PARTICLE_COLORS: Record<BlockType, number> = {
    [BlockType.AIR]: 0x888888,
    [BlockType.GRASS]: 0x6dc945,
    [BlockType.DIRT]: 0x6b4b2e,
    [BlockType.STONE]: 0x7b8087,
    [BlockType.BEDROCK]: 0x222428,
    [BlockType.TNT]: 0xd93829
};

function hash2D(ix: number, iz: number): number {
    let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
    n = (n ^ (n >>> 13)) >>> 0;
    n = Math.imul(n, 1274126177) >>> 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

export function hash3D(ix: number, iy: number, iz: number): number {
    let n = Math.imul(ix, 374761393) + Math.imul(iy, 1442695041) + Math.imul(iz, 668265263);
    n = (n ^ (n >>> 13)) >>> 0;
    n = Math.imul(n, 1274126177) >>> 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothNoise2D(x: number, z: number): number {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const fx = x - ix;
    const fz = z - iz;
    const ux = fx * fx * (3 - 2 * fx);
    const uz = fz * fz * (3 - 2 * fz);

    const a = hash2D(ix, iz);
    const b = hash2D(ix + 1, iz);
    const c = hash2D(ix, iz + 1);
    const d = hash2D(ix + 1, iz + 1);

    return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbmHills(x: number, z: number): number {
    const n1 = smoothNoise2D(x * 0.022 + 13.7, z * 0.022 - 9.2);
    const n2 = smoothNoise2D(x * 0.055 - 4.1, z * 0.055 + 21.3) * 0.45;
    const n3 = smoothNoise2D(x * 0.11 + 31.4, z * 0.11 - 17.8) * 0.2;
    return (n1 + n2 + n3) / 1.65;
}

export function getTerrainSurfaceBlockY(wx: number, wz: number): number {
    const distOrigin = Math.hypot(wx, wz);
    const distStation = Math.hypot(wx - 10, wz + 10);
    const distCenter = Math.min(distOrigin, distStation);

    if (distCenter <= 23) return -1;

    const blend = Math.min(1, Math.max(0, (distCenter - 23) / 18));
    const n = fbmHills(wx, wz);
    const shaped = Math.max(0, (n - 0.34) / 0.66);
    const hillHeight = Math.min(3, Math.round(shaped * 3.6 * blend));
    return Math.min(MAX_TERRAIN_Y, Math.max(-1, -1 + hillHeight));
}

export function getTerrainSurfaceTopY(wx: number, wz: number): number {
    return getTerrainSurfaceBlockY(Math.floor(wx), Math.floor(wz)) + 1;
}

export function getDefaultBlockAt(wx: number, by: number, wz: number): BlockType {
    if (!isBlockInWorldBounds(wx, wz)) return BlockType.AIR;
    if (by < BEDROCK_Y) return BlockType.BEDROCK;
    if (by === BEDROCK_Y) return BlockType.BEDROCK;
    const surfY = getTerrainSurfaceBlockY(wx, wz);
    if (by > surfY) return BlockType.AIR;
    if (by === surfY) return BlockType.GRASS;

    const distCenter = Math.min(Math.hypot(wx, wz), Math.hypot(wx - 10, wz + 10));
    if (distCenter > 14 && hash3D(wx, by, wz) < 0.0038) {
        return BlockType.TNT;
    }

    if (by >= surfY - 5) return BlockType.DIRT;
    return BlockType.STONE;
}

export function createVoxelAtlasMaterial(): { material: THREE.MeshStandardMaterial; texture: THREE.CanvasTexture } {
    const tile = 16;
    const cols = 4;
    const rows = 2;
    const canvas = document.createElement('canvas');
    canvas.width = tile * cols;
    canvas.height = tile * rows;
    const ctx = canvas.getContext('2d')!;

    let seed = 44219;
    const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
    };

    const fillTileNoise = (tx: number, ty: number, palette: string[]) => {
        const ox = tx * tile;
        const oy = ty * tile;
        for (let py = 0; py < tile; py++) {
            for (let px = 0; px < tile; px++) {
                ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
                ctx.fillRect(ox + px, oy + py, 1, 1);
            }
        }
    };

    // Tile (0,0): Grass Top
    fillTileNoise(0, 0, ['#6dc945', '#5eb838', '#7cd652', '#52ab2e', '#8ae05e']);

    // Tile (1,0): Grass Side (top grass skirt over dirt)
    fillTileNoise(1, 0, ['#6c4c2f', '#5e4127', '#785536', '#523821']);
    const grassTopColors = ['#6fc946', '#60b839', '#7fd653'];
    for (let px = 0; px < tile; px++) {
        const drop = 3 + Math.floor(rand() * 3);
        for (let py = 0; py < drop; py++) {
            ctx.fillStyle = grassTopColors[Math.floor(rand() * grassTopColors.length)];
            ctx.fillRect(tile + px, py, 1, 1);
        }
    }

    // Tile (2,0): Dirt
    fillTileNoise(2, 0, ['#6c4c2f', '#5d4026', '#7a5738', '#4f351e', '#65462b']);

    // Tile (3,0): Stone
    fillTileNoise(3, 0, ['#747980', '#676c73', '#82878e', '#5b6067', '#6f747b']);
    ctx.fillStyle = 'rgba(35,38,42,0.35)';
    ctx.fillRect(3 * tile + 2, 4, 5, 1);
    ctx.fillRect(3 * tile + 8, 10, 6, 1);

    // Tile (0,1): Bedrock
    fillTileNoise(0, 1, ['#1f2126', '#2c2f36', '#141519', '#383b42', '#191b1f']);

    // Tile (1,1): TNT Side
    fillTileNoise(1, 1, ['#cc2b22', '#df392f', '#b4221b', '#d43127']);
    const tntOx = 1 * tile;
    const tntOy = 1 * tile;
    for (let py = 5; py <= 10; py++) {
        for (let px = 0; px < tile; px++) {
            ctx.fillStyle = (px + py) % 2 === 0 ? '#ede7dc' : '#dfd8cc';
            ctx.fillRect(tntOx + px, tntOy + py, 1, 1);
        }
    }
    ctx.fillStyle = '#181a1d';
    const tGlyph = ['111', '010', '010', '010', '010'];
    const nGlyph = ['1001', '1101', '1011', '1001', '1001'];
    const drawGlyph = (glyph: string[], gx: number, gy: number) => {
        for (let r = 0; r < glyph.length; r++) {
            for (let c = 0; c < glyph[r].length; c++) {
                if (glyph[r][c] === '1') ctx.fillRect(tntOx + gx + c, tntOy + gy + r, 1, 1);
            }
        }
    };
    drawGlyph(tGlyph, 2, 6);
    drawGlyph(nGlyph, 6, 6);
    drawGlyph(tGlyph, 11, 6);

    // Tile (2,1): TNT Top / Bottom
    fillTileNoise(2, 1, ['#c82a22', '#dc3a30', '#b2211a', '#d03026']);
    const topOx = 2 * tile;
    const topOy = 1 * tile;
    ctx.fillStyle = '#2d3036';
    ctx.fillRect(topOx + 6, topOy + 6, 4, 4);
    ctx.fillStyle = '#e8e0cf';
    ctx.fillRect(topOx + 7, topOy + 7, 2, 2);
    ctx.fillStyle = '#ff9922';
    ctx.fillRect(topOx + 7, topOy + 7, 1, 1);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestMipmapLinearFilter;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;

    const material = new THREE.MeshStandardMaterial({
        map: texture,
        vertexColors: true,
        roughness: 0.92,
        metalness: 0.02
    });

    return { material, texture };
}

export function createCrackMaterials(): THREE.MeshBasicMaterial[] {
    const stages = 4;
    const mats: THREE.MeshBasicMaterial[] = [];

    for (let s = 0; s < stages; s++) {
        const canvas = document.createElement('canvas');
        canvas.width = 32;
        canvas.height = 32;
        const ctx = canvas.getContext('2d')!;
        ctx.clearRect(0, 0, 32, 32);

        const darkness = 0.14 + s * 0.13;
        ctx.fillStyle = `rgba(0, 0, 0, ${darkness})`;
        ctx.fillRect(0, 0, 32, 32);

        ctx.strokeStyle = `rgba(12, 12, 12, ${0.58 + s * 0.1})`;
        ctx.lineWidth = 1.2 + s * 0.35;

        let seed = 8801 + s * 97;
        const rand = () => {
            seed = (seed * 16807) % 2147483647;
            return (seed - 1) / 2147483646;
        };

        const branches = 3 + s * 3;
        for (let b = 0; b < branches; b++) {
            let cx = 16 + (rand() - 0.5) * 6;
            let cy = 16 + (rand() - 0.5) * 6;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            const segs = 2 + s;
            for (let k = 0; k < segs; k++) {
                cx += (rand() - 0.5) * 14;
                cy += (rand() - 0.5) * 14;
                ctx.lineTo(cx, cy);
            }
            ctx.stroke();
        }

        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.magFilter = THREE.NearestFilter;
        tex.minFilter = THREE.NearestFilter;

        mats.push(
            new THREE.MeshBasicMaterial({
                map: tex,
                transparent: true,
                depthWrite: false,
                polygonOffset: true,
                polygonOffsetFactor: -2,
                polygonOffsetUnits: -2
            })
        );
    }

    return mats;
}

export function getTileUVRect(tileIndex: number): [number, number, number, number] {
    const cols = 4;
    const rows = 2;
    const col = tileIndex % cols;
    const row = Math.floor(tileIndex / cols);
    const pad = 0.002;
    const u0 = col / cols + pad;
    const u1 = (col + 1) / cols - pad;
    const v1 = 1 - row / rows - pad;
    const v0 = 1 - (row + 1) / rows + pad;
    return [u0, v0, u1, v1];
}
