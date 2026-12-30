// Bundles the game into one self-contained HTML file.
//   node build.js  -> dist/jungle-drop-mayhem.html
// LOBBY_GAME, LOBBY_KEY: from the lobby service, to play with friends by code without a match server, see src/net/weirdport.js.
// The key must not be in this repository, which is public.
import fs from 'node:fs';
import { build } from 'esbuild';

const { LOBBY_GAME, LOBBY_KEY } = process.env;
const read = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const js = (await build({
  entryPoints: ['src/client/entry.js'],
  absWorkingDir: import.meta.dirname, bundle: true, minify: true, write: false, define: { LOBBY_SERVICE: JSON.stringify(LOBBY_KEY ? { game: LOBBY_GAME, key: LOBBY_KEY } : null), VERSION: JSON.stringify(JSON.parse(read('package.json')).version) }, format: 'iife', target: 'es2022',
})).outputFiles[0].text.replaceAll('</script', '<\\/script');
const font = fs.readFileSync(new URL('src/client/font.woff2', import.meta.url)).toString('base64');
const css = read('src/client/style.css').replace('/*FONT*/', () => `data:font/woff2;base64,${font}`);
const html = read('src/client/index.html').replace('/*CSS*/', () => css).replace('/*JS*/', () => js);
const out = 'dist/jungle-drop-mayhem.html';
fs.mkdirSync(new URL('dist/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL(out, import.meta.url), html);
console.log(`${out}  ${(html.length / 1024).toFixed(0)} KB`);
