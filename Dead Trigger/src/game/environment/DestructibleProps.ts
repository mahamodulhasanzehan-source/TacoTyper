import * as THREE from 'three';
import { WorldCollider } from './WorldCollision';

export type DestructibleKind =
    | 'pillar'
    | 'wall'
    | 'roof'
    | 'slab'
    | 'car'
    | 'tree'
    | 'crate'
    | 'barrier';

export interface DestructiblePropDef {
    localId: string;
    kind: DestructibleKind;
    maxHp: number;
    meshes: THREE.Object3D[];
    colliders: WorldCollider[];
    particleColor: number;
}

export interface DestructibleProp {
    id: string;
    chunkKey: string;
    kind: DestructibleKind;
    hp: number;
    maxHp: number;
    meshes: THREE.Object3D[];
    colliders: WorldCollider[];
    particleColor: number;
    destroyed: boolean;
    crackOverlays: THREE.Mesh[];
    clonedMaterials: THREE.MeshStandardMaterial[];
    worldCenter: THREE.Vector3;
    approxRadius: number;
}

const _tmpBox = new THREE.Box3();
const _tmpSize = new THREE.Vector3();

export function computePropWorldBounds(meshes: THREE.Object3D[]): { center: THREE.Vector3; radius: number } {
    const overall = new THREE.Box3();
    for (let i = 0; i < meshes.length; i++) {
        let root: THREE.Object3D = meshes[i];
        while (root.parent) root = root.parent;
        root.updateMatrixWorld(true);
        _tmpBox.setFromObject(meshes[i]);
        overall.union(_tmpBox);
    }
    if (overall.isEmpty()) {
        return { center: new THREE.Vector3(), radius: 1.0 };
    }
    const center = new THREE.Vector3();
    overall.getCenter(center);
    overall.getSize(_tmpSize);
    const radius = Math.max(0.5, _tmpSize.length() * 0.5);
    return { center, radius };
}

export function applyPropDamageVisuals(
    prop: DestructibleProp,
    crackMaterials: THREE.MeshBasicMaterial[]
): void {
    if (prop.destroyed || prop.maxHp <= 0) return;
    const ratio = Math.max(0, Math.min(1, prop.hp / prop.maxHp));
    if (ratio >= 0.999) return;

    const dmgFrac = 1 - ratio;
    const stage = Math.min(crackMaterials.length - 1, Math.floor(dmgFrac * crackMaterials.length));
    const crackMat = crackMaterials[stage];

    if (prop.crackOverlays.length === 0) {
        for (let i = 0; i < prop.meshes.length; i++) {
            const target = prop.meshes[i];
            if (!(target instanceof THREE.Mesh)) continue;
            if (target.material instanceof THREE.MeshStandardMaterial) {
                const cloned = target.material.clone();
                cloned.userData.baseColorHex = cloned.color.getHex();
                target.material = cloned;
                prop.clonedMaterials.push(cloned);
            }
            const overlay = new THREE.Mesh(target.geometry, crackMat);
            overlay.scale.setScalar(1.012);
            overlay.raycast = () => {};
            target.add(overlay);
            prop.crackOverlays.push(overlay);
        }
    } else {
        for (let i = 0; i < prop.crackOverlays.length; i++) {
            prop.crackOverlays[i].material = crackMat;
        }
    }

    const darkFactor = 1 - dmgFrac * 0.42;
    for (let i = 0; i < prop.clonedMaterials.length; i++) {
        const mat = prop.clonedMaterials[i];
        const baseHex = mat.userData.baseColorHex;
        if (baseHex !== undefined) {
            mat.color.setHex(baseHex).multiplyScalar(darkFactor);
        }
    }
}

export function removePropFromScene(prop: DestructibleProp): void {
    prop.destroyed = true;
    for (let i = 0; i < prop.colliders.length; i++) {
        prop.colliders[i].active = false;
    }
    for (let i = 0; i < prop.crackOverlays.length; i++) {
        const ov = prop.crackOverlays[i];
        ov.parent?.remove(ov);
    }
    prop.crackOverlays.length = 0;

    for (let i = 0; i < prop.meshes.length; i++) {
        const m = prop.meshes[i];
        m.parent?.remove(m);
    }

    for (let i = 0; i < prop.clonedMaterials.length; i++) {
        prop.clonedMaterials[i].dispose();
    }
    prop.clonedMaterials.length = 0;
}
