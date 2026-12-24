import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {directModuleReferences,validateBundledModuleGraph} from '../scripts/validate-web-module-graph.mjs';
test('inline and transitive local ES imports must exist before offline build is accepted',()=>{
 const dir=mkdtempSync(join(tmpdir(),'mushi-modules-'));
 try{
  mkdirSync(join(dir,'js'));writeFileSync(join(dir,'training.html'),'<script type="module">import {start} from "./js/audio.mjs";import {model} from "./js/model.mjs";</script>');
  writeFileSync(join(dir,'js/audio.mjs'),'export const start=()=>{};');
  assert.throws(()=>validateBundledModuleGraph(dir),/missing local module dependency: training.html -> .\/js\/model.mjs/);
  writeFileSync(join(dir,'js/model.mjs'),'export {mesh} from "./mesh.mjs";');
  assert.throws(()=>validateBundledModuleGraph(dir),/model.mjs -> .\/mesh.mjs/);
  writeFileSync(join(dir,'js/mesh.mjs'),'export const mesh=1;');
  assert.doesNotThrow(()=>validateBundledModuleGraph(dir));
  writeFileSync(join(dir,'js/mesh.mjs'),'export const source=()=>import("https://example.invalid/model.mjs");');
  assert.throws(()=>validateBundledModuleGraph(dir),/nonlocal module dependency/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('extracts multiple semicolon-separated inline imports and literal dynamic imports',()=>{
 assert.deepEqual(directModuleReferences("import { a } from './a.mjs';import './b.mjs'; const c=()=>import('./c.mjs');"),['./a.mjs','./b.mjs','./c.mjs']);
});
test('retained battle page module graph is complete, experimental page remains excluded',()=>{
 assert.doesNotThrow(()=>validateBundledModuleGraph('www'));
});
