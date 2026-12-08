import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import {
  DIFFICULTIES,
  EnvironmentId,
  FoodType,
  GameHudState,
  GameOverSummary,
  GameSettings,
  SnakeCustomization,
} from '../types/game';
import { EnvironmentBuilder } from './environments';
import { FoodManager } from './foodModels';
import { Snake3D } from './snakeModel';
import { createContactShadowTexture } from './textures';
import { SoundEngine } from '../audio/soundEngine';
import { cacheAssetInIDB } from '../storage/gameStorage';

export interface EngineCallbacks {
  onHudUpdate: (hud: GameHudState) => void;
  onGameOver: (summary: GameOverSummary) => void;
  onContextLost: (lost: boolean) => void;
}

const _headPos = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _desiredLookAt = new THREE.Vector3();
const _currentLookAt = new THREE.Vector3();

export class SnakeEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private sound: SoundEngine;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;

  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;

  private shadowTex: THREE.CanvasTexture;
  private envBuilder: EnvironmentBuilder;
  private snake: Snake3D;
  private foodManager: FoodManager;

  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();

  // Game configuration & state
  private settings: GameSettings;
  private customization: SnakeCustomization;
  private mode: 'demo' | 'playing' | 'paused' | 'gameover' = 'demo';

  // Snake kinematics
  private headX = 0;
  private headZ = 0;
  private currentAngle = -Math.PI / 2; // pointing -Z (up on top-view screen)
  private targetAngle = -Math.PI / 2;
  private directionQueue: number[] = []; // queued target angles (rad)
  private currentSpeed = 8.6;
  private invulnTimer = 0;

  // Game scoring & progression
  private score = 0;
  private highScore = 0;
  private level = 1;
  private foodsEaten = 0;
  private lives = 1;
  private maxLives = 1;
  private multiplier = 1;
  private multiplierTimer = 0;
  private bonusSpawnTimer = 14;
  private lastFoodLabel: string | null = null;
  private elapsedSec = 0;
  private demoTurnTimer = 0;
  private hudSyncAccum = 0;

  constructor(
    container: HTMLElement,
    settings: GameSettings,
    customization: SnakeCustomization,
    highScore: number,
    sound: SoundEngine,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.settings = { ...settings };
    this.customization = { ...customization };
    this.highScore = highScore;
    this.sound = sound;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.scene = new THREE.Scene();

    // Studio Environment Reflection (RoomEnvironment)
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // Top-view perspective camera
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.5, 160);

    // Three-point outdoor lighting rig
    this.hemiLight = new THREE.HemisphereLight(0x8ad8b0, 0x263d26, 0.78);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff0d4, 2.3);
    this.keyLight.position.set(16, 28, 12);
    this.keyLight.castShadow = true;
    const shadowSize = this.settings.graphicsQuality === 'alta' ? 2048 : 1024;
    this.keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 75;
    const d = 17.5;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x7ae7c7, 0.45);
    this.rimLight.position.set(-16, 14, -18);
    this.scene.add(this.rimLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.shadowTex = createContactShadowTexture();
    this.envBuilder = new EnvironmentBuilder(maxAniso);
    this.snake = new Snake3D(maxAniso, this.shadowTex);
    this.foodManager = new FoodManager(this.shadowTex);

    this.scene.add(this.envBuilder.root);
    this.scene.add(this.foodManager.root);
    this.scene.add(this.snake.root);

    this.applyEnvironment(this.customization.environmentId);
    this.applySnakeCustomization(this.customization);
    this.resetDemoScene();

    // Snap camera immediately on first mount
    this.computeCameraTarget(this.settings.cameraTilt, _desiredCamPos, _desiredLookAt);
    this.camera.position.copy(_desiredCamPos);
    _currentLookAt.copy(_desiredLookAt);
    this.camera.lookAt(_currentLookAt);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.handleResize);
    this.clock.start();
    this.tick();
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onContextLost(true);
  };

  private handleContextRestored = (): void => {
    this.callbacks.onContextLost(false);
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  };

  private computeCameraTarget(tiltDeg: number, outPos: THREE.Vector3, outLook: THREE.Vector3): void {
    const aspect = Math.max(0.45, this.camera.aspect);
    const vFov = THREE.MathUtils.degToRad(this.camera.fov);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);

    // Guarantee full 26.8 x 26.8 arena + border curb remains inside frame on every device
    const arenaSpan = 28.6;
    const tiltRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(tiltDeg, 0, 45));

    const distForWidth = arenaSpan / (2 * Math.tan(hFov / 2));
    const foreshortenMargin = 1 + Math.sin(tiltRad) * 0.22;
    const distForHeight = (arenaSpan * Math.cos(tiltRad) * foreshortenMargin) / (2 * Math.tan(vFov / 2));

    const dist = Math.max(distForWidth, distForHeight) * 1.04;

    // On portrait mobile/tablet, shift lookAt slightly forward (+Z) so bottom touch controls stay clear of board
    const zOffset = aspect < 0.85 ? 1.3 : 0.0;
    outLook.set(0, 0, zOffset);
    outPos.set(
      0,
      Math.max(8, dist * Math.cos(tiltRad)),
      zOffset + dist * Math.sin(tiltRad),
    );
  }

  public updateSettings(next: GameSettings): void {
    const qualityChanged = next.graphicsQuality !== this.settings.graphicsQuality;
    this.settings = { ...next };

    if (qualityChanged) {
      this.applyEnvironment(this.customization.environmentId);
    }
  }

  public applySnakeCustomization(custom: SnakeCustomization): void {
    const envChanged = custom.environmentId !== this.customization.environmentId;
    this.customization = { ...custom };
    this.snake.applyAppearance(
      custom.speciesId,
      custom.primaryColor,
      custom.secondaryColor,
      custom.pattern,
    );
    if (envChanged) {
      this.applyEnvironment(custom.environmentId);
    }
  }

  public applyEnvironment(envId: EnvironmentId): void {
    const spec = this.envBuilder.getLightingSpec(envId);
    this.scene.background = new THREE.Color(spec.skyColor);
    this.scene.fog = new THREE.FogExp2(spec.skyColor, spec.fogDensity);

    this.hemiLight.color.setHex(spec.hemiSky);
    this.hemiLight.groundColor.setHex(spec.hemiGround);
    this.hemiLight.intensity = spec.hemiIntensity;

    this.keyLight.color.setHex(spec.sunColor);
    this.keyLight.intensity = spec.sunIntensity;
    this.keyLight.position.set(...spec.sunPos);

    this.rimLight.color.setHex(spec.rimColor);
    this.rimLight.intensity = spec.rimIntensity;

    this.envBuilder.buildEnvironment(envId, this.settings.graphicsQuality);
    if (this.mode === 'demo') {
      this.envBuilder.generateObstacles(envId, 3, 1);
    }
  }

  public setHighScore(score: number): void {
    this.highScore = score;
  }

  public resetDemoScene(): void {
    this.mode = 'demo';
    this.headX = 0;
    this.headZ = 2;
    this.currentAngle = -Math.PI / 2;
    this.targetAngle = -Math.PI / 2;
    this.directionQueue = [];
    this.currentSpeed = 6.5;

    this.envBuilder.generateObstacles(this.customization.environmentId, 3, 1);
    this.snake.reset(this.headX, this.headZ, 18, 0, -1);
    this.foodManager.clearAll();
    this.foodManager.spawnFood('maca_vermelha', 4.5, -3.5);
    this.foodManager.spawnFood('maca_dourada', -5.0, 4.0);
  }

  public startNewGame(custom: SnakeCustomization, settings: GameSettings, highScore: number): void {
    this.customization = { ...custom };
    this.settings = { ...settings };
    this.highScore = highScore;

    const diff = DIFFICULTIES[custom.difficultyId];
    this.mode = 'playing';
    this.score = 0;
    this.level = 1;
    this.foodsEaten = 0;
    this.maxLives = settings.livesEnabled ? 3 : 1;
    this.lives = this.maxLives;
    this.multiplier = 1;
    this.multiplierTimer = 0;
    this.bonusSpawnTimer = 14;
    this.lastFoodLabel = null;
    this.elapsedSec = 0;
    this.invulnTimer = 0;

    this.headX = 0;
    this.headZ = 2.5;
    this.currentAngle = -Math.PI / 2;
    this.targetAngle = -Math.PI / 2;
    this.directionQueue = [];
    this.currentSpeed = diff.baseSpeed;

    this.applySnakeCustomization(custom);
    this.envBuilder.generateObstacles(custom.environmentId, diff.baseObstacles, 1);
    this.snake.reset(this.headX, this.headZ, 14, 0, -1);
    this.foodManager.clearAll();
    this.spawnValidFood('maca_vermelha');
    this.emitHud();
  }

  public setPaused(paused: boolean): void {
    if (this.mode === 'playing' && paused) {
      this.mode = 'paused';
      this.sound.playPause(true);
    } else if (this.mode === 'paused' && !paused) {
      this.mode = 'playing';
      this.sound.playPause(false);
    }
  }

  public getMode(): string {
    return this.mode;
  }

  /**
   * Queue a cardinal or vector steering direction (dx, dz in world XZ plane).
   * Blocks instant 180-degree reversal and conflicting rapid commands.
   */
  public steerCardinal(dx: number, dz: number): void {
    if (this.mode !== 'playing') return;
    if (dx === 0 && dz === 0) return;

    const desiredAngle = Math.atan2(dz, dx);
    const refAngle =
      this.directionQueue.length > 0
        ? this.directionQueue[this.directionQueue.length - 1]
        : this.targetAngle;

    const diff = this.normalizeAngle(desiredAngle - refAngle);
    // Reject same direction (< 12 deg) or opposite 180 deg (> 150 deg)
    if (Math.abs(diff) < 0.22 || Math.abs(diff) > 2.65) {
      return;
    }

    if (this.directionQueue.length < 2) {
      this.directionQueue.push(desiredAngle);
    }
  }

  /**
   * Analog virtual joystick steering: smoothly sets target angle while clamping
   * away from an instant 180-degree self-reversal.
   */
  public steerAnalog(dx: number, dz: number): void {
    if (this.mode !== 'playing') return;
    const mag = Math.hypot(dx, dz);
    if (mag < 0.22) return;

    const desiredAngle = Math.atan2(dz, dx);
    const diff = this.normalizeAngle(desiredAngle - this.currentAngle);

    // If user pulls directly backward (> 140 deg), clamp turn to +/- 105 deg so snake smoothly U-turns
    if (Math.abs(diff) > 2.44) {
      const side = diff >= 0 ? 1 : -1;
      this.targetAngle = this.normalizeAngle(this.currentAngle + side * 1.85);
    } else {
      this.targetAngle = desiredAngle;
    }
    this.directionQueue = [];
  }

  private normalizeAngle(a: number): number {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  private spawnValidFood(type: FoodType): void {
    const limit = this.envBuilder.arenaHalfSize - 1.4;
    for (let attempt = 0; attempt < 60; attempt++) {
      const x = (Math.random() * 2 - 1) * limit;
      const z = (Math.random() * 2 - 1) * limit;

      if (this.envBuilder.isPositionBlocked(x, z, 1.35)) continue;
      if (this.snake.isPointNearBody(x, z, 1.55)) continue;
      const tooCloseToFood = this.foodManager
        .getFoods()
        .some((f) => Math.hypot(f.position.x - x, f.position.z - z) < 2.2);
      if (tooCloseToFood) continue;

      this.foodManager.spawnFood(type, x, z);
      return;
    }
    // Safe fallback
    this.foodManager.spawnFood(type, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const rawDelta = this.clock.getDelta();
    const delta = Math.min(rawDelta, 0.05);

    // Smooth camera tilt tracking
    this.computeCameraTarget(this.settings.cameraTilt, _desiredCamPos, _desiredLookAt);
    const camLerp = 1 - Math.exp(-6.5 * delta);
    this.camera.position.lerp(_desiredCamPos, camLerp);
    _currentLookAt.lerp(_desiredLookAt, camLerp);
    this.camera.lookAt(_currentLookAt);

    if (this.mode === 'demo') {
      this.updateDemo(delta);
    } else if (this.mode === 'playing') {
      this.updateGameplay(delta);
    }

    this.envBuilder.update(delta);
    this.foodManager.update(delta);

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateDemo(delta: number): void {
    // Graceful autonomous figure-eight/orbital patrol in background
    this.demoTurnTimer += delta;
    const steerTarget = Math.atan2(
      Math.cos(this.demoTurnTimer * 0.55) * 6.5 - this.headZ,
      Math.sin(this.demoTurnTimer * 0.38) * 8.0 - this.headX,
    );
    const diff = this.normalizeAngle(steerTarget - this.currentAngle);
    this.currentAngle = this.normalizeAngle(
      this.currentAngle + THREE.MathUtils.clamp(diff, -2.6 * delta, 2.6 * delta),
    );
    this.headX += Math.cos(this.currentAngle) * this.currentSpeed * delta;
    this.headZ += Math.sin(this.currentAngle) * this.currentSpeed * delta;
    this.snake.advanceHead(this.headX, this.headZ);
    this.snake.updateTransforms(delta, this.currentSpeed, 6);
  }

  private updateGameplay(delta: number): void {
    const diff = DIFFICULTIES[this.customization.difficultyId];
    this.elapsedSec += delta;

    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - delta);
    }

    if (this.multiplierTimer > 0) {
      this.multiplierTimer = Math.max(0, this.multiplierTimer - delta);
      if (this.multiplierTimer <= 0) {
        this.multiplier = 1;
      }
    }

    // Periodic bonus crystal / special fruit spawn
    this.bonusSpawnTimer -= delta;
    if (this.bonusSpawnTimer <= 0) {
      this.bonusSpawnTimer = 13 + Math.random() * 6;
      const existingSpecial = this.foodManager
        .getFoods()
        .some((f) => f.type === 'fruta_especial' || f.type === 'item_bonus');
      if (!existingSpecial) {
        this.spawnValidFood(Math.random() > 0.45 ? 'fruta_especial' : 'item_bonus');
      }
    }

    // Consume buffered cardinal queue when heading has nearly aligned
    if (this.directionQueue.length > 0) {
      const rem = Math.abs(this.normalizeAngle(this.targetAngle - this.currentAngle));
      if (rem < 0.25) {
        this.targetAngle = this.directionQueue.shift()!;
      }
    }

    // Smooth turning
    const angleDiff = this.normalizeAngle(this.targetAngle - this.currentAngle);
    const maxStep = diff.turnRate * delta;
    if (Math.abs(angleDiff) <= maxStep) {
      this.currentAngle = this.targetAngle;
    } else {
      this.currentAngle = this.normalizeAngle(
        this.currentAngle + Math.sign(angleDiff) * maxStep,
      );
    }

    // Advance head smoothly
    this.headX += Math.cos(this.currentAngle) * this.currentSpeed * delta;
    this.headZ += Math.sin(this.currentAngle) * this.currentSpeed * delta;

    this.snake.advanceHead(this.headX, this.headZ);

    // Find nearest food distance for tongue flick speed
    let nearestDist = 99;
    const foods = this.foodManager.getFoods();
    for (let i = 0; i < foods.length; i++) {
      const d = Math.hypot(foods[i].position.x - this.headX, foods[i].position.z - this.headZ);
      if (d < nearestDist) nearestDist = d;
    }

    this.snake.updateTransforms(delta, this.currentSpeed, nearestDist);

    // 1. Check Food Consumption
    const eatRadius = 1.05;
    for (let i = foods.length - 1; i >= 0; i--) {
      const f = foods[i];
      const dist = Math.hypot(f.position.x - this.headX, f.position.z - this.headZ);
      if (dist < eatRadius) {
        this.handleEatFood(f.id, f.type, f.points, f.growth, f.label, f.position.x, f.position.z);
        break;
      }
    }

    // Ensure at least one primary apple is always on the field
    const hasPrimary = this.foodManager
      .getFoods()
      .some((f) => f.type === 'maca_vermelha' || f.type === 'maca_dourada');
    if (!hasPrimary) {
      const nextPrimary: FoodType = Math.random() < 0.22 ? 'maca_dourada' : 'maca_vermelha';
      this.spawnValidFood(nextPrimary);
    }

    // 2. Check Collisions (Wall, Obstacles, Self)
    const arenaLimit = this.envBuilder.arenaHalfSize - 0.38;
    let collisionCause: 'parede' | 'obstaculo' | 'corpo' | null = null;

    if (Math.abs(this.headX) >= arenaLimit || Math.abs(this.headZ) >= arenaLimit) {
      collisionCause = 'parede';
    } else if (
      this.invulnTimer <= 0 &&
      this.envBuilder.obstacles.some(
        (o) => Math.hypot(o.x - this.headX, o.z - this.headZ) < o.radius + 0.34,
      )
    ) {
      collisionCause = 'obstaculo';
    } else if (this.invulnTimer <= 0 && this.snake.checkSelfCollision(this.headX, this.headZ)) {
      collisionCause = 'corpo';
    }

    if (collisionCause) {
      this.handleCollision(collisionCause, arenaLimit);
    }

    // Throttled HUD React sync (12Hz smooth)
    this.hudSyncAccum += delta;
    if (this.hudSyncAccum >= 0.08) {
      this.hudSyncAccum = 0;
      this.emitHud();
    }
  }

  private handleEatFood(
    id: number,
    type: FoodType,
    points: number,
    growth: number,
    label: string,
    fx: number,
    fz: number,
  ): void {
    this.foodManager.spawnEatParticles(fx, fz, type);
    this.foodManager.removeFood(id);
    this.snake.triggerEatAnimation();
    this.snake.grow(growth);
    this.sound.playEat(type);
    this.vibrate(25);

    if (type === 'fruta_especial') {
      this.multiplier = 2;
      this.multiplierTimer = 12;
    } else if (type === 'item_bonus' && this.settings.livesEnabled && this.lives < this.maxLives) {
      this.lives++;
    }

    const diff = DIFFICULTIES[this.customization.difficultyId];
    const gained = Math.round(points * diff.scoreMultiplier * this.multiplier);
    this.score += gained;
    this.foodsEaten++;
    this.lastFoodLabel = `${label} (+${gained})`;

    // Progressive speed bump per food
    this.currentSpeed = Math.min(diff.maxSpeed, this.currentSpeed + 0.14);

    // Level progression every 5 foods eaten
    const nextLevel = Math.floor(this.foodsEaten / 5) + 1;
    if (nextLevel > this.level) {
      this.level = nextLevel;
      this.currentSpeed = Math.min(
        diff.maxSpeed,
        diff.baseSpeed + (this.level - 1) * diff.speedPerLevel,
      );
      this.sound.playLevelUp();
      this.vibrate([30, 40, 40]);

      // Add progressive obstacles safely away from snake head
      const targetObs = Math.min(22, diff.baseObstacles + (this.level - 1) * diff.obstaclesPerLevel);
      if (targetObs > this.envBuilder.obstacles.length) {
        this.spawnSafeAdditionalObstacles(targetObs - this.envBuilder.obstacles.length);
      }
    }

    this.emitHud();
  }

  private spawnSafeAdditionalObstacles(count: number): void {
    // Rebuild obstacle count while keeping snake head safe
    const current = this.envBuilder.obstacles.length;
    const total = current + count;
    this.envBuilder.generateObstacles(this.customization.environmentId, total, this.level * 17);
    // Filter out any newly placed obstacle near snake head or body
    this.envBuilder.obstacles = this.envBuilder.obstacles.filter((o, idx) => {
      const near = this.snake.isPointNearBody(o.x, o.z, 2.8);
      if (near && this.envBuilder.obstacleGroup.children[idx]) {
        this.envBuilder.obstacleGroup.children[idx].visible = false;
      }
      return !near;
    });
  }

  private handleCollision(cause: 'parede' | 'obstaculo' | 'corpo', arenaLimit: number): void {
    if (this.lives > 1) {
      this.lives--;
      this.invulnTimer = 2.0;
      this.snake.triggerDamageBlink();
      this.sound.playDamage();
      this.vibrate([50, 40, 50]);

      if (cause === 'parede') {
        // Clamp back inside arena & turn inward safely
        this.headX = THREE.MathUtils.clamp(this.headX, -arenaLimit + 0.6, arenaLimit - 0.6);
        this.headZ = THREE.MathUtils.clamp(this.headZ, -arenaLimit + 0.6, arenaLimit - 0.6);
        this.targetAngle = Math.atan2(-this.headZ, -this.headX);
        this.currentAngle = this.targetAngle;
        this.directionQueue = [];
      }
      this.emitHud();
      return;
    }

    // Game Over
    this.lives = 0;
    this.mode = 'gameover';
    this.sound.playGameOver();
    this.vibrate([90, 50, 120]);
    this.emitHud();

    const isNewRecord = this.score > this.highScore && this.score > 0;
    this.callbacks.onGameOver({
      score: this.score,
      highScore: Math.max(this.highScore, this.score),
      isNewRecord,
      level: this.level,
      foodsEaten: this.foodsEaten,
      length: this.snake.getSegmentCount(),
      durationSec: Math.round(this.elapsedSec),
      cause,
      difficultyId: this.customization.difficultyId,
      environmentId: this.customization.environmentId,
    });
  }

  private vibrate(pattern: number | number[]): void {
    if (!this.settings.vibrationEnabled) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  }

  private emitHud(): void {
    const diff = DIFFICULTIES[this.customization.difficultyId];
    const speedRatio =
      (this.currentSpeed - diff.baseSpeed) / Math.max(0.1, diff.maxSpeed - diff.baseSpeed);
    const bonusFood = this.foodManager
      .getFoods()
      .find((f) => f.type === 'fruta_especial' || f.type === 'item_bonus');

    this.callbacks.onHudUpdate({
      score: this.score,
      highScore: Math.max(this.highScore, this.score),
      level: this.level,
      foodsEaten: this.foodsEaten,
      length: this.snake.getSegmentCount(),
      lives: this.lives,
      maxLives: this.maxLives,
      speedPercent: Math.round(THREE.MathUtils.clamp(speedRatio, 0, 1) * 100),
      multiplier: this.multiplier,
      multiplierTimer: Math.ceil(this.multiplierTimer),
      bonusActive: Boolean(bonusFood),
      bonusTimeLeft: bonusFood && bonusFood.ttl !== null ? Math.ceil(bonusFood.ttl) : 0,
      lastFoodLabel: this.lastFoodLabel,
      isNewRecord: this.score > this.highScore && this.score > 0,
      elapsedSec: Math.floor(this.elapsedSec),
    });
  }

  /**
   * Export customized 3D snake model as a standard binary .GLB file
   * and cache a copy in IndexedDB.
   */
  public async exportSnakeGLB(): Promise<void> {
    const exporter = new GLTFExporter();
    const glbBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
      exporter.parse(
        this.snake.root,
        (result) => {
          if (result instanceof ArrayBuffer) resolve(result);
          else reject(new Error('Expected binary GLB output'));
        },
        (err) => reject(err),
        { binary: true },
      );
    });

    const blob = new Blob([glbBuffer], { type: 'model/gltf-binary' });
    await cacheAssetInIDB(`snake_${this.customization.speciesId}.glb`, blob);

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `serpente-3d-${this.customization.speciesId}.glb`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  public getHeadPosition(): THREE.Vector3 {
    return this.snake.getHeadWorldPosition(_headPos);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.snake.dispose();
    this.foodManager.dispose();
    this.envBuilder.dispose();
    this.shadowTex.dispose();

    if (this.scene.environment) {
      this.scene.environment.dispose();
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
