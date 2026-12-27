import { existsSync, mkdirSync, readdirSync, cpSync, copyFileSync, rmSync, lstatSync, renameSync } from 'node:fs';
import { join, extname, basename, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const root = process.cwd();
const entry = join(root, 'index.html');
if (!existsSync(entry)) throw new Error('Root index.html not found');

const out = join(root, 'www');
const staging = join(root, 'www-build-staging');
const allowedExtensions = new Set(['.html','.js','.mjs','.css','.json','.svg','.png','.jpg','.jpeg','.webp','.gif','.ico','.woff','.woff2','.mp3','.wav','.m4a','.aac','.ogg','.mp4','.webm','.webmanifest']);
const excluded = new Set(['node_modules','ios','android','www','www-build-staging','www-build-previous','.git','.github','scripts']);
// Preserve the archived 3D authoring source in Git, but ship only the
// approved 2D battle/training runtime. No owned card or image is removed.
const developmentOnly = new Set([
 join(root,'battle-3d-prototype.html'),
 join(root,'js','battle-webgl-model.mjs'),
 join(root,'js','battle-insect-mesh.mjs')
]);
const publicFolders = new Set(['assets','images','img','css','js','fonts','media','audio','sounds','video']);

function allowedName(name) {
  const lower = name.toLowerCase();
  if (lower.startsWith('.') || lower.endsWith('~') || lower.endsWith('.map')) return false;
  if (/(?:^|[._-])(secret|private|backup|credential|credentials)(?:[._-]|$)/i.test(lower)) return false;
  if (/\.(?:pem|key|p12|p8|mobileprovision|bak|orig|log|md|ts|tsx)$/i.test(lower)) return false;
  return true;
}
function allowedFile(path) {
  if(developmentOnly.has(path))return false;
  const name = basename(path);
  return allowedName(name) && allowedExtensions.has(extname(name).toLowerCase()) &&
    !['package.json','capacitor.config.json'].includes(name.toLowerCase());
}
function safeAsset(source) {
  const info = lstatSync(source);
  // Do not follow links into the user's filesystem or copy unexpected file types.
  if (info.isSymbolicLink()) return false;
  if (!allowedName(basename(source))) return false;
  return info.isDirectory() || (info.isFile() && allowedFile(source));
}

// Recover a validated bundle if the previous process stopped after moving www
// to its backup but before completing the staging swap. Never erase this backup
// merely because a new build starts.
const backup = join(root, 'www-build-previous');
if (!existsSync(out) && existsSync(backup)) renameSync(backup, out);

// Preflight source assets before deleting a previously usable offline bundle.
const { readFileSync } = await import('node:fs');
const sourceHtml = readFileSync(entry, 'utf8');
const sourceCssPath = join(root, 'css', 'adventure-ui.css');
if (!existsSync(sourceCssPath) || !lstatSync(sourceCssPath).isFile()) {
  throw new Error('Source adventure stylesheet is missing');
}
const sourceCss = readFileSync(sourceCssPath, 'utf8');
if (!/<body\b/i.test(sourceHtml) || !/<script\b/i.test(sourceHtml) ||
    !sourceHtml.includes('adventure-ui.css')) {
  throw new Error('Source index.html is missing required app startup markup');
}
if (!sourceCss.trim() || !sourceCss.includes('--mv-surface')) {
  throw new Error('Source adventure stylesheet is empty or missing its forest palette');
}

// Build into a fresh directory. Preserve only explicitly public files.
rmSync(staging, { recursive: true, force: true });
mkdirSync(staging, { recursive: true });
for (const name of readdirSync(root)) {
  if (excluded.has(name) || !allowedName(name)) continue;
  const src = join(root, name);
  const info = lstatSync(src);
  if (info.isSymbolicLink()) continue;
  if (info.isDirectory()) {
    if (publicFolders.has(name)) {
      cpSync(src, join(staging, name), { recursive: true, filter: safeAsset });
    }
  } else if (info.isFile() && allowedFile(src)) {
    copyFileSync(src, join(staging, name));
  }
}
if (!existsSync(join(staging, 'index.html'))) throw new Error('Release bundle has no index.html');
// Fail the build before shipping a blank or unstyled native WebView.
// These are required local startup assets, not optional network resources.
const requiredAssets = ['index.html', 'css/adventure-ui.css','js/first-partner-tutorial.mjs','css/first-partner-tutorial.css'];
for (const relative of requiredAssets) {
  const target = join(staging, relative);
  if (!existsSync(target) || !lstatSync(target).isFile()) {
    throw new Error('Release bundle is missing required startup asset: ' + relative);
  }
}
// Required offline dependencies of the 2D battle and read-only training.
const battleRuntimeAssets = [
  'battle-v2.html',
  'js/battle-insect-species.mjs',
  'js/solo-battle.mjs',
  'js/battle-v1-preview.mjs',
  'js/battle-sfx.mjs',
  'js/battle-ko-narration.mjs',
  'js/battle-special-signatures.mjs',
];
for (const relative of battleRuntimeAssets) {
  const target = join(staging, relative);
  if (!existsSync(target) || !lstatSync(target).isFile() || lstatSync(target).size === 0) {
    throw new Error('Release bundle is missing formal 2D battle dependency: ' + relative);
  }
}
// Pin the exact user-approved original boss soundtrack. No other downloaded
// file or re-encode may silently replace it in the native bundle.
const bossTrackPath=join(staging,'assets/audio/mushiverse-dread-arena.mp3');
if(!existsSync(bossTrackPath)||!lstatSync(bossTrackPath).isFile())throw new Error('Release bundle is missing the approved boss soundtrack');
const bossTrack=readFileSync(bossTrackPath);
if(bossTrack.length!==848918||createHash('sha256').update(bossTrack).digest('hex')!=='1d79a32eed03c520a47d319504ae5a003a3c34ce17a86b0573db25172715d7de'){
  throw new Error('Release bundle boss soundtrack does not match the approved original');
}
// Pin exact original approved WAVs (no fallback or re-encoding).
for(const [relative,size,digest] of [
 ['assets/audio/mushiverse_dark_metal_edm_preview.wav',1209644,'856e96dd4e1b029e0df1515c868bcf3e6fc5e5d97838722095bdc0d2034971fd'],
 ['assets/audio/mushiverse_battle_dark_metal_edm_v1.wav',1323044,'e7bda7ee6a869740b0bf2ad5edc1e9bc160972dd86812fb6b6e5b70c7d02379c'],
 ['assets/audio/mushiverse_last_stand_metal_edm_preview.wav',996184,'a3b281dcaa52606991b841a2be5900a7a30a22b3742315fb5e9e6340c885d882']
]){
 const file=join(staging,relative);
 if(!existsSync(file)||!lstatSync(file).isFile())throw new Error('Release bundle missing approved battle music: '+relative);
 const content=readFileSync(file);
 if(content.length!==size||createHash('sha256').update(content).digest('hex')!==digest)throw new Error('Release bundle battle music does not match approved original: '+relative);
}
// Exact original KO voices explicitly approved by the owner; no re-encode,
// alternate narrator or network TTS may replace either shipped WAV.
for(const [relative,size,digest] of [
 ['assets/audio/mushiverse_ko_narrator_high_rise_v2.wav',229364,'7dff193e283e36d90610f36a2f556bd451c6e5c47e15c00ce13db184e4c28aba'],
 ['assets/audio/mushiverse_boss_ko_narrator_high_rise_v2.wav',308744,'250abf20b77e9998d57296b3e1cd37b64f818f40b65bb18d303b1b92cd0cec55']
]){
 const file=join(staging,relative);
 if(!existsSync(file)||!lstatSync(file).isFile())throw new Error('Release bundle is missing approved KO narration: '+relative);
 const content=readFileSync(file);
 if(content.length!==size||createHash('sha256').update(content).digest('hex')!==digest)throw new Error('Release bundle KO narration does not match approved original: '+relative);
}
// User-approved exact gacha soundtrack and separately confirmed high-rarity sting.
// The newly requested Guitar × EDM Fusion V4 is an MP3 encoding of the exact approved original WAV. Previous approved tracks remain archived byte-identical.
for(const [relative,size,digest] of [
 ['assets/audio/mushiverse-gacha-guitar-edm-fusion-v4.mp3',1317932,'5cc9908867a9e6aa2d1dc749aded824a1fe5857c70cf036dcc6685fe673e6ae1'],
 ['assets/audio/mushiverse-iron-vault.mp3',1281546,'4c3742333df169e12d7702d20ef1d71e3367f66fb8d073ccb5a70928fdb555a9'],
 ['assets/audio/mushiverse-golden-moment.mp3',1153610,'3d402f27a05568fa5abc22ee2bdf88cdfef3dd0938378b7400fe45e7bdb6e7b7'],
 ['assets/audio/mushiverse-gold-confirm.mp3',43301,'7f6127a508cddf57dbcea5092c1b4d9f01983fc7fc32f01c1dca7fad245dd97f']
]){
 const file=join(staging,relative);
 if(!existsSync(file)||!lstatSync(file).isFile())throw new Error('Release bundle is missing approved gacha audio: '+relative);
 const content=readFileSync(file);
 if(content.length!==size||createHash('sha256').update(content).digest('hex')!==digest)throw new Error('Release bundle gacha audio does not match approved original: '+relative);
}
// Approved original card-collection soundtrack must ship byte-identical.
{
 const relative='assets/audio/mushiverse-shadow-archive.mp3';
 const file=join(staging,relative);
 if(!existsSync(file)||!lstatSync(file).isFile())throw new Error('Release bundle is missing approved card audio: '+relative);
 const content=readFileSync(file);
 if(content.length!==1383746||createHash('sha256').update(content).digest('hex')!=='d13fd068167d881c25d8c6a0b7be6ef2c269f8bf90fc6736e000662f39a468bd')throw new Error('Release bundle card audio does not match approved original: '+relative);
}
// Every tier and the cabinet must be available offline in Capacitor.
const gachaImages = [
  'assets/gacha/forest-machine.webp',
  ...['gacha-n', 'gacha-r', 'gacha-sr', 'gacha-ssr', 'albaseraph'].map(name => 'assets/cards/' + name + '.webp'),
];
for (const relative of gachaImages) {
  const path = join(staging, relative);
  if (!existsSync(path) || !lstatSync(path).isFile() || lstatSync(path).size === 0) {
    throw new Error('Release bundle is missing gacha artwork: ' + relative);
  }
}
const html = readFileSync(join(staging, 'index.html'), 'utf8');
if (!/<body\b/i.test(html) || !/<script\b/i.test(html)) {
  throw new Error('Release index.html has no app body or startup script');
}
// A zero-byte stylesheet can leave the native WebView unreadable even when the file exists.
const adventureCss = readFileSync(join(staging, 'css/adventure-ui.css'), 'utf8');
if (!adventureCss.trim() || !adventureCss.includes('--mv-surface')) {
  throw new Error('Release adventure stylesheet is empty or missing its forest palette');
}
if (!html.includes('adventure-ui.css')) {
  throw new Error('Release index.html does not reference the bundled adventure UI stylesheet');
}
// Validate local script and stylesheet URLs in the staged entry point. A missing
// startup dependency can produce a blank iOS WebView despite a valid index.html.
for (const match of html.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+\.(?:mjs|js|css)(?:[?#][^"']*)?)["']/gi)) {
  const url = match[1].split(/[?#]/, 1)[0];
  // A malformed URL can silently break startup in WKWebView.
  if (!url || url.includes('\\')) {
    throw new Error('Release bundle has malformed startup asset URL: ' + match[1]);
  }
  // Startup JavaScript and CSS must be bundled: remote CDN dependencies can
  // silently fail when the iPhone is offline and leave the WebView blank.
  if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(url)) {
    throw new Error('Release bundle has remote startup dependency: ' + url);
  }
  let normalized;
  try { normalized = decodeURIComponent(url).replace(/^\/?/, ''); }
  catch { throw new Error('Release bundle has invalid startup asset URL: ' + url); }
  // Browser-relative ./assets/app.js is valid; normalize it before checking
  // the staged file, while continuing to reject parent traversal.
  normalized = normalized.replace(/^(?:\.\/)+/, '');
  const segments = normalized.split('/');
  if (normalized.includes('\\') || segments.includes('.') || segments.includes('..')) {
    throw new Error('Release bundle has unsafe startup asset URL: ' + url);
  }
  const asset = join(staging, normalized);
  if (segments.includes('..') || !normalized || !existsSync(asset) || !lstatSync(asset).isFile()) {
    throw new Error('Release bundle is missing referenced startup asset: ' + url);
  }
  // A zero-byte startup script or stylesheet exists on disk but can still
  // leave Capacitor's offline WebView blank. Reject it before replacing www.
  if (!readFileSync(asset).length) {
    throw new Error('Release bundle has empty referenced startup asset: ' + url);
  }
  // Catch JavaScript parse errors before replacing the last working offline bundle.
  if (['.js', '.mjs'].includes(extname(normalized).toLowerCase())) {
    const syntax = spawnSync(process.execPath, ['--check', asset], { encoding: 'utf8' });
    if (syntax.error || syntax.status !== 0) {
      throw new Error('Release bundle has invalid startup JavaScript: ' + url + '\\n' + (syntax.stderr || syntax.error?.message || 'syntax check failed'));
    }
  }
}

// Catch missing local media before shipping the offline iOS bundle. A missing
// sound or animation can otherwise fail silently in WKWebView.
for (const match of html.matchAll(/\b(?:src|poster)\s*=\s*["']([^"']+\.(?:mp3|wav|m4a|aac|ogg|mp4|webm)(?:[?#][^"']*)?)["']/gi)) {
  const raw = match[1];
  // Native offline media must be packaged locally. A remote audio or video
  // URL would otherwise pass this check and silently fail without a network.
  if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(raw)) {
    throw new Error('Release bundle has remote media dependency: ' + raw);
  }
  const url = raw.split(/[?#]/, 1)[0];
  let decoded;
  try { decoded = decodeURIComponent(url).replace(/^\/?/, ''); }
  catch { throw new Error('Release bundle has invalid media URL: ' + raw); }
  // Accept browser-relative media paths without allowing parent traversal.
  decoded = decoded.replace(/^(?:\.\/)+/, '');
  const segments = decoded.split('/');
  if (!decoded || decoded.includes('\\') || segments.some(part => part === '..' || part === '.') ||
      !allowedExtensions.has(extname(decoded).toLowerCase())) {
    throw new Error('Release bundle has unsafe media URL: ' + raw);
  }
  const asset = join(staging, decoded);
  if (!existsSync(asset) || !lstatSync(asset).isFile() || !readFileSync(asset).length) {
    throw new Error('Release bundle is missing local media asset: ' + raw);
  }
}

// All CSS asset references are validated below, including the forest theme.
// Use the same stylesheet-relative resolution for ./ paths across every CSS file.

// Validate all shipped stylesheets, not only adventure-ui.css. A missing font
// or image in a secondary theme can make an otherwise healthy WebView unreadable.
function validateBundledCss(directory) {
  for (const name of readdirSync(directory)) {
    const file = join(directory, name);
    const info = lstatSync(file);
    if (info.isDirectory()) {
      validateBundledCss(file);
      continue;
    }
    if (!info.isFile() || extname(name).toLowerCase() !== '.css') continue;
    // Ignore commented-out imports and URLs: they are not fetched by WKWebView.
    // Otherwise documentation examples can falsely fail an offline release build.
    const stylesheet = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    // CSS @import dependencies are startup assets too. A missing nested theme
    // stylesheet can silently leave the native WebView with unreadable text.
    for (const match of stylesheet.matchAll(/@import\s+(?:url\(\s*)?(?:["']([^"']+)["']|([^\s;)]+))\s*\)?/gi)) {
      const raw = (match[1] || match[2] || '').trim();
      if (!raw) continue;
      // Imported stylesheets are required to render the native UI. A remote
      // import can disappear offline and leave labels unreadable.
      if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(raw)) {
        throw new Error('Bundled CSS has remote import in ' + name + ': ' + raw);
      }
      const url = raw.split(/[?#]/, 1)[0];
      let decoded;
      try { decoded = decodeURIComponent(url); }
      catch { throw new Error('Bundled CSS has invalid import URL in ' + name + ': ' + raw); }
      // Browser-valid ./ imports resolve relative to the current stylesheet.
      // Keep rejecting ../ traversal and absolute paths.
      decoded = decoded.replace(/^(?:\.\/)+/, '');
      if (!decoded || decoded.startsWith('/') || decoded.includes('\\') ||
          decoded.split('/').some(part => part === '..' || part === '.')) {
        throw new Error('Bundled CSS has unsafe import URL in ' + name + ': ' + raw);
      }
      const imported = join(dirname(file), decoded);
      if (extname(imported).toLowerCase() !== '.css' || !existsSync(imported) ||
          !lstatSync(imported).isFile() || !readFileSync(imported).length) {
        throw new Error('Bundled CSS references missing local import in ' + name + ': ' + raw);
      }
    }
    // Fonts are required for readable labels. Do not ship a font-face whose
    // src silently depends on a CDN while the native WebView is offline.
    for (const fontFace of stylesheet.matchAll(/@font-face\s*\{([^}]*)\}/gi)) {
      const declarations = fontFace[1];
      for (const src of declarations.matchAll(/(?:^|;)\s*src\s*:\s*([^;]+)/gi)) {
        for (const url of src[1].matchAll(/url\(\s*(?:["']([^"']+)["']|([^\s)]+))\s*\)/gi)) {
          const value = (url[1] || url[2] || '').trim();
          if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(value) && !/^data:/i.test(value)) {
            throw new Error('Bundled CSS has remote font dependency in ' + name + ': ' + value);
          }
        }
      }
    }
    for (const match of stylesheet.matchAll(/url\(\s*(?:"([^"]+)"|'([^']+)'|([^\s)]+))\s*\)/gi)) {
      const raw = (match[1] || match[2] || match[3]).trim();
      if (!raw || raw.startsWith('#') || /^data:/i.test(raw)) continue;
      // A remote CSS image or font can disappear in offline WKWebView. Do not
      // silently accept it while validating every other bundled asset.
      if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(raw)) {
        throw new Error('Bundled CSS has remote asset dependency in ' + name + ': ' + raw);
      }
      const url = raw.split(/[?#]/, 1)[0];
      let decoded;
      try { decoded = decodeURIComponent(url); }
      catch { throw new Error('Bundled CSS has invalid asset URL in ' + name + ': ' + raw); }
      if (!decoded || decoded.startsWith('/') || decoded.includes('\\') ||
          decoded.split('/').includes('..')) {
        throw new Error('Bundled CSS has unsafe asset URL in ' + name + ': ' + raw);
      }
      // CSS url() is resolved relative to the stylesheet, not the asset folder root.
      const asset = join(dirname(file), decoded);
      if (!existsSync(asset) || !lstatSync(asset).isFile() || !readFileSync(asset).length) {
        throw new Error('Bundled CSS references missing local asset in ' + name + ': ' + raw);
      }
    }
  }
}
for (const folder of publicFolders) {
  const directory = join(staging, folder);
  if (existsSync(directory)) validateBundledCss(directory);
}

// Dynamically loaded scripts may not appear in index.html's src attributes.
// Parse every bundled JavaScript file so a broken lazy-loaded tab cannot ship
// as a seemingly healthy offline iOS build.
function validateBundledScripts(directory) {
  for (const name of readdirSync(directory)) {
    const file = join(directory, name);
    const info = lstatSync(file);
    if (info.isDirectory()) {
      validateBundledScripts(file);
      continue;
    }
    if (!info.isFile() || !['.js', '.mjs'].includes(extname(name).toLowerCase())) continue;
    if (!readFileSync(file).length) {
      throw new Error('Release bundle has empty JavaScript asset: ' + file.slice(staging.length + 1));
    }
    const syntax = spawnSync(process.execPath, ['--check', file], {
      encoding: 'utf8',
      maxBuffer: 1024 * 1024
    });
    if (syntax.error || syntax.status !== 0) {
      throw new Error('Release bundle has invalid JavaScript asset: ' +
        file.slice(staging.length + 1) + '\\n' +
        (syntax.stderr || syntax.error?.message || 'syntax check failed'));
    }
  }
}
validateBundledScripts(staging);

// Reject truncated HTML before it reaches an iOS WebView. A partially written
// entry point can pass basic <body>/<script> presence checks yet render blank.
if (!/<\/body\s*>/i.test(html) || !/<\/html\s*>/i.test(html)) {
  throw new Error('Release index.html is missing closing document tags');
}
const scriptOpenCount = [...html.matchAll(/<script\b[^>]*>/gi)].length;
const scriptCloseCount = [...html.matchAll(/<\/script\s*>/gi)].length;
if (scriptOpenCount !== scriptCloseCount) {
  throw new Error('Release index.html has unbalanced script tags: ' + scriptOpenCount + ' opened, ' + scriptCloseCount + ' closed');
}

// Validate inline startup scripts as well: MUSHIVERSE currently embeds much of
// its app code directly in index.html, so checking external .js alone is not enough.
let inlineScriptIndex = 0;
for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
  const attributes = match[1];
  const source = match[2];
  // Only executable JavaScript script types should be syntax-checked. HTML templates,
  // JSON data and custom script payloads are inert in WKWebView.
  const scriptType = attributes.match(/\btype\s*=\s*(?:["']([^"']+)["']|([^\s>]+))/i)?.[1] ||
    attributes.match(/\btype\s*=\s*(?:["']([^"']+)["']|([^\s>]+))/i)?.[2];
  if (!source.trim() || (scriptType && !/^(?:module|text\/javascript|application\/javascript|text\/ecmascript|application\/ecmascript)$/i.test(scriptType.trim()))) continue;
  inlineScriptIndex++;
  const identifier = attributes.match(/\bid\s*=\s*["']([^"']+)["']/i)?.[1] || 'inline #' + inlineScriptIndex;
  // Inline module scripts must be parsed as ESM; Node treats stdin as CommonJS
  // unless --input-type=module is supplied, rejecting valid import/export syntax.
  const isModule = /\btype\s*=\s*(?:["']module["']|module(?=\s|$))/i.test(attributes);
  const syntax = spawnSync(process.execPath, isModule ? ['--input-type=module', '--check'] : ['--check'], {
    input: source,
    encoding: 'utf8',
    maxBuffer: 1024 * 1024
  });
  if (syntax.error || syntax.status !== 0) {
    throw new Error('Release bundle has invalid inline startup JavaScript (' + identifier + '):\n' +
      (syntax.stderr || syntax.error?.message || 'syntax check failed'));
  }
}

// Only replace the previously usable offline bundle after all checks succeed.
if (existsSync(out)) {
  // A leftover backup is safe to replace only when a current www exists.
  rmSync(backup, { recursive: true, force: true });
  renameSync(out, backup);
}
try {
  renameSync(staging, out);
} catch (error) {
  if (existsSync(backup) && !existsSync(out)) renameSync(backup, out);
  throw error;
}
rmSync(backup, { recursive: true, force: true });
console.log('Web bundle generated at www/ — validate native startup and offline features before submission.');
