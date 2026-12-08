import * as THREE from 'three';
import { ScalePatternId, SnakeSpeciesId, SNAKE_SPECIES } from '../types/game';
import { createReptileEyeTexture, createSnakeScaleTextures, disposePBRSet, PBRTextureSet } from './textures';

interface PathSample {
  x: number;
  z: number;
  dist: number; // cumulative arc distance from start
}

interface SwallowWave {
  distFromHead: number;
  strength: number;
}

const _pos = new THREE.Vector3();
const _nextPos = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _perp = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();

export class Snake3D {
  public readonly root = new THREE.Group();
  private headGroup = new THREE.Group();
  private lowerJawGroup = new THREE.Group();
  private tongueGroup = new THREE.Group();
  private rattleGroup = new THREE.Group();
  private segments: THREE.Mesh[] = [];
  private segmentShadows: THREE.Mesh[] = [];

  private scaleTextures: PBRTextureSet | null = null;
  private eyeTexture: THREE.CanvasTexture | null = null;
  private bodyMaterial: THREE.MeshPhysicalMaterial;
  private bellyMaterial: THREE.MeshStandardMaterial;
  private eyeMaterial: THREE.MeshPhysicalMaterial;
  private tongueMaterial: THREE.MeshStandardMaterial;
  private nostrilMaterial: THREE.MeshStandardMaterial;
  private rattleMaterial: THREE.MeshStandardMaterial;
  private shadowMaterial: THREE.MeshBasicMaterial;

  private segmentGeo: THREE.SphereGeometry;
  private shadowGeo: THREE.PlaneGeometry;

  private path: PathSample[] = [];
  private totalPathDist = 0;
  private targetSegmentCount = 14;
  private segmentSpacing = 0.34;
  private baseRadius = 0.39;

  private slitherPhase = 0;
  private tongueTimer = 0;
  private eatAnim = 0; // 0..1 jaw open impulse
  private swallowWaves: SwallowWave[] = [];
  private blinkFlash = 0;
  private hasRattle = false;

  private anisotropy: number;

  constructor(anisotropy: number, shadowTex: THREE.CanvasTexture) {
    this.anisotropy = anisotropy;
    this.root.name = 'Serpente3D';

    this.bodyMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.45,
      metalness: 0.04,
      clearcoat: 0.38,
      clearcoatRoughness: 0.28,
      normalScale: new THREE.Vector2(1.15, 1.15),
    });

    this.bellyMaterial = new THREE.MeshStandardMaterial({
      color: 0xe6e0b8,
      roughness: 0.55,
      metalness: 0.02,
    });

    this.eyeMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.06,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    });

    this.tongueMaterial = new THREE.MeshStandardMaterial({
      color: 0xd92b4b,
      roughness: 0.32,
      metalness: 0.05,
    });

    this.nostrilMaterial = new THREE.MeshStandardMaterial({
      color: 0x0b0b0b,
      roughness: 0.9,
    });

    this.rattleMaterial = new THREE.MeshStandardMaterial({
      color: 0xc2ab7e,
      roughness: 0.68,
      metalness: 0.05,
    });

    this.shadowMaterial = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.42,
    });

    this.segmentGeo = new THREE.SphereGeometry(1, 22, 16);
    this.shadowGeo = new THREE.PlaneGeometry(1, 1);
    this.shadowGeo.rotateX(-Math.PI / 2);

    this.buildHead();
    this.buildRattle();
    this.root.add(this.headGroup);
    this.root.add(this.rattleGroup);
  }

  private buildHead(): void {
    this.headGroup.name = 'Cabeca';

    // 1. Sculpted Upper Cranium & Snout (+Z is forward direction)
    const craniumGeo = new THREE.SphereGeometry(0.46, 26, 20);
    const pos = craniumGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);

      // Taper towards snout (+Z), widen cheeks (-Z)
      if (z > 0) {
        const t = z / 0.46;
        x *= 1 - t * 0.42;
        y *= 1 - t * 0.36;
        z *= 1.48; // elongate snout
      } else {
        const t = Math.abs(z) / 0.46;
        x *= 1 + Math.sin(t * Math.PI) * 0.14; // viper jaw flare
        z *= 0.92;
      }

      // Flatten underside and slight brow ridges
      if (y < 0) y *= 0.58;
      else y *= 0.78;

      if (y > 0.12 && z > 0.02 && z < 0.35 && Math.abs(x) > 0.15) {
        y += 0.045; // supraorbital brow ridge
      }

      pos.setXYZ(i, x, y, z);
    }
    craniumGeo.computeVertexNormals();

    const craniumMesh = new THREE.Mesh(craniumGeo, this.bodyMaterial);
    craniumMesh.position.set(0, 0.04, 0.05);
    craniumMesh.castShadow = true;
    craniumMesh.receiveShadow = true;
    this.headGroup.add(craniumMesh);

    // 2. Articulated Lower Jaw
    const jawGeo = new THREE.SphereGeometry(0.38, 18, 12);
    const jPos = jawGeo.attributes.position;
    for (let i = 0; i < jPos.count; i++) {
      let x = jPos.getX(i);
      let y = jPos.getY(i);
      let z = jPos.getZ(i);
      if (z > 0) {
        const t = z / 0.38;
        x *= 1 - t * 0.44;
        z *= 1.45;
      }
      y *= 0.36;
      jPos.setXYZ(i, x, y, z);
    }
    jawGeo.computeVertexNormals();
    const jawMesh = new THREE.Mesh(jawGeo, this.bellyMaterial);
    jawMesh.position.set(0, -0.06, 0.24);
    jawMesh.castShadow = true;
    this.lowerJawGroup.position.set(0, -0.04, -0.14);
    this.lowerJawGroup.add(jawMesh);
    this.headGroup.add(this.lowerJawGroup);

    // 3. 3D Eyes (Left & Right) with slit pupils
    const eyeGeo = new THREE.SphereGeometry(0.115, 16, 14);
    const leftEye = new THREE.Mesh(eyeGeo, this.eyeMaterial);
    leftEye.position.set(0.24, 0.17, 0.22);
    leftEye.rotation.y = Math.PI * 0.42;
    leftEye.rotation.z = -0.12;
    this.headGroup.add(leftEye);

    const rightEye = new THREE.Mesh(eyeGeo, this.eyeMaterial);
    rightEye.position.set(-0.24, 0.17, 0.22);
    rightEye.rotation.y = -Math.PI * 0.42;
    rightEye.rotation.z = 0.12;
    this.headGroup.add(rightEye);

    // 4. Recessed Nostrils
    const nostrilGeo = new THREE.SphereGeometry(0.032, 8, 8);
    const leftNostril = new THREE.Mesh(nostrilGeo, this.nostrilMaterial);
    leftNostril.position.set(0.11, 0.09, 0.62);
    leftNostril.scale.set(0.8, 0.7, 1.2);
    this.headGroup.add(leftNostril);

    const rightNostril = new THREE.Mesh(nostrilGeo, this.nostrilMaterial);
    rightNostril.position.set(-0.11, 0.09, 0.62);
    rightNostril.scale.set(0.8, 0.7, 1.2);
    this.headGroup.add(rightNostril);

    // 5. Forked Animated Tongue
    const stemGeo = new THREE.CylinderGeometry(0.018, 0.024, 0.46, 8);
    stemGeo.rotateX(Math.PI / 2);
    const stem = new THREE.Mesh(stemGeo, this.tongueMaterial);
    stem.position.set(0, 0, 0.23);
    this.tongueGroup.add(stem);

    const forkGeo = new THREE.CylinderGeometry(0.006, 0.016, 0.2, 6);
    forkGeo.rotateX(Math.PI / 2);
    const forkL = new THREE.Mesh(forkGeo, this.tongueMaterial);
    forkL.position.set(0.045, 0, 0.52);
    forkL.rotation.y = 0.42;
    this.tongueGroup.add(forkL);

    const forkR = new THREE.Mesh(forkGeo, this.tongueMaterial);
    forkR.position.set(-0.045, 0, 0.52);
    forkR.rotation.y = -0.42;
    this.tongueGroup.add(forkR);

    this.tongueGroup.position.set(0, -0.02, 0.34);
    this.headGroup.add(this.tongueGroup);
  }

  private buildRattle(): void {
    this.rattleGroup.name = 'Chocalho';
    for (let i = 0; i < 4; i++) {
      const r = 0.13 - i * 0.02;
      const ringGeo = new THREE.SphereGeometry(r, 12, 10);
      ringGeo.scale(1.1, 0.85, 1.3);
      const ring = new THREE.Mesh(ringGeo, this.rattleMaterial);
      ring.position.set(0, 0, -i * 0.13);
      ring.castShadow = true;
      this.rattleGroup.add(ring);
    }
    this.rattleGroup.visible = false;
  }

  public applyAppearance(
    speciesId: SnakeSpeciesId,
    primaryColor: string,
    secondaryColor: string,
    pattern: ScalePatternId,
  ): void {
    const species = SNAKE_SPECIES.find((s) => s.id === speciesId) ?? SNAKE_SPECIES[0];
    this.hasRattle = Boolean(species.hasRattle);
    this.rattleGroup.visible = this.hasRattle;

    disposePBRSet(this.scaleTextures);
    this.scaleTextures = createSnakeScaleTextures(
      primaryColor,
      secondaryColor,
      species.bellyColor,
      pattern,
      this.anisotropy,
    );

    this.bodyMaterial.map = this.scaleTextures.map;
    this.bodyMaterial.normalMap = this.scaleTextures.normalMap;
    this.bodyMaterial.roughnessMap = this.scaleTextures.roughnessMap;
    this.bodyMaterial.needsUpdate = true;

    this.bellyMaterial.color.set(species.bellyColor);

    if (this.eyeTexture) this.eyeTexture.dispose();
    this.eyeTexture = createReptileEyeTexture(species.eyeColor, this.anisotropy);
    this.eyeMaterial.map = this.eyeTexture;
    this.eyeMaterial.needsUpdate = true;
  }

  public reset(startX = 0, startZ = 0, initialLength = 14, dirX = 0, dirZ = -1): void {
    this.targetSegmentCount = initialLength;
    this.swallowWaves = [];
    this.eatAnim = 0;
    this.blinkFlash = 0;
    this.slitherPhase = 0;

    // Seed smooth straight trail behind head
    this.path = [];
    this.totalPathDist = 0;
    const seedSteps = 120;
    const stepLen = 0.14;
    for (let i = seedSteps; i >= 0; i--) {
      const px = startX - dirX * i * stepLen;
      const pz = startZ - dirZ * i * stepLen;
      const dist = (seedSteps - i) * stepLen;
      this.path.push({ x: px, z: pz, dist });
      this.totalPathDist = dist;
    }

    this.syncSegmentPool();
    this.updateTransforms(0, 0, 10);
  }

  public grow(amount: number): void {
    this.targetSegmentCount = Math.min(180, this.targetSegmentCount + amount);
    this.syncSegmentPool();
  }

  public triggerEatAnimation(): void {
    this.eatAnim = 1.0;
    this.swallowWaves.push({ distFromHead: 0.4, strength: 1.0 });
  }

  public triggerDamageBlink(): void {
    this.blinkFlash = 1.8;
  }

  private syncSegmentPool(): void {
    while (this.segments.length < this.targetSegmentCount) {
      const mesh = new THREE.Mesh(this.segmentGeo, this.bodyMaterial);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.root.add(mesh);
      this.segments.push(mesh);

      const shadow = new THREE.Mesh(this.shadowGeo, this.shadowMaterial);
      shadow.position.y = 0.015;
      this.root.add(shadow);
      this.segmentShadows.push(shadow);
    }

    for (let i = 0; i < this.segments.length; i++) {
      const active = i < this.targetSegmentCount;
      this.segments[i].visible = active;
      this.segmentShadows[i].visible = active;
    }
  }

  public advanceHead(x: number, z: number): void {
    const last = this.path[this.path.length - 1];
    if (!last) {
      this.path.push({ x, z, dist: 0 });
      this.totalPathDist = 0;
      return;
    }
    const segDist = Math.hypot(x - last.x, z - last.z);
    if (segDist < 0.015) return;

    this.totalPathDist += segDist;
    this.path.push({ x, z, dist: this.totalPathDist });

    // Prune old path beyond tail length + margin
    const maxNeededDist = (this.targetSegmentCount + 6) * this.segmentSpacing;
    const minDist = this.totalPathDist - maxNeededDist;
    while (this.path.length > 2 && this.path[1].dist < minDist) {
      this.path.shift();
    }
  }

  private samplePathAtDistanceFromHead(distBack: number, out: THREE.Vector3): void {
    const targetDist = Math.max(this.path[0].dist, this.totalPathDist - distBack);
    // Binary search on monotonically increasing dist
    let lo = 0;
    let hi = this.path.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (this.path[mid].dist <= targetDist) lo = mid;
      else hi = mid;
    }
    const a = this.path[lo];
    const b = this.path[hi];
    const span = b.dist - a.dist;
    const t = span > 1e-5 ? (targetDist - a.dist) / span : 0;
    out.set(a.x + (b.x - a.x) * t, 0, a.z + (b.z - a.z) * t);
  }

  public updateTransforms(delta: number, speed: number, nearestFoodDist: number): void {
    if (this.path.length < 2) return;

    this.slitherPhase += delta * (4.2 + speed * 0.55);

    // Invulnerability blink timer
    if (this.blinkFlash > 0) {
      this.blinkFlash = Math.max(0, this.blinkFlash - delta);
      const visibleBlink = Math.floor(this.blinkFlash * 14) % 2 === 0;
      this.root.visible = this.blinkFlash === 0 ? true : visibleBlink;
    } else {
      this.root.visible = true;
    }

    // Jaw eating impulse
    if (this.eatAnim > 0) {
      this.eatAnim = Math.max(0, this.eatAnim - delta * 2.8);
    }
    const jawAngle = Math.sin(this.eatAnim * Math.PI) * 0.58;
    this.lowerJawGroup.rotation.x = jawAngle;

    // Tongue flicking (faster when near food!)
    const tongueFreq = nearestFoodDist < 4.5 ? 2.4 : 1.1;
    this.tongueTimer += delta * tongueFreq;
    const cycle = this.tongueTimer % 2.4;
    let tongueExtend = 0;
    if (cycle < 0.45) {
      tongueExtend = Math.sin((cycle / 0.45) * Math.PI);
    } else if (cycle > 0.55 && cycle < 0.9) {
      tongueExtend = Math.sin(((cycle - 0.55) / 0.35) * Math.PI) * 0.85;
    }
    this.tongueGroup.position.z = 0.22 + tongueExtend * 0.34;
    this.tongueGroup.rotation.x = Math.sin(this.slitherPhase * 3.5) * 0.08 * tongueExtend;
    this.tongueGroup.visible = tongueExtend > 0.05;

    // Advance swallow bulges down the body
    for (let i = this.swallowWaves.length - 1; i >= 0; i--) {
      this.swallowWaves[i].distFromHead += delta * 6.5;
      if (this.swallowWaves[i].distFromHead > this.targetSegmentCount * this.segmentSpacing) {
        this.swallowWaves.splice(i, 1);
      }
    }

    // Position Head at latest path point, oriented along tangent
    this.samplePathAtDistanceFromHead(0, _pos);
    this.samplePathAtDistanceFromHead(0.28, _nextPos);
    _dir.subVectors(_pos, _nextPos);
    if (_dir.lengthSq() > 1e-6) {
      _dir.normalize();
    } else {
      _dir.set(0, 0, -1);
    }

    // Subtle organic lateral head weave while maintaining direction
    const headSway = Math.sin(this.slitherPhase) * 0.035;
    _perp.set(-_dir.z, 0, _dir.x);
    this.headGroup.position.set(
      _pos.x + _perp.x * headSway,
      this.baseRadius * 0.88,
      _pos.z + _perp.z * headSway,
    );
    _lookTarget.copy(this.headGroup.position).add(_dir);
    this.headGroup.lookAt(_lookTarget);

    // Position articulated body segments with uniform arc-length spacing & sinusoidal undulation
    const count = this.targetSegmentCount;
    for (let i = 0; i < count; i++) {
      const distBack = (i + 1) * this.segmentSpacing;
      this.samplePathAtDistanceFromHead(distBack, _pos);
      this.samplePathAtDistanceFromHead(distBack + 0.22, _nextPos);
      _dir.subVectors(_pos, _nextPos);
      if (_dir.lengthSq() > 1e-6) _dir.normalize();
      else _dir.set(0, 0, -1);

      _perp.set(-_dir.z, 0, _dir.x);

      // Progressive anatomical taper: neck slightly slimmer -> muscular torso -> pointed tail
      const normIdx = i / Math.max(1, count - 1);
      let radiusFactor = 1.0;
      if (i < 3) {
        radiusFactor = 0.78 + (i / 3) * 0.22; // neck taper
      } else if (normIdx > 0.55) {
        const tailT = (normIdx - 0.55) / 0.45;
        radiusFactor = THREE.MathUtils.lerp(1.0, 0.24, Math.pow(tailT, 1.15));
      }

      // Swallow bulge effect
      let bulge = 0;
      for (let w = 0; w < this.swallowWaves.length; w++) {
        const d = Math.abs(distBack - this.swallowWaves[w].distFromHead);
        if (d < 0.75) {
          bulge = Math.max(bulge, (1 - d / 0.75) * 0.28);
        }
      }

      const r = this.baseRadius * (radiusFactor + bulge);

      // Lateral sinusoidal wave fades in smoothly after neck
      const waveWeight = Math.min(1, i / 4) * (1 - normIdx * 0.25);
      const slitherOffset = Math.sin(this.slitherPhase - i * 0.48) * 0.11 * waveWeight;

      const mesh = this.segments[i];
      mesh.position.set(
        _pos.x + _perp.x * slitherOffset,
        r * 0.86,
        _pos.z + _perp.z * slitherOffset,
      );
      _lookTarget.copy(mesh.position).add(_dir);
      mesh.lookAt(_lookTarget);
      mesh.scale.set(r * 1.04, r * 0.88, r * 1.32);

      const shadow = this.segmentShadows[i];
      shadow.position.set(mesh.position.x, 0.015, mesh.position.z);
      shadow.scale.set(r * 2.5, 1, r * 2.5);

      // Attach rattle to final tail segment
      if (this.hasRattle && i === count - 1) {
        this.rattleGroup.position.copy(mesh.position);
        this.rattleGroup.lookAt(_lookTarget);
        this.rattleGroup.rotation.y += Math.sin(this.slitherPhase * 6) * 0.14;
      }
    }
  }

  public getHeadWorldPosition(out: THREE.Vector3): THREE.Vector3 {
    if (this.path.length > 0) {
      const latest = this.path[this.path.length - 1];
      out.set(latest.x, 0, latest.z);
    } else {
      out.set(0, 0, 0);
    }
    return out;
  }

  public getSegmentCount(): number {
    return this.targetSegmentCount;
  }

  public checkSelfCollision(headX: number, headZ: number): boolean {
    // Skip first 5 neck segments so tight natural turns never false-trigger
    const hitRadiusSq = Math.pow(this.baseRadius * 1.15, 2);
    for (let i = 6; i < this.targetSegmentCount; i++) {
      const seg = this.segments[i];
      const dx = headX - seg.position.x;
      const dz = headZ - seg.position.z;
      if (dx * dx + dz * dz < hitRadiusSq) {
        return true;
      }
    }
    return false;
  }

  public isPointNearBody(px: number, pz: number, minDistance: number): boolean {
    const minSq = minDistance * minDistance;
    const hdx = px - this.headGroup.position.x;
    const hdz = pz - this.headGroup.position.z;
    if (hdx * hdx + hdz * hdz < minSq) return true;

    for (let i = 0; i < this.targetSegmentCount; i++) {
      const seg = this.segments[i];
      const dx = px - seg.position.x;
      const dz = pz - seg.position.z;
      if (dx * dx + dz * dz < minSq) return true;
    }
    return false;
  }

  public dispose(): void {
    disposePBRSet(this.scaleTextures);
    this.eyeTexture?.dispose();
    this.segmentGeo.dispose();
    this.shadowGeo.dispose();
    this.bodyMaterial.dispose();
    this.bellyMaterial.dispose();
    this.eyeMaterial.dispose();
    this.tongueMaterial.dispose();
    this.nostrilMaterial.dispose();
    this.rattleMaterial.dispose();
    this.shadowMaterial.dispose();
    this.root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        (obj as THREE.Mesh).geometry.dispose();
      }
    });
  }
}
