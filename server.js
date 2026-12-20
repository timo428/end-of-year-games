// End of Year Games – lokaler Server (ohne Installation von Paketen)
// Start: node server.js   → dann am Laptop http://localhost:8080 öffnen
// Liefert die Seite aus und verteilt Nachrichten zwischen Laptop und Handys (Server-Sent Events + POST).
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const PORT = +process.env.PORT || 8080, ROOT = __dirname;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.wav': 'audio/wav', '.webp': 'image/webp' };

function lanList() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) for (const a of list || []) {
    if (a.family !== 'IPv4' && a.family !== 4) continue;
    if (a.internal || /^169\.254\./.test(a.address)) continue;
    let score = 0;
    if (/^(en|eth|wlan|wl|Wi-?Fi|WLAN)/i.test(name)) score += 10;
    if (/^(utun|tun|tap|ppp|ipsec|bridge|vmnet|vbox|docker|br-|veth|llw|awdl|zt|tailscale|wg)/i.test(name)) score -= 20;
    if (/^192\.168\./.test(a.address)) score += 5; else if (/^10\./.test(a.address)) score += 2; else if (/^172\.(1[6-9]|2\d|3[01])\./.test(a.address)) score += 1; else score -= 5;
    out.push({ name, address: a.address, score });
  }
  return out.sort((x, y) => y.score - x.score);
}
const lanIPs = () => (process.env.IP ? [process.env.IP] : lanList().map(x => x.address));

const hosts = new Set();          // SSE streams of the TV laptop
const phones = new Map();         // cid -> {res, sid}
const send = (res, obj) => { try { res.write('data: ' + JSON.stringify(obj) + '\n\n'); } catch (e) {} };
const toHosts = obj => hosts.forEach(r => send(r, obj));

function body(req) {
  return new Promise(r => { let b = ''; req.on('data', c => { b += c; if (b.length > 1e6) req.destroy(); }); req.on('end', () => { try { r(JSON.parse(b || '{}')); } catch (e) { r(null); } }); });
}

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  const p = u.pathname;
  res.setHeader('Cache-Control', 'no-store');
  if (p === '/api/info') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ok: 1, ips: lanIPs(), port: PORT, phones: phones.size }));
  }
  if (p === '/api/sse') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Connection': 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write('retry: 1500\n\n');
    const role = u.searchParams.get('role'), cid = u.searchParams.get('cid') || '';
    const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch (e) {} }, 15000);
    if (role === 'host') {
      hosts.add(res);
      send(res, { t: 'list', cids: [...phones.keys()] });
      req.on('close', () => { clearInterval(ping); hosts.delete(res); });
    } else {
      const old = phones.get(cid); if (old) { try { old.res.end(); } catch (e) {} }
      phones.set(cid, { res, sid: u.searchParams.get('sid') || '' });
      toHosts({ t: 'join', cid });
      req.on('close', () => { clearInterval(ping); const cur = phones.get(cid); if (cur && cur.res === res) { phones.delete(cid); toHosts({ t: 'leave', cid }); } });
    }
    return;
  }
  if (p === '/api/up' && req.method === 'POST') {      // phone -> host
    const b = await body(req); if (b && b.cid) toHosts({ t: 'msg', cid: String(b.cid), d: b.d });
    res.writeHead(204); return res.end();
  }
  if (p === '/api/down' && req.method === 'POST') {    // host -> phone(s)
    const b = await body(req);
    if (b && Array.isArray(b.items)) for (const it of b.items) {
      if (it.cid === '*') phones.forEach(ph => send(ph.res, it.d));
      else { const ph = phones.get(String(it.cid)); if (ph) send(ph.res, it.d); }
    }
    res.writeHead(204); return res.end();
  }
  // static files
  let f = decodeURIComponent(p); if (f.endsWith('/')) f += 'index.html';
  const full = path.join(ROOT, path.normalize(f).replace(/^(\.\.[\/\\])+/, ''));
  if (!full.startsWith(ROOT) || path.basename(full) === 'server.js') { res.writeHead(403); return res.end(); }
  fs.readFile(full, (err, data) => {
    if (err) { res.writeHead(404); return res.end('nicht gefunden'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(full).toLowerCase()] || 'application/octet-stream' });
    res.end(data);
  });
});
server.listen(PORT, '0.0.0.0', () => {
  const ip = lanIPs()[0] || 'localhost';
  console.log('\n  End of Year Games läuft.\n');
  console.log('  Laptop/TV:  http://localhost:' + PORT);
  console.log('  Im WLAN:    http://' + ip + ':' + PORT + '   ← diese Adresse nutzen die QR-Codes');
  const others = lanList().filter(x => x.address !== ip);
  if (others.length) console.log('  Weitere Adressen: ' + others.map(x => x.address + ' (' + x.name + ')').join(', '));
  console.log('  Andere Adresse erzwingen: IP=192.168.x.y node server.js\n');
  console.log('  Dieses Fenster offen lassen. Beenden mit Ctrl+C.\n');
});
