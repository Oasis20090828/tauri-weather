import { forwardRef, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Billboard } from "@react-three/drei";
import * as THREE from "three";
import type { WeatherPreset } from "./src/components/weatherConfig";

const SUN_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SUN_FRAG = `
uniform float visibility;
uniform float cloudCover;
varying vec2 vUv;

void main() {
  vec2 p = vUv - 0.5;
  float d = length(p);

  float radius = 0.245;
  float edge = smoothstep(radius, radius * 0.9, d);
  if (edge <= 0.001) discard;

  float falloff = smoothstep(radius, 0.0, d);
  float limb = smoothstep(radius * 0.2, radius, d);

  vec3 centerColor = vec3(1.0, 0.93, 0.72);
  vec3 edgeColor = vec3(1.0, 0.68, 0.36);
  vec3 finalColor = mix(centerColor, edgeColor, limb * 0.42);

  finalColor *= mix(0.92, 0.62, cloudCover);
  finalColor = mix(finalColor, vec3(0.94, 0.82, 0.66), cloudCover * 0.35);

  float alpha = edge * falloff;
  alpha *= mix(0.9, 0.42, cloudCover);
  alpha *= visibility;

  gl_FragColor = vec4(finalColor, alpha);
}
`;

const SUN_GLOW_FRAG = `
uniform float visibility;
uniform float cloudCover;
varying vec2 vUv;

void main() {
  vec2 p = vUv - 0.5;
  float d = length(p);

  float glow = 1.0 - smoothstep(0.04, 0.48, d);
  glow = pow(glow, 1.35);
  if (glow <= 0.001) discard;

  vec3 glowColor = mix(
    vec3(1.0, 0.72, 0.34),
    vec3(1.0, 0.88, 0.62),
    smoothstep(0.0, 0.24, glow)
  );

  float alpha = glow * 0.38;
  alpha *= mix(1.0, 0.48, cloudCover);
  alpha *= visibility;

  gl_FragColor = vec4(glowColor, alpha);
}
`;

interface Props {
  preset: WeatherPreset;
}

const WEATHER_VISIBILITY: Record<string, number> = {
  sunny: 1.0,
  cloudy: 0.7,
  overcast: 0.4,
  fog: 0.3,
  rain: 0.2,
  thunder: 0.1,
};

const CLOUD_COVER: Record<string, number> = {
  sunny: 0.0,
  cloudy: 0.3,
  overcast: 0.6,
  fog: 0.75,
  rain: 0.85,
  thunder: 0.95,
};

export const Sun3D = forwardRef<THREE.Group, Props>(({ preset }, ref) => {
  const internalRef = useRef<THREE.Group>(null);
  const groupRef = (ref || internalRef) as React.RefObject<THREE.Group>;
  const alphaRef = useRef(0);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          visibility: { value: 0 },
          cloudCover: { value: 0 },
        },
        vertexShader: SUN_VERT,
        fragmentShader: SUN_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
      }),
    []
  );

  const glowMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          visibility: { value: 0 },
          cloudCover: { value: 0 },
        },
        vertexShader: SUN_VERT,
        fragmentShader: SUN_GLOW_FRAG,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.NormalBlending,
      }),
    []
  );

  useEffect(() => {
    return () => {
      material.dispose();
      glowMaterial.dispose();
    };
  }, [material, glowMaterial]);

  const vectors = useMemo(
    () => ({
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
      forward: new THREE.Vector3(),
      offset: new THREE.Vector3(),
    }),
    []
  );

  useFrame(({ camera }) => {
    const group = groupRef.current;
    if (!group) return;

    const targetAlpha = preset.showSun ? WEATHER_VISIBILITY[preset.id] : 0;
    alphaRef.current += (targetAlpha - alphaRef.current) * 0.1;

    material.uniforms.visibility.value = alphaRef.current;
    material.uniforms.cloudCover.value = CLOUD_COVER[preset.id] ?? 0;
    glowMaterial.uniforms.visibility.value = alphaRef.current;
    glowMaterial.uniforms.cloudCover.value = CLOUD_COVER[preset.id] ?? 0;

    const right = vectors.right.setFromMatrixColumn(camera.matrixWorld, 0);
    const up = vectors.up.setFromMatrixColumn(camera.matrixWorld, 1);
    const forward = vectors.forward
      .setFromMatrixColumn(camera.matrixWorld, 2)
      .multiplyScalar(-1);

    const offset = vectors.offset
      .copy(forward)
      .multiplyScalar(1600)
      .addScaledVector(right, 165)
      .addScaledVector(up, 335);

    group.position.copy(camera.position).add(offset);
    group.scale.setScalar(400);
  });

  return (
    <group ref={groupRef}>
      <Billboard>
        <mesh material={glowMaterial} renderOrder={0}>
          <planeGeometry args={[1, 1]} />
        </mesh>
        <mesh material={material} renderOrder={1}>
          <planeGeometry args={[1, 1]} />
        </mesh>
      </Billboard>
    </group>
  );
});

Sun3D.displayName = "Sun3D";

import { forwardRef, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Billboard } from "@react-three/drei";
import * as THREE from "three";
import type { WeatherPreset } from "./weatherConfig";

// ─────────────────────────────────────────────────────────────────────
// SUN DISC — Billboard plane with a "fake sphere" plasma shader.
//
// Why not a real 3D sphere: the geometry's polygon silhouette (even at
// 48× subdivision) shows jaggies against the sky. A Billboard plane with
// a smoothstep-based circular edge is mathematically smooth — perfect
// anti-aliasing for free.
//
// The "fake sphere" trick reconstructs a 3D surface normal from the UV
// distance to disc center (z = sqrt(1 - r²)) so we still get plasma
// surface shading, limb darkening, and rotation animation — just
// without any actual 3D geometry.
// ─────────────────────────────────────────────────────────────────────
const SUN_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SUN_FRAG = /* glsl */ `
uniform float time;
uniform float visibility;
uniform float intensity;
uniform vec3 color1;
uniform vec3 color2;
varying vec2 vUv;

float hash(vec3 p) {
  return fract(sin(dot(p, vec3(17.13, 71.71, 43.47))) * 43758.5453);
}

float vnoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(
      mix(hash(i + vec3(0.0, 0.0, 0.0)), hash(i + vec3(1.0, 0.0, 0.0)), u.x),
      mix(hash(i + vec3(0.0, 1.0, 0.0)), hash(i + vec3(1.0, 1.0, 0.0)), u.x),
      u.y
    ),
    mix(
      mix(hash(i + vec3(0.0, 0.0, 1.0)), hash(i + vec3(1.0, 0.0, 1.0)), u.x),
      mix(hash(i + vec3(0.0, 1.0, 1.0)), hash(i + vec3(1.0, 1.0, 1.0)), u.x),
      u.y
    ),
    u.z
  );
}

void main() {
  vec2 p = vUv - 0.5;
  float r = length(p);
  float radius = 0.245;

  // Mathematically smooth circular edge — sub-pixel anti-aliasing,
  // no polygon jaggies possible.
  float edge = smoothstep(radius, radius * 0.9, r);
  if (edge <= 0.001) discard;

  // Reconstruct a 3D position on the unit sphere from this disc point.
  // disc point at radius r → sphere point with z = sqrt(1 - r²)
  vec2 uvDisc = p / radius;
  float facing = sqrt(max(0.0, 1.0 - dot(uvDisc, uvDisc))); // 1 at center, 0 at edge
  vec3 spherePos = vec3(uvDisc.x, uvDisc.y, facing);

  // Slow rotation around Y simulates the sphere actually spinning.
  float rotT = time * 0.04;
  float cs = cos(rotT);
  float sn = sin(rotT);
  vec3 rotated = vec3(
    spherePos.x * cs + spherePos.z * sn,
    spherePos.y,
    -spherePos.x * sn + spherePos.z * cs
  );

  // Plasma surface noise on the rotated sphere position.
  vec3 drift = vec3(time * 0.035, -time * 0.022, time * 0.018);
  float broad = vnoise(rotated * 1.55 + drift);
  float soft = vnoise(rotated * 3.1 + broad * 0.55 + drift.yzx * 1.4);
  float heat = smoothstep(0.28, 0.88, broad * 0.72 + soft * 0.28);

  // Limb shading from facing (real per-pixel, no polygon stepping).
  float core = pow(facing, 0.38);
  float fresnel = pow(1.0 - facing, 2.15);
  float diskShade = mix(0.74, 1.04, core);

  vec3 base = mix(color1, color2, heat * 0.32);
  vec3 hotCore = vec3(1.0, 0.96, 0.78);
  vec3 rimWarmth = vec3(1.0, 0.82, 0.55);

  vec3 col = mix(base, hotCore, core * 0.34);
  col = mix(col, rimWarmth, fresnel * 0.22);
  col *= diskShade;
  col *= 1.0 + intensity * (0.18 + heat * 0.2 + fresnel * 0.24);

  gl_FragColor = vec4(col, edge * visibility);
}
`;

// ─────────────────────────────────────────────────────────────────────
// HALO PLANE — older version's warm Gaussian glow (user preferred this
// "more natural" look). Outer color is bumped just slightly for safety
// (B from 0.34 → 0.50) so the outermost ring doesn't visibly darken the
// blue sky, but the overall warm-sun feel stays.
// ─────────────────────────────────────────────────────────────────────
const HALO_FRAG = /* glsl */ `
uniform float visibility;
uniform float intensity;
varying vec2 vUv;

void main() {
  vec2 p = vUv - 0.5;
  float d = length(p);

  float glow = 1.0 - smoothstep(0.04, 0.48, d);
  glow = pow(glow, 1.35);
  if (glow <= 0.001) discard;

  // Outer warm → inner pale cream. The older shader used (1.0, 0.72, 0.34)
  // for outer; we keep the warm feel but lift B to 0.50 to keep slight
  // sky-darkening at the outermost ring sub-perceptible.
  vec3 glowColor = mix(
    vec3(1.0, 0.75, 0.50),
    vec3(1.0, 0.90, 0.70),
    smoothstep(0.0, 0.24, glow)
  );

  float alpha = glow * 0.42 * intensity * visibility;
  gl_FragColor = vec4(glowColor, alpha);
}
`;

interface Props {
  preset: WeatherPreset;
}

interface Palette {
  color1: string;
  color2: string;
  intensity: number;
}

const WEATHER_PALETTE: Record<string, Palette> = {
  sunny: { color1: "#FFE8A8", color2: "#FFB84A", intensity: 1.05 },
  cloudy: { color1: "#FFE9C0", color2: "#DCA868", intensity: 0.55 },
  fog: { color1: "#F2DFB2", color2: "#B99664", intensity: 0.28 },
  overcast: { color1: "#DED2B8", color2: "#9A8468", intensity: 0.16 },
  rain: { color1: "#D8D0B0", color2: "#807060", intensity: 0.08 },
  thunder: { color1: "#C0B898", color2: "#605040", intensity: 0.0 },
};

const WEATHER_VISIBILITY: Record<string, number> = {
  sunny: 1.0,
  cloudy: 0.7,
  overcast: 0.4,
  fog: 0.3,
  rain: 0.2,
  thunder: 0.1,
};

const DEFAULT_PALETTE = WEATHER_PALETTE.sunny;

export const Sun3D = forwardRef<THREE.Group, Props>(({ preset }, ref) => {
  const internalRef = useRef<THREE.Group>(null);
  const groupRef = (ref || internalRef) as React.RefObject<THREE.Group>;
  const alphaRef = useRef(0);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          time: { value: 0 },
          visibility: { value: 0 },
          intensity: { value: 1.0 },
          color1: { value: new THREE.Color(DEFAULT_PALETTE.color1) },
          color2: { value: new THREE.Color(DEFAULT_PALETTE.color2) },
        },
        vertexShader: SUN_VERT,
        fragmentShader: SUN_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
      }),
    []
  );

  const haloMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          visibility: { value: 0 },
          intensity: { value: 1.0 },
        },
        vertexShader: SUN_VERT,
        fragmentShader: HALO_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
      }),
    []
  );

  useEffect(
    () => () => {
      material.dispose();
      haloMaterial.dispose();
    },
    [material, haloMaterial]
  );

  const scratch = useMemo(
    () => ({
      targetColor1: new THREE.Color(),
      targetColor2: new THREE.Color(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
      forward: new THREE.Vector3(),
      offset: new THREE.Vector3(),
    }),
    []
  );

  useFrame(({ camera, clock }) => {
    const group = groupRef.current;
    if (!group) return;

    const palette = WEATHER_PALETTE[preset.id] ?? DEFAULT_PALETTE;
    const targetVis = preset.showSun ? (WEATHER_VISIBILITY[preset.id] ?? 0) : 0;
    alphaRef.current += (targetVis - alphaRef.current) * 0.08;

    scratch.targetColor1.set(palette.color1);
    scratch.targetColor2.set(palette.color2);
    const u = material.uniforms;
    (u.color1.value as THREE.Color).lerp(scratch.targetColor1, 0.05);
    (u.color2.value as THREE.Color).lerp(scratch.targetColor2, 0.05);
    u.intensity.value += (palette.intensity - u.intensity.value) * 0.05;
    u.visibility.value = alphaRef.current;
    u.time.value = clock.elapsedTime;

    haloMaterial.uniforms.intensity.value = u.intensity.value;
    haloMaterial.uniforms.visibility.value = alphaRef.current;

    // Camera-anchored position — upper-right of the view, 1600u ahead.
    const right = scratch.right.setFromMatrixColumn(camera.matrixWorld, 0);
    const up = scratch.up.setFromMatrixColumn(camera.matrixWorld, 1);
    const forward = scratch.forward
      .setFromMatrixColumn(camera.matrixWorld, 2)
      .multiplyScalar(-1);
    const offset = scratch.offset
      .copy(forward)
      .multiplyScalar(1600)
      .addScaledVector(right, 165)
      .addScaledVector(up, 335);
    group.position.copy(camera.position).add(offset);

    // Scale 340 with disc radius 0.245 → visible diameter ≈ 167 world u.
    // (Previous 3D sphere was ≈ 200 → this is ~85% — one notch smaller,
    // per the user's "改小一圈" request.)
    group.scale.setScalar(340);
  });

  return (
    <group ref={groupRef}>
      <Billboard>
        {/* Halo behind — softer, larger Gaussian warm glow */}
        <mesh material={haloMaterial} renderOrder={0}>
          <planeGeometry args={[1, 1]} />
        </mesh>
        {/* Sun disc on top — fake-sphere plasma surface, math-smooth edge */}
        <mesh material={material} renderOrder={1}>
          <planeGeometry args={[1, 1]} />
        </mesh>
      </Billboard>
    </group>
  );
});

Sun3D.displayName = "Sun3D";

// =======banben3
import { forwardRef, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Billboard } from "@react-three/drei";
import * as THREE from "three";
import type { WeatherPreset } from "./weatherConfig";

// ─────────────────────────────────────────────────────────────────────
// SUN DISC — Billboard plane with a "fake sphere" plasma shader.
//
// Why not a real 3D sphere: the geometry's polygon silhouette (even at
// 48× subdivision) shows jaggies against the sky. A Billboard plane with
// a smoothstep-based circular edge is mathematically smooth — perfect
// anti-aliasing for free.
//
// The "fake sphere" trick reconstructs a 3D surface normal from the UV
// distance to disc center (z = sqrt(1 - r²)) so we still get plasma
// surface shading, limb darkening, and rotation animation — just
// without any actual 3D geometry.
// ─────────────────────────────────────────────────────────────────────
const SUN_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SUN_FRAG = /* glsl */ `
uniform float time;
uniform float visibility;
uniform float intensity;
uniform vec3 color1;
uniform vec3 color2;
varying vec2 vUv;

float hash(vec3 p) {
  return fract(sin(dot(p, vec3(17.13, 71.71, 43.47))) * 43758.5453);
}

float vnoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(
      mix(hash(i + vec3(0.0, 0.0, 0.0)), hash(i + vec3(1.0, 0.0, 0.0)), u.x),
      mix(hash(i + vec3(0.0, 1.0, 0.0)), hash(i + vec3(1.0, 1.0, 0.0)), u.x),
      u.y
    ),
    mix(
      mix(hash(i + vec3(0.0, 0.0, 1.0)), hash(i + vec3(1.0, 0.0, 1.0)), u.x),
      mix(hash(i + vec3(0.0, 1.0, 1.0)), hash(i + vec3(1.0, 1.0, 1.0)), u.x),
      u.y
    ),
    u.z
  );
}

void main() {
  vec2 p = vUv - 0.5;
  float r = length(p);
  float radius = 0.245;

  // Mathematically smooth circular edge — sub-pixel anti-aliasing,
  // no polygon jaggies possible.
  float edge = smoothstep(radius, radius * 0.9, r);
  if (edge <= 0.001) discard;

  // Reconstruct a 3D position on the unit sphere from this disc point.
  // disc point at radius r → sphere point with z = sqrt(1 - r²)
  vec2 uvDisc = p / radius;
  float facing = sqrt(max(0.0, 1.0 - dot(uvDisc, uvDisc))); // 1 at center, 0 at edge
  vec3 spherePos = vec3(uvDisc.x, uvDisc.y, facing);

  // Slow rotation around Y simulates the sphere actually spinning.
  float rotT = time * 0.04;
  float cs = cos(rotT);
  float sn = sin(rotT);
  vec3 rotated = vec3(
    spherePos.x * cs + spherePos.z * sn,
    spherePos.y,
    -spherePos.x * sn + spherePos.z * cs
  );

  // Plasma surface noise on the rotated sphere position.
  vec3 drift = vec3(time * 0.035, -time * 0.022, time * 0.018);
  float broad = vnoise(rotated * 1.55 + drift);
  float soft = vnoise(rotated * 3.1 + broad * 0.55 + drift.yzx * 1.4);
  float heat = smoothstep(0.28, 0.88, broad * 0.72 + soft * 0.28);

  // Limb shading from facing (real per-pixel, no polygon stepping).
  float core = pow(facing, 0.38);
  float fresnel = pow(1.0 - facing, 2.15);
  float diskShade = mix(0.74, 1.04, core);

  vec3 base = mix(color1, color2, heat * 0.32);
  vec3 hotCore = vec3(1.0, 0.96, 0.78);
  vec3 rimWarmth = vec3(1.0, 0.82, 0.55);

  vec3 col = mix(base, hotCore, core * 0.34);
  col = mix(col, rimWarmth, fresnel * 0.22);
  col *= diskShade;
  col *= 1.0 + intensity * (0.18 + heat * 0.2 + fresnel * 0.24);

  gl_FragColor = vec4(col, edge * visibility);
}
`;

// ─────────────────────────────────────────────────────────────────────
// HALO PLANE — older version's warm Gaussian glow (user preferred this
// "more natural" look). Outer color is bumped just slightly for safety
// (B from 0.34 → 0.50) so the outermost ring doesn't visibly darken the
// blue sky, but the overall warm-sun feel stays.
// ─────────────────────────────────────────────────────────────────────
const HALO_FRAG = /* glsl */ `
uniform float time;
uniform float visibility;
uniform float intensity;
varying vec2 vUv;

float hash2(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float vnoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash2(i), hash2(i + vec2(1.0, 0.0)), u.x),
    mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

void main() {
  vec2 p = vUv - 0.5;
  float d = length(p);

  float glow = 1.0 - smoothstep(0.04, 0.48, d);
  glow = pow(glow, 1.35);
  if (glow <= 0.001) discard;

  // Random diffuse rays: sample 2D value noise on the DIRECTION vector
  // (not raw angle — avoids the ±π discontinuity at the +X seam).
  // Two octaves with different drift speeds give shimmering, never-
  // repeating "atmospheric beams" radiating from the sun.
  vec2 dir = p / max(d, 0.0001);
  float rayA = vnoise2(dir * 2.4 + vec2(time * 0.06, d * 4.0));
  float rayB = vnoise2(dir * 4.6 - vec2(time * 0.10, 0.0));
  float rays = (rayA + rayB) * 0.5;            // 0..1
  float rayMod = mix(0.70, 1.30, rays);        // ±30% alpha modulation

  // Outer warm → inner pale cream. The older shader used (1.0, 0.72, 0.34)
  // for outer; we keep the warm feel but lift B to 0.50 to keep slight
  // sky-darkening at the outermost ring sub-perceptible.
  vec3 glowColor = mix(
    vec3(1.0, 0.75, 0.50),
    vec3(1.0, 0.90, 0.70),
    smoothstep(0.0, 0.24, glow)
  );

  float alpha = glow * 0.42 * intensity * visibility * rayMod;
  gl_FragColor = vec4(glowColor, alpha);
}
`;

interface Props {
  preset: WeatherPreset;
}

interface Palette {
  color1: string;
  color2: string;
  intensity: number;
}

const WEATHER_PALETTE: Record<string, Palette> = {
  sunny: { color1: "#FFE8A8", color2: "#FFB84A", intensity: 1.05 },
  cloudy: { color1: "#FFE9C0", color2: "#DCA868", intensity: 0.55 },
  fog: { color1: "#F2DFB2", color2: "#B99664", intensity: 0.28 },
  overcast: { color1: "#DED2B8", color2: "#9A8468", intensity: 0.16 },
  rain: { color1: "#D8D0B0", color2: "#807060", intensity: 0.08 },
  thunder: { color1: "#C0B898", color2: "#605040", intensity: 0.0 },
};

const WEATHER_VISIBILITY: Record<string, number> = {
  sunny: 1.0,
  cloudy: 0.7,
  overcast: 0.4,
  fog: 0.3,
  rain: 0.2,
  thunder: 0.1,
};

const DEFAULT_PALETTE = WEATHER_PALETTE.sunny;

export const Sun3D = forwardRef<THREE.Group, Props>(({ preset }, ref) => {
  const internalRef = useRef<THREE.Group>(null);
  const groupRef = (ref || internalRef) as React.RefObject<THREE.Group>;
  const alphaRef = useRef(0);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          time: { value: 0 },
          visibility: { value: 0 },
          intensity: { value: 1.0 },
          color1: { value: new THREE.Color(DEFAULT_PALETTE.color1) },
          color2: { value: new THREE.Color(DEFAULT_PALETTE.color2) },
        },
        vertexShader: SUN_VERT,
        fragmentShader: SUN_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
      }),
    []
  );

  const haloMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          time: { value: 0 },
          visibility: { value: 0 },
          intensity: { value: 1.0 },
        },
        vertexShader: SUN_VERT,
        fragmentShader: HALO_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
      }),
    []
  );

  useEffect(
    () => () => {
      material.dispose();
      haloMaterial.dispose();
    },
    [material, haloMaterial]
  );

  const scratch = useMemo(
    () => ({
      targetColor1: new THREE.Color(),
      targetColor2: new THREE.Color(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
      forward: new THREE.Vector3(),
      offset: new THREE.Vector3(),
    }),
    []
  );

  useFrame(({ camera, clock }) => {
    const group = groupRef.current;
    if (!group) return;

    const palette = WEATHER_PALETTE[preset.id] ?? DEFAULT_PALETTE;
    const targetVis = preset.showSun ? (WEATHER_VISIBILITY[preset.id] ?? 0) : 0;
    alphaRef.current += (targetVis - alphaRef.current) * 0.08;

    scratch.targetColor1.set(palette.color1);
    scratch.targetColor2.set(palette.color2);
    const u = material.uniforms;
    (u.color1.value as THREE.Color).lerp(scratch.targetColor1, 0.05);
    (u.color2.value as THREE.Color).lerp(scratch.targetColor2, 0.05);
    u.intensity.value += (palette.intensity - u.intensity.value) * 0.05;
    u.visibility.value = alphaRef.current;
    u.time.value = clock.elapsedTime;

    haloMaterial.uniforms.intensity.value = u.intensity.value;
    haloMaterial.uniforms.visibility.value = alphaRef.current;
    haloMaterial.uniforms.time.value = clock.elapsedTime;

    // Camera-anchored position — upper-right of the view, 1600u ahead.
    const right = scratch.right.setFromMatrixColumn(camera.matrixWorld, 0);
    const up = scratch.up.setFromMatrixColumn(camera.matrixWorld, 1);
    const forward = scratch.forward
      .setFromMatrixColumn(camera.matrixWorld, 2)
      .multiplyScalar(-1);
    const offset = scratch.offset
      .copy(forward)
      .multiplyScalar(1600)
      .addScaledVector(right, 165)
      .addScaledVector(up, 335);
    group.position.copy(camera.position).add(offset);

    // Scale 340 with disc radius 0.245 → visible diameter ≈ 167 world u.
    // (Previous 3D sphere was ≈ 200 → this is ~85% — one notch smaller,
    // per the user's "改小一圈" request.)
    group.scale.setScalar(340);
  });

  return (
    <group ref={groupRef}>
      <Billboard>
        {/* Halo behind — softer, larger Gaussian warm glow */}
        <mesh material={haloMaterial} renderOrder={0}>
          <planeGeometry args={[1, 1]} />
        </mesh>
        {/* Sun disc on top — fake-sphere plasma surface, math-smooth edge */}
        <mesh material={material} renderOrder={1}>
          <planeGeometry args={[1, 1]} />
        </mesh>
      </Billboard>
    </group>
  );
});

Sun3D.displayName = "Sun3D";
