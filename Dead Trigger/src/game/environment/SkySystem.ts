import * as THREE from 'three';

export interface CelestialState {
    timeRatio: number;
    sunAngle: number;
    sunHeight: number;
    sunDist: number;
    moonHeight: number;
    sunDir: THREE.Vector3;
    moonDir: THREE.Vector3;
    dayFactor: number;
    twilightFactor: number;
    nightFactor: number;
    skyZenithColor: THREE.Color;
    skyHorizonColor: THREE.Color;
    fogColor: THREE.Color;
}

export interface SkySystemHandle {
    skyGroup: THREE.Group;
    skyDome: THREE.Mesh;
    sunGroup: THREE.Group;
    moonGroup: THREE.Group;
    update: (celestial: CelestialState, elapsedSec: number, cameraPos: THREE.Vector3) => void;
    dispose: () => void;
}

export function computeSunAngleAndHeight(timeRatio: number) {
    const dayFraction = 2 / 3;
    let sunAngle: number;
    if (timeRatio < dayFraction) {
        sunAngle = (timeRatio / dayFraction) * Math.PI;
    } else {
        const nightProgress = (timeRatio - dayFraction) / (1 - dayFraction);
        sunAngle = Math.PI + nightProgress * Math.PI;
    }
    return {
        sunAngle,
        sunHeight: Math.sin(sunAngle),
        sunDist: Math.cos(sunAngle)
    };
}

export function computeCelestialState(timeRatio: number): CelestialState {
    const { sunAngle, sunHeight, sunDist } = computeSunAngleAndHeight(timeRatio);

    // Angled orbital plane: sweeps East->West while peaking in upper-forward sky for visible sun/moon and diagonal shadows
    const sunDir = new THREE.Vector3(
        sunDist * 0.88 + 0.28 * sunHeight,
        sunHeight * 0.56,
        -0.58 * sunHeight - 0.16
    ).normalize();

    // Moon orbits opposite sun height along a complementary diagonal arc
    const moonElevWave = -sunHeight;
    const moonDir = new THREE.Vector3(
        -sunDist * 0.88 - 0.30 * moonElevWave,
        moonElevWave * 0.56,
        -0.58 * moonElevWave - 0.16
    ).normalize();
    const moonHeight = moonDir.y;

    const dayFactor = THREE.MathUtils.smoothstep(sunHeight, -0.05, 0.28);
    const nightFactor = 1.0 - THREE.MathUtils.smoothstep(sunHeight, -0.22, 0.08);
    const twilightFactor = Math.exp(-Math.pow((sunHeight - 0.02) / 0.14, 2));

    const dayZenith = new THREE.Color(0x1f5ca8);
    const sunsetZenith = new THREE.Color(0x283566);
    const nightZenith = new THREE.Color(0x040713);

    const dayHorizon = new THREE.Color(0x9ac6eb);
    const sunsetHorizon = new THREE.Color(0xf28249);
    const nightHorizon = new THREE.Color(0x0d1629);

    const skyZenithColor = nightZenith.clone().lerp(dayZenith, dayFactor).lerp(sunsetZenith, twilightFactor * 0.55);
    const skyHorizonColor = nightHorizon.clone().lerp(dayHorizon, dayFactor).lerp(sunsetHorizon, twilightFactor * 0.78);
    const fogColor = skyHorizonColor.clone().lerp(skyZenithColor, 0.18);

    return {
        timeRatio,
        sunAngle,
        sunHeight,
        sunDist,
        moonHeight,
        sunDir,
        moonDir,
        dayFactor,
        twilightFactor,
        nightFactor,
        skyZenithColor,
        skyHorizonColor,
        fogColor
    };
}

function createMoonSurfaceTexture(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#cfd5df';
    ctx.fillRect(0, 0, size, size);

    // Deterministic seeded PRNG for consistent craters & maria
    let seed = 4219;
    const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
    };

    // Dark lunar maria patches
    for (let i = 0; i < 18; i++) {
        const x = rand() * size;
        const y = rand() * size;
        const r = 18 + rand() * 36;
        const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
        grad.addColorStop(0, 'rgba(92, 99, 112, 0.42)');
        grad.addColorStop(1, 'rgba(92, 99, 112, 0.0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
    }

    // Lunar craters with rim highlights
    for (let i = 0; i < 65; i++) {
        const x = rand() * size;
        const y = rand() * size;
        const r = 2 + rand() * 11;
        ctx.fillStyle = `rgba(85, 92, 105, ${0.18 + rand() * 0.25})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = `rgba(235, 240, 248, ${0.15 + rand() * 0.22})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(x - 0.6, y - 0.6, r, 0, Math.PI * 2);
        ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function createRadialGlowTexture(innerHex: string, midHex: string): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const cx = size / 2;
    const grad = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx);
    grad.addColorStop(0.0, innerHex);
    grad.addColorStop(0.24, midHex);
    grad.addColorStop(0.6, 'rgba(255,255,255,0.06)');
    grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

const SKY_VERTEX_SHADER = /* glsl */ `
varying vec3 vWorldDir;
void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform vec3 uZenithColor;
uniform vec3 uHorizonColor;
uniform float uDayFactor;
uniform float uTwilightFactor;
uniform float uNightFactor;
uniform float uTime;

varying vec3 vWorldDir;

float hash31(vec3 p) {
    p = fract(p * vec3(443.897, 441.423, 437.195));
    p += dot(p, p.yzx + 19.19);
    return fract((p.x + p.y) * p.z);
}

void main() {
    vec3 dir = normalize(vWorldDir);
    float up = clamp(dir.y, -0.2, 1.0);
    float horizonCurve = pow(1.0 - clamp(abs(dir.y), 0.0, 1.0), 3.2);

    // Base Rayleigh atmospheric gradient
    float zenithBlend = pow(clamp(up, 0.0, 1.0), 0.52);
    vec3 skyCol = mix(uHorizonColor, uZenithColor, zenithBlend);

    // Subtle below-horizon ground bounce so lower hemisphere never seams harshly
    if (dir.y < 0.0) {
        vec3 groundBounce = uHorizonColor * 0.45;
        skyCol = mix(uHorizonColor, groundBounce, clamp(-dir.y * 4.0, 0.0, 1.0));
    }

    // Mie solar forward scattering + warm sunset horizon glow
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float sunVis = smoothstep(-0.18, 0.12, uSunDir.y);
    vec3 sunMieCol = mix(vec3(1.0, 0.48, 0.18), vec3(1.0, 0.92, 0.78), uDayFactor);
    float sunHalo = pow(sunDot, 10.0) * 0.55 + pow(sunDot, 64.0) * 0.85;
    skyCol += sunMieCol * sunHalo * sunVis;

    // Sunset azimuthal band
    float sunsetBand = pow(sunDot, 2.2) * horizonCurve * uTwilightFactor;
    skyCol += vec3(1.0, 0.36, 0.14) * sunsetBand * 0.75;

    // Subtle moonlight atmospheric glow
    float moonDot = max(dot(dir, normalize(uMoonDir)), 0.0);
    float moonVis = smoothstep(-0.12, 0.15, uMoonDir.y);
    skyCol += vec3(0.32, 0.45, 0.72) * pow(moonDot, 16.0) * 0.32 * moonVis * uNightFactor;

    // Procedural twinkling starfield + faint Milky Way at night
    if (uNightFactor > 0.02 && dir.y > -0.02) {
        float horizonFade = smoothstep(-0.02, 0.22, dir.y);
        vec3 starGrid = floor(dir * 260.0);
        float rnd = hash31(starGrid);
        if (rnd > 0.993) {
            vec3 cellCenter = normalize(starGrid + 0.5);
            float angularDist = length(dir - cellCenter) * 260.0;
            float starCore = smoothstep(0.45, 0.0, angularDist);
            float twinkle = 0.65 + 0.35 * sin(uTime * (2.0 + rnd * 5.0) + rnd * 100.0);
            float brightness = smoothstep(0.993, 1.0, rnd) * twinkle * starCore;
            vec3 starTint = mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.92, 0.78), fract(rnd * 73.1));
            skyCol += starTint * brightness * 2.4 * uNightFactor * horizonFade;
        }

        // Faint Milky Way dust band across night zenith
        float galacticBand = exp(-pow((dir.x * 0.45 + dir.z * 0.75 - dir.y * 0.35), 2.0) * 14.0);
        skyCol += vec3(0.05, 0.07, 0.13) * galacticBand * uNightFactor * horizonFade;
    }

    gl_FragColor = vec4(skyCol, 1.0);
}
`;

export function createSkySystem(scene: THREE.Scene): SkySystemHandle {
    const skyGroup = new THREE.Group();
    skyGroup.name = 'SkySystem';
    scene.add(skyGroup);

    const skyUniforms = {
        uSunDir: { value: new THREE.Vector3(0, 1, 0) },
        uMoonDir: { value: new THREE.Vector3(0, -1, 0) },
        uZenithColor: { value: new THREE.Color(0x1f5ca8) },
        uHorizonColor: { value: new THREE.Color(0x9ac6eb) },
        uDayFactor: { value: 1.0 },
        uTwilightFactor: { value: 0.0 },
        uNightFactor: { value: 0.0 },
        uTime: { value: 0.0 }
    };

    const skyGeo = new THREE.SphereGeometry(480, 48, 32);
    const skyMat = new THREE.ShaderMaterial({
        uniforms: skyUniforms,
        vertexShader: SKY_VERTEX_SHADER,
        fragmentShader: SKY_FRAGMENT_SHADER,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false
    });
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    skyDome.renderOrder = -20;
    skyGroup.add(skyDome);

    // Sun celestial body + atmospheric corona
    const sunGroup = new THREE.Group();
    const sunDiscGeo = new THREE.SphereGeometry(13, 24, 24);
    const sunDiscMat = new THREE.MeshBasicMaterial({
        color: 0xfff5dc,
        fog: false,
        toneMapped: false
    });
    const sunDisc = new THREE.Mesh(sunDiscGeo, sunDiscMat);
    sunDisc.renderOrder = -18;
    sunGroup.add(sunDisc);

    const sunGlowTex = createRadialGlowTexture('rgba(255,250,225,0.95)', 'rgba(255,195,105,0.45)');
    const sunGlowMat = new THREE.SpriteMaterial({
        map: sunGlowTex,
        color: 0xffdf99,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false
    });
    const sunCorona = new THREE.Sprite(sunGlowMat);
    sunCorona.scale.set(125, 125, 1);
    sunCorona.renderOrder = -17;
    sunGroup.add(sunCorona);
    skyGroup.add(sunGroup);

    // Moon celestial body with cratered surface + silver-blue halo
    const moonGroup = new THREE.Group();
    const moonTex = createMoonSurfaceTexture();
    const moonGeo = new THREE.SphereGeometry(11.5, 24, 24);
    const moonMat = new THREE.MeshStandardMaterial({
        map: moonTex,
        color: 0xeef3fc,
        emissive: new THREE.Color(0x9cb8ea),
        emissiveMap: moonTex,
        emissiveIntensity: 1.05,
        roughness: 0.92,
        metalness: 0.0,
        fog: false
    });
    const moonDisc = new THREE.Mesh(moonGeo, moonMat);
    moonDisc.renderOrder = -18;
    moonGroup.add(moonDisc);

    const moonGlowTex = createRadialGlowTexture('rgba(220,235,255,0.72)', 'rgba(135,175,245,0.26)');
    const moonGlowMat = new THREE.SpriteMaterial({
        map: moonGlowTex,
        color: 0xb2ccfa,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false
    });
    const moonHalo = new THREE.Sprite(moonGlowMat);
    moonHalo.scale.set(72, 72, 1);
    moonHalo.renderOrder = -17;
    moonGroup.add(moonHalo);
    skyGroup.add(moonGroup);

    const CELESTIAL_RADIUS = 350;

    return {
        skyGroup,
        skyDome,
        sunGroup,
        moonGroup,
        update(celestial: CelestialState, elapsedSec: number, cameraPos: THREE.Vector3) {
            skyGroup.position.set(cameraPos.x, 0, cameraPos.z);

            skyUniforms.uSunDir.value.copy(celestial.sunDir);
            skyUniforms.uMoonDir.value.copy(celestial.moonDir);
            skyUniforms.uZenithColor.value.copy(celestial.skyZenithColor);
            skyUniforms.uHorizonColor.value.copy(celestial.skyHorizonColor);
            skyUniforms.uDayFactor.value = celestial.dayFactor;
            skyUniforms.uTwilightFactor.value = celestial.twilightFactor;
            skyUniforms.uNightFactor.value = celestial.nightFactor;
            skyUniforms.uTime.value = elapsedSec;

            sunGroup.position.copy(celestial.sunDir).multiplyScalar(CELESTIAL_RADIUS);
            const sunVisible = celestial.sunHeight > -0.14;
            sunGroup.visible = sunVisible;
            if (sunVisible) {
                const horizonFade = THREE.MathUtils.smoothstep(celestial.sunHeight, -0.12, 0.14);
                const sunTint = new THREE.Color(0xff7b38).lerp(new THREE.Color(0xfff5dc), celestial.dayFactor);
                sunDiscMat.color.copy(sunTint).multiplyScalar(1.35 * horizonFade + 0.2);
                sunGlowMat.color.copy(sunTint);
                sunGlowMat.opacity = 0.85 * horizonFade;
            }

            moonGroup.position.copy(celestial.moonDir).multiplyScalar(CELESTIAL_RADIUS);
            const moonVisible = celestial.moonHeight > -0.14;
            moonGroup.visible = moonVisible;
            if (moonVisible) {
                const moonFade = THREE.MathUtils.smoothstep(celestial.moonHeight, -0.12, 0.16);
                moonMat.emissiveIntensity = 0.9 * moonFade;
                moonGlowMat.opacity = 0.65 * moonFade * (0.25 + 0.75 * celestial.nightFactor);
                moonDisc.lookAt(cameraPos);
            }
        },
        dispose() {
            scene.remove(skyGroup);
            skyGeo.dispose();
            skyMat.dispose();
            sunDiscGeo.dispose();
            sunDiscMat.dispose();
            sunGlowTex.dispose();
            sunGlowMat.dispose();
            moonGeo.dispose();
            moonTex.dispose();
            moonMat.dispose();
            moonGlowTex.dispose();
            moonGlowMat.dispose();
        }
    };
}
