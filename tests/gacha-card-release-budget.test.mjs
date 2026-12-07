import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readdirSync, readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

const cardSets = [
  ['www/assets/cards/classic', 100, /\.webp$/u],
  ['www/assets/ai-insects', 100, /^AI-\d{3}\.webp$/u],
  ['www/assets/cards/original', 200, /\.webp$/u]
];
const MiB = 1024 * 1024;
const KiB = 1024;

function assertStaticCardWebP(bytes) {
  assert.ok(bytes.length >= 30, 'truncated still-image header');
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
  assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
  assert.equal(bytes.readUInt32LE(4) + 8, bytes.length, 'truncated or trailing RIFF data');
  // Keep the offline pack in its existing simple, single-frame VP8 format.
  assert.equal(bytes.toString('ascii', 12, 16), 'VP8 ', 'expected simple still VP8');
  const payloadSize = bytes.readUInt32LE(16);
  assert.ok(payloadSize >= 10, 'truncated VP8 payload');
  assert.equal(20 + payloadSize + (payloadSize % 2), bytes.length, 'invalid VP8 chunk extent');
  const frameTag = bytes.readUIntLE(20, 3);
  assert.equal(frameTag & 1, 0, 'expected a VP8 keyframe');
  assert.equal(bytes.readUIntBE(23, 3), 0x9d012a, 'invalid VP8 frame marker');
  assert.ok((frameTag >>> 5) <= payloadSize - 10, 'truncated VP8 first partition');
  const width = bytes.readUInt16LE(26) & 0x3fff;
  const height = bytes.readUInt16LE(28) & 0x3fff;
  assert.ok(width >= 360 && width <= 1024, 'unexpected width: ' + width);
  assert.ok(height >= 360 && height <= 1024, 'unexpected height: ' + height);
}

function requireUniqueArtwork(seen, bytes, path) {
  const digest=createHash('sha256').update(bytes).digest('hex');
  assert.ok(!seen.has(digest),path+' reuses the artwork from '+seen.get(digest));
  seen.set(digest,path);
}

test('offline 400-card WebPs stay structurally intact, static and within mobile budgets', () => {
  let totalBytes = 0;
  const artwork = new Map();
  for (const [directory, count, filename] of cardSets) {
    const files = readdirSync(directory).filter(name => filename.test(name));
    assert.equal(files.length, count, directory);
    for (const name of files) {
      const path = directory + '/' + name;
      const bytes = readFileSync(path);
      try {
        assertStaticCardWebP(bytes);
        requireUniqueArtwork(artwork,bytes,path);
        assert.ok(bytes.length <= 256 * KiB, 'single image exceeds 256 KiB');
      } catch (cause) {
        throw new Error(path + ': ' + cause.message, {cause});
      }
      totalBytes += bytes.length;
    }
  }
  assert.equal(artwork.size,400);
  assert.ok(totalBytes <= 32 * MiB, '400-card payload exceeds 32 MiB');
});

test('card artwork audit rejects broken or extended WebPs even with correct magic bytes', () => {
  const sample = readFileSync('www/assets/ai-insects/AI-001.webp');
  assert.throws(() => assertStaticCardWebP(sample.subarray(0, -1)), /RIFF data/);
  const badFrame = Buffer.from(sample);
  badFrame[23] = 0;
  assert.throws(() => assertStaticCardWebP(badFrame), /frame marker/);
  const extended = Buffer.from(sample);
  extended.write('VP8X', 12, 'ascii');
  assert.throws(() => assertStaticCardWebP(extended), /simple still VP8/);
});

test('the 400 canonical card names do not collide across typographic variants', () => {
  const window = {};
  const document = {currentScript: {}};
  const context = {window, document, URL};
  for (const series of ['classic', 'archived', 'original']) {
    const filename = 'gacha-' + series + '-cards.js';
    document.currentScript.src = 'capacitor://localhost/js/' + filename;
    runInNewContext(readFileSync('www/js/' + filename, 'utf8'), context, {filename});
  }
  const normalized = name => name.normalize('NFKC').toLocaleLowerCase('ja-JP')
    .replace(/[\s\p{P}\p{S}]/gu, '')
    .replace(/[ぁ-ゖ]/gu, character => String.fromCodePoint(character.codePointAt(0) + 96));
  const cards = [...window.mushiverseClassicCards, ...window.mushiverseArchivedCards,
    ...window.mushiverseOriginalCards];
  const names = new Map();
  for (const {id, name} of cards) {
    const key = normalized(name);
    assert.ok(key, id + ': empty normalized name');
    assert.ok(!names.has(key), id + ' (' + name + ') collides with ' + names.get(key));
    names.set(key, id);
  }
  assert.equal(names.size, 400);
});

test('an identical artwork reused across different set directories fails the release audit',()=>{
  const seen=new Map(), sample=readFileSync('www/assets/ai-insects/AI-001.webp');
  requireUniqueArtwork(seen,sample,'archived/AI-001.webp');
  assert.throws(()=>requireUniqueArtwork(seen,Buffer.from(sample),'original/original-199.webp'),
    /original-199\.webp reuses the artwork from archived\/AI-001\.webp/);
});
