import * as THREE from 'three';
import { CelestialState } from './SkySystem';

export interface LightingParams {
    castShadows: boolean;
    isMoonPhase: boolean;
    dirLightColor: THREE.Color;
    dirLightIntensity: number;
    hemiSkyColor: THREE.Color;
    hemiGroundColor: THREE.Color;
    hemiIntensity: number;
    ambientColor: THREE.Color;
    ambientIntensity: number;
    gunAmbientColor: THREE.Color;
    gunAmbientIntensity: number;
    envMapIntensity: number;
    worldExposureMultiplier: number;
    gunExposureMultiplier: number;
    fogDensity: number;
    stationNightFactor: number;
}

export function isSoftwareWebGL(renderer: THREE.WebGLRenderer): boolean {
    try {
        const gl = renderer.getContext();
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        const rawRenderer = dbg
            ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '')
            : String(gl.getParameter(gl.RENDERER) || '');
        return /swiftshader|llvmpipe|softpipe|software/i.test(rawRenderer);
    } catch {
        return false;
    }
}

export function snapShadowTarget(
    playerPos: { x: number; z: number },
    frustumHalfSize: number,
    shadowMapSize: number
): { x: number; z: number } {
    const texelWorldSize = (frustumHalfSize * 2) / Math.max(1, shadowMapSize);
    return {
        x: Math.round(playerPos.x / texelWorldSize) * texelWorldSize,
        z: Math.round(playerPos.z / texelWorldSize) * texelWorldSize
    };
}

export function computeClampedShadowDirection(
    celestialDir: THREE.Vector3,
    minElevation = 0.16
): THREE.Vector3 {
    const clamped = celestialDir.clone();
    if (clamped.y < minElevation) {
        clamped.y = minElevation;
    }
    return clamped.normalize();
}

export function computeLightingParams(
    celestial: CelestialState,
    performanceMode: boolean,
    gunBrightness: number
): LightingParams {
    if (performanceMode) {
        // Classic pre-rework lighting: uniform white ambient + unshadowed directional light, no hemisphere/envmap tinting
        const baseGun = Math.max(0, gunBrightness - 1);
        return {
            castShadows: false,
            isMoonPhase: celestial.sunHeight < -0.04,
            dirLightColor: new THREE.Color(0xffffff),
            dirLightIntensity: THREE.MathUtils.lerp(0.35, 1.4, celestial.dayFactor),
            hemiSkyColor: new THREE.Color(0xffffff),
            hemiGroundColor: new THREE.Color(0xffffff),
            hemiIntensity: 0,
            ambientColor: new THREE.Color(0xffffff),
            ambientIntensity: THREE.MathUtils.lerp(0.28, 0.72, celestial.dayFactor),
            gunAmbientColor: new THREE.Color(0xffffff),
            gunAmbientIntensity: baseGun,
            envMapIntensity: 0,
            worldExposureMultiplier: 1.0,
            gunExposureMultiplier: 1.0,
            fogDensity: 0.0017,
            stationNightFactor: 0
        };
    }

    const isMoonPhase = celestial.sunHeight < -0.04;

    const sunDayCol = new THREE.Color(0xfff4df);
    const sunSunsetCol = new THREE.Color(0xff8c42);
    const moonCol = new THREE.Color(0x88b0f0);

    let dirLightColor: THREE.Color;
    let dirLightIntensity: number;

    if (!isMoonPhase) {
        const sunElev = THREE.MathUtils.smoothstep(celestial.sunHeight, -0.04, 0.35);
        dirLightColor = sunSunsetCol.clone().lerp(sunDayCol, THREE.MathUtils.smoothstep(celestial.sunHeight, 0.0, 0.38));
        dirLightIntensity = THREE.MathUtils.lerp(0.65, 2.75, sunElev);
    } else {
        const moonElev = THREE.MathUtils.smoothstep(celestial.moonHeight, -0.04, 0.35);
        dirLightColor = moonCol.clone();
        dirLightIntensity = THREE.MathUtils.lerp(0.38, 1.15, moonElev);
    }

    const dayHemiSky = new THREE.Color(0x8bc2ff);
    const sunsetHemiSky = new THREE.Color(0xc97b63);
    const nightHemiSky = new THREE.Color(0x1f3561);

    const dayHemiGround = new THREE.Color(0x28401d);
    const sunsetHemiGround = new THREE.Color(0x261d18);
    const nightHemiGround = new THREE.Color(0x0b121c);

    const hemiSkyColor = nightHemiSky
        .clone()
        .lerp(dayHemiSky, celestial.dayFactor)
        .lerp(sunsetHemiSky, celestial.twilightFactor * 0.55);

    const hemiGroundColor = nightHemiGround
        .clone()
        .lerp(dayHemiGround, celestial.dayFactor)
        .lerp(sunsetHemiGround, celestial.twilightFactor * 0.5);

    const hemiIntensity = THREE.MathUtils.lerp(0.32, 0.62, celestial.dayFactor);

    const ambientColor = nightHemiSky.clone().lerp(new THREE.Color(0xffffff), celestial.dayFactor);
    const ambientIntensity = THREE.MathUtils.lerp(0.08, 0.16, celestial.dayFactor);

    const baseGun = Math.max(0, gunBrightness - 1);
    const gunAmbientColor = nightHemiSky.clone().lerp(new THREE.Color(0xffffff), celestial.dayFactor);
    const gunAmbientIntensity = baseGun * THREE.MathUtils.lerp(0.22, 1.0, celestial.dayFactor);

    const envMapIntensity = THREE.MathUtils.lerp(0.22, 1.0, celestial.dayFactor);
    const worldExposureMultiplier = THREE.MathUtils.lerp(0.42, 1.0, THREE.MathUtils.smoothstep(celestial.sunHeight, -0.25, 0.22));
    const gunExposureMultiplier = THREE.MathUtils.lerp(0.48, 1.0, THREE.MathUtils.smoothstep(celestial.sunHeight, -0.25, 0.22));
    const fogDensity = THREE.MathUtils.lerp(0.0024, 0.0017, celestial.dayFactor);

    return {
        castShadows: true,
        isMoonPhase,
        dirLightColor,
        dirLightIntensity,
        hemiSkyColor,
        hemiGroundColor,
        hemiIntensity,
        ambientColor,
        ambientIntensity,
        gunAmbientColor,
        gunAmbientIntensity,
        envMapIntensity,
        worldExposureMultiplier,
        gunExposureMultiplier,
        fogDensity,
        stationNightFactor: celestial.nightFactor
    };
}

export function createProceduralSkyEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;

    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#143866');
    grad.addColorStop(0.32, '#4a88cf');
    grad.addColorStop(0.47, '#bdd7f0');
    grad.addColorStop(0.5, '#dde8f2');
    grad.addColorStop(0.52, '#2d4521');
    grad.addColorStop(0.75, '#1d3115');
    grad.addColorStop(1.0, '#0a1209');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    // Specular solar highlight in reflection map for crisp metallic gun/armor glints
    const sunGrad = ctx.createRadialGradient(140, 72, 2, 140, 72, 42);
    sunGrad.addColorStop(0, 'rgba(255, 250, 232, 0.95)');
    sunGrad.addColorStop(0.35, 'rgba(255, 225, 175, 0.45)');
    sunGrad.addColorStop(1, 'rgba(255, 225, 175, 0.0)');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(140, 72, 42, 0, Math.PI * 2);
    ctx.fill();

    const equirectTex = new THREE.CanvasTexture(canvas);
    equirectTex.mapping = THREE.EquirectangularReflectionMapping;
    equirectTex.colorSpace = THREE.SRGBColorSpace;

    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envRT = pmrem.fromEquirectangular(equirectTex);
    equirectTex.dispose();
    pmrem.dispose();
    return envRT.texture;
}

export function createProceduralGrassTexture(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#385729';
    ctx.fillRect(0, 0, size, size);

    let seed = 9187;
    const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 2400; i++) {
        const x = rand() * size;
        const y = rand() * size;
        const shade = rand();
        ctx.fillStyle = shade > 0.65
            ? 'rgba(84, 122, 54, 0.45)'
            : shade > 0.3
            ? 'rgba(42, 68, 28, 0.48)'
            : 'rgba(65, 92, 42, 0.4)';
        ctx.fillRect(x, y, 2 + rand() * 3, 4 + rand() * 5);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(50, 50);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

export function enableEntityShadows(root: THREE.Object3D, cast = true, receive = true) {
    root.traverse((child: any) => {
        if (!child.isMesh) return;
        const mat = child.material;
        const isUnlitOrOverlay =
            mat instanceof THREE.MeshBasicMaterial &&
            (mat.transparent || child.geometry?.type === 'CircleGeometry' || child.geometry?.type === 'PlaneGeometry');
        if (isUnlitOrOverlay) {
            if (child.geometry?.type === 'CircleGeometry' && mat.color?.getHex?.() === 0x000000) {
                if (child.userData.originalShadowOpacity === undefined) {
                    child.userData.originalShadowOpacity = mat.opacity;
                }
                child.userData.isContactShadowDisk = true;
                mat.opacity = Math.min(mat.opacity, 0.14);
            }
            return;
        }
        child.castShadow = cast;
        child.receiveShadow = receive;
    });
}

export const SHADOW_FRUSTUM_HALF = 46;

export function configureRendererAndShadowLights(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene
): {
    shadowMapSize: number;
    dirLight: THREE.DirectionalLight;
    hemiLight: THREE.HemisphereLight;
    ambientLight: THREE.AmbientLight;
} {
    const softGL = isSoftwareWebGL(renderer);
    const shadowMapSize = softGL ? 1024 : 2048;

    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = true;

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.25);
    ambientLight.layers.enableAll();
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(0x8bc2ff, 0x2e4a22, 0.85);
    hemiLight.position.set(0, 50, 0);
    hemiLight.layers.enableAll();
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xfff4df, 2.2);
    dirLight.position.set(60, 100, 35);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = shadowMapSize;
    dirLight.shadow.mapSize.height = shadowMapSize;
    dirLight.shadow.camera.left = -SHADOW_FRUSTUM_HALF;
    dirLight.shadow.camera.right = SHADOW_FRUSTUM_HALF;
    dirLight.shadow.camera.top = SHADOW_FRUSTUM_HALF;
    dirLight.shadow.camera.bottom = -SHADOW_FRUSTUM_HALF;
    dirLight.shadow.camera.near = 1;
    dirLight.shadow.camera.far = 260;
    dirLight.shadow.bias = -0.0005;
    dirLight.shadow.normalBias = 0.035;
    dirLight.layers.enableAll();
    scene.add(dirLight);
    scene.add(dirLight.target);

    return { shadowMapSize, dirLight, hemiLight, ambientLight };
}
