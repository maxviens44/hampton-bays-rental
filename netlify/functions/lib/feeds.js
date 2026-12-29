// The feed links are private, so they live in Netlify environment variables, never in this repo.
export const FEEDS = [
  { platform: 'Airbnb', env: 'AIRBNB_ICAL_URL' },
  { platform: 'VRBO', env: 'VRBO_ICAL_URL' }
]

export async function fetchFeed(env) {
  const url = process.env[env]
  if (!url) throw new Error('link not set up')
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; calendar-sync)', Accept: 'text/calendar' },
    signal: AbortSignal.timeout(8000)
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const text = await res.text()
  if (!text.includes('BEGIN:VCALENDAR')) throw new Error('Not an iCal feed')
  return text
}
