import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ActiveTarget, GamePhase, StageConfig } from '../types/game';
import {
  createDefenderShip,
  createEnemyShip,
  DefenderShipRig,
  EnemyShipRig,
} from './models';
import { createStageEnvironment, StageEnvironmentRig } from './StageEnvironments';
import { createGlowSpriteTexture } from './textures';

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _lookMat = new THREE.Matrix4();
const _up = new THREE.Vector3(0, 1, 0);
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

interface EnemyEntity {
  data: ActiveTarget;
  rig: EnemyShipRig;
  position: THREE.Vector3;
  impactPoint: THREE.Vector3;
  velocity: THREE.Vector3;
  trajectoryLine?: THREE.Line;
  orbitSign: number;
  wobblePhase: number;
}

interface LaserBolt {
  mesh: THREE.Mesh;
  active: boolean;
  start: THREE.Vector3;
  end: THREE.Vector3;
  progress: number;
  duration: number;
}

interface Particle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  life: number;
  scale: number;
  color: THREE.Color;
}

interface Shockwave {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  life: number;
  maxScale: number;
}

export interface SceneCallbacks {
  onTargetsProjected: (targets: ActiveTarget[]) => void;
  onEnemyImpactPlanet: (target: ActiveTarget) => void;
  onAllyPassedSafely: (target: ActiveTarget) => void;
  onContextLost?: () => void;
}

export class SpaceScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private maxAnisotropy: number;

  private skyDome: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private stageEnv: StageEnvironmentRig;
  private defender: DefenderShipRig;

  // Bottom defense barrier & patrol baseline
  private barrierY = -3.35;
  private barrierZ = 1.4;
  private barrierHitThreshold = 0.35;
  private defenderRestPos = new THREE.Vector3(0, -2.42, 2.45);

  private stars: THREE.Points;
  private glowTexture: THREE.CanvasTexture;

  private enemies = new Map<string, EnemyEntity>();
  private laserPool: LaserBolt[] = [];
  private particles: Particle[] = [];
  private particleInstanced: THREE.InstancedMesh;
  private shockwaves: Shockwave[] = [];

  private phase: GamePhase = 'title';
  private keyboardHintOpen = true;
  private callbacks: SceneCallbacks;

  private frameId = 0;
  private disposed = false;
  private lastTime = performance.now();
  private elapsed = 0;
  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private shieldFlash = 0;
  private shieldFlashColor = new THREE.Color(0xf43f5e);
  private shipRecoil = 0;
  private alternateMuzzle = false;
  private aimTargetPos = new THREE.Vector3(0, 3.2, -3.5);
  private hasAimTarget = false;

  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private envRT: THREE.WebGLRenderTarget;

  constructor(container: HTMLElement, initialStage: StageConfig, callbacks: SceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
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
    })();

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(w, h);

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.maxAnisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(initialStage.palette.fog);
    this.scene.fog = new THREE.FogExp2(initialStage.palette.fog, 0.011);

    // Wide-angle Sky Defense Corridor Camera
    this.camera = new THREE.PerspectiveCamera(46, w / Math.max(1, h), 0.1, 180);
    this.camera.position.set(0, 0.9, 15.0);
    this.camera.lookAt(0, 0.1, -6.0);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmremGenerator.dispose();

    // Atmospheric Planetary Sky Dome
    const skyGeo = new THREE.SphereGeometry(120, 32, 24);
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColorA: { value: new THREE.Color(initialStage.palette.ocean) },
        uColorB: { value: new THREE.Color(initialStage.palette.land) },
        uAccent: { value: new THREE.Color(initialStage.palette.atmosphere) },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform vec3 uAccent;
        varying vec3 vDir;

        float hash(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }

        float noise(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
                mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
                mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
            f.z
          );
        }

        void main() {
          vec3 d = normalize(vDir);
          float horizon = smoothstep(-0.25, 0.55, d.y);
          float neb1 = noise(d * 3.2 + vec3(uTime * 0.005, 0.0, 0.0));
          float neb2 = noise(d * 6.5 - vec3(0.0, uTime * 0.004, 0.0));
          float cloud = smoothstep(0.38, 0.86, neb1 * 0.65 + neb2 * 0.35);

          vec3 zenith = vec3(0.015, 0.02, 0.05);
          vec3 col = mix(uColorA, zenith, horizon);
          col = mix(col, uColorB, cloud * 0.42);
          float horizonGlow = exp(-abs(d.y + 0.08) * 6.5);
          col += uAccent * (horizonGlow * 0.22 + pow(cloud, 2.4) * 0.14);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
    });
    this.skyDome = new THREE.Mesh(skyGeo, this.skyMat);
    this.scene.add(this.skyDome);

    this.hemiLight = new THREE.HemisphereLight(0xfef3c7, 0x0f172a, 0.82);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff1d0, 2.4);
    this.keyLight.position.set(10, 16, 12);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    const d = 14;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(initialStage.palette.atmosphere, 1.65);
    this.rimLight.position.set(-12, 8, -14);
    this.scene.add(this.rimLight);

    this.glowTexture = createGlowSpriteTexture();

    this.stars = this.createStarfield();
    this.scene.add(this.stars);

    // Stage Ground Horizon + Bottom Defense Shield Barrier
    this.stageEnv = createStageEnvironment(initialStage, this.maxAnisotropy);
    this.scene.add(this.stageEnv.group);

    // Defender Ship patrolling along the bottom defense barrier
    this.defender = createDefenderShip(this.isSoftwareGl, this.maxAnisotropy, this.glowTexture);
    this.defender.group.position.copy(this.defenderRestPos);
    this.scene.add(this.defender.group);

    // Pooled solar-gold plasma bolts
    const boltGeo = new THREE.CylinderGeometry(0.036, 0.036, 1.35, 8);
    boltGeo.rotateX(Math.PI / 2);
    const boltMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
    for (let i = 0; i < 32; i++) {
      const mesh = new THREE.Mesh(boltGeo, boltMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.laserPool.push({
        mesh,
        active: false,
        start: new THREE.Vector3(),
        end: new THREE.Vector3(),
        progress: 0,
        duration: 0.09,
      });
    }

    const pGeo = new THREE.OctahedronGeometry(0.09, 0);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const pCount = 140;
    this.particleInstanced = new THREE.InstancedMesh(pGeo, pMat, pCount);
    this.particleInstanced.frustumCulled = false;
    for (let i = 0; i < pCount; i++) {
      _dummy.position.set(0, -999, 0);
      _dummy.scale.setScalar(0.0001);
      _dummy.updateMatrix();
      this.particleInstanced.setMatrixAt(i, _dummy.matrix);
      this.particleInstanced.setColorAt(i, _color.setHex(0xfbbf24));
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 0,
        life: 0.55,
        scale: 1,
        color: new THREE.Color(0xfbbf24),
      });
    }
    this.particleInstanced.instanceMatrix.needsUpdate = true;
    if (this.particleInstanced.instanceColor) this.particleInstanced.instanceColor.needsUpdate = true;
    this.scene.add(this.particleInstanced);

    const ringGeo = new THREE.RingGeometry(0.7, 1.0, 28);
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.shockwaves.push({ mesh, mat, active: false, age: 0, life: 0.38, maxScale: 3.0 });
    }

    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.42, 0.35, 0.84);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);

    this.lastTime = performance.now();
    this.tick();
  }

  private createStarfield(): THREE.Points {
    const count = 900;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 140;
      const y = 1.5 + Math.random() * 56;
      const z = -20 - Math.random() * 68;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      const tint = 0.72 + Math.random() * 0.28;
      colors[i * 3] = tint;
      colors[i * 3 + 1] = tint * (0.9 + Math.random() * 0.1);
      colors[i * 3 + 2] = tint * (0.84 + Math.random() * 0.16);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.28,
      map: this.glowTexture,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      vertexColors: true,
      blending: THREE.AdditiveBlending,
    });
    return new THREE.Points(geo, mat);
  }

  public setPhase(phase: GamePhase) {
    this.phase = phase;
    if (phase === 'title') {
      this.clearAllEnemies();
    }
  }

  public setKeyboardHintOpen(open: boolean) {
    this.keyboardHintOpen = open;
  }

  public setStageTheme(stageConfig: StageConfig) {
    this.scene.remove(this.stageEnv.group);
    this.stageEnv.dispose();

    this.stageEnv = createStageEnvironment(stageConfig, this.maxAnisotropy);
    this.scene.add(this.stageEnv.group);

    this.scene.background = new THREE.Color(stageConfig.palette.fog);
    this.scene.fog = new THREE.FogExp2(stageConfig.palette.fog, 0.011);
    this.rimLight.color.set(stageConfig.palette.atmosphere);
    this.skyMat.uniforms.uColorA.value.set(stageConfig.palette.ocean);
    this.skyMat.uniforms.uColorB.value.set(stageConfig.palette.land);
    this.skyMat.uniforms.uAccent.value.set(stageConfig.palette.atmosphere);
  }

  public spawnEnemy(targetData: ActiveTarget) {
    const rig = createEnemyShip(targetData.shipClass, this.isSoftwareGl, this.glowTexture);
    const startPos = new THREE.Vector3();
    const impactPoint = new THREE.Vector3();
    const vel = new THREE.Vector3();
    let orbitSign = 1;

    if (targetData.shipClass === 'ally') {
      orbitSign = Math.random() > 0.5 ? 1 : -1;
      const y = 1.6 + Math.random() * 2.4;
      const z = -2.2 - Math.random() * 1.4;
      startPos.set(-10.2 * orbitSign, y, z);
      impactPoint.set(10.2 * orbitSign, y, z);
      vel.set(orbitSign * targetData.speed, 0, 0);
      _lookMat.lookAt(startPos, impactPoint, _up);
      rig.group.quaternion.setFromRotationMatrix(_lookMat);
    } else {
      const existingXs = Array.from(this.enemies.values()).map((e) => e.position.x);
      let x = (Math.random() - 0.5) * 14.5;
      for (let attempt = 0; attempt < 6; attempt++) {
        const candidate = (Math.random() - 0.5) * 14.5;
        if (existingXs.every((ex) => Math.abs(ex - candidate) > 2.4)) {
          x = candidate;
          break;
        }
      }
      const y = 4.9 + Math.random() * 1.45;
      const z = -4.6 + Math.random() * 2.2;
      startPos.set(x, y, z);

      const impactX = THREE.MathUtils.clamp(x * 0.78 + (Math.random() - 0.5) * 1.5, -8.2, 8.2);
      impactPoint.set(impactX, this.barrierY, this.barrierZ);

      _v1.copy(impactPoint).sub(startPos).normalize();
      vel.copy(_v1).multiplyScalar(targetData.speed);

      _lookMat.lookAt(startPos, impactPoint, _up);
      rig.group.quaternion.setFromRotationMatrix(_lookMat);
    }

    rig.group.position.copy(startPos);
    this.scene.add(rig.group);

    let trajectoryLine: THREE.Line | undefined;
    if (targetData.isHostile) {
      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        startPos.clone(),
        impactPoint.clone(),
      ]);
      const lineMat = new THREE.LineBasicMaterial({
        color: targetData.shipClass === 'dreadnought' ? 0xf43f5e : 0xf59e0b,
        transparent: true,
        opacity: targetData.shipClass === 'dreadnought' ? 0.36 : 0.18,
      });
      trajectoryLine = new THREE.Line(lineGeo, lineMat);
      this.scene.add(trajectoryLine);
    }

    const totalDist = startPos.distanceTo(impactPoint);
    targetData.maxDistance = totalDist;
    targetData.distanceToPlanet = totalDist;

    this.enemies.set(targetData.id, {
      data: targetData,
      rig,
      position: startPos,
      impactPoint,
      velocity: vel,
      trajectoryLine,
      orbitSign,
      wobblePhase: Math.random() * Math.PI * 2,
    });
  }

  public updateTargetState(id: string, typedIndex: number, isLocked: boolean) {
    const ent = this.enemies.get(id);
    if (!ent) return;
    ent.data.typedIndex = typedIndex;
    ent.data.isLocked = isLocked;
    if (isLocked) {
      this.aimTargetPos.copy(ent.position);
      this.hasAimTarget = true;
    }
  }

  public clearAllLocks() {
    this.hasAimTarget = false;
    this.enemies.forEach((ent) => {
      ent.data.isLocked = false;
    });
  }

  public fireShotAt(id: string) {
    const ent = this.enemies.get(id);
    if (!ent) return;

    this.aimTargetPos.copy(ent.position);
    this.hasAimTarget = true;
    this.shipRecoil = 0.22;
    this.defender.muzzleFlash.intensity = 5.5;
    ent.data.hitFlash = 1.0;

    const bolt = this.laserPool.find((b) => !b.active);
    if (bolt) {
      const muzzle = this.alternateMuzzle ? this.defender.muzzleLeft : this.defender.muzzleRight;
      this.alternateMuzzle = !this.alternateMuzzle;
      muzzle.getWorldPosition(bolt.start);
      bolt.end.copy(ent.position);
      bolt.active = true;
      bolt.progress = 0;
      bolt.duration = 0.09;
      bolt.mesh.visible = true;
      bolt.mesh.position.copy(bolt.start);
      bolt.mesh.lookAt(bolt.end);
    }

    this.spawnParticles(ent.position, 5, 0xfbbf24, 3.0);
  }

  public destroyEnemy(id: string, isFriendlyFire = false) {
    const ent = this.enemies.get(id);
    if (!ent) return;

    const heavy = ent.data.shipClass === 'dreadnought';
    const colorHex = isFriendlyFire
      ? 0x10b981
      : heavy
      ? 0xf43f5e
      : ent.data.shipClass === 'raider'
      ? 0xf59e0b
      : 0xec4899;

    this.spawnParticles(ent.position, heavy ? 32 : 18, colorHex, heavy ? 6.8 : 4.8);
    this.spawnShockwave(ent.position, colorHex, heavy ? 3.8 : 2.1);

    if (heavy) {
      this.hitstopTimer = 0.04;
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.28);
    } else {
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.12);
    }

    this.removeEntity(id);
  }

  public triggerShieldImpact(colorHex = 0xf43f5e) {
    this.shieldFlash = 1.0;
    this.shieldFlashColor.setHex(colorHex);
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.3);
  }

  public clearAllEnemies() {
    Array.from(this.enemies.keys()).forEach((id) => this.removeEntity(id));
    this.hasAimTarget = false;
  }

  private removeEntity(id: string) {
    const ent = this.enemies.get(id);
    if (!ent) return;
    this.scene.remove(ent.rig.group);
    ent.rig.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
        else m.material?.dispose();
      }
      if ((obj as THREE.Sprite).isSprite) {
        (obj as THREE.Sprite).material.dispose();
      }
    });
    if (ent.trajectoryLine) {
      this.scene.remove(ent.trajectoryLine);
      ent.trajectoryLine.geometry.dispose();
      (ent.trajectoryLine.material as THREE.Material).dispose();
    }
    this.enemies.delete(id);
  }

  private spawnParticles(origin: THREE.Vector3, count: number, colorHex: number, speed: number) {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.pos.copy(origin);
        p.vel
          .set((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2)
          .normalize()
          .multiplyScalar(speed * (0.4 + Math.random() * 0.85));
        p.age = 0;
        p.life = 0.35 + Math.random() * 0.35;
        p.scale = 0.8 + Math.random() * 1.1;
        p.color.setHex(colorHex);
        spawned++;
      }
    }
  }

  private spawnShockwave(origin: THREE.Vector3, colorHex: number, maxScale: number) {
    const sw = this.shockwaves.find((s) => !s.active);
    if (!sw) return;
    sw.active = true;
    sw.age = 0;
    sw.life = 0.38;
    sw.maxScale = maxScale;
    sw.mat.color.setHex(colorHex);
    sw.mat.opacity = 0.85;
    sw.mesh.position.copy(origin);
    sw.mesh.lookAt(this.camera.position);
    sw.mesh.scale.setScalar(0.2);
    sw.mesh.visible = true;
  }

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.composer?.setSize(w, h);
    this.bloomPass?.setSize(w, h);
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLost?.();
  };

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 34);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 34);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.update(dt);
    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private update(dt: number) {
    this.elapsed += dt;
    this.skyMat.uniforms.uTime.value = this.elapsed;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    this.stars.rotation.z = Math.sin(this.elapsed * 0.04) * 0.025;

    if (this.shieldFlash > 0) {
      this.shieldFlash = Math.max(0, this.shieldFlash - dt * 2.5);
    }
    this.stageEnv.update(this.elapsed, this.shieldFlash, this.shieldFlashColor);

    // Camera framing: shifts down slightly when bottom Keyboard Tray is open so Defender + Barrier sit cleanly above it
    const isTitle = this.phase === 'title';
    const kbLift = !isTitle && this.keyboardHintOpen ? -2.05 : 0;
    const targetCamX = isTitle ? Math.sin(this.elapsed * 0.25) * 1.8 : 0;
    const targetCamY = isTitle ? 0.55 + Math.cos(this.elapsed * 0.3) * 0.25 : 0.9;
    const targetCamZ = isTitle ? 13.8 : 15.0;

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, targetCamX, 3.6, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, targetCamY, 3.6, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, targetCamZ, 3.6, dt);

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeIntensity > 0.005) {
      shakeX = (Math.random() - 0.5) * this.shakeIntensity;
      shakeY = (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 10, dt);
    } else {
      this.shakeIntensity = 0;
    }

    _v1.set(
      (isTitle ? 0 : 0) + shakeX,
      (isTitle ? -0.35 : 0.1 + kbLift) + shakeY,
      -6.0
    );
    this.camera.lookAt(_v1);

    // Defender patrols along the bottom defense barrier and faces upward into the sky
    this.shipRecoil = THREE.MathUtils.damp(this.shipRecoil, 0, 14, dt);
    this.defender.muzzleFlash.intensity = THREE.MathUtils.damp(this.defender.muzzleFlash.intensity, 0, 18, dt);

    const hoverY = Math.sin(this.elapsed * 2.3) * 0.07;
    const desiredStrafeX = isTitle
      ? Math.sin(this.elapsed * 0.75) * 3.8
      : this.hasAimTarget
      ? THREE.MathUtils.clamp(this.aimTargetPos.x * 0.62, -6.2, 6.2)
      : Math.sin(this.elapsed * 0.55) * 1.4;

    const prevX = this.defender.group.position.x;
    this.defender.group.position.x = THREE.MathUtils.damp(
      this.defender.group.position.x,
      this.defenderRestPos.x + desiredStrafeX,
      5.2,
      dt
    );
    this.defender.group.position.y = THREE.MathUtils.damp(
      this.defender.group.position.y,
      this.defenderRestPos.y + hoverY - this.shipRecoil * 0.45,
      6,
      dt
    );
    this.defender.group.position.z = THREE.MathUtils.damp(
      this.defender.group.position.z,
      this.defenderRestPos.z + this.shipRecoil * 0.55,
      10,
      dt
    );

    const flamePulse = 0.9 + Math.sin(this.elapsed * 28) * 0.14;
    this.defender.thrusters.forEach((t) => t.scale.set(1, 1, flamePulse));

    if (this.hasAimTarget && this.phase === 'playing') {
      _lookMat.lookAt(this.defender.group.position, this.aimTargetPos, _up);
      _quat.setFromRotationMatrix(_lookMat);
      this.defender.group.quaternion.slerp(_quat, 1 - Math.exp(-12 * dt));
    } else {
      const bankX = (this.defender.group.position.x - prevX) * 6;
      _v2.set(
        this.defender.group.position.x + THREE.MathUtils.clamp(bankX, -2.5, 2.5),
        3.2,
        -5.0
      );
      _lookMat.lookAt(this.defender.group.position, _v2, _up);
      _quat.setFromRotationMatrix(_lookMat);
      this.defender.group.quaternion.slerp(_quat, 1 - Math.exp(-6 * dt));
    }

    const isPlaying = this.phase === 'playing';
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const projectedList: ActiveTarget[] = [];
    const toImpacted: ActiveTarget[] = [];
    const toAllyPassed: ActiveTarget[] = [];

    this.enemies.forEach((ent) => {
      if (isPlaying) {
        ent.position.addScaledVector(ent.velocity, dt);
        ent.wobblePhase += dt * 3.0;
        if (ent.data.shipClass === 'raider') {
          ent.position.x += Math.sin(ent.wobblePhase) * dt * 0.48;
        } else if (ent.data.shipClass === 'ally') {
          ent.position.y += Math.sin(ent.wobblePhase * 0.7) * dt * 0.25;
        }
      }

      ent.rig.group.position.copy(ent.position);
      if (ent.rig.ringMesh) {
        ent.rig.ringMesh.rotation.z += dt * (ent.data.shipClass === 'dreadnought' ? 1.5 : 2.1);
        ent.rig.ringMesh.rotation.y += dt * 0.9;
      }

      if (ent.data.hitFlash > 0) {
        ent.data.hitFlash = Math.max(0, ent.data.hitFlash - dt * 5.5);
        ent.rig.hullMeshes.forEach((m) => {
          const mat = m.material as THREE.MeshStandardMaterial;
          if (mat && mat.emissive) {
            mat.emissive.setHex(0xfbbf24);
            mat.emissiveIntensity = ent.data.hitFlash * 1.25;
          }
        });
      }

      if (ent.trajectoryLine) {
        const posAttr = ent.trajectoryLine.geometry.getAttribute('position') as THREE.BufferAttribute;
        posAttr.setXYZ(0, ent.position.x, ent.position.y, ent.position.z);
        posAttr.needsUpdate = true;
      }

      const dist = ent.position.distanceTo(ent.impactPoint);
      ent.data.distanceToPlanet = dist;

      if (isPlaying) {
        if (ent.data.isHostile && (dist <= this.barrierHitThreshold || ent.position.y <= this.barrierY + 0.15)) {
          toImpacted.push(ent.data);
        } else if (!ent.data.isHostile && Math.abs(ent.position.x) > 10.9) {
          toAllyPassed.push(ent.data);
        }
      }

      _proj.copy(ent.position);
      _proj.y += ent.data.shipClass === 'dreadnought' ? 0.85 : 0.56;
      _proj.project(this.camera);

      const visible =
        _proj.z < 1 && _proj.x > -1.02 && _proj.x < 1.02 && _proj.y > -0.95 && _proj.y < 0.98;
      ent.data.screenX = (_proj.x * 0.5 + 0.5) * w;
      ent.data.screenY = (-_proj.y * 0.5 + 0.5) * h;
      ent.data.visible = visible;
      projectedList.push({ ...ent.data });
    });

    toImpacted.forEach((target) => {
      const ent = this.enemies.get(target.id);
      this.spawnParticles(
        ent ? ent.position : _v1.set(0, this.barrierY, this.barrierZ),
        20,
        0xf43f5e,
        5.5
      );
      this.triggerShieldImpact(0xf43f5e);
      this.removeEntity(target.id);
      this.callbacks.onEnemyImpactPlanet(target);
    });

    toAllyPassed.forEach((target) => {
      this.triggerShieldImpact(0x10b981);
      this.removeEntity(target.id);
      this.callbacks.onAllyPassedSafely(target);
    });

    for (const bolt of this.laserPool) {
      if (!bolt.active) continue;
      bolt.progress += dt / bolt.duration;
      if (bolt.progress >= 1) {
        bolt.active = false;
        bolt.mesh.visible = false;
      } else {
        bolt.mesh.position.lerpVectors(bolt.start, bolt.end, bolt.progress);
      }
    }

    let anyParticleDirty = false;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyParticleDirty = true;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        _dummy.position.set(0, -999, 0);
        _dummy.scale.setScalar(0.0001);
        _dummy.updateMatrix();
        this.particleInstanced.setMatrixAt(i, _dummy.matrix);
      } else {
        p.pos.addScaledVector(p.vel, dt);
        p.vel.multiplyScalar(1 - dt * 1.6);
        const s = p.scale * (1 - p.age / p.life);
        _dummy.position.copy(p.pos);
        _dummy.rotation.set(p.age * 6, p.age * 4, 0);
        _dummy.scale.setScalar(Math.max(0.01, s));
        _dummy.updateMatrix();
        this.particleInstanced.setMatrixAt(i, _dummy.matrix);
        this.particleInstanced.setColorAt(i, p.color);
      }
    }
    if (anyParticleDirty) {
      this.particleInstanced.instanceMatrix.needsUpdate = true;
      if (this.particleInstanced.instanceColor) this.particleInstanced.instanceColor.needsUpdate = true;
    }

    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      sw.age += dt;
      if (sw.age >= sw.life) {
        sw.active = false;
        sw.mesh.visible = false;
      } else {
        const t = sw.age / sw.life;
        sw.mesh.scale.setScalar(0.2 + t * sw.maxScale);
        sw.mat.opacity = 0.85 * (1 - t);
      }
    }

    this.callbacks.onTargetsProjected(projectedList);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);

    this.clearAllEnemies();
    this.stageEnv.dispose();
    this.defender.dispose();
    this.skyDome.geometry.dispose();
    this.skyMat.dispose();
    this.glowTexture.dispose();
    this.envRT.dispose();

    this.stars.geometry.dispose();
    (this.stars.material as THREE.Material).dispose();
    this.particleInstanced.geometry.dispose();
    (this.particleInstanced.material as THREE.Material).dispose();

    this.laserPool.forEach((b) => {
      b.mesh.geometry.dispose();
      (b.mesh.material as THREE.Material).dispose();
    });
    this.shockwaves.forEach((s) => {
      s.mesh.geometry.dispose();
      s.mat.dispose();
    });

    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
