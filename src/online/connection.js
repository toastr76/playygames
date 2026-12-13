/* =====================================================================
   Online · Verbindung (Supabase Realtime, ohne React)

   Ein Raum = ein Channel "pnp-room-<CODE>".
     Presence   jeder Teilnehmer meldet sich mit { id, name, colorId, avatarId, host, joinedAt } an
     Broadcast  'room'           Host -> alle:   { room }              aktueller, autoritativer Raumzustand
                'player_action'  Spieler -> Host: { action }           Spielzug / Intent
                'reject'         Host -> Spieler: { to, id, reason }   Aktion abgelehnt (veraltet, nicht dran ...)
                'hello'          Spieler -> Host: { from }             "Schick mir den aktuellen Stand"

   Wiederverbinden: Bricht der Channel ab (Funkloch, Standby, Server-Neustart), wird er mit wachsender Pause
   neu aufgebaut. Nach jedem erfolgreichen Beitritt meldet sich das Gerät erneut per Presence an und fragt
   (als Mitspieler) mit 'hello' den aktuellen Stand ab. nudge() beschleunigt das, z. B. wenn das Netz
   zurückkommt oder die App wieder sichtbar wird.
   ===================================================================== */

const EVENTS = { room: 'room', action: 'player_action', reject: 'reject', hello: 'hello' };

class RoomConnection {
  constructor({ client, code, me, isHost, joinedAt, handlers }) {
    this.client = client;
    this.code = code;
    this.me = me;
    this.isHost = isHost;
    this.joinedAt = joinedAt || Date.now();
    this.handlers = handlers || {};
    this.channel = null;
    this.status = 'idle';
    this.closed = false;
    this.attempt = 0;
    this.generation = 0;
    this.retryTimer = null;
  }

  async connect() {
    if (this.closed) return;
    clearTimeout(this.retryTimer);
    const gen = ++this.generation;
    const old = this.channel;
    this.channel = null;
    this.setStatus(this.attempt === 0 && !old ? 'connecting' : 'reconnecting');
    /* Erst den alten Channel vollständig entfernen: realtime-js liefert sonst für dasselbe Topic den alten zurück. */
    if (old) await this.client.removeChannel(old).catch(() => {});
    if (gen !== this.generation || this.closed) return;

    const channel = this.client.channel('pnp-room-' + this.code, {
      config: { broadcast: { self: false, ack: false }, presence: { key: this.me.id } },
    });
    const on = (event, fn) => channel.on('broadcast', { event }, ({ payload }) => {
      if (gen === this.generation && payload) fn(payload);
    });
    on(EVENTS.room, (p) => this.emit('room', p.room));
    on(EVENTS.action, (p) => { if (this.isHost) this.emit('action', p.action); });
    on(EVENTS.reject, (p) => { if (p.to === this.me.id) this.emit('reject', p); });
    on(EVENTS.hello, (p) => { if (this.isHost) this.emit('hello', p); });
    channel.on('presence', { event: 'sync' }, () => {
      if (gen === this.generation) this.emit('members', flattenPresence(channel.presenceState()));
    });

    this.channel = channel;
    channel.subscribe((status) => {
      if (gen !== this.generation || this.closed) return;
      if (status === 'SUBSCRIBED') {
        this.attempt = 0;
        this.setStatus('connected');
        channel.track(this.presencePayload()).catch(() => {});
        if (!this.isHost) this.hello();
        this.emit('subscribed');
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        this.scheduleReconnect();
      }
    });
  }

  presencePayload() {
    const m = this.me;
    return { id: m.id, name: m.name, colorId: m.colorId, avatarId: m.avatarId, host: this.isHost, joinedAt: this.joinedAt };
  }

  scheduleReconnect() {
    if (this.closed) return;
    this.setStatus('reconnecting');
    clearTimeout(this.retryTimer);
    const delay = Math.min(10000, 800 * Math.pow(1.7, this.attempt++));
    this.retryTimer = setTimeout(() => this.connect(), delay);
  }

  /* Netz zurück / App wieder sichtbar: sofort prüfen. force: Verbindung auf jeden Fall neu aufbauen
     (nach einem Netzwechsel kann der Socket noch "verbunden" wirken, obwohl er tot ist). */
  nudge(force) {
    if (this.closed) return;
    if (force || this.status !== 'connected') {
      this.attempt = 0;
      this.connect();
    } else if (!this.isHost) {
      this.hello();
    }
  }

  send(event, payload) {
    if (!this.channel || this.status !== 'connected') return false;
    this.channel.send({ type: 'broadcast', event, payload }).catch(() => {});
    return true;
  }

  sendRoom(room) { return this.send(EVENTS.room, { room }); }
  sendAction(action) { return this.send(EVENTS.action, { action }); }
  sendReject(to, id, reason) { return this.send(EVENTS.reject, { to, id, reason }); }
  hello() { return this.send(EVENTS.hello, { from: this.me.id }); }

  updateMe(me) {
    this.me = me;
    if (this.channel && this.status === 'connected') this.channel.track(this.presencePayload()).catch(() => {});
  }

  setStatus(status) {
    if (this.status === status) return;
    this.status = status;
    this.emit('status', status);
  }

  emit(name, payload) {
    const fn = this.handlers[name];
    if (typeof fn === 'function') fn(payload);
  }

  close() {
    this.closed = true;
    clearTimeout(this.retryTimer);
    const ch = this.channel;
    this.channel = null;
    if (ch) {
      ch.untrack().catch(() => {});
      this.client.removeChannel(ch).catch(() => {});
    }
  }
}

/* Presence-Zustand -> Liste der Teilnehmer (ein Eintrag pro Spieler-ID, sortiert nach Beitritt). */
function flattenPresence(state) {
  const byId = new Map();
  Object.keys(state || {}).forEach((key) => {
    (state[key] || []).forEach((meta) => {
      if (!meta || typeof meta.id !== 'string') return;
      const prev = byId.get(meta.id);
      if (!prev || (meta.joinedAt || 0) < (prev.joinedAt || 0)) {
        byId.set(meta.id, {
          id: meta.id,
          name: String(meta.name || 'Spieler').slice(0, 14),
          colorId: meta.colorId,
          avatarId: meta.avatarId,
          host: !!meta.host,
          joinedAt: typeof meta.joinedAt === 'number' ? meta.joinedAt : 0,
        });
      }
    });
  });
  return [...byId.values()].sort((a, b) => (b.host ? 1 : 0) - (a.host ? 1 : 0) || a.joinedAt - b.joinedAt);
}

export { RoomConnection, flattenPresence, EVENTS };
