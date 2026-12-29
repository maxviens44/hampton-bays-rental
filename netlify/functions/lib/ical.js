// Minimal iCal reader for the Airbnb and VRBO export feeds (all-day events only).

export function parseIcal(text) {
  const lines = text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)
  const events = []
  let ev = null
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { ev = {}; continue }
    if (line === 'END:VEVENT') { if (ev) events.push(ev); ev = null; continue }
    if (!ev) continue
    const m = line.match(/^([A-Z-]+)(?:;[^:]*)?:(.*)$/i)
    if (m) ev[m[1].toUpperCase()] = unescapeText(m[2])
  }
  return events
}

// Only real reservations. Both feeds also contain blocked dates (owner blocks and
// dates imported from the other calendars), which would duplicate other bookings.
export function toReservations(text, platform) {
  if (!text.includes('BEGIN:VCALENDAR')) throw new Error('Not an iCal feed')
  const out = []
  for (const ev of parseIcal(text)) {
    const summary = (ev.SUMMARY || '').trim()
    if (!/^reserved\b/i.test(summary) || /^cancelled$/i.test(ev.STATUS || '')) continue
    const checkIn = toDate(ev.DTSTART)
    const checkOut = toDate(ev.DTEND)
    if (!checkIn || !checkOut || checkOut <= checkIn) continue
    out.push({
      platform,
      checkIn,
      checkOut,
      nights: Math.round((Date.parse(checkOut) - Date.parse(checkIn)) / 86400000),
      name: summary.replace(/^reserved\s*[-–:]?\s*/i, '').trim(),
      // Airbnb labels unanswered booking requests "Reserved" too. The only visible
      // difference is that they lack the guest's phone digits. Observed, not documented.
      pending: platform === 'Airbnb' && !/Last 4 Digits\)?:\s*\d/i.test(ev.DESCRIPTION || '')
    })
  }
  return out
}

// Every night the feed says is taken, as dates only: real reservations (including
// unanswered requests) and blocked dates, kept apart.
export function toNights(text, platform) {
  const reserved = new Set()
  const blocked = new Set()
  for (const r of toReservations(text, platform)) addNights(reserved, r.checkIn, r.checkOut)
  for (const ev of parseIcal(text)) {
    if (/^reserved\b/i.test((ev.SUMMARY || '').trim()) || /^cancelled$/i.test(ev.STATUS || '')) continue
    const from = toDate(ev.DTSTART)
    let to = toDate(ev.DTEND)
    if (!from || !to) continue
    // VRBO ends a block on its last blocked night; Airbnb ends it the day after.
    if (platform === 'VRBO') to = nextDay(to)
    // Airbnb closes everything beyond its one-year booking window. That isn't a booking.
    if (Date.parse(to) - Date.parse(from) > 300 * 86400000) continue
    addNights(blocked, from, to)
  }
  return { reserved: [...reserved], blocked: [...blocked] }
}

function addNights(set, from, to) {
  for (let d = from; d < to; d = nextDay(d)) set.add(d)
}

function nextDay(date) {
  return new Date(Date.parse(date) + 86400000).toISOString().slice(0, 10)
}

function toDate(value) {
  const m = (value || '').match(/^(\d{4})(\d{2})(\d{2})/)
  return m ? `${m[1]}-${m[2]}-${m[3]}` : ''
}

function unescapeText(s) {
  return s.replace(/\\([nN,;\\])/g, (_, c) => (c === 'n' || c === 'N' ? '\n' : c))
}
