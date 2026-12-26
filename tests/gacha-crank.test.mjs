import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const crank = source.slice(source.indexOf('function gachaCrankChoice(){'), source.indexOf('\nfunction start(){ensure();render();'));
const wallet = readFileSync(new URL('../js/paid-gacha-wallet.js', import.meta.url), 'utf8');

function gesture(finishRoll = 0.5) {
  const listeners = new Map();
  const draws = [];
  const local = {hidden:false,disabled:false,click:()=>draws.push(1)};
  const localTen = {hidden:false,disabled:false,click:()=>draws.push(10)};
  const paidTen = {hidden:false,disabled:false,dataset:{drawSource:'shared'},click:()=>draws.push('unified-ten')};
  const cabinet = {dataset:{crankCount:'1'}};
  const unified = {hidden:false,disabled:false,dataset:{drawSource:'shared'},click:()=>draws.push('unified')};
  const view = {unified:false, modal:false};
  const window = {user:{id:'tester'}};
  const finishes = new Set();
  const machine = {classList: {
    remove(...names) { names.forEach(name => finishes.delete(name)); },
    add(name) { finishes.add(name); }
  }};
  const handle = {
    closest: selector => selector === '.mvWoodMachine' ? machine : null,
    getBoundingClientRect: () => ({left: 0, top: 0, width: 60, height: 60}),
    setPointerCapture() {},
    style: {setProperty() {}, removeProperty() {}},
    classList: {toggle() {}, remove() {}},
  };
  runInNewContext(crank + '\ninstallGachaCrank();', {
    window,
    document: {body:{classList:{contains:()=>view.unified}},addEventListener: (type, callback) => listeners.set(type, callback)},
    el: id => ({mv77Draw:local,mv77Ten:localTen,mvPaidCoinSingle:unified,mvPaidCoinTen:paidTen,mv101Machine:cabinet,mv88Reveal:view.modal})[id]??null,
    Math: Object.assign(Object.create(Math), { random: () => finishRoll }),
  });
  function send(type, degrees, radius = 26, pointerId = 1) {
    const angle = degrees * Math.PI / 180;
    listeners.get(type)({
      type, pointerId, button: 0, isPrimary: true,
      clientX: 30 + radius * Math.cos(angle),
      clientY: 30 + radius * Math.sin(angle),
      target: {closest: () => handle},
    });
  }
  return {send, draws, finishes, window, view, unified, local,localTen,paidTen,cabinet};
}

test('one continuous turn in either direction draws once on release', () => {
  for (const direction of [-1, 1]) {
    const {send, draws} = gesture();
    send('pointerdown', 170);
    for (const offset of [30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330, 360]) send('pointermove', 170 + direction * offset);
    assert.deepEqual(draws, []);
    send('pointerup', 170 + direction * 360);
    send('lostpointercapture', 170);
    assert.deepEqual(draws, [1]);
  }
});

test('taps, short turns, straight swipes, and cancelled turns never draw', () => {
  const {send, draws} = gesture();
  for (const angles of [[], [30, 60], [180]]) {
    send('pointerdown', 0);
    for (const angle of angles) send('pointermove', angle);
    send('pointerup', angles.at(-1) ?? 0);
  }
  send('pointerdown', 0);
  for (const angle of [40, 80, 120]) send('pointermove', angle);
  send('pointercancel', 120);
  send('pointerup', 120);
  assert.deepEqual(draws, []);
});


test('a half turn does not trigger a draw', () => {
  const {send, draws} = gesture();
  send('pointerdown', 0);
  for (const angle of [30,60,90,120,150,180]) send('pointermove',angle);
  send('pointerup',180);
  assert.deepEqual(draws, []);
});


test('near-complete turn tolerates touch rounding without allowing short turns', () => {
  for (const [end, expected] of [[359, [1]], [350, []]]) {
    const {send, draws} = gesture();
    send('pointerdown', 0);
    for (let angle = 30; angle < end; angle += 30) send('pointermove', angle);
    send('pointermove', end);
    send('pointerup', end);
    assert.deepEqual(draws, expected, 'rotation ' + end);
  }
});


test('rare cabinet finishes are cosmetic and never draw or spend coins on touch', () => {
  for (const [roll, finish] of [
    [0.001, 'mvCabinetPlatinum'],
    [0.005, 'mvCabinetObsidian'],
    [0.03, 'mvCabinetEmerald'],
    [0.5, null],
  ]) {
    const {send, draws, finishes} = gesture(roll);
    send('pointerdown', 0);
    assert.deepEqual([...finishes], finish ? [finish] : []);
    assert.deepEqual(draws, []);
    send('pointercancel', 0);
    assert.deepEqual(draws, []);
  }
});

test('the unified cabinet leaves its handle and instructions visible', () => {
  const hide = wallet.match(/body\.mvOneGacha #mv101Machine :is\(([^)]+)\)\{display:none!important\}/)[1];
  assert.ok(!hide.includes('.mvWoodHandle')&&!hide.includes('#mvWoodStatus'));
});

test('one full turn uses exactly the visible priced action, never a hidden fallback', () => {
  for (const scenario of ['shared','legacy','disabled','wallet-changed','account-changed','closed','mode-changed']) {
    const {send,draws,window,view,unified}=gesture();
    view.unified=true;
    if(scenario==='legacy')unified.dataset.drawSource='legacy';
    if(scenario==='disabled')unified.disabled=true;
    send('pointerdown',0);
    for(let angle=30;angle<360;angle+=30)send('pointermove',angle);
    if(scenario==='wallet-changed')unified.dataset.drawSource='legacy';
    if(scenario==='account-changed')window.user.id='different';
    if(scenario==='closed')view.modal=true;
    if(scenario==='mode-changed')view.unified=false;
    send('pointerup',360);
    send('lostpointercapture',360);
    assert.deepEqual(draws,['shared','legacy'].includes(scenario)?['unified']:[],scenario);
  }
});

test('a ten-selected handle turns the exact ten action once and refuses a count changed mid-turn',()=>{
 for(const scenario of ['legacy','shared','count-changed','source-changed','account-changed','disabled','cancel']){
  const {send,draws,cabinet,view,paidTen,window}=gesture();
  cabinet.dataset.crankCount='10';
  view.unified=scenario!=='legacy';
  if(scenario==='disabled')paidTen.disabled=true;
  send('pointerdown',0);
  for(let angle=30;angle<360;angle+=30)send('pointermove',angle);
  if(scenario==='count-changed')cabinet.dataset.crankCount='1';
  if(scenario==='source-changed')paidTen.dataset.drawSource='legacy';
  if(scenario==='account-changed')window.user.id='other';
  send(scenario==='cancel'?'pointercancel':'pointerup',360);
  send('lostpointercapture',360);
  assert.deepEqual(draws,scenario==='legacy'?[10]:scenario==='shared'?['unified-ten']:[],scenario);
 }
});
