import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const bgm=readFileSync(new URL('../js/cinematic-bgm.js',import.meta.url),'utf8');
test('cinematic soundtrack is loaded in app',()=>assert.match(html,/<script src="js\/cinematic-bgm\.js" defer><\/script>/));
test('gacha and battle have distinct original themes',()=>{assert.match(bgm,/gacha:\{tempo:92/);assert.match(bgm,/battle:\{tempo:138/);assert.match(bgm,/requested==='battle'/)});
test('soundtrack respects audio preferences and background',()=>{assert.match(bgm,/localStorage\.setItem\(KEY/);assert.match(bgm,/document\.hidden/);assert.match(bgm,/settings\.muted/);assert.match(bgm,/visibilitychange/);});
test('soundtrack requires gesture before audio context',()=>{assert.match(bgm,/function unlock\(/);assert.match(bgm,/pointerdown/);});

test('BGM controls hide outside gacha and battle',()=>{assert.match(bgm,/controls\.hidden=next==='none'/);assert.match(bgm,/#mvCinematicMusicControls\[hidden\]/);});
