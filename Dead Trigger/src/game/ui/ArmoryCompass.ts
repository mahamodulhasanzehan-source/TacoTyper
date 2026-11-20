import { globals } from '../globals';

export interface ArmoryCompassState {
    angleDeg: number;
    distanceMeters: number;
}

export function computeArmoryCompass(
    playerX: number,
    playerZ: number,
    yawRad: number,
    stationX: number,
    stationZ: number
): ArmoryCompassState {
    const dx = stationX - playerX;
    const dz = stationZ - playerZ;
    const distanceMeters = Math.hypot(dx, dz);

    if (distanceMeters < 1e-4) {
        return { angleDeg: 0, distanceMeters: 0 };
    }

    const fwdX = -Math.sin(yawRad);
    const fwdZ = -Math.cos(yawRad);
    const rightX = Math.cos(yawRad);
    const rightZ = -Math.sin(yawRad);

    const dotFwd = dx * fwdX + dz * fwdZ;
    const dotRight = dx * rightX + dz * rightZ;
    const angleDeg = (Math.atan2(dotRight, dotFwd) * 180) / Math.PI;

    return { angleDeg, distanceMeters };
}

export function updateArmoryCompassDOM(): void {
    const yawObj = globals.yawObj;
    const stationPos = globals.stationPos;
    if (!yawObj || !stationPos) return;

    const { angleDeg, distanceMeters } = computeArmoryCompass(
        yawObj.position.x,
        yawObj.position.z,
        yawObj.rotation.y,
        stationPos.x,
        stationPos.z
    );

    const arrowEl = document.getElementById('armoryCompassArrow');
    if (arrowEl) {
        arrowEl.style.transform = `rotate(${angleDeg.toFixed(1)}deg)`;
    }

    const distEl = document.getElementById('armoryCompassDist');
    if (distEl) {
        distEl.innerText = `${Math.round(distanceMeters)}m`;
    }
}
