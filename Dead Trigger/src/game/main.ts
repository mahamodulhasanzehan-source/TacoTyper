import { setupEngine, startGameLoop, cleanupEngine } from './core/Engine';
import { setupInput, cleanupInput } from './core/Input';
import { buildWeaponMesh, preloadAllWeapons } from './weapons/WeaponBuilder';
import { updateArmoryHighlights, updateBrightness, updateSurvivalHUD } from './ui/UIUtils';
import { spawnZombies } from './entities/ZombieManager';
import { closeNetwork } from './network';
import { state } from './state';
import { globals } from './globals';

export function initGame(canvas: HTMLCanvasElement) {
    setupEngine(canvas);
    setupInput();
    updateArmoryHighlights();
    updateBrightness();
    preloadAllWeapons();
    buildWeaponMesh('pistol');
    updateSurvivalHUD();
    spawnZombies(4);
    startGameLoop();
}

export function cleanupGame() {
    cleanupInput();
    cleanupEngine();
    closeNetwork();
    if ((globals as any).deathInterval) {
        clearInterval((globals as any).deathInterval);
        (globals as any).deathInterval = null;
    }
    (globals as any).isDead = false;
    state.gameMode = null;
    state.paused = false;
    state.menuOpen = null;
    state.keys = {};
    state.mouse = false;
    state.player.ads = false;
    state.player.jumpCharge = 0;
    state.player.dashCharge = 0;
    if (document.pointerLockElement === document.body) {
        document.exitPointerLock();
    }
}

export * from './state';
export * from './audio/AudioSys';
export * from './ui/UIUtils';
export * from './core/Input';
export * from './config/weapons';
