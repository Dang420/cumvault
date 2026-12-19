export async function onRequestGet({ request }) {
  const id = new URL(request.url).searchParams.get('id') || '';
  if (!/^[A-Za-z0-9]+$/.test(id)) return Response.json({ frames: [] }, { status: 400 });
  const headers = { 'User-Agent': 'Mozilla/5.0', 'Referer': 'https://cumvault.pages.dev/' };
  let best = null;
  for (let i = 0; i < 6; i++) {
    try {
      const r = await fetch('https://www.pornhub.com/webmasters/video_by_id?id=' + id, { headers });
      const j = await r.json();
      const v = j && j.video;
      const thumbs = (v && v.thumbs ? v.thumbs.map(t => t && t.src).filter(Boolean) : []);
      const distinct = [...new Set(thumbs)];
      const ds = String((v && v.duration) || '').split(':').map(Number);
      let dur = ds.reduce((a, b) => a * 60 + (b || 0), 0);
      if (!dur || dur < 60) dur = 600;
      let frames = [];
      if (distinct.length > 2) {
        // e.g. ei.phncdn .../original/(...)1.jpg .. 16.jpg — real distinct frames.
        const picks = [0, 2, 4, 6, 8, 10, 12, 14, distinct.length - 1];
        frames = [...new Set(picks.map(n => distinct[Math.min(n, distinct.length - 1)]))];
      } else if (distinct.length === 1 && /vts:\d+/.test(distinct[0]) && !/[?&]hash=/.test(distinct[0])) {
        // Signed-per-frame URLs (hash=) 403 when vts changes; hdnea-style ones allow it.
        frames = [0.06, 0.16, 0.26, 0.36, 0.46, 0.56, 0.66, 0.76, 0.86]
          .map(f => distinct[0].replace(/vts:\d+/, 'vts:' + Math.max(5, Math.floor(dur * f))));
      }
      if (!frames.length) {
        // Valid video but no cyclable frames (e.g. per-frame signed thumb):
        // return empty so the card uses its Ken Burns fallback.
        if (distinct.length) break;
        continue;
      }
      if (!best) best = { frames, duration: dur };
      const chk = await fetch(frames[Math.floor(frames.length / 2)], { headers });
      if (chk.ok) {
        return Response.json({ frames, duration: dur },
          { headers: { 'Cache-Control': 'public, max-age=1800' } });
      }
    } catch (e) { /* retry: webmasters API intermittently returns HTML */ }
  }
  return Response.json(best || { frames: [] },
    { headers: { 'Cache-Control': 'public, max-age=300' } });
}
