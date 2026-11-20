import * as THREE from 'three';
import type { SkySystemHandle, CelestialState } from './environment/SkySystem';
import type { CloudSystemHandle } from './environment/CloudSystem';
import type { WorldCollider } from './environment/WorldCollision';
import type { ChunkWorldManager } from './environment/ChunkWorldManager';
import type { PlayerModelResult } from './entities/PlayerModelFactory';

class Globals {
    scene!: THREE.Scene;
    camera!: THREE.PerspectiveCamera;
    renderer!: THREE.WebGLRenderer;
    yawObj!: THREE.Object3D;
    pitchObj!: THREE.Object3D;
    cameraRecoilObj!: THREE.Object3D;
    viewmodel!: THREE.Group;
    currentWeaponMesh: THREE.Group | THREE.Object3D | null = null;
    localPlayerBody: PlayerModelResult | null = null;
    stationMesh!: THREE.Mesh;
    stationPos: THREE.Vector3 = new THREE.Vector3(10, 1.5, -10);
    stationLight!: THREE.PointLight;
    raycaster: THREE.Raycaster = new THREE.Raycaster();
    environmentMeshes: THREE.Object3D[] = [];
    worldColliders: WorldCollider[] = [];
    worldPropsGroup: THREE.Group | null = null;
    grassInstancedMesh: THREE.InstancedMesh | null = null;
    chunkWorld: ChunkWorldManager | null = null;
    dirLight!: THREE.DirectionalLight;
    hemiLight!: THREE.HemisphereLight;
    ambientLight!: THREE.AmbientLight;
    gunAmbientLight!: THREE.AmbientLight;
    skySphere!: THREE.Mesh;
    skySystem: SkySystemHandle | null = null;
    cloudSystem: CloudSystemHandle | null = null;
    shadowMapSize: number = 2048;
    lastCelestialState: CelestialState | null = null;
    dayTimer: number = 0;
    composer: any = null;
    
    // Audio Context
    audioCtx: any = null;
    buffGun: any = null;
    buffSniper: any = null;
    buffPistol: any = null;
    buffAK47: any = null;
    buffShotgun: any = null;
    buffRifle: any = null;
    buffMinigun: any = null;
    weaponBuffs: Record<string, AudioBuffer> = {};
    envMapTexture: THREE.Texture | null = null;
}

export const globals = new Globals();
