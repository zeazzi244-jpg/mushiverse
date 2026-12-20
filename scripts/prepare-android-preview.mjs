import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

function edit(file, transform) {
  writeFileSync(file, transform(readFileSync(file, 'utf8')));
}
function replaceOnce(source, marker, replacement) {
  if (source.split(marker).length !== 2) throw Error('Android preview source changed: '+marker);
  return source.replace(marker, () => replacement);
}
const run = (...args) => execFileSync(process.execPath,args,{stdio:'inherit'});
run('scripts/build-web.mjs');
const cap = 'node_modules/@capacitor/cli/bin/capacitor';
if (!existsSync('android/app/build.gradle')) run(cap,'add','android');
else run(cap,'sync','android');

const app = 'android/app';
const main = app+'/src/main';
const publicDir = main+'/assets/public';
const shellId = 'com.rikuto.mushiverse.androidpreview';
const previewName = 'MUSHIVERSE 試作';
for (const file of readdirSync(publicDir)) {
  if (file.endsWith('.html') && file!=='index.html') rmSync(publicDir+'/'+file);
}
rmSync(publicDir+'/assets/vendor/supabase',{recursive:true,force:true});
const offlinePolicy = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob: data:; connect-src 'none'; frame-src 'none'; worker-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'";
const head = `<meta http-equiv="Content-Security-Policy" content="${offlinePolicy}">
<style>
#authArea,#mvStartSignIn,#mvPostSignIn,.mvShopPlus,#mvPaidCoinPanel,#mv134CoinStore{display:none!important}
.mvAndroidPreview{box-sizing:border-box;margin:0;padding:8px 12px;background:#173b2e;color:#fff4d4;font:600 13px/1.4 system-ui;text-align:center}
</style>
<script>
try{
  const key='mushiverse-v77-game:guest';
  if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify({coins:150,cards:[]}));
}catch{}
document.addEventListener('click',event=>{
  const link=event.target.closest?.('a[href]');
  if(!link)return;
  const url=new URL(link.href,location.href);
  if(url.origin!==location.origin || !['/','/index.html'].includes(url.pathname))event.preventDefault();
},true);
</script>`;
edit(publicDir+'/index.html',html=>{
  html=replaceOnce(html,'<meta charset="UTF-8">','<meta charset="UTF-8">\n'+head);
  html=replaceOnce(html,'<script src="assets/vendor/supabase/supabase.js"></script>','');
  html=replaceOnce(html,'function init(){\n  authUI();','function init(){\n  applyStartupUser(null);');
  html=replaceOnce(html,"if(!db){toast('通信機能を読み込めませんでした。再読み込みすると再試行できます。');return}","if(!db)return;");
  return replaceOnce(html,'<main class="content">','<main class="content"><p class="mvAndroidPreview">Android 試作版 · オフライン専用（テストコイン・課金なし）</p>');
});

edit(app+'/build.gradle',s=>{
  if (!s.includes(`applicationId "${shellId}"`)) {
    s=replaceOnce(s,'applicationId "com.rikuto.mushiverse"',`applicationId "${shellId}"`);
  }
  if(!s.includes('beforeVariants'))s+="\nandroidComponents {\n    beforeVariants(selector().withBuildType('release')) { it.enable = false }\n}\n";
  return s;
});
edit(main+'/AndroidManifest.xml',s=>{
  if (!s.includes('xmlns:tools='))s=replaceOnce(s,'<manifest xmlns:android="http://schemas.android.com/apk/res/android">','<manifest xmlns:android="http://schemas.android.com/apk/res/android" xmlns:tools="http://schemas.android.com/tools">');
  return s.replace('android:allowBackup="true"','android:allowBackup="false"')
    .replaceAll('@mipmap/ic_launcher_round','@drawable/mushiverse_preview_icon')
    .replaceAll('@mipmap/ic_launcher','@drawable/mushiverse_preview_icon')
    .replace('<uses-permission android:name="android.permission.INTERNET" />','<uses-permission android:name="android.permission.INTERNET" tools:node="remove" />');
});
edit(main+'/res/values/strings.xml',s=>s.replaceAll('>MUSHIVERSE<',`>${previewName}<`).replaceAll('>com.rikuto.mushiverse<',`>${shellId}<`));
mkdirSync(main+'/res/drawable-nodpi',{recursive:true});
cpSync('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png',main+'/res/drawable-nodpi/mushiverse_preview_icon.png');

const configPath=main+'/assets/capacitor.config.json';
edit(configPath,s=>{
  const config=JSON.parse(s);
  if(config.server?.url || config.server?.allowNavigation?.length)throw Error('Remote server disallowed');
  return JSON.stringify({...config,appId:shellId,appName:previewName},null,2)+'\n';
});
console.log('Prepared the isolated, offline Android preview. Run android/gradlew assembleDebug in android/.');
