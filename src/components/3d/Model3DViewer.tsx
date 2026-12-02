import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  RotateCw,
  Layers,
  Grid3X3,
  Eye,
  Flame,
  Maximize2,
  Minimize2,
  AlertTriangle,
  Info,
  BoxSelect,
} from 'lucide-react';
import { ManufacturingCategory, DfmIssue } from '../../types';
import { useApp } from '../../context/AppContext';
import { platformApi } from '../../services/api';

interface Model3DViewerProps {
  category: ManufacturingCategory;
  projectId?: string;
  fileName?: string;
  hasRealFile?: boolean;
  issues?: DfmIssue[];
  onSelectIssue?: (issue: DfmIssue) => void;
  selectedIssueId?: string | null;
  height?: string;
  initialMode?: 'solid' | 'wireframe' | 'heatmap' | 'slicer';
  modelScalePercent?: number;
  onScaleChange?: (pct: number) => void;
}

export const Model3DViewer: React.FC<Model3DViewerProps> = ({
  category,
  projectId,
  fileName,
  hasRealFile = false,
  issues = [],
  onSelectIssue,
  selectedIssueId,
  height = '430px',
  initialMode = 'solid',
  modelScalePercent,
  onScaleChange,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const { t, language } = useApp();

  const [renderMode, setRenderMode] = useState<'solid' | 'wireframe' | 'heatmap' | 'slicer'>(initialMode);
  const [sliceProgress, setSliceProgress] = useState<number>(85);
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [showBounds, setShowBounds] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [activeHotspot, setActiveHotspot] = useState<DfmIssue | null>(null);
  const [loadedRealMesh, setLoadedRealMesh] = useState<boolean>(false);
  const [webglUnavailable, setWebglUnavailable] = useState<boolean>(false);
  const [internalScalePct, setInternalScalePct] = useState<number>(100);

  const effectiveScalePct = modelScalePercent ?? internalScalePct;
  const setScalePct = (nextPct: number) => {
    const clamped = Math.max(50, Math.min(200, Math.round(nextPct)));
    setInternalScalePct(clamped);
    onScaleChange?.(clamped);
  };

  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const modelGroupRef = useRef<THREE.Group | null>(null);
  const modelCenterRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 0, 0));
  const clippingPlaneRef = useRef<THREE.Plane | null>(null);
  const boxHelperRef = useRef<THREE.BoxHelper | null>(null);
  const resizeHandlerRef = useRef<(() => void) | null>(null);
  const baseScaleRef = useRef<number>(1);
  const scaleRef = useRef<number>(effectiveScalePct / 100);
  const floorYRef = useRef<number>(-1.1);
  const isUserOrbitingRef = useRef<boolean>(false);
  const cameraTweenRef = useRef<{
    startPos: THREE.Vector3;
    endPos: THREE.Vector3;
    startTarget: THREE.Vector3;
    endTarget: THREE.Vector3;
    startTime: number;
    durationMs: number;
  } | null>(null);
  const autoRotateRef = useRef<boolean>(autoRotate);
  const isVisibleRef = useRef<boolean>(true);

  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isFullscreen]);

  useEffect(() => {
    const sync = () => resizeHandlerRef.current?.();
    const raf1 = requestAnimationFrame(() => {
      sync();
      requestAnimationFrame(sync);
    });
    return () => cancelAnimationFrame(raf1);
  }, [isFullscreen]);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setAutoRotate(false);
    }
  }, []);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  useEffect(() => {
    setRenderMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    setLoadedRealMesh(false);

    while (container.firstChild) {
      container.removeChild(container.firstChild);
    }

    const width = container.clientWidth || 600;
    const heightPx = container.clientHeight || 430;

    // 1. Studio Scene & Tone-Mapped Renderer with Graceful WebGL Fallback
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xFAF7F2);

    const camera = new THREE.PerspectiveCamera(38, width / heightPx, 0.1, 100);
    camera.position.set(3.1, 2.1, 3.4);
    camera.lookAt(0, -0.35, 0);
    cameraRef.current = camera;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, heightPx, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.localClippingEnabled = true;
    container.appendChild(renderer.domElement);

    // Full 360° OrbitControls (unlocks underside inspection down to Math.PI - 0.04)
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 2.0;
    controls.maxDistance = 10.0;
    controls.minPolarAngle = 0.04;
    controls.maxPolarAngle = Math.PI - 0.04;
    controls.autoRotate = autoRotateRef.current;
    controls.autoRotateSpeed = 1.6;
    controls.target.set(0, -0.35, 0);
    controls.update();
    controlsRef.current = controls;

    // 2. Studio IBL Environment Reflections (gives realistic aluminum/resin/carbon luster)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();

    // 3. Key, Fill & Underside Bounce Studio Lighting
    const ambient = new THREE.AmbientLight(0xffffff, 0.55);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.8);
    keyLight.position.set(4.5, 8.5, 5.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xF5EFE6, 0.85);
    fillLight.position.set(-5, 3, -3);
    scene.add(fillLight);

    const underFillLight = new THREE.DirectionalLight(0xFAF7F2, 0.7);
    underFillLight.position.set(-2, -6, 2.5);
    scene.add(underFillLight);

    // 4. Precision CAD Build Plate Pedestal + Soft Ground Shadow
    const floorY = -1.1;
    const shadowFloor = new THREE.Mesh(
      new THREE.CircleGeometry(3.2, 64),
      new THREE.ShadowMaterial({ opacity: 0.14 })
    );
    shadowFloor.rotation.x = -Math.PI / 2;
    shadowFloor.position.y = floorY + 0.002;
    shadowFloor.receiveShadow = true;
    scene.add(shadowFloor);

    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(2.38, 2.41, 72),
      new THREE.MeshBasicMaterial({ color: 0xC8C6C2, side: THREE.DoubleSide })
    );
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = floorY + 0.004;
    scene.add(outerRing);

    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(1.48, 1.5, 64),
      new THREE.MeshBasicMaterial({ color: 0xE5E2DD, side: THREE.DoubleSide })
    );
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = floorY + 0.003;
    scene.add(innerRing);

    const grid = new THREE.GridHelper(6.4, 20, 0xD7D4CE, 0xEAE7E1);
    grid.position.y = floorY;
    scene.add(grid);

    const syncFloorVisibility = () => {
      const showFloor = camera.position.y >= -0.05;
      grid.visible = showFloor;
      outerRing.visible = showFloor;
      innerRing.visible = showFloor;
      shadowFloor.visible = showFloor;
    };
    syncFloorVisibility();

    const onControlsStart = () => {
      isUserOrbitingRef.current = true;
      cameraTweenRef.current = null;
    };
    const onControlsEnd = () => {
      isUserOrbitingRef.current = false;
    };
    controls.addEventListener('change', syncFloorVisibility);
    controls.addEventListener('start', onControlsStart);
    controls.addEventListener('end', onControlsEnd);

    const clipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 10);
    clippingPlaneRef.current = clipPlane;

    const modelGroup = new THREE.Group();
    modelGroupRef.current = modelGroup;
    scene.add(modelGroup);

    const boxHelper = new THREE.BoxHelper(modelGroup, 0x9C9892);
    boxHelper.visible = showBounds;
    scene.add(boxHelper);
    boxHelperRef.current = boxHelper;

    const addCadEdges = (mesh: THREE.Mesh, threshold = 24) => {
      const edges = new THREE.EdgesGeometry(mesh.geometry, threshold);
      const line = new THREE.LineSegments(
        edges,
        new THREE.LineBasicMaterial({ color: 0x2D2D2D, transparent: true, opacity: 0.22 })
      );
      mesh.add(line);
    };

    const seatOnPedestal = (group: THREE.Group) => {
      group.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(group);
      if (box.isEmpty()) return;
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      const scaleFactor = Number.isFinite(maxDim) && maxDim > 0 ? 3.15 / maxDim : 1;
      baseScaleRef.current = scaleFactor;
      floorYRef.current = floorY;
      group.scale.setScalar(scaleFactor * scaleRef.current);

      group.updateMatrixWorld(true);
      const scaledBox = new THREE.Box3().setFromObject(group);
      if (scaledBox.isEmpty()) return;
      const scaledCenter = new THREE.Vector3();
      scaledBox.getCenter(scaledCenter);

      if (
        Number.isFinite(scaledCenter.x) &&
        Number.isFinite(scaledCenter.y) &&
        Number.isFinite(scaledCenter.z) &&
        Number.isFinite(scaledBox.min.y)
      ) {
        group.position.x -= scaledCenter.x;
        group.position.z -= scaledCenter.z;
        group.position.y += floorY - scaledBox.min.y + 0.03;

        group.updateMatrixWorld(true);
        const finalBox = new THREE.Box3().setFromObject(group);
        const finalCenter = new THREE.Vector3();
        finalBox.getCenter(finalCenter);
        if (Number.isFinite(finalCenter.y)) {
          modelCenterRef.current.copy(finalCenter);
          controls.target.copy(finalCenter);
          controls.update();
        }
      }
      boxHelper.update();
    };

    const loadModel = async () => {
      const ext = (fileName || '').split('.').pop()?.toLowerCase() || '';
      if (hasRealFile && projectId) {
        try {
          const { buffer } = await platformApi.fetchProjectFileBuffer(projectId);
          if (cancelled) return;

          if (ext === 'stl') {
            const loader = new STLLoader();
            const geometry = loader.parse(buffer);
            const posAttr = geometry.getAttribute('position');
            if (!posAttr || posAttr.count === 0) {
              throw new Error('STL geometry contains no vertices.');
            }
            for (let i = 0; i < posAttr.count; i++) {
              if (
                !Number.isFinite(posAttr.getX(i)) ||
                !Number.isFinite(posAttr.getY(i)) ||
                !Number.isFinite(posAttr.getZ(i))
              ) {
                throw new Error('STL geometry contains non-finite vertex coordinates.');
              }
            }
            geometry.center();
            geometry.computeVertexNormals();
            geometry.computeBoundingBox();
            geometry.computeBoundingSphere();
            if (!geometry.boundingSphere || !Number.isFinite(geometry.boundingSphere.radius) || geometry.boundingSphere.radius <= 0) {
              throw new Error('STL geometry bounding sphere invalid.');
            }
            const mat = new THREE.MeshStandardMaterial({
              color: category === 'cnc-machining' ? 0xCFD7DF : 0x565D66,
              roughness: category === 'cnc-machining' ? 0.28 : 0.42,
              metalness: category === 'cnc-machining' ? 0.78 : 0.25,
              side: THREE.DoubleSide,
              clippingPlanes: [clipPlane],
              clipShadows: true,
            });
            const mesh = new THREE.Mesh(geometry, mat);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            addCadEdges(mesh, 26);
            modelGroup.add(mesh);
            seatOnPedestal(modelGroup);
            setLoadedRealMesh(true);
            return;
          }

          if (ext === 'obj') {
            const loader = new OBJLoader();
            const text = new TextDecoder().decode(buffer);
            const objGroup = loader.parse(text);
            objGroup.traverse((child) => {
              if (child instanceof THREE.Mesh) {
                child.geometry.computeVertexNormals();
                child.material = new THREE.MeshStandardMaterial({
                  color: 0xCFD7DF,
                  roughness: 0.35,
                  metalness: 0.45,
                  clippingPlanes: [clipPlane],
                });
                child.castShadow = true;
                addCadEdges(child, 26);
              }
            });
            modelGroup.add(objGroup);
            seatOnPedestal(modelGroup);
            setLoadedRealMesh(true);
            return;
          }

          if ((ext === 'png' || ext === 'jpg' || ext === 'jpeg') && category === 'tshirt-printing') {
            const blob = new Blob([buffer]);
            const url = URL.createObjectURL(blob);
            const tex = new THREE.TextureLoader().load(url, () => URL.revokeObjectURL(url));
            tex.colorSpace = THREE.SRGBColorSpace;
            buildPrecisionGeometry(modelGroup, category, clipPlane, addCadEdges, tex);
            seatOnPedestal(modelGroup);
            setLoadedRealMesh(true);
            return;
          }
        } catch {
          // Fallback to category procedural assembly
        }
      }

      if (!cancelled) {
        buildPrecisionGeometry(modelGroup, category, clipPlane, addCadEdges);
        seatOnPedestal(modelGroup);
      }
    };

    loadModel();

    let frameId = 0;

    const observer = new IntersectionObserver(
      (entries) => {
        isVisibleRef.current = Boolean(entries[0]?.isIntersecting);
      },
      { threshold: 0.05 }
    );
    observer.observe(container);

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      if (!isVisibleRef.current || document.hidden) return;

      const now = performance.now();
      const tween = cameraTweenRef.current;
      if (tween) {
        const rawT = Math.min(1, (now - tween.startTime) / tween.durationMs);
        const eased = 1 - Math.pow(1 - rawT, 3);
        camera.position.lerpVectors(tween.startPos, tween.endPos, eased);
        controls.target.lerpVectors(tween.startTarget, tween.endTarget, eased);
        controls.autoRotate = false;
        if (rawT >= 1) {
          cameraTweenRef.current = null;
          controls.autoRotate = autoRotateRef.current;
        }
      } else {
        controls.autoRotate = autoRotateRef.current && !isUserOrbitingRef.current;
      }

      controls.update();
      syncFloorVisibility();

      if (boxHelperRef.current && boxHelperRef.current.visible) {
        boxHelperRef.current.update();
      }
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width || container.clientWidth || 600));
      const h = Math.max(1, Math.round(rect.height || container.clientHeight || 430));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(w, h, false);
      renderer.render(scene, camera);
    };
    resizeHandlerRef.current = handleResize;

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => handleResize());
      resizeObserver.observe(container);
    }
    window.addEventListener('resize', handleResize);
    document.addEventListener('fullscreenchange', handleResize);

    return () => {
      cancelled = true;
      resizeHandlerRef.current = null;
      controlsRef.current = null;
      controls.removeEventListener('change', syncFloorVisibility);
      controls.removeEventListener('start', onControlsStart);
      controls.removeEventListener('end', onControlsEnd);
      controls.dispose();
      resizeObserver?.disconnect();
      observer.disconnect();
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('fullscreenchange', handleResize);
      cancelAnimationFrame(frameId);
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material?.dispose();
          }
        }
      });
      envTarget.dispose();
      pmremGenerator.dispose();
      renderer.dispose();
      while (container.firstChild) {
        container.removeChild(container.firstChild);
      }
    };
  }, [category, projectId, fileName, hasRealFile]);

  function buildPrecisionGeometry(
    group: THREE.Group,
    cat: ManufacturingCategory,
    clipPlane: THREE.Plane,
    addCadEdges: (mesh: THREE.Mesh, threshold?: number) => void,
    customShirtTexture?: THREE.Texture
  ) {
    while (group.children.length > 0) {
      group.remove(group.children[0]);
    }

    if (cat === 'cnc-machining') {
      // Precision 6-Bolt Aerospace Flange & Manifold Hub (Extrude + Lathe + Bore Holes)
      const aluMat = new THREE.MeshStandardMaterial({
        color: 0xD8DFE6,
        roughness: 0.24,
        metalness: 0.88,
        clippingPlanes: [clipPlane],
        clipShadows: true,
      });
      const anodizedMat = new THREE.MeshStandardMaterial({
        color: 0x7A0F2E,
        roughness: 0.32,
        metalness: 0.72,
        clippingPlanes: [clipPlane],
      });
      const steelMat = new THREE.MeshStandardMaterial({
        color: 0x5C636B,
        roughness: 0.25,
        metalness: 0.9,
        clippingPlanes: [clipPlane],
      });

      // Outer rounded square/octagonal base flange with central bore + 4 corner mount holes
      const shape = new THREE.Shape();
      const s = 1.25;
      const r = 0.28;
      shape.moveTo(-s + r, -s);
      shape.lineTo(s - r, -s);
      shape.quadraticCurveTo(s, -s, s, -s + r);
      shape.lineTo(s, s - r);
      shape.quadraticCurveTo(s, s, s - r, s);
      shape.lineTo(-s + r, s);
      shape.quadraticCurveTo(-s, s, -s, s - r);
      shape.lineTo(-s, -s + r);
      shape.quadraticCurveTo(-s, -s, -s + r, -s);

      // Center hole
      const centerHole = new THREE.Path();
      centerHole.absarc(0, 0, 0.48, 0, Math.PI * 2, true);
      shape.holes.push(centerHole);

      // 4 Corner mounting holes
      for (const [hx, hy] of [[-0.88, -0.88], [0.88, -0.88], [0.88, 0.88], [-0.88, 0.88]]) {
        const hole = new THREE.Path();
        hole.absarc(hx, hy, 0.14, 0, Math.PI * 2, true);
        shape.holes.push(hole);
      }

      const baseGeo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.42,
        bevelEnabled: true,
        bevelThickness: 0.05,
        bevelSize: 0.05,
        bevelSegments: 3,
      });
      baseGeo.rotateX(-Math.PI / 2);
      const baseMesh = new THREE.Mesh(baseGeo, aluMat);
      baseMesh.castShadow = true;
      addCadEdges(baseMesh, 28);

      // Stepped central bearing collar
      const collarPts = [
        new THREE.Vector2(0.5, 0.42),
        new THREE.Vector2(0.86, 0.42),
        new THREE.Vector2(0.86, 0.78),
        new THREE.Vector2(0.74, 0.92),
        new THREE.Vector2(0.54, 0.92),
        new THREE.Vector2(0.5, 0.86),
        new THREE.Vector2(0.5, 0.42),
      ];
      const collarGeo = new THREE.LatheGeometry(collarPts, 48);
      const collarMesh = new THREE.Mesh(collarGeo, aluMat);
      collarMesh.castShadow = true;
      addCadEdges(collarMesh, 30);

      // Anodized Burgundy O-ring seal collar
      const sealRing = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.05, 20, 48), anodizedMat);
      sealRing.rotation.x = Math.PI / 2;
      sealRing.position.y = 0.93;

      // 6 Radial Precision Dowel Pins around collar
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI * 2) / 6;
        const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.25, 20), steelMat);
        pin.position.set(Math.cos(a) * 0.72, 0.88, Math.sin(a) * 0.72);
        group.add(pin);
      }

      group.add(baseMesh, collarMesh, sealRing);
    } else if (cat === '3d-printing') {
      // Topology-Inspired Aerospace Drone Arm with Lightening Slots & Motor Bell
      const carbonMat = new THREE.MeshStandardMaterial({
        color: 0x3D434A,
        roughness: 0.48,
        metalness: 0.32,
        clippingPlanes: [clipPlane],
        clipShadows: true,
      });
      const accentMat = new THREE.MeshStandardMaterial({
        color: 0x7A0F2E,
        roughness: 0.35,
        metalness: 0.4,
        clippingPlanes: [clipPlane],
      });
      const brassMat = new THREE.MeshStandardMaterial({
        color: 0xD4A84B,
        roughness: 0.28,
        metalness: 0.85,
        clippingPlanes: [clipPlane],
      });

      const armShape = new THREE.Shape();
      armShape.moveTo(-1.45, -0.34);
      armShape.lineTo(1.1, -0.26);
      armShape.absarc(1.1, 0, 0.56, -Math.PI / 2, Math.PI / 2, false);
      armShape.lineTo(-1.45, 0.34);
      armShape.absarc(-1.45, 0, 0.34, Math.PI / 2, (3 * Math.PI) / 2, false);

      // Weight-reduction truss cutouts
      for (const cx of [-0.8, -0.25, 0.3]) {
        const slot = new THREE.Path();
        slot.absarc(cx, 0, 0.14, 0, Math.PI * 2, true);
        armShape.holes.push(slot);
      }
      const motorShaftHole = new THREE.Path();
      motorShaftHole.absarc(1.1, 0, 0.22, 0, Math.PI * 2, true);
      armShape.holes.push(motorShaftHole);

      const armGeo = new THREE.ExtrudeGeometry(armShape, {
        depth: 0.24,
        bevelEnabled: true,
        bevelThickness: 0.035,
        bevelSize: 0.035,
        bevelSegments: 2,
      });
      armGeo.rotateX(-Math.PI / 2);
      const armMesh = new THREE.Mesh(armGeo, carbonMat);
      armMesh.castShadow = true;
      addCadEdges(armMesh, 25);

      const motorCup = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.52, 0.36, 36), carbonMat);
      motorCup.position.set(1.1, 0.38, 0);
      addCadEdges(motorCup, 28);

      const motorRing = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.045, 16, 36), accentMat);
      motorRing.rotation.x = Math.PI / 2;
      motorRing.position.set(1.1, 0.57, 0);

      // Brass heat-set inserts at root mount
      for (const zOff of [-0.18, 0.18]) {
        const insert = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.32, 20), brassMat);
        insert.position.set(-1.45, 0.12, zOff);
        group.add(insert);
      }

      group.add(armMesh, motorCup, motorRing);
    } else {
      // Sculpted Tailored 3D Apparel Form (Lathe profile + sleeves + artwork patch)
      const cottonMat = new THREE.MeshStandardMaterial({
        color: 0x263242,
        roughness: 0.85,
        metalness: 0.05,
        clippingPlanes: [clipPlane],
      });
      const collarMat = new THREE.MeshStandardMaterial({
        color: 0x7A0F2E,
        roughness: 0.65,
        clippingPlanes: [clipPlane],
      });

      const torsoPts = [
        new THREE.Vector2(0.01, 0),
        new THREE.Vector2(0.76, 0),
        new THREE.Vector2(0.74, 0.55),
        new THREE.Vector2(0.84, 1.35),
        new THREE.Vector2(0.92, 1.85),
        new THREE.Vector2(0.48, 2.08),
        new THREE.Vector2(0.36, 2.12),
        new THREE.Vector2(0.01, 2.12),
      ];
      const torsoGeo = new THREE.LatheGeometry(torsoPts, 48);
      const torso = new THREE.Mesh(torsoGeo, cottonMat);
      torso.scale.set(1.0, 1.0, 0.65);
      torso.castShadow = true;

      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.055, 16, 40), collarMat);
      collar.rotation.x = Math.PI / 2;
      collar.scale.set(1.0, 0.72, 1.0);
      collar.position.set(0, 2.1, 0);

      const leftSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.72, 28), cottonMat);
      leftSleeve.position.set(0.96, 1.62, 0);
      leftSleeve.rotation.z = -Math.PI / 3.5;

      const rightSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.72, 28), cottonMat);
      rightSleeve.position.set(-0.96, 1.62, 0);
      rightSleeve.rotation.z = Math.PI / 3.5;

      const printPatch = new THREE.Mesh(
        new THREE.PlaneGeometry(0.85, 0.98),
        customShirtTexture
          ? new THREE.MeshBasicMaterial({ map: customShirtTexture, transparent: true, side: THREE.DoubleSide })
          : new THREE.MeshStandardMaterial({ color: 0xE8DCC6, roughness: 0.55, clippingPlanes: [clipPlane] })
      );
      printPatch.position.set(0, 1.18, 0.56);

      group.add(torso, collar, leftSleeve, rightSleeve, printPatch);
      if (!customShirtTexture) {
        const badge = new THREE.Mesh(
          new THREE.CylinderGeometry(0.22, 0.22, 0.03, 6),
          collarMat
        );
        badge.rotation.x = Math.PI / 2;
        badge.position.set(0, 1.25, 0.58);
        group.add(badge);
      }
    }
  }

  useEffect(() => {
    if (!modelGroupRef.current) return;

    modelGroupRef.current.traverse((child) => {
      if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
        const mat = child.material;
        if (renderMode === 'wireframe') {
          mat.wireframe = true;
          mat.color.set(0x7A0F2E);
        } else if (renderMode === 'heatmap') {
          mat.wireframe = false;
          mat.color.set(0xD99A32);
          mat.roughness = 0.45;
        } else {
          mat.wireframe = false;
          if (loadedRealMesh) {
            mat.color.set(category === 'cnc-machining' ? 0xCFD7DF : 0x565D66);
          }
        }
      }
    });

    if (boxHelperRef.current) {
      boxHelperRef.current.visible = showBounds;
    }
  }, [renderMode, showBounds, category, loadedRealMesh]);

  useEffect(() => {
    scaleRef.current = effectiveScalePct / 100;
    const group = modelGroupRef.current;
    if (!group || !baseScaleRef.current || group.children.length === 0) return;
    group.scale.setScalar(baseScaleRef.current * scaleRef.current);
    group.updateMatrixWorld(true);
    const scaledBox = new THREE.Box3().setFromObject(group);
    if (scaledBox.isEmpty()) return;
    const scaledCenter = new THREE.Vector3();
    scaledBox.getCenter(scaledCenter);
    if (
      Number.isFinite(scaledCenter.x) &&
      Number.isFinite(scaledCenter.z) &&
      Number.isFinite(scaledBox.min.y)
    ) {
      group.position.x -= scaledCenter.x;
      group.position.z -= scaledCenter.z;
      group.position.y += floorYRef.current - scaledBox.min.y + 0.03;

      group.updateMatrixWorld(true);
      const finalBox = new THREE.Box3().setFromObject(group);
      const finalCenter = new THREE.Vector3();
      finalBox.getCenter(finalCenter);
      if (Number.isFinite(finalCenter.y)) {
        modelCenterRef.current.copy(finalCenter);
        if (controlsRef.current) {
          controlsRef.current.target.copy(finalCenter);
          controlsRef.current.update();
        }
      }
    }
    if (boxHelperRef.current && boxHelperRef.current.visible) {
      boxHelperRef.current.update();
    }
  }, [effectiveScalePct]);

  useEffect(() => {
    if (!clippingPlaneRef.current) return;
    if (renderMode === 'slicer') {
      const minY = -1.1;
      const maxY = 1.4;
      clippingPlaneRef.current.constant = minY + ((maxY - minY) * sliceProgress) / 100;
    } else {
      clippingPlaneRef.current.constant = 10;
    }
  }, [sliceProgress, renderMode]);

  const resetCamera = (view: 'iso' | 'top' | 'front' | 'bottom') => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam) return;

    const target = modelCenterRef.current.clone();
    const endPos = new THREE.Vector3();
    if (view === 'iso') {
      endPos.set(target.x + 3.1, target.y + 2.3, target.z + 3.4);
    } else if (view === 'top') {
      endPos.set(target.x, target.y + 4.6, target.z + 0.08);
    } else if (view === 'bottom') {
      endPos.set(target.x, target.y - 4.6, target.z + 0.08);
    } else {
      endPos.set(target.x, target.y + 0.35, target.z + 4.2);
    }

    if (ctrl) {
      cameraTweenRef.current = {
        startPos: cam.position.clone(),
        endPos,
        startTarget: ctrl.target.clone(),
        endTarget: target,
        startTime: performance.now(),
        durationMs: 260,
      };
    } else {
      cam.position.copy(endPos);
      cam.lookAt(target);
    }
  };

  return (
    <div
      className={`w-full bg-white overflow-hidden flex flex-col ${
        isFullscreen
          ? '!mt-0 !m-0 fixed inset-0 z-[70] w-screen h-[100dvh] rounded-none border-0 shadow-elevated'
          : 'rounded-2xl border border-outline-variant'
      }`}
    >
      {/* Docked Studio CAD Toolbar (Never overlaps the 3D geometry!) */}
      <div
        className={`py-2 bg-white border-b border-outline-variant flex flex-wrap items-center justify-between gap-2 shrink-0 ${
          isFullscreen ? 'px-4 sm:px-6' : 'px-3'
        }`}
      >
        <div className="flex items-center gap-1 bg-canvas p-1 rounded-xl border border-outline-variant max-w-full overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setRenderMode('solid')}
            className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-heading font-semibold flex items-center gap-1.5 transition-colors ${
              renderMode === 'solid' ? 'bg-burgundy text-white' : 'text-charcoal hover:bg-white'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{t('Solid CAD', 'مجسم صلب')}</span>
          </button>

          <button
            type="button"
            onClick={() => setRenderMode('wireframe')}
            className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-heading font-semibold flex items-center gap-1.5 transition-colors ${
              renderMode === 'wireframe' ? 'bg-burgundy text-white' : 'text-charcoal hover:bg-white'
            }`}
          >
            <Grid3X3 className="w-3.5 h-3.5" />
            <span>{t('Wireframe', 'الشبكة')}</span>
          </button>

          <button
            type="button"
            onClick={() => setRenderMode('heatmap')}
            className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-heading font-semibold flex items-center gap-1.5 transition-colors ${
              renderMode === 'heatmap' ? 'bg-burgundy text-white' : 'text-charcoal hover:bg-white'
            }`}
          >
            <Flame className="w-3.5 h-3.5 text-mfg-warning" />
            <span>{t('Heatmap', 'الحرارة')}</span>
          </button>

          <button
            type="button"
            onClick={() => setRenderMode('slicer')}
            className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-heading font-semibold flex items-center gap-1.5 transition-colors ${
              renderMode === 'slicer' ? 'bg-burgundy text-white' : 'text-charcoal hover:bg-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{t('Slicer', 'الطبقات')}</span>
          </button>
        </div>

        <div className="flex items-center gap-1 bg-canvas p-1 rounded-xl border border-outline-variant" dir="ltr">
          <button type="button" onClick={() => resetCamera('iso')} className="px-2 py-1 rounded-lg text-charcoal hover:bg-white text-[11px] font-mono font-medium">
            ISO
          </button>
          <button type="button" onClick={() => resetCamera('top')} className="px-2 py-1 rounded-lg text-charcoal hover:bg-white text-[11px] font-mono font-medium">
            TOP
          </button>
          <button type="button" onClick={() => resetCamera('front')} className="px-2 py-1 rounded-lg text-charcoal hover:bg-white text-[11px] font-mono font-medium">
            FRONT
          </button>
          <button
            type="button"
            onClick={() => resetCamera('bottom')}
            title={t('Bottom View', 'منظور سفلي')}
            className="px-2 py-1 rounded-lg text-charcoal hover:bg-white text-[11px] font-mono font-medium"
          >
            BOTTOM
          </button>

          <div className="h-3.5 w-[1px] bg-outline-variant mx-0.5" />

          {/* Live Part Size / Scale Control (- / Scale% / +) */}
          <div className="flex items-center gap-0.5 px-1 rounded-lg bg-white border border-outline-variant/70">
            <button
              type="button"
              onClick={() => setScalePct(effectiveScalePct - 10)}
              disabled={effectiveScalePct <= 50}
              className="px-1.5 py-0.5 text-[11px] font-mono font-bold text-charcoal hover:text-burgundy disabled:opacity-35"
              title={t('Scale part down (-10%)', 'تصغير المجسم (-١٠٪)')}
            >
              -
            </button>
            <button
              type="button"
              onClick={() => setScalePct(100)}
              className="px-1 py-0.5 text-[10px] font-mono font-bold text-burgundy tabular-nums"
              title={t('Reset part scale to 100%', 'إعادة المقاس إلى ١٠٠٪')}
            >
              {effectiveScalePct}%
            </button>
            <button
              type="button"
              onClick={() => setScalePct(effectiveScalePct + 10)}
              disabled={effectiveScalePct >= 200}
              className="px-1.5 py-0.5 text-[11px] font-mono font-bold text-charcoal hover:text-burgundy disabled:opacity-35"
              title={t('Scale part up (+10%)', 'تكبير المجسم (+١٠٪)')}
            >
              +
            </button>
          </div>

          <div className="h-3.5 w-[1px] bg-outline-variant mx-0.5" />

          <button
            type="button"
            onClick={() => setAutoRotate(!autoRotate)}
            className={`p-1 rounded-lg transition-colors ${
              autoRotate ? 'text-burgundy bg-burgundy-container' : 'text-charcoal-muted hover:bg-white'
            }`}
            title={t('Toggle Auto-Rotation', 'تبديل الدوران التلقائي')}
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setShowBounds(!showBounds)}
            className={`p-1 rounded-lg transition-colors ${
              showBounds ? 'text-burgundy bg-burgundy-container' : 'text-charcoal-muted hover:bg-white'
            }`}
            title={t('Toggle Bounding Box', 'إظهار حدود الأبعاد')}
          >
            <BoxSelect className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="p-1 rounded-lg text-charcoal-muted hover:bg-white"
            title={t('Toggle Fullscreen', 'ملء الشاشة')}
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Uncluttered 3D Viewport */}
      <div className="relative flex-1 min-h-0 bg-canvas">
        {webglUnavailable ? (
          <div
            className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-canvas"
            style={isFullscreen ? undefined : { height }}
          >
            <svg viewBox="0 0 220 140" className="w-48 h-32 mb-2" aria-hidden="true">
              <ellipse cx="110" cy="116" rx="74" ry="12" fill="#E5E2DD" />
              <polygon points="110,24 166,54 166,98 110,118 54,98 54,54" fill="#FFFFFF" stroke="#7A0F2E" strokeWidth="2" />
              <line x1="110" y1="24" x2="110" y2="118" stroke="#C8C6C2" strokeDasharray="3 3" />
              <circle cx="110" cy="64" r="18" fill="#F3E6EA" stroke="#7A0F2E" strokeWidth="1.5" />
            </svg>
            <p className="text-xs font-heading font-bold text-charcoal">
              {t('2D Technical Schematic (WebGL Unavailable)', 'مخطط هندسي ثنائي الأبعاد (WebGL غير متاح)')}
            </p>
            <p className="text-[11px] text-charcoal-muted mt-0.5">
              {t('Geometry metrics and DFM checks remain active below.', 'قياسات الأبعاد وفحص القابلية للتصنيع متاحة بالأسفل.')}
            </p>
          </div>
        ) : (
          <div
            ref={containerRef}
            className="w-full h-full cursor-grab active:cursor-grabbing select-none overflow-hidden"
            style={isFullscreen ? undefined : { height }}
          />
        )}

        {/* Layer Slicer Slider */}
        {renderMode === 'slicer' && (
          <div className="absolute bottom-4 inset-x-4 bg-white p-3 rounded-xl border border-outline-variant shadow-elevated z-10 flex items-center gap-4">
            <Layers className="w-4 h-4 text-burgundy shrink-0" />
            <div className="flex-1">
              <div className="flex justify-between text-xs font-heading font-semibold text-charcoal mb-1">
                <span>{t('Layer Cross-Section Plane', 'مستوى تشريح الطبقات')}</span>
                <span className="font-mono text-burgundy font-bold tabular-nums">{sliceProgress}%</span>
              </div>
              <input
                type="range"
                min="5"
                max="100"
                value={sliceProgress}
                onChange={(e) => setSliceProgress(Number(e.target.value))}
                className="w-full accent-burgundy cursor-pointer"
              />
            </div>
          </div>
        )}
      </div>

      {/* Clean Docked Bottom Status & DFM Issue Strip */}
      <div
        className={`py-2 bg-white border-t border-outline-variant flex flex-wrap items-center justify-between gap-2 shrink-0 ${
          isFullscreen ? 'px-4 sm:px-6' : 'px-3'
        }`}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {issues.map((issue, idx) => {
            const isSelected = selectedIssueId === issue.id || activeHotspot?.id === issue.id;
            return (
              <button
                key={issue.id}
                type="button"
                onClick={() => {
                  setActiveHotspot(issue);
                  onSelectIssue?.(issue);
                }}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-heading font-semibold transition-colors ${
                  issue.severity === 'critical'
                    ? 'bg-mfg-error-bg text-mfg-error'
                    : issue.severity === 'warning'
                    ? 'bg-mfg-warning-bg text-charcoal'
                    : 'bg-burgundy-container text-burgundy-dark'
                } ${isSelected ? 'ring-1 ring-burgundy' : ''}`}
              >
                {issue.severity === 'info' ? (
                  <Info className="w-3 h-3 shrink-0" />
                ) : (
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                )}
                <span>{language === 'ar' ? issue.titleAr : issue.name}</span>
                <span className="font-mono text-[10px] font-bold">#{idx + 1}</span>
              </button>
            );
          })}
        </div>

        <span className="px-2 py-0.5 rounded bg-canvas border border-outline-variant text-charcoal-muted font-mono text-[10px] shrink-0">
          {loadedRealMesh
            ? t('Uploaded CAD / Asset', 'ملف مرفوع')
            : category === '3d-printing'
            ? t('PA-CF Topology Arm', 'ذراع نايلون كربون PA-CF')
            : category === 'cnc-machining'
            ? t('6061-T6 Precision Flange', 'فلانشة ألومنيوم 6061-T6')
            : t('220 GSM Apparel 3D', 'تيشيرت قطن 220 GSM')}
        </span>
      </div>
    </div>
  );
};

export default Model3DViewer;
