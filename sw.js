/* Plays the locked videos. The page asks for play/<name>, an address that does not exist on the server.
   This file fetches the matching piece of assets/video/<name>.vid, unlocks it and hands it to the player.
   Opening or saving a play/ address outside the player gives "not found". Everything else is left alone. */
importScripts('assets/js/vid-core.js');
const SCOPE = self.registration.scope;
const PLAY = new URL('play/', SCOPE).pathname;
const FIRST = 192 * 1024, PIECE = 512 * 1024, CLIP = 256 * 1024; // a small first piece, so playback starts quickly

self.addEventListener('install', (e) => {
  self.skipWaiting();
  // page loads skip this worker completely where the browser supports it, so the site stays as fast as before
  if (e.addRoutes) e.waitUntil(Promise.resolve().then(() => e.addRoutes({ condition: { requestMode: 'navigate' }, source: 'network' })).catch(() => {}));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('message', (e) => { if (e.data === 'claim') e.waitUntil(self.clients.claim()); });

const notFound = () => new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' } });

// a dropped connection gets two more tries
const get = async (url, opt, left = 2) => {
  try { const r = await fetch(url, opt); if (r.status < 500 || !left) return r; } catch (e) { if (!left) throw e; }
  await new Promise(ok => setTimeout(ok, 300));
  return get(url, opt, left - 1);
};

// the server's version mark, so the browser never mixes pieces of an old and a new file
const mark = (r) => { const o = {}; for (const k of ['ETag', 'Last-Modified']) if (r.headers.get(k)) o[k] = r.headers.get(k); return o; };

// background clips wait while a film is loading, so the film gets the whole connection (20 seconds at most)
let films = 0, quiet = 0;
const myTurn = async () => { for (const end = Date.now() + 20000; (films || Date.now() < quiet) && Date.now() < end;) await new Promise(ok => setTimeout(ok, 120)); };

const serve = async (req, path, film) => {
  const player = req.destination === 'video' || (req.destination === '' && req.mode === 'no-cors');
  if (!player || req.method !== 'GET') return notFound();
  const file = new URL('assets/video/' + path.slice(PLAY.length) + '.vid', SCOPE).href;
  const head = { 'Content-Type': VidLock.type(file), 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' };
  const range = /bytes=(\d+)-(\d*)/.exec(req.headers.get('range') || '');
  if (!range) {
    const r = await get(file); if (!r.ok) return notFound();
    const all = await VidLock.crypt(file, 0, await r.arrayBuffer());
    return new Response(all, { status: 200, headers: { ...head, ...mark(r), 'Content-Length': String(all.byteLength) } });
  }
  if (!film) await myTurn();
  const from = Number(range[1]), start = from - (from % 16);
  const to = Math.min(range[2] ? Number(range[2]) : Infinity, from + (!from ? FIRST : film ? PIECE : CLIP) - 1);
  const r = await get(file, { headers: { Range: `bytes=${start}-${to}` } });
  if (r.status === 416) return new Response(null, { status: 416, headers: { 'Content-Range': r.headers.get('content-range') || 'bytes */*' } });
  if (!r.ok) return notFound();
  let buf = await r.arrayBuffer(), total;
  if (r.status === 206) total = Number((r.headers.get('content-range') || '').split('/')[1]);
  else { total = buf.byteLength; buf = buf.slice(start, to + 1); } // server without range support sends the whole file
  const piece = (await VidLock.crypt(file, start, buf)).slice(from - start);
  return new Response(piece, { status: 206, headers: { ...head, ...mark(r), 'Content-Length': String(piece.byteLength), 'Content-Range': `bytes ${from}-${from + piece.byteLength - 1}/${total}` } });
};

self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (u.origin !== self.location.origin || !u.pathname.startsWith(PLAY)) return;
  const film = u.search === '?film';
  if (film) films++;
  e.respondWith(serve(e.request, u.pathname, film).catch(notFound).finally(() => { if (film) { films--; quiet = Date.now() + 400; } }));
});
