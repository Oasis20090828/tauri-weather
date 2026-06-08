import { shaderMaterial } from "@react-three/drei";
import { extend } from "@react-three/fiber";

const SunShaderMaterial = shaderMaterial(
  {
    uTime: 0,
    uAspect: 1,
    uSunSize: 1,
  },

  /* vertex */
  `
  varying vec2 vUv;

  void main() {
      vUv = uv;

      gl_Position =
          projectionMatrix *
          modelViewMatrix *
          vec4(position,1.0);
  }
  `,

  /* fragment */
  `
  varying vec2 vUv;

  uniform float uTime;
  uniform float uAspect;
  uniform float uSunSize;

  float hash(vec2 p){
      p = fract(p * vec2(123.34,456.21));
      p += dot(p,p+45.32);
      return fract(p.x*p.y);
  }

  float noise(vec2 p){
      vec2 i = floor(p);
      vec2 f = fract(p);

      vec2 u = f*f*(3.0-2.0*f);

      return mix(
          mix(hash(i), hash(i+vec2(1.,0.)), u.x),
          mix(hash(i+vec2(0.,1.)), hash(i+vec2(1.,1.)), u.x),
          u.y
      );
  }

  float fbm(vec2 p){
      float s = 0.0;
      float a = 0.5;

      for(int i=0;i<5;i++){
          s += noise(p)*a;
          p*=2.03;
          a*=0.5;
      }

      return s;
  }

  void main(){

      vec2 uv = vUv;

      vec2 sunCenter = vec2(0.5,0.85);

      vec2 diff = vec2(
          (uv.x-sunCenter.x)*uAspect,
          uv.y-sunCenter.y
      );

      float d = length(diff);

      vec3 col = vec3(0.0);

      float ss = uSunSize*uSunSize;

      //------------------------------------
      // Core
      //------------------------------------

      float innerGlow =
          exp(
              -d*d/(0.002*ss)
          );

      vec3 sunColor =
          vec3(
              1.0,
              0.95,
              0.72
          );

      col += sunColor * innerGlow * 1.2;

      //------------------------------------
      // Mid corona
      //------------------------------------

      float midGlow =
          exp(
              -d*d/(0.01*ss)
          );

      col +=
          vec3(
              1.0,
              0.88,
              0.55
          )
          * midGlow
          * 0.45;

      //------------------------------------
      // Outer atmosphere
      //------------------------------------

      float wideGlow =
          exp(
              -d*d/(0.06*ss)
          );

      col +=
          vec3(
              1.0,
              0.85,
              0.5
          )
          * wideGlow
          * 0.15;

      //------------------------------------
      // God Rays
      //------------------------------------

      float angle =
          atan(
              diff.y,
              diff.x
          );

      float rayNoise =
          fbm(
              vec2(
                  angle*3.0,
                  uTime*0.02
              )
          );

      float ray1 =
          pow(
              max(
                  sin(
                      angle*6.0 +
                      rayNoise*2.0
                  ),
                  0.0
              ),
              3.0
          );

      float ray2 =
          pow(
              max(
                  sin(
                      angle*10.0 -
                      uTime*0.015 +
                      rayNoise
                  ),
                  0.0
              ),
              4.0
          );

      float ray3 =
          pow(
              max(
                  sin(
                      angle*14.0 +
                      uTime*0.01
                  ),
                  0.0
              ),
              5.0
          );

      float rays =
          ray1*0.5 +
          ray2*0.3 +
          ray3*0.2;

      float rayFalloff =
          exp(
              -d*d/(0.04*ss)
          )
          *
          smoothstep(
              0.0,
              0.02*uSunSize,
              d
          );

      col +=
          vec3(
              1.0,
              0.97,
              0.88
          )
          *
          rays
          *
          rayFalloff
          *
          0.22;

      //------------------------------------
      // Tone
      //------------------------------------

      col = pow(
          col,
          vec3(0.85)
      );

      gl_FragColor =
          vec4(col,1.0);
  }
  `
);

extend({ SunShaderMaterial });

export default SunShaderMaterial;
