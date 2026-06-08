import { useMemo, useState } from "react";
import { CloudScene } from "./CloudScene";
import { RainCanvas } from "./RainCanvas";
import {
  WEATHER_ORDER,
  WEATHER_PRESETS,
  type WeatherType,
} from "./weatherConfig";
import "./WeatherCard.css";

interface Props {
  defaultWeather?: WeatherType;
  location?: string;
  subLocation?: string;
}

export function WeatherCard({
  defaultWeather = "sunny",
  location = "上海",
  subLocation = "Shanghai · CN",
}: Props) {
  const [weather, setWeather] = useState<WeatherType>(defaultWeather);
  const preset = useMemo(() => WEATHER_PRESETS[weather], [weather]);

  const skyStyle = {
    "--sky-top": preset.sky.top,
    "--sky-bottom": preset.sky.bottom,
  } as React.CSSProperties;

  return (
    <div className="weather-card" style={skyStyle}>
      <div className="weather-card__sky" />
      <div className="weather-card__clouds">
        <CloudScene preset={preset} />
      </div>
      <div className="weather-card__rain">
        <RainCanvas preset={preset} />
      </div>

      <div className="weather-card__info">
        <div className="weather-card__location">
          <span>{location}</span>
          <span className="weather-card__location-sub">{subLocation}</span>
        </div>

        <div className="weather-card__temperature">
          {preset.temperature}
          <span className="weather-card__temperature-unit">°C</span>
        </div>
        <div className="weather-card__description">
          <span>{preset.emoji}</span>
          <span>{preset.description}</span>
        </div>

        <div className="weather-card__switcher">
          {WEATHER_ORDER.map((id) => (
            <button
              key={id}
              type="button"
              className={
                "weather-card__switch-btn" +
                (id === weather ? " weather-card__switch-btn--active" : "")
              }
              onClick={() => setWeather(id)}
              title={WEATHER_PRESETS[id].label}
              aria-label={WEATHER_PRESETS[id].label}
            >
              {WEATHER_PRESETS[id].emoji}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
