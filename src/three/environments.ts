import * as THREE from 'three';
import { EnvironmentId, GraphicsQuality } from '../types/game';
import { createEnvironmentGroundTextures, disposePBRSet, PBRTextureSet } from './textures';

export interface ObstacleSphere {
  x: number;
  z: number;
  radius: number;
}

export interface EnvironmentLightingSpec {
  skyColor: number;
  fogDensity: number;
  sunColor: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  rimColor: number;
  rimIntensity: number;
}

const ENV_LIGHTING: Record<EnvironmentId, EnvironmentLightingSpec> = {
  floresta_tropical: {
    skyColor: 0x162920,
    fogDensity: 0.013,
    sunColor: 0xfff0d4,
    sunIntensity: 2.3,
    sunPos: [16, 28, 12],
    hemiSky: 0x8ad8b0,
    hemiGround: 0x263d26,
    hemiIntensity: 0.78,
    rimColor: 0x7ae7c7,
    rimIntensity: 0.45,
  },
  jardim_natural: {
    skyColor: 0x2a4536,
    fogDensity: 0.01,
    sunColor: 0xfff6dc,
    sunIntensity: 2.6,
    sunPos: [18, 30, 14],
    hemiSky: 0xbce3ff,
    hemiGround: 0x3b592c,
    hemiIntensity: 0.9,
    rimColor: 0xfef08a,
    rimIntensity: 0.4,
  },
  selva: {
    skyColor: 0x0c1e1a,
    fogDensity: 0.017,
    sunColor: 0xdfffe8,
    sunIntensity: 2.0,
    sunPos: [12, 26, 10],
    hemiSky: 0x54a892,
    hemiGround: 0x16241b,
    hemiIntensity: 0.75,
    rimColor: 0x2dd4bf,
    rimIntensity: 0.55,
  },
  deserto: {
    skyColor: 0x4d3623,
    fogDensity: 0.011,
    sunColor: 0xffdfab,
    sunIntensity: 2.8,
    sunPos: [20, 26, 16],
    hemiSky: 0xffd19c,
    hemiGround: 0x8c5a2b,
    hemiIntensity: 0.85,
    rimColor: 0xf59e0b,
    rimIntensity: 0.45,
  },
  floresta_noturna: {
    skyColor: 0x09101f,
    fogDensity: 0.016,
    sunColor: 0xb8d4ff,
    sunIntensity: 1.55,
    sunPos: [-16, 28, 14],
    hemiSky: 0x4a6fa5,
    hemiGround: 0x101826,
    hemiIntensity: 0.7,
    rimColor: 0x38bdf8,
    rimIntensity: 0.75,
  },
  pedras_e_grama: {
    skyColor: 0x23302b,
    fogDensity: 0.011,
    sunColor: 0xfff7e6,
    sunIntensity: 2.4,
    sunPos: [18, 29, 12],
    hemiSky: 0xbcd4de,
    hemiGround: 0x3f4739,
    hemiIntensity: 0.85,
    rimColor: 0xd9f99d,
    rimIntensity: 0.4,
  },
};

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export class EnvironmentBuilder {
  public readonly root = new THREE.Group();
  public readonly obstacleGroup = new THREE.Group();
  public obstacles: ObstacleSphere[] = [];

  private groundTextures: PBRTextureSet | null = null;
  private groundMaterial: THREE.MeshStandardMaterial;
  private groundMesh: THREE.Mesh;
  private particles: THREE.Points | null = null;
  private particleVelocities: Float32Array | null = null;

  private disposableGeos: THREE.BufferGeometry[] = [];
  private disposableMats: THREE.Material[] = [];

  public readonly arenaHalfSize = 12.5;
  private anisotropy: number;

  constructor(anisotropy: number) {
    this.anisotropy = anisotropy;
    this.root.name = 'Cenario3D';
    this.obstacleGroup.name = 'Obstaculos';

    this.groundMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.02,
      normalScale: new THREE.Vector2(0.85, 0.85),
    });

    const groundGeo = new THREE.PlaneGeometry(110, 110, 1, 1);
    groundGeo.rotateX(-Math.PI / 2);
    this.disposableGeos.push(groundGeo);

    this.groundMesh = new THREE.Mesh(groundGeo, this.groundMaterial);
    this.groundMesh.receiveShadow = true;
    this.groundMesh.position.y = 0;
    this.root.add(this.groundMesh);
    this.root.add(this.obstacleGroup);
  }

  public getLightingSpec(envId: EnvironmentId): EnvironmentLightingSpec {
    return ENV_LIGHTING[envId];
  }

  public buildEnvironment(envId: EnvironmentId, quality: GraphicsQuality): void {
    this.clearProps();

    disposePBRSet(this.groundTextures);
    this.groundTextures = createEnvironmentGroundTextures(envId, this.anisotropy);
    this.groundMaterial.map = this.groundTextures.map;
    this.groundMaterial.normalMap = this.groundTextures.normalMap;
    this.groundMaterial.roughnessMap = this.groundTextures.roughnessMap;
    this.groundMaterial.needsUpdate = true;

    const rand = seededRand(envId.length * 1337 + 42);
    const arenaH = this.arenaHalfSize;

    // 1. Natural Arena Border Framing (rocks, logs, carved stone curb, or desert ledges)
    this.buildNaturalPerimeter(envId, arenaH, rand);

    // 2. Outer Surrounding Foliage & Terrain Details (extends seamlessly into horizon fog)
    const densityMult = quality === 'alta' ? 1.0 : quality === 'media' ? 0.68 : 0.42;
    this.buildOuterScenery(envId, arenaH, densityMult, rand);

    // 3. Ambient Floating Particles (fireflies, pollen, dust, petals)
    this.buildParticles(envId, quality);
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.disposableGeos.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.disposableMats.push(m);
    return m;
  }

  private clearProps(): void {
    const toRemove: THREE.Object3D[] = [];
    for (const child of this.root.children) {
      if (child !== this.groundMesh && child !== this.obstacleGroup) {
        toRemove.push(child);
      }
    }
    toRemove.forEach((c) => this.root.remove(c));

    this.particles = null;
    this.particleVelocities = null;

    // Keep groundGeo & groundMaterial, dispose transient geometries/materials
    const groundGeo = this.disposableGeos[0];
    for (let i = 1; i < this.disposableGeos.length; i++) {
      this.disposableGeos[i].dispose();
    }
    this.disposableGeos = [groundGeo];

    for (const m of this.disposableMats) {
      m.dispose();
    }
    this.disposableMats = [];
  }

  private buildNaturalPerimeter(envId: EnvironmentId, arenaH: number, rand: () => number): void {
    const borderGroup = new THREE.Group();
    const borderOffset = arenaH + 0.58;

    const stoneColor =
      envId === 'deserto'
        ? 0xb5723c
        : envId === 'floresta_noturna'
          ? 0x2c3b4d
          : envId === 'jardim_natural'
            ? 0x7d847e
            : envId === 'pedras_e_grama'
              ? 0x6b7068
              : 0x4f463a;

    const borderMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: stoneColor,
        roughness: 0.85,
        metalness: 0.05,
      }),
    );

    const accentMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: envId === 'deserto' ? 0xd99b52 : envId === 'floresta_noturna' ? 0x1e4e68 : 0x3b6e35,
        roughness: 0.78,
      }),
    );

    // Subtle inset arena ground marker rim
    const rimGeo = this.trackGeo(new THREE.RingGeometry(0.1, 0.2, 4));
    rimGeo.dispose();

    const postGeo = this.trackGeo(new THREE.DodecahedronGeometry(0.62, 1));
    const count = 88;
    const inst = new THREE.InstancedMesh(postGeo, borderMat, count);
    inst.castShadow = true;
    inst.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    let idx = 0;

    const sides = [
      { sx: -borderOffset, sz: -borderOffset, dx: 1, dz: 0 },
      { sx: borderOffset, sz: -borderOffset, dx: 0, dz: 1 },
      { sx: borderOffset, sz: borderOffset, dx: -1, dz: 0 },
      { sx: -borderOffset, sz: borderOffset, dx: 0, dz: -1 },
    ];

    const perSide = count / 4;
    const span = borderOffset * 2;
    for (const side of sides) {
      for (let i = 0; i < perSide; i++) {
        const t = i / perSide;
        const px = side.sx + side.dx * span * t + (rand() - 0.5) * 0.16;
        const pz = side.sz + side.dz * span * t + (rand() - 0.5) * 0.16;
        dummy.position.set(px, 0.24, pz);
        dummy.rotation.set(rand() * 0.5, rand() * Math.PI * 2, rand() * 0.5);
        const s = 0.85 + rand() * 0.45;
        dummy.scale.set(s * 1.15, s * 0.78, s * 1.1);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);

        const shade = 0.82 + rand() * 0.32;
        color.setHex(stoneColor).multiplyScalar(shade);
        inst.setColorAt(idx, color);
        idx++;
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    borderGroup.add(inst);

    // Clear low visual boundary curb line flush above ground (y = 0.025)
    const railThickness = 0.16;
    const railLen = arenaH * 2 + 0.35;
    const railGeoX = this.trackGeo(new THREE.BoxGeometry(railLen, 0.06, railThickness));
    const railGeoZ = this.trackGeo(new THREE.BoxGeometry(railThickness, 0.06, railLen));

    const north = new THREE.Mesh(railGeoX, accentMat);
    north.position.set(0, 0.03, -arenaH - 0.12);
    const south = new THREE.Mesh(railGeoX, accentMat);
    south.position.set(0, 0.03, arenaH + 0.12);
    const east = new THREE.Mesh(railGeoZ, accentMat);
    east.position.set(arenaH + 0.12, 0.03, 0);
    const west = new THREE.Mesh(railGeoZ, accentMat);
    west.position.set(-arenaH - 0.12, 0.03, 0);

    [north, south, east, west].forEach((m) => {
      m.receiveShadow = true;
      borderGroup.add(m);
    });

    this.root.add(borderGroup);
  }

  private buildOuterScenery(
    envId: EnvironmentId,
    arenaH: number,
    densityMult: number,
    rand: () => number,
  ): void {
    const outerGroup = new THREE.Group();

    const treeCount = Math.round(38 * densityMult);
    const shrubCount = Math.round(64 * densityMult);
    const grassCount = Math.round(140 * densityMult);

    if (envId === 'deserto') {
      // Multi-part Saguaro Cacti & Sandstone Mesas
      const cactusMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x3b7a42, roughness: 0.72 }));
      const rockMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xb87039, roughness: 0.88 }));

      const trunkGeo = this.trackGeo(new THREE.CapsuleGeometry(0.36, 2.4, 6, 10));
      const armGeo = this.trackGeo(new THREE.CapsuleGeometry(0.24, 1.1, 4, 8));
      const mesaGeo = this.trackGeo(new THREE.CylinderGeometry(1.4, 2.4, 2.2, 7));

      for (let i = 0; i < treeCount; i++) {
        const { x, z } = this.pickOuterSpot(arenaH + 2.6, 36, rand);
        if (i % 3 === 0) {
          const rock = new THREE.Mesh(mesaGeo, rockMat);
          const s = 0.8 + rand() * 1.4;
          rock.position.set(x, 1.0 * s, z);
          rock.rotation.y = rand() * Math.PI * 2;
          rock.scale.set(s, s * (0.7 + rand() * 0.6), s);
          rock.castShadow = true;
          rock.receiveShadow = true;
          outerGroup.add(rock);
        } else {
          const cactus = new THREE.Group();
          const s = 0.75 + rand() * 0.65;
          cactus.position.set(x, 0, z);
          cactus.rotation.y = rand() * Math.PI * 2;
          cactus.scale.setScalar(s);

          const body = new THREE.Mesh(trunkGeo, cactusMat);
          body.position.y = 1.5;
          body.castShadow = true;
          cactus.add(body);

          const armL = new THREE.Mesh(armGeo, cactusMat);
          armL.position.set(0.5, 1.75, 0);
          armL.rotation.z = -0.35;
          armL.castShadow = true;
          cactus.add(armL);

          if (rand() > 0.35) {
            const armR = new THREE.Mesh(armGeo, cactusMat);
            armR.position.set(-0.48, 1.35, 0);
            armR.rotation.z = 0.38;
            armR.castShadow = true;
            cactus.add(armR);
          }
          outerGroup.add(cactus);
        }
      }
    } else {
      // Composite 4-part Trees (Trunk + 3 Layered Foliage Crowns)
      const trunkColor = envId === 'floresta_noturna' ? 0x26232b : 0x4f3522;
      const leafPalette: Record<Exclude<EnvironmentId, 'deserto'>, number[]> = {
        floresta_tropical: [0x1c7c44, 0x2a9652, 0x135c32],
        jardim_natural: [0x469635, 0x62b046, 0x2e7529],
        selva: [0x145e3a, 0x1d7548, 0x0e452b],
        floresta_noturna: [0x173a4a, 0x1f4f5e, 0x102836],
        pedras_e_grama: [0x3b6334, 0x4d7842, 0x2a4a27],
      };
      const pal = leafPalette[envId];

      const trunkMat = this.trackMat(new THREE.MeshStandardMaterial({ color: trunkColor, roughness: 0.92 }));
      const crownMat1 = this.trackMat(new THREE.MeshStandardMaterial({ color: pal[0], roughness: 0.72 }));
      const crownMat2 = this.trackMat(new THREE.MeshStandardMaterial({ color: pal[1], roughness: 0.68 }));

      const trunkGeo = this.trackGeo(new THREE.CylinderGeometry(0.24, 0.44, 3.2, 8));
      const crownGeo = this.trackGeo(new THREE.DodecahedronGeometry(1.45, 1));

      for (let i = 0; i < treeCount; i++) {
        const { x, z } = this.pickOuterSpot(arenaH + 2.8, 38, rand);
        const tree = new THREE.Group();
        const s = 0.8 + rand() * 0.75;
        tree.position.set(x, 0, z);
        tree.rotation.y = rand() * Math.PI * 2;
        tree.scale.setScalar(s);

        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.position.y = 1.6;
        trunk.castShadow = true;
        trunk.receiveShadow = true;
        tree.add(trunk);

        const c1 = new THREE.Mesh(crownGeo, crownMat1);
        c1.position.set(0, 3.3, 0);
        c1.scale.set(1.2, 0.85, 1.2);
        c1.castShadow = true;
        tree.add(c1);

        const c2 = new THREE.Mesh(crownGeo, crownMat2);
        c2.position.set(0.65, 2.85, 0.45);
        c2.scale.set(0.8, 0.7, 0.8);
        c2.castShadow = true;
        tree.add(c2);

        const c3 = new THREE.Mesh(crownGeo, crownMat2);
        c3.position.set(-0.6, 3.05, -0.4);
        c3.scale.set(0.75, 0.65, 0.75);
        c3.castShadow = true;
        tree.add(c3);

        outerGroup.add(tree);
      }

      // Instanced Bushes / Flowers / Bioluminescent Mushrooms
      const bushGeo = this.trackGeo(new THREE.DodecahedronGeometry(0.65, 1));
      const bushMat = this.trackMat(new THREE.MeshStandardMaterial({ color: pal[2], roughness: 0.76 }));
      const bushes = new THREE.InstancedMesh(bushGeo, bushMat, shrubCount);
      bushes.castShadow = true;
      bushes.receiveShadow = true;

      const dummy = new THREE.Object3D();
      const col = new THREE.Color();
      for (let i = 0; i < shrubCount; i++) {
        const { x, z } = this.pickOuterSpot(arenaH + 1.8, 32, rand);
        dummy.position.set(x, 0.35, z);
        dummy.rotation.set(0, rand() * Math.PI * 2, 0);
        const s = 0.7 + rand() * 0.75;
        dummy.scale.set(s * 1.2, s * 0.75, s * 1.1);
        dummy.updateMatrix();
        bushes.setMatrixAt(i, dummy.matrix);
        col.setHex(pal[i % pal.length]).multiplyScalar(0.85 + rand() * 0.3);
        bushes.setColorAt(i, col);
      }
      bushes.instanceMatrix.needsUpdate = true;
      if (bushes.instanceColor) bushes.instanceColor.needsUpdate = true;
      bushes.computeBoundingSphere();
      outerGroup.add(bushes);

      // Garden flowers or Night glowing mushrooms
      if (envId === 'jardim_natural' || envId === 'floresta_noturna') {
        const accentGeo = this.trackGeo(new THREE.ConeGeometry(0.22, 0.25, 7));
        const isNight = envId === 'floresta_noturna';
        const accentMat = this.trackMat(
          new THREE.MeshStandardMaterial({
            color: isNight ? 0x38bdf8 : 0xf43f5e,
            emissive: isNight ? 0x0284c7 : 0x000000,
            emissiveIntensity: isNight ? 1.4 : 0,
            roughness: 0.4,
          }),
        );
        const accents = new THREE.InstancedMesh(accentGeo, accentMat, 45);
        for (let i = 0; i < 45; i++) {
          const { x, z } = this.pickOuterSpot(arenaH + 1.3, 25, rand);
          dummy.position.set(x, 0.22, z);
          dummy.rotation.set(isNight ? 0 : Math.PI, rand() * Math.PI * 2, 0);
          dummy.scale.setScalar(0.75 + rand() * 0.65);
          dummy.updateMatrix();
          accents.setMatrixAt(i, dummy.matrix);
          if (!isNight) {
            const flowerColors = [0xf43f5e, 0xfbbf24, 0xa855f7, 0xfb7185, 0xf8fafc];
            col.setHex(flowerColors[i % flowerColors.length]);
            accents.setColorAt(i, col);
          }
        }
        accents.instanceMatrix.needsUpdate = true;
        if (accents.instanceColor) accents.instanceColor.needsUpdate = true;
        accents.computeBoundingSphere();
        outerGroup.add(accents);
      }
    }

    // Tufted Grass Blades / Desert Scrub scattered outside arena
    const tuftGeo = this.trackGeo(new THREE.ConeGeometry(0.14, 0.52, 5));
    const tuftColor = envId === 'deserto' ? 0x8f7a44 : envId === 'floresta_noturna' ? 0x1c3d42 : 0x3d7a36;
    const tuftMat = this.trackMat(new THREE.MeshStandardMaterial({ color: tuftColor, roughness: 0.85 }));
    const tufts = new THREE.InstancedMesh(tuftGeo, tuftMat, grassCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < grassCount; i++) {
      const { x, z } = this.pickOuterSpot(arenaH + 1.2, 30, rand);
      dummy.position.set(x, 0.24, z);
      dummy.rotation.set((rand() - 0.5) * 0.3, rand() * Math.PI * 2, (rand() - 0.5) * 0.3);
      dummy.scale.setScalar(0.7 + rand() * 0.8);
      dummy.updateMatrix();
      tufts.setMatrixAt(i, dummy.matrix);
    }
    tufts.instanceMatrix.needsUpdate = true;
    tufts.computeBoundingSphere();
    outerGroup.add(tufts);

    this.root.add(outerGroup);
  }

  private pickOuterSpot(minAbs: number, maxAbs: number, rand: () => number): { x: number; z: number } {
    for (let attempt = 0; attempt < 20; attempt++) {
      const x = (rand() * 2 - 1) * maxAbs;
      const z = (rand() * 2 - 1) * maxAbs;
      if (Math.abs(x) > minAbs || Math.abs(z) > minAbs) {
        return { x, z };
      }
    }
    return { x: minAbs + 2, z: minAbs + 2 };
  }

  public generateObstacles(envId: EnvironmentId, count: number, seedOffset = 1): void {
    while (this.obstacleGroup.children.length > 0) {
      this.obstacleGroup.remove(this.obstacleGroup.children[0]);
    }
    this.obstacles = [];

    const rand = seededRand(seedOffset * 997 + count * 31);
    const safeLimit = this.arenaHalfSize - 1.8;

    const baseColor =
      envId === 'deserto'
        ? 0xb06b38
        : envId === 'floresta_noturna'
          ? 0x263547
          : envId === 'jardim_natural'
            ? 0x737b75
            : 0x565a52;

    const rockMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: baseColor,
        roughness: 0.86,
        metalness: 0.04,
      }),
    );
    const mossMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: envId === 'deserto' ? 0xd99b52 : envId === 'floresta_noturna' ? 0x0ea5e9 : 0x3b7a38,
        emissive: envId === 'floresta_noturna' ? 0x0284c7 : 0x000000,
        emissiveIntensity: envId === 'floresta_noturna' ? 0.55 : 0,
        roughness: 0.72,
      }),
    );

    const rockGeo = this.trackGeo(new THREE.DodecahedronGeometry(0.76, 1));
    const capGeo = this.trackGeo(new THREE.DodecahedronGeometry(0.45, 1));

    for (let i = 0; i < count; i++) {
      let placed = false;
      for (let attempt = 0; attempt < 40; attempt++) {
        const x = (rand() * 2 - 1) * safeLimit;
        const z = (rand() * 2 - 1) * safeLimit;
        // Keep central snake spawn lane clear
        if (Math.hypot(x, z) < 4.5) continue;
        // Keep well separated from other obstacles
        const tooClose = this.obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < 3.1);
        if (tooClose) continue;

        const radius = 0.72 + rand() * 0.22;
        const group = new THREE.Group();
        group.position.set(x, 0, z);

        const mainRock = new THREE.Mesh(rockGeo, rockMat);
        mainRock.position.y = radius * 0.52;
        mainRock.rotation.set(rand() * 1.2, rand() * Math.PI * 2, rand() * 1.2);
        mainRock.scale.set(radius * 1.25, radius * 0.95, radius * 1.2);
        mainRock.castShadow = true;
        mainRock.receiveShadow = true;
        group.add(mainRock);

        const cap = new THREE.Mesh(capGeo, mossMat);
        cap.position.set((rand() - 0.5) * 0.25, radius * 0.95, (rand() - 0.5) * 0.25);
        cap.scale.set(radius * 1.0, radius * 0.5, radius * 1.0);
        cap.castShadow = true;
        group.add(cap);

        this.obstacleGroup.add(group);
        this.obstacles.push({ x, z, radius: radius * 0.95 });
        placed = true;
        break;
      }
      if (!placed) break;
    }
  }

  private buildParticles(envId: EnvironmentId, quality: GraphicsQuality): void {
    const count = quality === 'alta' ? 140 : quality === 'media' ? 85 : 40;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 34;
      positions[i * 3 + 1] = 0.4 + Math.random() * 5.2;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 34;

      velocities[i * 3] = (Math.random() - 0.5) * 0.4;
      velocities[i * 3 + 1] = (Math.random() - 0.5) * 0.18;
      velocities[i * 3 + 2] = (Math.random() - 0.5) * 0.4;
    }

    const geo = this.trackGeo(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const pColor =
      envId === 'floresta_noturna'
        ? 0x7dd3fc
        : envId === 'deserto'
          ? 0xfde68a
          : envId === 'jardim_natural'
            ? 0xfef08a
            : 0xd9f99d;

    const mat = this.trackMat(
      new THREE.PointsMaterial({
        color: pColor,
        size: envId === 'floresta_noturna' ? 0.22 : 0.14,
        transparent: true,
        opacity: envId === 'floresta_noturna' ? 0.85 : 0.5,
      }),
    );

    this.particles = new THREE.Points(geo, mat);
    this.particleVelocities = velocities;
    this.root.add(this.particles);
  }

  public update(delta: number): void {
    if (!this.particles || !this.particleVelocities) return;
    const pos = this.particles.geometry.attributes.position as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    const vel = this.particleVelocities;

    for (let i = 0; i < pos.count; i++) {
      const ix = i * 3;
      arr[ix] += vel[ix] * delta;
      arr[ix + 1] += vel[ix + 1] * delta;
      arr[ix + 2] += vel[ix + 2] * delta;

      if (arr[ix] > 18) arr[ix] = -18;
      else if (arr[ix] < -18) arr[ix] = 18;
      if (arr[ix + 2] > 18) arr[ix + 2] = -18;
      else if (arr[ix + 2] < -18) arr[ix + 2] = 18;
      if (arr[ix + 1] > 6) arr[ix + 1] = 0.5;
      else if (arr[ix + 1] < 0.3) arr[ix + 1] = 5.5;
    }
    pos.needsUpdate = true;
  }

  public isPositionBlocked(x: number, z: number, margin: number): boolean {
    if (Math.abs(x) > this.arenaHalfSize - margin || Math.abs(z) > this.arenaHalfSize - margin) {
      return true;
    }
    return this.obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.radius + margin);
  }

  public dispose(): void {
    this.clearProps();
    disposePBRSet(this.groundTextures);
    this.disposableGeos[0].dispose();
    this.groundMaterial.dispose();
  }
}
