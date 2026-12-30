import { PROTOCOL } from './protocol.js';

// Two players linked directly, introduced by the Weirdport lobby service (https://www.weirdport.com/lobby-guide). For testing until
// the match server is up. It is the kind of link RoomClient in room.js asks for: what a player "says" is a set of keys that
// always reaches the other side. The service only carries the introduction; the match goes straight between the players over
// WebRTC, so each can see the other's internet address, and the lobby page says so.
//
// There is no public list: people meet by code, and the service makes the code.
const URL_ = 'wss://lobby.weirdport.com', LINK_WAIT = 15000, PACE = 30, SURE = 250; // PACE: milliseconds between messages. After losses a connection only carries a little, and more would queue up
export const WHY = {
  no_room: 'No open lobby has that code.', other_build: 'One of you has an older version of the game. Update both and try again.', full: 'That lobby is full.', refused: 'That lobby is full.',
  host_left: 'The host closed the lobby.', expired: 'That lobby is no longer open.', slow_down: 'Too many tries. Wait a moment and try again.', unknown_game: 'This version can no longer play online. Please update the game.',
};
const LOST = 'Could not reach the online service. Check your internet connection.', BLOCKED = 'Your two networks would not connect. Try another one, such as mobile data.';

// game, key: this game's own at the service. The key comes from the build settings and is never in this repository.
export function weirdport({ game, key, url = URL_ }) {
  const me = crypto.randomUUID(), watch = new Set(); let mine = {}, unsaid = null, timer = 0, sure = 0, ws = null, link = null, dead = null;
  const changed = () => { for (const f of watch) f(); };
  const dial = (path, more = {}) => new WebSocket(`${url}${path}?${new URLSearchParams({ game, key, build: `p${PROTOCOL}`, ...more })}`);
  const tell = (msg) => { if (ws?.readyState === 1) ws.send(JSON.stringify(msg)); };
  // The match itself (g) goes over a channel that never repeats a lost message, because there each would hold up all that follow, for a
  // second at times. Each one holds everything not yet confirmed, so the next makes up for it. Now and then it goes the sure way too, for the last one.
  const surely = () => {
    if (link?.ch?.bufferedAmount) { sure = setTimeout(surely, SURE); return; }
    sure = 0; if (mine.g) { unsaid = { ...unsaid, g: mine.g }; flush(true); }
  };
  const flush = (all) => {
    clearTimeout(timer); timer = 0; if (!unsaid || link?.ch?.readyState !== 'open') return;
    const { g, ...rest } = unsaid, quick = g && !all && link.fast.readyState === 'open';
    if (quick && link.fast.bufferedAmount) { timer = setTimeout(() => flush(), PACE); if (!Object.keys(rest).length) return; } // still busy: by then there is something newer to say
    if (quick) { link.fast.send(JSON.stringify({ g })); sure ||= setTimeout(surely, SURE); }
    const say = quick ? rest : unsaid; unsaid = null; if (Object.keys(say).length) link.ch.send(JSON.stringify(say));
  };

  // peer: the service's number for them, only on the host's side. done(true) once we can talk.
  function connect(iceServers, peer, done = () => {}) {
    const pc = new RTCPeerConnection({ iceServers }), l = { pc, peer, ch: null, fast: pc.createDataChannel('fast', { negotiated: true, id: 100, ordered: false, maxRetransmits: 0 }), theirs: null, id: null }, say = (data) => tell({ type: 'signal', ...(peer !== undefined && { peer }), data });
    link = l; let ok = false;
    const lost = () => { if (link !== l) return; link = null; clearTimeout(late); pc.close(); if (peer !== undefined) tell({ type: 'drop', peer }); done(false); changed(); };
    const late = setTimeout(() => { if (!ok) lost(); }, LINK_WAIT);
    l.lost = lost;
    pc.onicecandidate = (e) => { if (e.candidate) say({ candidate: e.candidate }); };
    pc.onconnectionstatechange = () => { if (['failed', 'closed'].includes(pc.connectionState)) lost(); };
    const use = (ch) => {
      l.ch = ch; ch.onclose = lost;
      ch.onopen = () => { ok = true; clearTimeout(late); ch.send(JSON.stringify({ id: me, ...mine })); unsaid = null; };
      ch.onmessage = (e) => { // from another player's game: anything can be in it. RoomClient checks what each key holds
        let m; try { m = e.data.length < 65536 && JSON.parse(e.data); } catch { /* not ours */ }
        if (!m || typeof m !== 'object' || Array.isArray(m)) return;
        const first = !l.theirs; if (first) { if (typeof m.id !== 'string' || m.id === me) return; l.id = m.id.slice(0, 40); l.theirs = {}; }
        for (const k of ['l', 'j', 'o', 'm', 'g']) if (k in m) { if (m[k] && typeof m[k] === 'object') l.theirs[k] = m[k]; else delete l.theirs[k]; }
        if (first) done(true);
        changed();
      };
    };
    l.fast.onmessage = (e) => { if (l.theirs) l.ch.onmessage(e); };
    const early = []; // candidates can overtake the description
    l.signal = async (d) => {
      try {
        if (d?.description) {
          await pc.setRemoteDescription(d.description); for (const c of early.splice(0)) await pc.addIceCandidate(c);
          if (d.description.type === 'offer') { await pc.setLocalDescription(); say({ description: pc.localDescription }); }
        } else if (d?.candidate) { if (pc.remoteDescription) await pc.addIceCandidate(d.candidate); else early.push(d.candidate); }
      } catch { /* a bad message is ignored: without a good one the link times out */ }
    };
    if (peer === undefined) { use(pc.createDataChannel('game')); pc.setLocalDescription().then(() => say({ description: pc.localDescription })).catch(lost); }
    else pc.ondatachannel = (e) => use(e.channel);
  }
  function leave() {
    flush(true); const w = ws, l = link; ws = link = null;
    if (w) { w.onmessage = w.onclose = null; w.close(1000); }
    if (l) { l.pc.onconnectionstatechange = null; l.fast.onmessage = null; if (l.ch) l.ch.onclose = l.ch.onmessage = null; setTimeout(() => l.pc.close(), 500); } // time for the last words
  }

  const directory = {
    // Resolves to the lobby's code, or to nothing if the service cannot be reached.
    open: () => new Promise((ok) => {
      leave(); const w = ws = dial('/host'); let code = null;
      w.onmessage = (e) => {
        const m = JSON.parse(e.data);
        if (m.type === 'room') ok(code = String(m.code));
        else if (m.type === 'knock') tell({ type: link ? 'drop' : 'admit', peer: m.peer });
        else if (m.type === 'peer' && !link) connect(m.iceServers, m.peer);
        else if (m.type === 'signal' && link?.peer === m.peer) link.signal(m.data);
        else if (m.type === 'left' && link?.peer === m.peer && !link.theirs) link.lost();
      };
      w.onclose = () => { if (ws === w) ws = null; ok(null); if (code && !link) dead?.(); }; // two who are linked can play on without it
    }),
    // Resolves to true, or to why not.
    enter: (code) => new Promise((ok) => {
      leave(); const w = ws = dial(`/join/${encodeURIComponent(code)}`, { name: 'Player' }); let why = null;
      w.onmessage = (e) => {
        const m = JSON.parse(e.data);
        if (m.type === 'admitted') connect(m.iceServers, undefined, (up) => ok(up || BLOCKED)); else if (m.type === 'signal') link?.signal(m.data); else if (m.type === 'closed') why = WHY[m.reason] || LOST;
      };
      w.onclose = () => { if (ws === w) ws = null; if (!link) ok(why || LOST); };
    }),
    leave, list: async () => [],
  };
  return {
    directory, listed: false, connected: () => true, onConnection: () => () => {},
    peers: () => [{ peer: me, kind: 'viewer', sameTab: true, presence: mine }, ...(link?.theirs ? [{ peer: link.id, kind: 'viewer', sameTab: false, presence: link.theirs }] : [])],
    onPeers: (f, lost) => { watch.add(f); dead = lost; queueMicrotask(f); return () => { watch.delete(f); dead = null; }; },
    presence: async (patch) => {
      mine = { ...mine, ...patch }; for (const k in mine) if (mine[k] === null) delete mine[k];
      unsaid = { ...unsaid, ...patch }; timer ||= setTimeout(() => flush(), PACE);
    },
  };
}
