import * as THREE from 'three';
import { Print3dDesignSpec } from '../../types';
import { createFdmLayerMaps } from '../proceduralTextures';
import { BuiltModelResult } from './cncGeometry';

function assignPlanarLayerUvs(geo: THREE.BufferGeometry, scale = 0.55) {
  const pos = geo.attributes.position;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Map V strictly along world Y so horizontal FDM layer lines wrap accurately!
    uvs[i * 2] = (x + z) * scale + 0.5;
    uvs[i * 2 + 1] = y * scale + 0.5;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

export function buildPrint3dAssembly(
  spec: Print3dDesignSpec,
  clippingPlanes?: THREE.Plane[]
): BuiltModelResult {
  const group = new THREE.Group();
  const disposables: Array<THREE.BufferGeometry | THREE.Material | THREE.Texture> = [];

  const isPaCf = spec.material === 'Nylon PA-CF';
  const isResin = spec.material === 'Resin';
  const layerMaps = createFdmLayerMaps(isPaCf);
  disposables.push(layerMaps.normalMap, layerMaps.roughnessMap);

  const colorObj = new THREE.Color(spec.color);
  // Keep Nylon PA-CF rich dark carbon charcoal (#22252A) with crisp micro-speckle highlights
  if (isPaCf && colorObj.getHSL({ h: 0, s: 0, l: 0 }).l < 0.2) {
    colorObj.setHex(0x22252a);
  }

  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: colorObj,
    metalness: isPaCf ? 0.16 : 0.04,
    roughness: isResin ? 0.22 : isPaCf ? 0.56 : 0.42,
    normalMap: isResin ? undefined : layerMaps.normalMap,
    normalScale: new THREE.Vector2(isPaCf ? 0.48 : 0.35, isPaCf ? 0.48 : 0.35),
    roughnessMap: isResin ? undefined : layerMaps.roughnessMap,
    clearcoat: isResin ? 0.48 : spec.material === 'PLA' || spec.material === 'PETG' ? 0.22 : 0.08,
    clearcoatRoughness: isResin ? 0.16 : 0.38,
    sheen: isPaCf ? 0.32 : 0.1,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(0x909aa8),
    transmission: isResin ? 0.14 : 0,
    thickness: isResin ? 0.6 : 0,
    envMapIntensity: isPaCf ? 1.15 : 1.05,
    clippingPlanes,
    clipShadows: true,
  });

  const brassInsertMat = new THREE.MeshPhysicalMaterial({
    color: 0xd8aa4c,
    metalness: 0.9,
    roughness: 0.24,
    envMapIntensity: 1.3,
    clippingPlanes,
    clipShadows: true,
  });

  disposables.push(primaryMat, brassInsertMat);

  if (spec.preset === 'bracket') {
    // HERO FLAGSHIP: Topology-Inspired Ribbed / Gusseted Engineering Clevis Bracket with Brass Inserts
    const baseShape = new THREE.Shape();
    baseShape.moveTo(-1.25, -0.68);
    baseShape.lineTo(1.15, -0.58);
    baseShape.quadraticCurveTo(1.32, -0.56, 1.32, -0.38);
    baseShape.lineTo(1.32, 0.38);
    baseShape.quadraticCurveTo(1.32, 0.56, 1.15, 0.58);
    baseShape.lineTo(-1.25, 0.68);
    baseShape.quadraticCurveTo(-1.42, 0.68, -1.42, 0.48);
    baseShape.lineTo(-1.42, -0.48);
    baseShape.quadraticCurveTo(-1.42, -0.68, -1.25, -0.68);

    // Central weight-reduction oval pocket in base
    const centerPocket = new THREE.Path();
    centerPocket.absellipse(-0.08, 0, 0.42, 0.22, 0, Math.PI * 2, true, 0);
    baseShape.holes.push(centerPocket);

    const mountCoords: Array<[number, number]> = [
      [-1.12, -0.42],
      [-1.12, 0.42],
      [0.98, -0.36],
      [0.98, 0.36],
    ];
    for (const [mx, mz] of mountCoords) {
      const hole = new THREE.Path();
      hole.absarc(mx, mz, 0.095, 0, Math.PI * 2, true);
      baseShape.holes.push(hole);
    }

    const baseGeo = new THREE.ExtrudeGeometry(baseShape, {
      depth: 0.2,
      bevelEnabled: true,
      bevelThickness: 0.028,
      bevelSize: 0.028,
      bevelSegments: 2,
    });
    baseGeo.rotateX(-Math.PI / 2);
    assignPlanarLayerUvs(baseGeo);
    const baseMesh = new THREE.Mesh(baseGeo, primaryMat);
    disposables.push(baseGeo);
    group.add(baseMesh);

    // Twin Swept Topology Gusset Ribs with Triangular Truss Cutouts
    const gussetShape = new THREE.Shape();
    gussetShape.moveTo(-1.28, 0.18);
    gussetShape.lineTo(0.95, 0.18);
    gussetShape.quadraticCurveTo(0.22, 0.32, -0.52, 1.16);
    gussetShape.absarc(-0.88, 1.06, 0.38, 0.22, Math.PI * 0.92, false);
    gussetShape.lineTo(-1.28, 0.18);

    // Pivot shaft bore through clevis ears
    const pivotHole = new THREE.Path();
    pivotHole.absarc(-0.88, 1.06, 0.17, 0, Math.PI * 2, true);
    gussetShape.holes.push(pivotHole);

    // Topology triangular truss pocket inside each gusset web
    const trussHole = new THREE.Path();
    trussHole.moveTo(-0.78, 0.34);
    trussHole.lineTo(0.12, 0.34);
    trussHole.quadraticCurveTo(-0.36, 0.56, -0.68, 0.78);
    trussHole.closePath();
    gussetShape.holes.push(trussHole);

    const gussetGeo = new THREE.ExtrudeGeometry(gussetShape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.025,
      bevelSegments: 2,
    });
    assignPlanarLayerUvs(gussetGeo);
    disposables.push(gussetGeo);

    for (const zPos of [-0.42, 0.26]) {
      const ear = new THREE.Mesh(gussetGeo, primaryMat);
      ear.position.z = zPos;
      group.add(ear);
    }

    // Raised cylindrical clevis bosses & cross-brace rib
    const bossGeo = new THREE.CylinderGeometry(0.28, 0.3, 0.22, 36);
    bossGeo.rotateX(Math.PI / 2);
    assignPlanarLayerUvs(bossGeo);
    const bossLeft = new THREE.Mesh(bossGeo, primaryMat);
    bossLeft.position.set(-0.88, 1.06, -0.34);
    const bossRight = new THREE.Mesh(bossGeo, primaryMat);
    bossRight.position.set(-0.88, 1.06, 0.34);

    const braceGeo = new THREE.BoxGeometry(0.22, 0.42, 0.56);
    assignPlanarLayerUvs(braceGeo);
    const crossBrace = new THREE.Mesh(braceGeo, primaryMat);
    crossBrace.position.set(-1.18, 0.48, 0);

    disposables.push(bossGeo, braceGeo);
    group.add(bossLeft, bossRight, crossBrace);

    // 4 Knurled Brass M4 Heat-Set Threaded Inserts in mounting bosses
    const insertRingGeo = new THREE.TorusGeometry(0.098, 0.026, 14, 28);
    insertRingGeo.rotateX(Math.PI / 2);
    disposables.push(insertRingGeo);
    for (const [mx, mz] of mountCoords) {
      const insert = new THREE.Mesh(insertRingGeo, brassInsertMat);
      insert.position.set(mx, 0.23, mz);
      group.add(insert);
    }

    group.position.y = -0.52;

    return {
      group,
      disposables,
      callouts: {
        primaryEn: `145.2 × 68.0 × 62.0 mm · ${spec.material}`,
        primaryAr: `145.2 × 68.0 × 62.0 mm · ${spec.material}`,
        secondaryEn: '0.12 mm Layer · 4× M4 Brass Inserts',
        secondaryAr: 'طبقة 0.12 مم · ٤ جلب نحاس حرارية M4',
      },
      hotspots: [
        { pos: [-0.88, 0.54, 0.38], labelEn: 'Dual Clevis Load Boss', labelAr: 'محور ارتكاز مزدوج مقوى' },
        { pos: [0.98, -0.28, 0.36], labelEn: 'Heat-Set Brass Insert M4', labelAr: 'جلبة نحاس حرارية M4' },
      ],
    };
  }

  if (spec.preset === 'gear') {
    // Spoked Involute-Style Planetary Spur Gear with Brass Keyed Hub
    const teeth = 18;
    const gearShape = new THREE.Shape();
    const outerR = 1.22;
    const rootR = 1.02;
    for (let i = 0; i < teeth; i++) {
      const a0 = (i / teeth) * Math.PI * 2;
      const step = (Math.PI * 2) / teeth;
      const pts: Array<[number, number]> = [
        [Math.cos(a0) * rootR, Math.sin(a0) * rootR],
        [Math.cos(a0 + step * 0.18) * outerR, Math.sin(a0 + step * 0.18) * outerR],
        [Math.cos(a0 + step * 0.48) * outerR, Math.sin(a0 + step * 0.48) * outerR],
        [Math.cos(a0 + step * 0.66) * rootR, Math.sin(a0 + step * 0.66) * rootR],
      ];
      pts.forEach(([px, py], idx) => {
        if (i === 0 && idx === 0) gearShape.moveTo(px, py);
        else gearShape.lineTo(px, py);
      });
    }
    gearShape.closePath();

    const shaftHole = new THREE.Path();
    shaftHole.absarc(0, 0, 0.24, 0, Math.PI * 2, true);
    gearShape.holes.push(shaftHole);

    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6;
      const spokeHole = new THREE.Path();
      spokeHole.absarc(Math.cos(a) * 0.64, Math.sin(a) * 0.64, 0.17, 0, Math.PI * 2, true);
      gearShape.holes.push(spokeHole);
    }

    const gearGeo = new THREE.ExtrudeGeometry(gearShape, {
      depth: 0.36,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.025,
      bevelSegments: 2,
    });
    gearGeo.rotateX(-Math.PI / 2);
    assignPlanarLayerUvs(gearGeo);
    const gearMesh = new THREE.Mesh(gearGeo, primaryMat);

    const bushingGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.46, 36, 1, true);
    const bushing = new THREE.Mesh(bushingGeo, brassInsertMat);
    bushing.position.y = 0.18;

    disposables.push(gearGeo, bushingGeo);
    group.add(gearMesh, bushing);
    group.position.y = -0.18;

    return {
      group,
      disposables,
      callouts: {
        primaryEn: `Ø98.0 × 18.0 mm · Module 2.5 · ${spec.material}`,
        primaryAr: `Ø98.0 × 18.0 mm · موديول 2.5 · ${spec.material}`,
        secondaryEn: '18-Tooth Spur Gear · 4 Perimeters',
        secondaryAr: 'ترس ١٨ سن · ٤ جدران محيطية',
      },
      hotspots: [],
    };
  }

  if (spec.preset === 'enclosure') {
    // Vented IoT Electronics Enclosure with PCB Bosses & Snap Lip
    const outer = new THREE.Shape();
    const w = 1.18;
    const d = 0.84;
    const r = 0.18;
    outer.moveTo(-w + r, -d);
    outer.lineTo(w - r, -d);
    outer.quadraticCurveTo(w, -d, w, -d + r);
    outer.lineTo(w, d - r);
    outer.quadraticCurveTo(w, d, w - r, d);
    outer.lineTo(-w + r, d);
    outer.quadraticCurveTo(-w, d, -w, d - r);
    outer.lineTo(-w, -d + r);
    outer.quadraticCurveTo(-w, -d, -w + r, -d);

    const inner = new THREE.Path();
    const iw = w - 0.14;
    const id = d - 0.14;
    const ir = 0.1;
    inner.moveTo(-iw + ir, -id);
    inner.lineTo(iw - ir, -id);
    inner.quadraticCurveTo(iw, -id, iw, -id + ir);
    inner.lineTo(iw, id - ir);
    inner.quadraticCurveTo(iw, id, iw - ir, id);
    inner.lineTo(-iw + ir, id);
    inner.quadraticCurveTo(-iw, id, -iw, id - ir);
    inner.lineTo(-iw, -id + ir);
    inner.quadraticCurveTo(-iw, -id, -iw + ir, -id);
    outer.holes.push(inner);

    const wallsGeo = new THREE.ExtrudeGeometry(outer, {
      depth: 0.62,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    wallsGeo.rotateX(-Math.PI / 2);
    assignPlanarLayerUvs(wallsGeo);
    const walls = new THREE.Mesh(wallsGeo, primaryMat);

    const floorGeo = new THREE.BoxGeometry(w * 1.92, 0.1, d * 1.92);
    assignPlanarLayerUvs(floorGeo);
    const floor = new THREE.Mesh(floorGeo, primaryMat);
    floor.position.y = 0.05;

    const standoffGeo = new THREE.CylinderGeometry(0.09, 0.11, 0.34, 20);
    const insertGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.36, 16);
    disposables.push(wallsGeo, floorGeo, standoffGeo, insertGeo);

    for (const [sx, sz] of [
      [-0.86, -0.54],
      [0.86, -0.54],
      [0.86, 0.54],
      [-0.86, 0.54],
    ]) {
      const post = new THREE.Mesh(standoffGeo, primaryMat);
      post.position.set(sx, 0.22, sz);
      const ins = new THREE.Mesh(insertGeo, brassInsertMat);
      ins.position.set(sx, 0.23, sz);
      group.add(post, ins);
    }

    group.add(walls, floor);
    group.position.y = -0.32;

    return {
      group,
      disposables,
      callouts: {
        primaryEn: `120.0 × 85.0 × 36.0 mm · ${spec.material}`,
        primaryAr: `120.0 × 85.0 × 36.0 mm · ${spec.material}`,
        secondaryEn: 'IoT Snap-Fit Enclosure · M3 Standoffs',
        secondaryAr: 'علبة أجهزة ذكية · قواعد تثبيت M3',
      },
      hotspots: [],
    };
  }

  if (spec.preset === 'vase') {
    // Parametric Spiral-Fluted Architectural Vessel
    const radialSegs = 96;
    const heightSegs = 64;
    const geo = new THREE.CylinderGeometry(0.65, 0.55, 1.95, radialSegs, heightSegs, false);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);
      if (r > 0.05) {
        const yNorm = (y + 0.975) / 1.95; // 0..1
        const angle = Math.atan2(z, x);
        const contour = 0.72 + 0.32 * Math.sin(yNorm * Math.PI * 0.92) - 0.16 * Math.sin(yNorm * Math.PI * 2.1);
        const flute = 1 + 0.075 * Math.cos(angle * 14 + yNorm * 4.2);
        const nextR = 0.78 * contour * flute;
        pos.setX(i, Math.cos(angle) * nextR);
        pos.setZ(i, Math.sin(angle) * nextR);
      }
    }
    geo.computeVertexNormals();
    assignPlanarLayerUvs(geo);
    const mesh = new THREE.Mesh(geo, primaryMat);
    disposables.push(geo);
    group.add(mesh);

    return {
      group,
      disposables,
      callouts: {
        primaryEn: `Ø92.0 × 165.0 mm · Spiral Vase Mode · ${spec.material}`,
        primaryAr: `Ø92.0 × 165.0 mm · طباعة حلزونية · ${spec.material}`,
        secondaryEn: 'Seamless Contoured Wall · 0.8 mm Nozzle',
        secondaryAr: 'جدار انسيابي متصل · فوهة 0.8 مم',
      },
      hotspots: [],
    };
  }

  // Preset: 'phone-stand' — Ergonomic Cantilevered Desk Stand
  const profile = new THREE.Shape();
  profile.moveTo(-0.75, 0);
  profile.lineTo(0.75, 0);
  profile.quadraticCurveTo(0.84, 0, 0.84, 0.09);
  profile.lineTo(0.84, 0.16);
  profile.lineTo(-0.42, 0.16);
  profile.lineTo(0.28, 1.48);
  profile.quadraticCurveTo(0.32, 1.58, 0.2, 1.62);
  profile.lineTo(0.08, 1.62);
  profile.lineTo(-0.68, 0.24);
  profile.lineTo(-0.46, 0.42);
  profile.lineTo(-0.56, 0.52);
  profile.lineTo(-0.84, 0.18);
  profile.quadraticCurveTo(-0.88, 0, -0.75, 0);

  const standGeo = new THREE.ExtrudeGeometry(profile, {
    depth: 0.92,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  standGeo.translate(0, -0.8, -0.46);
  assignPlanarLayerUvs(standGeo);
  const standMesh = new THREE.Mesh(standGeo, primaryMat);
  disposables.push(standGeo);
  group.add(standMesh);

  return {
    group,
    disposables,
    callouts: {
      primaryEn: `88.0 × 76.0 × 118.0 mm · ${spec.material}`,
      primaryAr: `88.0 × 76.0 × 118.0 mm · ${spec.material}`,
      secondaryEn: 'Support-Free 62° Cantilever Stand',
      secondaryAr: 'حامل مكتبي بزاوية 62° بدون دعامات',
    },
    hotspots: [],
  };
}
