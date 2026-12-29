import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, extname } from 'node:path';

// npm run test:release builds www before running these tests.
// Only distributable assets belong inside the offline iOS WebView bundle.
test('release bundle contains no private files, source maps or symlinks', () => {
  assert.ok(existsSync('www/index.html'), 'Run npm run build:web first');
  assert.ok(!existsSync('www/battle-3d-prototype.html'),'experimental demo must remain out of the signed app');
  assert.ok(!existsSync('www/js/battle-webgl-model.mjs'),'archived renderer must not ship in approved 2D release');
  assert.ok(!existsSync('www/js/battle-insect-mesh.mjs'),'archived mesh geometry must not ship in approved 2D release');
  assert.ok(existsSync('www/js/battle-insect-species.mjs'),'formal battle still uses the same catalogue identity');
  assert.ok(existsSync('www/js/battle-special-signatures.mjs'),'formal battle runtime requires special signatures');
  assert.ok(existsSync('www/js/gacha-pachinko.mjs'),'settled capsule presentation requires its explicit offline module');
  assert.ok(existsSync('www/js/gacha-cinematic-cues.mjs'),'settled cinematic cue planner ships offline');
  assert.ok(existsSync('www/js/developer-tutorial-replay.mjs'),'authorized replay runtime ships offline');
  assert.ok(existsSync('www/js/home-announcements.mjs'),'official notice runtime ships offline');
  assert.ok(existsSync('www/js/home-announcement-data.mjs'),'approved notice source ships offline');
  assert.ok(existsSync('www/js/welcome-reward.mjs'),'welcome receipt UI ships as an explicit offline module');
  assert.ok(!existsSync('www/supabase/candidates/welcome_reward_100_off_v1.sql'),'server-only reward candidate must never ship');
  assert.ok(existsSync('www/js/alba-battle-ownership.mjs'),'historic LR proof lookup ships offline');
  const allowed = new Set(['.html','.js','.css','.json','.svg','.png','.jpg','.jpeg','.webp','.gif','.ico','.woff','.woff2','.mp3','.wav','.webmanifest']);
  const browserModules = new Set([
    'js/battle-v1-preview.mjs','js/battle-modes-adapter.mjs','js/battle-modes-engine.mjs','js/battle-insect-species.mjs',
    'js/battle-rps-round.mjs','js/battle-haptics.mjs','js/battle-sfx.mjs','js/battle-ko-narration.mjs','js/battle-special-moves.mjs','js/battle-special-signatures.mjs','js/solo-battle.mjs','js/solo-progress.mjs','js/solo-tutorial.mjs','js/first-partner-tutorial.mjs','js/developer-tutorial-replay.mjs','js/story-home.mjs','js/story-mode.mjs','js/gacha-pachinko.mjs','js/gacha-cinematic-cues.mjs','js/gacha-cinema-v2.mjs','js/welcome-reward.mjs','js/home-announcements.mjs','js/home-announcement-data.mjs','js/alba-battle-ownership.mjs'
  ]);
  const privateName = /(?:^|[._-])(secret|private|backup|credential|credentials)(?:[._-]|$)/i;
  let scanned = 0;
  const walk = dir => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      const stat = lstatSync(path);
      const rel = relative('www', path).replaceAll('\\','/');
      assert.ok(!stat.isSymbolicLink(), 'Symlink packaged: ' + rel);
      assert.ok(!name.startsWith('.') && !privateName.test(name), 'Private path packaged: ' + rel);
      assert.ok(!['node_modules','ios','android','scripts','tests','.github'].includes(name), 'Developer folder packaged: ' + rel);
      if (stat.isDirectory()) { walk(path); continue; }
      assert.ok(stat.isFile(), 'Unexpected file type: ' + rel);
      assert.ok(allowed.has(extname(name).toLowerCase()) || browserModules.has(rel), 'Unexpected extension: ' + rel);
      assert.ok(!/\.(?:map|pem|key|p8|p12|mobileprovision|bak|orig|log)$/i.test(name), 'Sensitive file packaged: ' + rel);
      scanned++;
    }
  };
  walk('www');
  assert.ok(scanned >= 2, 'Offline bundle unexpectedly empty');
});

test('offline app entry has accessible document metadata', () => {
  const html = readFileSync('www/index.html','utf8');
  assert.match(html, /<html\b[^>]*\blang\s*=\s*["'][^"']+["']/i, 'Document language missing');
  assert.match(html, /<meta\b[^>]*\bname\s*=\s*["']viewport["']/i, 'Mobile viewport missing');
  assert.match(html, /<title\b[^>]*>\s*[^<\s]/i, 'Accessible document title missing');
});
