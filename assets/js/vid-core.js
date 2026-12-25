/* Video lock: turns a video into a .vid file that no player can open, and back again (AES-CTR).
   Used by sw.js (playback), app.js (fallback) and admin (uploads); tools/build.pl uses the same key.
   It stops saving, direct links and hot-linking. Nothing on the web can stop screen recording. */
((g) => {
  const KEY = 'd3ba9364c21dd2b06da72731c38359d5';
  let key;
  const getKey = () => key || (key = crypto.subtle.importKey('raw', Uint8Array.from(KEY.match(/../g), h => parseInt(h, 16)), 'AES-CTR', false, ['encrypt']));
  // locks or unlocks a piece of the file; at = where the piece starts (a multiple of 16)
  const crypt = async (file, at, data) => {
    const name = file.split('?')[0].split('/').pop().replace(/\.vid$/, '');
    const counter = new Uint8Array(16);
    counter.set(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(name))).subarray(0, 8));
    for (let i = 15, n = at / 16; i > 7; i--) { counter[i] = n % 256; n = Math.floor(n / 256); }
    return crypto.subtle.encrypt({ name: 'AES-CTR', counter, length: 64 }, await getKey(), data);
  };
  const type = (file) => /\.webm(\.vid)?$/i.test(file) ? 'video/webm' : 'video/mp4';
  g.VidLock = { crypt, type };
})(self);
