import {
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import type { WeatherPreset, WeatherType } from "./weatherConfig";
// import { Sun3D } from "./Sun3D";
import { SunCanvas } from "./Sun3D";
import { SunnySkyEffect } from "./SunlightOverlay";

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying float vAlpha;
  attribute float aOpacity;

  void main() {
    vUv = uv;
    vAlpha = aOpacity;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( position, 1.0 );
  }
`;

const FRAGMENT = /* glsl */ `
  uniform sampler2D map;
  uniform vec3 fogColor;
  uniform float fogNear;
  uniform float fogFar;
  uniform float globalOpacity;
  uniform float darkenFactor;

  varying vec2 vUv;
  varying float vAlpha;

  void main() {
    float depth = gl_FragCoord.z / gl_FragCoord.w;
    float fogFactor = smoothstep( fogNear, fogFar, depth );

    vec4 tex = texture2D( map, vUv );
    tex.rgb *= darkenFactor;
    tex.w *= pow( gl_FragCoord.z, 20.0 );
    tex.w *= vAlpha * globalOpacity;

    gl_FragColor = mix( tex, vec4( fogColor, tex.w ), fogFactor );
  }
`;

const MAX_CLOUDS = 10000;

interface Props {
  preset: WeatherPreset;
}

// 需要深色云纹理的天气类型
const DARK_CLOUD_TYPES: WeatherType[] = ["overcast", "rain", "thunder"];

function CloudField({ preset }: Props) {
  const meshARef = useRef<THREE.InstancedMesh>(null);
  const meshBRef = useRef<THREE.InstancedMesh>(null);
  const opacityArrayRef = useRef(new Float32Array(MAX_CLOUDS));

  // 预加载两种纹理
  const cloudTexture = useTexture("/cloud.png");
  const darkCloudTexture = useTexture("/darkCloud.png");

  useEffect(() => {
    [cloudTexture, darkCloudTexture].forEach((tex) => {
      tex.magFilter = THREE.LinearFilter;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
    });
  }, [cloudTexture, darkCloudTexture]);

  // 根据天气类型选择纹理
  const getTextureByWeather = useCallback(
    (type: WeatherType) => {
      return DARK_CLOUD_TYPES.includes(type) ? darkCloudTexture : cloudTexture;
    },
    [cloudTexture, darkCloudTexture]
  );

  // 根据天气类型获取暗色系数
  const getDarkenFactor = useCallback((type: WeatherType) => {
    return DARK_CLOUD_TYPES.includes(type) ? 0.7 : 1.0;
  }, []);

  const planeGeometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(64, 64);
    const opacityAttr = new THREE.InstancedBufferAttribute(
      opacityArrayRef.current,
      1
    );
    opacityAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("aOpacity", opacityAttr);
    return geo;
  }, []);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          map: { value: getTextureByWeather(preset.id) },
          fogColor: { value: new THREE.Color(preset.fogColor) },
          fogNear: { value: preset.cloud.fogNear },
          fogFar: { value: preset.cloud.fogFar },
          globalOpacity: { value: 1.0 },
          darkenFactor: { value: getDarkenFactor(preset.id) },
        },
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        depthWrite: false,
        depthTest: false,
        transparent: true,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  // 动态切换纹理和暗色系数
  useEffect(() => {
    material.uniforms.map.value = getTextureByWeather(preset.id);
    material.uniforms.darkenFactor.value = getDarkenFactor(preset.id);
  }, [preset.id, getTextureByWeather, getDarkenFactor, material]);

  useEffect(() => {
    return () => {
      planeGeometry.dispose();
      material.dispose();
    };
  }, [planeGeometry, material]);

  const fogColorTargetRef = useRef(new THREE.Color(preset.fogColor));

  const applyPresetToMeshes = useCallback(
    (p: WeatherPreset) => {
      const meshA = meshARef.current;
      const meshB = meshBRef.current;
      if (!meshA || !meshB) return;

      const { cloud } = p;
      const dummy = new THREE.Object3D();
      const opacityArr = opacityArrayRef.current;
      const step = 8000 / cloud.count;

      for (let i = 0; i < cloud.count; i++) {
        dummy.position.set(
          Math.random() * 1000 - 500,
          cloud.yMin + Math.random() * (cloud.yMax - cloud.yMin),
          i * step
        );
        dummy.rotation.z = Math.random() * Math.PI;
        const s =
          cloud.scaleMin +
          Math.random() * Math.random() * (cloud.scaleMax - cloud.scaleMin);
        dummy.scale.set(s, s, 1);
        dummy.updateMatrix();
        meshA.setMatrixAt(i, dummy.matrix);
        meshB.setMatrixAt(i, dummy.matrix);
        opacityArr[i] =
          cloud.opacityMin +
          Math.random() * (cloud.opacityMax - cloud.opacityMin);
      }
      meshA.count = cloud.count;
      meshB.count = cloud.count;
      meshA.instanceMatrix.needsUpdate = true;
      meshB.instanceMatrix.needsUpdate = true;
      (
        planeGeometry.getAttribute("aOpacity") as THREE.InstancedBufferAttribute
      ).needsUpdate = true;

      fogColorTargetRef.current.set(p.fogColor);
      material.uniforms.fogNear.value = cloud.fogNear;
      material.uniforms.fogFar.value = cloud.fogFar;
    },
    [planeGeometry, material]
  );

  useLayoutEffect(() => {
    applyPresetToMeshes(preset);
  }, [preset, applyPresetToMeshes]);

  useFrame(() => {
    const fc = material.uniforms.fogColor.value as THREE.Color;
    fc.lerp(fogColorTargetRef.current, 0.04);
  });

  return (
    <>
      <instancedMesh
        ref={meshARef}
        args={[planeGeometry, material, MAX_CLOUDS]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={meshBRef}
        args={[planeGeometry, material, MAX_CLOUDS]}
        position={[0, 0, -8000]}
        frustumCulled={false}
      />
    </>
  );
}

function CameraRig() {
  const { camera, gl } = useThree();
  const mouseRef = useRef({ x: 0, y: 0 });
  const isActiveRef = useRef(false);
  const startRef = useRef(Date.now());

  useEffect(() => {
    // Canvas has pointer-events:none, so events bubble to .weather-card —
    // attach listeners there instead of on gl.domElement.
    const card = gl.domElement.closest(".weather-card") as HTMLElement | null;
    if (!card) return;

    // Match the reference webgl-clouds-master amplitude: the original uses
    // (clientX - windowHalfX) * 0.25 on a ~1920px window → max ±240 offset.
    // Our card is ~380px wide, so we scale the per-pixel multiplier ~5× to
    // reach the same visual range — but clamp the final value so corner
    // movement doesn't pull the camera too far.
    const MUL_X = 1.25;
    const MUL_Y = 0.75;
    const MAX_X = 140;
    const MAX_Y = 95;
    const clamp = (v: number, max: number) => Math.max(-max, Math.min(max, v));

    const deactivate = () => {
      isActiveRef.current = false;
      mouseRef.current.x = 0;
      mouseRef.current.y = 0;
    };

    const onMove = (e: MouseEvent) => {
      // Skip tracking when the cursor is over the bottom switcher row —
      // treat that area as "outside" so the camera snaps back to center.
      const t = e.target as HTMLElement | null;
      if (t?.closest(".weather-card__switcher")) {
        deactivate();
        return;
      }
      isActiveRef.current = true;
      const rect = card.getBoundingClientRect();
      const rawX = (e.clientX - rect.left - rect.width / 2) * MUL_X;
      const rawY = (e.clientY - rect.top - rect.height / 2) * MUL_Y;
      mouseRef.current.x = clamp(rawX, MAX_X);
      mouseRef.current.y = clamp(rawY, MAX_Y);
    };
    const onLeave = () => {
      deactivate();
    };
    card.addEventListener("mousemove", onMove);
    card.addEventListener("mouseleave", onLeave);
    return () => {
      card.removeEventListener("mousemove", onMove);
      card.removeEventListener("mouseleave", onLeave);
    };
  }, [gl]);

  useFrame(() => {
    const position = ((Date.now() - startRef.current) * 0.012) % 8000;
    // Slow lerp while actively tracking (lazy follow); fast lerp when
    // returning to center (cursor on switcher / off the card) so the
    // parallax doesn't feel "stuck" near the buttons.
    const rate = isActiveRef.current ? 0.001 : 0.01;
    camera.position.x += (mouseRef.current.x - camera.position.x) * rate;
    camera.position.y += (-mouseRef.current.y - camera.position.y) * rate;
    camera.position.z = -position + 8000;
  });

  return null;
}

// GodRays only makes sense when the sun is actually visible.
export function CloudScene({ preset }: Props) {
  return (
    <>
      <Canvas
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          pointerEvents: "none",
          zIndex: 1,
        }}
        camera={{ fov: 30, near: 1, far: 3000, position: [0, 0, 6000] }}
        gl={{ antialias: false, alpha: true }}
        dpr={[1, 1.5]}
      >
        <Suspense fallback={null}>
          <CameraRig />
          <CloudField preset={preset} />
        </Suspense>
      </Canvas>
      {preset.showSun && (
        <SunnySkyEffect
          sunPosition={{ x: 0.8, y: 0.5 }}
          sunSize={preset.sunCovered ? 0.6 : 1.0}
        />
      )}
    </>
  );
}
// import {
//   Suspense,
//   useCallback,
//   useEffect,
//   useLayoutEffect,
//   useMemo,
//   useRef,
// } from "react";
// import { Canvas, useFrame, useThree } from "@react-three/fiber";
// import { useTexture } from "@react-three/drei";
// import * as THREE from "three";
// import type { WeatherPreset, WeatherType } from "./weatherConfig";

// const VERTEX = /* glsl */ `
//   varying vec2 vUv;
//   varying float vAlpha;
//   attribute float aOpacity;

//   void main() {
//     vUv = uv;
//     vAlpha = aOpacity;
//     gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( position, 1.0 );
//   }
// `;

// const FRAGMENT = /* glsl */ `
//   uniform sampler2D map;
//   uniform vec3 fogColor;
//   uniform float fogNear;
//   uniform float fogFar;
//   uniform float globalOpacity;
//   uniform float darkenFactor;

//   varying vec2 vUv;
//   varying float vAlpha;

//   void main() {
//     float depth = gl_FragCoord.z / gl_FragCoord.w;
//     float fogFactor = smoothstep( fogNear, fogFar, depth );

//     vec4 tex = texture2D( map, vUv );
//     tex.rgb *= darkenFactor;
//     tex.w *= pow( gl_FragCoord.z, 20.0 );
//     tex.w *= vAlpha * globalOpacity;

//     gl_FragColor = mix( tex, vec4( fogColor, tex.w ), fogFactor );
//   }
// `;

// const MAX_CLOUDS = 10000;

// interface Props {
//   preset: WeatherPreset;
// }

// // 需要使用深色云纹理 + 暗色系数的天气类型（阴天/雨/雷雨/多云也可以选暗云，但多云我们保持亮色）
// // 为了让晴天更亮，这里只让 overcast/rain/thunder 使用暗云，cloudy 仍然用亮云
// const DARK_CLOUD_TYPES: WeatherType[] = ["overcast", "rain", "thunder"];

// function CloudField({ preset }: Props) {
//   const meshARef = useRef<THREE.InstancedMesh>(null);
//   const meshBRef = useRef<THREE.InstancedMesh>(null);
//   const opacityArrayRef = useRef(new Float32Array(MAX_CLOUDS));

//   const cloudTexture = useTexture("/cloud.png");
//   const darkCloudTexture = useTexture("/darkCloud.png");

//   useEffect(() => {
//     [cloudTexture, darkCloudTexture].forEach((tex) => {
//       tex.magFilter = THREE.LinearFilter;
//       tex.minFilter = THREE.LinearMipmapLinearFilter;
//       tex.colorSpace = THREE.SRGBColorSpace;
//       tex.needsUpdate = true;
//     });
//   }, [cloudTexture, darkCloudTexture]);

//   const getTextureByWeather = useCallback(
//     (type: WeatherType) => {
//       return DARK_CLOUD_TYPES.includes(type) ? darkCloudTexture : cloudTexture;
//     },
//     [cloudTexture, darkCloudTexture]
//   );

//   const getDarkenFactor = useCallback((type: WeatherType) => {
//     // 只有阴天/雨/雷雨需要让云层变暗，晴天和多云保持 1.0
//     return DARK_CLOUD_TYPES.includes(type) ? 0.7 : 1.0;
//   }, []);

//   const planeGeometry = useMemo(() => {
//     const geo = new THREE.PlaneGeometry(64, 64);
//     const opacityAttr = new THREE.InstancedBufferAttribute(
//       opacityArrayRef.current,
//       1
//     );
//     opacityAttr.setUsage(THREE.DynamicDrawUsage);
//     geo.setAttribute("aOpacity", opacityAttr);
//     return geo;
//   }, []);

//   const material = useMemo(
//     () =>
//       new THREE.ShaderMaterial({
//         uniforms: {
//           map: { value: getTextureByWeather(preset.id) },
//           fogColor: { value: new THREE.Color(preset.fogColor) },
//           fogNear: { value: preset.cloud.fogNear },
//           fogFar: { value: preset.cloud.fogFar },
//           globalOpacity: { value: 1.0 },
//           darkenFactor: { value: getDarkenFactor(preset.id) },
//         },
//         vertexShader: VERTEX,
//         fragmentShader: FRAGMENT,
//         depthWrite: false,
//         depthTest: false,
//         transparent: true,
//       }),
//     // eslint-disable-next-line react-hooks/exhaustive-deps
//     []
//   );

//   useEffect(() => {
//     material.uniforms.map.value = getTextureByWeather(preset.id);
//     material.uniforms.darkenFactor.value = getDarkenFactor(preset.id);
//   }, [preset.id, getTextureByWeather, getDarkenFactor, material]);

//   useEffect(() => {
//     return () => {
//       planeGeometry.dispose();
//       material.dispose();
//     };
//   }, [planeGeometry, material]);

//   const fogColorTargetRef = useRef(new THREE.Color(preset.fogColor));

//   const applyPresetToMeshes = useCallback(
//     (p: WeatherPreset) => {
//       const meshA = meshARef.current;
//       const meshB = meshBRef.current;
//       if (!meshA || !meshB) return;

//       const { cloud } = p;
//       const dummy = new THREE.Object3D();
//       const opacityArr = opacityArrayRef.current;
//       const step = 8000 / cloud.count;

//       for (let i = 0; i < cloud.count; i++) {
//         dummy.position.set(
//           Math.random() * 1000 - 500,
//           cloud.yMin + Math.random() * (cloud.yMax - cloud.yMin),
//           i * step
//         );
//         dummy.rotation.z = Math.random() * Math.PI;
//         const s =
//           cloud.scaleMin +
//           Math.random() * Math.random() * (cloud.scaleMax - cloud.scaleMin);
//         dummy.scale.set(s, s, 1);
//         dummy.updateMatrix();
//         meshA.setMatrixAt(i, dummy.matrix);
//         meshB.setMatrixAt(i, dummy.matrix);
//         opacityArr[i] =
//           cloud.opacityMin +
//           Math.random() * (cloud.opacityMax - cloud.opacityMin);
//       }
//       meshA.count = cloud.count;
//       meshB.count = cloud.count;
//       meshA.instanceMatrix.needsUpdate = true;
//       meshB.instanceMatrix.needsUpdate = true;
//       (
//         planeGeometry.getAttribute("aOpacity") as THREE.InstancedBufferAttribute
//       ).needsUpdate = true;

//       fogColorTargetRef.current.set(p.fogColor);
//       material.uniforms.fogNear.value = cloud.fogNear;
//       material.uniforms.fogFar.value = cloud.fogFar;
//     },
//     [planeGeometry, material]
//   );

//   useLayoutEffect(() => {
//     applyPresetToMeshes(preset);
//   }, [preset, applyPresetToMeshes]);

//   useFrame(() => {
//     const fc = material.uniforms.fogColor.value as THREE.Color;
//     fc.lerp(fogColorTargetRef.current, 0.04);
//   });

//   return (
//     <>
//       <instancedMesh
//         ref={meshARef}
//         args={[planeGeometry, material, MAX_CLOUDS]}
//         frustumCulled={false}
//       />
//       <instancedMesh
//         ref={meshBRef}
//         args={[planeGeometry, material, MAX_CLOUDS]}
//         position={[0, 0, -8000]}
//         frustumCulled={false}
//       />
//     </>
//   );
// }

// function CameraRig() {
//   const { camera, gl } = useThree();
//   const mouseRef = useRef({ x: 0, y: 0 });
//   const isActiveRef = useRef(false);
//   const startRef = useRef(Date.now());

//   useEffect(() => {
//     const card = gl.domElement.closest(".weather-card") as HTMLElement | null;
//     if (!card) return;

//     const MUL_X = 1.25;
//     const MUL_Y = 0.75;
//     const MAX_X = 140;
//     const MAX_Y = 95;
//     const clamp = (v: number, max: number) => Math.max(-max, Math.min(max, v));

//     const deactivate = () => {
//       isActiveRef.current = false;
//       mouseRef.current.x = 0;
//       mouseRef.current.y = 0;
//     };

//     const onMove = (e: MouseEvent) => {
//       const t = e.target as HTMLElement | null;
//       if (t?.closest(".weather-card__switcher")) {
//         deactivate();
//         return;
//       }
//       isActiveRef.current = true;
//       const rect = card.getBoundingClientRect();
//       const rawX = (e.clientX - rect.left - rect.width / 2) * MUL_X;
//       const rawY = (e.clientY - rect.top - rect.height / 2) * MUL_Y;
//       mouseRef.current.x = clamp(rawX, MAX_X);
//       mouseRef.current.y = clamp(rawY, MAX_Y);
//     };
//     const onLeave = () => {
//       deactivate();
//     };
//     card.addEventListener("mousemove", onMove);
//     card.addEventListener("mouseleave", onLeave);
//     return () => {
//       card.removeEventListener("mousemove", onMove);
//       card.removeEventListener("mouseleave", onLeave);
//     };
//   }, [gl]);

//   useFrame(() => {
//     const position = ((Date.now() - startRef.current) * 0.012) % 8000;
//     const rate = isActiveRef.current ? 0.001 : 0.01;
//     camera.position.x += (mouseRef.current.x - camera.position.x) * rate;
//     camera.position.y += (-mouseRef.current.y - camera.position.y) * rate;
//     camera.position.z = -position + 8000;
//   });

//   return null;
// }

// // ========== 纯 Canvas 太阳组件 ==========
// function SunCanvas({ preset }: { preset: WeatherPreset }) {
//   const canvasRef = useRef<HTMLCanvasElement>(null);
//   const containerRef = useRef<HTMLDivElement>(null);

//   const sunConfig = useMemo(() => {
//     // 阴天不显示太阳
//     if (!preset.showSun) {
//       return { visible: false };
//     }
//     // 多云太阳可见且明亮
//     return { visible: true, brightness: 0.95, radiusScale: 0.97 };
//   }, [preset.showSun]);

//   useEffect(() => {
//     const canvas = canvasRef.current;
//     const container = containerRef.current;
//     if (!canvas || !container) return;

//     const ctx = canvas.getContext("2d");
//     if (!ctx) return;

//     let animationId: number;
//     let frame = 0;

//     const resizeCanvas = () => {
//       const rect = container.getBoundingClientRect();
//       const dpr = window.devicePixelRatio || 1;
//       canvas.width = rect.width * dpr;
//       canvas.height = rect.height * dpr;
//       canvas.style.width = `${rect.width}px`;
//       canvas.style.height = `${rect.height}px`;
//     };

//     const drawSun = (time: number) => {
//       const { visible, brightness = 1, radiusScale = 1 } = sunConfig;
//       const w = canvas.width;
//       const h = canvas.height;
//       if (w === 0 || h === 0) return;

//       ctx.clearRect(0, 0, w, h);
//       if (!visible) return;

//       const centerX = w * 0.72;
//       const centerY = h * 0.28;
//       const pulse = 0.98 + Math.sin(time * 1.5) * 0.015;
//       const maxRadius = Math.min(w, h) * 0.16;
//       const radius = maxRadius * radiusScale * pulse;

//       // 光晕
//       const glowRadius = radius * 2.5;
//       const glowGrad = ctx.createRadialGradient(
//         centerX,
//         centerY,
//         0,
//         centerX,
//         centerY,
//         glowRadius
//       );
//       const glowAlpha = 0.12 * brightness;
//       glowGrad.addColorStop(0, `rgba(255, 245, 210, ${glowAlpha * 1.3})`);
//       glowGrad.addColorStop(0.3, `rgba(255, 235, 180, ${glowAlpha})`);
//       glowGrad.addColorStop(0.6, `rgba(255, 220, 150, ${glowAlpha * 0.5})`);
//       glowGrad.addColorStop(0.85, `rgba(255, 210, 125, ${glowAlpha * 0.2})`);
//       glowGrad.addColorStop(1, `rgba(255, 200, 100, 0)`);
//       ctx.beginPath();
//       ctx.arc(centerX, centerY, glowRadius, 0, Math.PI * 2);
//       ctx.fillStyle = glowGrad;
//       ctx.fill();

//       // 太阳核心
//       const coreGrad = ctx.createRadialGradient(
//         centerX - radius * 0.06,
//         centerY - radius * 0.05,
//         radius * 0.1,
//         centerX,
//         centerY,
//         radius
//       );
//       coreGrad.addColorStop(0, `rgba(255, 255, 248, ${0.99 * brightness})`);
//       coreGrad.addColorStop(0.12, `rgba(255, 254, 238, ${0.97 * brightness})`);
//       coreGrad.addColorStop(0.25, `rgba(255, 250, 218, ${0.94 * brightness})`);
//       coreGrad.addColorStop(0.4, `rgba(255, 244, 198, ${0.88 * brightness})`);
//       coreGrad.addColorStop(0.55, `rgba(255, 236, 175, ${0.78 * brightness})`);
//       coreGrad.addColorStop(0.7, `rgba(255, 228, 152, ${0.62 * brightness})`);
//       coreGrad.addColorStop(0.82, `rgba(255, 220, 132, ${0.42 * brightness})`);
//       coreGrad.addColorStop(0.92, `rgba(255, 214, 118, ${0.22 * brightness})`);
//       coreGrad.addColorStop(0.98, `rgba(255, 210, 108, ${0.1 * brightness})`);
//       coreGrad.addColorStop(1, `rgba(255, 206, 100, 0)`);
//       ctx.beginPath();
//       ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
//       ctx.fillStyle = coreGrad;
//       ctx.fill();

//       // 高光
//       if (brightness > 0.7) {
//         ctx.beginPath();
//         ctx.arc(
//           centerX - radius * 0.1,
//           centerY - radius * 0.08,
//           radius * 0.09,
//           0,
//           Math.PI * 2
//         );
//         ctx.fillStyle = `rgba(255, 255, 250, ${0.55 * brightness})`;
//         ctx.fill();
//       }
//     };

//     const animate = () => {
//       frame++;
//       drawSun(frame * 0.016);
//       animationId = requestAnimationFrame(animate);
//     };

//     resizeCanvas();
//     animate();

//     const resizeObserver = new ResizeObserver(resizeCanvas);
//     resizeObserver.observe(container);

//     return () => {
//       cancelAnimationFrame(animationId);
//       resizeObserver.disconnect();
//     };
//   }, [sunConfig]);

//   return (
//     <div
//       ref={containerRef}
//       style={{
//         position: "absolute",
//         inset: 0,
//         zIndex: 2,
//         pointerEvents: "none",
//         overflow: "hidden",
//       }}
//     >
//       <canvas
//         ref={canvasRef}
//         style={{
//           position: "absolute",
//           top: 0,
//           left: 0,
//           width: "100%",
//           height: "100%",
//           display: "block",
//         }}
//       />
//     </div>
//   );
// }

// // ========== 主组件 ==========
// export function CloudScene({ preset }: Props) {
//   return (
//     <>
//       <Canvas
//         style={{
//           position: "absolute",
//           inset: 0,
//           width: "100%",
//           height: "100%",
//           pointerEvents: "none",
//           zIndex: 1,
//         }}
//         camera={{ fov: 30, near: 1, far: 3000, position: [0, 0, 6000] }}
//         gl={{ antialias: false, alpha: true }}
//         dpr={[1, 1.5]}
//       >
//         <Suspense fallback={null}>
//           <CameraRig />
//           <CloudField preset={preset} />
//         </Suspense>
//       </Canvas>
//       <SunCanvas preset={preset} />
//     </>
//   );
// }
