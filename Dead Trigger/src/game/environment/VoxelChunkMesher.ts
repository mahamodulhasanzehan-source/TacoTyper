import * as THREE from 'three';
import {
    BlockType,
    CHUNK_SIZE,
    BEDROCK_Y,
    MAX_TERRAIN_Y,
    getTileUVRect
} from './VoxelBlocks';

function getFaceTileIndex(block: BlockType, normalY: number): number {
    switch (block) {
        case BlockType.GRASS:
            if (normalY > 0) return 0; // grass top
            if (normalY < 0) return 2; // dirt bottom
            return 1; // grass side
        case BlockType.DIRT:
            return 2;
        case BlockType.STONE:
            return 3;
        case BlockType.BEDROCK:
            return 4;
        case BlockType.TNT:
            return normalY !== 0 ? 6 : 5;
        default:
            return 2;
    }
}

interface FaceDef {
    dir: [number, number, number];
    shade: number;
    corners: [
        [number, number, number],
        [number, number, number],
        [number, number, number],
        [number, number, number]
    ];
}

const FACES: FaceDef[] = [
    // +Y Top
    {
        dir: [0, 1, 0],
        shade: 1.0,
        corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]]
    },
    // -Y Bottom
    {
        dir: [0, -1, 0],
        shade: 0.62,
        corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]
    },
    // +X Right
    {
        dir: [1, 0, 0],
        shade: 0.88,
        corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]]
    },
    // -X Left
    {
        dir: [-1, 0, 0],
        shade: 0.88,
        corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]]
    },
    // +Z Front
    {
        dir: [0, 0, 1],
        shade: 0.80,
        corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]
    },
    // -Z Back
    {
        dir: [0, 0, -1],
        shade: 0.80,
        corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]]
    }
];

export function buildChunkGeometry(
    cx: number,
    cz: number,
    getBlockWorld: (wx: number, by: number, wz: number) => BlockType
): THREE.BufferGeometry {
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    const startX = cx * CHUNK_SIZE;
    const startZ = cz * CHUNK_SIZE;
    let vertexCount = 0;

    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        const wz = startZ + lz;
        for (let lx = 0; lx < CHUNK_SIZE; lx++) {
            const wx = startX + lx;
            for (let by = BEDROCK_Y; by <= MAX_TERRAIN_Y; by++) {
                const block = getBlockWorld(wx, by, wz);
                if (block === BlockType.AIR) continue;

                for (let f = 0; f < 6; f++) {
                    const face = FACES[f];
                    const nwx = wx + face.dir[0];
                    const nby = by + face.dir[1];
                    const nwz = wz + face.dir[2];

                    // Bottom bedrock face doesn't need rendering underneath
                    if (nby < BEDROCK_Y) continue;

                    const neighbor = getBlockWorld(nwx, nby, nwz);
                    if (neighbor !== BlockType.AIR) continue;

                    const tile = getFaceTileIndex(block, face.dir[1]);
                    const [u0, v0, u1, v1] = getTileUVRect(tile);
                    const shade = face.shade;

                    for (let c = 0; c < 4; c++) {
                        const corner = face.corners[c];
                        positions.push(lx + corner[0], by + corner[1], lz + corner[2]);
                        normals.push(face.dir[0], face.dir[1], face.dir[2]);
                        colors.push(shade, shade, shade);
                    }

                    uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);

                    indices.push(
                        vertexCount,
                        vertexCount + 1,
                        vertexCount + 2,
                        vertexCount,
                        vertexCount + 2,
                        vertexCount + 3
                    );
                    vertexCount += 4;
                }
            }
        }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeBoundingSphere();
    return geometry;
}
