import assert from 'node:assert/strict';
import test from 'node:test';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {archiveArguments, resolveArchiveOutput, validateMetadata, validateRequest} from '../scripts/archive-ios-1.0.7-local.mjs';

const valid={platform:'darwin',root:'/workspace/mushiverse',archive:'/private/tmp/Mushiverse.xcarchive',build:'9141',team:'A1B2C3D4E5'};
test('archive-only sign preparation rejects the wrong environment, output and older builds',()=>{
  assert.doesNotThrow(()=>validateRequest(valid));
  for(const change of [{platform:'linux'},{build:'9041'},{build:'1'},{team:'bad'},{archive:'export.xcarchive'},
    {archive:'/workspace/mushiverse/unsafe.xcarchive'}]){
    assert.throws(()=>validateRequest({...valid,...change}));
  }
  if(process.platform!=='darwin'){
    const result=spawnSync(process.execPath,['scripts/archive-ios-1.0.7-local.mjs'],{encoding:'utf8'});
    assert.equal(result.status,1);
    assert.match(result.stderr,/needs a Mac with Xcode/);
  }
});

test('existing-identity archive command has no upload, export, or provisioning update flags',()=>{
  const argumentsUsed=archiveArguments(valid.archive,valid.build,valid.team);
  assert.equal(argumentsUsed.at(-1),'archive');
  assert.ok(argumentsUsed.includes('CURRENT_PROJECT_VERSION=9141'));
  assert.ok(argumentsUsed.includes('-disableAutomaticPackageResolution'));
  assert.doesNotMatch(argumentsUsed.join(' '),/upload|exportArchive|allowProvisioningUpdates|authenticationKey/iu);
});

test('the signed archive must be the expected bundle, version and reserved build',()=>{
  const value={CFBundleIdentifier:'com.rikuto.mushiverse',CFBundleShortVersionString:'1.0.7',CFBundleVersion:'9141'};
  assert.doesNotThrow(()=>validateMetadata(value,'9141'));
  for(const [key,bad] of Object.entries({CFBundleIdentifier:'com.other.app',CFBundleShortVersionString:'1.0.6',CFBundleVersion:'1'})){
    assert.throws(()=>validateMetadata({...value,[key]:bad},'9141'),new RegExp(key));
  }
});

test('archive output cannot resolve into the checkout or overwrite an existing link',()=>{
  const tmp=mkdtempSync(join(tmpdir(),'mushiverse-archive-'));
  try {
    const root=join(tmp,'checkout');
    const outside=join(tmp,'archives');
    mkdirSync(root);
    mkdirSync(outside);
    const alias=join(tmp,'alias');
    symlinkSync(root,alias,'dir');
    assert.throws(()=>resolveArchiveOutput(root,join(alias,'new','test.xcarchive')),/outside the checkout/);
    const pending=join(outside,'dangling.xcarchive');
    symlinkSync(join(outside,'missing'),pending);
    assert.throws(()=>resolveArchiveOutput(root,pending),/Refusing to overwrite/);
    const safeAlias=join(tmp,'safe-alias');
    symlinkSync(outside,safeAlias,'dir');
    assert.equal(resolveArchiveOutput(root,join(safeAlias,'new','test.xcarchive')),
      join(realpathSync(outside),'new','test.xcarchive'));
  } finally {
    rmSync(tmp,{force:true,recursive:true});
  }
});
