import {readFileSync,writeFileSync,existsSync,readdirSync,copyFileSync,mkdirSync,renameSync,lstatSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {checkImages,apiAt,validateExtensions,validateDependencies} from './extensions.mjs';
import {home,runtimeFiles,loadConfig,catalog} from './instance.mjs';
import {selected} from './start.mjs';
import {connect,Problem} from './store.mjs';

const digest=data=>createHash('sha256').update(data).digest('hex');
const fingerprint=(dir,name)=>digest(readFileSync(join(dir,name),'utf8').replaceAll('\r\n','\n'));
const oldCmd='@echo off\r\nnode "%~dp0runtime\\cli.mjs" serve "%~dp0.."\r\npause\r\n';
const previousLauncher='@echo off\r\nnode "%~dp0start.mjs" serve "%~dp0.."\r\npause\r\n';
export const launcher='@echo off\r\nnode "%~dp0start.mjs" serve "%~dp0.." --open\r\nset "WB_START_EXIT=%ERRORLEVEL%"\r\nif not "%WB_START_EXIT%"=="0" pause\r\nexit /b %WB_START_EXIT%\r\n';
export function manifest(dir,names=runtimeFiles){
  return Object.fromEntries([...names].sort().map(name=>[name,fingerprint(dir,name)]));
}
function atomic(file,text){const temp=file+'.'+randomUUID()+'.tmp';writeFileSync(temp,text,{flag:'wx'});renameSync(temp,file);}
function diff(dir,baseline){
  const files=readdirSync(dir,{withFileTypes:true});
  const names=new Set(files.map(f=>f.name));
  const modified=files.filter(f=>!f.isFile()||!Object.hasOwn(baseline,f.name)||fingerprint(dir,f.name)!==baseline[f.name]).map(f=>f.name);
  for(const f of Object.keys(baseline))if(!names.has(f))modified.push(f);
  return modified;
}
function template(){
  const files=manifest(home),key=digest(JSON.stringify(files));return {key,files};
}
function readBaseline(wb,dir,generation){
  if(generation!=='original'){
    const baseline=JSON.parse(readFileSync(join(wb,'releases',generation+'.json'),'utf8'));
    if(digest(JSON.stringify(baseline))!==generation)throw new Problem(409,'已安装版本清单损坏');
    return baseline;
  }
  const file=join(wb,'original-manifest.json');
  if(existsSync(file))return JSON.parse(readFileSync(file,'utf8'));
  const known=Object.values(JSON.parse(readFileSync(join(home,'legacy-releases.json'),'utf8')));
  return known.map(x=>[x,diff(dir,x).length]).sort((a,b)=>a[1]-b[1])[0][0];
}
export function releasePlan(root){
  const config=loadConfig(root),wb=join(root,'workbench'),{state,dir}=selected(root),candidate=template();
  const base=readBaseline(wb,dir,state.generation),conflicts=diff(dir,base);
  const start=join(wb,'start.mjs'),cmd=join(wb,'打开工作台.cmd');
  if(existsSync(start)&&!['b9439f849b3a6e63dfadb0e0db3ee0ea9afbff49efe87a0245fce94c4a73066b','c08e47cb755d34a3844439d512bd1e04d8fbcc42bbc976649947a5b1a44c51cf','21b9d20e6ecbbe3be2c4cf2b87899f59b8a85be73d60c374bbd4fffe81f375ec','887a4c9eb9d6a04867506a500fe3097e11e210f92041fe1c57006f5471617645','e8898fffe799655b7cc81b4874f2ef697ef85bbd2aba37a75b138b6c9a5ebba2','8bb510e466312d266e75cc8227c7862a24573faf8bf8a0fee361c1b678232df7',fingerprint(home,'start.mjs')].includes(fingerprint(wb,'start.mjs')))conflicts.push('start.mjs');
  if(!existsSync(cmd)||![launcher,previousLauncher,oldCmd].includes(readFileSync(cmd,'utf8')))conflicts.push('打开工作台.cmd');
  let extensionCheck=null;
  if(config.extensions){try{validateExtensions(config.extensions,apiAt(home),catalog);validateDependencies(config.modules,config.extensions);checkImages(root,config.extensions);extensionCheck={compatible:true,contract:config.extensions.contract,modules:config.extensions.modules.map(m=>m.id),themes:config.extensions.themes.map(t=>t.id)};}catch(e){extensionCheck={compatible:false,reason:e.message};conflicts.push('项目扩展：'+e.message);}}
  const changes=[...new Set([...Object.keys(base),...Object.keys(candidate.files)])].filter(n=>base[n]!==candidate.files[n]);
  return {projectId:config.projectId,schema:config.schema,generation:state.generation,revision:state.revision,previous:state.previous??null,target:candidate.key,changes,conflicts,extensionCheck};
}
function lock(root,action){
  const db=connect(root);try{db.exec('BEGIN IMMEDIATE');const result=action();db.exec('COMMIT');return result;}
  catch(e){try{db.exec('ROLLBACK');}catch{}throw e;}finally{db.close();}
}
export function upgrade(root,expected,target){
  return lock(root,()=>{
    const p=releasePlan(root),wb=join(root,'workbench');
    if(p.revision!==expected||target!==p.target)throw new Problem(409,'升级预览已过期');
    if(p.conflicts.length)throw new Problem(409,'请先核对本地文件：'+p.conflicts.join('、'));
    if(!p.changes.length)return p;
    const releases=join(wb,'releases');
    if(existsSync(releases)&&lstatSync(releases).isSymbolicLink())throw new Problem(409,'版本目录必须位于项目内');
    mkdirSync(releases,{recursive:true});
    const dest=join(releases,p.target),files=template().files;
    if(!existsSync(dest)){
      const temp=join(releases,'pending-'+randomUUID());mkdirSync(temp);
      for(const file of runtimeFiles)copyFileSync(join(home,file),join(temp,file));
      if(diff(temp,files).length)throw new Problem(409,'新版本复制校验失败');renameSync(temp,dest);
    }
    if(lstatSync(dest).isSymbolicLink()||diff(dest,files).length)throw new Problem(409,'候选版本有本地修改');
    atomic(dest+'.json',JSON.stringify(files));
    if(!existsSync(join(wb,'original-manifest.json')))atomic(join(wb,'original-manifest.json'),JSON.stringify(readBaseline(wb,join(wb,'runtime'),'original')));
    if(!existsSync(join(wb,'start.mjs'))||fingerprint(wb,'start.mjs')!==fingerprint(home,'start.mjs'))atomic(join(wb,'start.mjs'),readFileSync(join(home,'start.mjs')));
    if(readFileSync(join(wb,'打开工作台.cmd'),'utf8')!==launcher)atomic(join(wb,'打开工作台.cmd'),launcher);
    atomic(join(wb,'release.json'),JSON.stringify({revision:expected+1,generation:p.target,previous:p.generation}));
    return releasePlan(root);
  });
}
export function rollback(root,expected){
  return lock(root,()=>{
    const p=releasePlan(root),wb=join(root,'workbench');
    if(p.revision!==expected||!p.previous)throw new Problem(409,'没有对应版本的回退点');
    if(p.previous!=='original'&&!/^[0-9a-f]{64}$/.test(p.previous))throw new Problem(409,'回退目标无法识别');
    const dest=p.previous==='original'?join(wb,'runtime'):join(wb,'releases',p.previous);
    const config=loadConfig(root);
    if(config.extensions)validateExtensions(config.extensions,apiAt(dest),catalog);
    const conflicts=diff(dest,readBaseline(wb,dest,p.previous));
    if(conflicts.length)throw new Problem(409,'回退目标已经修改：'+conflicts.join('、'));
    const cmd=join(wb,'打开工作台.cmd');
    if(!existsSync(cmd)||![launcher,previousLauncher,oldCmd].includes(readFileSync(cmd,'utf8')))throw new Problem(409,'启动脚本存在项目修改，回退前请核对并保全');
    atomic(cmd,previousLauncher);
    atomic(join(wb,'release.json'),JSON.stringify({revision:expected+1,generation:p.previous,previous:p.generation}));
    return releasePlan(root);
  });
}
