// Combines guest CRM entries with Airbnb/VRBO reservations from the calendar feeds.
// Direct (and Other) entries pass through untouched. When a reservation matches a CRM
// entry on the same platform, the CRM entry's guest details stay and the feed's dates win.
// A stay entered in the CRM counts as confirmed, so only unmatched ones can be pending.
(function (root) {
  function mergeBookings(entries, feeds, today) {
    const out = entries.map(e => ({ ...e }));
    for (const feed of feeds) {
      if (!feed.ok) continue;
      const open = out.filter(e => e.platform === feed.platform && e.checkIn && e.checkOut);
      const take = test => {
        const i = open.findIndex(test);
        return i < 0 ? null : open.splice(i, 1)[0];
      };
      const left = feed.reservations.filter(r => {
        const e = take(e => e.checkIn === r.checkIn && e.checkOut === r.checkOut);
        if (e && !e.name) e.name = r.name;
        return !e;
      });
      for (const r of left) {
        const e = take(e => e.checkIn < r.checkOut && e.checkOut > r.checkIn);
        if (e) {
          e.syncNote = `Dates updated from ${feed.platform} (CRM says ${e.checkIn} to ${e.checkOut})`;
          Object.assign(e, { checkIn: r.checkIn, checkOut: r.checkOut, nights: r.nights, name: e.name || r.name });
        } else {
          out.push({ ...r, name: r.name || `${feed.platform} guest`, syncNote: r.pending ? 'Pending? Looks like a request not yet accepted on Airbnb' : `Synced from ${feed.platform}` });
        }
      }
      // Feeds drop past stays, so only an upcoming one that is missing is worth a look.
      for (const e of open) {
        if (e.checkIn > today) e.syncNote = `Not in the ${feed.platform} calendar. Cancelled?`;
      }
    }
    return out;
  }
  root.mergeBookings = mergeBookings;
})(typeof window === 'undefined' ? globalThis : window);
