import * as THREE from 'three';
import { CelestialState } from './SkySystem';

export interface CloudSystemHandle {
    cloudMesh: THREE.Mesh;
    update: (celestial: CelestialState, elapsedSec: number, cameraPos: THREE.Vector3) => void;
    dispose: () => void;
}

function hash2Periodic(ix: number, iy: number, period: number, seed: number): number {
    const x = ((ix % period) + period) % period;
    const y = ((iy % period) + period) % period;
    const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
    return n - Math.floor(n);
}

function periodicValueNoise(u: number, v: number, period: number, seed: number): number {
    const fx = u * period;
    const fy = v * period;
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const tx = fx - ix;
    const ty = fy - iy;
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);

    const a = hash2Periodic(ix, iy, period, seed);
    const b = hash2Periodic(ix + 1, iy, period, seed);
    const c = hash2Periodic(ix, iy + 1, period, seed);
    const d = hash2Periodic(ix + 1, iy + 1, period, seed);

    return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
}

function periodicFbm(u: number, v: number, basePeriod: number, octaves: number, seed: number): number {
    let sum = 0;
    let amp = 0.5;
    let norm = 0;
    let period = basePeriod;
    for (let i = 0; i < octaves; i++) {
        sum += amp * periodicValueNoise(u, v, period, seed + i * 19.3);
        norm += amp;
        amp *= 0.5;
        period *= 2;
    }
    return sum / norm;
}

// Tileable Worley cellular "billow" noise (1.0 at puff centers -> 0.0 at valleys) for realistic cumulus blobs
function periodicWorleyBillow(u: number, v: number, cells: number, seed: number): number {
    const fx = u * cells;
    const fy = v * cells;
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    let minDistSq = 4.0;

    for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
            const cx = ix + dx;
            const cy = iy + dy;
            const jx = 0.15 + 0.7 * hash2Periodic(cx, cy, cells, seed);
            const jy = 0.15 + 0.7 * hash2Periodic(cx, cy, cells, seed + 53.1);
            const px = cx + jx - fx;
            const py = cy + jy - fy;
            const dSq = px * px + py * py;
            if (dSq < minDistSq) minDistSq = dSq;
        }
    }
    const dist = Math.min(1.0, Math.sqrt(minDistSq));
    // Smooth dome curve so blobs merge naturally
    const inv = 1.0 - dist;
    return inv * inv * (3.0 - 2.0 * inv);
}

// Pre-bake a seamless 512x512 RGBA texture combining macro FBM, Worley cumulus puffs, soft edge detail, and warp
function createProceduralCloudNoiseTexture(size = 512): THREE.DataTexture {
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
        const v = y / size;
        for (let x = 0; x < size; x++) {
            const u = x / size;
            const macro = periodicFbm(u, v, 3, 4, 3.0);
            const billow =
                periodicWorleyBillow(u, v, 5, 11.0) * 0.65 +
                periodicWorleyBillow(u + 0.23, v + 0.41, 10, 29.0) * 0.35;
            const softEdge = periodicFbm(u + 0.17, v + 0.61, 8, 3, 47.0);
            const warp = periodicFbm(u + 0.53, v + 0.29, 3, 2, 83.0);

            const idx = (y * size + x) * 4;
            data[idx] = Math.round(macro * 255);
            data[idx + 1] = Math.round(billow * 255);
            data[idx + 2] = Math.round(softEdge * 255);
            data[idx + 3] = Math.round(warp * 255);
        }
    }
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    return tex;
}

const CLOUD_VERTEX_SHADER = /* glsl */ `
varying vec3 vWorldPos;

void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const CLOUD_FRAGMENT_SHADER = /* glsl */ `
uniform sampler2D uNoiseMap;
uniform float uTime;
uniform vec3 uCameraPos;
uniform vec3 uLightDir;
uniform vec3 uLightColor;
uniform vec3 uAmbientColor;
uniform vec3 uHorizonColor;
uniform float uCloudAltitude;
uniform float uTwilightFactor;
uniform float uNightFactor;

varying vec3 vWorldPos;

// Incommensurate rotated sampling eliminates all visible tiling across the entire sky
float sampleCumulusField(vec2 xz, vec2 wind) {
    // Organic domain warp so clouds never align to grid axes
    vec2 warpUv = xz * 0.00042 + wind * 0.6;
    vec2 warpSample = vec2(
        texture2D(uNoiseMap, warpUv).a,
        texture2D(uNoiseMap, warpUv + vec2(0.37, 0.71)).a
    ) - 0.5;
    vec2 p = xz + warpSample * 135.0;

    // Layer A & Layer B use incommensurate scales + 37-deg rotation -> >10km non-repeating period
    vec2 uvA = p * 0.00085 + wind;
    vec2 rotP = vec2(p.x * 0.7986 - p.y * 0.6018, p.x * 0.6018 + p.y * 0.7986);
    vec2 uvB = rotP * 0.00138 + wind * 0.72 + vec2(0.41, 0.27);

    vec4 nA = texture2D(uNoiseMap, uvA);
    vec4 nB = texture2D(uNoiseMap, uvB);

    // Big cohesive cumulus blobs (Worley billow puffs + macro cluster envelope)
    float macroCluster = nA.r * 0.56 + nB.r * 0.44;
    float blobPuffs = nA.g * 0.55 + nB.g * 0.45;
    float softFringe = nA.b * 0.55 + nB.b * 0.45;

    float baseField = macroCluster * 0.48 + blobPuffs * 0.52;
    // Sculpt billowing edges while preserving solid puffy blob interiors
    float edgeSoftness = mix(0.16, 0.03, smoothstep(0.38, 0.62, baseField));
    float field = baseField + (softFringe - 0.5) * edgeSoftness;

    return smoothstep(0.39, 0.64, field);
}

void main() {
    vec3 rayVec = vWorldPos - uCameraPos;
    float planeDist = length(rayVec);
    vec3 rayDir = rayVec / max(planeDist, 0.001);

    if (rayDir.y <= 0.015) discard;

    vec2 wind = vec2(uTime * 0.0011, uTime * 0.00045);
    vec3 lightDir = normalize(uLightDir);
    float cosTheta = max(dot(rayDir, lightDir), 0.0);

    // Single-deck continuous 3D heightfield (zero discrete pancake slices / double-layering)
    float hBase = sampleCumulusField(vWorldPos.xz, wind);
    if (hBase < 0.005) discard;

    // Gentle 3D puff displacement along view ray proportional to cloud thickness
    float puffScale = clamp(18.0 / max(rayDir.y, 0.30), 0.0, 46.0);
    vec2 puffedXZ = vWorldPos.xz + rayDir.xz * (hBase * puffScale);
    float density = mix(hBase, sampleCumulusField(puffedXZ, wind), 0.65);

    if (density < 0.01) discard;

    // Directional self-shadowing through the cumulus blob toward the active Sun or Moon
    float shadowNear = sampleCumulusField(puffedXZ + lightDir.xz * 24.0, wind);
    float shadowFar = sampleCumulusField(puffedXZ + lightDir.xz * 56.0, wind);
    float lightOcclusion = shadowNear * 0.65 + shadowFar * 0.35;
    float sunTransmittance = exp(-lightOcclusion * 1.55);

    // Sunlit top/rim vs shadowed cloud belly gradient
    float topExposure = smoothstep(0.04, 0.78, density);
    float directLit = mix(0.34, 1.24, sunTransmittance * (0.42 + 0.58 * topExposure));

    // Soft silver lining / Mie forward scatter when clouds pass near the Sun or Moon
    float edgeMask = 1.0 - smoothstep(0.32, 0.90, density);
    float silverLining = (pow(cosTheta, 6.0) * 0.65 + pow(cosTheta, 28.0) * 1.15) * (0.45 + 0.55 * edgeMask);

    vec3 cloudShaded = uAmbientColor * mix(0.95, 0.50, topExposure)
        + uLightColor * (directLit + silverLining * sunTransmittance);

    // Smooth atmospheric perspective blend into sky horizon color at far distances
    float horizDist = length(vWorldPos.xz - uCameraPos.xz);
    float horizonFade = 1.0 - smoothstep(340.0, 900.0, horizDist);
    vec3 finalColor = mix(uHorizonColor, cloudShaded, 0.58 + 0.42 * horizonFade);

    finalColor += vec3(0.95, 0.42, 0.18) * uTwilightFactor * pow(cosTheta, 3.0) * 0.32;

    // Crisp creamy cumulus blobs with soft outer edges
    float alpha = smoothstep(0.01, 0.30, density) * horizonFade * mix(0.96, 0.74, uNightFactor);
    gl_FragColor = vec4(finalColor, clamp(alpha, 0.0, 0.96));
}
`;

export function createCloudSystem(scene: THREE.Scene, cloudAltitude = 92): CloudSystemHandle {
    const noiseTex = createProceduralCloudNoiseTexture(512);

    const cloudUniforms = {
        uNoiseMap: { value: noiseTex },
        uTime: { value: 0 },
        uCameraPos: { value: new THREE.Vector3() },
        uLightDir: { value: new THREE.Vector3(0.4, 0.8, 0.3) },
        uLightColor: { value: new THREE.Color(0xffffff) },
        uAmbientColor: { value: new THREE.Color(0x6e88aa) },
        uHorizonColor: { value: new THREE.Color(0x9ac6eb) },
        uCloudAltitude: { value: cloudAltitude },
        uTwilightFactor: { value: 0.0 },
        uNightFactor: { value: 0.0 }
    };

    const cloudGeo = new THREE.PlaneGeometry(1900, 1900, 1, 1);
    const cloudMat = new THREE.ShaderMaterial({
        uniforms: cloudUniforms,
        vertexShader: CLOUD_VERTEX_SHADER,
        fragmentShader: CLOUD_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false
    });

    const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
    cloudMesh.rotation.x = -Math.PI / 2;
    cloudMesh.position.set(0, cloudAltitude, 0);
    cloudMesh.renderOrder = -9;
    cloudMesh.frustumCulled = false;
    scene.add(cloudMesh);

    const activeDir = new THREE.Vector3();
    const dayLightCol = new THREE.Color(0xfff5e4);
    const sunsetLightCol = new THREE.Color(0xff924c);
    const moonLightCol = new THREE.Color(0x82a2e0);
    const dayAmbCol = new THREE.Color(0x7993b5);
    const sunsetAmbCol = new THREE.Color(0x694d66);
    const nightAmbCol = new THREE.Color(0x16223a);

    return {
        cloudMesh,
        update(celestial: CelestialState, elapsedSec: number, cameraPos: THREE.Vector3) {
            cloudMesh.position.set(cameraPos.x, cloudAltitude, cameraPos.z);

            cloudUniforms.uTime.value = elapsedSec;
            cloudUniforms.uCameraPos.value.copy(cameraPos);
            cloudUniforms.uHorizonColor.value.copy(celestial.skyHorizonColor);
            cloudUniforms.uTwilightFactor.value = celestial.twilightFactor;
            cloudUniforms.uNightFactor.value = celestial.nightFactor;

            if (celestial.sunHeight >= -0.04) {
                activeDir.copy(celestial.sunDir);
                cloudUniforms.uLightColor.value
                    .copy(dayLightCol)
                    .lerp(sunsetLightCol, celestial.twilightFactor * 0.85);
            } else {
                activeDir.copy(celestial.moonDir);
                cloudUniforms.uLightColor.value.copy(moonLightCol).multiplyScalar(0.75);
            }
            cloudUniforms.uLightDir.value.copy(activeDir).normalize();

            cloudUniforms.uAmbientColor.value
                .copy(nightAmbCol)
                .lerp(dayAmbCol, celestial.dayFactor)
                .lerp(sunsetAmbCol, celestial.twilightFactor * 0.65);
        },
        dispose() {
            scene.remove(cloudMesh);
            noiseTex.dispose();
            cloudGeo.dispose();
            cloudMat.dispose();
        }
    };
}
