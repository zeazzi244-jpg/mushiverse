import {spawnSync} from 'node:child_process';
import {lstatSync, mkdirSync, readFileSync, realpathSync} from 'node:fs';
import {basename, extname, isAbsolute, resolve, dirname, relative, sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const bundle = 'com.rikuto.mushiverse';
const version = '1.0.7';
const project = 'ios/App/App.xcodeproj';
export const plistFields = Object.freeze({
  CFBundleIdentifier: bundle, CFBundleShortVersionString: version
});

export function validateRequest({platform, root, archive, build, team}) {
  if (platform !== 'darwin') throw Error('Local signing needs a Mac with Xcode and an already provisioned device signing identity.');
  if (!/^[1-9][0-9]{3,8}$/u.test(build ?? '') || Number(build) <= 9041)
    throw Error('Supply an explicitly reserved build number greater than 9041; check that Apple has not already used it.');
  if (!/^[A-Z0-9]{10}$/u.test(team ?? '')) throw Error('Supply the existing Apple Team ID, not a credential.');
  if (!archive || !isAbsolute(archive) || extname(archive) !== '.xcarchive')
    throw Error('Supply a new absolute .xcarchive output path outside the checkout.');
  requireOutside(root,resolve(archive));
}

function requireOutside(root, archive) {
  const rel=relative(root,archive);
  if (!rel || (rel !== '..' && !rel.startsWith('..'+sep)))
    throw Error('Keep signed output outside the checkout.');
}

function entryExists(path) {
  try { lstatSync(path); return true; }
  catch(error) { if (error.code === 'ENOENT') return false; throw error; }
}

// Check the physical location before creating directories or invoking Xcode.
export function resolveArchiveOutput(root, archive) {
  const physicalRoot=realpathSync(root);
  let parent=dirname(resolve(archive));
  const tail=[basename(archive)];
  while (!entryExists(parent)) {
    const ancestor=dirname(parent);
    if (ancestor===parent) throw Error('Could not resolve the archive output directory.');
    tail.unshift(basename(parent));
    parent=ancestor;
  }
  const output=resolve(realpathSync(parent),...tail);
  requireOutside(physicalRoot,output);
  if (entryExists(output)) throw Error('Refusing to overwrite an existing archive.');
  return output;
}

export function validateMetadata(metadata, build) {
  const fields = {...plistFields, CFBundleVersion:build};
  for (const [key,wanted] of Object.entries(fields)) {
    if (String(metadata[key]) !== String(wanted)) throw Error('Archive contains the wrong '+key+'.');
  }
}

export function archiveArguments(archive, build, team) {
  return ['-project',project,'-scheme','App','-configuration','Release',
    '-destination','generic/platform=iOS','-archivePath',archive,
    'DEVELOPMENT_TEAM='+team,'CURRENT_PROJECT_VERSION='+build,
    'CODE_SIGN_STYLE=Automatic','CODE_SIGN_IDENTITY=Apple Development',
    '-disableAutomaticPackageResolution','archive'];
}

function run(bin, args, stdio = 'inherit') {
  const response = spawnSync(bin,args,{stdio,encoding:'utf8'});
  if (response.error) throw response.error;
  if (response.status !== 0) throw Error(bin+' failed. No upload or signing-service setup was attempted.');
  return response.stdout?.trim();
}

function main() {
  const root=fileURLToPath(new URL('..',import.meta.url));
  process.chdir(root);
  const [archive,build,...extra]=process.argv.slice(2);
  if (extra.length) throw Error('Usage: node scripts/archive-ios-1.0.7-local.mjs /absolute/path/Mushiverse.xcarchive RESERVED_BUILD');
  const team=process.env.APPLE_TEAM_ID;
  validateRequest({platform:process.platform,root,archive,build,team});
  const output=resolveArchiveOutput(root,archive);
  const config=JSON.parse(readFileSync('capacitor.config.json','utf8'));
  const source=readFileSync(project+'/project.pbxproj','utf8');
  if (config.appId !== bundle ||
      !/MARKETING_VERSION\s*=\s*1\.0\.7\s*;/u.test(source) ||
      !/PRODUCT_BUNDLE_IDENTIFIER\s*=\s*com\.rikuto\.mushiverse\s*;/u.test(source)) {
    throw Error('This is not the expected MUSHIVERSE 1.0.7 project.');
  }
  const identities=run('/usr/bin/security',['find-identity','-v','-p','codesigning'],'pipe');
  if (!/Apple Development:/u.test(identities))
    throw Error('No usable existing Apple Development identity was found in the local keychain.');
  run('npm',['run','ios:prepare']);
  mkdirSync(dirname(output),{recursive:true});
  if (resolveArchiveOutput(root,output) !== output) throw Error('Archive output changed during preparation.');
  run('/usr/bin/xcodebuild',archiveArguments(output,build,team));
  const app=resolve(output,'Products','Applications','App.app');
  const plist=resolve(app,'Info.plist');
  const data=Object.fromEntries([...Object.keys(plistFields),'CFBundleVersion'].map(key=>[
    key,run('/usr/libexec/PlistBuddy',['-c','Print :'+key,plist],'pipe')
  ]));
  validateMetadata(data,build);
  run('/usr/bin/codesign',['--verify','--deep','--strict',app]);
  process.stdout.write('Verified local signed MUSHIVERSE 1.0.7 archive. Nothing uploaded.\n');
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try { main(); }
  catch(error){process.stderr.write(error.message+'\n');process.exitCode=1;}
}
