import * as THREE from 'three';
import { globals } from '../globals';
import { state } from '../state';
import { WEAPONS, WeaponStats, getWeaponTracerColor } from '../config/weapons';
import { createPlayerModel, PlayerModelResult } from './PlayerModelFactory';
import { createHitscanTrail, createBulletTracerSegment, createParticles, createFloatingText } from './Particles';
import { playSound, playSpatialSound } from '../audio/AudioSys';
import { killZombie } from './ZombieBehaviors';
import { updateSurvivalHUD, updateZombieHealthHUD } from '../ui/UIUtils';
import { getPlayerCenterPos, getPlayerHitboxBox3 } from './PlayerPhysics';

export interface BotPlayer {
    id: string;
    name: string;
    mesh: THREE.Group;
    model: PlayerModelResult;
    weaponId: string;
    stats: WeaponStats;
    hp: number;
    maxHp: number;
    isDead: boolean;
    scale: number;
    
    // Personality & Objective
    hostileToPlayer: boolean;
    damagedByPlayer: boolean;
    
    // Locomotion & Physics
    velocity: THREE.Vector3;
    vy: number;
    lastJumpTime: number;
    rotationY: number;
    pitchX: number;
    animTime: number;
    isMoving: boolean;
    isSprinting: boolean;
    
    // AI Decision timers
    lastShotTime: number;
    lastDodgeTime: number;
    lastTargetScanTime: number;
    currentTarget: { type: 'player' | 'zombie' | 'bot'; ref: any; position: THREE.Vector3 } | null;
    stateTimer: number;
    aiState: 'roam' | 'engage' | 'flee' | 'strafe';
    strafingDir: number; // -1 or 1
    recentDamageTime: number;
}

export const bots: BotPlayer[] = [];

// Available weapons the bot can equip
const BOT_WEAPON_POOL = [
    'ak47',
    'as_val',
    'm13',
    'fal',
    'smg',
    'vector_smg',
    'uzi',
    'mac10',
    'sks',
    'grau556',
    'kar98k',
    'odin',
    'dlq33',
    'lw3_tundra',
    'krm262',
    'swarm_killer_ar',
    'swarm_killer_smg',
    'gs50'
];

let botCounter = 1;

/**
 * Spawns a bot player at the center of the world beside the Armory.
 * Globals stationPos is at (10, 1.5, -10).
 * Bots are taller/bigger (1.45x scale).
 * Some bots are hostile to the player by default, some are neutral/zombie-focused,
 * and ALL bots retaliate against the player if damaged by the player.
 */
export function spawnBotPlayer(preferredWeapon?: string): BotPlayer | null {
    if (!globals.scene) return null;

    const botId = `bot_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const botNum = botCounter++;
    const chosenWeapon = preferredWeapon || BOT_WEAPON_POOL[Math.floor(Math.random() * BOT_WEAPON_POOL.length)];
    const wStats = WEAPONS[chosenWeapon] || WEAPONS.ak47;

    // Sizing: Make bot taller & bigger (1.45x scale)
    const botScale = 1.45;

    // Objective / Allegiance: ~50% hostile to player by default, ~50% focus on zombies/other threats
    const hostileToPlayer = Math.random() < 0.5;

    const roleName = hostileToPlayer ? `ROGUE BOT #${botNum}` : `SENTINEL BOT #${botNum}`;
    const modelRes = createPlayerModel(botId, roleName, true);
    const root = modelRes.root;
    root.userData.isBot = true;
    root.userData.botId = botId;

    // Apply 3D scale so they are visually bigger and taller
    root.scale.set(botScale, botScale, botScale);

    // Spawn beside the Armory / Buy Station (stationPos: 10, 1.5, -10)
    // Add small random offset around the station so multiple bots don't spawn exactly on top of each other
    const stationBase = globals.stationPos ? globals.stationPos.clone() : new THREE.Vector3(10, 1.5, -10);
    const spawnAngle = Math.random() * Math.PI * 2;
    const spawnDist = 2.5 + Math.random() * 4.0;
    const spawnX = stationBase.x + Math.cos(spawnAngle) * spawnDist;
    const spawnZ = stationBase.z + Math.sin(spawnAngle) * spawnDist;
    const spawnY = globals.chunkWorld ? globals.chunkWorld.getTopYAt(spawnX, spawnZ) : 0;

    root.position.set(spawnX, spawnY, spawnZ);
    globals.scene.add(root);

    modelRes.setWeapon(chosenWeapon);
    modelRes.setHealth(1200, 1200);

    const bot: BotPlayer = {
        id: botId,
        name: roleName,
        mesh: root,
        model: modelRes,
        weaponId: chosenWeapon,
        stats: wStats,
        hp: 1200,
        maxHp: 1200,
        isDead: false,
        scale: botScale,
        hostileToPlayer,
        damagedByPlayer: false,
        velocity: new THREE.Vector3(),
        vy: 0,
        lastJumpTime: 0,
        rotationY: Math.random() * Math.PI * 2,
        pitchX: 0,
        animTime: Math.random() * 10,
        isMoving: false,
        isSprinting: false,
        lastShotTime: Date.now() + 400,
        lastDodgeTime: 0,
        lastTargetScanTime: 0,
        currentTarget: null,
        stateTimer: Date.now() + 2000,
        aiState: 'roam',
        strafingDir: Math.random() < 0.5 ? 1 : -1,
        recentDamageTime: 0
    };

    root.userData.botRef = bot;
    root.traverse((child) => {
        child.userData.botRef = bot;
        child.userData.isPlayer = true;
        child.userData.isBot = true;
        child.userData.playerId = botId;
    });

    bots.push(bot);

    createParticles(new THREE.Vector3(spawnX, spawnY + 1.2, spawnZ), hostileToPlayer ? 0xff3344 : 0x00e5ff, 15);
    createFloatingText(new THREE.Vector3(spawnX, spawnY + 2.5, spawnZ), `[+] ${bot.name} (${wStats.name})`, hostileToPlayer ? 0xff4444 : 0x00e5ff);
    playSound('jump');

    return bot;
}

/**
 * Applies damage to a bot. If damaged, they immediately react, flee or turn to retaliate.
 * If attacked by the player, the bot turns hostile to the player permanently.
 */
export function damageBot(bot: BotPlayer, damage: number, attackerPos?: THREE.Vector3, isPlayerAttacker = false): void {
    if (bot.isDead) return;

    bot.hp -= damage;
    bot.recentDamageTime = Date.now();
    bot.model.setHealth(bot.hp, bot.maxHp);
    bot.model.triggerHitFlash();

    if (isPlayerAttacker) {
        bot.damagedByPlayer = true;
        bot.hostileToPlayer = true; // ALL bots turn on the player if player shoots at them first!
        bot.currentTarget = {
            type: 'player',
            ref: globals.yawObj,
            position: globals.yawObj ? globals.yawObj.position.clone() : new THREE.Vector3()
        };
    }

    createParticles(bot.mesh.position.clone().add(new THREE.Vector3(0, 1.4, 0)), 0xff0000, 6);
    playSound('hit');

    // Smart damage response: Trigger evasive dodge / flee or retaliate
    bot.lastDodgeTime = Date.now();
    bot.aiState = bot.hp < 400 ? 'flee' : 'strafe';
    bot.strafingDir = Math.random() < 0.5 ? -1 : 1;

    // If attacker position is known, rotate toward threat or flee away
    if (attackerPos) {
        if (bot.hp >= 400) {
            const threatDir = attackerPos.clone().sub(bot.mesh.position);
            threatDir.y = 0;
            if (threatDir.lengthSq() > 0.1) {
                bot.rotationY = Math.atan2(threatDir.x, threatDir.z);
            }
        }
    }

    if (bot.hp <= 0) {
        killBot(bot);
    }
}

/**
 * Handles bot elimination, visual death effects, and cleanup.
 */
export function killBot(bot: BotPlayer): void {
    if (bot.isDead) return;
    bot.isDead = true;
    bot.hp = 0;
    bot.model.setHealth(0, bot.maxHp);

    const deathPos = bot.mesh.position.clone().add(new THREE.Vector3(0, 1.4, 0));
    createParticles(deathPos, 0xff0000, 25);
    createParticles(deathPos, 0x111111, 15);
    createFloatingText(deathPos, `${bot.name} KIA`, 0xff2222);
    playSound('die');

    if (globals.scene) {
        globals.scene.remove(bot.mesh);
    }

    const idx = bots.indexOf(bot);
    if (idx > -1) {
        bots.splice(idx, 1);
    }
}

/**
 * Main update routine for all active bot players.
 * Called in Engine's frame loop.
 */
export function updateBots(delta: number): void {
    if (!globals.scene || bots.length === 0) return;

    const now = Date.now();
    const playerPos = globals.yawObj ? globals.yawObj.position : null;
    const isPlayerAlive = state.survival.health > 0 && !(globals as any).isDead;
    const stationBase = globals.stationPos ? globals.stationPos.clone() : new THREE.Vector3(10, 1.5, -10);

    // Maximum leash radius from the Armory area (35m) to prevent infinite wandering off
    const MAX_ARMORY_LEASH = 35.0;

    for (let i = bots.length - 1; i >= 0; i--) {
        const bot = bots[i];
        if (bot.isDead) {
            bots.splice(i, 1);
            continue;
        }

        const botPos = bot.mesh.position;

        // 1. SCAN FOR TARGETS (Player, Zombies, or Other Bots)
        if (now - bot.lastTargetScanTime > 250 || !bot.currentTarget || (bot.currentTarget.ref && bot.currentTarget.ref.isDead)) {
            bot.lastTargetScanTime = now;
            bot.currentTarget = findBestTargetForBot(bot, playerPos, isPlayerAlive);
        }

        // 2. CHECK SURROUNDING THREATS (Zombies or incoming threats nearby -> Smart Evasion)
        let closestZombieDist = 999;
        let threatVector = new THREE.Vector3();
        let zombieThreatCount = 0;

        for (let z of state.entities.zombies) {
            if (z.isDead || !z.mesh) continue;
            const d = botPos.distanceTo(z.mesh.position);
            if (d < 12.0) {
                closestZombieDist = Math.min(closestZombieDist, d);
                const push = botPos.clone().sub(z.mesh.position).normalize();
                threatVector.add(push);
                zombieThreatCount++;
            }
        }

        // Distance to main user player
        const distToPlayer = (playerPos && isPlayerAlive) ? botPos.distanceTo(playerPos) : 999;

        // Distance from Armory
        const distFromArmory = Math.hypot(botPos.x - stationBase.x, botPos.z - stationBase.z);

        // Smart state machine:
        // If low HP (< 400) OR zombies too close (< 6m) OR recently damaged within 1.5s -> FLEE / BACKPEDAL
        const tookRecentDamage = (now - bot.recentDamageTime < 1800);
        if (closestZombieDist < 5.5 || (bot.hp < 400 && distToPlayer < 12) || (tookRecentDamage && closestZombieDist < 9)) {
            bot.aiState = 'flee';
        } else if (bot.currentTarget) {
            bot.aiState = 'engage';
        } else {
            bot.aiState = 'roam';
        }

        // 3. EXECUTE AI MOVEMENT & COMBAT BASED ON STATE
        let moveDir = new THREE.Vector3();
        let speed = 9.0; // Standard walk speed
        let shootAtTarget = false;

        if (bot.aiState === 'flee') {
            // Run directly away from the closest threats / zombies
            speed = 18.0; // Sprint speed
            bot.isSprinting = true;
            if (zombieThreatCount > 0) {
                threatVector.y = 0;
                moveDir.copy(threatVector).normalize();
            } else if (playerPos && distToPlayer < 10) {
                moveDir.copy(botPos).sub(playerPos);
                moveDir.y = 0;
                moveDir.normalize();
            } else {
                moveDir.set(Math.cos(bot.rotationY), 0, Math.sin(bot.rotationY));
            }

            // Also fire back while fleeing if target is acquired!
            if (bot.currentTarget) {
                shootAtTarget = true;
            }
        } else if (bot.aiState === 'engage' && bot.currentTarget) {
            // Keep target position updated if targeting live player or entity
            const targetPos = bot.currentTarget.type === 'player' && playerPos
                ? playerPos.clone()
                : (bot.currentTarget.ref?.mesh?.position ? bot.currentTarget.ref.mesh.position.clone() : bot.currentTarget.position);
            
            bot.currentTarget.position.copy(targetPos);

            const toTarget = targetPos.clone().sub(botPos);
            toTarget.y = 0;
            const dist = toTarget.length();
            toTarget.normalize();

            // Face target smoothly
            const desiredRot = Math.atan2(toTarget.x, toTarget.z);
            let diff = desiredRot - bot.rotationY;
            diff = Math.atan2(Math.sin(diff), Math.cos(diff));
            bot.rotationY += diff * delta * 14.0;

            // Compute pitch angle toward target upper chest
            const targetCenterY = (bot.currentTarget.type === 'player') ? (targetPos.y - 0.7) : (targetPos.y + 1.2);
            const botGunY = botPos.y + 1.6;
            const dy = targetCenterY - botGunY;
            const horizDist = Math.max(0.1, dist);
            bot.pitchX = THREE.MathUtils.lerp(bot.pitchX, -Math.atan2(dy, horizDist), delta * 12);

            // Distance keeping: Keep comfortable distance (10-18m)
            const preferredMinDist = bot.stats.cat === 'sniper' ? 16 : (bot.stats.cat === 'smg' ? 7 : 11);
            const preferredMaxDist = bot.stats.cat === 'sniper' ? 32 : (bot.stats.cat === 'smg' ? 16 : 22);

            // Strafe perpendicular to target while firing
            const strafeVec = new THREE.Vector3(-toTarget.z, 0, toTarget.x).multiplyScalar(bot.strafingDir);

            if (dist < preferredMinDist) {
                // Backpedal + strafe
                moveDir.copy(toTarget).negate().multiplyScalar(0.7).add(strafeVec.multiplyScalar(0.7)).normalize();
                speed = 13.0;
            } else if (dist > preferredMaxDist) {
                // Advance + strafe
                moveDir.copy(toTarget).multiplyScalar(0.8).add(strafeVec.multiplyScalar(0.5)).normalize();
                speed = 15.0;
                bot.isSprinting = true;
            } else {
                // Sweet spot: pure tactical strafing
                moveDir.copy(strafeVec).normalize();
                speed = 11.0;
            }

            // Randomly switch strafe direction periodically
            if (now > bot.stateTimer) {
                bot.stateTimer = now + 1200 + Math.random() * 1800;
                bot.strafingDir = Math.random() < 0.5 ? -1 : 1;
            }

            shootAtTarget = true;
        } else {
            // Roaming around Armory zone
            speed = 7.0;
            bot.isSprinting = false;
            if (now > bot.stateTimer) {
                bot.stateTimer = now + 2500 + Math.random() * 3000;
                // If wandering far from armory, steer back toward the armory
                if (distFromArmory > 20.0) {
                    const toArmory = new THREE.Vector3(stationBase.x - botPos.x, 0, stationBase.z - botPos.z).normalize();
                    bot.rotationY = Math.atan2(toArmory.x, toArmory.z) + (Math.random() - 0.5) * 0.5;
                } else {
                    bot.rotationY += (Math.random() - 0.5) * Math.PI;
                }
            }
            moveDir.set(Math.sin(bot.rotationY), 0, Math.cos(bot.rotationY));
        }

        // ==========================================
        // ARMORY ZONE BOUNDARY / LEASH CONSTRAINT
        // ==========================================
        // Keep bots within a 35m perimeter around the Armory (10, 1.5, -10)
        // so they don't wander off in a random direction infinitely
        if (distFromArmory > MAX_ARMORY_LEASH) {
            const pullDir = new THREE.Vector3(stationBase.x - botPos.x, 0, stationBase.z - botPos.z).normalize();
            const excess = (distFromArmory - MAX_ARMORY_LEASH) / 10.0;
            moveDir.add(pullDir.multiplyScalar(2.0 * Math.min(3.0, excess)));
        }

        // Apply movement velocity
        if (moveDir.lengthSq() > 0.01) {
            moveDir.normalize();
            bot.velocity.x = THREE.MathUtils.lerp(bot.velocity.x, moveDir.x * speed, delta * 10);
            bot.velocity.z = THREE.MathUtils.lerp(bot.velocity.z, moveDir.z * speed, delta * 10);
            bot.isMoving = true;
            if (bot.aiState !== 'engage') {
                bot.rotationY = Math.atan2(bot.velocity.x, bot.velocity.z);
            }
        } else {
            bot.velocity.x = THREE.MathUtils.lerp(bot.velocity.x, 0, delta * 10);
            bot.velocity.z = THREE.MathUtils.lerp(bot.velocity.z, 0, delta * 10);
            bot.isMoving = false;
        }

        const chunkWorld = globals.chunkWorld;
        const botRadius = 0.65;
        const botHeight = 2.2;
        const groundNow = chunkWorld
            ? chunkWorld.getSurfaceHeightAt(botPos.x, botPos.z, botPos.y, botRadius, 0.55)
            : 0;
        const isGrounded = botPos.y <= groundNow + 0.08 && bot.vy <= 0.1;
        if (isGrounded && botPos.y < groundNow) botPos.y = groundNow;

        if (isGrounded && chunkWorld && bot.isMoving && now - bot.lastJumpTime > 380) {
            const horizSpeed = Math.hypot(bot.velocity.x, bot.velocity.z);
            if (horizSpeed > 0.4) {
                const hx = bot.velocity.x / horizSpeed;
                const hz = bot.velocity.z / horizSpeed;
                const aheadTop = chunkWorld.getObstacleTopAt(
                    botPos.x + hx * (botRadius + 0.45),
                    botPos.z + hz * (botRadius + 0.45),
                    botPos.y,
                    botHeight
                );
                const deltaH = aheadTop - botPos.y;
                if (deltaH > 0.55 && deltaH <= 1.58) {
                    bot.vy = Math.sqrt(2 * 32.0 * 1.60);
                    bot.lastJumpTime = now;
                }
            }
        }

        botPos.x += bot.velocity.x * delta;
        botPos.z += bot.velocity.z * delta;
        bot.vy -= 32.0 * delta;
        botPos.y += bot.vy * delta;

        const stepUp = isGrounded ? 0.55 : 0.08;
        if (chunkWorld) {
            const hitWall = chunkWorld.resolveHorizontalCollision(
                botPos,
                botRadius,
                botPos.y,
                botHeight,
                stepUp
            );
            if (hitWall && bot.aiState !== 'engage') {
                bot.rotationY += bot.strafingDir * 0.6;
            }
        }

        const postStep = bot.vy > 0.1 ? 0.08 : stepUp;
        const postGround = chunkWorld
            ? chunkWorld.getSurfaceHeightAt(botPos.x, botPos.z, botPos.y, botRadius, postStep)
            : 0;
        if (botPos.y <= postGround) {
            botPos.y = postGround;
            if (bot.vy < 0) bot.vy = 0;
        }

        bot.mesh.rotation.y = bot.rotationY;

        // 4. ANIMATE LOCOMOTION
        animateBotLocomotion(bot, delta);

        // Face overhead HUD bar toward camera
        if (bot.model.healthBarGroup && globals.camera) {
            bot.model.healthBarGroup.lookAt(globals.camera.position.x, bot.model.healthBarGroup.position.y + botPos.y, globals.camera.position.z);
        }

        // 5. SHOOTING WEAPON LOGIC
        if (shootAtTarget && bot.currentTarget) {
            tryBotShoot(bot, now);
        }
    }
}

/**
 * Searches the scene for the closest high-priority enemy:
 * Respects bot hostility towards player:
 * - Some bots shoot at the player by default (`bot.hostileToPlayer === true`).
 * - Some bots only target zombies and rival rogue bots.
 * - ALL bots target the player if attacked by the player (`bot.damagedByPlayer === true`).
 */
function findBestTargetForBot(bot: BotPlayer, playerPos: THREE.Vector3 | null, isPlayerAlive: boolean) {
    const botPos = bot.mesh.position;
    let bestTarget: { type: 'player' | 'zombie' | 'bot'; ref: any; position: THREE.Vector3 } | null = null;
    let closestDist = 999;

    // Check user player: targeted if bot is naturally hostile OR player damaged this bot
    const willEngagePlayer = bot.hostileToPlayer || bot.damagedByPlayer;
    if (willEngagePlayer && playerPos && isPlayerAlive) {
        const d = botPos.distanceTo(playerPos);
        if (d < 50.0) {
            closestDist = d;
            bestTarget = { type: 'player', ref: globals.yawObj, position: playerPos.clone() };
        }
    }

    // Check zombies: always hostile targets
    for (let z of state.entities.zombies) {
        if (z.isDead || !z.mesh) continue;
        const d = botPos.distanceTo(z.mesh.position);
        // Prioritize zombies if they are getting aggressively close
        const effectiveDist = d < 10.0 ? d * 0.65 : d;
        if (effectiveDist < closestDist) {
            closestDist = effectiveDist;
            bestTarget = { type: 'zombie', ref: z, position: z.mesh.position.clone() };
        }
    }

    // Check other bots (PvP crossfire between different allegiances)
    for (let otherBot of bots) {
        if (otherBot === bot || otherBot.isDead) continue;
        const d = botPos.distanceTo(otherBot.mesh.position);
        // Rogue bots and Sentinel bots fight each other, or if close by
        const areRival = bot.hostileToPlayer !== otherBot.hostileToPlayer || d < 20.0;
        if (areRival && d < closestDist && d < 40.0) {
            closestDist = d;
            bestTarget = { type: 'bot', ref: otherBot, position: otherBot.mesh.position.clone() };
        }
    }

    return bestTarget;
}

/**
 * Performs bot weapon firing with muzzle flash, audio, ballistic tracers, and damage calculation.
 * Audio is reduced to 10% volume as requested.
 * Aim calculation precisely targets the player's actual chest hitbox (y - 0.7 from head camera)
 * to prevent bullet stream misses.
 */
function tryBotShoot(bot: BotPlayer, now: number) {
    const wStats = bot.stats;
    const rpm = wStats.rpm || 600;
    const cooldown = 60000 / rpm;

    if (now - bot.lastShotTime < cooldown) return;
    bot.lastShotTime = now;

    if (!bot.currentTarget) return;

    // Muzzle position in front of bot's right shoulder/gun (scaled for taller bot)
    const origin = bot.mesh.position.clone();
    origin.y += 1.75; // Adjusted height for 1.45x taller bot
    const forward = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), bot.rotationY);
    origin.addScaledVector(forward, 0.55);

    // Accurate target aim positioning:
    // If targeting the player (globals.yawObj eye level is at y=2.0), chest is at y - 0.7 (y=1.3)
    let targetAimPos = new THREE.Vector3();
    if (bot.currentTarget.type === 'player' && globals.yawObj) {
        targetAimPos.copy(getPlayerCenterPos());
    } else if (bot.currentTarget.type === 'bot' && bot.currentTarget.ref?.mesh) {
        targetAimPos.copy(bot.currentTarget.ref.mesh.position);
        targetAimPos.y += 1.6; // Upper torso of target bot
    } else if (bot.currentTarget.ref?.mesh) {
        targetAimPos.copy(bot.currentTarget.ref.mesh.position);
        targetAimPos.y += (bot.currentTarget.ref.height ? bot.currentTarget.ref.height * 0.6 : 1.2);
    } else {
        targetAimPos.copy(bot.currentTarget.position);
    }

    const aimDir = targetAimPos.sub(origin);
    const dist = aimDir.length();
    aimDir.normalize();

    // Accuracy calculation: tight grouping to prevent missing stream of bullets
    const isSniper = wStats.cat === 'sniper';
    const spreadAmount = isSniper ? 0.012 : (wStats.cat === 'ar' ? 0.022 : (wStats.cat === 'smg' ? 0.035 : 0.04));
    aimDir.x += (Math.random() - 0.5) * spreadAmount;
    aimDir.y += (Math.random() - 0.5) * spreadAmount * 0.7; // Lower vertical spread so bullets don't fly over head
    aimDir.z += (Math.random() - 0.5) * spreadAmount;
    aimDir.normalize();

    // Trigger weapon muzzle flash
    bot.model.triggerShootFlash();

    // Audio: 10% volume multiplier as specifically requested
    playSpatialSound('shoot', origin, bot.weaponId, 0.10);

    // Damage & Raycast calculation
    const damage = (wStats.damage || 15) * (0.85 + Math.random() * 0.3);
    const tracerColor = getWeaponTracerColor(bot.weaponId, wStats.cat);

    // Raycast entities and chunked destructible world
    const raycaster = new THREE.Raycaster(origin, aimDir, 0.1, 150);
    const entityHittables: THREE.Object3D[] = [];

    state.entities.zombies.forEach(z => {
        if (!z.isDead && z.mesh) {
            z.mesh.traverse((c: any) => { if (c.isMesh) entityHittables.push(c); });
        }
    });

    bots.forEach(other => {
        if (other !== bot && !other.isDead) {
            other.mesh.traverse((c: any) => { if (c.isMesh) entityHittables.push(c); });
        }
    });

    const entityHits = entityHittables.length > 0 ? raycaster.intersectObjects(entityHittables, true) : [];
    const worldHit = globals.chunkWorld
        ? globals.chunkWorld.raycastWorld(origin, aimDir, 150, globals.environmentMeshes)
        : null;

    const entityDist = entityHits.length > 0 ? entityHits[0].distance : Infinity;
    const worldDist = worldHit ? worldHit.distance : Infinity;

    let hitPoint = origin.clone().addScaledVector(aimDir, Math.min(dist, 100));
    let bestDist = Infinity;

    if (entityDist < worldDist) {
        bestDist = entityDist;
        hitPoint = entityHits[0].point.clone();
    } else if (worldHit) {
        bestDist = worldDist;
        hitPoint = worldHit.point.clone();
    }

    let hitPlayer = false;
    let playerHitPt = new THREE.Vector3();
    if (globals.yawObj && state.survival.health > 0 && !(globals as any).isDead) {
        const playerBox = getPlayerHitboxBox3(0.18);
        if (raycaster.ray.intersectBox(playerBox, playerHitPt)) {
            const dHit = origin.distanceTo(playerHitPt);
            if (dHit < bestDist) {
                bestDist = dHit;
                hitPoint = playerHitPt;
                hitPlayer = true;
            }
        }
    }

    if (hitPlayer) {
        state.survival.health -= Math.round(damage);
        playSound('damage');
        state.survival.damageFlashTimer = 0.25;
        state.survival.playerDamageVignetteTimer = 0.5;
        updateSurvivalHUD();
        createParticles(playerHitPt, 0xff0000, 7);

        if (state.survival.health <= 0) {
            if ((globals as any).triggerPlayerDeath) {
                (globals as any).triggerPlayerDeath();
            } else {
                state.survival.health = 0;
                updateSurvivalHUD();
                playSound('die');
            }
        }
    } else if (entityDist < worldDist && entityHits.length > 0) {
        const hit = entityHits[0];
        let obj: any = hit.object;
        while (obj && !obj.userData?.zombieData && obj.parent) obj = obj.parent;
        if (obj && obj.userData && obj.userData.zombieData) {
            const z = obj.userData.zombieData;
            if (!z.isDead) {
                z.hp -= damage;
                updateZombieHealthHUD(z);
                createParticles(hit.point, 0xff0000, 5);
                playSound('hit');
                if (z.hp <= 0) {
                    killZombie(z, false);
                }
            }
        } else {
            let targetBot: any = hit.object;
            while (targetBot && !targetBot.userData?.botRef && targetBot.parent) targetBot = targetBot.parent;
            if (targetBot && targetBot.userData && targetBot.userData.botRef) {
                damageBot(targetBot.userData.botRef as BotPlayer, damage, origin, false);
            }
        }
    } else if (worldHit) {
        if (worldHit.kind === 'voxel') {
            globals.chunkWorld!.damageVoxel(worldHit.bx, worldHit.by, worldHit.bz, damage, worldHit.point);
        } else if (worldHit.kind === 'prop') {
            globals.chunkWorld!.damageProp(worldHit.prop, damage, worldHit.point);
        } else {
            createParticles(worldHit.point, 0x888888, 2);
        }
    }

    // Render ballistic bullet tracer
    createHitscanTrail(origin, hitPoint, tracerColor, 0.045, 0.25);
}

/**
 * Procedural walking/sprinting animation for bot limbs.
 */
function animateBotLocomotion(bot: BotPlayer, delta: number) {
    const pivots = bot.model.pivots;
    if (!pivots) return;

    const animSpeed = bot.isSprinting ? 14 : 9;
    if (bot.isMoving) {
        bot.animTime += delta * animSpeed;
        const t = bot.animTime;
        const stride = bot.isSprinting ? 0.75 : 0.55;

        pivots.leftLeg.rotation.x = Math.sin(t) * stride;
        pivots.rightLeg.rotation.x = -Math.sin(t) * stride;
        pivots.body.position.y = 0.95 + Math.abs(Math.sin(t * 2)) * 0.04;
        pivots.leftArm.rotation.x = -0.4 + Math.sin(t) * (stride * 0.3);
        pivots.rightArm.rotation.x = -0.4 - Math.sin(t) * (stride * 0.2);
    } else {
        bot.animTime += delta * 2;
        const t = bot.animTime;
        pivots.leftLeg.rotation.x = THREE.MathUtils.lerp(pivots.leftLeg.rotation.x, 0, delta * 8);
        pivots.rightLeg.rotation.x = THREE.MathUtils.lerp(pivots.rightLeg.rotation.x, 0, delta * 8);
        pivots.body.position.y = 0.95 + Math.sin(t) * 0.015;
        pivots.leftArm.rotation.x = -0.35 + Math.sin(t) * 0.03;
        pivots.rightArm.rotation.x = -0.35 + Math.sin(t) * 0.03;
    }

    // Spine and head pitch
    pivots.head.rotation.x = bot.pitchX * 0.7;
    pivots.body.rotation.x = bot.pitchX * 0.3;
}
