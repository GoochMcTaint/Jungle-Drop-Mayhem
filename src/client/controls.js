// Playing and moving through the menus with a keyboard or a controller, and the page where their buttons are changed.
// Everything here also runs on a phone, where it only matters once something is plugged in.
import { ACTIONS, BTN, DEFAULT_KEYS, DEFAULT_PAD, goodPad, keyName, padName, upgradeKeys, upgradePad } from './keys.js';

export function controls(ctx) {
  const { $, all, app, keys, load, save, seen, busy } = ctx;
  const saved = upgradeKeys(load('keys', null)), pad = upgradePad(load('pad', null));
  if (saved && Object.keys(DEFAULT_KEYS).every((a) => Array.isArray(saved[a]) && saved[a].length === 2)) keys.setKeys(saved);
  if (goodPad(pad)) keys.pad = { ...DEFAULT_PAD, ...pad };
  let device = 'pointer', family = keys.family; // device: what was used last: 'pointer', 'keys' or 'pad'
  const name = (action) => (device === 'pad' ? padName(keys.pad[action], keys.family) : device === 'keys' ? keyName(keys.keys[action].find(Boolean)) : null);
  const arrows = ['LEFT', 'RIGHT', 'UP', 'DOWN'];
  // "{swap}" and the like in a line of text become the button that does it.
  const fill = (t) => t.replace(/\{(\w+)\}/g, (m, k) => (k === 'move' ? (device === 'pad' ? 'the D-pad or left stick' : arrows.every((a) => keys.keys[a][0]?.startsWith('Arrow')) ? 'the arrow keys' : arrows.map((a) => keyName(keys.keys[a].find(Boolean))).join(', ')) : keys.pad[k.toUpperCase()] !== undefined ? name(k.toUpperCase()) : m));

  // ---- changing the buttons ----
  let tab = 'keys', listening = null; // listening: { action, slot }, waiting for a new key or button
  function hint() {
    if (tab === 'keys') return 'Pick a key to change it. You can also drag tiles with the mouse.';
    const found = keys.found(); if (!found) return 'This page is not allowed to read controllers.';
    return found.length ? `Found: ${found.join(', ')}. Pick a button to change it.` : 'No controller found. Press any button on it. If you started the game from Steam, try turning Steam Input off for it.';
  }
  function paint(focus) {
    const onPad = tab === 'pad', what = listening && ACTIONS.find((a) => a[0] === listening.action)[1].toLowerCase();
    $('keyHint').textContent = listening ? `Press a ${onPad ? 'controller button' : 'key'} for ${what}.` : hint();
    for (const b of all('[data-device]')) b.setAttribute('aria-pressed', b.dataset.device === tab);
    $('keys').className = tab;
    $('keys').replaceChildren(...ACTIONS.map(([action, label]) => {
      const row = document.createElement('div'), s = document.createElement('span'); s.textContent = label; row.append(s);
      (onPad ? [keys.pad[action]] : keys.keys[action]).forEach((code, slot) => {
        const b = document.createElement('button'), on = listening?.action === action && listening.slot === slot, now = onPad ? padName(code, keys.family) : keyName(code);
        b.type = 'button'; b.textContent = on ? 'Press' : now; b.className = on ? 'wait' : ''; b.dataset.key = action + slot; b.setAttribute('aria-label', onPad ? `${label}: ${now}` : `${label}, key ${slot + 1}: ${now}`);
        b.onclick = () => { listening = on ? null : { action, slot }; paint(action + slot); }; row.append(b);
      });
      return row;
    }));
    ctx.fit(); if (focus) document.querySelector(`[data-key=${focus}]`)?.focus({ preventScroll: true });
  }
  for (const b of all('[data-device]')) b.onclick = () => { tab = b.dataset.device; listening = null; paint(); };
  $('resetKeys').onclick = () => { listening = null; if (tab === 'pad') { keys.pad = { ...DEFAULT_PAD }; save('pad', keys.pad); } else { keys.setKeys(structuredClone(DEFAULT_KEYS)); save('keys', keys.keys); } paint(); };
  addEventListener('keydown', (e) => { // while listening, the next key goes to the binding and nowhere else
    if (!listening) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat || !e.code) return;
    const { action, slot } = listening; if (tab === 'pad' && e.code !== 'Escape') return;
    listening = null; if (tab === 'keys') { keys.bind(action, slot, e.code); save('keys', keys.keys); } paint(action + slot);
  }, true);

  // ---- what is in the player's hands ----
  function using(d) {
    if (d === device && (d !== 'pad' || family === keys.family)) return;
    device = d; family = keys.family; document.body.classList.toggle('keyed', d !== 'pointer'); ctx.changed(name);
    if (app.screen === 'options' && !listening) paint(document.activeElement?.dataset?.key);
  }
  addEventListener('pointerdown', () => using('pointer'), true);
  addEventListener('keydown', () => using('keys'), true);

  // ---- the menus ----
  // To the nearest control in a direction.
  function go(dx, dy) {
    const list = [...$('panel').querySelectorAll('button,input')].filter((b) => seen(b) && !b.disabled && getComputedStyle(b).visibility !== 'hidden' && !(app.screen === 'pick' && b.closest('#pickRow,#pickStage'))), from = document.activeElement;
    if (app.screen === 'pick' && dx) return ctx.spin(dx); // left and right turn the line-up
    if (!list.includes(from)) return (app.screen === 'pick' ? $('confirm') : list[0])?.focus();
    if (from.type === 'range' && dx) { from.value = +from.value + dx; from.oninput(); from.onchange(); return; }
    if (app.screen === 'pick') return list[Math.max(0, Math.min(list.length - 1, list.indexOf(from) - dy))].focus();
    if (from.id === 'thisItem' && dx) return $(dx < 0 ? 'prevItem' : 'nextItem').click();
    if (from.closest('.menu') && from.id !== 'toProfile') { // a list: one line at a time. The profile sits beside it
      if (dx > 0 && list.includes($('toProfile'))) return $('toProfile').focus({ preventScroll: true });
      const lines = list.filter((b) => b.id !== 'toProfile'), to = dy && lines[lines.indexOf(from) + dy]; if (!to) return;
      to.focus({ preventScroll: true }); return ctx.lit(to);
    }
    const c = (el) => { const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, [x, y] = c(from);
    let best = null, score = Infinity;
    for (const el of list) { const [a, b] = c(el), along = (a - x) * dx + (b - y) * dy, off = Math.abs((a - x) * dy) + Math.abs((b - y) * dx); if (el !== from && along > 4 && along + off * 2.5 < score) { score = along + off * 2.5; best = el; } }
    best?.focus({ preventScroll: true });
  }
  const typing = () => document.activeElement?.tagName === 'INPUT' && document.activeElement.type !== 'range' && !document.activeElement.readOnly;
  // One press, however it was made: 'yes', 'no' (back) or 'pause'. Returns whether it meant anything here.
  function press(what) {
    if (busy()) return true;
    if (ctx.reveal.open) { ctx.reveal.press(); return true; }
    if (app.mode === 'splash') { ctx.skip(); return true; }
    if (app.mode === 'tutorial') { if (what === 'yes') ctx.nextLesson(); return true; }
    if (app.mode === 'play') { if (what === 'pause') ctx.pause(); return what === 'pause'; }
    if ($('panel').hidden) return false;
    if (app.screen === 'pause' && what === 'pause') { ctx.pause(); return true; }
    if (app.screen === 'scene' && what === 'yes') { ctx.scene.press(); return true; }
    if (what !== 'yes') { ctx.back(); return true; }
    return false;
  }
  addEventListener('keydown', (e) => {
    if (typing()) return;
    const yes = ['Enter', 'NumpadEnter', 'Space'].includes(e.code), pause = keys.is('PAUSE', e.code), quit = $('coachQuit');
    if (app.mode === 'tutorial') { if (e.code === 'Escape' && !e.repeat) quit.dispatchEvent(new Event('held')); if (yes) { e.preventDefault(); if (!e.repeat) press('yes'); } return; }
    if (ctx.join.on() && !busy()) { // the two sides of the keyboard join here
      const side = { Space: 'left', Enter: 'right', NumpadEnter: 'right' }[e.code]; if (side) { e.preventDefault(); if (!e.repeat) ctx.join.down(side); return; }
      if (e.code === 'Escape' && !e.repeat && (ctx.join.up('right') || ctx.join.up('left'))) return e.preventDefault();
    }
    if (yes) { if (e.repeat || press('yes')) e.preventDefault(); return; } // otherwise the focused button takes it
    if ((pause && (app.mode === 'play' || app.screen === 'pause')) || e.code === 'Escape') { if (!e.repeat && press(pause && (app.mode === 'play' || app.screen === 'pause') ? 'pause' : 'no')) e.preventDefault(); return; }
    if ($('panel').hidden || e.ctrlKey || e.metaKey || e.altKey) return;
    const d = { ArrowRight: [1, 0], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowUp: [0, -1], KeyD: [1, 0], KeyS: [0, 1], KeyA: [-1, 0], KeyW: [0, -1] }[e.code]; if (d) { e.preventDefault(); go(...d); }
  });
  addEventListener('keyup', (e) => { if (app.mode === 'tutorial' && e.code === 'Escape') $('coachQuit').dispatchEvent(new Event('let')); });
  addEventListener('gamepadconnected', () => { keys.readPad(); if (app.screen === 'options' && !listening) paint(document.activeElement?.dataset?.key); });
  addEventListener('gamepaddisconnected', (e) => { if (ctx.join.on()) ctx.join.up(e.gamepad?.index); if (app.screen === 'options' && !listening) paint(document.activeElement?.dataset?.key); if (device === 'pad' || app.both) ctx.away(); });
  let quitting = false;
  // Once a frame. In menus the bottom button always chooses and the right one goes back, whatever they do in a match.
  function frame() {
    const { fresh, move, any } = keys.padPressed(), hit = (i) => i !== null && fresh >> i & 1; if (any) using('pad');
    const hold = app.mode === 'tutorial' && !!(keys.menuWas >> 1 & 1); if (hold !== quitting) $('coachQuit').dispatchEvent(new Event((quitting = hold) ? 'held' : 'let'));
    if (ctx.join.on() && !busy()) { for (const [n, b] of keys.padsPressed()) { ctx.audio.unlock(); if (b & 1) ctx.join.down(n); else if (b & 2 && !ctx.join.up(n)) ctx.back(); } if (!move) return; }
    if (!fresh && !move) return; ctx.audio.unlock();
    if (listening) { if (!fresh) return; const { action, slot } = listening; listening = null; if (tab === 'pad') { keys.bindPad(action, 31 - Math.clz32(fresh)); save('pad', keys.pad); } return paint(action + slot); }
    if (hit(keys.pad.PAUSE) && (app.mode === 'play' || app.screen === 'pause')) return press('pause');
    if (busy() || ((app.screen === 'result' || app.screen === 'perkPick') && ctx.since() < 600)) return; // still mashing from the match
    if (typing()) { if (hit(0) || hit(1)) document.activeElement.blur(); return; }
    if (!$('panel').hidden) { if (move & BTN.LEFT) go(-1, 0); if (move & BTN.RIGHT) go(1, 0); if (move & BTN.UP) go(0, -1); if (move & BTN.DOWN) go(0, 1); }
    if (hit(0)) { if (!press('yes') && !$('panel').hidden) document.activeElement?.click(); } else if (hit(1) && app.mode !== 'tutorial' && app.mode !== 'play') press('no');
  }
  return { frame, fill, name, open: () => { listening = null; tab = device === 'pad' ? 'pad' : 'keys'; paint(); }, get keyed() { return device !== 'pointer'; } };
}

// The button in Options that brings the Steam Deck / Linux app up to date: check, download, restart.
// The Android app: the page asks GitHub for the version, and the app fetches the file and hands it to the phone's installer (MainActivity.java).
// Its versions are named by the commits of the download repository, "Jungle Drop Mayhem 0.22.0".
const APK = 'https://api.github.com/repos/GoochMcTaint/Drop-Rumble-Download/';
export async function newApk(current, fetch = globalThis.fetch) {
  let r; try { r = await Promise.all(['commits?path=Drop-Rumble.apk&per_page=1', 'contents/Drop-Rumble.apk'].map((q) => fetch(APK + q, { cache: 'no-store' }))); } catch { return { error: 'Could not reach GitHub. Check your internet connection.' }; }
  if (r.some((q) => !q.ok)) return { error: 'GitHub is not answering right now. Try again later.' };
  const [[last], { size }] = await Promise.all(r.map((q) => q.json())), version = /(\d+)\.(\d+)\.(\d+)/.exec(last?.commit.message), n = (v) => +v[1] * 1e6 + +v[2] * 1e3 + +v[3];
  return version && n(version) > n(/(\d+)\.(\d+)\.(\d+)/.exec(current)) ? { version: version[0], size } : {};
}
function phoneUpdates(current) {
  if (!globalThis.DroidUpdate) return null;
  let progress = () => {}, done = null;
  globalThis.droidUpdate = (percent, error) => { if (percent < 0) done?.({ error }); else if (percent > 100) done?.({}); else progress(percent); };
  return { check: () => newApk(current), get: () => new Promise((ok) => { done = ok; DroidUpdate.update(); }), onProgress: (f) => { progress = f; } };
}
export function updater($, fit) {
  const updates = globalThis.desktop?.update || phoneUpdates($('version').textContent); if (!updates) return;
  const step = (note, text, next) => { $('updateNote').textContent = note; $('update').textContent = text; $('update').disabled = !next; $('update').onclick = next; fit(); if (next && document.activeElement === document.body) $('update').focus({ preventScroll: true }); };
  const check = async () => {
    step('Asking GitHub', 'Checking', null); const r = await updates.check();
    if (r.error) return step(r.error, 'Check again', check);
    if (!r.version) return step('You have the newest version.', 'Check again', check);
    step(`Version ${r.version} is out. Your progress is kept.`, `Update (${r.size < 1e6 ? `${Math.round(r.size / 1e3)} KB` : `${Math.round(r.size / 1e6)} MB`})`, fetchIt);
  };
  const fetchIt = async () => {
    step('Downloading. You can keep playing.', '0%', null); const r = await updates.get();
    if (r.error) return step(r.error, 'Try again', check);
    if (updates.restart) step('The update is ready.', 'Restart now', () => updates.restart()); else step('Say yes when your phone asks to install it.', 'Check again', check);
  };
  updates.onProgress((p) => { $('update').textContent = `${p}%`; });
  $('updates').hidden = false; step('', 'Check for updates', check);
}
