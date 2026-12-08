import * as THREE from 'three';
import { FoodType } from '../types/game';

export interface ActiveFood {
  id: number;
  type: FoodType;
  mesh: THREE.Group;
  position: THREE.Vector3;
  points: number;
  growth: number;
  label: string;
  ttl: number | null; // seconds remaining for bonus item, null for permanent
  bobPhase: number;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export class FoodManager {
  public readonly root = new THREE.Group();
  private activeFoods: ActiveFood[] = [];
  private particles: BurstParticle[] = [];
  private nextId = 1;
  private shadowTex: THREE.CanvasTexture;

  // Shared geometries & materials for clean resource pooling
  private appleProfileGeo: THREE.LatheGeometry;
  private dragonGeo: THREE.LatheGeometry;
  private crystalGeo: THREE.OctahedronGeometry;
  private leafGeo: THREE.ExtrudeGeometry;
  private stemGeo: THREE.TubeGeometry;
  private shadowGeo: THREE.PlaneGeometry;
  private haloGeo: THREE.RingGeometry;
  private particleGeo: THREE.SphereGeometry;

  private redAppleMat: THREE.MeshPhysicalMaterial;
  private goldAppleMat: THREE.MeshPhysicalMaterial;
  private dragonMat: THREE.MeshPhysicalMaterial;
  private crystalMat: THREE.MeshPhysicalMaterial;
  private stemMat: THREE.MeshStandardMaterial;
  private leafMat: THREE.MeshStandardMaterial;
  private goldLeafMat: THREE.MeshStandardMaterial;
  private haloMat: THREE.MeshBasicMaterial;
  private shadowMat: THREE.MeshBasicMaterial;

  constructor(shadowTex: THREE.CanvasTexture) {
    this.shadowTex = shadowTex;
    this.root.name = 'Alimentos3D';

    // 1. Apple Lathe Profile (realistic top & bottom dimples)
    const applePts = [
      new THREE.Vector2(0.0, 0.06),
      new THREE.Vector2(0.14, 0.02),
      new THREE.Vector2(0.32, 0.08),
      new THREE.Vector2(0.42, 0.28),
      new THREE.Vector2(0.40, 0.52),
      new THREE.Vector2(0.28, 0.68),
      new THREE.Vector2(0.12, 0.72),
      new THREE.Vector2(0.0, 0.62),
    ];
    this.appleProfileGeo = new THREE.LatheGeometry(applePts, 24);

    // 2. Exotic Dragonfruit Lathe Profile
    const dragonPts = [
      new THREE.Vector2(0.0, 0.03),
      new THREE.Vector2(0.24, 0.10),
      new THREE.Vector2(0.36, 0.34),
      new THREE.Vector2(0.34, 0.60),
      new THREE.Vector2(0.18, 0.78),
      new THREE.Vector2(0.0, 0.84),
    ];
    this.dragonGeo = new THREE.LatheGeometry(dragonPts, 20);

    // 3. Bonus Nectar Crystal
    this.crystalGeo = new THREE.OctahedronGeometry(0.36, 0);

    // 4. Curved Leaf Shape
    const leafShape = new THREE.Shape();
    leafShape.moveTo(0, 0);
    leafShape.quadraticCurveTo(0.14, 0.12, 0.24, 0.02);
    leafShape.quadraticCurveTo(0.12, -0.08, 0, 0);
    this.leafGeo = new THREE.ExtrudeGeometry(leafShape, {
      depth: 0.015,
      bevelEnabled: true,
      bevelSize: 0.005,
      bevelThickness: 0.005,
      bevelSegments: 2,
    });

    // 5. Woody Curved Stem
    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.58, 0),
      new THREE.Vector3(0.02, 0.74, 0.01),
      new THREE.Vector3(0.07, 0.84, 0.03),
    ]);
    this.stemGeo = new THREE.TubeGeometry(stemCurve, 8, 0.032, 6, false);

    this.shadowGeo = new THREE.PlaneGeometry(1.1, 1.1);
    this.shadowGeo.rotateX(-Math.PI / 2);

    this.haloGeo = new THREE.RingGeometry(0.46, 0.56, 28);
    this.haloGeo.rotateX(-Math.PI / 2);

    this.particleGeo = new THREE.SphereGeometry(0.075, 8, 8);

    // Materials
    this.redAppleMat = new THREE.MeshPhysicalMaterial({
      color: 0xd92121,
      roughness: 0.22,
      metalness: 0.02,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    });

    this.goldAppleMat = new THREE.MeshPhysicalMaterial({
      color: 0xfbbf24,
      roughness: 0.16,
      metalness: 0.88,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      emissive: 0x4a2c00,
      emissiveIntensity: 0.35,
    });

    this.dragonMat = new THREE.MeshPhysicalMaterial({
      color: 0xe11d74,
      roughness: 0.35,
      metalness: 0.05,
      clearcoat: 0.45,
      emissive: 0x3b0722,
      emissiveIntensity: 0.25,
    });

    this.crystalMat = new THREE.MeshPhysicalMaterial({
      color: 0x22d3ee,
      roughness: 0.08,
      metalness: 0.15,
      clearcoat: 1.0,
      emissive: 0x0891b2,
      emissiveIntensity: 0.65,
    });

    this.stemMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.88 });
    this.leafMat = new THREE.MeshStandardMaterial({ color: 0x2f9e44, roughness: 0.48 });
    this.goldLeafMat = new THREE.MeshStandardMaterial({ color: 0x34d399, roughness: 0.35, metalness: 0.2 });

    this.haloMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    });

    this.shadowMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.5,
    });
  }

  public clearAll(): void {
    for (const f of this.activeFoods) {
      this.root.remove(f.mesh);
    }
    this.activeFoods = [];
    for (const p of this.particles) {
      this.root.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.particles = [];
  }

  public spawnFood(type: FoodType, x: number, z: number): ActiveFood {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const shadow = new THREE.Mesh(this.shadowGeo, this.shadowMat);
    shadow.position.y = 0.02;
    group.add(shadow);

    const bodyPivot = new THREE.Group();
    bodyPivot.name = 'FoodSpinner';
    group.add(bodyPivot);

    let points = 10;
    let growth = 2;
    let label = 'Maçã Vermelha';
    let ttl: number | null = null;

    if (type === 'maca_vermelha') {
      const apple = new THREE.Mesh(this.appleProfileGeo, this.redAppleMat);
      apple.castShadow = true;
      apple.receiveShadow = true;
      bodyPivot.add(apple);

      const stem = new THREE.Mesh(this.stemGeo, this.stemMat);
      stem.castShadow = true;
      bodyPivot.add(stem);

      const leaf1 = new THREE.Mesh(this.leafGeo, this.leafMat);
      leaf1.position.set(0.04, 0.72, 0.02);
      leaf1.rotation.set(-0.3, 0.3, 0.45);
      leaf1.castShadow = true;
      bodyPivot.add(leaf1);

      const leaf2 = new THREE.Mesh(this.leafGeo, this.leafMat);
      leaf2.position.set(0.02, 0.68, -0.02);
      leaf2.rotation.set(0.25, -2.4, 0.35);
      leaf2.scale.setScalar(0.78);
      bodyPivot.add(leaf2);
    } else if (type === 'maca_dourada') {
      points = 30;
      growth = 3;
      label = 'Maçã Dourada';

      const apple = new THREE.Mesh(this.appleProfileGeo, this.goldAppleMat);
      apple.castShadow = true;
      bodyPivot.add(apple);

      const stem = new THREE.Mesh(this.stemGeo, this.stemMat);
      bodyPivot.add(stem);

      const leaf = new THREE.Mesh(this.leafGeo, this.goldLeafMat);
      leaf.position.set(0.04, 0.73, 0.02);
      leaf.rotation.set(-0.2, 0.4, 0.4);
      bodyPivot.add(leaf);

      const halo = new THREE.Mesh(this.haloGeo, this.haloMat);
      halo.position.y = 0.04;
      group.add(halo);
    } else if (type === 'fruta_especial') {
      points = 50;
      growth = 4;
      label = 'Pitaia Exótica (2x)';
      ttl = 14;

      const fruit = new THREE.Mesh(this.dragonGeo, this.dragonMat);
      fruit.castShadow = true;
      bodyPivot.add(fruit);

      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        const bract = new THREE.Mesh(this.leafGeo, this.leafMat);
        bract.position.set(Math.cos(angle) * 0.24, 0.36 + (i % 2) * 0.14, Math.sin(angle) * 0.24);
        bract.rotation.set(0.5, -angle, 0.9);
        bract.scale.setScalar(0.95);
        bract.castShadow = true;
        bodyPivot.add(bract);
      }

      const halo = new THREE.Mesh(this.haloGeo, this.haloMat);
      halo.position.y = 0.04;
      group.add(halo);
    } else {
      // item_bonus
      points = 80;
      growth = 2;
      label = 'Cristal de Néctar';
      ttl = 11;

      const crystal = new THREE.Mesh(this.crystalGeo, this.crystalMat);
      crystal.position.y = 0.52;
      crystal.castShadow = true;
      bodyPivot.add(crystal);

      for (let i = 0; i < 4; i++) {
        const angle = (i / 4) * Math.PI * 2;
        const calyx = new THREE.Mesh(this.leafGeo, this.goldLeafMat);
        calyx.position.set(Math.cos(angle) * 0.12, 0.18, Math.sin(angle) * 0.12);
        calyx.rotation.set(0.3, -angle, 0.6);
        calyx.scale.setScalar(1.2);
        bodyPivot.add(calyx);
      }

      const halo = new THREE.Mesh(this.haloGeo, this.haloMat);
      halo.position.y = 0.04;
      group.add(halo);
    }

    this.root.add(group);
    const entry: ActiveFood = {
      id: this.nextId++,
      type,
      mesh: group,
      position: new THREE.Vector3(x, 0, z),
      points,
      growth,
      label,
      ttl,
      bobPhase: Math.random() * Math.PI * 2,
    };
    this.activeFoods.push(entry);
    return entry;
  }

  public spawnEatParticles(x: number, z: number, type: FoodType): void {
    const colorMap: Record<FoodType, number> = {
      maca_vermelha: 0xef4444,
      maca_dourada: 0xfbbf24,
      fruta_especial: 0xec4899,
      item_bonus: 0x22d3ee,
    };
    const col = colorMap[type];

    for (let i = 0; i < 14; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xffffff : col,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.set(x, 0.45, z);
      const angle = (i / 14) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 2.4 + Math.random() * 3.0;
      this.root.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(angle) * spd, 2.8 + Math.random() * 2.8, Math.sin(angle) * spd),
        life: 0.55,
        maxLife: 0.55,
      });
    }
  }

  public removeFood(id: number): void {
    const idx = this.activeFoods.findIndex((f) => f.id === id);
    if (idx !== -1) {
      this.root.remove(this.activeFoods[idx].mesh);
      this.activeFoods.splice(idx, 1);
    }
  }

  public getFoods(): ActiveFood[] {
    return this.activeFoods;
  }

  public update(delta: number): void {
    // Animate foods (gentle levitation & spin)
    for (let i = this.activeFoods.length - 1; i >= 0; i--) {
      const f = this.activeFoods[i];
      f.bobPhase += delta * 2.6;
      const spinner = f.mesh.getObjectByName('FoodSpinner');
      if (spinner) {
        spinner.position.y = Math.sin(f.bobPhase) * 0.08 + 0.08;
        spinner.rotation.y += delta * (f.type === 'item_bonus' ? 2.2 : 1.1);
      }

      if (f.ttl !== null) {
        f.ttl -= delta;
        // Blink softly in final 2.5s before expiring
        if (f.ttl < 2.5 && spinner) {
          spinner.visible = Math.floor(f.ttl * 8) % 2 === 0;
        }
        if (f.ttl <= 0) {
          this.removeFood(f.id);
        }
      }
    }

    // Update burst particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= delta;
      if (p.life <= 0) {
        this.root.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= 9.5 * delta;
      p.mesh.position.addScaledVector(p.vel, delta);
      const t = p.life / p.maxLife;
      p.mesh.scale.setScalar(t);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = t;
    }
  }

  public dispose(): void {
    this.clearAll();
    this.appleProfileGeo.dispose();
    this.dragonGeo.dispose();
    this.crystalGeo.dispose();
    this.leafGeo.dispose();
    this.stemGeo.dispose();
    this.shadowGeo.dispose();
    this.haloGeo.dispose();
    this.particleGeo.dispose();
    this.redAppleMat.dispose();
    this.goldAppleMat.dispose();
    this.dragonMat.dispose();
    this.crystalMat.dispose();
    this.stemMat.dispose();
    this.leafMat.dispose();
    this.goldLeafMat.dispose();
    this.haloMat.dispose();
    this.shadowMat.dispose();
  }
}
