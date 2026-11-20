import test from 'node:test';
import assert from 'node:assert/strict';
import { WEAPONS } from './weapons';

const getDps = (weaponId: string) => {
    const weapon = WEAPONS[weaponId];
    assert.ok(weapon && weapon.rpm !== undefined && weapon.damage !== undefined, `Missing stats for ${weaponId}`);
    return (weapon.rpm / 60) * weapon.damage;
};

test('sidearms deal 5x original damage', () => {
    assert.equal(WEAPONS.pistol.damage, 60);
    assert.equal(WEAPONS.gs50.damage, 125);
    assert.ok(Math.abs(getDps('pistol') - 240) < 1e-6);
    assert.ok(Math.abs(getDps('gs50') - 375) < 1e-6);
});

test('MP5, MAC-10, and UZI deal 2x original damage while FENNEC stays unchanged', () => {
    assert.equal(WEAPONS.smg.damage, 16);
    assert.equal(WEAPONS.mac10.damage, 12);
    assert.equal(WEAPONS.uzi.damage, 38.88);
    assert.equal(WEAPONS.vector_smg.damage, 11);
});

test('Odin Heavy AR deals 320 DPS and all assault rifles scale by 1.2x', () => {
    assert.ok(Math.abs(getDps('odin') - 320) < 1e-6);
    assert.equal(WEAPONS.odin.damage, 96);

    assert.ok(Math.abs(WEAPONS.as_val.damage! - 11.33 * 1.2) < 1e-6);
    assert.ok(Math.abs(WEAPONS.ak47.damage! - 18 * 1.2) < 1e-6);
    assert.ok(Math.abs(WEAPONS.m13.damage! - 8.8 * 1.2) < 1e-6);
    assert.ok(Math.abs(WEAPONS.fal.damage! - 45.23 * 1.2) < 1e-6);
});

test('Swarm Killer SMG deals 3x original DPS', () => {
    assert.equal(WEAPONS.swarm_killer_smg.damage, 12);
    assert.ok(Math.abs(getDps('swarm_killer_smg') - 396) < 1e-6);
});
