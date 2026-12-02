import { NextResponse } from "next/server"
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams
  const lat = Number(q.get("lat")), lon = Number(q.get("lon"))
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return NextResponse.json({ error: "Valid latitude and longitude are required." }, { status: 400 })
  try {
    const url = new URL("https://api.open-meteo.com/v1/forecast")
    url.searchParams.set("latitude", String(lat)); url.searchParams.set("longitude", String(lon))
    url.searchParams.set("daily", "temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max")
    url.searchParams.set("timezone", "auto"); url.searchParams.set("forecast_days", "7")
    const r = await fetch(url, { next: { revalidate: 1800 }, signal: AbortSignal.timeout(10000) })
    if (!r.ok) throw new Error("weather provider unavailable")
    return NextResponse.json({ source: "Open-Meteo", ...(await r.json()) })
  } catch { return NextResponse.json({ error: "Weather forecast is temporarily unavailable." }, { status: 502 }) }
}
