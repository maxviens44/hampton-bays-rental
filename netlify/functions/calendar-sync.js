import { isAuthenticated } from './lib/auth.js'
import { FEEDS, fetchFeed } from './lib/feeds.js'
import { toReservations } from './lib/ical.js'

const CACHE_MS = 5 * 60 * 1000 // the page polls every 30s; don't hit the platforms that often
const cache = new Map()

export default async function handler(request) {
  if (!isAuthenticated(request)) return json(401, { error: 'Unauthorized' })
  if (request.method !== 'GET') return json(405, { error: 'Method not allowed' })
  return json(200, { feeds: await Promise.all(FEEDS.map(loadFeed)) })
}

async function loadFeed({ platform, env }) {
  if (!process.env[env]) return { platform, ok: false, error: 'not set up', reservations: [] }

  const hit = cache.get(platform)
  if (hit && Date.now() - hit.at < CACHE_MS) return { platform, ok: true, reservations: hit.reservations }

  try {
    const reservations = toReservations(await fetchFeed(env), platform)
    cache.set(platform, { at: Date.now(), reservations })
    return { platform, ok: true, reservations }
  } catch (err) {
    console.error(`${platform} calendar feed failed: ${err.message}`)
    return { platform, ok: false, error: 'could not be loaded', reservations: [] }
  }
}

function json(status, obj) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
  })
}
