import * as THREE from 'three';
import { WORLD_MIN_COORD, WORLD_MAX_COORD, BEDROCK_Y, MAX_TERRAIN_Y } from './VoxelBlocks';

let borderWallGroup: THREE.Group | null = null;

function createDiagonalBorderTexture(): THREE.Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;

    // Transparent dark blue base
    ctx.clearRect(0, 0, 128, 128);
    ctx.fillStyle = 'rgba(0, 120, 255, 0.12)';
    ctx.fillRect(0, 0, 128, 128);

    // Diagonal cyan stripes (Minecraft border style)
    ctx.strokeStyle = 'rgba(0, 230, 255, 0.75)';
    ctx.lineWidth = 14;
    ctx.beginPath();
    for (let i = -128; i < 256; i += 32) {
        ctx.moveTo(i, 0);
        ctx.lineTo(i + 128, 128);
    }
    ctx.stroke();

    // Glowing border grid outline
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 3;
    ctx.strokeRect(0, 0, 128, 128);

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(30, 8);
    return texture;
}

export function initWorldBorderWall(scene: THREE.Scene): void {
    if (borderWallGroup) {
        scene.remove(borderWallGroup);
        borderWallGroup = null;
    }

    borderWallGroup = new THREE.Group();
    borderWallGroup.name = 'WorldBorderWall';

    const minC = WORLD_MIN_COORD;
    const maxC = WORLD_MAX_COORD;
    const size = maxC - minC;
    const wallMinY = BEDROCK_Y - 2;
    const wallMaxY = MAX_TERRAIN_Y + 35;
    const wallHeight = wallMaxY - wallMinY;
    const wallCenterY = (wallMinY + wallMaxY) * 0.5;

    const texture = createDiagonalBorderTexture();
    const material = new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
    });

    const geom = new THREE.PlaneGeometry(size, wallHeight);

    // North wall (z = minC)
    const wallN = new THREE.Mesh(geom, material);
    wallN.position.set((minC + maxC) * 0.5, wallCenterY, minC);
    borderWallGroup.add(wallN);

    // South wall (z = maxC)
    const wallS = new THREE.Mesh(geom, material);
    wallS.position.set((minC + maxC) * 0.5, wallCenterY, maxC);
    wallS.rotation.y = Math.PI;
    borderWallGroup.add(wallS);

    // West wall (x = minC)
    const wallW = new THREE.Mesh(geom, material);
    wallW.position.set(minC, wallCenterY, (minC + maxC) * 0.5);
    wallW.rotation.y = Math.PI * 0.5;
    borderWallGroup.add(wallW);

    // East wall (x = maxC)
    const wallE = new THREE.Mesh(geom, material);
    wallE.position.set(maxC, wallCenterY, (minC + maxC) * 0.5);
    wallE.rotation.y = -Math.PI * 0.5;
    borderWallGroup.add(wallE);

    scene.add(borderWallGroup);
}
