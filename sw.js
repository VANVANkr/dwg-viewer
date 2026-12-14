// 오프라인 실행 + 다른 앱에서 "공유"로 도면 받기
const VER = 'dwgm-1.3';
const FILES = ['./', 'index.html', 'mobile.css', 'mobile.js', 'dxf.js', 'view.js', 'app.js', 'cmds.js', 'edit.js', 'ui.js', 'bigview.js', 'conv-worker.js', 'dwg2dxf.wasm', 'manifest.json', 'icon-192.png', 'icon-512.png',
  'shim/index.js', 'shim/wasi.js', 'shim/fd.js', 'shim/fs_mem.js', 'shim/fs_opfs.js', 'shim/strace.js', 'shim/debug.js', 'shim/wasi_defs.js'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VER).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VER).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method === 'POST' && u.pathname.endsWith('/share')) {
    e.respondWith((async () => {
      try {
        const fd = await e.request.formData();
        const f = fd.getAll('file').find((x) => x && x.name) || fd.get('file');
        if (f) { const c = await caches.open('dwgm-share'); await c.put('shared-file', new Response(f, { headers: { 'x-name': encodeURIComponent(f.name || 'shared.dwg') } })); }
      } catch (err) { }
      return Response.redirect('./?shared=1', 303);
    })());
    return;
  }
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request)));
});
