export type WeatherType =
  | "sunny"
  | "cloudy"
  | "fog"
  | "overcast"
  | "rain"
  | "thunder";

export type RainLevel = "light" | "moderate" | "heavy" | "storm";

export interface CloudConfig {
  count: number;
  opacityMin: number;
  opacityMax: number;
  yMin: number;
  yMax: number;
  scaleMin: number;
  scaleMax: number;
  fogNear: number;
  fogFar: number;
}

export interface RainConfig {
  enabled: boolean;
  level: RainLevel;
  count: number;
  speedMin: number;
  speedMax: number;
  lengthMin: number;
  lengthMax: number;
  color: string;
}

export interface LightningConfig {
  enabled: boolean;
  probability: number;
  color: string;
}

export interface WeatherPreset {
  id: WeatherType;
  label: string;
  emoji: string;
  cloud: CloudConfig;
  sky: { top: string; bottom: string };
  fogColor: string;
  rain: RainConfig;
  lightning: LightningConfig;
  showSun: boolean;
  sunCovered?: boolean;
  temperature: number;
  description: string;
}

const noRain: RainConfig = {
  enabled: false,
  level: "light",
  count: 0,
  speedMin: 0,
  speedMax: 0,
  lengthMin: 0,
  lengthMax: 0,
  color: "rgba(170,190,215,0.6)",
};

const noLightning: LightningConfig = {
  enabled: false,
  probability: 0,
  color: "rgba(255,250,220,0.85)",
};

export const RAIN_LEVELS: Record<
  RainLevel,
  Omit<RainConfig, "enabled" | "color">
> = {
  light: {
    level: "light",
    count: 80,
    speedMin: 3,
    speedMax: 5,
    lengthMin: 6,
    lengthMax: 10,
  },
  moderate: {
    level: "moderate",
    count: 150,
    speedMin: 5,
    speedMax: 8,
    lengthMin: 10,
    lengthMax: 16,
  },
  heavy: {
    level: "heavy",
    count: 220,
    speedMin: 7,
    speedMax: 11,
    lengthMin: 14,
    lengthMax: 22,
  },
  storm: {
    level: "storm",
    count: 300,
    speedMin: 10,
    speedMax: 15,
    lengthMin: 18,
    lengthMax: 28,
  },
};

export const WEATHER_PRESETS: Record<WeatherType, WeatherPreset> = {
  sunny: {
    id: "sunny",
    label: "晴天",
    emoji: "☀️",
    cloud: {
      count: 3800,
      opacityMin: 0.4,
      opacityMax: 0.65,
      yMin: -180,
      yMax: -40,
      scaleMin: 0.6,
      scaleMax: 1.6,
      fogNear: 150,
      fogFar: 3100,
    },
    sky: { top: "#4A90D9", bottom: "#87CEEB" },
    fogColor: "#87CEEB",
    rain: noRain,
    lightning: noLightning,
    showSun: true,
    temperature: 28,
    description: "阳光明媚",
  },
  cloudy: {
    id: "cloudy",
    label: "多云",
    emoji: "⛅",
    cloud: {
      count: 5000,
      opacityMin: 0.5,
      opacityMax: 0.7,
      yMin: -180,
      yMax: -30,
      scaleMin: 0.6,
      scaleMax: 1.6,
      fogNear: 100,
      fogFar: 3000,
    },
    sky: { top: "#4A90D9", bottom: "#87CEEB" },
    fogColor: "#87CEEB",
    rain: noRain,
    lightning: noLightning,
    showSun: true,
    sunCovered: true,
    temperature: 22,
    description: "局部多云",
  },
  fog: {
    id: "fog",
    label: "雾天",
    emoji: "🌫️",
    cloud: {
      count: 7000,
      opacityMin: 0.55,
      opacityMax: 0.85,
      yMin: -160,
      yMax: 40,
      scaleMin: 0.9,
      scaleMax: 1.8,
      fogNear: -200,
      fogFar: 1500,
    },
    sky: { top: "#C8D0D8", bottom: "#E0E6EC" },
    fogColor: "#D8DEE4",
    rain: noRain,
    lightning: noLightning,
    showSun: false,
    temperature: 14,
    description: "大雾弥漫",
  },
  overcast: {
    id: "overcast",
    label: "阴天",
    emoji: "☁️",
    cloud: {
      count: 10000,
      opacityMin: 0.7,
      opacityMax: 0.9,
      yMin: -10,
      yMax: 220,
      scaleMin: 0.7,
      scaleMax: 1.8,
      fogNear: 0,
      fogFar: 2800,
    },
    sky: { top: "#5A6A7E", bottom: "#8B9AAB" },
    fogColor: "#8B9AAB",
    rain: noRain,
    lightning: noLightning,
    showSun: false,
    temperature: 18,
    description: "阴云密布",
  },
  rain: {
    id: "rain",
    label: "雨天",
    emoji: "🌧️",
    cloud: {
      count: 8000,
      opacityMin: 0.75,
      opacityMax: 0.9,
      yMin: 0,
      yMax: 220,
      scaleMin: 0.7,
      scaleMax: 1.8,
      fogNear: 0,
      fogFar: 2700,
    },
    sky: { top: "#3D4F62", bottom: "#5A6A7E" },
    fogColor: "#5A6A7E",
    rain: {
      ...RAIN_LEVELS.moderate,
      enabled: true,
      color: "rgba(170,190,215,0.55)",
    },
    lightning: noLightning,
    showSun: false,
    temperature: 15,
    description: "中雨",
  },
  thunder: {
    id: "thunder",
    label: "雷雨",
    emoji: "⛈️",
    cloud: {
      count: 9000,
      opacityMin: 0.8,
      opacityMax: 0.95,
      yMin: 0,
      yMax: 220,
      scaleMin: 0.8,
      scaleMax: 1.9,
      fogNear: -50,
      fogFar: 2600,
    },
    sky: { top: "#2D3A48", bottom: "#4A5A6E" },
    fogColor: "#4A5A6E",
    rain: {
      ...RAIN_LEVELS.heavy,
      enabled: true,
      color: "rgba(170,190,215,0.6)",
    },
    lightning: {
      enabled: true,
      probability: 0.008,
      color: "rgba(255,250,220,0.85)",
    },
    showSun: false,
    temperature: 12,
    description: "雷阵雨",
  },
};

export const WEATHER_ORDER: WeatherType[] = [
  "sunny",
  "cloudy",
  "fog",
  "overcast",
  "rain",
  "thunder",
];
