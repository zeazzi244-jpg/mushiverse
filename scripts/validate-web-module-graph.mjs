import {existsSync,lstatSync,readFileSync,readdirSync} from 'node:fs';
import {dirname,extname,relative,resolve,sep} from 'node:path';

// Inspect local, literal module imports in the shipped HTML and JavaScript.
// The build must never successfully package a missing static dependency,
// because WKWebView then silently skips the entire module evaluation.
export function directModuleReferences(source){
 const specs=new Set();
 const staticImport=/(?:^|[;\n])\s*(?:import\s*(?:[^;\n]*?\bfrom\s*)?|export\s+[^;\n]*?\bfrom\s*)["']([^"']+)["']/g;
 const dynamicImport=/\bimport\s*\(\s*["']([^"']+)["']\s*\)/g;
 for(const pattern of [staticImport,dynamicImport])for(const m of source.matchAll(pattern))specs.add(m[1]);
 return [...specs];
}
export function validateBundledModuleGraph(root){
 root=resolve(root);
 const modulePaths=[];
 function walk(folder){
  for(const name of readdirSync(folder)){
   const file=resolve(folder,name),stat=lstatSync(file);
   if(stat.isSymbolicLink())continue;
   if(stat.isDirectory())walk(file);
   else if(['.html','.js','.mjs'].includes(extname(name).toLowerCase()))modulePaths.push(file);
  }
 }
 walk(root);
 for(const file of modulePaths){
  const ext=extname(file).toLowerCase(),source=readFileSync(file,'utf8');
  const scripts=ext==='.html'?[...source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi)].map(m=>m[1]):[source];
  for(const script of scripts)for(const spec of directModuleReferences(script)){
   // Bare and remote module specifiers cannot resolve in an offline bundle.
   if(!/^\.{1,2}\//.test(spec)||spec.includes('\\'))throw new Error('Release bundle has nonlocal module dependency: '+relative(root,file)+' -> '+spec);
   let clean;
   try{clean=decodeURIComponent(spec.split(/[?#]/,1)[0]);}catch{throw new Error('Release bundle has invalid module dependency: '+spec);}
   if(clean.includes('\\'))throw new Error('Release bundle has unsafe module dependency: '+spec);
   const target=resolve(dirname(file),clean),rel=relative(root,target);
   if(rel==='..'||rel.startsWith('..'+sep)||!rel||!existsSync(target)||!lstatSync(target).isFile()||!lstatSync(target).size){
    throw new Error('Release bundle is missing local module dependency: '+relative(root,file)+' -> '+spec);
   }
  }
 }
}
