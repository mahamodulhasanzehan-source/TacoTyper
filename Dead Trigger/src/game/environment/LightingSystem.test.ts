import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { computeCelestialState, computeSunAngleAndHeight } from './SkySystem';
import {
    computeClampedShadowDirection,
    computeLightingParams,
    snapShadowTarget
} from './LightingSystem';

test('computeSunAngleAndHeight maps day and night arcs accurately', () => {
    const noon = computeSunAngleAndHeight(1 / 3);
    assert.ok(Math.abs(noon.sunHeight - 1) < 1e-6);

    const sunset = computeSunAngleAndHeight(2 / 3);
    assert.ok(Math.abs(sunset.sunHeight) < 1e-6);

    const midnight = computeSunAngleAndHeight(5 / 6);
    assert.ok(Math.abs(midnight.sunHeight + 1) < 1e-6);
});

test('computeCelestialState keeps normalized sun and moon directions with angled noon shadows', () => {
    const day = computeCelestialState(1 / 3);
    assert.ok(Math.abs(day.sunDir.length() - 1) < 1e-6);
    assert.ok(Math.abs(day.moonDir.length() - 1) < 1e-6);
    assert.ok(day.sunDir.y > 0.55);
    assert.ok(Math.abs(day.sunDir.z) > 0.2, 'Noon sun should retain horizontal tilt so shadows stretch visibly');
    assert.ok(day.dayFactor > 0.95);
    assert.ok(day.nightFactor < 0.05);

    const night = computeCelestialState(5 / 6);
    assert.ok(night.sunDir.y < -0.55);
    assert.ok(night.moonDir.y > 0.55);
    assert.ok(night.nightFactor > 0.95);
    assert.ok(night.dayFactor < 0.05);
});

test('computeLightingParams switches shadow caster to moon at night with non-zero intensity', () => {
    const day = computeCelestialState(1 / 3);
    const dayLight = computeLightingParams(day, false, 2.0);
    assert.equal(dayLight.isMoonPhase, false);
    assert.ok(dayLight.dirLightIntensity > 1.8);

    const night = computeCelestialState(5 / 6);
    const nightLight = computeLightingParams(night, false, 2.0);
    assert.equal(nightLight.isMoonPhase, true);
    assert.ok(nightLight.dirLightIntensity > 0.5, 'Moonlight should cast visible shadows at night');
    assert.ok(nightLight.worldExposureMultiplier >= 0.35, 'Night exposure must keep moonlit terrain readable');
});

test('snapShadowTarget quantizes coordinates to shadow texel grid', () => {
    const half = 46;
    const mapSize = 2048;
    const texel = (half * 2) / mapSize;
    const s1 = snapShadowTarget({ x: 10.001, z: -10.001 }, half, mapSize);
    const s2 = snapShadowTarget({ x: 10.002, z: -10.002 }, half, mapSize);
    assert.ok(Math.abs(s1.x / texel - Math.round(s1.x / texel)) < 1e-6);
    assert.equal(s1.x, s2.x);
    assert.equal(s1.z, s2.z);
});

test('computeClampedShadowDirection prevents grazing horizon shadow distortion', () => {
    const horizonSun = new THREE.Vector3(1, 0.01, 0.2).normalize();
    const clamped = computeClampedShadowDirection(horizonSun, 0.16);
    assert.ok(Math.abs(clamped.length() - 1) < 1e-6);
    assert.ok(clamped.y >= 0.155);
});
