import { abilityOf, abilitiesOf } from '../shared/abilities.js';
import { Match } from '../core/match.js';
import { IDLE, FALL } from '../core/board.js';
import { Bot } from '../ai/bot.js';
import { TICKS_PER_SECOND, COUNTDOWN_TICKS, COLORS, ROWS, START_ROWS } from '../core/config.js';
import { OnlineClient } from '../net/client.js';
import { RoomClient, findRoom } from '../net/room.js';
import { PLAYABLE, BOSS, who, canPlay } from '../shared/roster.js';
import { battle, rivals, STAGES } from '../shared/campaign.js';
import { newRun, cleanRun, roundBattle, roundDone, takePerk, goals, ROUNDS } from '../shared/adventure.js';
import { LINES, perkName, perkText } from '../shared/perks.js';
import { WAYS, blitzBattle, blitzGoals } from '../shared/blitz.js';
import { starGoals, starsFor, speedBonus } from '../shared/stars.js';
import { rankOf, rankHint } from '../shared/rank.js';
import { Lesson, STEPS, PARTS } from '../shared/lessons.js';
import { Audio, soundEvents, BATTLE_SONGS } from './audio.js';
import { Input } from './input.js';
import { controls, updater } from './controls.js';
import { HALVES, keyName, padName } from './keys.js';
import { Renderer, ENDING, uiScale } from './render.js';
import { MenuArt } from './title.js';
import { Picker } from './pick.js';
import { Stage } from './stage.js';
import { Curtain } from './curtain.js';
import { drawCharacter, sprite, walker } from './characters.js';
import { itemIcon } from './wardrobe.js';
import { SLOTS, ITEMS, cleanWear } from '../shared/items.js';
import { PICTURES, cleanPicture } from '../shared/pictures.js';
import { pictureArt } from './pictures.js';
import { Reveal } from './reveal.js';
import { Cutscene } from './cutscene.js';
import { nameplate as logo } from './nameplate.js';
import { ART } from '../themes/art.js';
import { ACTIVE } from '../themes/index.js';
import { cleanProgress, battleDone, blitzDone, storyDone, matchDone, matchesLeft, newcomers, LINEUP, bossOpen, bossBeaten, toward, describe, claim, collected } from '../shared/unlocks.js';
import { HEAD } from './pixels.js';
import { PALETTE, drawBlock } from './blocks.js';
import { POWER_LOOK } from './sprites.js';
import { pixelPower, pixelPerk, pixelStar, pixelRank, pixelGlyph } from './icons.js';
import { paintStars, landed, showTime } from './starshow.js';
import { endingOf, paintEnding } from './ending.js';
import { SERVER_URL, PRIVACY_URL } from './settings.js';
import { adDue } from './ads.js';

const $ = (id) => document.getElementById(id);
const all = (q) => [...document.querySelectorAll(q)];
const title = (s) => s[0].toUpperCase() + s.slice(1);
const seed = () => (Math.random() * 2 ** 31) | 0;
const points = (n) => n.toLocaleString('en-US');
const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

// Saved on this device. Everything still works when storage is unavailable.
// The desktop game and the phone game each keep saves under the name they first had, so that nobody loses theirs.
const STORE = globalThis.desktop ? 'stack-attack:' : 'drop-rumble:';
const load = (k, or) => { try { return JSON.parse(localStorage.getItem(STORE + k)) ?? or; } catch { return or; } };
const save = (k, v) => { try { localStorage.setItem(STORE + k, JSON.stringify(v)); keep(); } catch { /* private mode */ } };
let keeping = 0;
const keep = () => { if (globalThis.desktop?.saved) { clearTimeout(keeping); keeping = setTimeout(globalThis.desktop.saved, 150); } }; // the desktop app writes to disk, once for several saves in a row

export function createApp() {
  const view = new Renderer($('view')), input = new Input(view, () => app.match?.boards[app.side]), art = new MenuArt(view), picker = new Picker(view, art), audio = new Audio(), stage = new Stage(view), curtain = new Curtain($('curtain'), audio, view.calm);
  // mode: menu, splash, play, pause, online, over
  const app = {
    input, view, audio, mode: 'menu', screen: 'title', match: null, bots: [null, null], side: 0, names: ['', ''],
    togglePause,
  };
  input.enabled = () => ['play', 'online', 'tutorial'].includes(app.mode);
  let hero = load('hero', 'pip'), rival = load('rival', 'jinx'), level = load('level', 'medium');
   // who is playing: the profile's animal, or the one a story or adventure was started with
  const progress = cleanProgress(load('progress', null)), owned = (id) => progress.got.includes(id); // see src/shared/unlocks.js
  if (!canPlay(hero) || matchesLeft(progress, hero) || (hero === BOSS.id && !bossOpen(progress))) hero = 'pip';
  const havePic = (p) => !p.unlock || owned(p.id);
  let picture = cleanPicture(load('picture', `pic-${hero}`)); if (!havePic(PICTURES.find((p) => p.id === picture))) picture = PICTURES[0].id; // the player's own; characters are picked before each game
  let mine = hero, wear = cleanWear(load('wear', [])).filter(owned);
  if (!who(rival) || rival === BOSS.id) rival = 'jinx';
  if (!['easy', 'medium', 'hard'].includes(level)) level = 'medium';
  // High scores on this device, for each difficulty: a whole Story (runs), a whole Adventure, and a single CPU battle.
  const best = { runs: {}, adventure: {}, blitz: {}, cpu: {}, ...load('best', {}) };
  function record(table, key, score) { const old = best[table][key] || 0; if (score <= old) return false; best[table][key] = score; save('best', best); return true; }
  let kind = null; // campaign (Story), run (Adventure), cpu, player
  let run = null, setup = 'campaign'; // run: the Adventure being played, see src/shared/adventure.js. setup: which of the two the menus are for
  let campaign = null, current = null; // current: { rival, skill, level, boss }
  let journey = null, walkedTo = ''; // the walk to the next rival, and the last one finished
  let shownAt = 0;
  let overAt = 0, splash = null, online = null, serverResult = null, optionsFrom = 'title', profileFrom = 'title', tune = null;
  const popped = []; // the pop-outs open on the mode menu

  // ---- screens -----------------------------------------------------------
  const BACK = {
    modes: () => (popped.length ? popIn() : toTitle()), powers: () => show(powersFrom), pick: () => { if (!picker.locked) choosing.back(); }, profile: () => show(profileFrom), welcome: () => toTitle(), perkPick: () => ($('perkCards').className === 'colors' ? pickPerk() : toTitle()), runEnd: () => toTitle(), join: () => popTo('versus', 'Vs. Local Player'), lobby: () => { hangUp(); popTo('versus', 'Vs. Online Player'); }, room: () => { online?.leave(); place = null; lobby(); },
    result: () => ($('backMenu').hidden ? $('toMenu') : $('backMenu')).click(),
    options: () => show(optionsFrom), wiping: () => show('options'), waiting: () => stopWaiting(), pause: () => togglePause(), ladder: () => toTitle(), scene: () => scene.stop(),
  };

  function show(id) {
    popIn(0, false); unpick();
    app.screen = id; shownAt = performance.now(); if (id === 'options' && globalThis.DroidAds) $('adChoices').hidden = !DroidAds.asks(); if (id !== 'result') tell(); // leaving before the news was told
    $('panel').hidden = !id;
    for (const s of $('panel').children) s.hidden = s.id !== id;
    input.clear(); view.peeking = false; if (!id) { document.activeElement?.blur(); return; }
    if (id === 'modes') $('story').classList.add('picked'); // the default, already explained
    $('panel').scrollTop = 0; fit();
    if (id === 'title' || id === 'modes') { $(id).append($('toProfile')); const r = rankOf(progress.rank); $('meName').textContent = myName(); $('meRank').textContent = r.name; badge($('meBadge'), r); portrait($('mePic'), picture); }
    if (id === 'title') $('learn').hidden = load('learned', false); // done once, it makes room
    const first = $(id).querySelector('[aria-pressed=true]:not([hidden])') || [...$(id).querySelectorAll('button,input')].find(seen);
    if (first?.tagName !== 'INPUT') first?.focus({ preventScroll: true });
  }

  // Leaving one scene for another happens behind falling blocks. Moving between menus over the same scene does not.
  const swapTo = (change) => curtain.play(change);
  const unpick = () => { for (const b of all('.picked')) b.classList.remove('picked'); };
  const SCENE = '#toProfile,#toOptions,#learn,#ready,#toPowers,[data-far],#runAgain,#runDone,#leaveLadder,#endDone,#roomPick,#fight,#again,#toMenu,#backMenu,#quit,#perkCards button';
  $('panel').addEventListener('click', (e) => { // pressed: hold the button's own action until the screen is covered
    const b = e.target.closest('button'); if (!b) return;
    if ('ask' in b.dataset && !b.passing && !b.classList.contains('picked')) { e.stopPropagation(); e.preventDefault(); unpick(); b.classList.add('picked'); b.focus({ preventScroll: true }); audio.play('click'); return fit(); } // the first tap explains, the second goes ahead
    if (app.screen === 'result' && tell()) { award.done = true; e.stopPropagation(); e.preventDefault(); return; } // the prizes first, then on with it
    if (app.screen === 'result' && adBreak && b.id !== 'block') { const now = adBreak; adBreak = null; if (adDue({ ...now, last: load('lastAd', 0), now: Date.now() }) && globalThis.DroidAds?.ready()) { e.stopPropagation(); e.preventDefault(); globalThis.adDone = (shown) => { if (shown) save('lastAd', Date.now()); b.click(); }; return DroidAds.show(); } } // then on to where the button leads
    if (curtain.busy && !b.passing) { e.stopPropagation(); e.preventDefault(); return; }
    if (b.passing || curtain.calm || !b.matches(SCENE) || (b.id === 'quit' && kind === 'run' && !quitting) || (b.id === 'ready') || (b.closest('#perkCards') && performance.now() - shownAt < 350)) return;
    e.stopPropagation(); e.preventDefault(); audio.play('click'); swapTo(() => { b.passing = true; b.click(); b.passing = false; });
  }, true);
  // The line under the mouse is picked out, but only when the mouse itself moves: browsers also report a pointer at rest
  // when the menu slides beneath it, and that would snatch the selection back from a controller.
  let mouseAt = null;
  $('panel').addEventListener('pointermove', (e) => {
    const was = mouseAt; mouseAt = [e.clientX, e.clientY]; if (e.pointerType !== 'mouse' || !was || (was[0] === e.clientX && was[1] === e.clientY)) return;
    const b = e.target.closest('.menu button'); if (b && document.activeElement !== b) b.focus({ preventScroll: true });
  });
  const seen = (el) => el.getClientRects().length > 0; // on screen. offsetParent would miss fixed ones, such as the profile button
  // Pages that belong on one screen are shrunk until they fit.
  function fit() {
    const el = app.screen && $(app.screen);
    if (app.screen === 'result') { el.style.zoom = ''; for (let i = 0, z = 1; i < 9 && el.scrollHeight > el.clientHeight + 1; i++) el.style.zoom = z = Math.max(0.6, z * el.clientHeight / el.scrollHeight - 0.01); return; }
    if (app.screen === 'pick') { const d = $('pickDemo'), p = $('panel'); d.style.height = ''; for (let i = 0; i < 3 && p.scrollHeight > p.clientHeight; i++) d.style.height = `${Math.max(70, d.offsetHeight - (p.scrollHeight - p.clientHeight) - 1)}px`; if (p.scrollHeight <= p.clientHeight + 1) { el.style.zoom = ''; return; } }
    if (!el || app.screen === 'scene' || (isText(document.activeElement) && !document.activeElement.readOnly)) return; // the keyboard may cover part of a page
    const p = $('panel'); el.style.zoom = ''; for (let i = 0, z = 1; i < 9 && p.scrollHeight > p.clientHeight + 1 && z > 0.5; i++) el.style.zoom = z = Math.max(0.5, z * p.clientHeight / p.scrollHeight - 0.01);
  }
  addEventListener('resize', fit);
  // Text boxes are only looked at until they are pressed, or the phone's keyboard would come up with the page.
  const isText = (el) => el?.tagName === 'INPUT' && el.type !== 'range';
  function edit(el) { el.blur(); el.readOnly = false; el.focus({ preventScroll: true }); el.setSelectionRange(el.value.length, el.value.length); }
  for (const el of $('panel').querySelectorAll('input')) if (isText(el)) {
    el.readOnly = true;
    el.addEventListener('click', () => { if (el.readOnly) edit(el); });
    el.addEventListener('blur', () => { el.readOnly = true; });
    el.addEventListener('keydown', (e) => {
      if (el.readOnly) { if (e.key === 'Enter') { e.preventDefault(); edit(el); } else if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) edit(el); }
      else if (e.key === 'Escape' || (e.key === 'Enter' && !el.form)) { e.preventDefault(); el.blur(); }
    });
  }
  function toTitle() { hangUp(); together(false); walkedTo = ''; hero = mine; app.mode = 'menu'; app.match = null; audio.setSong('menu', 0); show('title'); }
  stage.restart();
  function back() {
    if (curtain.busy) return;
    const far = ['pick', 'join', 'powers', 'profile', 'options', 'ladder', 'perkPick', 'runEnd', 'lobby', 'room'].includes(app.screen) && !(app.screen === 'pick' && picker.locked) && !(app.screen === 'perkPick' && $('perkCards').className === 'colors'); // back across scenes
    if (far) swapTo(() => BACK[app.screen]?.()); else BACK[app.screen]?.();
  }

  // ---- choosing a character, before every game ---------------------------
  // foe: the same line-up, for the rival. done(id) runs once someone is chosen.
  let choosing = null;
  function choose(opts) {
    choosing = opts; app.mode = 'menu'; app.match = null; audio.setSong('menu', 0);
    picker.open(opts.list, opts.id, opts.foe || opts.bare ? [] : wear); picker.shut = opts.shut || (() => 0); picker.facing = opts.foe || opts.bare ? -1 : 1;
    $('pickTitle').textContent = opts.title || (opts.foe ? 'Choose your rival' : 'Choose your character');
    $('pickRow').replaceChildren(...opts.list.map((id, i) => { const b = document.createElement('button'); b.type = 'button'; b.tabIndex = -1; b.ariaLabel = who(id).name; b.style.cssText = `--c:${who(id).theme.frame[0]};--e:${who(id).theme.frame[1]}`; const face = copy(sprite(id, 'normal'), HEAD); if (picker.shut(id)) lock(face.getContext('2d'), 28, 20); b.append(face); b.onclick = () => { if (picker.to(i, i > picker.at ? 1 : -1)) turned(); $('confirm').focus({ preventScroll: true }); }; return b; }));
    show('pick'); paintPick(); $('confirm').focus({ preventScroll: true });
  }
  function paintPick() {
    const c = who(picker.id), a = abilityOf(c.id), s = $('pick').style; s.setProperty('--c', c.theme.frame[0]); s.setProperty('--e', c.theme.frame[1]);
    const left = picker.shut(c.id); $('pickTag').textContent = left ? `Unlocks in ${left} ${left > 1 ? 'matches' : 'match'}` : 'Special'; $('confirm').textContent = left ? 'Locked' : choosing.foe ? 'Fight' : 'Choose'; $('confirm').ariaDisabled = !!left;
    $('pickAbility').textContent = a ? a.name : 'None'; $('pickAbout').textContent = a ? (choosing.foe ? a.against : a.about) : 'Mossgrin has no special.'; $('pickDemo').hidden = !a;
    [...$('pickRow').children].forEach((b, i) => b.setAttribute('aria-pressed', i === picker.at)); if (app.screen === 'pick') fit(); // some descriptions are longer
  }
  function turned() { audio.play('swap', {}); audio.speak(picker.id); paintPick(); if (!view.calm) $('pickCard').animate?.([{ transform: `translateX(${picker.dir * 40}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'steps(6)' }); }
  const spin = (d) => { if (!picker.locked) { picker.turn(d); turned(); } };
  $('pickPrev').onclick = () => spin(-1); $('pickNext').onclick = () => spin(1);
  $('confirm').onclick = () => {
    if (picker.locked) return; if (picker.shut(picker.id)) return audio.play('stuck');
    const { done } = choosing, id = picker.id; audio.voice(id, { big: true }); audio.play('bank', { chain: 4 });
    setTimeout(() => { if (app.screen === 'pick') swapTo(() => done(id)); }, picker.lock());
  };
  let swipe = null; // a finger dragged across the line-up turns it
  $('pick').addEventListener('pointerdown', (e) => { swipe = e.target.closest('button') ? null : e.clientX; });
  $('pick').addEventListener('pointerup', (e) => { const d = swipe === null ? 0 : e.clientX - swipe; swipe = null; if (Math.abs(d) > 36) spin(d < 0 ? 1 : -1); });
  // Your own character. Whoever you pick is also the one in your profile.
  const alone = () => progress.played < 1; // only Pip so far, so there is nothing to choose
  function chooseHero(back, done, online = false) { choose({ online, list: bossOpen(progress) ? [...LINEUP, BOSS.id] : LINEUP, shut: (id) => matchesLeft(progress, id), id: mine, back, done: (id) => { mine = hero = id; save('hero', id); done(); } }); }
  function chooseRival() {
    kind = 'cpu'; hero = mine;
    choose({ foe: true, title: `Choose your rival: ${title(level)}`, list: PLAYABLE.map((c) => c.id), id: rival, back: alone() ? rivalList : versusCpu, done: (id) => { rival = id; save('rival', id); fightCpu(); } });
  }
  const fightCpu = () => startBattle({ rival, skill: { easy: 0, medium: 0.5, hard: 1 }[level], level: { easy: 0, medium: 1, hard: 2 }[level], difficulty: level }, `${title(level)} CPU`);
  const rivalList = () => popTo('versus', 'Vs. CPU', title(level)), versusCpu = () => (alone() ? chooseRival() : chooseHero(rivalList, chooseRival));
  function tellAbility(el, id, facing = false) { const a = abilityOf(id), b = document.createElement('b'); el.hidden = !a; if (a) { b.textContent = a.name; el.replaceChildren(b, ` ${facing ? a.against : a.about}`); } }
  const nameplate = (el, c) => el.replaceChildren(c.name + ' ', Object.assign(document.createElement('span'), { textContent: c.animal }));

  // ---- rank ---------------------------------------------------------------
  const badges = [0, 1, 2, 3, 4, 5].map(pixelRank);
  const badge = (el, r) => el.replaceChildren(copy(badges[r.metal]), String(r.n));
  // f: how far along, from 0 to 1, when the points are still being counted.
  function paintRank(el, from, to = from, f = 1) {
    const now = from + (to - from) * f, r = rankOf(now), [b, em, u, small] = ['b', 'em', 'u', 'small'].map((q) => el.querySelector(q)), text = to === from ? '' : `${to > from ? '+' : ''}${to - from}`;
    if (b.textContent !== r.name) { b.textContent = r.name; badge(el.querySelector('.badge'), r); }
    u.style.width = `${Math.min(100, r.into)}%`; em.textContent = text; em.className = to < from ? 'down' : '';
    if (f >= 1) small.textContent = rankHint(to, bossBeaten(progress));
    return r.index;
  }

  // ---- profile and collectibles ------------------------------------------
  // The figure in the middle is the real sprite, dressed, so every change shows at once.
  const myName = () => { const n = load('name', ''); return ((n && n !== 'Player' ? n : globalThis.desktop?.steamName) || 'Player').trim().slice(0, 16); };
  let page = 'me', cheer = 0, slot = SLOTS[0][0];
  const icons38 = Object.fromEntries(ITEMS.map((k) => [k.id, itemIcon(k.id)]));
  const shelf = () => [null, ...ITEMS.filter((k) => k.slot === slot)]; // null: nothing in this slot
  const wornAt = () => Math.max(0, shelf().findIndex((k) => k && wear.includes(k.id)));
  let at = 0; // where the picker is; a locked item can be looked at but not worn
  const others = () => wear.filter((id) => ITEMS.find((k) => k.id === id).slot !== slot);
  function browse(d) {
    const list = shelf();
    if (list.length < 2) return;
    at = (at + d + list.length) % list.length;
    const item = list[at];
    if (!item || owned(item.id)) { wear = cleanWear([...others(), ...(item ? [item.id] : [])]); save('wear', wear); cheer = item ? performance.now() : 0; }
    paintProfile();
  }
  // What the figure shows: your outfit, or the locked item you are looking at.
  const trying = () => { const item = app.screen === 'profile' && page === 'items' && shelf()[at]; return item && !owned(item.id) ? cleanWear([...others(), item.id]) : wear; };
  const LOCK = ['..kkkkk..', '.kwwwwwk.', '.kw...wk.', '.kw...wk.', 'kkkkkkkkk', 'kyyyyyyyk', 'kyyykyyyk', 'kyyykyyyk', 'kyyyyyyyk', 'kkkkkkkkk'];

  // ---- profile pictures ----
  function portrait(el, id, locked = false) { const g = el.getContext('2d'); g.clearRect(0, 0, 40, 40); g.drawImage(pictureArt(id), 0, 0); if (locked) { g.fillStyle = '#1e1728b0'; g.fillRect(0, 0, 40, 40); lock(g, 29, 28); } }
  const lock = (g, a, b) => LOCK.forEach((r, y) => [...r].forEach((k, x) => { if (k !== '.') { g.fillStyle = { k: '#1e1728', w: '#c9cfdd', y: '#ffc93d' }[k]; g.fillRect(a + x, b + y, 1, 1); } }));
  let looking = null; // the picture picked out in the profile, which may still be locked
  function fillPics(box, list, done) {
    box.replaceChildren(...list.map((p) => {
      const b = document.createElement('button'), c = document.createElement('canvas'), have = havePic(p); c.width = c.height = 40; portrait(c, p.id, !have);
      b.type = 'button'; b.dataset.id = p.id; b.ariaLabel = have ? p.name : `${p.name}, locked`; b.append(c);
      b.onfocus = () => { looking = p; done(); }; b.onclick = () => { looking = p; if (have) { picture = p.id; if (app.screen === 'profile') save('picture', picture); } done(); }; return b;
    }));
  }
  const pressPics = (box) => { for (const b of box.children) b.setAttribute('aria-pressed', b.dataset.id === picture); };

  // Saves progress, and shows anything it has just unlocked. True if there was something.
  const reveal = new Reveal($, audio, view.calm, () => { const el = heldFocus; heldFocus = null; input.clear(); if (el?.isConnected && seen(el)) el.focus({ preventScroll: true }); });
  let heldFocus = null;
  function earned() {
    const fresh = claim(progress), pages = [], kindOf = (k) => (k.face ? 'Profile picture' : SLOTS.find(([s]) => s === k.slot)[1]), artOf = (k) => (k.face ? pictureArt(k.id) : icons38[k.id]);
    for (const id of newcomers(progress)) { const next = LINEUP.map((k) => matchesLeft(progress, k)).find((n) => n); pages.push({ heading: 'New character!', name: who(id).name, kind: who(id).animal, how: `Special: ${abilityOf(id).name}. ${next ? `The next one joins in ${next} ${next > 1 ? 'matches' : 'match'}.` : 'That is the whole crew!'}`, count: `${LINEUP.indexOf(id) + 1} of ${LINEUP.length} characters`, arts: [copy(sprite(id, 'happy'), HEAD)] }); }
    save('progress', progress);
    if (bossOpen(progress) && !load('metBoss', false)) { save('metBoss', true); pages.push({ heading: 'New character!', name: BOSS.name, how: 'Choose him before your next battle.', arts: [copy(sprite(BOSS.id, 'happy'), HEAD)] }); }
    const [have, all] = collected(progress);
    if (fresh.length > 4) pages.push({ heading: 'New collectibles!', name: `${fresh.length} at once`, how: 'Find them all in your profile.', count: `${have} of ${all} collected`, arts: fresh.slice(0, 10).map(artOf) });
    else fresh.forEach((k, i) => pages.push({ heading: 'New collectible!', name: k.name, kind: kindOf(k), how: describe(k.unlock), count: `${have - fresh.length + i + 1} of ${all} collected`, arts: [artOf(k)] }));
    reveal.add(pages); return pages.length > 0;
  }
  // Opens once the player is on a page, never over the falling blocks or a battle.
  function unveil() { if (reveal.open || !reveal.queue.length || curtain.busy || splash || !app.screen || app.screen === 'pause') return; heldFocus = document.activeElement; heldFocus?.blur(); reveal.next(); }
  function paintProfile() {
    const c = who(mine);
    for (const b of all('[data-tab]')) b.setAttribute('aria-pressed', b.dataset.tab === page);
    nameplate($('myAnimal'), c); $('myAnimal').hidden = $('model').hidden = page === 'me'; $('myPic').hidden = $('picHow').hidden = $('nameRow').hidden = page !== 'me';
    const look = looking || PICTURES.find((p) => p.id === picture), shut = !havePic(look); portrait($('myPic'), look.id, shut); pressPics($('myPics'));
    if (shut) { const [n, all] = toward(look.unlock, progress); $('picHow').textContent = `${look.name}. To unlock: ${describe(look.unlock)}${all > 1 ? ` (${points(Math.min(n, all))} of ${points(all)})` : ''}`; } else $('picHow').textContent = look.unlock ? `${look.name}. Unlocked: ${describe(look.unlock)}` : look.name;
    $('picHow').classList.toggle('locked', shut); $('wearing').hidden = page === 'me';
    $('wearing').textContent = mine === BOSS.id ? 'Solid rock. Nothing fits him.' : wear.length ? `Wearing: ${wear.map((id) => ITEMS.find((k) => k.id === id).name).join(', ')}` : 'Nothing on yet.';
    $('wearing').append(document.createElement('br'), `Collected ${collected(progress).join(' of ')}`); $('profile').classList.toggle('items', page !== 'me');
    $('tabMe').hidden = page !== 'me'; $('tabItems').hidden = page === 'me';
    paintRank($('myRank'), progress.rank);
    const cell = (text) => Object.assign(document.createElement('span'), { textContent: text }), tops = [['Story', best.runs, ''], ['Adventure', best.adventure, ''], ...Object.entries(WAYS).map(([w, { name }]) => [`Blitz, ${name}`, best.blitz, `${w}|`])];
    $('myBest').replaceChildren(...['Best scores', 'Easy', 'Medium', 'Hard'].map(cell), ...tops.flatMap(([name, scores, key]) => [name, ...['easy', 'medium', 'hard'].map((d) => (scores[key + d] ? points(scores[key + d]) : '-'))].map(cell)));
    for (const b of $('slots').children) b.setAttribute('aria-pressed', b.dataset.slot === slot);
    const list = shelf(), item = list[at], locked = !!item && !owned(item.id), g = $('itemArt').getContext('2d'), empty = list.length < 2;
    g.clearRect(0, 0, 38, 38); if (item) { g.globalAlpha = locked ? 0.55 : 1; g.drawImage(icons38[item.id], 0, 0); g.globalAlpha = 1; }
    if (locked) lock(g, 28, 27);
    const [have, need] = item ? toward(item.unlock, progress) : [0, 0];
    $('itemHow').textContent = !item ? '' : locked ? `To unlock: ${describe(item.unlock)}${need > 1 ? ` (${points(Math.min(have, need))} of ${points(need)})` : ''}` : `Unlocked: ${describe(item.unlock)}`;
    $('itemHow').classList.toggle('locked', locked);
    $('itemName').textContent = item ? item.name : empty ? 'Coming soon' : 'None'; $('itemCount').textContent = empty ? '' : `${locked ? 'Locked, ' : ''}${at + 1} of ${list.length}`;
    $('prevItem').disabled = $('nextItem').disabled = empty; fit();
  }
  $('slots').replaceChildren(...SLOTS.map(([id, name]) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.slot = id; b.textContent = name; b.onclick = () => { slot = id; at = wornAt(); paintProfile(); }; return b; }));
  $('prevItem').onclick = () => browse(-1); $('nextItem').onclick = $('thisItem').onclick = () => browse(1);
  for (const b of all('[data-tab]')) b.onclick = () => { page = b.dataset.tab; at = wornAt(); paintProfile(); };
  function drawModel(now, id = 'model', animal = mine, clothes = trying()) {
    const g = (id.getContext ? id : $(id)).getContext('2d'), c = who(animal).theme, happy = now - cheer < 900, hop = happy && !view.calm ? Math.round(Math.abs(Math.sin((now - cheer) / 900 * Math.PI * 3)) * 5) : 0, bob = view.calm || happy ? 0 : Math.floor(now / 480) % 2;
    g.clearRect(0, 0, 48, 78); g.fillStyle = c.frame[1]; g.fillRect(4, 72, 40, 6); g.fillStyle = c.frame[0]; g.fillRect(4, 71, 40, 4); g.fillStyle = '#00000030'; g.fillRect(12, 71, 24, 2);
    g.drawImage(walker(animal, 0, happy ? 'happy' : now % 3400 < 130 ? 'blink' : 'normal', clothes), 4, 3 - hop - bob);
  }
  $('toProfile').onclick = () => { profileFrom = app.screen === 'modes' ? 'modes' : 'title'; page = 'me'; $('myName').value = myName(); looking = null; fillPics($('myPics'), PICTURES.filter((p) => !p.secret || havePic(p)), paintProfile); paintProfile(); show('profile'); };
  $('myName').onchange = () => { const n = $('myName').value.trim(); save('name', n); $('myName').value = myName(); };

  function copy(src, skip = 0) { const c = document.createElement('canvas'); c.width = src.width; c.height = src.height - skip; c.getContext('2d').drawImage(src, 0, -skip); return c; } // skip: rows left off the top

  const bestFor = (d) => (setup === 'blitz' ? best.blitz[`${way}|${d}`] : best[setup === 'run' ? 'adventure' : 'runs'][d]);
  let way = '3'; // the kind of Blitz, see src/shared/blitz.js
  function blitz(difficulty) { kind = 'blitz'; hero = mine; startBattle(blitzBattle(hero, way, difficulty, Math.random()), `Blitz: ${WAYS[way].name}`); }
  // ---- the lists behind the mode menu -------------------------------------
  // Each game type opens a list in place of the menu, and so does whatever comes after that.
  // An entry leads to another list (more) or starts something (go), which leaves the menu.
  const levels = (go, tip) => ['easy', 'medium', 'hard'].map((d) => ({ name: title(d), tip: tip ? tip(d) : bestFor(d) ? `Your best: ${points(bestFor(d))}` : '', go: () => go(d) }));
  const journeys = (what, name) => () => {
    setup = what; const kept = savedGame();
    const begin = (d) => {
      hero = mine; if (what === 'run') { run = newRun(hero, d, seed()); save('adventure', run); return path(); }
      campaign = { hero, level: d, stage: 0, tries: 0, score: 0 }; save('campaign', campaign); act(OPENINGS[hero], ladder);
    };
    const fresh = () => levels((d) => (alone() ? begin(d) : chooseHero(() => (kept ? popTo(name, 'New game', title(d)) : popTo(name, title(d))), () => begin(d))));
    if (!kept) return fresh();
    return [{ name: 'Continue', tip: `${who(kept.hero).name} on ${title(kept.level)}, ${what === 'run' ? `round ${kept.round + 1} of ${ROUNDS}` : `battle ${kept.stage + 1} of ${STAGES}`}.`, go: () => { if (what === 'run') { run = savedGame(); path(); } else { campaign = savedGame(); ladder(); } } },
      { name: 'New game', tip: 'This replaces the game you have saved.', ask: true, more: fresh }];
  };
  const POPS = {
    story: journeys('campaign', 'story'), adventure: journeys('run', 'adventure'),
    blitz: () => ['3', '5', 'survival'].map((w) => ({ name: WAYS[w].name, more: () => { setup = 'blitz'; way = w; return levels((d) => (alone() ? blitz(d) : chooseHero(() => popTo('blitz', WAYS[w].name, title(d)), () => blitz(d)))); } })),
    versus: () => [
      { name: 'Vs. CPU', more: () => levels((d) => { level = d; save('level', d); versusCpu(); }, (d) => (best.cpu[d] ? `Best win: ${points(best.cpu[d])}` : '')) },
      ...(view.wide ? [{ name: 'Vs. Local Player', go: () => seats() }] : []), // it takes room for two boards, and keys or controllers
      { name: 'Vs. Online Player', go: () => lobby() },
    ],
  };
  // popped: the open ones, outermost first, with the line each belongs to. Only the last one shows.
  function popOut(line, items) {
    unpick();
    const box = document.createElement('div'); box.className = 'fly'; box.role = 'group'; box.ariaLabel = line.dataset.name || line.firstChild.textContent;
    const h = document.createElement('h2'); h.textContent = box.ariaLabel;
    box.append(h, ...items.map((it) => entry(it.name, it.tip, () => (it.more ? popOut(box.querySelector(`[data-name="${it.name}"]`), it.more()) : it.go()), it.more ? 'more' : 'far', it.ask)), entry('Back', '', () => popIn()));
    $('modes').append(box); popped.push({ line, box }); $('modes').classList.add('sub'); box.querySelector('button').focus({ preventScroll: true });
  }
  // ask: the tip is an explanation, shown on the first tap. Otherwise it is always there.
  function entry(name, tip, press, kind, ask) {
    const b = document.createElement('button'), s = document.createElement('small'); b.type = 'button'; b.className = 'big'; b.dataset.name = name; s.textContent = tip || ''; b.append(name, s); if (kind) b.dataset[kind] = ''; if (ask) b.dataset.ask = ''; b.onclick = press; return b;
  }
  // Closes back to a depth, by default the innermost one, and returns to the line it came from.
  function popIn(depth = popped.length - 1, focus = true) {
    unpick(); let last = null; while (popped.length > Math.max(0, depth)) { last = popped.pop(); last.box.remove(); }
    $('modes').classList.toggle('sub', popped.length > 0); if (last && focus) { last.line.classList.add('picked'); last.line.focus({ preventScroll: true }); }
  }
  // The mode menu with these already open, for coming back to where you were.
  function popTo(id, ...names) {
    app.mode = 'menu'; app.match = null; show('modes'); popOut($(id), POPS[id]());
    names.forEach((n, i) => { const b = [...popped.at(-1).box.children].find((k) => k.dataset.name === n); if (!b) return; if (i < names.length - 1) b.onclick(); else b.focus({ preventScroll: true }); });
  }
  for (const id of Object.keys(POPS)) { $(id).dataset.more = ''; $(id).onclick = () => popOut($(id), POPS[id]()); }

  // ---- Story and Adventure: walking  // ---- the story's scenes -------------------------------------------------
  const { OPENINGS, HALFWAY, FACEOFF, LAST_WORDS } = ART[ACTIVE], scene = new Cutscene($, stage, audio);
  function act(what, then) { app.mode = 'menu'; app.match = null; audio.setSong('menu', 0); show('scene'); scene.play(what, { hero, wear }, () => swapTo(then)); $('sceneNext').focus({ preventScroll: true }); }
  $('sceneNext').onclick = () => scene.press(); $('sceneSkip').onclick = () => scene.stop();
  // What a beaten or victorious rival has to say for themselves.
  const parting = (id, won) => `${who(id).name}: “${LAST_WORDS[id][won ? 0 : 1]}”`;

  // ---- Story and Adventure: walking to the next battle -------------------
  const savedGame = () => (setup === 'run' ? cleanRun(load('adventure', null)) : load('campaign', null));
  // A name as a logo, in the page rather than on the canvas.
  function plate(el, id) { const art = logo(id), c = document.createElement('canvas'); c.width = art.width; c.height = art.height; c.getContext('2d').drawImage(art, 0, 0); c.style.setProperty('--w', art.width); c.style.setProperty('--h', art.height); c.setAttribute('role', 'img'); c.setAttribute('aria-label', `${who(id).name}, ${who(id).animal.toLowerCase()}`); el.replaceChildren(c); }
  function meet({ heading, rival, key, score, table, level, goals: targets }) {
    app.mode = 'menu'; app.match = null; audio.setSong('menu', 0);
    $('ladderText').textContent = heading;
    plate($('rivalName'), rival); $('rivalTip').hidden = !(rival === BOSS.id && level === 'hard'); tellAbility($('rivalAbility'), rival, true);
    // Coming back to the same rival, after a loss or a break, there is nothing left to walk.
    journey = { hero, rival, wear, boss: rival === BOSS.id, at: performance.now() - (walkedTo === key ? 6000 : 0), steps: 0, met: walkedTo === key };
    $('runScore').textContent = `Score ${points(score)}`; $('runBest').textContent = best[table][level] > score ? `Best on ${title(level)} ${points(best[table][level])}` : '';
    $('runStars').replaceChildren(...(kind === 'run' && run.stars ? [pixelStar(), String(run.stars)] : [])); $('runGoals').replaceChildren(...targets.map((g, i) => { const s = document.createElement('span'); s.append(stars(i + 2), points(g)); return s; }));
    $('ladder').classList.toggle('boss', rival === BOSS.id); $('runPerks').replaceChildren(...(kind === 'run' ? perkChips() : []));
    walkedTo = key; $('meet').classList.toggle('met', journey.met);
    show('ladder'); $('fight').focus({ preventScroll: true });
  }
  function ladder() {
    kind = 'campaign'; hero = campaign.hero;
    const s = campaign.stage, tale = s === 4 ? HALFWAY : s === STAGES - 1 ? FACEOFF : null;
    if (tale && campaign.told !== s) { campaign.told = s; save('campaign', campaign); return act(tale[hero], ladder); } // once each
    meet({ heading: s === STAGES - 1 ? 'Final battle' : `Battle ${s + 1} of ${STAGES}`, rival: rivals(hero)[s], key: `${hero}${s}`, score: campaign.score || 0, table: 'runs', level: campaign.level, goals: starGoals(campaign.level, s) });
  }
  function path() {
    kind = 'run'; hero = run.hero;
    if (run.offer) return pickPerk();
    meet({ heading: roundName(), rival: run.rivals[run.round], key: `run${run.seed}${run.round}`, score: run.score, table: 'adventure', level: run.level, goals: goals(run) });
  }
  const roundName = () => (run.round === ROUNDS - 1 ? 'Final round' : `Round ${run.round + 1} of ${ROUNDS}`);
  const stars = (n) => { const s = document.createElement('span'); s.className = 'stars'; s.role = 'img'; s.ariaLabel = `${n} stars`; s.append(...Array.from({ length: n }, () => pixelStar())); return s; };
  // Every perk owned, with its tier.
  const perkArt = Object.fromEntries(LINES.map((l) => [l.id, pixelPerk(l.id)]));
  const perkChips = () => LINES.filter((l) => run.perks[l.id]).map((l) => {
    const s = document.createElement('span'), t = run.perks[l.id], n = document.createElement('i'); n.textContent = t; n.ariaHidden = 'true';
    s.title = s.ariaLabel = `${perkName(l.id, t)}: ${perkText(l.id, t)}`; s.role = 'img'; s.append(copy(perkArt[l.id]), n); if (l.id === 'death' && run.cheated) { s.className = 'spent'; s.title = s.ariaLabel = 'Cheat Death: used'; } if (l.id === 'bond') { n.style.background = PALETTE[run.bond].base; s.title += ` (${COLORS[run.bond]})`; } return s;
  });
  function pickPerk() {
    app.mode = 'menu'; app.match = null; audio.setSong('menu', 0);
    $('perkNote').textContent = `Round ${run.round} won, ${ROUNDS - run.round} to go. A perk lasts for the whole run.`;
    $('perkCards').className = '';
    $('perkCards').replaceChildren(...run.offer.map((id) => {
      const t = (run.perks[id] || 0) + 1, name = document.createElement('b'), tag = document.createElement('em'), about = document.createElement('p');
      name.textContent = perkName(id, t); tag.textContent = t > 1 ? 'Upgrade' : 'New'; tag.className = t > 1 ? 'up' : ''; about.textContent = perkText(id, t);
      return card([copy(perkArt[id]), name, tag, about], () => (id === 'bond' && t === 1 ? pickColor() : took(id)));
    }));
    show('perkPick');
  }
  const card = (parts, pick) => { const b = document.createElement('button'); b.type = 'button'; b.append(...parts); b.onclick = () => { if (performance.now() - shownAt >= 350) pick(); }; return b; };
  function took(id, color) { if (!takePerk(run, id, color)) return; save('adventure', run); audio.play('bank', { chain: 3 }); path(); }
  function pickColor() {
    $('perkNote').textContent = 'Which color do you want to bond with?'; $('perkCards').className = 'colors';
    $('perkCards').replaceChildren(...COLORS.map((c, i) => { const b = document.createElement('b'); b.textContent = title(c); return card([drawBlock(i, 'normal'), b], () => took('bond', i)); }));
    show('perkPick');
  }
  function runOver(won) {
    app.mode = 'over'; app.match = null; cheer = 0;
    $('runVerdict').textContent = won ? `All ${ROUNDS} rounds won!` : 'The run is over'; $('runFinal').textContent = `Score ${points(run.score)}${runBest ? ', a new best' : ''}`;
    $('runText').textContent = won ? `${who(hero).name} beat everyone on ${title(run.level)}${run.cheated ? ', cheating death once,' : ' without losing once'} and earned ${run.stars} of ${ROUNDS * 3} stars.` : `${who(hero).name} won ${run.round} of ${ROUNDS} rounds on ${title(run.level)}. ${who(run.rivals[run.round]).name} had the last word.`;
    $('runHero').dataset.won = won ? 'yes' : '';
    $('runOwned').replaceChildren(...perkChips());
    audio.setSong('menu', 0); show('runEnd');
  }
  $('runAgain').onclick = () => { toTitle(); popTo('adventure', title(run.level)); }; $('runDone').onclick = toTitle;

  function walk(now) {
    const was = journey.steps, r = art.journey(journey, (now - journey.at) / 1000);
    if (r.steps !== was && !r.met && !view.calm) audio.play('step', { i: r.steps });
    journey.steps = r.steps;
    if (r.met && !journey.met) { journey.met = true; $('meet').classList.add('met'); audio.play('meet'); }
  }
  $('fight').onclick = () => {
    if (kind === 'run') return startBattle(roundBattle(run), roundName());
    const b = battle(campaign.hero, campaign.level, campaign.stage);
    startBattle(b, b.boss ? 'Final battle' : `Battle ${campaign.stage + 1} of ${STAGES}`);
  };
  $('leaveLadder').onclick = toTitle;

  // ---- playing against the CPU -------------------------------------------
  function startBattle(b, heading) {
    current = { ...b, heading };
    if (kind === 'local') together(true);
    view.setStage([hero, b.rival], b.rival, [wear, []]);
    splash = { names: kind === 'local' ? ['Player 1', 'Player 2'] : null, wear, left: hero, right: b.rival, heading, tricks: [hero, b.rival].map((id) => abilityOf(id)?.name), at: performance.now(), said: false };
    app.mode = 'splash'; audio.setSong(null); show(null);
  }
  function beginBattle() {
    splash = null;
    if (kind === 'local') return begin('play', new Match(seed(), { level: current.level, abilities: abilitiesOf(duel) }), [null, null], ['Player 1', 'Player 2'], 0);
    begin('play', new Match(seed(), { ...current, abilities: abilitiesOf([hero, current.rival]) }), [null, new Bot(current.skill, seed())], [who(hero).name, who(current.rival).name], 0);
  }
  function begin(mode, match, bots, names, side) {
    Object.assign(app, { mode, match, bots, names, side });
    app.chars = side ? [view.stage.chars[1], view.stage.chars[0]] : view.stage.chars; // by board
    input.clear(); view.reset(); if (mode !== 'tutorial') view.score.reset(kind === 'local' ? null : targets(), kind === 'blitz' && mode === 'play' ? bestFor(current.difficulty) || 0 : null); audio.setSong(null); tune = pickTune(); overAt = 0; serverResult = null; bonus = 1; warned = -300;
  }
  // A different tune from last time.
  const pickTune = () => { const others = BATTLE_SONGS.filter((s) => s !== tune); return others[Math.floor(Math.random() * others.length)]; };
  // The points for two and three stars in the battle at hand.
  const targets = () => (app.mode === 'play' && kind === 'blitz' ? blitzGoals(current.way, current.difficulty) : app.mode === 'play' && kind === 'run' ? goals(run) : app.mode === 'play' && kind === 'campaign' ? starGoals(campaign.level, campaign.stage) : starGoals(app.mode === 'play' ? current.difficulty : 'medium', 3));
  let quitting = false;
  function togglePause() {
    if (app.mode === 'play') { app.mode = 'pause'; $('quit').textContent = kind === 'run' ? (run.perks.death && !run.cheated ? 'Give up (uses Cheat Death)' : 'Give up (ends the run)') : 'Quit match'; quitting = false; show('pause'); }
    else if (app.mode === 'pause') { app.mode = 'play'; show(null); }
  }

  // ---- two players on one screen -----------------------------------------
  // seat: what each player holds: 'left' or 'right' (halves of the keyboard) or a controller's number. duel: the match-up.
  let seat = [null, null], duel = null;
  const seatKinds = () => { const keys = seat.filter((s) => typeof s === 'string').length; return seat.map((s) => (typeof s === 'string' && keys < 2 ? 'keys' : s)); }; // alone on the keyboard, you get all of it
  // Two players at once, or one again. It decides the layout, and which buttons the boards name.
  function together(on) { input.keys.sit(on ? seatKinds() : null); app.both = view.both = on ? [0, 1].map((i) => ({ POWER: input.keys.seatKey(i, 'POWER'), SPECIAL: input.keys.seatKey(i, 'SPECIAL'), cursor: input.keys.seats[i].cursor })) : null; }
  function seats() { seat = [null, null]; app.mode = 'menu'; app.match = null; input.keys.sit(null); input.keys.padsPressed(); show('join'); paintSeats(); }
  function paintSeats() {
    const kinds = seatKinds(), both = seat.every((s) => s !== null);
    $('joinHow').textContent = both ? 'Everyone is in.' : 'Press the bottom button on a controller to join. On a keyboard, press Space for the left side or Enter for the right side.';
    [...$('joinSeats').children].forEach((box, i) => {
      const k = kinds[i], g = box.querySelector('canvas').getContext('2d'), key = (a) => keyName(HALVES[k][a][0]); box.classList.toggle('in', k !== null); box.style.setProperty('--c', ['#3a8a4a', '#c2571a'][i]);
      g.clearRect(0, 0, 40, 40); g.globalAlpha = k === null ? 0.25 : 1; joinIcon(g, k); g.globalAlpha = 1;
      box.querySelector('p').textContent = k === null ? 'Waiting' : typeof k === 'number' ? `Controller ${k + 1}` : { keys: 'Keyboard', left: 'Keyboard, left', right: 'Keyboard, right' }[k];
      box.querySelector('small').replaceChildren(...(k !== 'left' && k !== 'right' ? [] : [[k === 'left' ? 'WASD' : 'Arrows', 'move'], ...['SWAP', 'ROTATE', 'RAISE', 'POWER', 'SPECIAL'].map((a) => [key(a), title(a.toLowerCase()).toLowerCase()])].flatMap(([cap, does]) => { const c = document.createElement('kbd'); c.textContent = cap; return [c, does]; })));
    });
    $('joined').disabled = !both; if (both) $('joined').focus({ preventScroll: true }); else document.activeElement?.blur(); fit();
  }
  function joinIcon(g, k) { // a controller, or two rows of keys
    const r = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    if (typeof k === 'string') { r(2, 11, 36, 20, '#1e1728'); r(4, 13, 32, 14, '#e9e4f5'); r(4, 27, 32, 2, '#8d86a8'); for (let y = 0; y < 2; y++) for (let x = 0; x < 6; x++) r(6 + x * 5, 15 + y * 5, 3, 3, (k === 'left' && x > 2) || (k === 'right' && x < 3) ? '#c4bcd8' : '#5a4a8a'); r(12, 25, 16, 1, '#5a4a8a'); return; }
    r(6, 11, 28, 16, '#1e1728'); r(2, 15, 9, 16, '#1e1728'); r(29, 15, 9, 16, '#1e1728'); r(8, 13, 24, 11, '#5a5470'); r(4, 17, 6, 12, '#5a5470'); r(30, 17, 6, 12, '#5a5470'); r(10, 17, 6, 2, '#e9e4f5'); r(12, 15, 2, 6, '#e9e4f5'); r(26, 14, 2, 2, '#ffc93d'); r(23, 17, 2, 2, '#5cc0ff'); r(29, 17, 2, 2, '#ff7a62'); r(26, 20, 2, 2, '#7ddb55');
  }
  function sitDown(who) { const free = seat.indexOf(null); if (free < 0) return $('joined').click(); if (seat.includes(who)) return; seat[free] = who; audio.play('bank', { chain: 1 + free * 2 }); paintSeats(); }
  function standUp(who) { const i = seat.indexOf(who); if (i < 0) return false; seat[i] = null; if (i === 0 && seat[1] !== null) seat.reverse(); audio.play('move'); paintSeats(); return true; }
  $('joined').onclick = () => { if (seat.every((s) => s !== null)) swapTo(() => pickBoth()); };
  function pickBoth(second = false) {
    const list = (bossOpen(progress) ? [...PLAYABLE, BOSS] : PLAYABLE).map((c) => c.id), first = duel?.[0] || mine, other = duel?.[1] || (first === 'jinx' ? 'pip' : 'jinx');
    if (second) return choose({ list, id: other, title: 'Player 2, choose your character', bare: true, back: () => pickBoth(), done: (id) => { duel = [first, id]; startDuel(); } });
    choose({ list, id: first, title: 'Player 1, choose your character', back: () => { show('join'); paintSeats(); }, done: (id) => { duel = [id, other]; pickBoth(true); } });
  }
  function startDuel(again = false) { kind = 'local'; if (!again) duel.wins = [0, 0]; hero = duel[0]; startBattle({ rival: duel[1], level: 1, difficulty: 'medium' }, 'Player 1 against Player 2'); }
  function duelResult() {
    const m = app.match, w = m.winner, [a, b] = m.boards.map((k) => k.stats); if (w !== 'draw') duel.wins[w]++;
    app.mode = 'over'; runBest = false; together(false);
    $('verdict').textContent = w === 'draw' ? 'Draw' : `Player ${w + 1} wins!`; $('detail').textContent = `Player 1 has won ${duel.wins[0]}, Player 2 has won ${duel.wins[1]}.`;
    $('stats').innerHTML = [['', 'Player 1', 'Player 2'], ['Score', points(a.score), points(b.score)], ['Biggest combo', a.bestCombo, b.bestCombo], ['Longest chain', a.bestChain, b.bestChain]].map(([k, x, y]) => `<div class="duo"><dt>${k}</dt><dd>${x}</dd><dd>${y}</dd></div>`).join('');
    $('again').textContent = 'Rematch'; $('toMenu').textContent = 'Change characters'; $('again').onclick = () => startDuel(true); $('toMenu').onclick = () => pickBoth(); $('backMenu').hidden = false;
    $('starShow').hidden = $('rankRow').hidden = true; $('result').classList.remove('lost'); award = { won: true, who: w === 'draw' ? 0 : w, got: 0, rank: null, down: 0, step: 0, done: true };
    show('result');
  }

  // ---- playing against people --------------------------------------------
  const query = new URLSearchParams(location.search).get('server'), server = query === 'self' ? location.origin.replace(/^http/, 'ws') : query || SERVER_URL;
  const service = !server && LOBBY_SERVICE; // { game, key } from build.js, or null
  const direct = !!(globalThis.claude?.use || service); // players link up without a match server, see src/net/room.js
  let place = null; // the lobby the player is in, as the other side sees it too
  const inLobby = (r) => { if (!place !== !r) globalThis.Droid?.lobby?.(!!r); place = r; }; // Android keeps the app awake for it, see Keep.java
  const myLook = () => ({ char: mine, wear, pic: picture, rank: progress.rank });
  const note = (t) => { $('netStatus').textContent = t; $('netStatus').hidden = !t; };

  function lobby() {
    inLobby(null); kind = 'player'; hero = mine; app.mode = 'menu'; app.match = null; show('lobby');
    if (online?.live) return connected();
    offline(direct || server ? 'Connecting' : undefined); if (direct || server) connect(server);
  }
  const lobbies = (on) => { for (const el of $('connected').querySelectorAll('#open,#openQuiet,#byCode :is(input,button)')) el.disabled = !on; };
  function offline(why = server ? 'Could not reach the online server. Check your internet connection.' : 'Online play is not open yet.') { lobbies(false); note(why); $('lobbies').replaceChildren(); $('quick').focus({ preventScroll: true }); fit(); }
  function connected() { lobbies(true); note(!online.listed && service ? 'Open a lobby and give a friend the code, or join with theirs. You two connect directly, so each can see the other’s internet address.' : direct ? 'Your friend needs this page open on their device too.' : ''); $('publicLobbies').hidden = $('open').hidden = !!service; if (service) $('openQuiet').textContent = 'Open a lobby'; $('code').maxLength = service ? 6 : 4; $('code').placeholder = service ? 'ABC234' : 'ABCD'; paintLobbies([]); online.browse(); $(service ? 'openQuiet' : 'open').focus({ preventScroll: true }); fit(); }

  let attempt = 0;
  async function connect(url) {
    hangUp();
    let client, room = null;
    if (direct) {
      const mine = ++attempt; room = await findRoom(service); if (mine !== attempt || app.screen !== 'lobby' || !room) return;
    }
    const make = (o) => (room ? new RoomClient(room, o) : new OnlineClient(url, o));
    try {
      client = online = make({ token: load('token', null), name: myName(), on: {
        welcome: (m) => { client.live = true; if (!room) save('token', m.token); if (app.screen === 'lobby') connected(); },
        lobbies: paintLobbies,
        room: (r) => {
          const was = place; inLobby(r);
          if (!r) return app.screen === 'room' || choosing?.online ? lobby() : undefined;
          if (r.players[1 - r.side] && !was?.players[1 - was.side]) audio.play('bank', { chain: 3 }); else if (r.players[1 - r.side]?.ready && !was?.players[1 - was.side]?.ready) audio.play('bank', { chain: 1 });
          if (app.screen === 'lobby' || app.screen === 'waiting') showRoom(); else if (app.screen === 'room') paintRoom();
        },
        joining: () => note('Connecting'),
        status: (t) => { $('waitText').textContent = t; },
        error: (t) => { if (app.screen === 'waiting') show('lobby'); note(t); },
        start: startOnline,
        end: (m) => { serverResult = m; if (!overAt) overAt = performance.now(); },
        closed: () => {
          const was = client.live; if (online === client) online = null;
          if (app.mode === 'online' && !serverResult) return finish('Connection lost', 'The match was not counted.');
          inLobby(null); if (['waiting', 'lobby', 'room'].includes(app.screen) || choosing?.online) { if (app.screen !== 'lobby') show('lobby'); offline(); }
        },
      } });
    } catch { offline(); }
  }
  function hangUp() { attempt++; online?.close(); online = null; inLobby(null); }

  function paintLobbies(list) {
    if (!list.length) { const p = document.createElement('p'); p.textContent = 'None right now. Open one and others will see it here.'; return $('lobbies').replaceChildren(p); }
    $('lobbies').replaceChildren(...list.map((l) => {
      const b = document.createElement('button'), s = document.createElement('span');
      s.textContent = l.name; s.append(Object.assign(document.createElement('small'), { textContent: `${rankOf(l.rank).name}, ${who(l.char).name}` })); b.type = 'button';
      b.append(copy(pictureArt(cleanPicture(l.pic))), s, 'Join'); b.onclick = () => online?.join(l.code, myLook());
      return b;
    }));
  }
  $('byCode').onsubmit = (e) => { e.preventDefault(); const c = $('code').value.trim(); if (c) online?.join(c, myLook()); };
  $('open').onclick = () => online?.openLobby(myLook()); $('openQuiet').onclick = () => online?.openLobby(myLook(), false);
  $('quick').onclick = () => swapTo(() => (alone() ? quickMatch() : chooseHero(lobby, quickMatch, true)));
  function quickMatch() {
    choosing = null; wait('Finding a match');
    if (!online?.live || online.rated === false) { $('waitTitle').textContent = 'No players right now'; return offerCpu('Quick match needs the online server. You can play a CPU in the meantime.'); }
    online.queue(myLook()); lonely = setTimeout(() => offerCpu('Nobody near your rating is looking yet. Keep waiting, or play a CPU.'), 15000);
  }
  // The lobby itself: the two of you, the score so far, and Ready. The match starts when both are.
  function showRoom() { app.mode = 'menu'; app.match = null; hero = mine; audio.setSong('menu', 0); show('room'); paintRoom(); ($('roomReady').disabled ? $('roomPick') : $('roomReady')).focus({ preventScroll: true }); }
  function paintRoom() {
    const r = place, me = r.players[r.side], foe = r.players[1 - r.side], had = $('roomReady').disabled;
    $('roomTitle').textContent = r.side ? `${r.players[0].name}’s lobby` : 'Your lobby'; $('roomKind').textContent = r.open ? 'Public.' : 'Private.'; $('bigCode').textContent = r.code;
    $('roomScore').textContent = foe ? `${r.score[r.side]} : ${r.score[1 - r.side]}` : 'VS';
    [me, foe].forEach((p, i) => {
      const box = $('roomSeats').querySelectorAll('.seat')[i], [face] = box.querySelectorAll('canvas'); box.classList.toggle('empty', !p); box.classList.toggle('set', !!p?.ready);
      if (p) { portrait(face, p.pic); box.style.setProperty('--c', who(p.char).theme.frame[0]); } else face.getContext('2d').clearRect(0, 0, 40, 40);
      box.querySelector('b').textContent = p ? p.name : 'Waiting'; box.querySelector('small').textContent = p ? rankOf(p.rank).name : 'for a player'; box.querySelector('p').textContent = p ? who(p.char).name : ''; box.querySelector('em').textContent = p ? (p.ready ? 'Ready' : 'Choosing') : '';
    });
    $('roomNote').textContent = !foe ? (r.open ? 'Anyone can join from the list, or give a friend the code.' : 'Only people with the code can join.') : me.ready ? `Waiting for ${foe.name}.` : foe.ready ? `${foe.name} is ready when you are.` : 'The match starts when both of you are ready.';
    $('roomReady').textContent = me.ready ? 'Not ready' : 'Ready'; $('roomReady').disabled = !foe; $('roomPick').disabled = me.ready; $('roomInvite').hidden = !online?.invite;
    blockButton('roomBlock', foe?.name);
    if (had && foe) $('roomReady').focus({ preventScroll: true }); else if (!$('room').contains(document.activeElement) || document.activeElement.disabled) $(foe ? 'roomReady' : 'roomPick').focus({ preventScroll: true }); fit();
  }
  $('roomReady').onclick = () => online?.ready(!place.players[place.side].ready);
  // Reports the other player's name and keeps the two apart from now on. It takes two presses.
  function blockButton(id, name) { const b = $(id); b.hidden = !name || !online?.block; b.textContent = `Report and block ${name}`; b.onclick = () => { b.textContent = 'Press again to confirm'; b.onclick = () => { online?.block(); inLobby(null); lobby(); note(`You will not meet ${name} again.`); }; }; }
  $('roomInvite').onclick = () => online?.invite();
  $('roomPick').onclick = () => chooseHero(() => showRoom(), () => { online?.update(myLook()); showRoom(); }, true);
  // Nobody is ever passed off as a player: with no one around, a CPU is offered by that name.
  let lonely = 0;
  function wait(t) { $('waitTitle').textContent = t; $('waitText').textContent = ''; offerCpu(''); show('waiting'); }
  function offerCpu(why) { clearTimeout(lonely); $('waitHint').textContent = why; $('waitHint').hidden = $('waitCpu').hidden = !why; if (app.screen === 'waiting') fit(); }
  $('waitCpu').onclick = () => swapTo(() => { online?.leave(); kind = 'cpu'; hero = mine; level = ['easy', 'medium', 'hard'][Math.min(2, Math.floor(rankOf(progress.rank).index / 8))]; const others = PLAYABLE.filter((c) => c.id !== hero); rival = others[Math.floor(Math.random() * others.length)].id; fightCpu(); });
  function stopWaiting() { online?.leave(); lobby(); }
  $('cancelWait').onclick = stopWaiting;

  function startOnline(session, m) {
    const self = who(m.chars[m.side]), theirs = who(m.chars[1 - m.side]);
    view.setStage([self.id, theirs.id], theirs.id, [cleanWear(m.wear?.[m.side]), cleanWear(m.wear?.[1 - m.side])]); // you are always on the left
    const names = ['You', m.opponent];
    begin('online', session.match, [null, null], m.side ? names.reverse() : names, m.side);
    show(null);
  }

  // ---- after a match -----------------------------------------------------
  let warned = 0; // when the rival was last announced as nearly out
  let runBest = false, bonus = 1; // bonus: what the speed of the last win multiplied its score by
  function blitzResult() {
    const m = app.match, me = m.boards[0].stats, level = current.difficulty, old = bestFor(level) || 0, survival = current.way === 'survival';
    const stars = starsFor(targets(), me.score); runBest = record('blitz', `${current.way}|${level}`, me.score);
    blitzDone(progress, me); save('progress', progress);
    const lasted = survival ? `You lasted ${mmss(Math.floor(m.clock / 60))}. ` : '';
    finish(runBest ? 'New best!' : survival ? 'Out of lives' : 'Time’s up!', lasted + (!old ? 'That is the score to beat.' : runBest ? `You beat your old best by ${points(me.score - old)}.` : me.score === old ? 'You matched your best exactly.' : `${points(old - me.score)} short of your best.`), true, { stars });
  }
  function result() {
    if (serverResult?.winner !== 'void') { matchDone(progress); save('progress', progress); news = true; }
    if (kind === 'local') return duelResult();
    if (kind === 'blitz' && app.mode === 'play') return blitzResult();
    runBest = false;
    const w = serverResult ? serverResult.winner : app.match.winner, won = w === app.side, them = who(app.chars[1 - app.side]).name;
    if (w === 'void') return finish('Match cancelled', 'The two games fell out of step, so the match was not counted.');
    let detail = w === 'draw' ? 'Both stacks went over the top.' : won ? 'Their stack went over the top.' : 'Your stack went over the top.';
    if (serverResult) {
      if (serverResult.reason !== 'topout') detail = won ? 'Your opponent left.' : 'You were disconnected.';
      if (serverResult.rated) detail += ` Rating ${serverResult.rating} (${serverResult.change >= 0 ? '+' : ''}${serverResult.change}).`;
    }
    const stats = app.match.boards[app.side].stats; bonus = won ? speedBonus(app.match.clock / TICKS_PER_SECOND) : 1; stats.score = Math.round(stats.score * bonus / 10) * 10; // everything below counts it
    const got = won ? starsFor(targets(), app.match.boards[app.side].stats.score) : 0, was = progress.rank, offline = app.mode === 'play';
    let end = null, go = null;
    if (offline) battleDone(progress, { won, stars: got, rival: current.rival, level: kind === 'campaign' ? campaign.level : kind === 'run' ? run.level : current.difficulty, stats: app.match.boards[app.side].stats, seconds: app.match.clock / TICKS_PER_SECOND });
    if (kind === 'campaign' && app.mode === 'play') {
      if (won) { // only battles you win count, so losing on purpose gains nothing
        campaign.score = (campaign.score || 0) + app.match.boards[app.side].stats.score;
        runBest = record('runs', campaign.level, campaign.score);
        campaign.stage++;
        if (campaign.stage >= STAGES) { save('campaign', null); storyDone(progress, { hero, level: campaign.level, flawless: !campaign.tries }); go = ending; detail = `${them} crumbles. The story is yours.`; } else detail = `${them} is out. ${campaign.stage === STAGES - 1 ? 'Something heavy is moving behind the trees.' : `${who(rivals(hero)[campaign.stage]).name} is next.`}`;
      } else campaign.tries++;
      if (!go) save('campaign', campaign);
    }
    if (kind === 'run' && app.mode === 'play') {
      end = roundDone(run, won, app.match.boards[app.side].stats.score);
      if (won) { runBest = record('adventure', run.level, run.score); detail = end === 'perk' ? `${them} is out. ${ROUNDS - run.round} to go.` : `${them} is out, and that was the last one.`; }
      else detail = end === 'retry' ? 'You cheat death. This round starts over.' : `${them} ends your run.`;
      save('adventure', end === 'won' || end === 'over' ? null : run);
    }
    if (offline) save('progress', progress);
    if (offline && w !== 'draw' && !go) detail = parting(current.rival, won) + (/ went over the top\.$/.test(detail) && !detail.slice(0, -1).includes('.') ? '' : ` ${detail}`);
    finish(w === 'draw' ? 'Draw' : won ? 'You win' : 'You lose', detail, won, { end, go, stars: got, rank: offline ? [was, progress.rank] : null });
  }
  // end: what an Adventure does next. go: where the button leads instead. rank: points before and after.
  function finish(verdict, detail, won, { end = null, go: next = null, stars: got = 0, rank = null } = {}) {
    const m = app.match, me = m.boards[app.side].stats, wasOnline = app.mode === 'online';
    app.mode = 'over';
    $('verdict').textContent = verdict; $('detail').textContent = detail;
    const extra = [];
    if (kind === 'campaign' && !wasOnline) extra.push(['Story score', points(campaign.score || 0) + (runBest ? ', new best' : '')]);
    if (kind === 'run' && !wasOnline) extra.push(['Run score', points(run.score) + (runBest ? ', new best' : '')]);
    if (kind === 'cpu' && !wasOnline) { const fresh = won && record('cpu', current.level, me.score); extra.push([`Best win on ${title(level)}`, points(best.cpu[current.level] || 0) + (fresh ? ', new best' : '')]); }
    if (kind === 'blitz') extra.push([`Best on ${title(current.difficulty)}`, points(bestFor(current.difficulty) || 0)]);
    $('stats').innerHTML = [['Score', points(me.score)], ...(bonus > 1 && !m.blitz ? [['Speed bonus', `x${bonus}`]] : []), ...extra, ...(m.blitz ? [] : [['Time', mmss(Math.floor(m.clock / 60))]]), ['Biggest combo', me.bestCombo], ['Longest chain', me.bestChain]]
      .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    const [a, b, go, leave] = wasOnline ? [place ? 'Back to the lobby' : 'Back to lobbies', 'Leave', () => (place ? showRoom() : lobby()), toTitle]
      : next ? ['Continue', 'Back to title', next, toTitle]
        : kind === 'campaign' ? (won ? ['Next battle', 'Save and quit', ladder, toTitle] : ['Try again', 'Back to the path', () => $('fight').onclick(), ladder])
        : kind === 'run' ? { perk: ['Choose a perk', 'Save and quit', path, toTitle], retry: ['Try again', 'Back to the path', () => $('fight').onclick(), path], won: ['Continue', 'Back to title', () => runOver(true), toTitle], over: ['Continue', 'Back to title', () => runOver(false), toTitle] }[end]
          : kind === 'blitz' ? ['Play again', 'Change mode', () => blitz(current.difficulty), () => { toTitle(); popTo('blitz', WAYS[way].name, title(current.difficulty)); }]
          : ['Rematch', 'Change rival', () => startBattle(current, current.heading), chooseRival];
    $('again').textContent = a; $('toMenu').textContent = b; $('again').onclick = go; $('toMenu').onclick = leave;
    $('backMenu').hidden = leave === toTitle; // the other button already leads out
    adBreak = { mode: wasOnline || kind === 'cpu' ? 'versus' : kind, won, boss: kind === 'campaign' ? campaign.stage === STAGES - 1 : kind === 'run' && end === 'perk' && run.round === ROUNDS - 1 };
    blockButton('block', wasOnline && app.names[1 - app.side]);
    $('starShow').hidden = (m.winner === 'draw' && kind !== 'blitz') || verdict === 'Connection lost' || verdict === 'Match cancelled'; $('starShow').ariaLabel = `${got} of 3 stars`;
    $('rankRow').hidden = !rank; $('rankRow').classList.remove('up'); $('rankRow').querySelector('small').textContent = '';
    $('result').classList.toggle('lost', !won); award = { won: !!won, got, rank, down: 0, step: rank ? paintRank($('rankRow'), rank[0], rank[1], 0) : 0, done: false };
    show('result');
  }
  // The stars land, then the rank counts up, then anything unlocked is announced.
  $('backMenu').onclick = () => { toTitle(); show('modes'); };
  let adBreak = null; // what was just played, until an ad had its chance to follow it, see ads.js
  let award = null, news = progress.met < progress.played; // news: something may have been earned that has not been told
  function tell() { if (!news) return false; news = false; return earned(); }
  function paintAward(now) {
    const t = (now - shownAt) / 1000, { got, rank } = award;
    paintStars($('starShow').getContext('2d'), got, t, view.calm);
    const n = view.calm ? got : landed(t, got);
    if (n > award.down) { award.down = n; audio.play(n === 3 ? 'combo' : 'land', {}); audio.play('bank', { chain: n * 2 }); }
    if (award.done) return;
    if (!rank) { award.done = t > showTime(got); return; }
    const f = view.calm ? 1 : Math.max(0, Math.min(1, t - showTime(got))), step = paintRank($('rankRow'), rank[0], rank[1], f);
    if (step > award.step) { award.step = step; $('rankRow').classList.add('up'); audio.play('win'); }
    if (f >= 1) { award.done = true; setTimeout(tell, 500); }
  }
  function ending() {
    app.mode = 'over'; app.match = null;
    const e = endingOf(hero);
    $('endTitle').textContent = e.title; $('endText').textContent = e.text;
    $('endHow').textContent = `${who(hero).name} beat all seven rivals and ${hero === BOSS.id ? 'his own reflection' : BOSS.name} on ${title(campaign.level)}. ${campaign.tries ? `It took ${campaign.tries} extra ${campaign.tries === 1 ? 'try' : 'tries'}.` : 'Not one battle was lost.'}`;
    $('endScore').textContent = `Final score ${points(campaign.score)}${runBest ? ', a new best' : ''}`;
    audio.setSong('menu', 0); show('ending');
  }
  $('endDone').onclick = toTitle;

  // ---- options -----------------------------------------------------------
  const vol = load('volume', {});
  for (const el of all('[data-vol]')) {
    const k = el.dataset.vol, put = () => { el.nextElementSibling.textContent = el.value; audio.set(k, el.value / 10); };
    el.value = Math.round((typeof vol[k] === 'number' ? vol[k] : audio.volume[k]) * 10); put();
    el.oninput = put;
    el.onchange = () => { put(); save('volume', audio.volume); if (k === 'voice') audio.speak(hero); if (k === 'sound') audio.play('pop', { i: 3 }); };
  }
  const openOptions = (from) => () => { optionsFrom = from; hands.open(); show('options'); if (hands.keyed) $('options').querySelector('input').focus({ preventScroll: true }); };

  if (globalThis.DroidAds) { $('adInfo').hidden = false; $('policy').onclick = () => DroidAds.open(PRIVACY_URL); $('adChoices').onclick = () => DroidAds.choices(); }
  $('version').textContent = VERSION; updater($, () => fit());
  // Starting over, as if the game had never been opened here.
  $('wipe').onclick = () => show('wiping');
  $('wipeNow').onclick = () => {
    const token = load('token', null), again = () => location.reload(); hangUp();
    try { for (const k of Object.keys(localStorage)) if (k.startsWith(STORE)) localStorage.removeItem(k); } catch { /* nothing was stored */ }
    globalThis.desktop?.saved?.(); if (!server || !token) return again();
    $('wipeNow').disabled = true; setTimeout(again, 3000); // the online server forgets this player too
    try { const c = new OnlineClient(server, { token, on: { welcome: () => c.forget(), closed: again } }); } catch { again(); }
  };

  // ---- the Powers page ---------------------------------------------------
  // A grid of portraits. Whichever is highlighted is shown large, with what it does.
  const icons = POWER_LOOK.map((p, i) => pixelPower(i));
  function showPower(i) {
    const p = POWER_LOOK[i], g = $('powerArt').getContext('2d');
    if ($('powerInfo').dataset.power === String(i)) return;
    $('powerInfo').dataset.power = i;
    g.clearRect(0, 0, 23, 24); g.drawImage(icons[i], 0, 0);
    $('powerFrame').style.setProperty('--c', p.deep);
    $('powerArt').getAnimations?.().forEach((a) => a.cancel());
    if (!view.calm) $('powerArt').animate?.([{ transform: 'scale(.4)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 220, easing: 'steps(5)' });
    $('powerName').textContent = p.name; $('powerTag').textContent = p.mine ? 'Helps you' : 'Hits your rival'; $('powerTag').className = p.mine ? 'good' : '';
    $('powerAbout').textContent = p.about; fit();
    for (const b of all('[data-power-cell]')) b.setAttribute('aria-pressed', b.dataset.powerCell === String(i));
  }
  $('powerGrid').replaceChildren(...POWER_LOOK.filter((p) => !p.secret).map((p, i) => {
    const b = document.createElement('button'), s = document.createElement('span'); b.type = 'button'; b.dataset.powerCell = i; b.style.setProperty('--c', p.deep);
    s.textContent = p.name; b.append(copy(icons[i]), s);
    b.onfocus = () => { if ($('powerInfo').dataset.power !== String(i)) audio.play('move', { vol: 1.6 }); showPower(i); };
    b.onclick = () => showPower(i);
    return b;
  }));
  let powersFrom = 'modes';
  const powerHow = () => { $('powerHow').textContent = `Match beside a power tile to grab it, then ${view.powerKey ? `press ${view.powerKey}` : `double ${view.wide ? 'click' : 'tap'} the screen`} to use it.`; };
  const openPowers = (from) => () => { powersFrom = from; powerHow(); showPower(0); show('powers'); };

  // ---- tutorial ----------------------------------------------------------
  let lesson = null, typed = 0, shownStep = -1, nudgeFor = 0, spokeAt = 0, readyAt = 0; // readyAt: when the current line finished, 0 while it is still coming
  const pupil = 'pip', coach = 'dozer'; // whoever the player's own character is: Pip's special shows its effect right away
  const words = (t) => t && hands.fill(t).replace(/\{(\w+)\}/g, (_, k) => (k === 'ability' ? abilityOf(pupil).name : k === 'about' ? abilityOf(pupil).about : _));
  const line = (what) => { const s = lesson.step, alt = hands.keyed ? s.keys : view.wide && s.wide; return words(alt?.[what] ?? s[what]); }; // said for whatever the player is holding
  function startTutorial() {
    kind = 'tutorial'; lesson = new Lesson(who(pupil).ability, !view.wide); shownStep = -1;
    view.setStage([pupil, coach], coach, [wear, []]);
    begin('tutorial', lesson.match, [null, null], ['You', who(coach).name], 0);
    audio.setSong('menu', 0); show(null); $('coach').hidden = false; paintLesson();
  }
  function endTutorial(done) {
    if (done || lesson.step.last) { // on the last page there is nothing left to learn, however it is left
      save('learned', true); progress.tutorial = true; earned();
    }
    $('coach').hidden = true; view.hint = view.gesture = null; for (const id of ['eye', 'raise', 'cast', 'stop']) $(id).className = ''; lesson = null; app.match = null; app.mode = 'menu'; show('title');
  }
  function paintLesson() {
    if (shownStep === lesson.index) return;
    const first = shownStep < 0; shownStep = lesson.index; const s = lesson.step;
    if (s.board && !first) view.dissolve();
    input.clear(); view.peeking = !!s.look || $('eye').classList.contains('down'); typed = 0; $('stop').hidden = true;
    view.hint = s.type === 'do' ? s.target || null : null;
    for (const id of ['raise', 'eye', 'cast']) $(id).classList.remove('lit');
    view.gesture = null;
    $('coach').classList.toggle('play', s.type !== 'read');
    if (s.type === 'watch') { typed = 1e6; return; } // keep the last words up while things play out
    $('coachPart').textContent = STEPS.slice(0, lesson.index + 1).findLast((x) => x.part).part;
    $('coachCount').textContent = `${lesson.part} of ${PARTS.length}`;
    $('coachSay').dataset.text = line('say'); $('coachDo').textContent = line('todo') || ''; $('coachDo').classList.remove('on'); $('coachNext').textContent = s.last ? 'Finish' : 'Next';
    if (view.calm) typed = 1e6; else if (!first) for (const id of ['coachTop', 'coachSay']) $(id).animate?.([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' });
    readyAt = 0; $('coachNext').disabled = true; typeOn();
  }
  // The words appear as he says them. The full text is laid out from the start, so nothing jumps.
  function typeOn() {
    const el = $('coachSay'), t = el.dataset.text || '', was = typed;
    if (typed > t.length + 1 && el.textContent === t) { spoken(); return false; }
    const now = performance.now(); typed += Math.min(3, (now - (was ? spokeAt : now)) * 0.07) + (was ? 0 : 1); spokeAt = now;
    const n = Math.min(t.length, Math.floor(typed)), rest = document.createElement('i'); rest.textContent = t.slice(n);
    el.replaceChildren(t.slice(0, n), rest);
    if (n >= t.length) { el.textContent = t; spoken(); return false; }
    if (Math.floor(typed / 4) !== Math.floor(was / 4)) audio.power('talk');
    return true;
  }
  // A line has to be said in full before anything the player presses counts, however fast they press.
  function spoken() {
    if (readyAt) return; readyAt = performance.now(); input.clear(); input.raising = $('raise').classList.contains('down'); $('coachNext').disabled = false; $('coachDo').classList.add('on');
    const { show: what } = lesson.step; const button = { special: 'cast', raise: 'raise', eye: 'eye' }[what]; if (button) $(button).classList.add('lit'); else view.gesture = what || null;
  }
  const heard = () => readyAt > 0 && performance.now() - readyAt > 250;
  function nextLesson() {
    if (!lesson?.paused || !heard()) return;
    if (!lesson.next()) return endTutorial(true);
    paintLesson();
  }
  function drawCoach(now) {
    const talking = typeOn(), g = $('coachFace').getContext('2d');
    const mood = talking && Math.floor(now / 110) % 2 ? 'talk' : lesson.rival.freeze ? 'worried' : now % 3400 < 130 ? 'blink' : 'normal';
    g.clearRect(0, 0, 40, 40); g.drawImage(sprite(coach, mood), 0, -HEAD);
    if (nudgeFor > 0) nudgeFor--;
    $('coach').classList.toggle('nudge', nudgeFor > 0 && nudgeFor % 12 < 7);
  }
  $('coachNext').onclick = nextLesson;
  $('coach').addEventListener('click', (e) => { if (e.target.closest('button')) audio.play('click'); });
  $('learn').onclick = startTutorial;

  // ---- menu wiring -------------------------------------------------------
  // What each mode is, under its name once it is tapped.
  for (const b of all('#modes>[data-tip]')) b.dataset.ask = '', b.append(Object.assign(document.createElement('small'), { textContent: b.dataset.tip }));
  // The very first time, ask who is playing. Name and picture go to the profile, where they can be changed.
  $('start').onclick = () => (load('name', '') ? show('modes') : welcome());
  function welcome() {
    const paint = () => { portrait($('newPic'), (looking || PICTURES.find((p) => p.id === picture)).id); pressPics($('newPics')); };
    looking = null; fillPics($('newPics'), PICTURES.filter((p) => !p.unlock), paint); paint(); $('newName').value = myName() === 'Player' ? '' : myName(); show('welcome');
  }
  $('ready').onclick = () => { save('picture', picture); save('name', $('newName').value.trim() || myName()); show('modes'); };
  $('toOptions').onclick = openOptions('title');
  for (const b of all('[data-back]')) b.onclick = back;
  $('resume').onclick = togglePause;
  $('pauseOptions').onclick = openOptions('pause');
  $('pausePowers').onclick = openPowers('pause');
  $('toPowers').onclick = openPowers('modes');
  // Walking out of an Adventure round counts as losing it, or a lost battle could always be undone. It takes two presses.
  $('quit').onclick = () => {
    if (kind === 'campaign') return ladder();
    if (kind !== 'run') return toTitle();
    if (!quitting) { quitting = true; $('quit').textContent = 'Press again to give up'; return; }
    runBest = false; battleDone(progress, { won: false, level: run.level, stats: app.match.boards[0].stats }); earned();
    if (roundDone(run, false, 0) === 'over') { save('adventure', null); return runOver(false); }
    save('adventure', run); path();
  };
  $('panel').addEventListener('click', (e) => { if (e.target.closest('button') && !e.target.closest('button').passing && !e.target.closest('#pick,#scene')) audio.play('click'); });

  // ---- the buttons in a match ----
  for (const id of ['stop', 'raise', 'eye']) $(id).append(pixelGlyph(id));
  // Peek and raise work for as long as they are held.
  const hold = (id, set) => { const b = $(id), on = (e) => { e.preventDefault(); if (!input.enabled()) return; try { b.setPointerCapture(e.pointerId); } catch { /* already gone */ } b.classList.add('down'); set(true); }, off = () => { b.classList.remove('down'); set(false); }; b.addEventListener('pointerdown', on); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, off); b.addEventListener('contextmenu', (e) => e.preventDefault()); };
  hold('eye', (on) => { if (lesson?.step.look) return; if (on !== view.peeking) audio.play('swap', {}); view.peeking = on; input.letGo(); });
  let quitTimer = 0; hold('coachQuit', (on) => { clearTimeout(quitTimer); if (on) quitTimer = setTimeout(() => endTutorial(false), 2000); }); // as long as the button takes to fill, in style.css
  $('coachQuit').addEventListener('held', () => { clearTimeout(quitTimer); $('coachQuit').classList.add('down'); quitTimer = setTimeout(() => endTutorial(false), 2000); }); $('coachQuit').addEventListener('let', () => { clearTimeout(quitTimer); $('coachQuit').classList.remove('down'); }); // the same from a key or a controller
  hold('raise', (on) => { input.raising = on; });
  $('cast').addEventListener('pointerdown', (e) => { e.preventDefault(); input.special(); });
  $('stop').onclick = () => { audio.play('click'); togglePause(); };
  // The phone's back button. Returns false when there is nothing left to go back to.
  globalThis.goBack = () => {
    if (app.mode === 'tutorial') return true; else if (reveal.open) reveal.press(); else if (app.mode === 'play') togglePause(); else if (app.mode === 'online' || app.mode === 'splash' || curtain.busy) return true; else if (app.screen === 'title') return false; else back();
    return true;
  };
  const skip = () => { if (splash && !curtain.busy && performance.now() - splash.at > 500) swapTo(beginBattle); };
  $('view').addEventListener('pointerdown', () => { if (app.mode === 'splash') skip(); });
  $('panel').addEventListener('pointerdown', () => { if (app.screen === 'scene' && !curtain.busy) scene.press(); });
  for (const t of ['pointerdown', 'pointerup', 'keydown']) addEventListener(t, () => audio.unlock(), true);
  const away = () => { if (app.mode === 'play') togglePause(); };
  addEventListener('blur', away);
  let hands = null; hands = controls({ join: { down: sitDown, up: standUp, on: () => app.screen === 'join' }, $, all, app, keys: input.keys, view, audio, load, save, seen, reveal, scene, skip, back, away, pause: togglePause, nextLesson, spin, fit: () => fit(), busy: () => curtain.busy, since: () => performance.now() - shownAt,
    lit: (b) => { unpick(); if ('ask' in b.dataset) b.classList.add('picked'); fit(); }, // moving onto a line explains it, so one press opens it
    changed: (name) => { view.powerKey = name('POWER'); view.specialKey = name('SPECIAL'); powerHow(); $('coachQuit').textContent = hands?.keyed ? `Hold ${input.keys.padAt > input.keys.keyAt ? padName(1, input.keys.family) : 'Esc'} to quit` : 'Hold to quit'; if (lesson && lesson.step.type !== 'watch') { $('coachSay').dataset.text = line('say'); if ($('coachDo').textContent) $('coachDo').textContent = line('todo'); } } });
  const shell = globalThis.desktop || globalThis.Droid; $('exit').hidden = !shell; $('exit').onclick = () => shell.exit();
  document.addEventListener('visibilitychange', () => { audio.rest(document.hidden); if (document.hidden) away(); });
  // ---- the loop ----------------------------------------------------------
  let counted = 0;
  function sounds(m) {
    soundEvents(audio, m, app.side, app.chars, !!app.both);
    const fresh = m.tick !== counted; counted = m.tick; // online, sometimes only the other board moves
    if (fresh && m.tick < COUNTDOWN_TICKS && m.tick % (COUNTDOWN_TICKS / 3) === 1) audio.play('count');
    if (fresh && m.tick === COUNTDOWN_TICKS) audio.play('go');
    if (m.winner !== null) { audio.setSong(null); const fell = m.boards.some((b, i) => view.falls(b, i, m)); if (fell) audio.play('collapse'); setTimeout(() => audio.play('slam'), 560); setTimeout(() => audio.play(m.winner === app.side || app.both ? 'win' : 'lose'), 900); const w = m.winner; if (typeof w === 'number' && !m.blitz) setTimeout(() => audio.voice(app.chars[w], { big: true, vol: 0.8 }), 1900); return; } // the winner calls out after the jingle
    if (m.tick <= COUNTDOWN_TICKS) return;
    if (m.blitz?.seconds && m.left <= 600 && m.left % 60 === 0) audio.play('count'); // the last ten seconds
    // The music hurries as your stack climbs, and most of all while it is being forced up.
    const home = who(view.stage.home), me = m.boards[app.side], high = me.grid.findLastIndex((r) => r.some((k) => k && (k.g ? k.s !== FALL : k.s === IDLE))) + 1;
    audio.setSong(home === BOSS ? 'boss' : tune, home === BOSS ? 0 : home.key);
    const rival = 1 - app.side; if (view.near[rival] === 21 && m.boards[rival].danger && m.tick - warned > 300) { warned = m.tick; audio.play('bank', { chain: 5 }); } // time to finish it
    audio.aim = me.surge || view.losing(rival) ? 1 : Math.max(0, Math.min(1, (high - START_ROWS - 1) / (ROWS - START_ROWS - 3)));
  }
  function tick() {
    const m = app.match;
    if (app.mode === 'online') {
      if (!online?.session.step(input.bits()) && m.winner === null) return; // waiting for the other player
    } else if (curtain.busy) return; // nobody plays behind the curtain
    else if (app.mode === 'play' && app.both) m.step(input.seat(0, m.boards[0]), input.seat(1, m.boards[1]));
    else if (app.mode === 'play') m.step(...app.bots.map((b, i) => (b ? b.update(m.boards[i]) : input.bits())));
    else if (app.mode === 'tutorial') {
      if (lesson.paused) return; // time stands still while the coach talks
      const at = m.tick, bits = input.bits(); lesson.looking = readyAt && view.peek === 1; lesson.tick(readyAt || lesson.step.type === 'watch' ? bits : 0);
      if (lesson.saw('swap')) view.hint = null; // done with those: let the match be seen
      if (['bomb', 'launch'].some((k) => lesson.saw(k))) view.gesture = null; else if (lesson.saw('ability')) $('cast').classList.remove('lit');
      if (lesson.nudge) { nudgeFor = 40; audio.power('stuck'); }
      if (m.tick === at) return;
    } else return;
    if (globalThis.Droid && m.tick % 60 === 0) Droid.doing(`${kind} ${app.chars.join('>')} tick ${m.tick} seed ${m.seed} ${m.boards.map((b) => [b.grid.filter((r) => r.some((k) => k?.v)).length, b.nap, b.roll, b.roar, b.shift, b.freeze, b.surge, b.gray, b.pieces.length].join('/')).join(' ')}`);
    view.collect(m); tally();
    if (app.mode === 'tutorial') { soundEvents(audio, m, 0, app.chars); for (const b of m.boards) b.events = []; return paintLesson(); }
    if (!overAt) sounds(m); // the match keeps drawing after it ends, but its last sounds play once
    for (const b of m.boards) b.events = []; // handled
    if (m.winner !== null && !overAt) overAt = performance.now();
  }
  // A soft tick for each point that lands in your score, and a chord when a chain's multiplier is banked.
  function tally() { const t = view.tally; if (t.n) audio.play('tally', { i: t.step }); if (t.chain) audio.play('bank', { chain: t.chain }); t.n = t.chain = 0; }

  const STEP = 1000 / TICKS_PER_SECOND;
  let last = performance.now(), owed = 0;
  // An error must not lock the game: this tick or picture is skipped, and what went wrong is kept for the Options page.
  let told = false; const trouble = (what) => { if (!told) save('trouble', `${$('version').textContent}: ${what}`); told = true; $('trouble').textContent = `Last problem: ${load('trouble', '')}`; };
  const guard = (f) => { try { f(); } catch (e) { console.error(e); trouble(`${e.message} ${String(e.stack).split('\n').slice(1, 4).map((l) => l.trim().replace(/\(?file:.*html/, '')).join(' ')}`); } };
  if (load('trouble', '')) $('trouble').textContent = `Last problem: ${load('trouble', '')}`;
  const stuck = globalThis.Droid?.stuck(); if (stuck) trouble(`locked up, ${stuck}`); // the phone app had to restart the game, see MainActivity.java
  function frame(now) { requestAnimationFrame(frame); guard(() => turn(now)); }
  function turn(now) {
    owed = Math.min(owed + now - last, STEP * 5); last = now; // never fast-forward after a stall
    while (owed >= STEP - 0.5) { owed -= STEP; guard(tick); }
    $('deck').hidden = !!app.screen || !input.enabled(); $('raise').hidden = !!app.both;
    $('stop').hidden = app.mode !== 'play'; // nobody pauses a match with somebody else
    $('cast').hidden = !!app.both || !app.match?.boards[app.side].ready || view.peek > 0;
    if (app.mode === 'splash') {
      const t = (performance.now() - splash.at) / 1000;
      art.splash(splash, t);
      if (!splash.said && t > 0.6) { splash.said = true; audio.voice(splash.right, { big: current.boss }); }
      if (t > 4 && !curtain.busy) swapTo(beginBattle);
    } else if (app.screen === 'powers' || app.screen === 'perkPick') art.wall();
    else if (app.screen === 'result') stage.podium(app.chars[award?.who ?? app.side], award?.who ? [] : wear, award?.won, (now - shownAt) / 1000);
    else if (app.match && ['play', 'pause', 'online', 'over', 'tutorial'].includes(app.mode)) { view.draw(app.match, app); if (lesson) drawCoach(now); }
    else if (['title', 'modes'].includes(app.screen)) stage.title();
    else if (app.screen === 'scene') scene.draw(now);
    else if (app.screen === 'ladder') walk(now);
    else if (app.screen === 'pick') { const { x, y, width: w, height: h } = $('pickStage').getBoundingClientRect(); picker.draw({ x, y, w, h }); if (!$('pickDemo').hidden) picker.demo($('pickDemo')); }
    else art.home(hero);
    if (app.screen === 'profile') drawModel(now);
    if (app.screen === 'room' && place) [place.players[place.side], place.players[1 - place.side]].forEach((p, i) => { const c = $('roomSeats').querySelectorAll('.figure')[i]; if (p) drawModel(now, c, p.char, p.wear); else c.getContext('2d').clearRect(0, 0, 48, 78); });
    if (app.screen === 'result' && award) paintAward(now);
    if (app.screen === 'runEnd') { if ($('runHero').dataset.won && now - cheer > 1500) cheer = now; drawModel(now, 'runHero', hero); }
    if (app.screen === 'ending') paintEnding($('endArt').getContext('2d'), hero, view.calm ? 0 : (now - shownAt) / 1000, wear);
    hands.frame(); unveil(); reveal.frame(); curtain.frame(now);
    if (!splash) audio.update();
    if (overAt && now - overAt > (view.calm ? 1500 : ENDING) && (app.mode === 'play' || (app.mode === 'online' && serverResult))) { if (curtain.calm) { overAt = 0; result(); } else if (!curtain.busy) swapTo(() => { overAt = 0; result(); }); }
  }

  $('revealGo').textContent = 'Tap to continue';
  toTitle();
  document.fonts?.load('20px "Stack Pixel"').catch(() => {});
  requestAnimationFrame(frame);
  return app;
}
