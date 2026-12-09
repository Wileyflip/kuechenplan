// Prüft die neue Untergrenze: Safari 16.4 / aktuelles Chrome.
// Usage: node check_baseline.js <app-ordner>   (prüft index.html, styles.css, js/*.js, sw.js)
const fs = require('fs'), path = require('path'), acorn = require('acorn');
const dir = process.argv[2] || '.'; let ok = true;
const files = ['index.html', 'styles.css', 'sw.js'].concat(fs.existsSync(path.join(dir, 'js')) ? fs.readdirSync(path.join(dir, 'js')).filter(f => f.endsWith('.js')).map(f => 'js/' + f) : []);
const JS_BAD = [[/\bObject\.groupBy|\bMap\.groupBy/, 'groupBy (Safari 17.4)'], [/Promise\.withResolvers/, 'Promise.withResolvers (17.4)'], [/Array\.fromAsync/, 'Array.fromAsync (16.4 ok? nein: 16.4 ok, aber vermeiden)'],
  [/\.(toSorted|toReversed|toSpliced)\(/, 'change-array-by-copy (16.0 ok)', true], [/\bsetHTMLUnsafe|\bmoveBefore\(/, 'zu neue DOM-API'], [/\bIterator\.from|\.\s*take\(\d/, 'Iterator-Helfer (Safari 18.4)']];
const CSS_BAD = [[/(^|[{;\s])&[\s.:#\[>+~]/m, 'CSS-Nesting (Safari 16.5)'], [/@scope/, '@scope'], [/@starting-style/, '@starting-style (17.5)'], [/anchor-name|position-anchor/, 'Anchor Positioning'], [/\b(light-dark)\(/, 'light-dark() (17.5)'], [/field-sizing/, 'field-sizing']];
function checkJs(js, name, module) {
  try { acorn.parse(js, { ecmaVersion: 2022, sourceType: module ? 'module' : 'script' }); }
  catch (e) { ok = false; console.log(`${name}: SYNTAXFEHLER ${e.message}`); }
  JS_BAD.forEach(([re, n, warnOnly]) => { const m = js.match(re); if (m && !warnOnly) { ok = false; console.log(`${name}: ⚠ ${n} → "${m[0]}"`); } });
}
function checkCss(css, name) { css = css.replace(/\/\*[\s\S]*?\*\//g, ""); CSS_BAD.forEach(([re, n]) => { const m = css.match(re); if (m) { ok = false; console.log(`${name}: ⚠ ${n} → "${m[0].trim()}"`); } }); }
files.forEach(f => {
  const p = path.join(dir, f); if (!fs.existsSync(p)) return;
  const src = fs.readFileSync(p, 'utf8');
  if (f.endsWith('.html')) {
    [...src.matchAll(/<script(\s+type="module")?>([\s\S]*?)<\/script>/g)].forEach((m, i) => checkJs(m[2], `${f} <script #${i}>`, !!m[1]));
    [...src.matchAll(/<style>([\s\S]*?)<\/style>/g)].forEach(m => checkCss(m[1], f + ' <style>'));
  } else if (f.endsWith('.css')) checkCss(src, f);
  else checkJs(src, f, f.startsWith('js/'));
  console.log(`${f}: geprüft (${src.length} Zeichen)`);
});
console.log(ok ? '✅ läuft ab Safari 16.4 / aktuellem Chrome' : '❌ Probleme gefunden'); process.exit(ok ? 0 : 1);
