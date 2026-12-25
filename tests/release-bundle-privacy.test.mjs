import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, extname } from 'node:path';

// npm run test:release builds www before running these tests.
// Only distributable assets belong inside the offline iOS WebView bundle.
test('release bundle contains no private files, source maps or symlinks', () => {
  assert.ok(existsSync('www/index.html'), 'Run npm run build:web first');
  assert.ok(!existsSync('www/battle-3d-prototype.html'),'experimental demo must remain out of the signed app');
  assert.ok(existsSync('www/js/battle-webgl-model.mjs'),'retained training page requires its local renderer');
  assert.ok(existsSync('www/js/solo-mythic-effects.mjs'),'LR-only stage visuals must be packaged offline');
  assert.ok(existsSync('www/js/solo-pilot-cuticle.mjs'),'formal pilot 3D material requires its distributable local pigment module');
  assert.ok(existsSync('www/js/solo-sculpt-pilots.mjs'),'authored pilot 3D assets must be packaged offline');
  assert.ok(existsSync('www/js/solo-sculpt-anatomy-detail.mjs'),'pilot closed geometry requires its local anatomical module');
  for(const file of ['solo-detail-kamui.mjs','solo-detail-volne.mjs','solo-sculpt-high-kamui.mjs','solo-sculpt-high-volne.mjs'])assert.ok(existsSync('www/js/'+file),'authored material must be packaged offline');
  const allowed = new Set(['.html','.js','.css','.json','.svg','.png','.jpg','.jpeg','.webp','.gif','.ico','.woff','.woff2','.mp3','.wav','.webmanifest']);
  const browserModules = new Set([
    'js/battle-v1-preview.mjs','js/battle-modes-adapter.mjs','js/battle-modes-engine.mjs','js/battle-insect-mesh.mjs','js/battle-webgl-model.mjs',
    'js/battle-rps-round.mjs','js/battle-sfx.mjs','js/battle-special-moves.mjs','js/battle-special-signatures.mjs','js/solo-battle.mjs','js/solo-3d-stage.mjs','js/solo-3d-motion.mjs','js/solo-3d-software.mjs','js/solo-mythic-effects.mjs','js/solo-insect-geometry.mjs','js/solo-model-palettes.mjs','js/solo-pilot-cuticle.mjs','js/solo-sculpt-pilots.mjs','js/solo-sculpt-anatomy-detail.mjs','js/solo-detail-kamui.mjs','js/solo-detail-volne.mjs','js/solo-sculpt-high-kamui.mjs','js/solo-sculpt-high-volne.mjs','js/solo-battle-track.mjs','js/solo-progress.mjs','js/solo-tutorial.mjs','js/story-home.mjs','js/story-mode.mjs'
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
