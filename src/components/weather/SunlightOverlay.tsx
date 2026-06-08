import { useEffect, useRef, useMemo } from "react";
import * as THREE from "three";

interface SunnySkyEffectProps {
  speed?: number;
  sunSize?: number;
  /** Sun position in normalized coordinates: [0,1] for x and y */
  sunPosition?: { x: number; y: number };
  startColor?: string;
  endColor?: string;
  style?: React.CSSProperties;
  className?: string;
}

function hexToVec3(hex: string): [number, number, number] {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  return [r, g, b];
}

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 1.0, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  varying vec2 vUv;
  
  uniform float uTime;
  uniform float uSpeed;
  uniform float uSunSize;
  uniform vec2 uSunPosition;
  uniform vec3 uStartColor;
  uniform vec3 uEndColor;
  uniform vec2 uResolution;
  
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }
  
  void main() {
    vec2 uv = vUv;
    float aspect = uResolution.x / uResolution.y;
    float sunSize = uSunSize;
    float time = uTime * uSpeed * 3.0;
    
    // ── Sky gradient ─────────────────────────────────────────────────
    vec3 col = mix(uStartColor, uEndColor, uv.y);
    
    // ── Sun position ─────────────────────────────────────────────────
    // 使用传入的太阳位置
    vec2 sunCenter = uSunPosition;
    vec2 diff = vec2((uv.x - sunCenter.x) * aspect, uv.y - sunCenter.y);
    float d = length(diff);
    float ss = sunSize * sunSize;
    
    // ── Layer 1: Inner bright core ───────────────────────────────────
    float innerGlow = exp(-d * d / (0.002 * ss)) * 1.2;
    vec3 sunColor = vec3(1.0, 0.95, 0.7);
    col = mix(col, sunColor, clamp(innerGlow, 0.0, 1.0));
    
    // ── Layer 2: Mid warm corona ────────────────────────────────────
    float midGlow = exp(-d * d / (0.01 * ss)) * 0.45;
    vec3 warmColor = vec3(1.0, 0.88, 0.55);
    col += warmColor * midGlow;
    
    // ── Layer 3: Wide atmospheric glow ──────────────────────────────
    float wideGlow = exp(-d * d / (0.06 * ss)) * 0.15;
    col += vec3(1.0, 0.85, 0.5) * wideGlow;
    
    // ── God rays ────────────────────────────────────────────────────
    float angle = atan(diff.y, diff.x);
    float n = noise(vec2(angle * 3.0, time * 0.02));
    float ray1 = pow(max(sin(angle * 6.0 + n * 2.0), 0.0), 3.0);
    float ray2 = pow(max(sin(angle * 10.0 - time * 0.015 + n), 0.0), 4.0);
    float ray3 = pow(max(sin(angle * 14.0 + time * 0.01), 0.0), 5.0);
    float rays = ray1 * 0.5 + ray2 * 0.3 + ray3 * 0.2;
    
    float rayFalloff = exp(-d * d / (0.04 * ss)) * smoothstep(0.0, 0.02 * sunSize, d);
    vec3 rayColor = vec3(1.0, 0.97, 0.88);
    col += rayColor * rays * rayFalloff * 0.18;
    
    // ── Rainbow halo ────────────────────────────────────────────────
    float haloRadius = 0.45 * sunSize;
    float haloDist = d - haloRadius;
    float haloRing = exp(-haloDist * haloDist / 0.0004);
    
    float haloNorm = clamp((haloDist + 0.025) / 0.05, 0.0, 1.0);
    float haloR = smoothstep(0.0, 0.35, haloNorm) + smoothstep(0.85, 1.0, haloNorm) * 0.3;
    float haloG = smoothstep(0.15, 0.45, haloNorm) * (1.0 - smoothstep(0.7, 1.0, haloNorm));
    float haloB = (1.0 - smoothstep(0.3, 0.65, haloNorm));
    vec3 haloColor = vec3(haloR, haloG, haloB);
    
    float haloAngleMask = 0.3 + 0.7 * clamp(-diff.y / (haloRadius + 0.01), 0.0, 1.0);
    col += haloColor * haloRing * haloAngleMask * 0.07;
    
    gl_FragColor = vec4(col, 1.0);
  }
`;

export function SunnySkyEffect({
  speed = 1.0,
  sunSize = 1.0,
  sunPosition = { x: 0.9, y: 0.15 },
  startColor = "#87CEEB",
  endColor = "#1E90FF",
  style,
  className,
}: SunnySkyEffectProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const materialRef = useRef<THREE.ShaderMaterial | null>(null);
  const rafRef = useRef<number>(0);

  const colors = useMemo(
    () => ({
      start: hexToVec3(startColor),
      end: hexToVec3(endColor),
    }),
    [startColor, endColor]
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
    camera.position.z = 1;

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    rendererRef.current = renderer;
    container.appendChild(renderer.domElement);

    const geometry = new THREE.PlaneGeometry(2, 2);
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uSpeed: { value: speed },
        uSunSize: { value: sunSize },
        uSunPosition: {
          value: new THREE.Vector2(sunPosition.x, sunPosition.y),
        },
        uStartColor: { value: new THREE.Vector3(...colors.start) },
        uEndColor: { value: new THREE.Vector3(...colors.end) },
        uResolution: { value: new THREE.Vector2() },
      },
      depthTest: false,
      depthWrite: false,
    });
    materialRef.current = material;

    scene.add(new THREE.Mesh(geometry, material));

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      renderer.setSize(rect.width, rect.height, false);
      material.uniforms.uResolution.value.set(rect.width, rect.height);
    };

    updateSize();
    const resizeObserver = new ResizeObserver(updateSize);
    resizeObserver.observe(container);

    const animate = (time: number) => {
      if (materialRef.current) {
        materialRef.current.uniforms.uTime.value = time * 0.001;
      }
      renderer.render(scene, camera);
      rafRef.current = requestAnimationFrame(animate);
    };
    rafRef.current = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafRef.current);
      resizeObserver.disconnect();
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  useEffect(() => {
    if (materialRef.current) {
      materialRef.current.uniforms.uSpeed.value = speed;
      materialRef.current.uniforms.uSunSize.value = sunSize;
      materialRef.current.uniforms.uSunPosition.value.set(
        sunPosition.x,
        sunPosition.y
      );
      materialRef.current.uniforms.uStartColor.value.set(...colors.start);
      materialRef.current.uniforms.uEndColor.value.set(...colors.end);
    }
  }, [speed, sunSize, sunPosition, colors]);

  return (
    <div
      ref={containerRef}
      className={className}
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        overflow: "hidden",
        pointerEvents: "none",
        ...style,
      }}
    />
  );
}
