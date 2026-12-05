// LiquidWavesVJsystem — dev preview server with live reload. Run: node dev.js
// Zero dependencies. Serves the project and pushes a "reload" event over
// Server-Sent Events whenever index.html or anything under tests/ changes,
// so the preview page refreshes itself while you edit.
// Lives on port 8900 so it can run alongside serve.js (8899, pure static).
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const root = __dirname;
const port = Number(process.env.PORT) || 8900;

const clients = new Set();          // live SSE connections
let timer = null;

function broadcastReload () {
    const msg = 'event: reload\ndata: changed\n\n';
    for (const res of clients) { try { res.write(msg); } catch (e) {} }
}

/* debounce: editors may write several times in a burst (atomic save) */
function scheduleReload () {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { timer = null; broadcastReload(); }, 150);
}

/* Watch the project root recursively; only index.html and tests/* matter
   for a visual reload. */
const RELOAD = /(^|[\\/])index\.html$|^tests[\\/].*\.(html|js)$/;
try {
    fs.watch(root, { recursive: true }, (evt, name) => {
        if (name && RELOAD.test(name)) scheduleReload();
    });
} catch (e) {
    console.warn('watch failed (live reload disabled): ' + e.message);
}

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.webp': 'image/webp',
};

http.createServer((req, res) => {
    const urlPath = decodeURIComponent(req.url.split('?')[0]);

    /* live-reload channel */
    if (urlPath === '/__reload') {
        res.writeHead(200, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache, no-transform',
            'Connection': 'keep-alive',
        });
        res.write(': connected\n\n');
        clients.add(res);
        req.on('close', () => clients.delete(res));
        return;
    }

    const rel = urlPath === '/' ? '/preview.html' : urlPath;
    const fp = path.normalize(path.join(root, rel));
    if (!fp.startsWith(root)) { res.writeHead(403); res.end('forbidden'); return; }
    fs.readFile(fp, (err, data) => {
        if (err) {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('404 not found: ' + rel);
            return;
        }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream' });
        res.end(data);
    });
}).listen(port, '0.0.0.0', () => {
    console.log('LiquidWavesVJsystem — dev preview (live reload):');
    console.log('  preview:  http://localhost:' + port + '/');
    console.log('  app:      http://localhost:' + port + '/index.html');
    for (const [name, list] of Object.entries(os.networkInterfaces()))
        for (const ni of list || [])
            if (ni.family === 'IPv4' && !ni.internal)
                console.log('  network:  http://' + ni.address + ':' + port + '/  (' + name + ')');
    console.log('  editing index.html or tests/* reloads the preview automatically');
});
