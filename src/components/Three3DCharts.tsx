import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Maximize2, RotateCcw, Box, Eye, Layers } from 'lucide-react';

// Detect software WebGL to adapt pixel ratios & shadow maps according to threejs skill instructions
const isSoftwareGl = (() => {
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

// Reusable 2D Canvas texture label generator for 3D Text & Annotations
function createTextTexture(text: string, color = '#ffffff', bgColor = 'rgba(15,23,42,0.85)') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgColor;
    ctx.roundRect(0, 0, 256, 64, 12);
    ctx.fill();
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text.slice(0, 20), 128, 32);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Color palette helper
const PALETTE = ['#4F46E5', '#2563EB', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899', '#06B6D4', '#EF4444'];

// ============================================================================
// 1. THREE.JS 3D OVERVIEW GLOBE & ORBITAL FIELD
// ============================================================================
interface Three3DOverviewGlobeProps {
  categories: { category: string; measure1: number; measure2: number; count: number }[];
  primaryMeasure: string;
  secondaryMeasure: string;
}

export const Three3DOverviewGlobe: React.FC<Three3DOverviewGlobeProps> = ({
  categories,
  primaryMeasure,
  secondaryMeasure,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [hoveredInfo, setHoveredInfo] = useState<{ label: string; val1: number; val2: number } | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const container = containerRef.current;
    const width = container.clientWidth || 800;
    const height = container.clientHeight || 450;

    // 1. Scene setup
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0f172a, 0.015);

    // 2. Camera setup
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.set(0, 8, 22);

    // 3. Renderer setup
    const renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl, alpha: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = !isSoftwareGl;
    container.appendChild(renderer.domElement);

    // 4. Environment map
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // 5. Controls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.maxPolarAngle = Math.PI / 2 + 0.1;

    // 6. Lighting
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    keyLight.position.set(10, 20, 15);
    keyLight.castShadow = !isSoftwareGl;
    scene.add(keyLight);

    const fillLight = new THREE.HemisphereLight(0x38bdf8, 0x0f172a, 1.2);
    scene.add(fillLight);

    // 7. Globe Core Assembly
    const globeGroup = new THREE.Group();
    scene.add(globeGroup);

    // Holographic Core Sphere
    const coreGeo = new THREE.SphereGeometry(4, 32, 32);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.2,
      metalness: 0.8,
      wireframe: true,
      emissive: 0x2563eb,
      emissiveIntensity: 0.25,
    });
    const coreSphere = new THREE.Mesh(coreGeo, coreMat);
    globeGroup.add(coreSphere);

    // Latitude & Longitude Rings
    const ringGeo = new THREE.TorusGeometry(4.2, 0.03, 16, 100);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.6 });
    for (let i = -2; i <= 2; i++) {
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = i * 1.2;
      const scale = Math.cos((i * 1.2) / 4);
      ring.scale.set(scale, scale, 1);
      globeGroup.add(ring);
    }

    // 8. 3D Category Bar Cylinders & Floating Nodes
    const raycastTargets: THREE.Object3D[] = [];
    const maxVal = Math.max(...categories.map((c) => c.measure1), 1);
    const topCats = categories.slice(0, 12);

    topCats.forEach((cat, idx) => {
      const phi = Math.acos(-1 + (2 * idx) / topCats.length);
      const theta = Math.sqrt(topCats.length * Math.PI) * phi;

      const radius = 4.0;
      const x = radius * Math.sin(phi) * Math.cos(theta);
      const y = radius * Math.sin(phi) * Math.sin(theta);
      const z = radius * Math.cos(phi);

      const pos = new THREE.Vector3(x, y, z);
      const normal = pos.clone().normalize();

      const height = Math.max(0.5, (cat.measure1 / maxVal) * 4.5);
      const cylGeo = new THREE.CylinderGeometry(0.2, 0.35, height, 16);
      cylGeo.translate(0, height / 2, 0);

      const colorHex = PALETTE[idx % PALETTE.length];
      const cylMat = new THREE.MeshStandardMaterial({
        color: colorHex,
        metalness: 0.7,
        roughness: 0.2,
        emissive: colorHex,
        emissiveIntensity: 0.2,
      });

      const cyl = new THREE.Mesh(cylGeo, cylMat);
      cyl.position.copy(pos);
      cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
      cyl.userData = { cat, label: cat.category, measure1: cat.measure1, measure2: cat.measure2 };
      globeGroup.add(cyl);
      raycastTargets.push(cyl);

      // Top Satellite Node
      const capGeo = new THREE.SphereGeometry(0.35, 16, 16);
      const capMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: colorHex, emissiveIntensity: 0.8 });
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.copy(pos.clone().add(normal.clone().multiplyScalar(height)));
      cap.userData = cyl.userData;
      globeGroup.add(cap);
      raycastTargets.push(cap);
    });

    // Particle Swarm Ring
    const particleCount = 200;
    const particleGeo = new THREE.BufferGeometry();
    const particlePositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const r = 6 + Math.random() * 3;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI - Math.PI / 2;
      particlePositions[i * 3] = r * Math.cos(theta) * Math.cos(phi);
      particlePositions[i * 3 + 1] = r * Math.sin(phi);
      particlePositions[i * 3 + 2] = r * Math.sin(theta) * Math.cos(phi);
    }
    particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
    const particleMat = new THREE.PointsMaterial({ color: 0x38bdf8, size: 0.12, transparent: true, opacity: 0.7 });
    const particleSystem = new THREE.Points(particleGeo, particleMat);
    globeGroup.add(particleSystem);

    // Ground Plane Contact Shadow
    const shadowGeo = new THREE.PlaneGeometry(24, 24);
    const shadowMat = new THREE.MeshBasicMaterial({ color: 0x030712, transparent: true, opacity: 0.5 });
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -6.5;
    scene.add(shadowPlane);

    // 9. Raycasting for Tooltip Interaction
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    const handlePointerMove = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(mouse, camera);
      const intersects = raycaster.intersectObjects(raycastTargets);
      if (intersects.length > 0) {
        const data = intersects[0].object.userData;
        if (data && data.label) {
          setHoveredInfo({ label: data.label, val1: data.measure1, val2: data.measure2 });
        }
      } else {
        setHoveredInfo(null);
      }
    };

    renderer.domElement.addEventListener('pointermove', handlePointerMove);

    // 10. Animation Loop
    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      globeGroup.rotation.y += 0.003;
      particleSystem.rotation.y -= 0.001;
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!containerRef.current) return;
      const w = containerRef.current.clientWidth;
      const h = containerRef.current.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      cancelAnimationFrame(animId);
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, [categories]);

  return (
    <div className="relative w-full h-[400px] sm:h-[480px] bg-slate-900 rounded-xl overflow-hidden border border-slate-800 shadow-inner group">
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Top Spec Overlay Badge */}
      <div className="absolute top-3 left-3 bg-slate-950/80 backdrop-blur-md border border-slate-800 rounded-lg px-3 py-1.5 text-[11px] font-mono text-slate-300 flex items-center gap-2">
        <Box className="w-3.5 h-3.5 text-blue-400" />
        <span>3D Orbital Geometry</span>
      </div>

      {/* Hover Info HUD */}
      {hoveredInfo && (
        <div className="absolute bottom-4 left-4 bg-slate-950/90 border border-blue-500/40 rounded-lg p-3 text-xs font-mono text-white shadow-xl animate-in fade-in">
          <div className="font-bold text-blue-400 mb-1">{hoveredInfo.label}</div>
          <div>{primaryMeasure}: <span className="font-bold text-white">${hoveredInfo.val1.toLocaleString()}</span></div>
          <div>{secondaryMeasure}: <span className="font-bold text-slate-300">{hoveredInfo.val2.toLocaleString()}</span></div>
        </div>
      )}

      {/* Controls Guidance */}
      <div className="absolute bottom-3 right-3 text-[10px] font-mono text-slate-500 bg-slate-950/60 px-2 py-1 rounded border border-slate-800 pointer-events-none">
        Drag to Rotate • Scroll to Zoom
      </div>
    </div>
  );
};

// ============================================================================
// 2. THREE.JS 3D PARETO 80/20 CHART
// ============================================================================
interface Three3DParetoProps {
  data: { category: string; val: number; cumulativePct: number }[];
  measureName: string;
}

export const Three3DParetoChart: React.FC<Three3DParetoProps> = ({ data, measureName }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState<{ category: string; val: number; cumulativePct: number } | null>(null);

  useEffect(() => {
    if (!containerRef.current || data.length === 0) return;
    const container = containerRef.current;
    const width = container.clientWidth || 800;
    const height = container.clientHeight || 420;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0f172a, 0.02);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.set(0, 6, 16);

    const renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl, alpha: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = !isSoftwareGl;
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;

    const dirLight = new THREE.DirectionalLight(0xffffff, 2.5);
    dirLight.position.set(8, 15, 10);
    scene.add(dirLight);

    const hemiLight = new THREE.HemisphereLight(0x38bdf8, 0x0f172a, 1.2);
    scene.add(hemiLight);

    const chartGroup = new THREE.Group();
    scene.add(chartGroup);

    // Floor Grid Base
    const gridHelper = new THREE.GridHelper(16, 16, 0x3b82f6, 0x1e293b);
    gridHelper.position.y = -0.01;
    chartGroup.add(gridHelper);

    const maxVal = Math.max(...data.map((d) => d.val), 1);
    const count = data.length;
    const totalWidth = 12;
    const barWidth = Math.min(0.8, totalWidth / count - 0.2);
    const startX = -totalWidth / 2 + barWidth / 2;

    const raycastTargets: THREE.Object3D[] = [];
    const curvePoints: THREE.Vector3[] = [];

    data.forEach((d, idx) => {
      const posX = startX + idx * (totalWidth / count);
      const h = Math.max(0.2, (d.val / maxVal) * 5);

      // Extruded 3D Pillar
      const geo = new THREE.BoxGeometry(barWidth, h, barWidth);
      geo.translate(0, h / 2, 0);

      const colorHex = d.cumulativePct <= 80 ? 0x2563eb : 0x64748b;
      const mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        roughness: 0.2,
        metalness: 0.8,
        emissive: colorHex,
        emissiveIntensity: d.cumulativePct <= 80 ? 0.3 : 0.1,
      });

      const bar = new THREE.Mesh(geo, mat);
      bar.position.set(posX, 0, 0);
      bar.userData = d;
      chartGroup.add(bar);
      raycastTargets.push(bar);

      // Pareto Curve Point overhead
      const curveY = (d.cumulativePct / 100) * 5;
      const p = new THREE.Vector3(posX, curveY + 0.5, 0.5);
      curvePoints.push(p);

      // Glowing Node Sphere
      const sphereGeo = new THREE.SphereGeometry(0.18, 16, 16);
      const sphereMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.8,
      });
      const sphere = new THREE.Mesh(sphereGeo, sphereMat);
      sphere.position.copy(p);
      sphere.userData = d;
      chartGroup.add(sphere);
      raycastTargets.push(sphere);
    });

    // 3D Cumulative Pareto Line
    if (curvePoints.length > 1) {
      const curve = new THREE.CatmullRomCurve3(curvePoints);
      const tubeGeo = new THREE.TubeGeometry(curve, 64, 0.06, 8, false);
      const tubeMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.6,
        metalness: 0.9,
      });
      const tube = new THREE.Mesh(tubeGeo, tubeMat);
      chartGroup.add(tube);
    }

    // 80% Threshold Plane Line
    const threshY = (80 / 100) * 5 + 0.5;
    const threshGeo = new THREE.BoxGeometry(totalWidth + 1, 0.03, 0.03);
    const threshMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const threshLine = new THREE.Mesh(threshGeo, threshMat);
    threshLine.position.set(0, threshY, 0.5);
    chartGroup.add(threshLine);

    // Raycasting
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    const handlePointerMove = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(mouse, camera);
      const intersects = raycaster.intersectObjects(raycastTargets);
      if (intersects.length > 0) {
        setHovered(intersects[0].object.userData as any);
      } else {
        setHovered(null);
      }
    };

    renderer.domElement.addEventListener('pointermove', handlePointerMove);

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!containerRef.current) return;
      const w = containerRef.current.clientWidth;
      const h = containerRef.current.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      cancelAnimationFrame(animId);
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, [data]);

  return (
    <div className="relative w-full h-[380px] bg-slate-900 rounded-xl overflow-hidden border border-slate-800 shadow-inner">
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      <div className="absolute top-3 left-3 bg-slate-950/80 backdrop-blur-md border border-slate-800 rounded-lg px-3 py-1.5 text-[11px] font-mono text-slate-300 flex items-center gap-2">
        <Layers className="w-3.5 h-3.5 text-amber-400" />
        <span>3D Pareto 80/20 Distribution Mesh</span>
        <span className="text-amber-400 font-bold">Red Line = 80% Cutoff</span>
      </div>

      {hovered && (
        <div className="absolute bottom-4 left-4 bg-slate-950/90 border border-amber-500/40 rounded-lg p-3 text-xs font-mono text-white shadow-xl">
          <div className="font-bold text-amber-400">{hovered.category}</div>
          <div>{measureName}: <span className="font-bold">${hovered.val.toLocaleString()}</span></div>
          <div>Cumulative: <span className="font-bold text-emerald-400">{hovered.cumulativePct.toFixed(1)}%</span></div>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 3. THREE.JS 3D SCATTER & REGRESSION PLANE CHART
// ============================================================================
interface Three3DScatterProps {
  points: { x: number; y: number; label: string; isOutlier: boolean }[];
  xName: string;
  yName: string;
  correlation: number;
  equation: string;
}

export const Three3DScatterChart: React.FC<Three3DScatterProps> = ({
  points,
  xName,
  yName,
  correlation,
  equation,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState<{ label: string; x: number; y: number; isOutlier: boolean } | null>(null);

  useEffect(() => {
    if (!containerRef.current || points.length === 0) return;
    const container = containerRef.current;
    const width = container.clientWidth || 800;
    const height = container.clientHeight || 420;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0f172a, 0.015);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.set(10, 8, 14);

    const renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl, alpha: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = !isSoftwareGl;
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;

    const dirLight = new THREE.DirectionalLight(0xffffff, 2.5);
    dirLight.position.set(10, 15, 10);
    scene.add(dirLight);

    const hemiLight = new THREE.HemisphereLight(0x38bdf8, 0x0f172a, 1.2);
    scene.add(hemiLight);

    const scatterGroup = new THREE.Group();
    scene.add(scatterGroup);

    // 3D Bounding Box Wireframe
    const boxGeo = new THREE.BoxGeometry(10, 8, 10);
    const boxMat = new THREE.MeshBasicMaterial({ color: 0x334155, wireframe: true });
    const box = new THREE.Mesh(boxGeo, boxMat);
    box.position.set(0, 4, 0);
    scatterGroup.add(box);

    const maxX = Math.max(...points.map((p) => p.x), 1);
    const maxY = Math.max(...points.map((p) => p.y), 1);

    const raycastTargets: THREE.Object3D[] = [];

    // Render Point Cloud
    points.forEach((p, idx) => {
      const px = (p.x / maxX) * 9 - 4.5;
      const py = (p.y / maxY) * 7 + 0.5;
      const pz = (Math.sin(idx) * 4); // Spatial depth distribution

      const sphereGeo = new THREE.SphereGeometry(p.isOutlier ? 0.28 : 0.18, 16, 16);
      const colorHex = p.isOutlier ? 0xef4444 : 0x2563eb;
      const sphereMat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: p.isOutlier ? 0.8 : 0.3,
        roughness: 0.2,
        metalness: 0.8,
      });

      const sphere = new THREE.Mesh(sphereGeo, sphereMat);
      sphere.position.set(px, py, pz);
      sphere.userData = p;
      scatterGroup.add(sphere);
      raycastTargets.push(sphere);
    });

    // 3D Regression Trendline Plane
    const planeGeo = new THREE.PlaneGeometry(9, 6);
    const planeMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.2,
    });
    const regPlane = new THREE.Mesh(planeGeo, planeMat);
    regPlane.position.set(0, 4, 0);
    regPlane.rotation.x = -Math.PI / 4 * (correlation >= 0 ? 1 : -1);
    scatterGroup.add(regPlane);

    // Raycast Tooltips
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    const handlePointerMove = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(mouse, camera);
      const intersects = raycaster.intersectObjects(raycastTargets);
      if (intersects.length > 0) {
        setHovered(intersects[0].object.userData as any);
      } else {
        setHovered(null);
      }
    };

    renderer.domElement.addEventListener('pointermove', handlePointerMove);

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!containerRef.current) return;
      const w = containerRef.current.clientWidth;
      const h = containerRef.current.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      cancelAnimationFrame(animId);
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, [points, correlation]);

  return (
    <div className="relative w-full h-[380px] bg-slate-900 rounded-xl overflow-hidden border border-slate-800 shadow-inner">
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      <div className="absolute top-3 left-3 bg-slate-950/80 backdrop-blur-md border border-slate-800 rounded-lg px-3 py-1.5 text-[11px] font-mono text-slate-300 flex items-center gap-2">
        <Box className="w-3.5 h-3.5 text-blue-400" />
        <span>3D Spatial Scatter Cloud & Regression Plane</span>
        <span className="text-blue-400 font-bold">r = {correlation}</span>
      </div>

      {hovered && (
        <div className="absolute bottom-4 left-4 bg-slate-950/90 border border-blue-500/40 rounded-lg p-3 text-xs font-mono text-white shadow-xl">
          <div className="font-bold text-blue-400">{hovered.label}</div>
          <div>{xName}: <span className="font-bold">{hovered.x.toLocaleString()}</span></div>
          <div>{yName}: <span className="font-bold">{hovered.y.toLocaleString()}</span></div>
          {hovered.isOutlier && <div className="text-red-400 font-bold mt-1">⚠️ Outlier Detection Triggered</div>}
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 4. THREE.JS 3D DONUT & PIE SHARE CHART
// ============================================================================
interface Three3DDonutProps {
  data: { name: string; value: number }[];
}

export const Three3DDonutChart: React.FC<Three3DDonutProps> = ({ data }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState<{ name: string; value: number; pct: string } | null>(null);

  useEffect(() => {
    if (!containerRef.current || data.length === 0) return;
    const container = containerRef.current;
    const width = container.clientWidth || 800;
    const height = container.clientHeight || 380;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.set(0, 7, 11);

    const renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl, alpha: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;

    const dirLight = new THREE.DirectionalLight(0xffffff, 2.5);
    dirLight.position.set(5, 10, 8);
    scene.add(dirLight);

    const hemiLight = new THREE.HemisphereLight(0x38bdf8, 0x0f172a, 1.2);
    scene.add(hemiLight);

    const donutGroup = new THREE.Group();
    scene.add(donutGroup);

    const total = data.reduce((sum, d) => sum + d.value, 0) || 1;
    let currentAngle = 0;
    const innerRadius = 1.8;
    const outerRadius = 3.6;
    const extrudeHeight = 0.8;

    const raycastTargets: THREE.Object3D[] = [];

    data.slice(0, 8).forEach((item, idx) => {
      const angle = (item.value / total) * Math.PI * 2;
      const endAngle = currentAngle + angle;

      // 3D Extruded Shape
      const shape = new THREE.Shape();
      const segments = 32;

      // Outer Arc
      for (let i = 0; i <= segments; i++) {
        const a = currentAngle + (i / segments) * angle;
        const x = Math.cos(a) * outerRadius;
        const y = Math.sin(a) * outerRadius;
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      }

      // Inner Arc backwards
      for (let i = segments; i >= 0; i--) {
        const a = currentAngle + (i / segments) * angle;
        const x = Math.cos(a) * innerRadius;
        const y = Math.sin(a) * innerRadius;
        shape.lineTo(x, y);
      }

      const extrudeSettings = { depth: extrudeHeight, bevelEnabled: true, bevelSegments: 3, steps: 1, bevelSize: 0.08, bevelThickness: 0.08 };
      const geo = new THREE.ExtrudeGeometry(shape, extrudeSettings);

      const colorHex = PALETTE[idx % PALETTE.length];
      const mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        roughness: 0.25,
        metalness: 0.75,
        emissive: colorHex,
        emissiveIntensity: 0.15,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;

      // Offset slice slightly outwards for exploded look
      const midAngle = currentAngle + angle / 2;
      mesh.position.x = Math.cos(midAngle) * 0.15;
      mesh.position.z = -Math.sin(midAngle) * 0.15;

      const pct = `${((item.value / total) * 100).toFixed(1)}%`;
      mesh.userData = { name: item.name, value: item.value, pct };

      donutGroup.add(mesh);
      raycastTargets.push(mesh);

      currentAngle = endAngle;
    });

    // Raycast Tooltips
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    const handlePointerMove = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(mouse, camera);
      const intersects = raycaster.intersectObjects(raycastTargets);
      if (intersects.length > 0) {
        setHovered(intersects[0].object.userData as any);
      } else {
        setHovered(null);
      }
    };

    renderer.domElement.addEventListener('pointermove', handlePointerMove);

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      donutGroup.rotation.y += 0.005;
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!containerRef.current) return;
      const w = containerRef.current.clientWidth;
      const h = containerRef.current.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      cancelAnimationFrame(animId);
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, [data]);

  return (
    <div className="relative w-full h-[360px] bg-slate-900 rounded-xl overflow-hidden border border-slate-800 shadow-inner">
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      <div className="absolute top-3 left-3 bg-slate-950/80 backdrop-blur-md border border-slate-800 rounded-lg px-3 py-1.5 text-[11px] font-mono text-slate-300 flex items-center gap-2">
        <Layers className="w-3.5 h-3.5 text-indigo-400" />
        <span>3D Volume Distribution</span>
      </div>

      {hovered && (
        <div className="absolute bottom-4 left-4 bg-slate-950/90 border border-indigo-500/40 rounded-lg p-3 text-xs font-mono text-white shadow-xl">
          <div className="font-bold text-indigo-400">{hovered.name}</div>
          <div>Share Value: <span className="font-bold">${hovered.value.toLocaleString()}</span></div>
          <div>Percentage: <span className="font-bold text-emerald-400">{hovered.pct}</span></div>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 5. THREE.JS 3D RADAR SPIDER CRYSTAL MESH
// ============================================================================
interface Three3DRadarProps {
  categories: string[];
  series: { name: string; values: number[]; color: string }[];
}

export const Three3DRadarChart: React.FC<Three3DRadarProps> = ({ categories, series }) => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current || categories.length === 0) return;
    const container = containerRef.current;
    const width = container.clientWidth || 800;
    const height = container.clientHeight || 380;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0f172a, 0.02);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.set(0, 7, 10);

    const renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl, alpha: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;

    const dirLight = new THREE.DirectionalLight(0xffffff, 2.5);
    dirLight.position.set(8, 12, 10);
    scene.add(dirLight);

    const hemiLight = new THREE.HemisphereLight(0x38bdf8, 0x0f172a, 1.2);
    scene.add(hemiLight);

    const radarGroup = new THREE.Group();
    scene.add(radarGroup);

    const numSides = categories.length;
    const radius = 4;

    // 3D Spider Grid Rings
    for (let level = 1; level <= 4; level++) {
      const levelRadius = (radius / 4) * level;
      const ringPoints: THREE.Vector3[] = [];
      for (let i = 0; i <= numSides; i++) {
        const angle = (i / numSides) * Math.PI * 2 - Math.PI / 2;
        ringPoints.push(new THREE.Vector3(Math.cos(angle) * levelRadius, 0, Math.sin(angle) * levelRadius));
      }
      const ringGeo = new THREE.BufferGeometry().setFromPoints(ringPoints);
      const ringMat = new THREE.LineBasicMaterial({ color: level === 4 ? 0x38bdf8 : 0x334155, transparent: true, opacity: 0.6 });
      const ringLine = new THREE.Line(ringGeo, ringMat);
      radarGroup.add(ringLine);
    }

    // Spokes
    for (let i = 0; i < numSides; i++) {
      const angle = (i / numSides) * Math.PI * 2 - Math.PI / 2;
      const spokePoints = [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius),
      ];
      const spokeGeo = new THREE.BufferGeometry().setFromPoints(spokePoints);
      const spokeMat = new THREE.LineBasicMaterial({ color: 0x475569 });
      radarGroup.add(new THREE.Line(spokeGeo, spokeMat));
    }

    // Series Polygons
    series.forEach((s) => {
      const polyPoints: THREE.Vector3[] = [];
      s.values.forEach((v, idx) => {
        const angle = (idx / numSides) * Math.PI * 2 - Math.PI / 2;
        const normVal = Math.min(1, Math.max(0.1, v / 100));
        const r = normVal * radius;
        polyPoints.push(new THREE.Vector3(Math.cos(angle) * r, 0.2, Math.sin(angle) * r));
      });
      polyPoints.push(polyPoints[0]); // close loop

      const polyGeo = new THREE.BufferGeometry().setFromPoints(polyPoints);
      const polyMat = new THREE.LineBasicMaterial({ color: s.color, linewidth: 3 });
      radarGroup.add(new THREE.Line(polyGeo, polyMat));

      // Filled Polyhedron Crystal Facet
      const shape = new THREE.Shape();
      polyPoints.forEach((p, idx) => {
        if (idx === 0) shape.moveTo(p.x, p.z);
        else shape.lineTo(p.x, p.z);
      });
      const extrudeGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: false });
      const fillMat = new THREE.MeshStandardMaterial({ color: s.color, transparent: true, opacity: 0.35, side: THREE.DoubleSide });
      const fillMesh = new THREE.Mesh(extrudeGeo, fillMat);
      fillMesh.rotation.x = Math.PI / 2;
      radarGroup.add(fillMesh);
    });

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      radarGroup.rotation.y += 0.003;
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!containerRef.current) return;
      const w = containerRef.current.clientWidth;
      const h = containerRef.current.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(animId);
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, [categories, series]);

  return (
    <div className="relative w-full h-[360px] bg-slate-900 rounded-xl overflow-hidden border border-slate-800 shadow-inner">
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      <div className="absolute top-3 left-3 bg-slate-950/80 backdrop-blur-md border border-slate-800 rounded-lg px-3 py-1.5 text-[11px] font-mono text-slate-300 flex items-center gap-2">
        <Box className="w-3.5 h-3.5 text-purple-400" />
        <span>3D Radar Projection</span>
      </div>
    </div>
  );
};

// ============================================================================
// 6. THREE.JS 3D HEATMAP VOXEL HEIGHTMAP GRID
// ============================================================================
interface Three3DHeatmapProps {
  rowCats: string[];
  colCats: string[];
  matrix: Record<string, Record<string, { value: number }>>;
}

export const Three3DHeatmapChart: React.FC<Three3DHeatmapProps> = ({ rowCats, colCats, matrix }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [hoveredCell, setHoveredCell] = useState<{ row: string; col: string; val: number } | null>(null);

  useEffect(() => {
    if (!containerRef.current || rowCats.length === 0 || colCats.length === 0) return;
    const container = containerRef.current;
    const width = container.clientWidth || 800;
    const height = container.clientHeight || 420;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.set(8, 9, 11);

    const renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl, alpha: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;

    const dirLight = new THREE.DirectionalLight(0xffffff, 2.5);
    dirLight.position.set(10, 15, 10);
    scene.add(dirLight);

    const hemiLight = new THREE.HemisphereLight(0x38bdf8, 0x0f172a, 1.2);
    scene.add(hemiLight);

    const gridGroup = new THREE.Group();
    scene.add(gridGroup);

    let maxVal = 1;
    rowCats.forEach((r) => {
      colCats.forEach((c) => {
        const v = matrix[r]?.[c]?.value || 0;
        if (v > maxVal) maxVal = v;
      });
    });

    const raycastTargets: THREE.Object3D[] = [];

    rowCats.forEach((r, rIdx) => {
      colCats.forEach((c, cIdx) => {
        const val = matrix[r]?.[c]?.value || 0;
        const norm = val / maxVal;
        const h = Math.max(0.2, norm * 4);

        const voxelGeo = new THREE.BoxGeometry(0.85, h, 0.85);
        voxelGeo.translate(0, h / 2, 0);

        // Heatmap Gradient Color (blue -> green -> yellow -> red)
        const color = new THREE.Color().setHSL((1 - norm) * 0.65, 0.85, 0.5);
        const mat = new THREE.MeshStandardMaterial({
          color,
          roughness: 0.2,
          metalness: 0.8,
          emissive: color,
          emissiveIntensity: 0.2,
        });

        const voxel = new THREE.Mesh(voxelGeo, mat);
        voxel.position.set(cIdx * 1.0 - (colCats.length / 2) * 1.0, 0, rIdx * 1.0 - (rowCats.length / 2) * 1.0);
        voxel.userData = { row: r, col: c, val };
        gridGroup.add(voxel);
        raycastTargets.push(voxel);
      });
    });

    // Floor Base
    const floorGeo = new THREE.PlaneGeometry(colCats.length + 1, rowCats.length + 1);
    const floorMat = new THREE.MeshBasicMaterial({ color: 0x1e293b, wireframe: true });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    gridGroup.add(floor);

    // Raycast Tooltips
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    const handlePointerMove = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(mouse, camera);
      const intersects = raycaster.intersectObjects(raycastTargets);
      if (intersects.length > 0) {
        setHoveredCell(intersects[0].object.userData as any);
      } else {
        setHoveredCell(null);
      }
    };

    renderer.domElement.addEventListener('pointermove', handlePointerMove);

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!containerRef.current) return;
      const w = containerRef.current.clientWidth;
      const h = containerRef.current.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      cancelAnimationFrame(animId);
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, [rowCats, colCats, matrix]);

  return (
    <div className="relative w-full h-[380px] bg-slate-900 rounded-xl overflow-hidden border border-slate-800 shadow-inner">
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      <div className="absolute top-3 left-3 bg-slate-950/80 backdrop-blur-md border border-slate-800 rounded-lg px-3 py-1.5 text-[11px] font-mono text-slate-300 flex items-center gap-2">
        <Layers className="w-3.5 h-3.5 text-cyan-400" />
        <span>3D Cross-Tabulation Grid</span>
      </div>

      {hoveredCell && (
        <div className="absolute bottom-4 left-4 bg-slate-950/90 border border-cyan-500/40 rounded-lg p-3 text-xs font-mono text-white shadow-xl">
          <div className="font-bold text-cyan-400">{hoveredCell.row} × {hoveredCell.col}</div>
          <div>Metric Intensity: <span className="font-bold text-emerald-400">${hoveredCell.val.toLocaleString()}</span></div>
        </div>
      )}
    </div>
  );
};
