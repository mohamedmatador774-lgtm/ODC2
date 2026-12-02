import * as THREE from 'three';
import { CncDesignSpec } from '../../types';
import { createBeadBlastedMaps, createRadialCncMaps } from '../proceduralTextures';

export interface BuiltModelResult {
  group: THREE.Group;
  disposables: Array<THREE.BufferGeometry | THREE.Material | THREE.Texture>;
  callouts: {
    primaryEn: string;
    primaryAr: string;
    secondaryEn: string;
    secondaryAr: string;
  };
  hotspots: Array<{
    pos: [number, number, number];
    labelEn: string;
    labelAr: string;
  }>;
}

function buildCncMaterials(
  spec: CncDesignSpec,
  clippingPlanes?: THREE.Plane[]
): {
  primaryMat: THREE.MeshPhysicalMaterial;
  accentCollarMat: THREE.MeshPhysicalMaterial;
  boltMat: THREE.MeshPhysicalMaterial;
  textures: THREE.Texture[];
} {
  const isBead = spec.finish === 'bead-blasted';
  const maps = isBead ? createBeadBlastedMaps() : createRadialCncMaps();

  let baseColor = 0xbac4cf; // Al 6061-T6 machined billet contrast tone
  let metalness = 0.94;
  let roughness = 0.23;
  let clearcoat = 0.08;
  let clearcoatRoughness = 0.22;

  if (spec.material === 'Brass') {
    baseColor = 0xcfa44e;
    roughness = 0.21;
  } else if (spec.material === 'Steel 1045') {
    baseColor = 0x7e8791;
    roughness = 0.26;
  } else if (spec.material === 'Stainless 304') {
    baseColor = 0xbec7d0;
    roughness = 0.17;
    clearcoat = 0.14;
  }

  if (spec.finish === 'bead-blasted') {
    roughness = Math.min(0.46, roughness + 0.16);
    metalness = 0.88;
    clearcoat = 0.04;
  } else if (spec.finish === 'anodized-black') {
    baseColor = 0x191b1f;
    metalness = 0.84;
    roughness = 0.26;
    clearcoat = 0.62;
    clearcoatRoughness = 0.18;
  } else if (spec.finish === 'anodized-burgundy') {
    baseColor = 0x5c0a22;
    metalness = 0.86;
    roughness = 0.22;
    clearcoat = 0.68;
    clearcoatRoughness = 0.16;
  }

  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: baseColor,
    metalness,
    roughness,
    normalMap: maps.normalMap,
    normalScale: new THREE.Vector2(isBead ? 0.22 : 0.34, isBead ? 0.22 : 0.34),
    roughnessMap: maps.roughnessMap,
    clearcoat,
    clearcoatRoughness,
    envMapIntensity: 1.25,
    clippingPlanes,
    clipShadows: true,
  });

  // Signature anodized accent collar (#7A0F2E deep burgundy unless primary is already burgundy)
  const collarIsBurgundy = spec.finish !== 'anodized-burgundy';
  const accentCollarMat = new THREE.MeshPhysicalMaterial({
    color: collarIsBurgundy ? 0x5e0a23 : 0xbac4cf,
    metalness: 0.9,
    roughness: 0.2,
    normalMap: maps.normalMap,
    normalScale: new THREE.Vector2(0.18, 0.18),
    clearcoat: 0.66,
    clearcoatRoughness: 0.15,
    envMapIntensity: 1.3,
    clippingPlanes,
    clipShadows: true,
  });

  const boltMat = new THREE.MeshPhysicalMaterial({
    color: 0xbec5cd,
    metalness: 0.94,
    roughness: 0.2,
    clearcoat: 0.2,
    envMapIntensity: 1.3,
    clippingPlanes,
    clipShadows: true,
  });

  return {
    primaryMat,
    accentCollarMat,
    boltMat,
    textures: [maps.normalMap, maps.roughnessMap],
  };
}

/** Creates a detailed stainless hex-socket cap screw (SHCS). */
function createHexSocketBolt(
  boltMat: THREE.Material,
  disposables: Array<THREE.BufferGeometry | THREE.Material | THREE.Texture>
): THREE.Group {
  const g = new THREE.Group();
  // Knurled cylindrical cap head with top chamfer via LatheGeometry
  const pts = [
    new THREE.Vector2(0.045, 0.09),
    new THREE.Vector2(0.095, 0.09),
    new THREE.Vector2(0.105, 0.078),
    new THREE.Vector2(0.105, 0.0),
    new THREE.Vector2(0.062, 0.0),
    new THREE.Vector2(0.062, -0.14),
    new THREE.Vector2(0.0, -0.14),
  ];
  const headGeo = new THREE.LatheGeometry(pts, 28);
  const head = new THREE.Mesh(headGeo, boltMat);

  // Dark recessed hex socket cavity
  const hexGeo = new THREE.CylinderGeometry(0.048, 0.048, 0.045, 6);
  const hexDarkMat = new THREE.MeshStandardMaterial({
    color: 0x26292e,
    metalness: 0.85,
    roughness: 0.45,
    clippingPlanes: (boltMat as THREE.MeshPhysicalMaterial).clippingPlanes || undefined,
  });
  const hexSocket = new THREE.Mesh(hexGeo, hexDarkMat);
  hexSocket.position.y = 0.072;

  disposables.push(headGeo, hexGeo, hexDarkMat);
  g.add(head, hexSocket);
  return g;
}

/** Assigns planar/cylindrical UVs to extruded shapes so procedural radial/bead maps tile cleanly. */
function normalizeBoxUvs(geo: THREE.BufferGeometry, scale = 0.38) {
  geo.computeBoundingBox();
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ny = Math.abs(norm.getY(i));
    if (ny > 0.6) {
      uvs[i * 2] = x * scale + 0.5;
      uvs[i * 2 + 1] = z * scale + 0.5;
    } else {
      uvs[i * 2] = (x + z) * scale + 0.5;
      uvs[i * 2 + 1] = y * scale + 0.5;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

export function buildCncAssembly(
  spec: CncDesignSpec,
  clippingPlanes?: THREE.Plane[]
): BuiltModelResult {
  const group = new THREE.Group();
  const disposables: Array<THREE.BufferGeometry | THREE.Material | THREE.Texture> = [];
  const { primaryMat, accentCollarMat, boltMat, textures } = buildCncMaterials(spec, clippingPlanes);
  disposables.push(primaryMat, accentCollarMat, boltMat, ...textures);

  if (spec.preset === 'flange') {
    // HERO FLAGSHIP: Multi-tiered 5-Axis Billet Aerospace Hub & Impeller Assembly
    const lobes = 6;
    const outerShape = new THREE.Shape();
    const steps = 144;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      // Scalloped 6-lobe harmonic outer contour (machined billet flange)
      const r = 1.24 + 0.14 * Math.cos(lobes * a);
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) outerShape.moveTo(x, y);
      else outerShape.lineTo(x, y);
    }

    // Central precision shaft through-bore
    const centerBore = new THREE.Path();
    centerBore.absarc(0, 0, 0.38, 0, Math.PI * 2, true);
    outerShape.holes.push(centerBore);

    // 6 bolt through-holes on lobes
    const boltRadius = 1.1;
    for (let i = 0; i < lobes; i++) {
      const a = (i * Math.PI * 2) / lobes;
      const hole = new THREE.Path();
      hole.absarc(Math.cos(a) * boltRadius, Math.sin(a) * boltRadius, 0.085, 0, Math.PI * 2, true);
      outerShape.holes.push(hole);
    }

    // 6 kidney/triangular weight-reduction pockets between bolt lobes
    for (let i = 0; i < lobes; i++) {
      const a = ((i + 0.5) * Math.PI * 2) / lobes;
      const pocket = new THREE.Path();
      pocket.absarc(Math.cos(a) * 0.88, Math.sin(a) * 0.88, 0.135, 0, Math.PI * 2, true);
      outerShape.holes.push(pocket);
    }

    const baseGeo = new THREE.ExtrudeGeometry(outerShape, {
      depth: 0.28,
      bevelEnabled: true,
      bevelThickness: 0.038,
      bevelSize: 0.038,
      bevelSegments: 3,
      curveSegments: 32,
    });
    baseGeo.rotateX(-Math.PI / 2);
    normalizeBoxUvs(baseGeo);
    const baseMesh = new THREE.Mesh(baseGeo, primaryMat);
    disposables.push(baseGeo);
    group.add(baseMesh);

    // Tier 2: Stepped precision bearing shroud & recessed impeller bowl (Lathe profile with crisp 45° chamfers)
    const hubPts = [
      new THREE.Vector2(0.38, 0.0),
      new THREE.Vector2(0.76, 0.0),
      new THREE.Vector2(0.76, 0.44),
      new THREE.Vector2(0.72, 0.48),
      new THREE.Vector2(0.64, 0.48),
      new THREE.Vector2(0.64, 0.34),
      new THREE.Vector2(0.48, 0.34),
      new THREE.Vector2(0.48, 0.68),
      new THREE.Vector2(0.44, 0.72),
      new THREE.Vector2(0.38, 0.72),
    ];
    const hubGeo = new THREE.LatheGeometry(hubPts, 64);
    const hubMesh = new THREE.Mesh(hubGeo, primaryMat);
    disposables.push(hubGeo);
    group.add(hubMesh);

    // 10 Swept 5-Axis Machined Impeller Vanes inside the shroud
    const vaneShape = new THREE.Shape();
    vaneShape.moveTo(0.45, -0.024);
    vaneShape.quadraticCurveTo(0.58, 0.06, 0.71, 0.015);
    vaneShape.lineTo(0.71, 0.052);
    vaneShape.quadraticCurveTo(0.57, 0.10, 0.45, 0.018);
    vaneShape.closePath();

    const vaneGeo = new THREE.ExtrudeGeometry(vaneShape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 2,
    });
    vaneGeo.rotateX(-Math.PI / 2);
    normalizeBoxUvs(vaneGeo, 0.6);
    disposables.push(vaneGeo);

    for (let i = 0; i < 10; i++) {
      const vane = new THREE.Mesh(vaneGeo, primaryMat);
      vane.position.y = 0.33;
      vane.rotation.y = (i * Math.PI * 2) / 10;
      group.add(vane);
    }

    // Tier 3: Anodized Burgundy (#7A0F2E) Spanner Locking Collar with 45° bevels
    const collarPts = [
      new THREE.Vector2(0.39, 0.68),
      new THREE.Vector2(0.56, 0.68),
      new THREE.Vector2(0.59, 0.71),
      new THREE.Vector2(0.59, 0.84),
      new THREE.Vector2(0.55, 0.88),
      new THREE.Vector2(0.41, 0.88),
      new THREE.Vector2(0.39, 0.85),
    ];
    const collarGeo = new THREE.LatheGeometry(collarPts, 64);
    const collarMesh = new THREE.Mesh(collarGeo, accentCollarMat);
    disposables.push(collarGeo);
    group.add(collarMesh);

    // 6 Counterbore machined boss rings + seated stainless hex-socket bolts
    const bossRingGeo = new THREE.CylinderGeometry(0.155, 0.17, 0.06, 28);
    disposables.push(bossRingGeo);
    for (let i = 0; i < lobes; i++) {
      const a = (i * Math.PI * 2) / lobes;
      const bx = Math.cos(a) * boltRadius;
      const bz = Math.sin(a) * boltRadius;

      const boss = new THREE.Mesh(bossRingGeo, primaryMat);
      boss.position.set(bx, 0.33, bz);
      group.add(boss);

      const bolt = createHexSocketBolt(boltMat, disposables);
      bolt.position.set(bx, 0.36, bz);
      group.add(bolt);
    }

    // Center group vertically around origin
    group.position.y = -0.36;

    return {
      group,
      disposables,
      callouts: {
        primaryEn: `Ø120.0 × 45.0 mm · ${spec.material} · ±0.005 mm`,
        primaryAr: `Ø120.0 × 45.0 mm · ${spec.material} · دقة ±0.005 مم`,
        secondaryEn: `5-Axis Impeller Hub · ${spec.finish}`,
        secondaryAr: `صرة إمبلر خماسية المحاور · ${spec.finish}`,
      },
      hotspots: [
        {
          pos: [0.46, 0.44, 0.25],
          labelEn: 'H7 Bearing Journal (±0.005 mm)',
          labelAr: 'مقعد رولمان بلي دقيق H7 (±0.005 مم)',
        },
        {
          pos: [-0.95, -0.02, 0.55],
          labelAr: 'شطف حواف 45° وتخويش مسامير M6',
          labelEn: '45° Chamfer & 6× M6 Counterbore',
        },
      ],
    };
  }

  if (spec.preset === 'bracket') {
    // Precision CNC L-Axis Servo Mount with Twin Gussets & Chamfers
    const baseShape = new THREE.Shape();
    baseShape.moveTo(-1.1, -0.75);
    baseShape.lineTo(1.1, -0.75);
    baseShape.lineTo(1.1, 0.75);
    baseShape.lineTo(-1.1, 0.75);
    baseShape.closePath();

    for (const [hx, hy] of [
      [-0.82, -0.48],
      [0.82, -0.48],
      [-0.82, 0.48],
      [0.82, 0.48],
    ]) {
      const h = new THREE.Path();
      h.absarc(hx, hy, 0.1, 0, Math.PI * 2, true);
      baseShape.holes.push(h);
    }

    const plateGeo = new THREE.ExtrudeGeometry(baseShape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 2,
    });
    plateGeo.rotateX(-Math.PI / 2);
    normalizeBoxUvs(plateGeo);
    const basePlate = new THREE.Mesh(plateGeo, primaryMat);

    const wallShape = new THREE.Shape();
    wallShape.moveTo(-0.75, 0);
    wallShape.lineTo(0.75, 0);
    wallShape.lineTo(0.68, 1.18);
    wallShape.absarc(0, 1.18, 0.68, 0, Math.PI, false);
    wallShape.closePath();

    const servoBore = new THREE.Path();
    servoBore.absarc(0, 1.12, 0.36, 0, Math.PI * 2, true);
    wallShape.holes.push(servoBore);

    const wallGeo = new THREE.ExtrudeGeometry(wallShape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 2,
    });
    wallGeo.rotateY(Math.PI / 2);
    normalizeBoxUvs(wallGeo);
    const uprightWall = new THREE.Mesh(wallGeo, primaryMat);
    uprightWall.position.set(-0.78, 0.2, 0);

    // Anodized bearing sleeve inside servo bore
    const sleeveGeo = new THREE.CylinderGeometry(0.39, 0.39, 0.32, 48, 1, true);
    sleeveGeo.rotateZ(Math.PI / 2);
    const ringGeo = new THREE.TorusGeometry(0.39, 0.035, 18, 48);
    ringGeo.rotateY(Math.PI / 2);
    const ring1 = new THREE.Mesh(ringGeo, accentCollarMat);
    ring1.position.set(-0.5, 1.32, 0);

    // Side stiffening ribs
    const ribShape = new THREE.Shape();
    ribShape.moveTo(-0.54, 0.22);
    ribShape.lineTo(0.55, 0.22);
    ribShape.lineTo(-0.54, 1.15);
    ribShape.closePath();
    const ribGeo = new THREE.ExtrudeGeometry(ribShape, {
      depth: 0.12,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    normalizeBoxUvs(ribGeo);
    const ribA = new THREE.Mesh(ribGeo, primaryMat);
    ribA.position.z = -0.56;
    const ribB = new THREE.Mesh(ribGeo, primaryMat);
    ribB.position.z = 0.44;

    for (const [bx, bz] of [
      [0.82, -0.48],
      [0.82, 0.48],
    ]) {
      const bolt = createHexSocketBolt(boltMat, disposables);
      bolt.position.set(bx, 0.26, bz);
      group.add(bolt);
    }

    disposables.push(plateGeo, wallGeo, sleeveGeo, ringGeo, ribGeo);
    group.add(basePlate, uprightWall, ring1, ribA, ribB);
    group.position.y = -0.62;

    return {
      group,
      disposables,
      callouts: {
        primaryEn: `95.0 × 68.0 × 74.0 mm · ${spec.material}`,
        primaryAr: `95.0 × 68.0 × 74.0 mm · ${spec.material}`,
        secondaryEn: `Billet Servo Bracket · ${spec.finish}`,
        secondaryAr: `حامل محرك CNC · ${spec.finish}`,
      },
      hotspots: [
        { pos: [-0.5, 0.7, 0], labelEn: 'Ø32mm H7 Servo Bore', labelAr: 'تجويف محرك Ø32 مم بدقة H7' },
        { pos: [0.1, -0.1, 0.5], labelEn: 'Dual Stiffening Gussets', labelAr: 'أعصاب تقوية مزدوجة' },
      ],
    };
  }

  if (spec.preset === 'plate') {
    // Precision Optical / Manifold Tooling Plate with Pocket & O-Ring Seal
    const plateShape = new THREE.Shape();
    const w = 1.32;
    const d = 0.96;
    const r = 0.18;
    plateShape.moveTo(-w + r, -d);
    plateShape.lineTo(w - r, -d);
    plateShape.quadraticCurveTo(w, -d, w, -d + r);
    plateShape.lineTo(w, d - r);
    plateShape.quadraticCurveTo(w, d, w - r, d);
    plateShape.lineTo(-w + r, d);
    plateShape.quadraticCurveTo(-w, d, -w, d - r);
    plateShape.lineTo(-w, -d + r);
    plateShape.quadraticCurveTo(-w, -d, -w + r, -d);

    const centerPort = new THREE.Path();
    centerPort.absarc(0, 0, 0.36, 0, Math.PI * 2, true);
    plateShape.holes.push(centerPort);

    for (const gx of [-0.98, 0, 0.98]) {
      for (const gy of [-0.68, 0.68]) {
        const hole = new THREE.Path();
        hole.absarc(gx, gy, 0.085, 0, Math.PI * 2, true);
        plateShape.holes.push(hole);
      }
    }

    const geo = new THREE.ExtrudeGeometry(plateShape, {
      depth: 0.32,
      bevelEnabled: true,
      bevelThickness: 0.035,
      bevelSize: 0.035,
      bevelSegments: 3,
    });
    geo.rotateX(-Math.PI / 2);
    normalizeBoxUvs(geo);
    const mesh = new THREE.Mesh(geo, primaryMat);

    const sealGeo = new THREE.TorusGeometry(0.48, 0.035, 18, 56);
    sealGeo.rotateX(Math.PI / 2);
    const seal = new THREE.Mesh(sealGeo, accentCollarMat);
    seal.position.y = 0.36;

    for (const gx of [-0.98, 0.98]) {
      for (const gy of [-0.68, 0.68]) {
        const bolt = createHexSocketBolt(boltMat, disposables);
        bolt.position.set(gx, 0.36, gy);
        group.add(bolt);
      }
    }

    disposables.push(geo, sealGeo);
    group.add(mesh, seal);
    group.position.y = -0.18;

    return {
      group,
      disposables,
      callouts: {
        primaryEn: `140.0 × 100.0 × 18.0 mm · ${spec.material}`,
        primaryAr: `140.0 × 100.0 × 18.0 mm · ${spec.material}`,
        secondaryEn: `Precision Fixture Plate · ${spec.finish}`,
        secondaryAr: `لوح تثبيت هندسي · ${spec.finish}`,
      },
      hotspots: [
        { pos: [0.48, 0.18, 0], labelEn: 'O-Ring Face Seal Groove', labelAr: 'مجرى حلقة إحكام O-Ring' },
        { pos: [-0.98, 0.18, 0.68], labelEn: '6× Dowel & Bolt Pattern', labelAr: 'نمط ثقوب تثبيت متماثل' },
      ],
    };
  }

  // Preset: 'housing' — Finned CNC Sensor / Actuator Housing Block
  const boxShape = new THREE.Shape();
  const hs = 1.02;
  const hr = 0.22;
  boxShape.moveTo(-hs + hr, -hs);
  boxShape.lineTo(hs - hr, -hs);
  boxShape.quadraticCurveTo(hs, -hs, hs, -hs + hr);
  boxShape.lineTo(hs, hs - hr);
  boxShape.quadraticCurveTo(hs, hs, hs - hr, hs);
  boxShape.lineTo(-hs + hr, hs);
  boxShape.quadraticCurveTo(-hs, hs, -hs, hs - hr);
  boxShape.lineTo(-hs, -hs + hr);
  boxShape.quadraticCurveTo(-hs, -hs, -hs + hr, -hs);

  const cavity = new THREE.Path();
  cavity.absarc(0, 0, 0.56, 0, Math.PI * 2, true);
  boxShape.holes.push(cavity);

  const bodyGeo = new THREE.ExtrudeGeometry(boxShape, {
    depth: 0.68,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 3,
  });
  bodyGeo.rotateX(-Math.PI / 2);
  normalizeBoxUvs(bodyGeo);
  const body = new THREE.Mesh(bodyGeo, primaryMat);

  const floorGeo = new THREE.CylinderGeometry(0.58, 0.58, 0.14, 48);
  const floorDisk = new THREE.Mesh(floorGeo, primaryMat);
  floorDisk.position.y = 0.08;

  const bezelGeo = new THREE.TorusGeometry(0.62, 0.045, 20, 56);
  bezelGeo.rotateX(Math.PI / 2);
  const bezel = new THREE.Mesh(bezelGeo, accentCollarMat);
  bezel.position.y = 0.72;

  for (const [cx, cz] of [
    [-0.76, -0.76],
    [0.76, -0.76],
    [0.76, 0.76],
    [-0.76, 0.76],
  ]) {
    const bolt = createHexSocketBolt(boltMat, disposables);
    bolt.position.set(cx, 0.73, cz);
    group.add(bolt);
  }

  disposables.push(bodyGeo, floorGeo, bezelGeo);
  group.add(body, floorDisk, bezel);
  group.position.y = -0.36;

  return {
    group,
    disposables,
    callouts: {
      primaryEn: `110.0 × 110.0 × 42.0 mm · ${spec.material}`,
      primaryAr: `110.0 × 110.0 × 42.0 mm · ${spec.material}`,
      secondaryEn: `Billet Actuator Housing · ${spec.finish}`,
      secondaryAr: `غلاف مشغل آلي · ${spec.finish}`,
    },
    hotspots: [
      { pos: [0, 0.36, 0.62], labelEn: 'R3.0mm Pocket Relief', labelAr: 'نصف قطر داخلي R3.0 مم' },
      { pos: [0.76, 0.37, 0.76], labelEn: '4× M5 Blind Tapped Bosses', labelAr: '٤ ثقوب قلاووظ M5' },
    ],
  };
}
