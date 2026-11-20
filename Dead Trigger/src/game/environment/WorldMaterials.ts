import * as THREE from 'three';

export interface WorldMaterialLibrary {
    barkOak: THREE.MeshStandardMaterial;
    barkPine: THREE.MeshStandardMaterial;
    barkDead: THREE.MeshStandardMaterial;
    foliageLush: THREE.MeshStandardMaterial;
    foliageDarkPine: THREE.MeshStandardMaterial;
    foliageOlive: THREE.MeshStandardMaterial;
    concrete: THREE.MeshStandardMaterial;
    concreteCracked: THREE.MeshStandardMaterial;
    cinderblock: THREE.MeshStandardMaterial;
    rebarRust: THREE.MeshStandardMaterial;
    scaffoldSteel: THREE.MeshStandardMaterial;
    woodPlank: THREE.MeshStandardMaterial;
    brickWall: THREE.MeshStandardMaterial;
    stuccoWall: THREE.MeshStandardMaterial;
    roofTin: THREE.MeshStandardMaterial;
    roofShingle: THREE.MeshStandardMaterial;
    rubberTire: THREE.MeshStandardMaterial;
    chromeMetal: THREE.MeshStandardMaterial;
    brokenGlass: THREE.MeshStandardMaterial;
    carBodyRed: THREE.MeshStandardMaterial;
    carBodyBlue: THREE.MeshStandardMaterial;
    carBodyTan: THREE.MeshStandardMaterial;
    carBodyOlive: THREE.MeshStandardMaterial;
    hazardBarrier: THREE.MeshStandardMaterial;
}

function makeSeededRand(seed: number) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return () => {
        s = (s * 16807) % 2147483647;
        return (s - 1) / 2147483646;
    };
}

function createBarkTexture(baseHex: string, grooveHex: string, seed: number): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 128, 128);

    const rand = makeSeededRand(seed);
    for (let i = 0; i < 180; i++) {
        ctx.fillStyle = grooveHex;
        ctx.globalAlpha = 0.18 + rand() * 0.35;
        const x = rand() * 128;
        const y = rand() * 128;
        const w = 2 + rand() * 5;
        const h = 14 + rand() * 44;
        ctx.fillRect(x, y, w, h);
    }
    ctx.globalAlpha = 1.0;

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 3);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function createConcreteTexture(baseHex: string, speckHex: string, seed: number): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 128, 128);

    const rand = makeSeededRand(seed);
    for (let i = 0; i < 600; i++) {
        ctx.fillStyle = speckHex;
        ctx.globalAlpha = 0.08 + rand() * 0.22;
        ctx.fillRect(rand() * 128, rand() * 128, 1 + rand() * 4, 1 + rand() * 4);
    }
    // Subtle weathering cracks
    ctx.strokeStyle = '#2d3033';
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 1.2;
    for (let c = 0; c < 6; c++) {
        ctx.beginPath();
        let px = rand() * 128;
        let py = rand() * 128;
        ctx.moveTo(px, py);
        for (let s = 0; s < 4; s++) {
            px += (rand() - 0.5) * 32;
            py += (rand() - 0.5) * 32;
            ctx.lineTo(px, py);
        }
        ctx.stroke();
    }
    ctx.globalAlpha = 1.0;

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function createBrickTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#736c63'; // Mortar
    ctx.fillRect(0, 0, 128, 128);

    const rand = makeSeededRand(7721);
    const rows = 8;
    const cols = 4;
    const rowH = 128 / rows;
    const colW = 128 / cols;

    for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (colW * 0.5);
        for (let c = -1; c <= cols; c++) {
            const shade = Math.floor((rand() - 0.5) * 28);
            const red = Math.min(255, Math.max(50, 134 + shade));
            const green = Math.min(255, Math.max(30, 66 + Math.floor(shade * 0.6)));
            const blue = Math.min(255, Math.max(25, 48 + Math.floor(shade * 0.4)));
            ctx.fillStyle = `rgb(${red},${green},${blue})`;
            ctx.fillRect(c * colW + offset + 1.5, r * rowH + 1.5, colW - 3, rowH - 3);
        }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 2);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function createPlankTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#6c4d32';
    ctx.fillRect(0, 0, 128, 128);

    const rand = makeSeededRand(3391);
    for (let p = 0; p < 4; p++) {
        const y = p * 32;
        ctx.fillStyle = `rgb(${95 + Math.floor(rand() * 25)}, ${65 + Math.floor(rand() * 20)}, ${40 + Math.floor(rand() * 14)})`;
        ctx.fillRect(0, y + 1, 128, 30);
        ctx.fillStyle = '#3b2615';
        ctx.fillRect(0, y + 30, 128, 2);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

export function createWorldMaterialLibrary(): WorldMaterialLibrary {
    const oakBarkTex = createBarkTexture('#4a3524', '#26180d', 101);
    const pineBarkTex = createBarkTexture('#3e291c', '#1c1008', 202);
    const deadBarkTex = createBarkTexture('#4e473f', '#27231e', 303);
    const concreteTex = createConcreteTexture('#7f8387', '#55595d', 404);
    const crackedTex = createConcreteTexture('#686c70', '#3d4044', 505);
    const brickTex = createBrickTexture();
    const plankTex = createPlankTexture();

    return {
        barkOak: new THREE.MeshStandardMaterial({ map: oakBarkTex, roughness: 0.94, metalness: 0.02 }),
        barkPine: new THREE.MeshStandardMaterial({ map: pineBarkTex, roughness: 0.92, metalness: 0.02 }),
        barkDead: new THREE.MeshStandardMaterial({ map: deadBarkTex, roughness: 0.96, metalness: 0.02 }),
        foliageLush: new THREE.MeshStandardMaterial({ color: 0x5ec23a, roughness: 0.86, metalness: 0.0 }),
        foliageDarkPine: new THREE.MeshStandardMaterial({ color: 0x429c2e, roughness: 0.88, metalness: 0.0 }),
        foliageOlive: new THREE.MeshStandardMaterial({ color: 0x74cf4a, roughness: 0.84, metalness: 0.0 }),
        concrete: new THREE.MeshStandardMaterial({ map: concreteTex, roughness: 0.9, metalness: 0.04 }),
        concreteCracked: new THREE.MeshStandardMaterial({ map: crackedTex, roughness: 0.94, metalness: 0.05 }),
        cinderblock: new THREE.MeshStandardMaterial({ map: concreteTex, color: 0x9aa0a6, roughness: 0.92, metalness: 0.04 }),
        rebarRust: new THREE.MeshStandardMaterial({ color: 0x733a22, roughness: 0.58, metalness: 0.72 }),
        scaffoldSteel: new THREE.MeshStandardMaterial({ color: 0xc27b1d, roughness: 0.45, metalness: 0.65 }),
        woodPlank: new THREE.MeshStandardMaterial({ map: plankTex, roughness: 0.88, metalness: 0.02 }),
        brickWall: new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.9, metalness: 0.03 }),
        stuccoWall: new THREE.MeshStandardMaterial({ map: concreteTex, color: 0xc4b9a3, roughness: 0.88, metalness: 0.02 }),
        roofTin: new THREE.MeshStandardMaterial({ color: 0x5c6873, roughness: 0.46, metalness: 0.68 }),
        roofShingle: new THREE.MeshStandardMaterial({ color: 0x4f3529, roughness: 0.9, metalness: 0.04 }),
        rubberTire: new THREE.MeshStandardMaterial({ color: 0x1a1b1e, roughness: 0.92, metalness: 0.06 }),
        chromeMetal: new THREE.MeshStandardMaterial({ color: 0x8d959e, roughness: 0.28, metalness: 0.86 }),
        brokenGlass: new THREE.MeshStandardMaterial({ color: 0x88b4c9, roughness: 0.14, metalness: 0.18, transparent: true, opacity: 0.48 }),
        carBodyRed: new THREE.MeshStandardMaterial({ color: 0x822c27, roughness: 0.48, metalness: 0.45 }),
        carBodyBlue: new THREE.MeshStandardMaterial({ color: 0x2d4a66, roughness: 0.48, metalness: 0.45 }),
        carBodyTan: new THREE.MeshStandardMaterial({ color: 0x8f8266, roughness: 0.55, metalness: 0.35 }),
        carBodyOlive: new THREE.MeshStandardMaterial({ color: 0x495439, roughness: 0.58, metalness: 0.35 }),
        hazardBarrier: new THREE.MeshStandardMaterial({ color: 0xb86621, roughness: 0.78, metalness: 0.08 })
    };
}
