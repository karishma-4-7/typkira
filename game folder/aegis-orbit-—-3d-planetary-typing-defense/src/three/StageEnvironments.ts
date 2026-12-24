import * as THREE from 'three';
import { StageConfig } from '../types/game';

export interface StageEnvironmentRig {
  group: THREE.Group;
  barrierBeamMat: THREE.MeshBasicMaterial;
  barrierCurtainMat: THREE.MeshBasicMaterial;
  update: (elapsed: number, shieldFlash: number, flashColor: THREE.Color) => void;
  dispose: () => void;
}

function createGridTexture(lineColor: string, accentColor: string, maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#050914';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = lineColor;
  ctx.globalAlpha = 0.25;
  ctx.lineWidth = 2;
  const step = size / 4;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  ctx.strokeStyle = accentColor;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createStageEnvironment(
  stageConfig: StageConfig,
  maxAnisotropy: number
): StageEnvironmentRig {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  let auroraMat: THREE.ShaderMaterial | null = null;
  let gridTex: THREE.CanvasTexture | null = null;

  // Shared Bottom Defense Shield Barrier Line (y = -3.35, z = 1.4)
  const barrierY = -3.35;
  const barrierZ = 1.4;
  const baseBarrierColor = new THREE.Color(stageConfig.palette.atmosphere);

  const beamGeo = new THREE.CylinderGeometry(0.045, 0.045, 24, 12);
  beamGeo.rotateZ(Math.PI / 2);
  const barrierBeamMat = new THREE.MeshBasicMaterial({
    color: baseBarrierColor.clone(),
    transparent: true,
    opacity: 0.85,
  });
  const beamMesh = new THREE.Mesh(beamGeo, barrierBeamMat);
  beamMesh.position.set(0, barrierY, barrierZ);
  group.add(beamMesh);
  disposables.push(beamGeo, barrierBeamMat);

  const curtainGeo = new THREE.PlaneGeometry(24, 0.85);
  const barrierCurtainMat = new THREE.MeshBasicMaterial({
    color: baseBarrierColor.clone(),
    transparent: true,
    opacity: 0.14,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const curtainMesh = new THREE.Mesh(curtainGeo, barrierCurtainMat);
  curtainMesh.position.set(0, barrierY - 0.42, barrierZ);
  group.add(curtainMesh);
  disposables.push(curtainGeo, barrierCurtainMat);

  // Left & Right Shield Pylons framing the bottom perimeter
  const pylonGeo = new THREE.CylinderGeometry(0.16, 0.28, 1.8, 6);
  const pylonMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.75,
    roughness: 0.3,
  });
  const emitterGeo = new THREE.OctahedronGeometry(0.22, 0);
  const emitterMat = new THREE.MeshStandardMaterial({
    color: stageConfig.palette.accent,
    emissive: stageConfig.palette.accent,
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });
  disposables.push(pylonGeo, pylonMat, emitterGeo, emitterMat);

  [-9.8, 9.8].forEach((x) => {
    const pylon = new THREE.Mesh(pylonGeo, pylonMat);
    pylon.position.set(x, barrierY - 0.8, barrierZ);
    group.add(pylon);

    const emitter = new THREE.Mesh(emitterGeo, emitterMat);
    emitter.position.set(x, barrierY + 0.1, barrierZ);
    group.add(emitter);
  });

  if (stageConfig.stage === 1) {
    // STAGE 1: Neon Skygrid & Distant Metropolis Horizon
    gridTex = createGridTexture('#38bdf8', '#fbbf24', maxAnisotropy);
    const floorGeo = new THREE.PlaneGeometry(76, 68);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      map: gridTex,
      roughness: 0.45,
      metalness: 0.6,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.set(0, -4.35, -24);
    group.add(floor);
    disposables.push(floorGeo, floorMat);

    // Distant futuristic citadel towers along the horizon
    const towerCount = 46;
    const towerGeo = new THREE.BoxGeometry(1, 1, 1);
    const towerMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.7,
      roughness: 0.35,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.22,
    });
    const towers = new THREE.InstancedMesh(towerGeo, towerMat, towerCount);
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    for (let i = 0; i < towerCount; i++) {
      const x = (Math.random() - 0.5) * 44;
      const z = -12 - Math.random() * 24;
      const h = 1.6 + Math.random() * 4.8;
      const w = 0.8 + Math.random() * 1.4;
      dummy.position.set(x, -4.35 + h * 0.5, z);
      dummy.scale.set(w, h, w);
      dummy.updateMatrix();
      towers.setMatrixAt(i, dummy.matrix);
      col.setHSL(0.57 + Math.random() * 0.06, 0.35, 0.18 + Math.random() * 0.14);
      towers.setColorAt(i, col);
    }
    towers.instanceMatrix.needsUpdate = true;
    if (towers.instanceColor) towers.instanceColor.needsUpdate = true;
    towers.computeBoundingSphere();
    group.add(towers);
    disposables.push(towerGeo, towerMat);
  } else if (stageConfig.stage === 2) {
    // STAGE 2: Crimson Canyon & Molten Volcanic Floor
    const terrainGeo = new THREE.PlaneGeometry(70, 64, 48, 32);
    terrainGeo.rotateX(-Math.PI / 2);
    const pos = terrainGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const canyonWall = Math.pow(Math.abs(x) / 14, 2.1) * 3.8;
      const ridges = Math.sin(x * 0.45) * Math.cos(z * 0.35) * 0.65;
      pos.setY(i, canyonWall + ridges);
    }
    terrainGeo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      color: 0x5c1d14,
      roughness: 0.88,
      metalness: 0.1,
      flatShading: true,
    });
    const terrain = new THREE.Mesh(terrainGeo, terrainMat);
    terrain.position.set(0, -4.45, -24);
    group.add(terrain);
    disposables.push(terrainGeo, terrainMat);

    // Glowing magma river along center canyon floor
    const lavaGeo = new THREE.PlaneGeometry(4.2, 60);
    lavaGeo.rotateX(-Math.PI / 2);
    const lavaMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.7,
    });
    const lava = new THREE.Mesh(lavaGeo, lavaMat);
    lava.position.set(0, -4.32, -24);
    group.add(lava);
    disposables.push(lavaGeo, lavaMat);

    // Jagged mesa rocks along flanks
    const rockCount = 34;
    const rockGeo = new THREE.DodecahedronGeometry(0.9, 0);
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x7c2d12,
      roughness: 0.85,
      metalness: 0.12,
      flatShading: true,
    });
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < rockCount; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const x = side * (8 + Math.random() * 16);
      const z = -8 - Math.random() * 28;
      dummy.position.set(x, -3.5 + Math.random() * 1.4, z);
      dummy.rotation.set(Math.random(), Math.random(), Math.random());
      dummy.scale.set(0.8 + Math.random() * 1.6, 1.2 + Math.random() * 2.5, 0.8 + Math.random() * 1.5);
      dummy.updateMatrix();
      rocks.setMatrixAt(i, dummy.matrix);
    }
    rocks.instanceMatrix.needsUpdate = true;
    rocks.computeBoundingSphere();
    group.add(rocks);
    disposables.push(rockGeo, rockMat);
  } else {
    // STAGE 3: Aurora Spire (Glacial Floor, Crystalline Spires & Animated Sky Aurora)
    const iceGeo = new THREE.PlaneGeometry(76, 66, 40, 28);
    iceGeo.rotateX(-Math.PI / 2);
    const pos = iceGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, Math.sin(x * 0.25) * Math.cos(z * 0.25) * 0.45);
    }
    iceGeo.computeVertexNormals();
    const iceMat = new THREE.MeshStandardMaterial({
      color: 0x0c2838,
      roughness: 0.24,
      metalness: 0.55,
      flatShading: true,
    });
    const iceFloor = new THREE.Mesh(iceGeo, iceMat);
    iceFloor.position.set(0, -4.4, -24);
    group.add(iceFloor);
    disposables.push(iceGeo, iceMat);

    // Translucent ice spires along distant horizon
    const spireCount = 38;
    const spireGeo = new THREE.ConeGeometry(0.65, 3.4, 5);
    const spireMat = new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x0891b2,
      emissiveIntensity: 0.45,
      roughness: 0.18,
      metalness: 0.4,
      flatShading: true,
    });
    const spires = new THREE.InstancedMesh(spireGeo, spireMat, spireCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < spireCount; i++) {
      const x = (Math.random() - 0.5) * 44;
      const z = -10 - Math.random() * 26;
      const s = 0.6 + Math.random() * 1.4;
      dummy.position.set(x, -4.4 + s * 1.4, z);
      dummy.rotation.set((Math.random() - 0.5) * 0.2, Math.random() * 3, (Math.random() - 0.5) * 0.2);
      dummy.scale.set(s, s * (0.9 + Math.random() * 0.8), s);
      dummy.updateMatrix();
      spires.setMatrixAt(i, dummy.matrix);
    }
    spires.instanceMatrix.needsUpdate = true;
    spires.computeBoundingSphere();
    group.add(spires);
    disposables.push(spireGeo, spireMat);

    // Animated Aurora Borealis Curtain in distant upper sky
    const auroraGeo = new THREE.PlaneGeometry(52, 10, 32, 8);
    auroraMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
      },
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          p.z += sin(p.x * 0.18 + uTime * 0.7) * 2.2;
          p.y += cos(p.x * 0.12 - uTime * 0.5) * 0.6;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float vertFade = sin(vUv.y * 3.14159);
          float horizFade = sin(vUv.x * 3.14159);
          float wave = 0.5 + 0.5 * sin(vUv.x * 14.0 + uTime * 0.9);
          vec3 col = mix(vec3(0.08, 0.85, 0.72), vec3(0.22, 0.65, 0.98), wave);
          float alpha = vertFade * horizFade * (0.18 + 0.16 * wave);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const aurora = new THREE.Mesh(auroraGeo, auroraMat);
    aurora.position.set(0, 6.2, -32);
    group.add(aurora);
    disposables.push(auroraGeo, auroraMat);
  }

  const update = (elapsed: number, shieldFlash: number, flashColor: THREE.Color) => {
    if (gridTex) {
      gridTex.offset.y = -(elapsed * 0.35) % 1;
    }
    if (auroraMat) {
      auroraMat.uniforms.uTime.value = elapsed;
    }
    if (shieldFlash > 0) {
      barrierBeamMat.color.lerpColors(baseBarrierColor, flashColor, shieldFlash);
      barrierCurtainMat.color.lerpColors(baseBarrierColor, flashColor, shieldFlash);
      barrierCurtainMat.opacity = 0.14 + shieldFlash * 0.45;
    } else {
      barrierBeamMat.color.copy(baseBarrierColor);
      barrierCurtainMat.color.copy(baseBarrierColor);
      barrierCurtainMat.opacity = 0.13 + Math.sin(elapsed * 2.5) * 0.03;
    }
  };

  const dispose = () => {
    gridTex?.dispose();
    disposables.forEach((d) => d.dispose());
  };

  return { group, barrierBeamMat, barrierCurtainMat, update, dispose };
}
