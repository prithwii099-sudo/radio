import type { MoodId } from '../data/moods';

export interface DhakaWeatherReport {
  temperatureC: number;
  weatherCode: number;
  rainMm: number;
  isRaining: boolean;
  answer: string;
  conditionLabel: string;
  matchedMood: MoodId;
}

const DHAKA_LAT = 23.8103;
const DHAKA_LON = 90.4125;

export function classifyDhakaWeather(
  weatherCode: number,
  rainMm: number,
  temperatureC: number
): DhakaWeatherReport {
  const cleanRain = Number.isFinite(rainMm) ? Math.max(0, rainMm) : 0;
  const cleanTemp = Number.isFinite(temperatureC) ? Math.round(temperatureC) : 28;
  const code = Number.isFinite(weatherCode) ? weatherCode : 0;

  // WMO weather interpretation codes: 51-67 drizzle/rain, 80-82 showers, 95-99 thunderstorm
  const rainyCode =
    (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || (code >= 95 && code <= 99);
  const isRaining = rainyCode || cleanRain >= 0.05;

  let conditionLabel = 'Clear sky';
  let matchedMood: MoodId = 'hopeful';
  let answer = 'No, the sky is dry right now.';

  if (code >= 95) {
    conditionLabel = 'Thunderstorm';
    matchedMood = 'lonely';
    answer = 'Yes, a storm is passing over Dhaka right now.';
  } else if (code === 65 || code === 82 || cleanRain >= 4.0) {
    conditionLabel = 'Heavy monsoon rain';
    matchedMood = 'lonely';
    answer = 'Yes, heavy rain is falling over Dhaka right now.';
  } else if (isRaining) {
    conditionLabel = code >= 51 && code <= 57 ? 'Light drizzle' : 'Steady rain';
    matchedMood = 'nostalgic';
    answer = 'Yes, it is raining in Dhaka right now.';
  } else if (code === 45 || code === 48) {
    conditionLabel = 'Humid mist';
    matchedMood = 'nostalgic';
    answer = 'No rain right now, just river mist hanging low.';
  } else if (code >= 1 && code <= 3) {
    conditionLabel = code === 3 ? 'Overcast cloud' : 'Partly cloudy';
    matchedMood = code === 3 ? 'nostalgic' : 'hopeful';
    answer =
      code === 3
        ? 'No rain right now, though monsoon clouds are sitting low.'
        : 'No rain right now — warm light between clouds.';
  }

  return {
    temperatureC: cleanTemp,
    weatherCode: code,
    rainMm: Number(cleanRain.toFixed(1)),
    isRaining,
    answer,
    conditionLabel,
    matchedMood,
  };
}

export async function fetchDhakaWeather(signal?: AbortSignal): Promise<DhakaWeatherReport> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${DHAKA_LAT}&longitude=${DHAKA_LON}&current=temperature_2m,rain,weather_code&timezone=Asia%2FDhaka`;
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`Open-Meteo HTTP ${res.status}`);
  }
  const json = (await res.json()) as {
    current?: {
      temperature_2m?: number;
      rain?: number;
      weather_code?: number;
    };
  };

  if (!json.current) {
    throw new Error('Missing Open-Meteo current payload');
  }

  return classifyDhakaWeather(
    json.current.weather_code ?? 0,
    json.current.rain ?? 0,
    json.current.temperature_2m ?? 28
  );
}
