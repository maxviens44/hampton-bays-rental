import { getStore } from '@netlify/blobs'
import { FEEDS, fetchFeed } from './lib/feeds.js'
import { toNights } from './lib/ical.js'

// Public: returns dates only. Never add names, links or platforms to this response.
export default async function handler() {
  const results = await Promise.all(FEEDS.map(loadNights))
  const merge = (key) => [...new Set(results.flatMap((r) => r[key]))].sort()
  const fresh = results.every((r) => r.fresh)
  return new Response(JSON.stringify({ reserved: merge('reserved'), blocked: merge('blocked') }), {
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-cache',
      // Netlify serves visitors from its cache, so the platforms see few requests.
      'Netlify-CDN-Cache-Control': `public, s-maxage=${fresh ? 300 : 60}, stale-while-revalidate=3600`
    }
  })
}

// Falls back to the last good copy, so an outage never makes taken dates look open.
async function loadNights({ platform, env }) {
  try {
    const nights = toNights(await fetchFeed(env), platform)
    try {
      await getStore('calendar-feeds').setJSON(platform, nights)
    } catch (err) {
      console.error(`${platform} backup not saved: ${err.message}`)
    }
    return { ...nights, fresh: true }
  } catch (err) {
    console.error(`${platform} calendar feed failed: ${err.message}`)
    try {
      const saved = await getStore('calendar-feeds').get(platform, { type: 'json' })
      if (saved) return { ...saved, fresh: false }
    } catch {}
    return { reserved: [], blocked: [], fresh: false }
  }
}
