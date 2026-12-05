import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RotateCcw, Play, Pause, AlertCircle, Tag } from 'lucide-react';
import { BrainRegionId, BrainRegionTelemetry } from '../types.js';

interface BrainAnatomy3DProps {
  regions: BrainRegionTelemetry[];
  activeRegions: BrainRegionId[];
  selectedRegionId: BrainRegionId | null;
  thoughtIntensity: number; // 0..100
  worldBuilderMasteryPct?: number;
  backgroundSessionCount?: number;
  onSelectRegion: (id: BrainRegionId) => void;
}

type CameraPresetId = 'perspective' | 'frontal' | 'limbic' | 'top';

interface RegionAnchorMeta {
  id: BrainRegionId;
  shortLabel: string;
  position: [number, number, number];
  color: string;
  radius: number;
}

const REGION_NODES: RegionAnchorMeta[] = [
  { id: 'prefrontal_cortex', shortLabel: 'Prefrontal', position: [0.0, 0.56, 1.08], color: '#f59e0b', radius: 0.14 },
  { id: 'broca_area', shortLabel: 'Broca', position: [-0.88, 0.16, 0.52], color: '#fb923c', radius: 0.11 },
  { id: 'wernicke_area', shortLabel: 'Wernicke', position: [-0.96, 0.12, -0.35], color: '#38bdf8', radius: 0.11 },
  { id: 'parietal_lobe', shortLabel: 'Parietal', position: [0.46, 0.88, -0.24], color: '#22d3ee', radius: 0.13 },
  { id: 'occipital_lobe', shortLabel: 'Occipital', position: [0.0, 0.22, -1.16], color: '#818cf8', radius: 0.13 },
  { id: 'thalamus', shortLabel: 'Thalamus', position: [0.0, 0.08, 0.06], color: '#fbbf24', radius: 0.15 },
  { id: 'hippocampus', shortLabel: 'Hippocampus', position: [0.58, -0.18, 0.08], color: '#10b981', radius: 0.12 },
  { id: 'amygdala', shortLabel: 'Amygdala', position: [-0.52, -0.24, 0.28], color: '#f43f5e', radius: 0.11 },
  { id: 'basal_ganglia', shortLabel: 'Basal Ganglia', position: [0.54, 0.16, 0.28], color: '#a78bfa', radius: 0.11 },
  { id: 'cerebellum', shortLabel: 'Cerebellum', position: [0.0, -0.58, -0.78], color: '#2dd4bf', radius: 0.14 },
  { id: 'brainstem', shortLabel: 'Brainstem', position: [0.0, -0.96, -0.16], color: '#60a5fa', radius: 0.12 },
];

const CAMERA_PRESETS: Record<CameraPresetId, { label: string; pos: [number, number, number]; target: [number, number, number] }> = {
  perspective: { label: '3D Orbit', pos: [2.55, 1.05, 3.05], target: [0, 0, 0] },
  frontal: { label: 'Frontal', pos: [0.0, 0.35, 3.65], target: [0, 0.08, 0.1] },
  limbic: { label: 'Limbic Core', pos: [1.9, -0.1, 1.85], target: [0, -0.05, 0] },
  top: { label: 'Top Cortex', pos: [0.02, 3.65, 0.65], target: [0, 0, 0] },
};

function normPct(value: number | undefined): number {
  const n = Number(value ?? 50);
  if (!Number.isFinite(n)) return 50;
  return n > 0 && n <= 1 ? Math.round(n * 100) : Math.max(0, Math.min(100, Math.round(n)));
}

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl =
      (probe.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (probe.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) return false;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (!dbg) return false;
    const name = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(name);
  } catch {
    return false;
  }
}

function createCorticalTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 512, 512);
    grad.addColorStop(0, '#2a2252');
    grad.addColorStop(0.5, '#1f1940');
    grad.addColorStop(1, '#161b3a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Stylized neural contour lines & subtle sulci veins
    ctx.strokeStyle = 'rgba(129, 140, 248, 0.24)';
    ctx.lineWidth = 1.6;
    for (let y = 16; y < 512; y += 24) {
      ctx.beginPath();
      for (let x = 0; x <= 512; x += 16) {
        const wave = Math.sin(x * 0.032 + y * 0.04) * 7 + Math.cos(x * 0.015 - y * 0.02) * 4;
        if (x === 0) ctx.moveTo(x, y + wave);
        else ctx.lineTo(x, y + wave);
      }
      ctx.stroke();
    }

    // Subtle spatial coordinate dots
    ctx.fillStyle = 'rgba(245, 158, 11, 0.28)';
    for (let gx = 32; gx < 512; gx += 64) {
      for (let gy = 32; gy < 512; gy += 64) {
        ctx.beginPath();
        ctx.arc(gx, gy, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse(obj => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach(m => m.dispose());
    } else if (mat) {
      mat.dispose();
    }
  });
}

export const BrainAnatomy3D: React.FC<BrainAnatomy3DProps> = ({
  regions,
  activeRegions,
  selectedRegionId,
  thoughtIntensity,
  worldBuilderMasteryPct = 82,
  backgroundSessionCount = 0,
  onSelectRegion,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const markerRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const activeSetRef = useRef<Set<BrainRegionId>>(new Set(activeRegions));
  const selectedRef = useRef<BrainRegionId | null>(selectedRegionId);
  const intensityRef = useRef<number>(thoughtIntensity);
  const autoRotateRef = useRef<boolean>(true);
  const showLabelsRef = useRef<boolean>(true);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const desiredCameraPosRef = useRef<THREE.Vector3 | null>(null);
  const desiredTargetPosRef = useRef<THREE.Vector3 | null>(null);

  const [autoOrbit, setAutoOrbit] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('perspective');
  const [hoveredRegionId, setHoveredRegionId] = useState<BrainRegionId | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    activeSetRef.current = new Set(activeRegions);
  }, [activeRegions]);

  useEffect(() => {
    selectedRef.current = selectedRegionId;
  }, [selectedRegionId]);

  useEffect(() => {
    intensityRef.current = thoughtIntensity;
  }, [thoughtIntensity]);

  useEffect(() => {
    autoRotateRef.current = autoOrbit;
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoOrbit;
    }
  }, [autoOrbit]);

  useEffect(() => {
    showLabelsRef.current = showLabels;
  }, [showLabels]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer | null = null;
    let pmremGenerator: THREE.PMREMGenerator | null = null;
    let envRenderTarget: THREE.WebGLRenderTarget | null = null;
    let corticalTexture: THREE.CanvasTexture | null = null;
    let controls: OrbitControls | null = null;
    let rafId = 0;
    let resizeObserver: ResizeObserver | null = null;
    let disposed = false;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#07070c');
    scene.fog = new THREE.FogExp2('#07070c', 0.11);

    const width = Math.max(300, container.clientWidth);
    const height = Math.max(320, container.clientHeight);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 40);
    camera.position.set(2.55, 1.05, 3.05);
    cameraRef.current = camera;

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    container.insertBefore(canvas, container.firstChild);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFailed(true);
    };
    const handleContextRestored = () => {
      setWebglFailed(false);
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    pmremGenerator = new THREE.PMREMGenerator(renderer);
    envRenderTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRenderTarget.texture;
    scene.environmentIntensity = 0.68;

    // Warm key + cool sky rim + ground hemisphere lighting
    const hemiLight = new THREE.HemisphereLight('#93c5fd', '#1e1b4b', 0.85);
    scene.add(hemiLight);
    const keyLight = new THREE.DirectionalLight('#fde68a', 1.9);
    keyLight.position.set(4, 5, 4);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight('#38bdf8', 1.2);
    rimLight.position.set(-4, -2, -4);
    scene.add(rimLight);

    // Sculpted 3D Anatomical Brain Group
    const brainGroup = new THREE.Group();
    scene.add(brainGroup);

    corticalTexture = createCorticalTexture();
    corticalTexture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    const cortexShellMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#342a63'),
      map: corticalTexture,
      emissive: new THREE.Color('#1d1740'),
      emissiveIntensity: 0.36,
      roughness: 0.32,
      metalness: 0.1,
      clearcoat: 0.45,
      clearcoatRoughness: 0.25,
      transmission: isSoftwareGl ? 0 : 0.3,
      transparent: true,
      opacity: isSoftwareGl ? 0.56 : 0.64,
      ior: 1.4,
    });

    const gyriWireMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#6366f1'),
      wireframe: true,
      transparent: true,
      opacity: 0.16,
    });

    const buildHemisphere = (side: -1 | 1) => {
      const geo = new THREE.SphereGeometry(0.86, 32, 24);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i);
        let y = pos.getY(i);
        let z = pos.getZ(i);

        // Anterior-posterior elongation + sculpted cortical sulci/gyri ridges
        z *= 1.38;
        y *= 0.96;
        x *= 0.72;

        // Flatten medial longitudinal fissure
        if (side < 0 && x > 0) x *= 0.13;
        if (side > 0 && x < 0) x *= 0.13;

        // Taper prefrontal pole & broaden parietal-occipital dome
        if (z > 0) {
          x *= 1 - z * 0.12;
        }
        if (y < -0.24 && z > -0.2) {
          y += 0.08 * Math.sin(z * 2.4);
        }

        const gyri =
          Math.sin(x * 10.0 + z * 6.5) *
          Math.cos(y * 8.8 - z * 4.2) *
          0.038;
        pos.setXYZ(i, x + side * 0.44 + gyri * side, y + 0.14 + gyri * 0.5, z + gyri * 0.6);
      }
      geo.computeVertexNormals();

      const mesh = new THREE.Mesh(geo, cortexShellMat);
      const wire = new THREE.Mesh(geo, gyriWireMat);
      wire.scale.setScalar(1.012);
      brainGroup.add(mesh);
      brainGroup.add(wire);
    };

    buildHemisphere(-1);
    buildHemisphere(1);

    // Corpus Callosum Commissure Bridge (Left <-> Right Hemisphere Sync)
    const callosumCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.34, 0.2, 0.42),
      new THREE.Vector3(0.0, 0.34, 0.15),
      new THREE.Vector3(0.0, 0.32, -0.22),
      new THREE.Vector3(0.34, 0.18, 0.42),
    ]);
    const callosumGeo = new THREE.TubeGeometry(callosumCurve, 24, 0.058, 10, false);
    const callosumMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#c4b5fd'),
      emissive: new THREE.Color('#7c3aed'),
      emissiveIntensity: 0.45,
      roughness: 0.3,
      metalness: 0.18,
      transparent: true,
      opacity: 0.85,
    });
    brainGroup.add(new THREE.Mesh(callosumGeo, callosumMat));

    // Thalamic Limbic Halo Ring (World-Builder Memory & Acting Resonance)
    const limbicRingGeo = new THREE.TorusGeometry(0.56, 0.016, 10, 64);
    const limbicRingMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#34d399'),
      emissive: new THREE.Color('#10b981'),
      emissiveIntensity: 0.55,
      roughness: 0.25,
      transparent: true,
      opacity: 0.65,
    });
    const limbicRing = new THREE.Mesh(limbicRingGeo, limbicRingMat);
    limbicRing.position.set(0, 0.04, 0.06);
    limbicRing.rotation.x = Math.PI / 2.6;
    limbicRing.rotation.y = 0.18;
    brainGroup.add(limbicRing);

    // Cerebellum (bilobed striated posterior base)
    const cerebellumMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#134e4a'),
      emissive: new THREE.Color('#0f766e'),
      emissiveIntensity: 0.36,
      roughness: 0.4,
      metalness: 0.18,
      transparent: true,
      opacity: 0.8,
    });
    const cereGeo = new THREE.SphereGeometry(0.42, 24, 18);
    const cerePos = cereGeo.attributes.position;
    for (let i = 0; i < cerePos.count; i++) {
      const x = cerePos.getX(i) * 1.45;
      const y = cerePos.getY(i) * 0.72 + Math.sin(cerePos.getY(i) * 26) * 0.015;
      const z = cerePos.getZ(i) * 0.92;
      cerePos.setXYZ(i, x, y - 0.58, z - 0.78);
    }
    cereGeo.computeVertexNormals();
    brainGroup.add(new THREE.Mesh(cereGeo, cerebellumMat));

    // Brainstem column
    const stemMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1e3a8a'),
      emissive: new THREE.Color('#1d4ed8'),
      emissiveIntensity: 0.34,
      roughness: 0.38,
      metalness: 0.22,
      transparent: true,
      opacity: 0.82,
    });
    const stemGeo = new THREE.CylinderGeometry(0.18, 0.13, 0.86, 18);
    const stemMesh = new THREE.Mesh(stemGeo, stemMat);
    stemMesh.position.set(0, -0.82, -0.18);
    stemMesh.rotation.x = 0.28;
    brainGroup.add(stemMesh);

    // Outer Spatial World-Builder Coordinate Rings
    const ringGeo = new THREE.TorusGeometry(1.58, 0.009, 8, 96);
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#f59e0b'),
      transparent: true,
      opacity: 0.24,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = Math.PI / 2.25;
    brainGroup.add(ringMesh);

    const meridianGeo = new THREE.TorusGeometry(1.66, 0.006, 8, 96);
    const meridianMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#38bdf8'),
      transparent: true,
      opacity: 0.18,
    });
    const meridianMesh = new THREE.Mesh(meridianGeo, meridianMat);
    meridianMesh.rotation.y = Math.PI / 4;
    meridianMesh.rotation.x = Math.PI / 3;
    brainGroup.add(meridianMesh);

    // Region glowing nodes + synaptic neural tubes
    const nodeMeshes = new Map<
      BrainRegionId,
      { core: THREE.Mesh; mat: THREE.MeshStandardMaterial; anchor: THREE.Vector3; baseRadius: number }
    >();
    const impulseTracks: Array<{
      curve: THREE.CatmullRomCurve3;
      sprite: THREE.Mesh;
      speed: number;
      offset: number;
      targetId: BrainRegionId;
    }> = [];

    const thalamusPos = new THREE.Vector3(0, 0.08, 0.06);
    const impulseGeo = new THREE.SphereGeometry(0.036, 10, 10);

    for (const meta of REGION_NODES) {
      const geo = new THREE.SphereGeometry(meta.radius, 20, 20);
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(meta.color),
        emissive: new THREE.Color(meta.color),
        emissiveIntensity: 0.85,
        roughness: 0.2,
        metalness: 0.18,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(meta.position[0], meta.position[1], meta.position[2]);
      brainGroup.add(mesh);

      nodeMeshes.set(meta.id, {
        core: mesh,
        mat,
        anchor: new THREE.Vector3(meta.position[0], meta.position[1], meta.position[2]),
        baseRadius: meta.radius,
      });

      if (meta.id !== 'thalamus') {
        const end = new THREE.Vector3(meta.position[0], meta.position[1], meta.position[2]);
        const mid = thalamusPos.clone().lerp(end, 0.5);
        mid.y += 0.12;
        const curve = new THREE.CatmullRomCurve3([thalamusPos, mid, end]);
        const tubeGeo = new THREE.TubeGeometry(curve, 20, 0.012, 6, false);
        const tubeMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(meta.color),
          transparent: true,
          opacity: 0.34,
        });
        brainGroup.add(new THREE.Mesh(tubeGeo, tubeMat));

        const impMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color('#fef08a'),
          transparent: true,
          opacity: 0.92,
        });
        const impMesh = new THREE.Mesh(impulseGeo, impMat);
        brainGroup.add(impMesh);
        impulseTracks.push({
          curve,
          sprite: impMesh,
          speed: 0.28 + (impulseTracks.length % 4) * 0.09,
          offset: (impulseTracks.length * 0.17) % 1,
          targetId: meta.id,
        });
      }
    }

    // OrbitControls: Mouse + Mobile 1-finger orbit + 2-finger pinch zoom
    controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.enablePan = false;
    controls.enableZoom = true;
    controls.minDistance = 2.0;
    controls.maxDistance = 6.2;
    controls.autoRotate = autoRotateRef.current;
    controls.autoRotateSpeed = 0.72;
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_ROTATE,
    };
    controlsRef.current = controls;

    // Cancel camera preset glide on user drag/zoom
    const stopPresetGlide = () => {
      desiredCameraPosRef.current = null;
      desiredTargetPosRef.current = null;
    };
    controls.addEventListener('start', stopPresetGlide);

    const projVec = new THREE.Vector3();
    let prevTime = performance.now();
    let elapsed = 0;

    const animate = (now: number) => {
      if (disposed || !renderer) return;
      rafId = requestAnimationFrame(animate);

      const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;
      elapsed += dt;

      // Smooth damped camera preset transitions
      if (desiredCameraPosRef.current && desiredTargetPosRef.current && controls) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredCameraPosRef.current.x, 6, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredCameraPosRef.current.y, 6, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredCameraPosRef.current.z, 6, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, desiredTargetPosRef.current.x, 6, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, desiredTargetPosRef.current.y, 6, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, desiredTargetPosRef.current.z, 6, dt);
        if (camera.position.distanceTo(desiredCameraPosRef.current) < 0.02) {
          desiredCameraPosRef.current = null;
          desiredTargetPosRef.current = null;
        }
      }

      const intensityScale = 0.7 + (intensityRef.current / 100) * 1.8;
      ringMesh.rotation.z = elapsed * 0.08;
      meridianMesh.rotation.z = -elapsed * 0.06;
      controls?.update();

      const canvasW = container.clientWidth || width;
      const canvasH = container.clientHeight || height;

      for (const meta of REGION_NODES) {
        const entry = nodeMeshes.get(meta.id);
        if (!entry) continue;

        const isActive = activeSetRef.current.has(meta.id);
        const isSelected = selectedRef.current === meta.id;

        const pulse =
          1 +
          Math.sin(elapsed * 3.1 * intensityScale + meta.position[0] * 2) *
            (isActive ? 0.18 : 0.07);
        entry.core.scale.setScalar(isSelected ? 1.32 : pulse);
        entry.mat.emissiveIntensity = isSelected ? 2.1 : isActive ? 1.65 : 0.65;

        projVec.copy(entry.anchor);
        projVec.applyMatrix4(brainGroup.matrixWorld);
        projVec.project(camera);

        const markerEl = markerRefs.current[meta.id];
        if (markerEl) {
          const visible = showLabelsRef.current && projVec.z >= -1 && projVec.z <= 1;
          if (!visible) {
            markerEl.style.opacity = '0';
            markerEl.style.pointerEvents = 'none';
          } else {
            const px = (projVec.x * 0.5 + 0.5) * canvasW;
            const py = (-projVec.y * 0.5 + 0.5) * canvasH;
            const clampedX = Math.max(42, Math.min(canvasW - 42, px));
            const clampedY = Math.max(30, Math.min(canvasH - 54, py));
            const depthOpacity = projVec.z > 0.85 ? 0.55 : 1;
            markerEl.style.transform = `translate3d(${clampedX}px, ${clampedY}px, 0) translate(-50%, -18%)`;
            markerEl.style.opacity = String(depthOpacity);
            markerEl.style.pointerEvents = 'auto';
          }
        }
      }

      for (const track of impulseTracks) {
        const activeBoost = activeSetRef.current.has(track.targetId) ? 1.85 : 1.0;
        const t = (elapsed * track.speed * intensityScale * activeBoost + track.offset) % 1;
        track.curve.getPointAt(t, projVec);
        track.sprite.position.copy(projVec);
        const impScale = activeSetRef.current.has(track.targetId) ? 1.35 : 0.72;
        track.sprite.scale.setScalar(impScale);
      }

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    resizeObserver = new ResizeObserver(entries => {
      if (!renderer || !container) return;
      const rect = entries[0]?.contentRect;
      const w = Math.max(280, Math.round(rect?.width || container.clientWidth));
      const h = Math.max(300, Math.round(rect?.height || container.clientHeight));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      controls?.removeEventListener('start', stopPresetGlide);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      controls?.dispose();
      envRenderTarget?.dispose();
      pmremGenerator?.dispose();
      corticalTexture?.dispose();
      disposeObjectTree(brainGroup);
      impulseGeo.dispose();
      renderer?.dispose();
      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
      controlsRef.current = null;
      cameraRef.current = null;
    };
  }, []);

  const regionMap = new Map(regions.map(r => [r.id, r]));
  const hoveredRegion = hoveredRegionId ? regionMap.get(hoveredRegionId) : null;

  const applyCameraPreset = (presetId: CameraPresetId) => {
    setCameraPreset(presetId);
    const preset = CAMERA_PRESETS[presetId];
    desiredCameraPosRef.current = new THREE.Vector3(...preset.pos);
    desiredTargetPosRef.current = new THREE.Vector3(...preset.target);
    if (presetId !== 'perspective') {
      setAutoOrbit(false);
    }
  };

  const handleResetView = () => {
    setAutoOrbit(true);
    applyCameraPreset('perspective');
  };

  if (webglFailed) {
    return (
      <div className="rounded-xl border border-[#242436] bg-[#090910] p-5 space-y-4">
        <div className="flex items-center justify-between text-xs text-amber-300">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4" />
            <span>3D WebGL context unavailable — showing anatomical schematic map</span>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
          {REGION_NODES.map(node => {
            const telemetry = regionMap.get(node.id);
            const pct = normPct(telemetry?.lastSignalStrength);
            const isActive = activeRegions.includes(node.id);
            const isSelected = selectedRegionId === node.id;
            return (
              <button
                key={node.id}
                onClick={() => onSelectRegion(node.id)}
                className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                  isSelected || isActive
                    ? 'bg-amber-500/15 border-amber-500/60'
                    : 'bg-[#12121e] border-[#252538]'
                }`}
              >
                <div className="text-xs font-semibold text-zinc-100">{node.shortLabel}</div>
                <div className="text-lg font-mono font-semibold text-amber-400 tabular-nums mt-0.5">
                  {pct}%
                </div>
                <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                  {telemetry?.computerizedRole}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="relative w-full h-[390px] sm:h-[470px] rounded-xl border border-[#222235] bg-[#07070c] overflow-hidden touch-none select-none"
    >
      {/* Projected 3D->2D Interactive Brain Section Markers & Percentages */}
      {REGION_NODES.map(meta => {
        const telemetry = regionMap.get(meta.id);
        const pct = normPct(telemetry?.lastSignalStrength);
        const isActive = activeRegions.includes(meta.id);
        const isSelected = selectedRegionId === meta.id;

        return (
          <button
            key={meta.id}
            ref={el => {
              markerRefs.current[meta.id] = el;
            }}
            type="button"
            onClick={() => onSelectRegion(meta.id)}
            onMouseEnter={() => setHoveredRegionId(meta.id)}
            onMouseLeave={() => setHoveredRegionId(prev => (prev === meta.id ? null : prev))}
            className="absolute top-0 left-0 z-10 flex flex-col items-center cursor-pointer group focus:outline-none"
            aria-label={`Probe ${telemetry?.name || meta.shortLabel} (${pct}%)`}
          >
            <span className="relative flex items-center justify-center w-4 h-4">
              <span
                className={`w-2.5 h-2.5 rounded-full border border-white/75 transition-transform group-hover:scale-125 ${
                  isSelected ? 'scale-125 ring-2 ring-amber-400' : ''
                }`}
                style={{
                  backgroundColor: meta.color,
                  boxShadow: isActive || isSelected ? `0 0 10px ${meta.color}` : 'none',
                }}
              />
            </span>

            <span
              className={`mt-1 px-1.5 py-0.5 rounded text-[10px] leading-tight text-center transition border ${
                isSelected
                  ? 'bg-[#12121f]/95 border-amber-400 text-amber-200'
                  : isActive
                  ? 'bg-[#0e0e18]/92 border-amber-500/45 text-zinc-100'
                  : 'bg-[#0a0a12]/85 border-[#28283e] text-zinc-300 group-hover:border-zinc-500'
              }`}
            >
              <span className="block font-medium whitespace-nowrap">{meta.shortLabel}</span>
              <span className="block font-mono font-semibold text-amber-400 tabular-nums">
                {pct}%
              </span>
            </span>
          </button>
        );
      })}

      {/* Unboxed Top-Left 3D Architecture Spec Readout */}
      <div className="pointer-events-none absolute top-3 left-3.5 z-20 space-y-0.5 text-[10px] font-mono text-zinc-400">
        <div className="text-amber-300 font-semibold tracking-wide">
          ZARIC 3D CORTEX v4 · WORLD-BUILDER LOCK
        </div>
        <div className="tabular-nums">
          11 Nodes · Corpus Callosum + Limbic Ring · {worldBuilderMasteryPct}% Mastery · {backgroundSessionCount} Daemon Runs
        </div>
      </div>

      {/* Hover Tooltip Overlay (No backdrop-blur over WebGL) */}
      {hoveredRegion && (
        <div className="pointer-events-none absolute top-14 left-3.5 z-20 max-w-xs rounded-xl bg-[#0b0b13]/96 border border-amber-500/45 px-3.5 py-2.5 shadow-xl space-y-1">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-semibold text-zinc-100">{hoveredRegion.name}</span>
            <span className="text-[11px] font-mono text-amber-400 tabular-nums">
              {hoveredRegion.latencyMs ?? 42} ms · {normPct(hoveredRegion.lastSignalStrength)}%
            </span>
          </div>
          <div className="text-[11px] text-zinc-300 leading-snug">
            {hoveredRegion.computerizedRole}
          </div>
          <div className="text-[10px] font-mono text-zinc-400">
            Analog: {hoveredRegion.neurotransmitterAnalog} · Click node to probe
          </div>
        </div>
      )}

      {/* Sleek Single Bottom HUD Dock (No backdrop-blur over WebGL) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center justify-center gap-1 rounded-xl bg-[#0d0d16]/96 border border-[#2a2a40] px-2 py-1.5 max-w-[95%]">
        {(Object.keys(CAMERA_PRESETS) as CameraPresetId[]).map(pid => (
          <button
            key={pid}
            type="button"
            onClick={() => applyCameraPreset(pid)}
            className={`px-2 py-1 rounded-lg text-[10px] font-mono whitespace-nowrap shrink-0 cursor-pointer transition ${
              cameraPreset === pid
                ? 'bg-amber-500 text-black font-semibold'
                : 'text-zinc-300 hover:bg-[#19192a]'
            }`}
          >
            {CAMERA_PRESETS[pid].label}
          </button>
        ))}

        <span className="w-px h-4 bg-[#2a2a40] mx-0.5" />

        <button
          type="button"
          onClick={() => setShowLabels(v => !v)}
          className={`px-2 py-1 rounded-lg text-[10px] font-mono inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
            showLabels ? 'text-cyan-300 bg-[#151524]' : 'text-zinc-400 hover:text-zinc-200'
          }`}
          title="Toggle 3D anatomical labels"
        >
          <Tag className="w-3 h-3" />
          <span>{showLabels ? 'Labels' : 'Hidden'}</span>
        </button>

        <button
          type="button"
          onClick={() => setAutoOrbit(v => !v)}
          className="px-2 py-1 rounded-lg text-[10px] font-mono text-zinc-200 hover:bg-[#19192a] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          title={autoOrbit ? 'Pause 3D orbit' : 'Resume 3D orbit'}
        >
          {autoOrbit ? <Pause className="w-3 h-3 text-amber-400" /> : <Play className="w-3 h-3 text-amber-400" />}
          <span>{autoOrbit ? 'Orbit' : 'Paused'}</span>
        </button>

        <button
          type="button"
          onClick={handleResetView}
          className="px-2 py-1 rounded-lg text-[10px] font-mono text-zinc-200 hover:bg-[#19192a] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          title="Reset 3D camera"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset</span>
        </button>
      </div>
    </div>
  );
};
