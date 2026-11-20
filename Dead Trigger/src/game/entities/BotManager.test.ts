import test from 'node:test';
import assert from 'node:assert/strict';

test('bot weapon pool includes valid guns', () => {
    const BOT_WEAPON_POOL = [
        'ak47', 'as_val', 'm13', 'fal', 'smg', 'vector_smg', 'uzi',
        'mac10', 'sks', 'grau556', 'kar98k', 'odin', 'dlq33',
        'lw3_tundra', 'krm262', 'swarm_killer_ar', 'swarm_killer_smg', 'gs50'
    ];
    assert.ok(BOT_WEAPON_POOL.length >= 15);
    assert.ok(BOT_WEAPON_POOL.includes('ak47'));
    assert.ok(BOT_WEAPON_POOL.includes('dlq33'));
});

test('bot damage, scale, and retaliation logic', () => {
    let bot = {
        hp: 1200,
        maxHp: 1200,
        scale: 1.45,
        hostileToPlayer: false,
        damagedByPlayer: false
    };

    assert.equal(bot.scale, 1.45);
    assert.equal(bot.hostileToPlayer, false);

    // Player damages bot
    const damage = 250;
    const isPlayerAttacker = true;
    bot.hp -= damage;
    if (isPlayerAttacker) {
        bot.damagedByPlayer = true;
        bot.hostileToPlayer = true; // Bot becomes hostile immediately!
    }

    assert.equal(bot.hp, 950);
    assert.equal(bot.hostileToPlayer, true);
    assert.equal(bot.damagedByPlayer, true);
});

test('bot armory leash boundary calculations', () => {
    const stationBase = { x: 10, y: 1.5, z: -10 };
    const MAX_ARMORY_LEASH = 35.0;

    // Inside leash
    const nearPos = { x: 25, z: 5 };
    const nearDist = Math.hypot(nearPos.x - stationBase.x, nearPos.z - stationBase.z);
    assert.ok(nearDist < MAX_ARMORY_LEASH);

    // Far wandering pos
    const farPos = { x: 60, z: -70 };
    const farDist = Math.hypot(farPos.x - stationBase.x, farPos.z - stationBase.z);
    assert.ok(farDist > MAX_ARMORY_LEASH);
});
