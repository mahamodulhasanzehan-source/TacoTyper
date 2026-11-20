import * as THREE from 'three';
import { WorldMaterialLibrary } from './WorldMaterials';
import { WorldCollider, addColliderBox } from './WorldCollision';
import { DestructiblePropDef } from './DestructibleProps';
import { BREAKABLE_HP_SCALE } from './VoxelBlocks';

export type TreeVariant = 'giant_oak' | 'oak' | 'pine' | 'dead_tree';

export interface SpawnedTreeResult {
    group: THREE.Group;
    trunkMeshes: THREE.Object3D[];
    allMeshes: THREE.Object3D[];
    propDef: DestructiblePropDef;
}

export function createTree(
    variant: TreeVariant,
    x: number,
    z: number,
    baseY: number,
    scale: number,
    rotationY: number,
    mats: WorldMaterialLibrary,
    colliders: WorldCollider[],
    rand: () => number
): SpawnedTreeResult {
    const group = new THREE.Group();
    group.position.set(x, baseY, z);
    group.rotation.y = rotationY;

    const trunkMeshes: THREE.Object3D[] = [];
    const allMeshes: THREE.Object3D[] = [];
    let trunkColliderRadius = 0.5 * scale;
    let trunkColliderHeight = 5.0 * scale;

    const enableShadow = (mesh: THREE.Mesh, cast = true) => {
        mesh.castShadow = cast;
        mesh.receiveShadow = true;
    };

    if (variant === 'giant_oak') {
        const trunkH = 9.5 * scale;
        const baseR = 1.15 * scale;
        const topR = 0.58 * scale;
        trunkColliderRadius = baseR * 0.92;
        trunkColliderHeight = trunkH;

        const trunk = new THREE.Mesh(
            new THREE.CylinderGeometry(topR, baseR, trunkH, 10),
            mats.barkOak
        );
        trunk.position.y = trunkH * 0.5;
        enableShadow(trunk);
        group.add(trunk);
        trunkMeshes.push(trunk);
        allMeshes.push(trunk);

        for (let r = 0; r < 4; r++) {
            const ang = (r / 4) * Math.PI * 2 + (rand() - 0.5) * 0.35;
            const root = new THREE.Mesh(
                new THREE.CylinderGeometry(0.28 * scale, 0.58 * scale, 2.8 * scale, 6),
                mats.barkOak
            );
            root.position.set(Math.cos(ang) * baseR * 0.85, 0.95 * scale, Math.sin(ang) * baseR * 0.85);
            root.rotation.z = -Math.cos(ang) * 0.52;
            root.rotation.x = Math.sin(ang) * 0.52;
            enableShadow(root);
            group.add(root);
            trunkMeshes.push(root);
            allMeshes.push(root);
        }

        const canopyMats = [mats.foliageLush, mats.foliageOlive];
        const boughCount = 4;
        for (let b = 0; b < boughCount; b++) {
            const ang = (b / boughCount) * Math.PI * 2 + 0.35 + (rand() - 0.5) * 0.3;
            const bLen = (4.8 + rand() * 1.6) * scale;
            const bough = new THREE.Mesh(
                new THREE.CylinderGeometry(0.22 * scale, 0.42 * scale, bLen, 7),
                mats.barkOak
            );
            const startY = trunkH * (0.72 + b * 0.05);
            bough.position.set(
                Math.cos(ang) * bLen * 0.36,
                startY + bLen * 0.25,
                Math.sin(ang) * bLen * 0.36
            );
            bough.rotation.z = -Math.cos(ang) * 0.78;
            bough.rotation.x = Math.sin(ang) * 0.78;
            enableShadow(bough);
            group.add(bough);
            trunkMeshes.push(bough);
            allMeshes.push(bough);

            const crownR = (3.4 + rand() * 1.1) * scale;
            const crown = new THREE.Mesh(
                new THREE.DodecahedronGeometry(crownR, 1),
                canopyMats[b % canopyMats.length]
            );
            crown.scale.set(1.15, 0.78, 1.15);
            crown.position.set(
                Math.cos(ang) * bLen * 0.72,
                startY + bLen * 0.55 + crownR * 0.25,
                Math.sin(ang) * bLen * 0.72
            );
            enableShadow(crown);
            group.add(crown);
            allMeshes.push(crown);
        }

        const topCrown = new THREE.Mesh(
            new THREE.DodecahedronGeometry(4.6 * scale, 1),
            mats.foliageLush
        );
        topCrown.scale.set(1.15, 0.85, 1.15);
        topCrown.position.set(0, trunkH + 3.2 * scale, 0);
        enableShadow(topCrown);
        group.add(topCrown);
        allMeshes.push(topCrown);
    } else if (variant === 'pine') {
        const trunkH = 10.5 * scale;
        const baseR = 0.46 * scale;
        trunkColliderRadius = baseR * 0.95;
        trunkColliderHeight = trunkH * 0.7;

        const trunk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.12 * scale, baseR, trunkH, 8),
            mats.barkPine
        );
        trunk.position.y = trunkH * 0.5;
        enableShadow(trunk);
        group.add(trunk);
        trunkMeshes.push(trunk);
        allMeshes.push(trunk);

        const roots = new THREE.Mesh(
            new THREE.CylinderGeometry(baseR * 0.9, baseR * 1.45, 0.9 * scale, 7),
            mats.barkPine
        );
        roots.position.y = 0.45 * scale;
        enableShadow(roots);
        group.add(roots);
        trunkMeshes.push(roots);
        allMeshes.push(roots);

        const tiers = 5;
        for (let t = 0; t < tiers; t++) {
            const frac = t / (tiers - 1);
            const coneR = THREE.MathUtils.lerp(3.1, 1.05, frac) * scale;
            const coneH = THREE.MathUtils.lerp(3.2, 2.3, frac) * scale;
            const cone = new THREE.Mesh(
                new THREE.ConeGeometry(coneR, coneH, 8),
                mats.foliageDarkPine
            );
            cone.position.y = (3.2 + t * 1.75) * scale;
            cone.rotation.y = t * 0.6;
            enableShadow(cone);
            group.add(cone);
            allMeshes.push(cone);
        }
    } else if (variant === 'oak') {
        const trunkH = 4.4 * scale;
        const baseR = 0.48 * scale;
        trunkColliderRadius = baseR * 0.95;
        trunkColliderHeight = trunkH;

        const trunk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.28 * scale, baseR, trunkH, 8),
            mats.barkOak
        );
        trunk.position.y = trunkH * 0.5;
        enableShadow(trunk);
        group.add(trunk);
        trunkMeshes.push(trunk);
        allMeshes.push(trunk);

        for (let b = 0; b < 2; b++) {
            const ang = b * Math.PI + (rand() - 0.5) * 0.7;
            const limb = new THREE.Mesh(
                new THREE.CylinderGeometry(0.14 * scale, 0.24 * scale, 2.5 * scale, 6),
                mats.barkOak
            );
            limb.position.set(Math.cos(ang) * 0.75 * scale, trunkH + 0.65 * scale, Math.sin(ang) * 0.75 * scale);
            limb.rotation.z = -Math.cos(ang) * 0.55;
            limb.rotation.x = Math.sin(ang) * 0.55;
            enableShadow(limb);
            group.add(limb);
            trunkMeshes.push(limb);
            allMeshes.push(limb);
        }

        const leafMat = rand() > 0.45 ? mats.foliageLush : mats.foliageOlive;
        const offsets: [number, number, number, number][] = [
            [0, trunkH + 2.2 * scale, 0, 2.45 * scale],
            [1.35 * scale, trunkH + 1.45 * scale, 0.6 * scale, 1.85 * scale],
            [-1.25 * scale, trunkH + 1.65 * scale, -0.7 * scale, 1.9 * scale],
            [0.25 * scale, trunkH + 3.2 * scale, -0.35 * scale, 1.65 * scale]
        ];
        offsets.forEach(([ox, oy, oz, rad]) => {
            const foliage = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 1), leafMat);
            foliage.scale.set(1.1, 0.85, 1.05);
            foliage.position.set(ox, oy, oz);
            enableShadow(foliage);
            group.add(foliage);
            allMeshes.push(foliage);
        });
    } else {
        const trunkH = 6.2 * scale;
        const baseR = 0.44 * scale;
        trunkColliderRadius = baseR * 0.95;
        trunkColliderHeight = trunkH;

        const trunk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.16 * scale, baseR, trunkH, 7),
            mats.barkDead
        );
        trunk.position.y = trunkH * 0.5;
        trunk.rotation.z = (rand() - 0.5) * 0.12;
        enableShadow(trunk);
        group.add(trunk);
        trunkMeshes.push(trunk);
        allMeshes.push(trunk);

        for (let b = 0; b < 3; b++) {
            const ang = (b / 3) * Math.PI * 2 + rand() * 0.6;
            const limbLen = (1.8 + rand() * 1.3) * scale;
            const limb = new THREE.Mesh(
                new THREE.CylinderGeometry(0.06 * scale, 0.15 * scale, limbLen, 5),
                mats.barkDead
            );
            const limbY = trunkH * (0.48 + b * 0.16);
            limb.position.set(Math.cos(ang) * limbLen * 0.35, limbY, Math.sin(ang) * limbLen * 0.35);
            limb.rotation.z = -Math.cos(ang) * 0.85;
            limb.rotation.x = Math.sin(ang) * 0.85;
            enableShadow(limb);
            group.add(limb);
            trunkMeshes.push(limb);
            allMeshes.push(limb);
        }
    }

    const trunkCollider = addColliderBox(
        colliders,
        x,
        baseY + trunkColliderHeight * 0.5,
        z,
        trunkColliderRadius * 1.9,
        trunkColliderHeight,
        trunkColliderRadius * 1.9,
        'trunk'
    );

    const baseHp =
        variant === 'giant_oak' ? 520 :
        variant === 'dead_tree' ? 160 :
        250;
    const maxHp = Math.round(baseHp * BREAKABLE_HP_SCALE);

    const propDef: DestructiblePropDef = {
        localId: 'tree',
        kind: 'tree',
        maxHp,
        meshes: allMeshes,
        colliders: [trunkCollider],
        particleColor: 0x5c3e26
    };

    return { group, trunkMeshes, allMeshes, propDef };
}
