import { LockstepSession } from './lockstep.js';
import { TIMINGS, RULES, BTN_MASK } from '../core/config.js';
import { PROTOCOL } from './protocol.js';
import { canPlay } from '../shared/roster.js';
import { cleanWear } from '../shared/items.js';
import { cleanLook } from './look.js';
import { weirdport } from './weirdport.js';

// Lobbies and matches between players directly, with no match server. Same methods and callbacks as OnlineClient.
//
// room is the link between them, and the only thing that knows how they are connected:
//   peers()            everyone in it: [{ peer, kind: 'viewer', sameTab: is it me, presence }]
//   presence(patch)    merges into my own presence (null removes a key). The newest copy always reaches the others
//   onPeers(f), onConnection(f), connected(), and listed: false if lobbies can only be found by code
// On the claude.ai page everybody with the page open shares one room, and lobbies are found in their presence. Where each
// lobby is a room of its own, as on Steam, the link also has a directory: { open(info), enter(code), leave(), list() },
// where open() may resolve to a code to use instead of ours, enter() to true or to why not, and list() to
// [{ code, name, ...look }]. And invite() if the platform can ask a friend in.
//
// Presence:
//   l: my lobby  { v, code, open, name, look, ready, guest: who is in it, score, n: matches played }
//   j: the lobby I am in or asking for  { to, code, name, look, ready, ok: the match I am set for }
//   o: host: about to start { to, code, n }          m: match { to, code, n, seed, chars, wear, names, timing }
//   g: game { id, a: frames received, s: first frame, i: buttons and for how many frames, in turns, h: [tick, hash], left }
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const random = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
const text = (s, n) => String(s ?? '').trim().slice(0, n) || 'Player';
// Hardly any frame has a new button, so a list of them is short when written as value, count, value, count.
const runs = (list) => { const out = []; for (const b of list) if (out.at(-2) === b) out[out.length - 1]++; else out.push(b, 1); return out; };
const unroll = (a) => {
  const list = []; if (!Array.isArray(a)) return list;
  for (let i = 0; i + 1 < a.length; i += 2) { const [b, n] = [a[i], a[i + 1]]; if (!Number.isInteger(b) || b < 0 || b > BTN_MASK || !Number.isInteger(n) || n < 1 || list.length + n > 4096) break; for (let k = 0; k < n; k++) list.push(b); }
  return list;
};
export const JOIN_WAIT = 12000, GONE_WAIT = 6000, STALL_WAIT = 15000;

export class RoomClient {
  constructor(room, { name, on, now = () => Date.now() }) {
    Object.assign(this, { room, name: text(name, 16), on, now, rated: false, session: null, mine: null, in_: null, game: null });
    this.me = null; this.lost = 0; this.visit = 0; this.shown = ''; this.told = '';
    const dead = () => this.fail();
    this.stops = [room.onPeers(() => this.look(), dead), room.onConnection((up) => { this.lost = up ? 0 : this.now(); }, dead)];
    this.timer = setInterval(() => this.look(), 100);
  }
  say(patch) { this.room.presence(patch).catch(() => {}); }
  get listed() { return this.room.listed !== false; }
  get invite() { return this.room.invite && (() => this.room.invite()); }

  browse() { this.shown = ''; this.listAt = 0; this.look(); }
  // mine: the lobby I host. in_: the one I am a guest in, or asking to join.
  async openLobby(look, open = true) {
    this.leave(); const { listed, directory } = this.room, visit = ++this.visit; let code = null;
    if (listed === false) { open = false; this.on.joining?.(); code = await directory.open(); if (visit !== this.visit) return; if (!code) return this.on.error?.('Could not reach the online service. Check your internet connection.'); }
    this.mine = { v: PROTOCOL, code: code || Array.from({ length: 4 }, () => LETTERS[random(LETTERS.length)]).join(''), open, name: this.name, look: cleanLook(look), ready: false, guest: null, score: [0, 0], n: 0 };
    if (!code) directory?.open({ code: this.mine.code, open, name: this.name, v: PROTOCOL, ...this.mine.look });
    this.host({});
  }
  host(patch) { Object.assign(this.mine, patch); this.say({ l: this.mine }); this.tell(); }
  async join(code, look) {
    code = String(code).trim().toUpperCase(); const dir = this.room.directory, visit = ++this.visit;
    if (dir) { this.on.joining?.(); const ok = await dir.enter(code); if (visit !== this.visit) return; if (ok !== true) return this.on.error?.(ok || 'No open lobby has that code.'); }
    const find = () => this.others().find((p) => p.presence.l?.code === code), host = find();
    if (!host && !dir) return this.on.error?.('No open lobby has that code. Your friend needs this page open with their lobby waiting.');
    if (host && host.presence.l.v !== PROTOCOL) return this.on.error?.('One of you has an older version of the game. Update both and try again.');
    if (host?.presence.l.guest) return this.on.error?.('That lobby is full.');
    if (this.mine) this.leave();
    this.in_ = { to: host?.peer ?? null, code, look: cleanLook(look), ready: false, ok: -1, since: this.now(), seated: false };
    this.guest({}); this.on.joining?.();
  }
  guest(patch) { Object.assign(this.in_, patch); const { to, code, look, ready, ok } = this.in_; this.say({ j: { to, code, name: this.name, look, ready, ok } }); this.tell(); }
  update(look) { look = cleanLook(look); if (this.mine) this.host({ look, ready: false }); else if (this.in_) this.guest({ look, ready: false }); }
  ready(on) { if (this.mine) this.host({ ready: !!on && !!this.mine.guest }); else if (this.in_?.seated) this.guest({ ready: !!on }); }
  leave() {
    if (this.game && !this.game.over) { this.game.left = true; this.publish(); }
    this.visit++; if (this.mine || this.in_ || this.room.listed === false) this.room.directory?.leave();
    this.mine = this.in_ = this.starting = null; this.told = ''; this.say({ l: null, j: null, o: null });
  }
  close() { this.leave(); this.on = {}; this.stop(); }
  stop() { clearInterval(this.timer); for (const f of this.stops) f(); this.stops = []; }
  fail() { const { closed } = this.on; this.stop(); this.on = {}; closed?.(); }

  others() { return this.room.peers().filter((p) => p.kind === 'viewer' && !p.sameTab); }

  // Reports the lobby whenever anything in it changes: { code, open, side, players: [host, guest or null], score }.
  tell() {
    const l = this.mine || (this.in_?.seated && this.others().find((p) => p.peer === this.in_.to)?.presence.l), j = this.mine ? this.others().find((p) => p.peer === this.mine.guest)?.presence.j : this.in_;
    if (!l) return;
    const seat = (name, look, ready) => (cleanLook(look) ? { name: text(name, 16), ready: !!ready, ...cleanLook(look) } : null);
    const s = { code: l.code, open: !!l.open, side: this.mine ? 0 : 1, players: [seat(l.name, l.look, l.ready), j ? seat(this.mine ? j.name : this.name, j.look, j.ready) : null], score: [0, 1].map((i) => l.score?.[i] | 0) }, key = JSON.stringify(s);
    if (key !== this.told) { this.told = key; this.on.room?.(s); }
  }

  // Runs whenever the room changes, and ten times a second for the timeouts.
  look() {
    // A dropped link ends a match, but not a waiting lobby: hosts switch apps to share the code,
    // and the room puts them back when they return.
    if (this.lost && this.game && !this.game.over && this.now() - this.lost > GONE_WAIT) return this.fail();
    if (!this.me) {
      this.me = this.room.peers().find((p) => p.sameTab)?.peer;
      if (!this.me || !this.room.connected()) { this.me = null; return; }
      this.on.welcome?.({ token: null });
    }
    const others = this.others();
    if (this.game && !this.game.over) return this.play(others.find((p) => p.peer === this.game.peer));
    if (this.mine) this.asHost(others); else if (this.in_) this.asGuest(others);
    if (this.game && !this.game.over) return;
    this.tell();
    const show = (list) => { const key = JSON.stringify(list); if (key !== this.shown) { this.shown = key; this.on.lobbies?.(list); } }, entry = (l) => ({ code: l.code, name: text(l.name, 16), ...cleanLook(l.look || l) });
    if (this.room.directory) { if (!this.mine && !this.in_ && this.now() - (this.listAt || 0) > 3000) { this.listAt = this.now(); this.room.directory.list().then((all) => show(all.filter((l) => l.v === PROTOCOL && cleanLook(l)).map(entry))).catch(() => {}); } return; }
    show(others.map((p) => p.presence.l).filter((l) => l?.v === PROTOCOL && l.open && !l.guest && /^[A-Z]{4}$/.test(l.code) && cleanLook(l.look)).map(entry));
  }

  // Host: seat the first person who asks. Once both are ready, make sure they still answer, and start.
  asHost(others) {
    const l = this.mine, asks = (p) => p?.presence.j?.to === this.me && p.presence.j.code === l.code && cleanLook(p.presence.j.look), now = this.now();
    let p = others.find((q) => q.peer === l.guest);
    if (asks(p)) this.guestAt = now; else if (l.guest && (p || now - this.guestAt > GONE_WAIT)) { this.starting = null; this.say({ o: null }); this.host({ guest: null, ready: false, score: [0, 0] }); }
    if (!l.guest) { p = others.find(asks); if (p) { this.guestAt = now; this.host({ guest: p.peer }); } return; }
    if (!asks(p)) return;
    const j = p.presence.j;
    if (!l.ready || !j.ready) { if (this.starting) { this.starting = null; this.say({ o: null }); } return; }
    if (!this.starting) { this.starting = now; return this.say({ o: { to: p.peer, code: l.code, n: l.n } }); }
    if (j.ok !== l.n) return;
    const look = cleanLook(j.look); this.starting = null;
    const m = {
      to: p.peer, code: l.code, n: l.n, seed: random(2 ** 31), timing: RULES.timing,
      chars: [l.look.char, look.char], wear: [l.look.wear, look.wear], names: [this.name, text(j.name, 16)],
    };
    this.say({ m, o: null }); this.host({ n: l.n + 1, ready: false });
    this.begin(0, p.peer, m);
  }
  asGuest(others) {
    const w = this.in_; if (w.to === null) { const p = others.find((q) => q.presence.l?.code === w.code); if (p) this.guest({ to: p.peer }); }
    const p = others.find((q) => q.peer === w.to), l = p?.presence.l, gone = (why) => { this.leave(); this.on.room?.(null); this.on.error?.(why); };
    if (p) w.seen = this.now();
    if (!l || l.code !== w.code) { // the host may only be away for a moment
      if (p ? w.to !== null : this.now() - (w.seen || w.since) > GONE_WAIT) gone(w.seated ? 'The host closed the lobby.' : 'That lobby is no longer open.');
      return;
    }
    if (l.guest !== this.me) { if (l.guest || w.seated) return gone(w.seated ? 'You left the lobby.' : 'That lobby is full.'); if (this.now() - w.since > JOIN_WAIT) gone('That player did not answer.'); return; }
    if (!w.seated) { w.seated = true; this.tell(); }
    const { o, m } = p.presence;
    if (m?.to === this.me && m.code === w.code && m.n === w.ok) { w.ok = -1; w.ready = false; return this.begin(1, w.to, m); }
    if (o?.to === this.me && o.code === w.code && w.ready && w.ok !== o.n) this.guest({ ok: o.n });
  }

  begin(side, peer, m) {
    this.game = { id: `${m.code}${m.seed}`, peer, side, out: [], first: 1, seen: this.now(), moved: this.now(), got: 0, h: null };
    const chars = m.chars.map((c) => (canPlay(c) ? c : 'pip'));
    this.session = new LockstepSession({ seed: m.seed, side, chars, send: (x) => {
      if (x.t === 'in') { this.game.out.push(x.b); this.publish(); } else if (x.t === 'lag') this.game.n = x.n; else { this.game.h = [x.f, x.h]; (this.game.mine ||= new Map()).set(x.f, x.h); }
    } });
    for (const b of this.session.match.boards) b.T = TIMINGS[m.timing] || TIMINGS.classic;
    if (side) this.guest({ ready: false, ok: -1 });
    this.publish();
    this.on.start?.(this.session, { side, rated: false, chars, wear: [0, 1].map((i) => cleanWear(m.wear?.[i])), opponent: text(m.names[1 - side], 16) });
  }
  publish() {
    const g = this.game;
    this.say({ g: { id: g.id, a: g.got, s: g.first, i: runs(g.out), h: g.h, n: g.n, ...(g.left && { left: true }) } });
  }

  play(p) {
    const g = this.game, m = this.session.match, now = this.now(), r = p?.presence.g;
    if (p) g.seen = now;
    if (r?.id === g.id) {
      // Everything they sent that we lack; repeats and gaps are skipped, and they resend until we confirm.
      const s = r.s | 0, list = unroll(r.i);
      for (let f = Math.max(s, g.got + 1); f - s < list.length; f++) {
        const b = list[f - s]; if (f !== g.got + 1) break;
        this.session.remoteInput(f, b); g.got = f; g.moved = now;
      }
      if (r.n !== g.n0) { g.n0 = r.n; this.session.remoteLag(r.n); }
      const drop = Math.min(g.out.length, (r.a | 0) - g.first + 1); // they have these
      if (drop > 0) { g.out.splice(0, drop); g.first += drop; }
      if (Array.isArray(r.h) && g.mine?.has(r.h[0]) && g.mine.get(r.h[0]) !== r.h[1]) return this.end('void', 'desync');
    }
    if (m.winner !== null) return this.end(m.winner, 'topout');
    if (r?.id === g.id && r.left || now - g.seen > GONE_WAIT || now - g.moved > STALL_WAIT) return this.end(g.side, 'left');
    if (g.told !== g.got) { g.told = g.got; this.publish(); }
  }
  end(winner, reason) {
    this.game.over = true; // what we last published stays up, in case they still need it
    this.publish(); if (this.mine && (winner === 0 || winner === 1)) this.host({ score: this.mine.score.map((s, i) => s + (i === winner)) });
    this.on.end?.({ winner, reason, rated: false });
  }
}

// Resolves to the link players share here: the game platform's in the desktop app, the page's on claude.ai, the lobby service's where this was built for it
// (service: { game, key }), or null.
export async function findRoom(service) {
  if (globalThis.desktop?.room) return globalThis.desktop.room;
  try { return (await globalThis.claude?.use?.('room')) || (service ? weirdport(service) : null); } catch { return null; }
}
