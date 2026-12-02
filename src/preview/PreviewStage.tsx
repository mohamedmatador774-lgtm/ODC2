import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { MoveHorizontal, RotateCw } from 'lucide-react';
import { DesignSpec, Language } from '../types';
import { CONCEPT_PREVIEW_DISCLAIMER } from '../data/catalogConstants';
import { buildStudioSoftboxEnvironment } from './studioEnvironment';
import { createContactShadowTexture } from './proceduralTextures';
import { buildCncAssembly, BuiltModelResult } from './geometries/cncGeometry';
import { buildPrint3dAssembly } from './geometries/print3dGeometry';
import { buildApparelAssembly } from './geometries/apparelGeometry';
import { PreviewFallback2D } from './PreviewFallback2D';

export interface PreviewStageHandle {
  exportPng2x: (filename?: string) => void;
}

export interface PreviewStageProps {
  spec: DesignSpec;
  language?: Language;
  height?: string;
  className?: string;
  frameless?: boolean;
  viewSide?: 'front' | 'back';
  interactive?: boolean;
  autoTurntable?: boolean;
  showDisclaimer?: boolean;
  showRotateHint?: boolean;
  showDimensionCallouts?: boolean;
  /** Enables the real-time Three.js CAD-to-Photorealistic clipping-plane Split Lens (Hero V2). */
  splitLens?: boolean;
  initialSplitRatio?: number;
  autoSweepSplit?: boolean;
  showHotspotPulse?: boolean;
  /** Completely pauses the rAF WebGL loop when off-tab or hidden without tearing down the context. */
  paused?: boolean;
}

function buildAssemblyForSpec(spec: DesignSpec, clippingPlanes?: THREE.Plane[]): BuiltModelResult {
  if (spec.category === 'cnc') return buildCncAssembly(spec, clippingPlanes);
  if (spec.category === '3d') return buildPrint3dAssembly(spec, clippingPlanes);
  return buildApparelAssembly(spec, clippingPlanes);
}

/** Builds a lightweight technical CAD Blueprint / AI Inspection clone of a group for the Split Lens. */
function buildCadInspectionClone(
  sourceGroup: THREE.Group,
  spec: DesignSpec,
  clippingPlanes: THREE.Plane[],
  disposables: Array<THREE.BufferGeometry | THREE.Material | THREE.Texture>
): THREE.Group {
  const cadGroup = new THREE.Group();
  cadGroup.position.copy(sourceGroup.position);
  cadGroup.rotation.copy(sourceGroup.rotation);
  cadGroup.scale.copy(sourceGroup.scale);

  const clayMat = new THREE.MeshStandardMaterial({
    color: 0xf4eee6,
    roughness: 0.72,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
    clippingPlanes,
  });

  const edgeMat = new THREE.LineBasicMaterial({
    color: 0x7a0f2e,
    transparent: true,
    opacity: 0.58,
    clippingPlanes,
  });

  disposables.push(clayMat, edgeMat);

  sourceGroup.updateMatrixWorld(true);
  const invRoot = sourceGroup.matrixWorld.clone().invert();

  sourceGroup.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry) {
      const relMatrix = new THREE.Matrix4().multiplyMatrices(invRoot, obj.matrixWorld);

      // For 2.5D curved cloth apparel planes, build an alpha-masked technical pattern blueprint texture
      // instead of an opaque rectangle so the garment silhouette & print guide appear cleanly!
      if (obj.userData.isApparelCloth && spec.category === 'tshirt') {
        const srcMat = obj.material as THREE.MeshPhysicalMaterial;
        const srcTex = srcMat.map as THREE.CanvasTexture | undefined;
        const srcCanvas = srcTex?.image as HTMLCanvasElement | undefined;
        if (srcCanvas) {
          const bpCanvas = document.createElement('canvas');
          bpCanvas.width = 1024;
          bpCanvas.height = 1024;
          const mCtx = bpCanvas.getContext('2d')!;
          const bpTex = new THREE.CanvasTexture(bpCanvas);
          bpTex.colorSpace = THREE.SRGBColorSpace;

          const syncBlueprintCanvas = () => {
            mCtx.clearRect(0, 0, 1024, 1024);
            mCtx.globalCompositeOperation = 'source-over';
            mCtx.drawImage(srcCanvas, 0, 0, 1024, 1024);
            mCtx.globalCompositeOperation = 'source-in';
            mCtx.fillStyle = '#F2EBE0';
            mCtx.fillRect(0, 0, 1024, 1024);
            mCtx.globalCompositeOperation = 'source-atop';
            mCtx.strokeStyle = 'rgba(122, 15, 46, 0.16)';
            mCtx.lineWidth = 1.5;
            for (let g = 64; g < 1024; g += 64) {
              mCtx.beginPath();
              mCtx.moveTo(g, 0);
              mCtx.lineTo(g, 1024);
              mCtx.moveTo(0, g);
              mCtx.lineTo(1024, g);
              mCtx.stroke();
            }
            mCtx.strokeStyle = '#7A0F2E';
            mCtx.lineWidth = 3;
            mCtx.setLineDash([10, 8]);
            mCtx.strokeRect(362, 285, 300, 355);
            mCtx.setLineDash([]);
            mCtx.beginPath();
            mCtx.moveTo(512, 180);
            mCtx.lineTo(512, 860);
            mCtx.strokeStyle = 'rgba(122, 15, 46, 0.45)';
            mCtx.lineWidth = 2;
            mCtx.stroke();
            bpTex.needsUpdate = true;
          };

          syncBlueprintCanvas();
          obj.userData.onStudioTextureSync = syncBlueprintCanvas;
          const bpMat = new THREE.MeshBasicMaterial({
            map: bpTex,
            transparent: true,
            alphaTest: 0.08,
            side: THREE.FrontSide,
            clippingPlanes,
          });
          disposables.push(bpTex, bpMat);
          const bpMesh = new THREE.Mesh(obj.geometry, bpMat);
          bpMesh.applyMatrix4(relMatrix);
          cadGroup.add(bpMesh);
          return;
        }
      }

      const clayMesh = new THREE.Mesh(obj.geometry, clayMat);
      clayMesh.applyMatrix4(relMatrix);
      cadGroup.add(clayMesh);

      const edgesGeo = new THREE.EdgesGeometry(obj.geometry, 24);
      const edgeLines = new THREE.LineSegments(edgesGeo, edgeMat);
      edgeLines.applyMatrix4(relMatrix);
      cadGroup.add(edgeLines);
      disposables.push(edgesGeo);
    }
  });

  return cadGroup;
}

export const PreviewStage = forwardRef<PreviewStageHandle, PreviewStageProps>(
  (
    {
      spec,
      language = 'en',
      height = '340px',
      className = '',
      frameless = false,
      viewSide = 'front',
      interactive = true,
      autoTurntable = false,
      showDisclaimer = true,
      showRotateHint = false,
      showDimensionCallouts = false,
      splitLens = false,
      initialSplitRatio = 0.42,
      autoSweepSplit = false,
      showHotspotPulse = false,
      paused = false,
    },
    ref
  ) => {
    const stageRootRef = useRef<HTMLDivElement | null>(null);
    const viewportRef = useRef<HTMLDivElement | null>(null);
    const dividerElRef = useRef<HTMLDivElement | null>(null);
    const fallbackCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const pinRefs = useRef<Array<HTMLDivElement | null>>([]);

    const [webglUnavailable, setWebglUnavailable] = useState(false);
    const [callouts, setCallouts] = useState<BuiltModelResult['callouts'] | null>(null);
    const [hotspotMeta, setHotspotMeta] = useState<Array<{ labelEn: string; labelAr: string }>>([]);

    const reducedMotionRef = useRef(false);
    const splitRatioRef = useRef(initialSplitRatio);
    const isDraggingSplitRef = useRef(false);
    const isHoveredRef = useRef(false);
    const pausedRef = useRef(paused);
    pausedRef.current = paused;
    const autoTurntableRef = useRef(autoTurntable);
    autoTurntableRef.current = autoTurntable;
    const autoSweepSplitRef = useRef(autoSweepSplit);
    autoSweepSplitRef.current = autoSweepSplit;
    const showHotspotPulseRef = useRef(showHotspotPulse);
    showHotspotPulseRef.current = showHotspotPulse;
    const specRef = useRef(spec);
    specRef.current = spec;

    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const rootGroupRef = useRef<THREE.Group | null>(null);
    const shadowPlaneRef = useRef<THREE.Mesh | null>(null);
    const realClipPlaneRef = useRef<THREE.Plane>(new THREE.Plane(new THREE.Vector3(1, 0, 0), 0));
    const cadClipPlaneRef = useRef<THREE.Plane>(new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0));
    const activeBuiltRef = useRef<{
      group: THREE.Group;
      disposables: Array<THREE.BufferGeometry | THREE.Material | THREE.Texture>;
      hotspots: BuiltModelResult['hotspots'];
      uniformScale: number;
    } | null>(null);

    const requestRenderRef = useRef<() => void>(() => {});
    const targetRotRef = useRef<{ x: number; y: number }>({ x: 0.14, y: 0.36 });
    const hoverParallaxRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
    const isOrbitDraggingRef = useRef(false);
    const prevPointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
    const pendingPointerRafRef = useRef<number>(0);

    const applySplitRatioDom = (ratio: number) => {
      splitRatioRef.current = ratio;
      const pctStr = `${(ratio * 100).toFixed(2)}%`;
      if (stageRootRef.current) {
        stageRootRef.current.style.setProperty('--split-pct', pctStr);
      }
      if (dividerElRef.current) {
        dividerElRef.current.style.left = pctStr;
      }
    };

    useEffect(() => {
      if (typeof window !== 'undefined') {
        reducedMotionRef.current = Boolean(
          window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        );
      }
      applySplitRatioDom(initialSplitRatio);
    }, [initialSplitRatio]);

    // Smoothly rotate apparel between front (0 rad) and back (PI rad), or set isometric angle for CAD parts
    useEffect(() => {
      if (spec.category === 'tshirt') {
        targetRotRef.current = {
          x: 0.04,
          y: viewSide === 'back' ? Math.PI : 0.14,
        };
      } else if (spec.category === 'cnc') {
        targetRotRef.current = { x: 0.28, y: 0.52 };
      } else {
        targetRotRef.current = { x: 0.22, y: 0.48 };
      }
      requestRenderRef.current();
    }, [spec.category, viewSide]);

    // Imperative 2x PNG export for "Download preview (PNG)"
    useImperativeHandle(ref, () => ({
      exportPng2x: (filename = `Masna3ak_${spec.category}_preview_2x.png`) => {
        if (webglUnavailable && fallbackCanvasRef.current) {
          const url = fallbackCanvasRef.current.toDataURL('image/png');
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          a.click();
          return;
        }

        const renderer = rendererRef.current;
        const scene = sceneRef.current;
        const camera = cameraRef.current;
        const container = viewportRef.current;
        if (!renderer || !scene || !camera || !container) return;

        const baseW = container.clientWidth || 520;
        const baseH = container.clientHeight || 420;
        const prevPixelRatio = renderer.getPixelRatio();

        renderer.setPixelRatio(2);
        renderer.setSize(baseW, baseH, false);
        renderer.render(scene, camera);

        const dataUrl = renderer.domElement.toDataURL('image/png');
        renderer.setPixelRatio(prevPixelRatio);
        renderer.setSize(baseW, baseH, false);
        renderer.render(scene, camera);

        const link = document.createElement('a');
        link.href = dataUrl;
        link.download = filename;
        link.click();
      },
    }));

    // 1. Initialize SINGLE persistent WebGLRenderer + cached PMREM environment once on mount
    useEffect(() => {
      const container = viewportRef.current;
      if (!container) return;

      while (container.firstChild) {
        container.removeChild(container.firstChild);
      }

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: true,
          alpha: true,
          preserveDrawingBuffer: false,
          powerPreference: 'high-performance',
        });
      } catch {
        setWebglUnavailable(true);
        return;
      }

      const width = container.clientWidth || 540;
      const heightPx = container.clientHeight || 360;

      // Cap pixel ratio to 1.5 to prevent high-DPI laptop fill-rate stutter
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(width, heightPx, false);
      renderer.shadowMap.autoUpdate = false;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.localClippingEnabled = Boolean(splitLens);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      if (!frameless) {
        scene.background = new THREE.Color(0xfaf7f2);
      }

      const camera = new THREE.PerspectiveCamera(34, width / heightPx, 0.1, 60);
      camera.position.set(0, 0.52, 4.45);
      camera.lookAt(0, -0.04, 0);

      rendererRef.current = renderer;
      sceneRef.current = scene;
      cameraRef.current = camera;

      // Cached Studio Softbox Environment Reflections (created ONCE per stage lifecycle)
      const envTarget = buildStudioSoftboxEnvironment(renderer);
      scene.environment = envTarget.texture;

      const ambient = new THREE.AmbientLight(0xfffcf7, 0.36);
      const keyLight = new THREE.DirectionalLight(0xffffff, 1.85);
      keyLight.position.set(3.8, 6.2, 4.6);

      const fillLight = new THREE.DirectionalLight(0xf6efe4, 0.82);
      fillLight.position.set(-4.5, 2.4, 3.2);

      const rimLight = new THREE.DirectionalLight(0xeef4ff, 1.65);
      rimLight.position.set(-2.6, 4.2, -4.8);

      scene.add(ambient, keyLight, fillLight, rimLight);

      const shadowTex = createContactShadowTexture();
      const shadowGeo = new THREE.PlaneGeometry(3.2, 3.2);
      const shadowMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.92,
      });
      const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
      shadowPlane.rotation.x = -Math.PI / 2;
      shadowPlane.position.y = -0.96;
      scene.add(shadowPlane);
      shadowPlaneRef.current = shadowPlane;

      const rootGroup = new THREE.Group();
      scene.add(rootGroup);
      rootGroupRef.current = rootGroup;

      let isIntersecting = true;
      let rafId = 0;
      let isLoopRunning = false;
      let dirty = true;
      let sweepPhase = 0;
      let lastTick = performance.now();

      const updateSplitPlanes = (ratio: number) => {
        if (!splitLens) return;
        const vFovRad = (camera.fov * Math.PI) / 180;
        const visibleHeight = 2 * Math.tan(vFovRad / 2) * camera.position.z;
        const visibleWidth = visibleHeight * camera.aspect;
        const splitWorldX = (ratio - 0.5) * visibleWidth;
        realClipPlaneRef.current.constant = -splitWorldX;
        cadClipPlaneRef.current.constant = splitWorldX;
      };

      const projectPinCoords = new THREE.Vector3();
      const updateProjectedPinsDom = () => {
        const active = activeBuiltRef.current;
        if (!active || !active.hotspots.length || (!showHotspotPulseRef.current && !splitLens)) {
          return;
        }
        for (let i = 0; i < active.hotspots.length; i++) {
          const el = pinRefs.current[i];
          if (!el) continue;
          const h = active.hotspots[i];
          projectPinCoords.set(h.pos[0], h.pos[1], h.pos[2]).multiplyScalar(active.uniformScale);
          projectPinCoords.applyEuler(rootGroup.rotation);
          projectPinCoords.project(camera);
          const xPct = Math.min(88, Math.max(12, (projectPinCoords.x * 0.5 + 0.5) * 100));
          const yPct = Math.min(86, Math.max(14, (-projectPinCoords.y * 0.5 + 0.5) * 100));
          el.style.left = `${xPct.toFixed(2)}%`;
          el.style.top = `${yPct.toFixed(2)}%`;
        }
      };

      const step = () => {
        isLoopRunning = false;
        if (!isIntersecting || document.hidden || pausedRef.current) return;

        const now = performance.now();
        const dt = Math.min(0.05, (now - lastTick) / 1000);
        lastTick = now;

        const allowMotion = !reducedMotionRef.current;
        const curSpec = specRef.current;

        if (allowMotion && autoTurntableRef.current && !isOrbitDraggingRef.current) {
          targetRotRef.current.y += dt * (curSpec.category === 'tshirt' ? 0.18 : 0.3);
          dirty = true;
        }

        if (
          allowMotion &&
          splitLens &&
          autoSweepSplitRef.current &&
          !isDraggingSplitRef.current &&
          !isOrbitDraggingRef.current &&
          !isHoveredRef.current
        ) {
          sweepPhase += dt * 0.65;
          const nextRatio = 0.44 + Math.sin(sweepPhase) * 0.18;
          applySplitRatioDom(nextRatio);
          dirty = true;
        }

        const goalX = targetRotRef.current.x + hoverParallaxRef.current.y * 0.12;
        const goalY = targetRotRef.current.y + hoverParallaxRef.current.x * 0.18;

        const dx = goalX - rootGroup.rotation.x;
        const dy = goalY - rootGroup.rotation.y;

        if (Math.abs(dx) > 0.0006 || Math.abs(dy) > 0.0006) {
          rootGroup.rotation.x += dx * 0.14;
          rootGroup.rotation.y += dy * 0.14;
          dirty = true;
        } else {
          rootGroup.rotation.x = goalX;
          rootGroup.rotation.y = goalY;
        }

        updateSplitPlanes(splitRatioRef.current);
        renderer.render(scene, camera);
        updateProjectedPinsDom();

        const keepAnimating =
          dirty ||
          (allowMotion && autoTurntableRef.current) ||
          (allowMotion &&
            splitLens &&
            autoSweepSplitRef.current &&
            !isHoveredRef.current &&
            !isDraggingSplitRef.current);

        dirty = false;
        if (keepAnimating && !pausedRef.current) {
          scheduleFrame();
        }
      };

      const scheduleFrame = () => {
        if (!isLoopRunning && isIntersecting && !document.hidden && !pausedRef.current) {
          isLoopRunning = true;
          lastTick = performance.now();
          rafId = requestAnimationFrame(step);
        }
      };

      requestRenderRef.current = () => {
        dirty = true;
        scheduleFrame();
      };

      const io = new IntersectionObserver(
        (entries) => {
          isIntersecting = Boolean(entries[0]?.isIntersecting);
          if (isIntersecting && !pausedRef.current) {
            dirty = true;
            scheduleFrame();
          }
        },
        { threshold: 0.05 }
      );
      io.observe(container);

      const onVisibility = () => {
        if (!document.hidden && !pausedRef.current) {
          dirty = true;
          scheduleFrame();
        }
      };
      document.addEventListener('visibilitychange', onVisibility);

      const ro = new ResizeObserver(() => {
        const w = Math.max(1, container.clientWidth || 540);
        const h = Math.max(1, container.clientHeight || 360);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
        renderer.setSize(w, h, false);
        dirty = true;
        scheduleFrame();
      });
      ro.observe(container);

      scheduleFrame();

      return () => {
        cancelAnimationFrame(rafId);
        if (pendingPointerRafRef.current) cancelAnimationFrame(pendingPointerRafRef.current);
        io.disconnect();
        ro.disconnect();
        document.removeEventListener('visibilitychange', onVisibility);

        if (activeBuiltRef.current) {
          for (const d of activeBuiltRef.current.disposables) d.dispose();
          activeBuiltRef.current = null;
        }
        shadowTex.dispose();
        shadowGeo.dispose();
        shadowMat.dispose();
        envTarget.dispose();
        renderer.dispose();
        rendererRef.current = null;
        sceneRef.current = null;
        cameraRef.current = null;
        rootGroupRef.current = null;
        while (container.firstChild) {
          container.removeChild(container.firstChild);
        }
      };
    }, [frameless, splitLens]);

    // 2. Swap ONLY the 3D showcase model inside rootGroup when spec changes (reuses WebGL context & envMap)
    useEffect(() => {
      const rootGroup = rootGroupRef.current;
      const shadowPlane = shadowPlaneRef.current;
      const renderer = rendererRef.current;
      if (!rootGroup || !shadowPlane) return;

      // Clear and dispose previous showcase assembly
      while (rootGroup.children.length > 0) {
        rootGroup.remove(rootGroup.children[0]);
      }
      if (activeBuiltRef.current) {
        for (const d of activeBuiltRef.current.disposables) d.dispose();
        activeBuiltRef.current = null;
      }

      const activeClipPlanes = splitLens ? [realClipPlaneRef.current] : undefined;
      const built = buildAssemblyForSpec(spec, activeClipPlanes);
      setCallouts(built.callouts);
      setHotspotMeta(
        built.hotspots.map((h) => ({ labelEn: h.labelEn, labelAr: h.labelAr }))
      );

      built.group.updateMatrixWorld(true);
      const bbox = new THREE.Box3().setFromObject(built.group);
      const sizeVec = new THREE.Vector3();
      bbox.getSize(sizeVec);

      const maxDim = Math.max(sizeVec.x, sizeVec.y, sizeVec.z) || 1;
      const targetSpan = spec.category === 'tshirt' ? 2.15 : 2.28;
      const uniformScale = targetSpan / maxDim;
      built.group.scale.multiplyScalar(uniformScale);
      built.group.updateMatrixWorld(true);

      const scaledBox = new THREE.Box3().setFromObject(built.group);
      const scaledCenter = new THREE.Vector3();
      scaledBox.getCenter(scaledCenter);
      built.group.position.x -= scaledCenter.x;
      built.group.position.z -= scaledCenter.z;
      const desiredBottomY = spec.category === 'tshirt' ? -0.9 : -0.78;
      built.group.position.y += desiredBottomY - scaledBox.min.y;
      shadowPlane.position.y = desiredBottomY - 0.05;

      if (spec.category === 'tshirt') {
        shadowPlane.scale.set(0.84, 0.36, 1);
      } else {
        shadowPlane.scale.set(0.92, 0.84, 1);
      }

      rootGroup.add(built.group);

      const allDisposables = [...built.disposables];
      if (splitLens) {
        const cadClone = buildCadInspectionClone(
          built.group,
          spec,
          [cadClipPlaneRef.current],
          allDisposables
        );
        rootGroup.add(cadClone);
      }

      rootGroup.rotation.set(targetRotRef.current.x, targetRotRef.current.y, 0);

      activeBuiltRef.current = {
        group: built.group,
        disposables: allDisposables,
        hotspots: built.hotspots,
        uniformScale,
      };

      if (renderer) {
        renderer.shadowMap.needsUpdate = true;
      }
      requestRenderRef.current();
    }, [spec, splitLens]);

    // Wake or pause rAF cleanly when paused toggles without destroying WebGL context
    useEffect(() => {
      if (!paused) {
        requestRenderRef.current();
      }
    }, [paused]);

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (!interactive || paused) return;
      isOrbitDraggingRef.current = true;
      prevPointerRef.current = { x: e.clientX, y: e.clientY };
      e.currentTarget.setPointerCapture(e.pointerId);
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      if (paused) return;
      const target = e.currentTarget;
      const clientX = e.clientX;
      const clientY = e.clientY;

      if (pendingPointerRafRef.current) return;
      pendingPointerRafRef.current = requestAnimationFrame(() => {
        pendingPointerRafRef.current = 0;
        const rect = target.getBoundingClientRect();
        const nx = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
        const ny = ((clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;

        if (isDraggingSplitRef.current && splitLens) {
          const nextRatio = Math.min(
            0.88,
            Math.max(0.12, (clientX - rect.left) / Math.max(1, rect.width))
          );
          applySplitRatioDom(nextRatio);
          requestRenderRef.current();
          return;
        }

        if (isOrbitDraggingRef.current && interactive) {
          const dx = clientX - prevPointerRef.current.x;
          const dy = clientY - prevPointerRef.current.y;
          targetRotRef.current.y += dx * 0.011;
          targetRotRef.current.x = Math.max(
            -0.55,
            Math.min(0.65, targetRotRef.current.x + dy * 0.009)
          );
          prevPointerRef.current = { x: clientX, y: clientY };
          requestRenderRef.current();
          return;
        }

        if (!reducedMotionRef.current) {
          hoverParallaxRef.current = { x: nx, y: ny };
          requestRenderRef.current();
        }
      });
    };

    const handlePointerUp = () => {
      isOrbitDraggingRef.current = false;
      if (isDraggingSplitRef.current) {
        isDraggingSplitRef.current = false;
        requestRenderRef.current();
      }
    };

    const handlePointerLeave = () => {
      isOrbitDraggingRef.current = false;
      isDraggingSplitRef.current = false;
      isHoveredRef.current = false;
      hoverParallaxRef.current = { x: 0, y: 0 };
      requestRenderRef.current();
    };

    const disclaimerText =
      language === 'ar' ? CONCEPT_PREVIEW_DISCLAIMER.ar : CONCEPT_PREVIEW_DISCLAIMER.en;

    return (
      <div
        ref={stageRootRef}
        dir="ltr"
        className={`relative select-none ${
          frameless
            ? 'bg-transparent'
            : 'rounded-2xl bg-canvas border border-outline-variant overflow-hidden'
        } ${className}`}
        onMouseEnter={() => {
          isHoveredRef.current = true;
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerLeave}
      >
        {webglUnavailable ? (
          <PreviewFallback2D
            spec={spec}
            height={height}
            viewSide={viewSide}
            canvasRefOut={fallbackCanvasRef}
          />
        ) : (
          <div
            ref={viewportRef}
            className={`w-full ${interactive ? 'cursor-grab active:cursor-grabbing' : ''}`}
            style={{ height, touchAction: 'pan-y' }}
            role="img"
            aria-label={
              language === 'ar'
                ? `معاينة ثلاثية الأبعاد تفاعلية لتصميم ${spec.category}`
                : `Interactive 3D studio preview for ${spec.category} concept`
            }
          />
        )}

        {/* Real-time CAD-to-Product Draggable Split Lens Divider (DOM-ref driven, 0 React re-renders) */}
        {splitLens && !webglUnavailable && (
          <div
            ref={dividerElRef}
            className="absolute inset-y-4 z-20 pointer-events-none"
            style={{ left: 'var(--split-pct, 42%)' }}
          >
            {/* Crisp 1px Burgundy Hairline */}
            <div className="w-[1.5px] h-full bg-burgundy/75 -translate-x-1/2" />

            {/* Top Split Labels */}
            <div
              dir="ltr"
              className="absolute top-0 -translate-x-1/2 flex items-center gap-2 whitespace-nowrap text-[10px] font-mono font-bold"
            >
              <span className="px-2 py-0.5 rounded-full bg-white/95 border border-outline-variant text-burgundy shadow-subtle">
                {language === 'ar' ? 'فحص CAD' : 'CAD + DFM'}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-burgundy text-white shadow-subtle">
                {language === 'ar' ? 'منتج حقيقي' : 'REAL PART'}
              </span>
            </div>

            {/* Draggable Handle Pill */}
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                isDraggingSplitRef.current = true;
              }}
              aria-label={
                language === 'ar'
                  ? 'اسحب للمقارنة بين المخطط الهندسي والمنتج المصنع'
                  : 'Drag to compare CAD mesh and manufactured finish'
              }
              className="pointer-events-auto touch-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-white border border-burgundy text-burgundy shadow-elevated flex items-center justify-center cursor-ew-resize hover:bg-burgundy hover:text-white transition-colors"
            >
              <MoveHorizontal className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Technical Tolerance Hotspot Pins (Coordinates updated via DOM refs) */}
        {(showHotspotPulse || splitLens) &&
          spec.category === 'cnc' &&
          hotspotMeta.map((pin, idx) => (
            <div
              key={idx}
              ref={(el) => {
                pinRefs.current[idx] = el;
              }}
              className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2 flex items-center gap-1.5"
              style={{ left: '50%', top: '50%' }}
            >
              <span className="relative flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-burgundy opacity-40" />
                <span className="relative inline-flex rounded-full h-3 w-3 bg-burgundy ring-2 ring-white" />
              </span>
              <span className="hidden sm:inline-block px-2 py-0.5 rounded-md bg-white/95 border border-outline-variant text-[10px] font-mono text-charcoal shadow-subtle whitespace-nowrap">
                {language === 'ar' ? pin.labelAr : pin.labelEn}
              </span>
            </div>
          ))}

        {/* Rotate / Drag Hint */}
        {showRotateHint && (
          <div className="pointer-events-none absolute top-2.5 right-2.5 rtl:left-2.5 rtl:right-auto px-2 py-1 rounded-full bg-white/90 border border-outline-variant text-[10px] font-heading font-semibold text-charcoal-muted inline-flex items-center gap-1">
            <RotateCw className="w-3 h-3 text-burgundy" />
            <span>{language === 'ar' ? 'اسحب للتدوير' : 'Drag to inspect'}</span>
          </div>
        )}

        {/* Technical Dimension Callouts (Docked cleanly in bottom band below model) */}
        {showDimensionCallouts && callouts && (
          <div className="px-3 py-2 bg-white/90 border-t border-outline-variant/70 flex flex-wrap items-center justify-between gap-1.5">
            <span
              dir="ltr"
              className="px-2 py-0.5 rounded-md bg-canvas border border-outline-variant text-[10px] font-mono text-charcoal tabular-nums"
            >
              {language === 'ar' ? callouts.primaryAr : callouts.primaryEn}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-burgundy-container/60 border border-burgundy/15 text-[10px] font-mono text-burgundy">
              {language === 'ar' ? callouts.secondaryAr : callouts.secondaryEn}
            </span>
          </div>
        )}

        {/* Mandatory Subtle IP / Concept Preview Disclaimer */}
        {showDisclaimer && (
          <div className="px-3 py-1.5 bg-canvas/90 border-t border-outline-variant/50 text-center">
            <span className="text-[10px] text-charcoal-muted font-sans">
              {disclaimerText}
            </span>
          </div>
        )}
      </div>
    );
  }
);

PreviewStage.displayName = 'PreviewStage';

export default PreviewStage;
