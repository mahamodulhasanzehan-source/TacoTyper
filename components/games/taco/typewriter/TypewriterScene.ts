import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import {
  buildTypewriterRig,
  PAPER_TOTAL_S,
  PAPER_W,
  PLATEN_R,
  TypebarRig,
  TypewriterRig,
  VIBRATOR_REST_Y,
} from './typewriterGeometry';
import {
  PAPER_CANVAS_H,
  PAPER_LINE_CHARS,
  PAPER_LINE_HEIGHT,
  PaperCanvasController,
  PaperRenderState,
} from './typewriterTextures';

const LINE_WORLD_HEIGHT = (PAPER_LINE_HEIGHT / PAPER_CANVAS_H) * PAPER_TOTAL_S;

const FRONT_CAMERA_POS = new THREE.Vector3(0, 3.65, 6.95);
const FRONT_CAMERA_TARGET = new THREE.Vector3(0, 2.25, -0.52);
const PAPER_CAMERA_TARGET = new THREE.Vector3(0, 3.02, -0.78);

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class TypewriterScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private rig: TypewriterRig;
  private paper: PaperCanvasController;
  private isSoftwareGl: boolean;

  private frameId = 0;
  private destroyed = false;
  private lastTime = 0;
  private resizeObserver: ResizeObserver;

  private targetCarriageX = 0;
  private currentCarriageX = 0;
  private targetPaperScroll = 0;
  private currentPaperScroll = 0;
  private leverKick = 0;
  private chassisShake = 0;
  private vibratorLift = 0;
  private vibratorColor: 'green' | 'red' = 'green';
  private flashTimer = 0;
  private flashState: 'none' | 'correct' | 'wrong' = 'none';
  private cursorBlinkTime = 0;
  private cursorVisible = true;
  private spoolAngle = 0;
  private strikeCount = 0;
  private mobilePaperFocus = false;
  private currentCamPos = new THREE.Vector3();
  private targetCamPos = new THREE.Vector3();
  private currentCamLook = new THREE.Vector3();
  private targetCamLook = new THREE.Vector3();

  private latestPaperState: PaperRenderState = {
    pastLines: [],
    activeLines: [],
    activeLineIdx: 0,
    upcomingLines: [],
    scrollLines: 0,
    showCursor: true,
    flashState: 'none',
  };
  private paperDirty = true;

  constructor(container: HTMLElement) {
    this.container = container;
    this.isSoftwareGl = detectSoftwareGl();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0d12);
    this.scene.fog = new THREE.FogExp2(0x0b0d12, 0.055);

    const w = Math.max(container.clientWidth, 1);
    const h = Math.max(container.clientHeight, 1);
    this.camera = new THREE.PerspectiveCamera(38, w / h, 0.1, 70);
    this.applyFrontCamera(w, h, true);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(w, h);
    container.appendChild(this.renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Warm/cool 3-point desk studio lighting rig
    const hemi = new THREE.HemisphereLight(0xf6e6c8, 0x2c1f16, 0.92);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffe6c0, 2.4);
    keyLight.position.set(2.8, 6.4, 5.8);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.left = -6;
    keyLight.shadow.camera.right = 6;
    keyLight.shadow.camera.top = 6;
    keyLight.shadow.camera.bottom = -6;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 18;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
    this.scene.add(keyLight);

    // Soft front fill keeping the aged paper sheet brightly & evenly legible
    const fillLight = new THREE.DirectionalLight(0x9fb8e8, 0.95);
    fillLight.position.set(-4.6, 3.8, 4.4);
    this.scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xf6d3a0, 0.95);
    rimLight.position.set(-1.5, 4.6, -5.4);
    this.scene.add(rimLight);

    if (!this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const softbox = new THREE.RectAreaLight(0xfff1dc, 1.85, 6.2, 3.2);
      softbox.position.set(0.4, 5.4, 3.6);
      softbox.lookAt(0, 1.4, 0.2);
      this.scene.add(softbox);
    }

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.paper = new PaperCanvasController(maxAniso, () => {
      this.paperDirty = true;
    });
    this.rig = buildTypewriterRig(this.paper.texture, maxAniso);
    this.scene.add(this.rig.root);

    this.paper.render(this.latestPaperState);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.lastTime = performance.now();
    this.tick();
  }

  private computeCameraPose(w: number, h: number): { pos: THREE.Vector3; target: THREE.Vector3 } {
    const aspect = Math.max(w, 1) / Math.max(h, 1);
    if (this.mobilePaperFocus) {
      const halfFovRad = (this.camera.fov * Math.PI) / 360;
      const tanHalfFov = Math.tan(halfFovRad);
      // Frame mostly the paper sheet (~3.08 units wide centered smoothly near active text) above the phone keyboard
      const desiredHalfH = Math.max(1.18, 1.54 / Math.max(aspect, 0.55));
      const dist = desiredHalfH / tanHalfFov;
      const target = PAPER_CAMERA_TARGET.clone();
      const pos = new THREE.Vector3(0, target.y + dist * 0.06, target.z + dist * 0.998);
      return { pos, target };
    }

    const aspectScale = aspect < 1.25 ? Math.min(1.55, 1.25 / aspect) : 1;
    const offset = FRONT_CAMERA_POS.clone().sub(FRONT_CAMERA_TARGET).multiplyScalar(aspectScale);
    return {
      pos: FRONT_CAMERA_TARGET.clone().add(offset),
      target: FRONT_CAMERA_TARGET.clone(),
    };
  }

  private applyFrontCamera(w: number, h: number, immediate = false) {
    const { pos, target } = this.computeCameraPose(w, h);
    this.targetCamPos.copy(pos);
    this.targetCamLook.copy(target);
    if (immediate) {
      this.currentCamPos.copy(pos);
      this.currentCamLook.copy(target);
      this.camera.position.copy(pos);
      this.camera.lookAt(target);
    }
  }

  setMobilePaperFocus(focused: boolean) {
    if (this.mobilePaperFocus === focused) return;
    this.mobilePaperFocus = focused;
    const w = Math.max(this.container.clientWidth, 1);
    const h = Math.max(this.container.clientHeight, 1);
    this.applyFrontCamera(w, h, false);
  }

  private handleResize() {
    if (this.destroyed) return;
    const w = Math.max(this.container.clientWidth, 1);
    const h = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.applyFrontCamera(w, h, false);
    this.renderer.setSize(w, h);
  }

  updatePaper(state: Omit<PaperRenderState, 'scrollLines' | 'showCursor' | 'flashState'>) {
    this.latestPaperState = {
      ...state,
      scrollLines: this.currentPaperScroll,
      showCursor: this.cursorVisible,
      flashState: this.flashState,
    };
    this.paperDirty = true;

    // True 1:1 physical carriage travel so the active character sits dead-center at X = 0
    const activeLine = state.activeLines[state.activeLineIdx];
    const col = activeLine ? Math.min(activeLine.typed.length, PAPER_LINE_CHARS) : 0;
    const cursorU = activeLine
      ? this.paper.getCursorXFraction(activeLine.text, col)
      : this.paper.getLeftMarginFraction();
    const localPaperX = (cursorU - 0.5) * PAPER_W;
    this.targetCarriageX = THREE.MathUtils.clamp(-localPaperX, -1.68, 1.68);
  }

  triggerKeyStrike(char: string, correct: boolean) {
    const upper = char.toUpperCase();

    if (char === ' ') {
      this.rig.spaceKey.pressTarget = 1;
    } else {
      const keyRig = this.rig.keys.get(upper);
      if (keyRig) {
        keyRig.pressTarget = 1;
      }
    }

    // Swing the matching typebar arm up to strike the paper
    let bar: TypebarRig | undefined;
    if (char !== ' ') {
      bar = this.rig.typebars.get(upper);
      if (!bar) {
        bar = this.rig.typebarOrder[this.strikeCount % this.rig.typebarOrder.length];
      }
      if (bar) {
        bar.phase = 'up';
        bar.progress = Math.max(bar.progress, 0.02);
        bar.inkTint = correct ? 'green' : 'red';
      }
    }

    this.vibratorColor = correct ? 'green' : 'red';
    this.vibratorLift = 1;
    const vibMat = this.rig.vibratorRibbonMesh.material as THREE.MeshStandardMaterial;
    vibMat.color.setHex(correct ? 0x16a34a : 0xdc2626);

    this.flashState = correct ? 'correct' : 'wrong';
    this.flashTimer = 0.22;
    this.chassisShake = correct ? 0.012 : 0.024;
    this.spoolAngle += 0.09;
    this.strikeCount += 1;
    this.paperDirty = true;
  }

  triggerPaperFeed(lineDelta = 1.6, isCarriageReturn = true) {
    this.currentPaperScroll += lineDelta;
    this.targetPaperScroll = 0;
    if (isCarriageReturn) {
      this.leverKick = 1;
    }
    this.paperDirty = true;
  }

  triggerBackspace() {
    this.chassisShake = 0.008;
    this.paperDirty = true;
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    gl.flush();
    const poll = () => {
      if (this.destroyed) {
        gl.deleteSync(sync);
        return;
      }
      const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.destroyed) return;
    const now = performance.now();
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    if (
      this.currentCamPos.distanceToSquared(this.targetCamPos) > 0.0001 ||
      this.currentCamLook.distanceToSquared(this.targetCamLook) > 0.0001
    ) {
      this.currentCamPos.x = THREE.MathUtils.damp(this.currentCamPos.x, this.targetCamPos.x, 10, dt);
      this.currentCamPos.y = THREE.MathUtils.damp(this.currentCamPos.y, this.targetCamPos.y, 10, dt);
      this.currentCamPos.z = THREE.MathUtils.damp(this.currentCamPos.z, this.targetCamPos.z, 10, dt);
      this.currentCamLook.x = THREE.MathUtils.damp(this.currentCamLook.x, this.targetCamLook.x, 10, dt);
      this.currentCamLook.y = THREE.MathUtils.damp(this.currentCamLook.y, this.targetCamLook.y, 10, dt);
      this.currentCamLook.z = THREE.MathUtils.damp(this.currentCamLook.z, this.targetCamLook.z, 10, dt);
    }

    const followX = this.mobilePaperFocus ? this.currentCarriageX * 0.56 : 0;
    this.camera.position.set(this.currentCamPos.x + followX, this.currentCamPos.y, this.currentCamPos.z);
    this.camera.lookAt(this.currentCamLook.x + followX, this.currentCamLook.y, this.currentCamLook.z);

    // Cursor blink
    this.cursorBlinkTime += dt;
    if (this.cursorBlinkTime >= 0.52) {
      this.cursorBlinkTime = 0;
      this.cursorVisible = !this.cursorVisible;
      this.paperDirty = true;
    }

    // Smooth continuous paper feed coupled 1:1 to platen cylinder & knob circumference rotation
    if (Math.abs(this.currentPaperScroll - this.targetPaperScroll) > 0.002) {
      const prevScroll = this.currentPaperScroll;
      this.currentPaperScroll = THREE.MathUtils.damp(this.currentPaperScroll, this.targetPaperScroll, 10.5, dt);
      const deltaScroll = prevScroll - this.currentPaperScroll;
      this.rig.platenGroup.rotation.x -= (deltaScroll * LINE_WORLD_HEIGHT) / PLATEN_R;
      this.paperDirty = true;
    } else if (this.currentPaperScroll !== 0) {
      this.currentPaperScroll = 0;
      this.paperDirty = true;
    }

    // Flash decay on active line
    if (this.flashTimer > 0) {
      this.flashTimer = Math.max(0, this.flashTimer - dt);
      if (this.flashTimer === 0) {
        this.flashState = 'none';
        this.paperDirty = true;
      }
    }

    // Re-render paper canvas only when dirty
    if (this.paperDirty) {
      this.latestPaperState.scrollLines = this.currentPaperScroll;
      this.latestPaperState.showCursor = this.cursorVisible;
      this.latestPaperState.flashState = this.flashState;
      this.paper.render(this.latestPaperState);
      this.paperDirty = false;
    }

    // Smooth 1:1 mechanical carriage travel
    this.currentCarriageX = THREE.MathUtils.damp(this.currentCarriageX, this.targetCarriageX, 14.5, dt);
    this.rig.carriageGroup.position.x = this.currentCarriageX;

    // Carriage return lever kick
    if (this.leverKick > 0.001) {
      this.leverKick = THREE.MathUtils.damp(this.leverKick, 0, 8, dt);
      this.rig.returnLeverGroup.rotation.y = this.leverKick * 0.28;
    }

    // Chassis impact micro-shake
    if (this.chassisShake > 0.0005) {
      this.chassisShake = THREE.MathUtils.damp(this.chassisShake, 0, 22, dt);
      this.rig.chassisGroup.position.y = -this.chassisShake;
    } else {
      this.rig.chassisGroup.position.y = 0;
    }

    // Ribbon vibrator fork lift on key strike
    this.vibratorLift = THREE.MathUtils.damp(this.vibratorLift, 0, 14, dt);
    this.rig.vibratorGroup.position.y =
      VIBRATOR_REST_Y + this.vibratorLift * (this.vibratorColor === 'red' ? 0.14 : 0.095);

    // Ribbon spool slow turning
    this.rig.spoolLeft.rotation.y = THREE.MathUtils.damp(this.rig.spoolLeft.rotation.y, this.spoolAngle, 12, dt);
    this.rig.spoolRight.rotation.y = THREE.MathUtils.damp(this.rig.spoolRight.rotation.y, this.spoolAngle, 12, dt);

    // Animate depressed keycaps springing back up
    const animateKey = (k: { mesh: THREE.Group; restY: number; pressOffset: number; pressTarget: number }, depth: number) => {
      if (k.pressTarget > 0) {
        k.pressOffset = THREE.MathUtils.damp(k.pressOffset, depth, 42, dt);
        if (k.pressOffset > depth * 0.88) k.pressTarget = 0;
      } else {
        k.pressOffset = THREE.MathUtils.damp(k.pressOffset, 0, 20, dt);
      }
      k.mesh.position.y = k.restY - k.pressOffset;
    };
    this.rig.keys.forEach((k) => animateKey(k, 0.068));
    animateKey(this.rig.spaceKey, 0.06);

    // Animate articulated typebars whipping up to hit the paper strike point
    for (let i = 0; i < this.rig.typebarOrder.length; i++) {
      const bar = this.rig.typebarOrder[i];
      if (bar.phase === 'up') {
        bar.progress += dt * 19.5;
        if (bar.progress >= 1) {
          bar.progress = 1;
          bar.phase = 'down';
        }
        const eased = 1 - Math.pow(1 - bar.progress, 2.2);
        bar.pivot.rotation.x = -THREE.MathUtils.lerp(bar.restPitch, bar.strikePitch, eased);
      } else if (bar.phase === 'down') {
        bar.progress -= dt * 11.5;
        if (bar.progress <= 0) {
          bar.progress = 0;
          bar.phase = 'idle';
        }
        const eased = bar.progress * bar.progress;
        bar.pivot.rotation.x = -THREE.MathUtils.lerp(bar.restPitch, bar.strikePitch, eased);
      }
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  dispose() {
    this.destroyed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.paper.dispose();
    this.rig.disposables.geometries.forEach((g) => g.dispose());
    this.rig.disposables.materials.forEach((m) => m.dispose());
    this.rig.disposables.textures.forEach((t) => t.dispose());
    if (this.scene.environment) this.scene.environment.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
