// Open-Meteo: kostenlos, ohne Key. Standort nur nach Erlaubnis oder per Ortssuche.
export interface Day { date: string; tmax: number; tmin: number; rain: number; wind: number }
export interface Place { name: string; lat: number; lon: number }

export async function findPlace(q: string): Promise<Place | undefined> {
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=1&language=de`)
  const j = await r.json()
  const p = j.results?.[0]
  return p && { name: `${p.name}${p.country ? ', ' + p.country : ''}`, lat: p.latitude, lon: p.longitude }
}
export async function forecast(p: Place): Promise<Day[]> {
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lon}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max&timezone=auto&forecast_days=14`)
  if (!r.ok) throw new Error('Wetter nicht erreichbar')
  const d = (await r.json()).daily
  return d.time.map((date: string, i: number) => ({ date, tmax: d.temperature_2m_max[i], tmin: d.temperature_2m_min[i], rain: d.precipitation_probability_max[i] ?? 0, wind: d.wind_speed_10m_max[i] ?? 0 }))
}
export const myPosition = () => new Promise<GeolocationPosition>((res, rej) => navigator.geolocation.getCurrentPosition(res, rej, { timeout: 10000 }))
