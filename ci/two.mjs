import { OnlineClient } from '../src/net/client.js'; import { Bot } from '../src/ai/bot.js';
const play = (name, skill) => new Promise((ok) => { const bot = new Bot(skill, 5), c = new OnlineClient('wss://localhost', { name, on: { welcome: () => c.queue({ char: 'pip' }), start: (s) => { const t = setInterval(() => { for (let i = 0; i < 3; i++) s.step(bot.update(s.match.boards[s.side])); }, 16); c.on.end = (m) => { clearInterval(t); ok(m); c.close(); }; } } }); });
console.log(await Promise.all([play('Ann', 'hard'), play('Bea', 'easy')])); process.exit(0);
