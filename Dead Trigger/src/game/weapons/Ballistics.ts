import * as THREE from 'three';
import { globals } from '../globals';
import { state } from '../state';
import { WEAPONS, SURVIVAL_WEAPONS, WeaponStats, getWeaponTracerColor, getWeaponTrailMultiplier } from '../config/weapons';
import { BlockType, BEDROCK_Y } from '../environment/VoxelBlocks';
import { playSound } from '../audio/AudioSys';
import { createFloatingText, createParticles, createBlockBreakParticles, createHitscanTrail, createBulletTracerSegment } from '../entities/Particles';
import { updateSurvivalHUD, updateZombieHealthHUD } from '../ui/UIUtils';
import { otherPlayers, isMultiplayer, sendZombieDamage, sendPlayerDamage, sendPlayerShoot } from '../network';
import { killZombie } from '../entities/ZombieBehaviors';
import { activeStoneBarricades } from '../entities/ZombieProjectiles';
import { getPlayerHitboxBox3 } from '../entities/PlayerPhysics';

export const PENETRATION_DAMAGE_RETENTION = 0.75;

export function getWeaponMaxBlockPenetration(wStats: { hitscan?: boolean } | null | undefined): number {
    return wStats?.hitscan ? 4 : 2;
}

export function computePenetratedDamage(baseDamage: number, penetratedCount: number): number {
    return baseDamage * Math.pow(PENETRATION_DAMAGE_RETENTION, Math.max(0, penetratedCount));
}

function applyZombieFlashAndDamage(
    z: any,
    weaponId: string,
    damage: number,
    hitPoint: THREE.Vector3,
    wiggleMultiplier: number,
    isVisualOnly: boolean
): { isHeadshot: boolean; finalDmgToSend: number } {
    const isHeadshot =
        (z.type === 'purple' || z.type === 'tall' || (z.userData && z.height > 2)) &&
        hitPoint.y > z.mesh.position.y + z.height / 6;

    const finalDmg = isHeadshot ? damage * 1.2 : damage;
    let finalDmgToSend = finalDmg;

    if (!isVisualOnly) {
        if (weaponId === 'kar98k') {
            const initDmg = (isHeadshot ? 375 : 250) * wiggleMultiplier;
            z.hp -= initDmg;
            finalDmgToSend = initDmg;
            if (!z.userData) z.userData = {};
            if (!z.userData.burns) z.userData.burns = [];
            const burnDmg = isHeadshot ? 125 : 72.5;
            z.userData.burns.push({
                ticksLeft: 5,
                damagePerTick: burnDmg / 5,
                lastTick: Date.now()
            });
        } else {
            z.hp -= finalDmg;
        }

        const healthRatio = Math.max(0, z.hp / z.maxHp);
        if (z.eyeMaterials) {
            z.eyeMaterials.forEach((m: THREE.MeshStandardMaterial) => {
                m.emissiveIntensity = healthRatio * 2.0;
            });
        }
        updateZombieHealthHUD(z);
    }

    createParticles(hitPoint, isHeadshot ? 0xff0000 : 0xffffff, isHeadshot ? 8 : 3);

    if (!isVisualOnly) {
        z.mesh.traverse((c: any) => {
            if (c.isMesh && c.material.emissive) c.material.emissive.setHex(0x555555);
        });
        setTimeout(() => {
            if (z.mesh) {
                z.mesh.traverse((c: any) => {
                    if (c.isMesh && c.material && c.material.emissive) {
                        const isEye = z.eyeMaterials && z.eyeMaterials.includes(c.material);
                        c.material.emissive.setHex(isEye ? 0xff0000 : 0x000000);
                    }
                });
            }
        }, 50);
    }

    return { isHeadshot, finalDmgToSend };
}

export function executeHitscanShot(
    barrelPos: THREE.Vector3,
    bDir: THREE.Vector3,
    baseBulletDamage: number,
    wStats: WeaponStats,
    wiggleMultiplier: number,
    hittableMeshes: THREE.Object3D[],
    bulletAppearanceRadius: number,
    onTesterZombieKill: () => void,
    worldBaseDamage?: number
): void {
    const maxRange = 200;
    const cursor = barrelPos.clone();
    let remainingDist = maxRange;
    let endPoint = barrelPos.clone().addScaledVector(bDir, maxRange);
    let currentDamage = baseBulletDamage;
    let currentWorldDamage = worldBaseDamage ?? baseBulletDamage;
    let worldPenUsed = 0;
    const maxWorldPen = getWeaponMaxBlockPenetration(wStats);

    const ignoredBlocks = new Set<string>();
    const ignoredPropIds = new Set<string>();
    const ignoredBarricades = new Set<any>();
    const hitZombies = new Set<any>();

    let pierceCount = 0;
    let actualPierce = wStats.pierce;
    if (state.gameMode === 'survival' && (wStats.pierceChance || 0) > 0) {
        if (Math.random() * 100 <= wStats.pierceChance!) actualPierce++;
    }

    const worldDamageMult = state.gameMode === 'survival' ? 10 : 1;

    for (let step = 0; step < 32 && remainingDist > 0.02; step++) {
        const worldHit = globals.chunkWorld
            ? globals.chunkWorld.raycastWorld(
                  cursor,
                  bDir,
                  remainingDist,
                  globals.environmentMeshes,
                  ignoredBlocks,
                  ignoredPropIds
              )
            : null;
        const worldLimit = worldHit ? worldHit.distance : remainingDist;

        globals.raycaster.set(cursor, bDir);
        globals.raycaster.near = 0.01;
        globals.raycaster.far = Math.max(0.02, worldLimit);
        const intersections =
            hittableMeshes.length > 0 ? globals.raycaster.intersectObjects(hittableMeshes, true) : [];

        let stoppedOnEntity = false;

        for (let i = 0; i < intersections.length; i++) {
            const hit = intersections[i];
            const rawObj: any = hit.object;

            const hitBarricade = activeStoneBarricades.find(
                (bar) => !ignoredBarricades.has(bar) && (bar.meshes.includes(rawObj) || bar.meshes.includes(rawObj.parent))
            );
            if (hitBarricade) {
                hitBarricade.hp -= currentDamage;
                createParticles(hit.point, 0x777777, 4);
                playSound('hit');
                if (worldPenUsed < maxWorldPen) {
                    worldPenUsed++;
                    currentDamage *= PENETRATION_DAMAGE_RETENTION;
                    currentWorldDamage *= PENETRATION_DAMAGE_RETENTION;
                    ignoredBarricades.add(hitBarricade);
                    continue;
                }
                endPoint = hit.point.clone();
                stoppedOnEntity = true;
                break;
            }

            let playerTarget: any = rawObj;
            while (playerTarget && !playerTarget.userData?.isPlayer && playerTarget.parent) {
                playerTarget = playerTarget.parent;
            }
            if (playerTarget && playerTarget.userData && playerTarget.userData.isPlayer) {
                endPoint = hit.point.clone();
                createParticles(hit.point, 0xff0000, 5);
                playSound('hit');
                if (isMultiplayer && playerTarget.userData.playerId) {
                    sendPlayerDamage(playerTarget.userData.playerId, currentDamage, wStats.id);
                }
                stoppedOnEntity = true;
                break;
            }

            let zObj: any = rawObj;
            while (zObj && !zObj.userData?.zombieData && zObj.parent) zObj = zObj.parent;
            if (zObj && zObj.userData && zObj.userData.zombieData) {
                const z = zObj.userData.zombieData;
                if (hitZombies.has(z) || z.isDead) continue;
                hitZombies.add(z);

                const { isHeadshot, finalDmgToSend } = applyZombieFlashAndDamage(
                    z,
                    wStats.id,
                    currentDamage,
                    hit.point,
                    wiggleMultiplier,
                    false
                );

                if (isMultiplayer) {
                    sendZombieDamage(z.id, finalDmgToSend, isHeadshot, hit.point);
                }

                if (z.hp <= 0) {
                    z.isDead = true;
                    playSound('die');
                    createParticles(z.mesh.position, z.mesh.material ? z.mesh.material.color.getHex() : 0xbf00ff, 15);
                    state.gameplay.lastZType = z.type;
                    globals.scene.remove(z.mesh);

                    const idx = state.entities.zombies.indexOf(z);
                    if (idx > -1) state.entities.zombies.splice(idx, 1);

                    if (state.gameMode === 'survival') {
                        state.survival.money += z.userData.money;
                        state.survival.zombiesKilledThisWave++;
                        state.survival.zombiesKilledThisPhase++;
                        state.survival.activeZombies--;
                        updateSurvivalHUD();
                        createFloatingText(z.mesh.position, `+$${z.userData.money}`, 0x27ae60);
                    } else {
                        state.gameplay.kills++;
                        const hzCount = document.getElementById('hudZombieCount');
                        if (hzCount) hzCount.innerText = state.gameplay.kills.toString();
                        onTesterZombieKill();
                    }
                } else {
                    playSound('hit');
                }

                pierceCount++;
                if (pierceCount >= actualPierce) {
                    endPoint = hit.point.clone();
                    stoppedOnEntity = true;
                    break;
                }
            }
        }

        if (stoppedOnEntity) break;

        if (!worldHit) {
            endPoint = cursor.clone().addScaledVector(bDir, remainingDist);
            break;
        }

        endPoint = worldHit.point.clone();
        const worldDmg = currentWorldDamage * worldDamageMult;

        if (worldHit.kind === 'voxel') {
            globals.chunkWorld!.damageVoxel(worldHit.bx, worldHit.by, worldHit.bz, worldDmg, worldHit.point);
            if (worldHit.blockType === BlockType.BEDROCK || worldPenUsed >= maxWorldPen) {
                break;
            }
            worldPenUsed++;
            currentDamage *= PENETRATION_DAMAGE_RETENTION;
            currentWorldDamage *= PENETRATION_DAMAGE_RETENTION;
            ignoredBlocks.add(`${worldHit.bx},${worldHit.by},${worldHit.bz}`);
        } else if (worldHit.kind === 'prop') {
            globals.chunkWorld!.damageProp(worldHit.prop, worldDmg, worldHit.point);
            if (worldPenUsed >= maxWorldPen) {
                break;
            }
            worldPenUsed++;
            currentDamage *= PENETRATION_DAMAGE_RETENTION;
            currentWorldDamage *= PENETRATION_DAMAGE_RETENTION;
            ignoredPropIds.add(worldHit.prop.id);
        } else {
            createBlockBreakParticles(worldHit.point, 0x888888, 3);
            break;
        }

        const stepAdv = Math.max(0.015, worldHit.distance + 0.015);
        cursor.addScaledVector(bDir, stepAdv);
        remainingDist -= stepAdv;
    }

    const tracerColor = getWeaponTracerColor(wStats.id, wStats.cat);
    const trailStart = barrelPos.clone().addScaledVector(bDir, bulletAppearanceRadius);
    const hitscanLife = 0.315 * getWeaponTrailMultiplier(wStats.id, wStats.cat);
    createHitscanTrail(trailStart, endPoint, tracerColor, wStats.id === 'mosquito' ? 0.21 : 0.045, hitscanLife);
    sendPlayerShoot(barrelPos, bDir, wStats.id);
}

export function stepBallisticBullet(
    b: any,
    delta: number,
    frameHittables: THREE.Object3D[],
    bulletRaycaster: THREE.Raycaster
): boolean {
    b.life -= delta;
    if (b.life <= 0) return true;

    if (!b.velocity) {
        b.velocity = b.dir.clone().multiplyScalar(b.speed || 150);
    }
    const baseGravity = b.isPellet
        ? 12.0
        : b.weaponId === 'dlq33' || b.weaponId === 'lw3_tundra'
          ? 8.0
          : b.weaponId === 'kar98k' || b.weaponId === 'sks'
            ? 9.0
            : 10.0;
    const gravity = baseGravity * 0.8;
    b.velocity.y -= gravity * delta;
    b.speed = b.velocity.length();
    b.dir.copy(b.velocity).normalize();

    if (!b.ignoredBlocks) b.ignoredBlocks = new Set<string>();
    if (!b.ignoredPropIds) b.ignoredPropIds = new Set<string>();
    if (!b.ignoredBarricades) b.ignoredBarricades = new Set<any>();
    if (b.worldPenUsed === undefined) b.worldPenUsed = 0;
    if (b.maxWorldPen === undefined) {
        const wRef = WEAPONS[b.weaponId] || SURVIVAL_WEAPONS[b.weaponId];
        b.maxWorldPen = getWeaponMaxBlockPenetration(wRef);
    }

    const p0 = b.mesh.position.clone();
    const travelDist = b.speed * delta;
    const segOrigin = p0.clone();
    let remainingDist = travelDist;
    let totalTraveled = 0;
    let destroyed = false;

    const worldDamageMult = state.gameMode === 'survival' ? 10 : 1;

    for (let step = 0; step < 16 && remainingDist > 0.01 && !destroyed; step++) {
        const worldHit = globals.chunkWorld
            ? globals.chunkWorld.raycastWorld(
                  segOrigin,
                  b.dir,
                  remainingDist,
                  globals.environmentMeshes,
                  b.ignoredBlocks,
                  b.ignoredPropIds
              )
            : null;
        const worldLimit = worldHit ? worldHit.distance : remainingDist;

        bulletRaycaster.set(segOrigin, b.dir);
        bulletRaycaster.near = 0.01;
        bulletRaycaster.far = Math.max(0.015, worldLimit);

        if (b.isVisualOnly && globals.yawObj) {
            const localBox = getPlayerHitboxBox3(0.03);
            const localHitPt = new THREE.Vector3();
            if (bulletRaycaster.ray.intersectBox(localBox, localHitPt)) {
                const hitDist = segOrigin.distanceTo(localHitPt);
                if (hitDist <= worldLimit) {
                    destroyed = true;
                    totalTraveled += hitDist;
                    createParticles(localHitPt, 0xff0000, 6);
                    playSound('hit');
                    break;
                }
            }
        }

        const intersections =
            frameHittables.length > 0 ? bulletRaycaster.intersectObjects(frameHittables, true) : [];

        for (let hIdx = 0; hIdx < intersections.length; hIdx++) {
            if (destroyed) break;
            const hit = intersections[hIdx];
            const rawObj: any = hit.object;

            const hitBarricade = activeStoneBarricades.find(
                (bar) =>
                    !b.ignoredBarricades.has(bar) && (bar.meshes.includes(rawObj) || bar.meshes.includes(rawObj.parent))
            );
            if (hitBarricade) {
                createParticles(hit.point, 0x777777, 4);
                if (!b.isVisualOnly) {
                    hitBarricade.hp -= b.damage;
                }
                playSound('hit');
                if (b.worldPenUsed < b.maxWorldPen) {
                    b.worldPenUsed++;
                    b.damage *= PENETRATION_DAMAGE_RETENTION;
                    if (b.worldDamage !== undefined) b.worldDamage *= PENETRATION_DAMAGE_RETENTION;
                    b.ignoredBarricades.add(hitBarricade);
                    continue;
                }
                destroyed = true;
                totalTraveled += hit.distance;
                break;
            }

            let playerTarget: any = rawObj;
            while (playerTarget && (!playerTarget.userData || !playerTarget.userData.isPlayer) && playerTarget.parent) {
                playerTarget = playerTarget.parent;
            }
            if (playerTarget && playerTarget.userData && playerTarget.userData.isPlayer) {
                destroyed = true;
                totalTraveled += hit.distance;
                createParticles(hit.point, 0xff0000, 5);
                playSound('hit');
                if (playerTarget.userData.playerModel?.triggerHitFlash) {
                    playerTarget.userData.playerModel.triggerHitFlash();
                }
                if (isMultiplayer && !b.isVisualOnly && playerTarget.userData.playerId) {
                    sendPlayerDamage(playerTarget.userData.playerId, b.damage, b.weaponId, hit.point);
                }
                break;
            }

            let obj: any = rawObj;
            while (obj && !obj.userData?.zombieData && obj.parent) obj = obj.parent;
            if (obj && obj.userData && obj.userData.zombieData) {
                const z = obj.userData.zombieData;
                if (!b.hits.includes(z) && !z.isDead) {
                    b.hits.push(z);
                    const { isHeadshot, finalDmgToSend } = applyZombieFlashAndDamage(
                        z,
                        b.weaponId,
                        b.damage,
                        hit.point,
                        1.0,
                        !!b.isVisualOnly
                    );

                    if (!b.isVisualOnly) {
                        if (isMultiplayer) {
                            sendZombieDamage(z.id, finalDmgToSend, isHeadshot, hit.point);
                        }
                        if (z.hp <= 0) {
                            killZombie(z, true);
                        } else {
                            playSound('hit');
                        }
                    } else {
                        playSound('hit');
                    }

                    if (b.hits.length >= b.pierce) {
                        destroyed = true;
                        totalTraveled += hit.distance;
                        break;
                    }
                }
            }
        }

        if (destroyed) break;

        if (!worldHit) {
            totalTraveled += remainingDist;
            remainingDist = 0;
            break;
        }

        const baseWorldDmg = b.worldDamage !== undefined ? b.worldDamage : b.damage;
        const worldDmg = baseWorldDmg * worldDamageMult;
        if (!b.isVisualOnly) {
            if (worldHit.kind === 'voxel') {
                globals.chunkWorld!.damageVoxel(worldHit.bx, worldHit.by, worldHit.bz, worldDmg, worldHit.point);
            } else if (worldHit.kind === 'prop') {
                globals.chunkWorld!.damageProp(worldHit.prop, worldDmg, worldHit.point);
            } else {
                createBlockBreakParticles(worldHit.point, 0x888888, 2);
            }
        } else {
            createBlockBreakParticles(worldHit.point, 0x888888, 2);
        }

        const hitUnbreakable =
            worldHit.kind === 'static' ||
            (worldHit.kind === 'voxel' && worldHit.blockType === BlockType.BEDROCK);

        if (hitUnbreakable || b.worldPenUsed >= b.maxWorldPen) {
            destroyed = true;
            totalTraveled += worldHit.distance;
            break;
        }

        b.worldPenUsed++;
        b.damage *= PENETRATION_DAMAGE_RETENTION;
        if (b.worldDamage !== undefined) b.worldDamage *= PENETRATION_DAMAGE_RETENTION;
        if (worldHit.kind === 'voxel') {
            b.ignoredBlocks.add(`${worldHit.bx},${worldHit.by},${worldHit.bz}`);
        } else if (worldHit.kind === 'prop') {
            b.ignoredPropIds.add(worldHit.prop.id);
        }

        const stepAdv = Math.min(remainingDist, Math.max(0.015, worldHit.distance + 0.015));
        segOrigin.addScaledVector(b.dir, stepAdv);
        totalTraveled += stepAdv;
        remainingDist -= stepAdv;
    }

    const p1 = p0.clone().addScaledVector(b.dir, totalTraveled);
    b.mesh.position.copy(p1);
    b.mesh.lookAt(p1.clone().add(b.dir));
    b.mesh.visible = !state.settings.performanceMode;

    const segStart = b.isPellet
        ? p1.clone().addScaledVector(b.dir, -totalTraveled * 0.16)
        : p1.clone().addScaledVector(b.dir, -totalTraveled * 0.49);
    const bCat = WEAPONS[b.weaponId]?.cat || SURVIVAL_WEAPONS[b.weaponId]?.cat;
    const tracerLife = (b.isPellet ? 0.075 : 0.22) * getWeaponTrailMultiplier(b.weaponId, bCat);
    createBulletTracerSegment(
        segStart,
        p1,
        b.tracerColor || 0xffea33,
        b.tracerThickness || (b.isPellet ? 0.025 : 0.04),
        tracerLife
    );

    if (!destroyed && b.mesh.position.y < BEDROCK_Y) {
        destroyed = true;
    }

    return destroyed;
}
