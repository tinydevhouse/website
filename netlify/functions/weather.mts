import process from 'node:process';

const codeToWx = (c: number) =>
  c === 0
    ? 'clear'
    : c <= 2
      ? 'partly'
      : c === 3
        ? 'overcast'
        : c <= 48
          ? 'fog'
          : (c >= 71 && c <= 77) || c === 85 || c === 86
            ? 'snow'
            : 'rain';
function localHour(value: string) {
  const match = /T([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!match) throw new Error('Missing daylight data');
  // Only send approximate light transitions, not a minute-precise solar calendar.
  return Number(match[1]) + Math.round(Number(match[2]) / 30) / 2;
}

export default async function weather() {
  try {
    const { SCENE_LATITUDE, SCENE_LONGITUDE } = process.env;
    if (!SCENE_LATITUDE || !SCENE_LONGITUDE) throw new Error('No weather configuration');
    const forecast = new URL('https://api.open-meteo.com/v1/forecast');
    forecast.search = new URLSearchParams({
      latitude: SCENE_LATITUDE,
      longitude: SCENE_LONGITUDE,
      current: 'temperature_2m,weather_code',
      daily: 'sunrise,sunset',
      timezone: 'Europe/Stockholm',
      forecast_days: '2',
    }).toString();
    const response = await fetch(forecast, { signal: AbortSignal.timeout(4500) });
    if (!response.ok) throw new Error('Forecast unavailable');
    const { current, daily } = await response.json();
    const { temperature_2m: temp, weather_code: code } = current;
    if (!Number.isFinite(temp) || !Number.isInteger(code) || code < 0 || code > 99)
      throw new Error('Invalid conditions');

    // Include tomorrow so a cached result can span local midnight.
    const days = [0, 1].map((i) => {
      const date = daily.time[i];
      const rise = localHour(daily.sunrise[i]);
      const set = localHour(daily.sunset[i]);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || rise >= set) throw new Error('Invalid day');
      return { date, rise, set };
    });
    const cold = temp < 0 ? 'freezing' : temp === 0 ? 'zero' : temp < 8 ? 'cool' : 'mild';
    return Response.json(
      { wx: codeToWx(code), cold, days },
      {
        headers: {
          'Cache-Control': 'public, max-age=300',
          'Netlify-CDN-Cache-Control': 'public, durable, s-maxage=3600',
        },
      }
    );
  } catch {
    return Response.json({}, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
