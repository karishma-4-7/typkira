import * as THREE from 'three';
import { ShipClass, StageConfig } from '../types/game';
import {
  createHexShieldTexture,
  createPlanetTextures,
  createShipPanelTexture,
} from './textures';

export interface DefenderShipRig {
  group: THREE.Group;
  thrusters: THREE.Mesh[];
  muzzleLeft: THREE.Object3D;
  muzzleRight: THREE.Object3D;
  muzzleFlash: THREE.PointLight;
  dispose: () => void;
}

export interface EnemyShipRig {
  group: THREE.Group;
  coreMesh: THREE.Mesh;
  ringMesh?: THREE.Mesh;
  hullMeshes: THREE.Mesh[];
}

export interface PlanetAssembly {
  group: THREE.Group;
  planetMesh: THREE.Mesh;
  cloudMesh: THREE.Mesh;
  shieldMesh: THREE.Mesh;
  shieldMat: THREE.MeshBasicMaterial;
  orbitalRingGroup: THREE.Group;
  outerRingGroup: THREE.Group;
  dispose: () => void;
}

function createPlanetaryRingTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 32;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.18, 'rgba(167,139,250,0.55)');
  grad.addColorStop(0.32, 'rgba(56,189,248,0.18)');
  grad.addColorStop(0.55, 'rgba(224,242,254,0.7)');
  grad.addColorStop(0.75, 'rgba(129,140,248,0.35)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 32);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createDefenderShip(
  isSoftwareGl: boolean,
  maxAnisotropy: number,
  glowTexture: THREE.CanvasTexture
): DefenderShipRig {
  const group = new THREE.Group();
  const hullTex = createShipPanelTexture('#f8fafc', '#f59e0b', maxAnisotropy);

  const ivoryMat = new THREE.MeshStandardMaterial({
    map: hullTex,
    color: 0xffffff,
    metalness: 0.4,
    roughness: 0.28,
  });
  const graphiteMat = new THREE.MeshStandardMaterial({
    color: 0x181c28,
    metalness: 0.35,
    roughness: 0.65,
  });
  const goldAccentMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.85,
    metalness: 0.8,
    roughness: 0.22,
  });
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    metalness: 0.05,
    roughness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    transmission: isSoftwareGl ? 0 : 0.72,
    transparent: true,
    opacity: isSoftwareGl ? 0.65 : 0.92,
    ior: 1.5,
  });
  const thrusterGlowMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.94,
  });

  // 1. Sleek needle fuselage
  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, 2.05);
  hullShape.lineTo(0.28, 0.75);
  hullShape.lineTo(0.42, -0.75);
  hullShape.lineTo(0.22, -1.15);
  hullShape.lineTo(-0.22, -1.15);
  hullShape.lineTo(-0.42, -0.75);
  hullShape.lineTo(-0.28, 0.75);
  hullShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  hullGeo.rotateX(-Math.PI / 2);
  hullGeo.center();
  const hullMesh = new THREE.Mesh(hullGeo, ivoryMat);
  hullMesh.castShadow = !isSoftwareGl;
  group.add(hullMesh);

  // 2. Graphite dorsal spine & intakes
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 1.8), graphiteMat);
  spine.position.set(0, 0.13, 0.12);
  group.add(spine);

  // 3. Canopy
  const canopyGeo = new THREE.SphereGeometry(0.19, 20, 14);
  canopyGeo.scale(0.82, 0.62, 2.35);
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.position.set(0, 0.21, -0.22);
  group.add(canopy);

  // 4-7. Variable X-configuration S-foil Wings (upper + lower dihedral pair)
  const foilShape = new THREE.Shape();
  foilShape.moveTo(0.26, 0.22);
  foilShape.lineTo(1.72, -0.28);
  foilShape.lineTo(1.62, -0.72);
  foilShape.lineTo(0.34, -0.58);
  foilShape.closePath();

  const foilGeo = new THREE.ExtrudeGeometry(foilShape, {
    depth: 0.042,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 1,
  });
  foilGeo.rotateX(-Math.PI / 2);

  const wingConfigs = [
    { sx: 1, rz: 0.22 },
    { sx: 1, rz: -0.22 },
    { sx: -1, rz: -0.22 },
    { sx: -1, rz: 0.22 },
  ];
  wingConfigs.forEach((cfg) => {
    const w = new THREE.Mesh(foilGeo, ivoryMat);
    w.scale.x = cfg.sx;
    w.rotation.z = cfg.rz;
    w.castShadow = !isSoftwareGl;
    group.add(w);
  });

  // 8-9. Forward-swept gold wingtip cannons & stabilizers
  const tipGeo = new THREE.CylinderGeometry(0.032, 0.048, 1.15, 8);
  tipGeo.rotateX(Math.PI / 2);
  [-1.62, 1.62].forEach((x) => {
    const pod = new THREE.Mesh(tipGeo, goldAccentMat);
    pod.position.set(x, 0.34, -0.15);
    group.add(pod);
    const podLow = new THREE.Mesh(tipGeo, graphiteMat);
    podLow.position.set(x, -0.34, -0.15);
    group.add(podLow);
  });

  // 10-11. Twin rear ion thrusters + glowing cyan plasma plumes
  const nozzlePoints = [
    new THREE.Vector2(0.11, 0),
    new THREE.Vector2(0.15, 0.14),
    new THREE.Vector2(0.13, 0.44),
    new THREE.Vector2(0.17, 0.56),
    new THREE.Vector2(0.1, 0.56),
  ];
  const nozzleGeo = new THREE.LatheGeometry(nozzlePoints, 16);
  nozzleGeo.rotateX(-Math.PI / 2);
  const exhaustGeo = new THREE.ConeGeometry(0.11, 0.85, 12);
  exhaustGeo.rotateX(Math.PI / 2);

  const thrusters: THREE.Mesh[] = [];
  [-0.25, 0.25].forEach((xOff) => {
    const nacelle = new THREE.Mesh(nozzleGeo, graphiteMat);
    nacelle.position.set(xOff, 0, 0.68);
    group.add(nacelle);

    const flame = new THREE.Mesh(exhaustGeo, thrusterGlowMat);
    flame.position.set(xOff, 0, 1.58);
    group.add(flame);
    thrusters.push(flame);

    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture,
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    glow.position.set(xOff, 0, 1.32);
    glow.scale.set(0.75, 0.75, 0.75);
    group.add(glow);
  });

  const muzzleLeft = new THREE.Object3D();
  muzzleLeft.position.set(-1.62, 0.34, -0.75);
  group.add(muzzleLeft);

  const muzzleRight = new THREE.Object3D();
  muzzleRight.position.set(1.62, 0.34, -0.75);
  group.add(muzzleRight);

  const muzzleFlash = new THREE.PointLight(0xfbbf24, 0, 8, 2);
  muzzleFlash.position.set(0, 0.12, -1.25);
  group.add(muzzleFlash);

  group.scale.setScalar(0.5);

  const dispose = () => {
    hullTex.dispose();
    group.traverse((obj) => {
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
  };

  return { group, thrusters, muzzleLeft, muzzleRight, muzzleFlash, dispose };
}

export function createEnemyShip(
  shipClass: ShipClass,
  isSoftwareGl: boolean,
  glowTexture: THREE.CanvasTexture
): EnemyShipRig {
  const group = new THREE.Group();
  const hullMeshes: THREE.Mesh[] = [];

  if (shipClass === 'ally') {
    const ivoryMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      metalness: 0.25,
      roughness: 0.38,
    });
    const emeraldMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      metalness: 0.82,
      roughness: 0.22,
    });

    const coreBody = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.05, 8), ivoryMat);
    coreBody.rotation.x = Math.PI / 2;
    group.add(coreBody);
    hullMeshes.push(coreBody);

    const coreMesh = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 12), emeraldMat);
    coreMesh.position.set(0, 0.26, 0);
    group.add(coreMesh);

    const sailGeo = new THREE.BoxGeometry(0.95, 0.03, 0.44);
    [-0.78, 0.78].forEach((x) => {
      const sail = new THREE.Mesh(sailGeo, goldMat);
      sail.position.set(x, 0, 0);
      group.add(sail);
      hullMeshes.push(sail);
    });

    const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.03, 8, 28), emeraldMat);
    ringMesh.rotation.x = Math.PI / 2;
    group.add(ringMesh);

    group.scale.setScalar(0.64);
    return { group, coreMesh, ringMesh, hullMeshes };
  }

  if (shipClass === 'raider') {
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      metalness: 0.72,
      roughness: 0.22,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x1e1b2e,
      metalness: 0.35,
      roughness: 0.62,
    });
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.9,
      roughness: 0.15,
    });

    const dartShape = new THREE.Shape();
    dartShape.moveTo(0, 1.15);
    dartShape.lineTo(0.72, -0.58);
    dartShape.lineTo(0.22, -0.35);
    dartShape.lineTo(0, -0.78);
    dartShape.lineTo(-0.22, -0.35);
    dartShape.lineTo(-0.72, -0.58);
    dartShape.closePath();

    const dartGeo = new THREE.ExtrudeGeometry(dartShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.035,
      bevelSize: 0.035,
      bevelSegments: 1,
    });
    dartGeo.rotateX(-Math.PI / 2);
    dartGeo.center();
    const hull = new THREE.Mesh(dartGeo, bladeMat);
    hull.castShadow = !isSoftwareGl;
    group.add(hull);
    hullMeshes.push(hull);

    const cockpit = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.72), darkMat);
    cockpit.position.set(0, 0.11, 0.05);
    group.add(cockpit);
    hullMeshes.push(cockpit);

    const coreMesh = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), coreMat);
    coreMesh.position.set(0, 0.03, -0.55);
    group.add(coreMesh);

    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture,
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.68,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.position.set(0, 0.03, -0.55);
    halo.scale.set(0.85, 0.85, 0.85);
    group.add(halo);

    group.scale.setScalar(0.65);
    return { group, coreMesh, hullMeshes };
  }

  if (shipClass === 'dreadnought') {
    const armorMat = new THREE.MeshStandardMaterial({
      color: 0x881337,
      metalness: 0.78,
      roughness: 0.28,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x181c28,
      metalness: 0.4,
      roughness: 0.65,
    });
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xfda4af,
      emissive: 0xf43f5e,
      emissiveIntensity: 2.0,
      roughness: 0.15,
    });

    const prowShape = new THREE.Shape();
    prowShape.moveTo(0, 1.5);
    prowShape.lineTo(0.78, 0.42);
    prowShape.lineTo(0.88, -1.05);
    prowShape.lineTo(0.42, -1.38);
    prowShape.lineTo(-0.42, -1.38);
    prowShape.lineTo(-0.88, -1.05);
    prowShape.lineTo(-0.78, 0.42);
    prowShape.closePath();

    const hullGeo = new THREE.ExtrudeGeometry(prowShape, {
      depth: 0.46,
      bevelEnabled: true,
      bevelThickness: 0.09,
      bevelSize: 0.07,
      bevelSegments: 2,
    });
    hullGeo.rotateX(-Math.PI / 2);
    hullGeo.center();
    const hull = new THREE.Mesh(hullGeo, armorMat);
    hull.castShadow = !isSoftwareGl;
    group.add(hull);
    hullMeshes.push(hull);

    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.34, 1.0), trimMat);
    bridge.position.set(0, 0.32, -0.3);
    group.add(bridge);
    hullMeshes.push(bridge);

    const podGeo = new THREE.BoxGeometry(0.32, 0.3, 1.2);
    [-0.96, 0.96].forEach((x) => {
      const pod = new THREE.Mesh(podGeo, trimMat);
      pod.position.set(x, 0, -0.18);
      group.add(pod);
      hullMeshes.push(pod);
    });

    const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.05, 8, 32), coreMat);
    group.add(ringMesh);

    const coreMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 1), coreMat);
    coreMesh.position.set(0, 0.16, 0.5);
    group.add(coreMesh);

    group.scale.setScalar(0.74);
    return { group, coreMesh, ringMesh, hullMeshes };
  }

  // Striker Assault Hull
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0xdb2777,
    metalness: 0.72,
    roughness: 0.25,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x181c28,
    metalness: 0.35,
    roughness: 0.65,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xfbcfe8,
    emissive: 0xec4899,
    emissiveIntensity: 1.8,
    roughness: 0.15,
  });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 1.2, 8), hullMat);
  body.rotation.x = Math.PI / 2;
  group.add(body);
  hullMeshes.push(body);

  const wing = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.09, 0.48), frameMat);
  wing.position.set(0, 0, -0.08);
  group.add(wing);
  hullMeshes.push(wing);

  [-0.68, 0.68].forEach((x) => {
    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.95), hullMat);
    boom.position.set(x, 0, 0.1);
    group.add(boom);
    hullMeshes.push(boom);
  });

  const coreMesh = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 12), coreMat);
  coreMesh.position.set(0, 0.16, 0.08);
  group.add(coreMesh);

  group.scale.setScalar(0.65);
  return { group, coreMesh, hullMeshes };
}

export function createPlanetAssembly(
  stageConfig: StageConfig,
  maxAnisotropy: number
): PlanetAssembly {
  const group = new THREE.Group();
  const { albedoMap, bumpMap, roughnessMap, emissiveMap, cloudMap } = createPlanetTextures(
    stageConfig.palette.ocean,
    stageConfig.palette.land,
    stageConfig.palette.accent,
    stageConfig.stage * 47,
    maxAnisotropy
  );

  const planetGeo = new THREE.SphereGeometry(2.15, 56, 56);
  const planetMat = new THREE.MeshStandardMaterial({
    map: albedoMap,
    bumpMap,
    bumpScale: 0.09,
    roughnessMap,
    roughness: 0.9,
    metalness: 0.12,
    emissive: new THREE.Color(stageConfig.stage === 2 ? 0xff7b29 : 0xffd28a),
    emissiveMap,
    emissiveIntensity: stageConfig.stage === 2 ? 1.35 : 0.9,
  });
  const planetMesh = new THREE.Mesh(planetGeo, planetMat);
  planetMesh.receiveShadow = true;
  group.add(planetMesh);

  const cloudGeo = new THREE.SphereGeometry(2.21, 44, 44);
  const cloudMat = new THREE.MeshStandardMaterial({
    map: cloudMap,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
    roughness: 0.92,
  });
  const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
  cloudMesh.renderOrder = 1;
  group.add(cloudMesh);

  const atmosGeo = new THREE.SphereGeometry(2.36, 44, 44);
  const atmosMat = new THREE.ShaderMaterial({
    uniforms: {
      glowColor: { value: new THREE.Color(stageConfig.palette.atmosphere) },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewPos = -mvPosition.xyz;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 glowColor;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        vec3 viewDir = normalize(vViewPos);
        float fresnel = pow(1.0 - max(dot(vNormal, viewDir), 0.0), 2.4);
        gl_FragColor = vec4(glowColor, fresnel * 0.85);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  const atmosMesh = new THREE.Mesh(atmosGeo, atmosMat);
  atmosMesh.renderOrder = 2;
  group.add(atmosMesh);

  const shieldTex = createHexShieldTexture(stageConfig.palette.accent, maxAnisotropy);
  const shieldGeo = new THREE.SphereGeometry(2.5, 36, 36);
  const shieldMat = new THREE.MeshBasicMaterial({
    map: shieldTex,
    color: new THREE.Color(stageConfig.palette.accent),
    transparent: true,
    opacity: 0.08,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  const shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
  shieldMesh.renderOrder = 3;
  group.add(shieldMesh);

  const orbitalRingGroup = new THREE.Group();
  orbitalRingGroup.rotation.x = 0.35;
  orbitalRingGroup.rotation.z = -0.22;

  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.88,
    roughness: 0.22,
  });
  const ringTorus = new THREE.Mesh(new THREE.TorusGeometry(2.85, 0.028, 10, 96), ringMat);
  ringTorus.rotation.x = Math.PI / 2;
  orbitalRingGroup.add(ringTorus);

  const beaconMat = new THREE.MeshStandardMaterial({
    color: stageConfig.palette.accent,
    emissive: stageConfig.palette.accent,
    emissiveIntensity: 1.7,
    roughness: 0.2,
  });
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2;
    const node = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), beaconMat);
    node.position.set(Math.cos(angle) * 2.85, 0, Math.sin(angle) * 2.85);
    orbitalRingGroup.add(node);
  }
  group.add(orbitalRingGroup);

  const outerRingGroup = new THREE.Group();
  outerRingGroup.rotation.x = -0.26;
  outerRingGroup.rotation.z = 0.16;

  let bandRingTex: THREE.CanvasTexture | null = null;
  let bandRingMesh: THREE.Mesh | null = null;
  if (stageConfig.stage === 3) {
    bandRingTex = createPlanetaryRingTexture();
    const bandGeo = new THREE.RingGeometry(2.65, 3.85, 72);
    bandGeo.rotateX(Math.PI / 2);
    const bandMat = new THREE.MeshBasicMaterial({
      map: bandRingTex,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    bandRingMesh = new THREE.Mesh(bandGeo, bandMat);
    outerRingGroup.add(bandRingMesh);
  } else {
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: stageConfig.palette.atmosphere,
      transparent: true,
      opacity: 0.35,
    });
    const outerTorus = new THREE.Mesh(new THREE.TorusGeometry(3.15, 0.015, 8, 96), outerRingMat);
    outerTorus.rotation.x = Math.PI / 2;
    outerRingGroup.add(outerTorus);
    bandRingMesh = outerTorus;
  }
  group.add(outerRingGroup);

  const dispose = () => {
    planetGeo.dispose();
    planetMat.dispose();
    albedoMap.dispose();
    bumpMap.dispose();
    roughnessMap.dispose();
    emissiveMap.dispose();
    cloudGeo.dispose();
    cloudMat.dispose();
    cloudMap.dispose();
    atmosGeo.dispose();
    atmosMat.dispose();
    shieldGeo.dispose();
    shieldMat.dispose();
    shieldTex.dispose();
    ringTorus.geometry.dispose();
    ringMat.dispose();
    beaconMat.dispose();
    bandRingTex?.dispose();
    if (bandRingMesh) {
      bandRingMesh.geometry.dispose();
      (bandRingMesh.material as THREE.Material).dispose();
    }
  };

  return {
    group,
    planetMesh,
    cloudMesh,
    shieldMesh,
    shieldMat,
    orbitalRingGroup,
    outerRingGroup,
    dispose,
  };
}
