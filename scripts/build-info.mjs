import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const SHA=/^[a-f0-9]{40}$/i;
export function commitIdentity(env=process.env,git=()=>execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim()){
 let head;try{head=git();}catch{}
 const result=[head,env.RENDER_GIT_COMMIT,env.GITHUB_SHA].find(v=>typeof v==='string'&&SHA.test(v));
 return result?.toLowerCase()??'unknown';
}
export async function assetInventory(dir,prefix=''){
 const files=[];
 for(const entry of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name,'en'))){
  const path=prefix+entry.name,full=join(dir,entry.name);
  if(entry.isDirectory())files.push(...await assetInventory(full,path+'/'));
  else if(entry.isFile()&&path!=='build-info.json'){
   const bytes=await readFile(full);files.push({path,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
  }else if(!entry.isFile())throw Error('Unsupported build entry: '+path);
 }return files;
}
export async function createManifest(dir,commit=commitIdentity()){
 if(commit!=='unknown'&&!SHA.test(commit))throw Error('Invalid commit');
 const files=await assetInventory(dir);
 if(!files.some(f=>f.path==='index.html'))throw Error('Build index missing');
 return {version:1,commit,files,totalBytes:files.reduce((n,f)=>n+f.bytes,0)};
}
export async function verifyManifest(dir,expectedCommit){
 const raw=await readFile(join(dir,'build-info.json'),'utf8'),manifest=JSON.parse(raw);
 if(manifest.version!==1||!SHA.test(manifest.commit)||manifest.commit!==expectedCommit)throw Error('Build commit mismatch');
 const actual=await createManifest(dir,manifest.commit);
 if(JSON.stringify(manifest)!==JSON.stringify(actual))throw Error('Build asset inventory mismatch');
 return {commit:manifest.commit,files:manifest.files.length,totalBytes:manifest.totalBytes};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const [action='write',dir='dist',expected=commitIdentity()]=process.argv.slice(2);
 if(action==='write'){const manifest=await createManifest(dir);await writeFile(join(dir,'build-info.json'),JSON.stringify(manifest));console.log('Kale build',manifest.commit,manifest.files.length,'files');}
 else if(action==='verify'){console.log('Verified game bundle',await verifyManifest(dir,expected));}
 else throw Error('Unsupported action');
}
