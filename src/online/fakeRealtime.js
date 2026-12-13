/* =====================================================================
   Nur für die Entwicklung: Attrappe für Supabase Realtime (Broadcast + Presence) zwischen Browser-Tabs
   desselben Browsers, über BroadcastChannel. Aktiv mit `VITE_FAKE_REALTIME=1 npm run dev`, wenn keine
   Supabase-Variablen gesetzt sind. Im Produktions-Build wird sie nicht eingebunden.

   Netzausfall simulieren (Konsole oder Tests):  window.__pnpFakeNet.down()  /  window.__pnpFakeNet.up()
   ===================================================================== */

const HEARTBEAT_MS = 1500;
const PEER_TIMEOUT_MS = 4500;
const net = { up: true, channels: new Set() };

class FakeChannel {
  constructor(topic, opts) {
    this.topic = topic;
    this.key = (opts && opts.config && opts.config.presence && opts.config.presence.key) || 'anon';
    this.tab = Math.random().toString(36).slice(2, 10);
    this.handlers = [];
    this.peers = new Map();
    this.meta = null;
    this.bc = null;
    this.statusCb = null;
    this.joined = false;
  }

  on(type, filter, cb) {
    this.handlers.push({ type, event: filter && filter.event, cb });
    return this;
  }

  subscribe(cb) {
    this.statusCb = cb;
    net.channels.add(this);
    this.bc = new BroadcastChannel('pnp-fake-rt:' + this.topic);
    this.bc.onmessage = (e) => { if (net.up && this.joined) this.receive(e.data); };
    this.hb = setInterval(() => {
      if (!net.up || !this.joined) return;
      if (this.meta) this.post({ t: 'presence', tab: this.tab, key: this.key, meta: this.meta });
      this.prune();
    }, HEARTBEAT_MS);
    this.tryJoin();
    return this;
  }

  tryJoin() {
    if (!net.up || this.joined || !this.statusCb) return;
    setTimeout(() => {
      if (!net.up || this.joined || !this.bc) return;
      this.joined = true;
      this.post({ t: 'who', tab: this.tab });
      this.statusCb('SUBSCRIBED');
    }, 60);
  }

  drop() {
    if (!this.joined) return;
    this.joined = false;
    this.peers.clear();
    if (this.statusCb) this.statusCb('CHANNEL_ERROR');
  }

  post(msg) {
    if (this.bc && net.up) this.bc.postMessage(msg);
  }

  receive(m) {
    if (m.t === 'broadcast') {
      this.handlers.filter((h) => h.type === 'broadcast' && h.event === m.event).forEach((h) => h.cb({ payload: m.payload }));
    } else if (m.t === 'presence') {
      this.peers.set(m.tab, { key: m.key, meta: m.meta, at: Date.now() });
      this.sync();
    } else if (m.t === 'who') {
      if (this.meta) this.post({ t: 'presence', tab: this.tab, key: this.key, meta: this.meta });
    } else if (m.t === 'leave') {
      if (this.peers.delete(m.tab)) this.sync();
    }
  }

  prune() {
    let changed = false;
    this.peers.forEach((p, tab) => { if (Date.now() - p.at > PEER_TIMEOUT_MS) { this.peers.delete(tab); changed = true; } });
    if (changed) this.sync();
  }

  sync() {
    this.handlers.filter((h) => h.type === 'presence' && h.event === 'sync').forEach((h) => h.cb());
  }

  presenceState() {
    const out = {};
    const add = (key, meta) => { (out[key] = out[key] || []).push(meta); };
    if (this.meta) add(this.key, this.meta);
    this.peers.forEach((p) => add(p.key, p.meta));
    return out;
  }

  async send({ event, payload }) {
    if (!net.up || !this.joined) return 'error';
    this.post({ t: 'broadcast', event, payload: JSON.parse(JSON.stringify(payload)) });
    return 'ok';
  }

  async track(meta) {
    this.meta = meta;
    this.post({ t: 'presence', tab: this.tab, key: this.key, meta });
    this.sync();
    return 'ok';
  }

  async untrack() {
    this.meta = null;
    this.post({ t: 'leave', tab: this.tab });
    return 'ok';
  }

  close() {
    this.post({ t: 'leave', tab: this.tab });
    clearInterval(this.hb);
    net.channels.delete(this);
    this.joined = false;
    if (this.bc) this.bc.close();
    this.bc = null;
    if (this.statusCb) { const cb = this.statusCb; this.statusCb = null; cb('CLOSED'); }
  }
}

/* Erst beim Aufruf installieren (keine Seiteneffekte beim Import: so bleibt die Attrappe aus dem Produktions-Build). */
function createFakeRealtime() {
  if (typeof window !== 'undefined') {
    window.__pnpFakeNet = {
      down() { net.up = false; net.channels.forEach((c) => c.drop()); },
      up() { net.up = true; window.dispatchEvent(new Event('online')); },
      isUp: () => net.up,
    };
  }
  return {
    channel: (topic, opts) => new FakeChannel(topic, opts),
    removeChannel: async (ch) => { ch.close(); return 'ok'; },
  };
}

export { createFakeRealtime };
