import test from 'node:test';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync, lstatSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { runInNewContext } from 'node:vm';
import { join, relative } from 'node:path';

test('release scripts parse', () => {
  for (const path of ['scripts/build-web.mjs', 'scripts/prepare-ios.mjs', 'scripts/apply-ios-icon.mjs', 'scripts/check-ios-release.mjs']) {
    const result = spawnSync(process.execPath, ['--check', path], { encoding: 'utf8' });
    assert.equal(result.status, 0, path + ': ' + result.stderr);
  }
});
test('Capacitor release identity stays fixed', () => {
  const config = JSON.parse(readFileSync('capacitor.config.json', 'utf8'));
  assert.equal(config.appId, 'com.rikuto.mushiverse');
  assert.equal(config.webDir, 'www');
  assert.equal(config.server?.url, undefined);
});
test('web bundle contains usable entry point', () => {
  assert.ok(existsSync(join('www', 'index.html')), 'Run npm run build:web first');
  const html = readFileSync(join('www', 'index.html'), 'utf8');
  assert.match(html, /<html\b/i);
  assert.match(html, /<body\b/i);
  assert.ok(html.length > 500, 'Web entry is unexpectedly small');
});
test('shared heading and web icons use the approved iOS icon', () => {
  const approved = 'assets/MUSHIVERSE-AppIcon-1024.png';
  // Owner-approved 2026-12-29 forest icon; protect the master as well as derivatives.
  assert.equal(createHash('sha256').update(readFileSync(approved)).digest('hex'), '675897a01f7f4422e1f0e06a64a6ddcd839912c8335caa49a02eb8eaed5ab4a2');
  const bundled = readFileSync(join('www', 'index.html'), 'utf8');
  const heading = bundled.match(/<header\b[^>]*>[\s\S]*?<\/header>/)?.[0];
  assert.ok(heading?.includes('<img src="assets/battle-icon-192.png"'), 'Shared heading uses a different logo');
  for (const relation of ['icon', 'apple-touch-icon']) {
    const link = bundled.match(new RegExp(`<link rel="${relation}"[^>]*>`))?.[0];
    assert.ok(link?.includes('href="assets/battle-icon-192.png"'), `Wrong asset for ${relation}`);
  }
  assert.match(bundled, /<link rel="manifest" href="app.webmanifest">/);
  const manifest = JSON.parse(readFileSync('www/app.webmanifest','utf8'));
  assert.equal(manifest.start_url,'./index.html');
  const expectedHashes = {
    192: 'd947a5c3555d951f5f380e990b09b35807d558c66021c6307fa2749beb3c47f1',
    512: 'c146868f01846b52dca2fe376dafbae9e7f1bd635514f3cd02adb1f33483aa43',
  };
  assert.deepEqual(manifest.icons.map(icon=>icon.sizes),['192x192','512x512']);
  for (const icon of manifest.icons) {
    const size=Number(icon.sizes.split('x')[0]);
    const bytes=readFileSync(join('www',icon.src));
    assert.equal(bytes.readUInt32BE(16),size);
    assert.equal(bytes.readUInt32BE(20),size);
    assert.equal(createHash('sha256').update(bytes).digest('hex'),expectedHashes[size]);
  }
  assert.deepEqual(readFileSync('www/assets/battle-icon-192.png'),
    readFileSync('ios/App/App/Assets.xcassets/Splash.imageset/MushiverseLaunch.png'));
  assert.deepEqual(
    readFileSync(join('www', approved)),
    readFileSync(join('ios', 'App', 'App', 'Assets.xcassets', 'AppIcon.appiconset', 'AppIcon-512@2x.png'))
  );
});
test('adventure theme ships in offline web bundle', () => {
  const html = readFileSync(join('www', 'index.html'), 'utf8');
  const css = join('www', 'css', 'adventure-ui.css');
  assert.match(html, /href="css\/adventure-ui\.css"/);
  assert.ok(existsSync(css), 'Adventure CSS missing from web bundle');
  const style = readFileSync(css, 'utf8');
  assert.match(style, /prefers-reduced-motion/);
  for (const section of ['home', 'post', 'collection', 'gacha', 'map', 'profile']) {
    assert.ok(html.includes(`id="${section}"`), 'Missing navigation section: ' + section);
  }
});
test('production bundle excludes development and private artifacts', () => {
  const root = 'www';
  assert.ok(existsSync(root), 'Run npm run build:web first');
  const walk = dir => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      const rel = relative(root, path);
      assert.ok(!name.startsWith('.'), 'Hidden file in bundle: ' + rel);
      assert.doesNotMatch(name, /(?:^|[._-])(secret|private|backup|credential|credentials)(?:[._-]|$)/i, rel);
      assert.doesNotMatch(name, /\.(?:map|pem|key|p12|p8|mobileprovision|bak|orig|log|md|ts|tsx)$/i, rel);
      if (statSync(path).isDirectory()) walk(path);
    }
  };
  walk(root);
});

test('mobile adventure controls remain readable and accessible', () => {
  const css = readFileSync(join('css', 'adventure-ui.css'), 'utf8');
  assert.match(css, /focus-visible/, 'Keyboard focus styling missing');
  assert.match(css, /min-height:44px/, 'Minimum adventure button tap target missing');
  assert.match(css, /prefers-reduced-motion:reduce/, 'Reduced motion support missing');
  assert.match(css, /max-width:380px/, 'Small-screen adaptation missing');
});

test('forest panels use explicit high-contrast text colors', () => {
  const css = readFileSync(join('css', 'adventure-ui.css'), 'utf8');
  assert.match(css, /--mv-surface:#102a22/, 'Forest surface token missing');
  assert.match(css, /--mv-text:#f3f8ef/, 'Light text token missing');
  assert.match(css, /#home #mv110FollowFeed\{background:linear-gradient/, 'Follow feed forest surface missing');
  assert.match(css, /#home #mv110FollowFeed h2\{color:#f5ffe8\}/, 'Follow feed title contrast missing');
  assert.match(css, /prefers-contrast:more/, 'High contrast mode missing');
});

test('all six app sections receive consistent legibility rules', () => {
  const css = readFileSync(join('css', 'adventure-ui.css'), 'utf8');
  assert.match(css, /font-size:16px/, 'Base font size must be readable');
  assert.match(css, /-webkit-text-size-adjust:100%/, 'iOS text scaling baseline missing');
  assert.match(css, /:is\(#home,#post,#collection,#gacha,#map,#profile\)/, 'Typography must cover all six sections');
  assert.match(css, /foregrounds are limited to known dark surfaces/, 'Contrast rules must not force white text onto light cards');
});

test('forest theme text contrast meets WCAG AA on known solid surfaces', () => {
  const css = readFileSync(join('css', 'adventure-ui.css'), 'utf8');
  const hex = token => {
    const match = css.match(new RegExp(token + ':(#[0-9a-fA-F]{6})'));
    assert.ok(match, 'Missing palette token: ' + token);
    return match[1];
  };
  const luminance = value => {
    const rgb = [1, 3, 5].map(i => parseInt(value.slice(i, i + 2), 16) / 255);
    const linear = rgb.map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
  };
  const contrast = (a, b) => {
    const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (light + 0.05) / (dark + 0.05);
  };
  const foreground = hex('--mv-text');
  for (const background of [hex('--mv-surface'), hex('--mv-surface-raised')]) {
    assert.ok(contrast(foreground, background) >= 4.5,
      'Forest text contrast must be at least 4.5:1 on ' + background);
  }
});

test('release bundle contains no symlinks or unsupported asset extensions', () => {
  const allowed = new Set(['.html','.js','.mjs','.css','.json','.svg','.png','.jpg','.jpeg','.webp','.gif','.ico','.woff','.woff2','.mp3','.wav','.m4a','.aac','.ogg','.mp4','.webm','.webmanifest']);
  const walk = dir => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      const info = lstatSync(path);
      assert.ok(!info.isSymbolicLink(), 'Symlink in release bundle: ' + path);
      if (info.isDirectory()) walk(path);
      else {
        assert.ok(info.isFile(), 'Non-file in release bundle: ' + path);
        const extension = name.slice(name.lastIndexOf('.')).toLowerCase();
        assert.ok(allowed.has(extension), 'Unsupported release asset: ' + path);
      }
    }
  };
  assert.ok(existsSync('www'), 'Run npm run build:web first');
  walk('www');
});

test('mobile forms retain readable placeholders and disabled states', () => {
  const css = readFileSync(join('css', 'adventure-ui.css'), 'utf8');
  assert.match(css, /:is\(input,textarea,select\)\{font-size:16px/, 'iPhone input font-size missing');
  assert.match(css, /:is\(input,textarea\)::placeholder\{opacity:1;color:#596b60\}/, 'Placeholder contrast missing');
  assert.match(css, /:disabled\{opacity:\.65;cursor:not-allowed\}/, 'Disabled action styling missing');
  assert.match(css, /forced-colors:active/, 'Forced-colors accessibility missing');
});

test('game-only home does not advertise retired field quests or unavailable rewards', () => {
  const html = readFileSync('index.html', 'utf8');
  assert.ok(/<body[^>]*data-game-mode="gacha-battle"/.test(html), 'Game-only mode missing');
  assert.ok(!/<script\b[^>]*(mv82-quests|mvKidPhotoScript|weekly-field-missions\.js|winter-field-event\.js)/.test(html), 'Retired field scripts still initialized');
  assert.ok(!/今日の撮影チャレンジ|採集クエスト β/.test(html), 'Retired quest UI remains');
  assert.ok(!/審査通過で100コイン（予定）|報酬機能は準備中/.test(html), 'Retired reward copy remains');
});

test('gacha machine presents an SSR preview without changing draw probabilities', () => {
  const html = readFileSync('index.html', 'utf8');
  assert.match(html, /id="mvGachaShowcaseStyle"/, 'Gacha showcase styling missing');
  assert.match(html, /mvGachaRarityHint/, 'SSR preview is missing');
  assert.match(html, /出現率 0\.1%/, 'SSR probability label missing');
  assert.match(html, /#mv101Machine\{max-width:360px/, 'Compact machine layout missing');
});

test('gacha reveal uses a metadata-bound tap-to-open sequence without rerolling rewards', () => {
  const html = readFileSync('index.html', 'utf8');
  const reveal=html.slice(html.indexOf('function showGachaReveal('),html.indexOf('function gachaCrankChoice('));
  assert.match(html, /id="mvGachaMultiStage"/, 'Multi-stage styles missing');
  assert.match(reveal, /森の共鳴.*星屑の召喚.*古代遺跡の覚醒.*月光の羽化/, 'Four presentation variants missing');
  assert.match(reveal,/function openIndividual\(index\)/);
  assert.match(reveal,/opening\|\|index!==opened\|\|index>=got\.length/, 'A duplicate or future capsule must not advance');
  assert.match(reveal,/cell\.addEventListener\('click',\(\)=>openIndividual\(i\)\)/);
  assert.match(reveal,/\},timeline\.duration\);/, 'Each tapped capsule uses the 07 duration table');
  assert.doesNotMatch(reveal,/setTimeout\(openIndividual|setInterval\(/, 'Automatic next result forbidden');
  assert.match(reveal,/clearTimeout\(effectTimer\)/, 'Animation timer cleanup missing');
 });

test('gacha presentation supports skip, reduced motion and transparent rewards', () => {
  const html = readFileSync('index.html', 'utf8');
  const reveal=html.slice(html.indexOf('function showGachaReveal('),html.indexOf('function gachaCrankChoice('));
  assert.match(reveal, /演出をスキップして結果を見る/, 'Skip control missing');
  assert.match(reveal, /抽選時に確定済み/, 'Fixed-result disclosure missing');
  assert.match(reveal,/if\(reduced\)beginIndividual\(\)/,'Reduced motion still awaits an individual tap');
  assert.match(reveal,/c\.orb\.dataset\.capsuleTone='neutral'/,'All unopened capsules are neutral');
  assert.match(reveal,/btn\.addEventListener\('click',\(\)=>revealed\?close\(\):reveal\(opened!==got\.length\)\)/,'One skip/result/back control');
  assert.match(reveal,/opened===got\.length\)\{btn\.textContent=gachaResultText\('individualDone'/);
  assert.match(html, /id="mvGachaReviewSafety"/, 'Accessibility styles missing');
  assert.doesNotMatch(reveal, /overlay\.addEventListener\('click',e=>\{if\(e\.target===overlay\)/, 'Accidental backdrop dismissal remains');
});

test('gacha avoids early rarity audio spoilers and cleans up replaced overlays', () => {
  const html = readFileSync('index.html', 'utf8');
  const start = html.indexOf('function showGachaReveal(');
  const end = html.indexOf('\nfunction start(){ensure();render();', start);
  assert.ok(start >= 0 && end > start, 'Gacha reveal implementation missing');
  const reveal = html.slice(start, end);
  assert.match(reveal, /window\.mvCloseGachaReveal=close/, 'Overlay cleanup hook missing');
  assert.match(reveal, /window\.mvCloseGachaReveal\(\)/, 'Prior reveal is not cleaned up');
  assert.match(reveal, /const reveal=\(skipped=false\)=>\{[^\n]*mushiverse:rarity-reveal/, 'Rarity signal must occur at reveal');
  assert.doesNotMatch(reveal.split('const reveal=(skipped=false)=>')[0], /dispatchEvent\(new CustomEvent\('mushiverse:rarity-reveal'/, 'Rarity leaked before reveal');
});

test('SSR/LR confirmation requires a tapped genuinely awarded fresh high rarity', () => {
  const html = readFileSync('index.html', 'utf8');
  const reveal=html.slice(html.indexOf('function showGachaReveal('),html.indexOf('function gachaCrankChoice('));
  assert.match(reveal, /class="mv88MachinePaint"/, 'Machine reveal missing');
  assert.match(reveal, /if\(confirmEffects&&!reduced&&!confirmedEffect&&!document\.hidden&&\['SSR','LR'\]\.includes\(card\.rarity\)\)/, 'Confirmation requires tap, settled rank, and motion permission');
  assert.match(reveal,/const card=got\[index\]/,'Use the actual settled receipt slot');
  const wallet=readFileSync('js/paid-gacha-wallet.js','utf8');
  assert.match(wallet,/mushiversePresentSettledGacha\?\.\(cards,\{confirmEffects:!retry&&receipt\.replayed===false\}\)/);
  assert.match(wallet,/card\.card_id===101&&Number\.isInteger\(card\.edition\)&&card\.edition>=1&&card\.edition<=3/,'Validate legendary edition before display');
  assert.match(wallet,/serials\.includes\(null\)\|\|new Set\(serials\)\.size!==serials\.length/,'Reject invalid or duplicate edition');
  assert.match(reveal,/item\.orb\.dataset\.capsuleTone=card\.rarity/,'Only the tapped shell receives the awarded color');
  assert.match(html, /prefers-reduced-motion:reduce/, 'Reduced-motion support missing');
});

test('gacha does not expose rarity via initial overlay CSS', () => {
  const html = readFileSync('index.html', 'utf8');
  const start = html.indexOf('function showGachaReveal(');
  const end = html.indexOf('\nfunction start(){ensure();render();', start);
  assert.ok(start >= 0 && end > start);
  const reveal = html.slice(start, end);
  assert.match(reveal, /overlay\.className='mv88Reveal';/, 'Initial reveal must be rarity-neutral');
  assert.match(reveal, /revealed=true;overlay\.classList\.add\('mv88-'\+top\)/, 'Initial overlay must not carry any result class');
  assert.match(html, /id="mvGachaSpoilerGuard"/, 'Spoiler protection CSS missing');
});

test('the tapped shell effect precedes card display and next opening always needs input', () => {
  const html = readFileSync('index.html', 'utf8');
  const reveal=html.slice(html.indexOf('function showGachaReveal('),html.indexOf('function gachaCrankChoice('));
  assert.match(reveal,/effectTimer=setTimeout\(\(\)=>\{[\s\S]*?\},timeline\.disclose\);/);
  assert.match(reveal,/timer=setTimeout\(\(\)=>\{[\s\S]*?\},timeline\.duration\);/);
  assert.match(reveal,/tenCapsules\[opened\]\.cell\.disabled=false/);
  assert.doesNotMatch(reveal,/setTimeout\(openIndividual|setInterval\(/);
});

test('startup recovery is non-destructive and supports all main tabs', () => {
  const html = readFileSync('index.html', 'utf8');
  assert.match(html, /id="mvStartupRecoveryScript"/);
  assert.match(html, /recoveryTimer=setTimeout\(function\(\)\{recoveryTimer=null;check\(\)\},12000\)/, 'Recovery timer fires after 12 seconds');
  assert.match(html, /DOMContentLoaded',armRecovery/, 'Recovery must arm without waiting for remote assets');
  assert.match(html, /clearTimeout\(recoveryTimer\)/, 'Successful startup must cancel recovery');
  assert.match(html, /window\.dispatchEvent\(new Event\('mushiverse:app-ready'\)\)/);
  assert.match(html, /window\.addEventListener\('mushiverse:app-ready'/);
  assert.doesNotMatch(html.slice(html.indexOf('id="mvStartupRecoveryScript"'), html.indexOf('</script>', html.indexOf('id="mvStartupRecoveryScript"'))), /if\(visible\)return/, 'Static markup must not conceal initialization failure');
  assert.match(html, /location\.reload\(\)/);
  const recovery = html.slice(html.indexOf('id="mvStartupRecoveryScript"'), html.indexOf('</script>', html.indexOf('id="mvStartupRecoveryScript"')));
  assert.doesNotMatch(recovery, /localStorage\.clear|indexedDB\.deleteDatabase|sessionStorage\.clear/, 'Recovery must not erase user data');
});


test('dark forest surfaces keep controls readable on iPhone', () => {
  const css = readFileSync(join('css', 'adventure-ui.css'), 'utf8');
  assert.match(css, /V16: dark forest treatment/, 'Dark surface accessibility pass missing');
  assert.match(css, /color-scheme:dark/, 'Dark surface native control theme missing');
  assert.match(css, /color-scheme:light;\s*background:#fff;\s*color:#172b21/, 'Form controls must not inherit white-on-white text');
  assert.match(css, /outline:3px solid #f3c76b/, 'Focused actions need a visible outline');
  assert.match(css, /@media\(prefers-contrast:more\)/, 'High contrast dark surface fallback missing');
});


test('web build validates HTML startup tags with word boundaries', () => {
  const build = readFileSync('scripts/build-web.mjs', 'utf8');
  const correctBody = '/' + '<body' + String.fromCharCode(92) + 'b/i';
  const correctScript = '/' + '<script' + String.fromCharCode(92) + 'b/i';
  assert.ok(build.includes(correctBody), 'Body tag check must use a regex word boundary');
  assert.ok(build.includes(correctScript), 'Script tag check must use a regex word boundary');
  assert.ok(!build.includes(correctBody.replace('b/i', String.fromCharCode(92) + 'b/i')), 'Body regex must not match a literal backslash');
  assert.ok(!build.includes(correctScript.replace('b/i', String.fromCharCode(92) + 'b/i')), 'Script regex must not match a literal backslash');
});

test('iOS release build rejects empty or incomplete adventure stylesheet', () => {
  const build = readFileSync('scripts/build-web.mjs', 'utf8');
  assert.match(build, /adventureCss\.trim\(\)/, 'Empty CSS must fail release build');
  assert.match(build, /adventureCss\.includes\('--mv-surface'\)/, 'Forest palette must be present');
  const css = readFileSync('css/adventure-ui.css', 'utf8');
  assert.ok(css.trim().length > 0);
  assert.ok(css.includes('--mv-surface'));
});


test('release preflight protects existing offline bundle on invalid source', () => {
  const build = readFileSync('scripts/build-web.mjs', 'utf8');
  const preflight = build.indexOf('// Preflight source assets before deleting');
  const stagingReset = build.indexOf('rmSync(staging, { recursive: true, force: true })');
  const swap = build.indexOf('renameSync(staging, out)');
  assert.ok(preflight >= 0 && stagingReset > preflight && swap > stagingReset,
    'Source validation must precede staging and validated staging must precede replacement');
  const checks = build.slice(preflight, stagingReset);
  for (const required of ["sourceHtml.includes('adventure-ui.css')", "sourceCss.trim()", "sourceCss.includes('--mv-surface')"]) {
    assert.ok(checks.includes(required), 'Source preflight missing: ' + required);
  }
  assert.ok(!build.includes('rmSync(out, { recursive: true, force: true })'),
    'Existing bundle must not be deleted before replacement');
});

test('source preflight recognizes valid HTML body and script tags', () => {
  const build = readFileSync('scripts/build-web.mjs', 'utf8');
  const preflight = build.slice(build.indexOf('// Preflight source assets'), build.indexOf('// Build into a fresh directory'));
  const slash = String.fromCharCode(92);
  for (const tag of ['body', 'script']) {
    const correct = '/<' + tag + slash + 'b/i.test(sourceHtml)';
    const incorrect = '/<' + tag + slash + slash + 'b/i.test(sourceHtml)';
    assert.ok(preflight.includes(correct), tag + ' must use regex word boundary');
    assert.ok(!preflight.includes(incorrect), tag + ' must not match literal backslash');
  }
});


test('web bundle uses validated staging and rollback before replacing www', () => {
  const build = readFileSync('scripts/build-web.mjs', 'utf8');
  assert.match(build, /const staging = join\(root, 'www-build-staging'\)/);
  assert.match(build, /const backup = join\(root, 'www-build-previous'\)/);
  assert.match(build, /renameSync\(staging, out\)/);
  assert.match(build, /renameSync\(backup, out\)/);
  assert.doesNotMatch(build, /rmSync\(out, \{ recursive: true, force: true \}\)/);
});

test('interrupted iOS bundle swap restores previous working app', () => {
  const build = readFileSync('scripts/build-web.mjs', 'utf8');
  const restore = "if (!existsSync(out) && existsSync(backup)) renameSync(backup, out)";
  assert.ok(build.includes(restore), 'Previous offline bundle must be restored before a new build');
  assert.ok(build.indexOf(restore) < build.indexOf('// Preflight source assets'),
    'Recovery must happen before source validation can throw');
  const swap = build.slice(build.indexOf('// Only replace the previously usable offline bundle'));
  assert.match(swap, /if \(existsSync\(out\)\)/, 'Backup must not be deleted without a current bundle');
  assert.match(swap, /renameSync\(backup, out\)/, 'Failed swap must roll back');
});

test('offline iOS bundle validates referenced local startup assets before swap', () => {
  const build = readFileSync('scripts/build-web.mjs', 'utf8');
  const validation = build.indexOf('// Validate local script and stylesheet URLs');
  const swap = build.indexOf('// Only replace the previously usable offline bundle');
  assert.ok(validation >= 0 && swap > validation, 'Dependency validation must precede bundle replacement');
  const section = build.slice(validation, swap);
  assert.match(section, /html\.matchAll/, 'Local HTML assets must be scanned');
  assert.match(section, /existsSync\(asset\)/, 'Staged asset existence must be checked');
  assert.match(section, /segments\.includes\('\.\.'\)/, 'Path traversal must not escape staged assets');
  assert.match(section, /missing referenced startup asset/, 'Missing assets must fail the build');
});

test('startup dependency scanner matches local JS/CSS URLs and ignores remote URLs', () => {
  const build = readFileSync('scripts/build-web.mjs', 'utf8');
  const line = build.split('\n').find(value => value.includes('html.matchAll('));
  assert.ok(line, 'Startup dependency scanner missing');
  const expression = line.match(/html\.matchAll\((\/.*\/gi)\)/);
  assert.ok(expression, 'Startup asset scanner must use a regex literal');
  const pattern = Function('return ' + expression[1])();
  const html = '<script src="js/app.js"></script><link href="css/theme.css?v=2"><script src="https://cdn.example.org/app.js"></script>';
  assert.deepEqual([...html.matchAll(pattern)].map(match => match[1]), [
    'js/app.js', 'css/theme.css?v=2', 'https://cdn.example.org/app.js'
  ]);
});


test('offline startup dependency validation rejects directories masquerading as JS or CSS files', () => {
  const build = readFileSync('scripts/build-web.mjs', 'utf8');
  const start = build.indexOf('// Validate local script and stylesheet URLs');
  const end = build.indexOf('// Only replace the previously usable offline bundle', start);
  assert.ok(start >= 0 && end > start);
  const validation = build.slice(start, end);
  assert.match(validation, /!lstatSync\(asset\)\.isFile\(\)/,
    'A directory with a .js or .css name must not pass startup dependency validation');
});


test('offline bundle refuses empty referenced startup scripts and stylesheets', () => {
  const build = readFileSync('scripts/build-web.mjs', 'utf8');
  const validation = build.slice(build.indexOf('// Validate local script and stylesheet URLs'), build.indexOf('// Only replace the previously usable offline bundle'));
  assert.match(validation, /!readFileSync\(asset\)\.length/, 'Empty startup JS/CSS must fail before bundle swap');
  assert.match(validation, /empty referenced startup asset/, 'Failure should identify the empty startup dependency');
});


test('gacha rarity emphasis stays readable and respects reduced motion', () => {
  const css = readFileSync('css/adventure-ui.css', 'utf8');
  assert.match(css, /V17: high-contrast/);
  assert.match(css, /data-rarity="SSR"/);
  assert.match(css, /@keyframes mvSsrGlow/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(css, /min-height:48px/);
  assert.match(css, /quest-card/);
});

test('iOS approved icon preflight rejects truncated PNG before native changes', () => {
  const script = readFileSync('scripts/prepare-ios.mjs', 'utf8');
  assert.match(script, /hasIend/);
  assert.match(script, /type === 'IEND'/);
  assert.match(script, /end === bytes.length/);
  assert.ok(script.indexOf('if (!validIcon || !hasIend)') < script.indexOf("run('npm', ['run', 'build:web'])"));
});


test('offline release rejects syntax errors in referenced startup JavaScript', () => {
  const build = readFileSync('scripts/build-web.mjs', 'utf8');
  const validation = build.slice(build.indexOf('// Validate local script and stylesheet URLs'), build.indexOf('// Only replace the previously usable offline bundle'));
  assert.match(validation, /spawnSync\(process\.execPath, \['--check', asset\]/);
  assert.match(validation, /invalid startup JavaScript/);
  assert.ok(validation.indexOf('invalid startup JavaScript') > validation.indexOf('empty referenced startup asset'));
});


test('offline startup asset scanner rejects malformed paths before replacing www', () => {
  const build = readFileSync('scripts/build-web.mjs', 'utf8');
  const validation = build.slice(build.indexOf('// Validate local script and stylesheet URLs'), build.indexOf('// Only replace the previously usable offline bundle'));
  assert.match(validation, /malformed startup asset URL/);
  assert.match(validation, /unsafe startup asset URL/);
  assert.match(validation, /segments\.includes\('\.'\)/);
});


test('native premium checkout never falls through to Stripe', () => {
  const html = readFileSync('index.html', 'utf8');
  const start = html.indexOf("async function startPremiumCheckout(productKey='premium_annual')");
  const end = html.indexOf('async function openBillingPortal()', start);
  assert.ok(start >= 0 && end > start, 'Premium checkout route missing');
  const checkout = html.slice(start, end);
  assert.match(checkout, /if\(NATIVE_SHELL\)/, 'Native purchase must have a dedicated branch');
  assert.match(checkout, /billing\.ios_iap_ready/, 'Native purchase must require server readiness');
  assert.match(checkout, /await requestNativePurchase\(productKey\)/, 'Native checkout must use Apple bridge');
  assert.ok(checkout.indexOf('await requestNativePurchase(productKey)') < checkout.indexOf('MONETIZATION.billingEnabled'),
    'Apple purchase must be routed before Stripe gating');
  assert.match(checkout, /await requestNativePurchase\(productKey\);\s*return;/,
    'Native checkout must not fall through to Stripe');
});


test('native subscription management never opens Stripe customer portal', () => {
  const html = readFileSync('index.html', 'utf8');
  const start = html.indexOf('async function openBillingPortal()');
  const end = html.indexOf('function premiumGateLabel(', start);
  assert.ok(start >= 0 && end > start);
  const portal = html.slice(start, end);
  assert.match(portal, /if\(NATIVE_SHELL\)/);
  assert.match(portal, /manageSubscriptions/);
  assert.match(portal, /https:\/\/apps\.apple\.com\/account\/subscriptions/);
  assert.match(portal, /Native subscription management failed/);
  assert.doesNotMatch(portal.slice(portal.indexOf('if(NATIVE_SHELL)'), portal.indexOf('MONETIZATION.billingEnabled')), /billing\.ios_iap_ready/, 'Cancellation must work when checkout is off');
  assert.ok(portal.indexOf('manageSubscriptions') < portal.indexOf('MONETIZATION.billingEnabled'));
  assert.match(portal, /return;\s*}\s*if\(!MONETIZATION\.billingEnabled\)/);
});

test('native purchases validate product keys and handle bridge exceptions', () => {
  const html = readFileSync('index.html', 'utf8');
  const start = html.indexOf("async function requestNativePurchase(plan='premium_monthly')");
  const end = html.indexOf('const MONETIZATION=', start);
  assert.ok(start >= 0 && end > start);
  const purchase = html.slice(start, end);
  assert.match(purchase, /premium_monthly/);
  assert.match(purchase, /premium_annual/);
  assert.match(purchase, /nativePurchaseBridgeAvailable\(\)/);
  assert.match(purchase, /catch\(error\)/);
  assert.match(purchase, /return false/);
});


test('Apple claim receipt never implies purchase verification or immediate rewards', () => {
  const html = readFileSync('index.html', 'utf8');
  assert.match(html, /購入申請を受け付けました。Appleの検証完了まで特典は付与されません/);
  assert.match(html, /検証完了まで特典は付与されません/);
  assert.doesNotMatch(html, /購入情報を安全に同期しました/);
});


test('Apple purchase claim endpoint preserves status and never grants entitlements', () => {
  const server = readFileSync('supabase/functions/submit-apple-purchase-claim/index.ts', 'utf8');
  assert.match(server, /existing\[0\]\.status/, 'Duplicate claims must preserve existing verification status');
  assert.match(server, /transaction_already_claimed/, 'Conflicting transaction owners must be rejected');
  assert.match(server, /\.insert\(\{/, 'Claims must be inserted without resetting existing records');
  assert.doesNotMatch(server, /\.upsert\(/, 'Client replay must not overwrite a verified claim');
  assert.doesNotMatch(server, /updateUserById|gacha_coin_wallets|gacha_coin_purchase_credits/,
    'Unverified claims must not grant paid privileges or coins');
});


test('coin store stays disabled until verified native crediting and spending exist', () => {
  const html = readFileSync('index.html', 'utf8');
  const start = html.indexOf('<script id="mv134-coin-store">');
  assert.ok(start >= 0, 'Coin store preview missing');
  const coinStore = html.slice(start, html.indexOf('</script>', start));
  assert.match(coinStore, /!nativeShop\(\)/, 'Only the native shop can be opened');
  const store = readFileSync('ios/App/App/MushiverseCoinStore.swift','utf8');
  assert.match(store, /static let purchasesEnabled = false/, 'Native release gate must be closed');
  assert.doesNotMatch(coinStore, /\.purchase\s*\(/, 'Web preview may only open the native viewer');
});


test('Apple claims accept only registered subscription product identifiers', () => {
  const source = readFileSync('supabase/functions/submit-apple-purchase-claim/index.ts', 'utf8');
  assert.match(source, /jp\.mushiverse\.premium\.monthly/);
  assert.match(source, /jp\.mushiverse\.premium\.annual/);
  assert.match(source, /premiumProducts\.has\(productId\)/, 'Subscription must match an exact product ID');
  assert.ok(!source.includes('if(!/^jp'), 'Open-ended product prefix is unsafe');
});

test('Apple claim UI only acknowledges pending server claims', () => {
  const html = readFileSync('index.html', 'utf8');
  const start = html.indexOf('/* MUSHIVERSE_V60_APPLE_IAP_SERVER_SYNC */');
  const end = html.indexOf('async function submitMany(', start);
  assert.ok(start >= 0 && end > start);
  assert.match(html.slice(start, end), /data\.status==='pending'/);
});


test('Apple purchase claim responses are non-cacheable', () => {
  const source = readFileSync('supabase/functions/submit-apple-purchase-claim/index.ts', 'utf8');
  assert.match(source, /"Cache-Control":"no-store"/);
  assert.match(source, /"X-Content-Type-Options":"nosniff"/);
});


test('subscription renewal claims cannot cross user accounts', () => {
  const source = readFileSync('supabase/functions/submit-apple-purchase-claim/index.ts', 'utf8');
  assert.match(source, /subscription_already_claimed/);
  assert.match(source, /original_transaction_id",originalTransactionId/);
  assert.match(source, /\.neq\("user_id",user\.id\)/);
  assert.match(source, /if\(foreignOwner\?\.length\)/);
  assert.match(source, /invalid_original_transaction_id/);
  assert.ok(source.indexOf('subscription_already_claimed') < source.indexOf('.insert({'),
    'Renewal ownership must be checked before inserting a claim');
});


test('Apple claim endpoint validates untrusted payload without truncation', () => {
  const source = readFileSync('supabase/functions/submit-apple-purchase-claim/index.ts', 'utf8');
  assert.match(source, /request_too_large/);
  assert.match(source, /invalid_json/);
  assert.match(source, /invalid_original_transaction_id/);
  assert.match(source, /unsupported_environment/);
  assert.match(source, /environment!==null&&environment!=="Sandbox"/);
  assert.match(source, /\\d\{6,30\}/);
  assert.doesNotMatch(source, /\.slice\(0,120\)/, 'Truncation can change transaction identity');
  assert.doesNotMatch(source, /\.slice\(0,160\)/, 'Truncation can change product identity');
});


test('Apple claim history is scoped to the signed-in user and read-only', () => {
  const html = readFileSync('index.html', 'utf8');
  const start = html.indexOf('/* MUSHIVERSE_V60_APPLE_IAP_SERVER_SYNC */');
  const end = html.indexOf('</script>', start);
  assert.ok(start >= 0 && end > start);
  const source = html.slice(start, end);
  assert.match(source, /mvAppleClaimStatus/);
  assert.match(source, /\.from\('apple_purchase_claims'\)/);
  assert.match(source, /\.eq\('user_id',uid\)/);
  assert.match(source, /\.limit\(5\)/);
  assert.match(source, /window\.user\?\.id!==uid/);
  assert.match(source, /target\.textContent=/);
  assert.match(source, /Apple検証待ち/);
  assert.doesNotMatch(source, /\.update\(|\.upsert\(|gacha_coin_wallets/,
    'History viewer must never mutate claims or wallets');
});


test('Apple purchase claims are rate-limited after idempotent replay checks', () => {
  const source = readFileSync('supabase/functions/submit-apple-purchase-claim/index.ts','utf8');
  const lookup=source.indexOf('.eq("transaction_id",transactionId)');
  const limit=source.indexOf('claim_rate_limited');
  const insert=source.indexOf('.insert({');
  assert.ok(lookup>=0&&limit>lookup&&insert>limit,
    'Rate limit must apply only to new claims, not duplicate retries');
  assert.match(source, /recentCount\?\?0\)\s*>=\s*30/);
  assert.match(source, /\.gte\("created_at",since\)/);
  assert.match(source, /claim_rate_limited"\},429/);
});


test('shop delegates product listings to StoreKit and exposes only the submitted SKU', () => {
  const html = readFileSync('index.html', 'utf8');
  const start = html.indexOf('<script id="mv134-coin-store">');
  const end = html.indexOf('</script>', start);
  assert.ok(start >= 0 && end > start);
  const entry = html.slice(start, end);
  assert.match(entry, /Appleの商品情報を見る/);
  assert.doesNotMatch(entry, /priceYen|mushiverse\.coins\.|プレミアム|冒険パス/);
  const native = readFileSync('ios/App/App/MushiverseCoinStore.swift', 'utf8');
  assert.match(native, /sandboxProductID = "mushiverse\.coins\.100"/);
  assert.match(native, /productIDs: Set<String> = Set\(productionCoinAmounts.keys\)/);
});

test('server accepts the new 500-coin product ID, not the retired 550-coin ID', () => {
  const source = readFileSync('supabase/functions/_shared/apple-coin-transaction-policy.mjs','utf8');
  for (const id of ['mushiverse.coins.100', 'mushiverse.coins.500', 'mushiverse.coins.1200'])
    assert.ok(source.includes("'" + id + "'"), id + ' must be in the allowlist');
  assert.doesNotMatch(source, /mushiverse\.coins\.550['"]/);
});


test('offline iOS build checks embedded JavaScript before replacing www', () => {
  const build = readFileSync('scripts/build-web.mjs', 'utf8');
  const validation = build.slice(build.indexOf('// Validate inline startup scripts'), build.indexOf('// Only replace the previously usable offline bundle'));
  assert.match(validation, /spawnSync\(process\.execPath,\s*isModule\s*\?\s*\['--input-type=module',\s*'--check'\]\s*:\s*\['--check'\]/);
  assert.match(validation, /input: source/);
  assert.match(validation, /invalid inline startup JavaScript/);
  assert.match(validation, /syntax\.status !== 0/);
});

test('all current embedded app scripts parse before release', () => {
  const html = readFileSync('index.html', 'utf8');
  let count = 0;
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    const attrs = match[1], source = match[2];
    if (!source.trim() || /\btype\s*=\s*["']?(?:application\/json|application\/ld\+json|importmap)\b/i.test(attrs)) continue;
    const label = attrs.match(/\bid\s*=\s*["']([^"']+)["']/i)?.[1] || 'anonymous inline script';
    assert.doesNotThrow(() => new Function(source), 'Script must parse: ' + label);
    count++;
  }
  assert.ok(count >= 30, 'Expected embedded app scripts to be scanned');
});


test('unverified Apple claims do not persist a spoofed StoreKit environment', () => {
  const source = readFileSync('supabase/functions/submit-apple-purchase-claim/index.ts', 'utf8');
  assert.match(source, /environment:null,/);
  assert.match(source, /trusted verification worker/);
  assert.match(source, /status:"pending"/);
  assert.doesNotMatch(source, /environment,\s*status:"pending"/);
});


for (const scenario of ['online', 'offline', 'missing library', 'render exception']) {
  test(`startup exposes basic UI during ${scenario}`, () => {
    const html = readFileSync('www/index.html', 'utf8');
    const source = html.match(/function init\(\)\{\n  authUI\(\);[\s\S]*?\n\}/)?.[0];
    assert.ok(source);
    const calls = [];
    runInNewContext(source + '\ninit()', {
      authUI: () => calls.push('auth UI'),
      render: () => {
        calls.push('render');
        if (scenario === 'render exception') throw new ReferenceError('optional renderer missing');
      },
      Event,
      ReferenceError,
      console: { error: () => calls.push('diagnostic') },
      db: scenario === 'missing library' ? undefined : {},
      window: { dispatchEvent: event => calls.push(event.type), addEventListener() {} },
      document: { addEventListener() {} },
      setInterval() {},
      toast: () => calls.push('toast'),
      syncStartupBackend: () => { if (scenario !== 'offline') calls.push('network'); }
    });
    assert.deepEqual(calls.slice(0, 3), ['auth UI', 'mushiverse:app-ready', 'render']);
    if (scenario === 'render exception') assert.ok(calls.includes('diagnostic'));
    if (scenario === 'missing library') assert.deepEqual(calls.slice(3), ['toast']);
    if (scenario === 'offline') assert.equal(calls.includes('network'), false);
  });
}

test('startup fetch aborts stalled requests at the network deadline', async () => {
  const html = readFileSync('www/index.html', 'utf8');
  const source = html.match(/async function backendFetch[^]*?\n\}/)?.[0];
  assert.ok(source);
  let deadline, cleared = false;
  const pending = runInNewContext(source + "\nbackendFetch('test')", {
    SUPABASE_URL:'https://test.invalid',
    AbortController,
    setTimeout(callback, delay) { assert.equal(delay, 12000); deadline = callback; return 1; },
    clearTimeout(id) { assert.equal(id, 1); cleared = true; },
    fetch(input, { signal }) {
      return new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('timed out'))));
    }
  });
  deadline();
  await assert.rejects(pending, /timed out/);
  assert.equal(cleared, true);
});

test('startup recovery stays dismissed after app-ready and pageshow', () => {
  const html = readFileSync('index.html', 'utf8');
  const start = html.indexOf('id="mvStartupRecoveryScript"');
  const end = html.indexOf('</script>', start);
  assert.ok(start >= 0 && end > start);
  const startup = html.slice(start, end);
  assert.match(startup, /booted=true/);
  assert.match(startup, /event\.persisted&&booted/);
  assert.doesNotMatch(startup, /pageshow',function\(\)\{booted=false/);
  assert.match(startup, /if\(booted\|\|!document\.body/);
});

test('Apple claims require the original transaction chain before pending insert', () => {
  const source = readFileSync('supabase/functions/submit-apple-purchase-claim/index.ts', 'utf8');
  const validation = source.indexOf('original_transaction_id_required');
  const insert = source.indexOf('.insert({');
  assert.ok(validation > 0 && validation < insert);
  assert.match(source, /if\(!originalTransactionId\)\s*return json\(\{error:"original_transaction_id_required"/);
  assert.match(source, /subscription_already_claimed/);
});


test('startup recovery arms on DOM readiness even when remote CDN blocks load', () => {
  const html = readFileSync('index.html','utf8');
  const start = html.indexOf('<script id="mvStartupRecoveryScript">');
  const end = html.indexOf('</script>', start);
  assert.ok(start >= 0 && end > start);
  const source = html.slice(start,end);
  assert.match(source, /DOMContentLoaded',armRecovery/);
  assert.match(source, /window\.addEventListener\('load',armRecovery/);
  assert.match(source, /recoveryTimer!==null/);
  assert.match(source, /clearTimeout\(recoveryTimer\)/);
  assert.match(source, /if\(booted\|\|recoveryTimer!==null\)return/);
});


test('Apple purchase replay cannot change the original transaction chain', () => {
  const source = readFileSync('supabase/functions/submit-apple-purchase-claim/index.ts', 'utf8');
  assert.match(source, /\.select\("id,user_id,product_id,original_transaction_id,status"\)/);
  assert.match(source, /row\.original_transaction_id!==originalTransactionId/);
  assert.match(source, /winner\[0\]\.original_transaction_id===originalTransactionId/);
  assert.match(source, /transaction_already_claimed/);
});


test('coin shop retains readable text and disabled purchase controls on dark cards', () => {
  const html = readFileSync('index.html', 'utf8');
  const start = html.indexOf('<style id="mv134-coin-store-style">');
  const end = html.indexOf('</style>', start);
  assert.ok(start >= 0 && end > start, 'Coin shop styles must exist');
  const css = html.slice(start, end);
  assert.match(css, /#mv134CoinStore\{background:linear-gradient/);
  assert.match(css, /color:#f4f9ef/);
  assert.match(css, /#mv134CoinStore \.mv134Pack strong\{color:#fff/);
  assert.match(css, /button:disabled\{opacity:1;background:#d2dcd0;color:#27382c/);
  assert.match(css, /min-height:44px/);
  assert.match(css, /@media\(max-width:380px\)/);
});


test('coin catalog migration stays private and sale-disabled until Apple IAP is verified', () => {
  const sql = readFileSync('supabase/migrations/20261112023700_apple_coin_pack_catalog_disabled.sql','utf8');
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /revoke all on public\.apple_coin_pack_catalog from anon, authenticated/i);
  assert.match(sql, /is_sale_enabled boolean not null default false check \(is_sale_enabled = false\)/);
  for (const [id, coins, yen] of [
    ['mushiverse.coins.100', 100, 160],
    ['mushiverse.coins.500', 500, 480],
    ['mushiverse.coins.1200', 1200, 980]
  ]) assert.ok(sql.includes("('" + id + "'," + coins + "," + yen + ",false)"));
  assert.doesNotMatch(sql, /mushiverse\.coins\.550/);
});


test('offline forest stylesheet assets are validated before replacing a working iOS bundle', () => {
  const build = readFileSync('scripts/build-web.mjs', 'utf8');
  const guard = build.slice(build.indexOf('function validateBundledCss'), build.indexOf('// Validate inline startup scripts'));
  assert.match(guard, /decodeURIComponent\(url\)/);
  assert.match(guard, /includes\('\.\.'\)/);
  assert.match(guard, /references missing local asset/);
  assert.match(guard, /validateBundledCss\(directory\)/);
  assert.ok(build.indexOf('validateBundledCss(directory)') < build.indexOf('// Only replace the previously usable offline bundle'));
});

test('iOS offline build rejects truncated HTML and unmatched script tags', () => {
  const build = readFileSync('scripts/build-web.mjs', 'utf8');
  const guard = build.slice(build.indexOf('// Reject truncated HTML'), build.indexOf('// Validate inline startup scripts'));
  assert.match(guard, /Release index\.html is missing closing document tags/);
  assert.match(guard, /Release index\.html has unbalanced script tags/);
  assert.match(guard, /scriptOpenCount !== scriptCloseCount/);
  assert.ok(build.indexOf('// Reject truncated HTML') < build.indexOf('// Only replace the previously usable offline bundle'));
});


test('Apple purchase claims cannot be accessed directly by app roles', () => {
  const sql = readFileSync('supabase/migrations/20261112043500_lock_down_apple_purchase_claims_direct_access.sql', 'utf8');
  assert.match(sql, /REVOKE ALL PRIVILEGES ON TABLE public\.apple_purchase_claims FROM anon, authenticated;/);
  assert.match(sql, /REVOKE ALL PRIVILEGES ON SEQUENCE public\.apple_purchase_claims_id_seq FROM anon, authenticated;/);
  const endpoint = readFileSync('supabase/functions/submit-apple-purchase-claim/index.ts', 'utf8');
  assert.match(endpoint, /auth\.getUser\(\)/);
  assert.match(endpoint, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(endpoint, /status:"pending"/);
});

test('release builder validates asset URLs in every shipped stylesheet', () => {
  const builder = readFileSync('scripts/build-web.mjs', 'utf8');
  assert.match(builder, /function validateBundledCss\(directory\)/);
  assert.match(builder, /validateBundledCss\(file\)/);
  assert.match(builder, /Bundled CSS references missing local asset/);
  assert.match(builder, /for \(const folder of publicFolders\)/);
});


test('nested CSS assets resolve relative to their stylesheet', () => {
  const build = readFileSync('scripts/build-web.mjs', 'utf8');
  assert.ok(build.includes("dirname } from 'node:path'"), 'dirname import required');
  assert.ok(build.includes('join(dirname(file), decoded)'), 'CSS URL must use stylesheet directory');
  assert.ok(!build.includes('join(directory, decoded)'), 'CSS URL must not use folder root');
});


test('offline iOS build checks nested local CSS imports', () => {
  const source = readFileSync('scripts/build-web.mjs', 'utf8');
  assert.match(source, /Bundled CSS references missing local import/);
  assert.match(source, /Bundled CSS has unsafe import URL/);
  assert.match(source, /join\(dirname\(file\), decoded\)/);
  const imports = /@import\s+(?:url\(\s*)?(?:["']([^"']+)["']|([^\s;)]+))\s*\)?/gi;
  for (const [css, expected] of [
    ['@import "theme.css";', 'theme.css'],
    ['@import url("nested/theme.css") screen;', 'nested/theme.css'],
    ['@import url(../outside.css);', '../outside.css']
  ]) {
    const match = [...css.matchAll(imports)][0];
    assert.equal(match?.[1] || match?.[2], expected);
  }
});


test('CSS import validator uses a working regex, not literal backslash escapes', () => {
  const builder = readFileSync('scripts/build-web.mjs', 'utf8');
  const line = builder.split('\n').find(line => line.includes('stylesheet.matchAll(/@import'));
  assert.ok(line, 'release builder must scan CSS @import');
  const literal = line.match(/matchAll\((\/@import.*\/gi)\)/)?.[1];
  assert.ok(literal, 'extract actual production CSS import regex');
  // Execute the actual regex literal from the release builder, not a test-only copy.
  const productionRegex = new Function('return ' + literal)();
  for (const [css, expected] of [
    ['@import "theme.css";', 'theme.css'],
    ['@import url("nested/theme.css") screen;', 'nested/theme.css'],
    ['@import url(../outside.css);', '../outside.css']
  ]) {
    const match = [...css.matchAll(productionRegex)][0];
    assert.equal(match?.[1] || match?.[2], expected);
  }
});


test('offline CSS validator ignores commented-out imports and assets', () => {
  const builder = readFileSync('scripts/build-web.mjs', 'utf8');
  assert.match(builder, /const stylesheet = readFileSync\(file, 'utf8'\)\.replace\(/);
  const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
  const css = '/* @import "missing.css"; url(missing.png) */\n@import "real.css";';
  const imports = /@import\s+(?:url\(\s*)?(?:["']([^"']+)["']|([^\s;)]+))\s*\)?/gi;
  const urls = /url\(\s*(?:"([^"]+)"|'([^']+)'|([^\s)]+))\s*\)/gi;
  assert.deepEqual([...strip(css).matchAll(imports)].map(m => m[1] || m[2]), ['real.css']);
  assert.equal([...strip(css).matchAll(urls)].length, 0);
});


test('forest CSS preflight ignores commented-out asset references', () => {
  const builder = readFileSync('scripts/build-web.mjs', 'utf8');
  assert.ok(builder.includes("readFileSync(file, 'utf8').replace(/\\/\\*[\\s\\S]*?\\*\\//g, '');"));
  const css = '/* url(missing-font.woff2) */\nbackground: url(real-image.png);';
  const active = css.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.equal(active.includes('missing-font.woff2'), false);
  assert.equal(active.includes('real-image.png'), true);
});

test('the iOS scene launches the bridge that registers the native coin shop', () => {
  const scene = readFileSync('ios/App/App/SceneDelegate.swift', 'utf8');
  const bridge = readFileSync('ios/App/App/MushiverseBridgeViewController.swift', 'utf8');
  assert.match(scene, /rootViewController = MushiverseBridgeViewController\(\)/);
  assert.match(bridge, /registerPluginInstance\(MushiverseCoinPlugin\(\)\)/);
});

test('password sign-in can finish after the general startup deadline', async () => {
  const html = readFileSync('www/index.html', 'utf8');
  const source = html.match(/async function backendFetch[^]*?\n\}/)[0];
  const origin = 'https://example.invalid';
  const delays = [];
  const request = runInNewContext(source + '\nbackendFetch', {
    SUPABASE_URL:origin, AbortController,
    setTimeout(_fn, delay) { delays.push(delay); return 1; },
    clearTimeout() {}, fetch:async () => 'ok'
  });
  assert.equal(await request(origin+'/auth/v1/token?grant_type=password'), 'ok');
  await request(origin+'/auth/v1/token?grant_type=refresh_token');
  await request(origin+'/rest/v1/records');
  assert.deepEqual(delays, [45000, 12000, 12000]);
});
