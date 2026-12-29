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

function toDate(value) {
  const m = (value || '').match(/^(\d{4})(\d{2})(\d{2})/)
  return m ? `${m[1]}-${m[2]}-${m[3]}` : ''
}

function unescapeText(s) {
  return s.replace(/\\([nN,;\\])/g, (_, c) => (c === 'n' || c === 'N' ? '\n' : c))
}
