import {realpathSync,statSync} from 'node:fs';
import {isAbsolute,join} from 'node:path';
import {spawn} from 'node:child_process';
import {loadConfig} from './instance.mjs';
import {Problem} from './store.mjs';

export function registeredDirectory(source,{platform=process.platform}={}){
 if(!source||typeof source.id!=='string'||typeof source.path!=='string'||!isAbsolute(source.path))throw new Problem(404,'请从当前登记的来源定位原目录');
 let path;try{path=realpathSync(source.path);if(!statSync(path).isDirectory())throw Error('not directory');}catch{throw new Problem(404,'原目录当前不可用，请核对原来源位置');}
 if(path!==source.path)throw new Problem(409,'原目录位置已变化，请重新核对来源登记');
 if(!source.adapter&&loadConfig(path).projectId!==source.id)throw new Problem(409,'原项目身份已变化，未打开目录');
 return {sourceId:source.id,title:source.title,path,openSupported:platform==='win32'};
}

// Callers resolve the source from the current registry. Client-supplied paths are
// never accepted; opening a local directory is separate from business writes.
export function directoryOpener({platform=process.platform,launch=spawn}={}){
 return async source=>{
  const info=registeredDirectory(source,{platform});
  if(!info.openSupported)throw new Problem(501,'当前宿主未提供目录打开器，可用workspace-directory读取原目录');
  await new Promise((resolve,reject)=>{
   const executable=join(process.env.SystemRoot??'C:\\Windows','explorer.exe');
   let child;try{child=launch(executable,[info.path],{shell:false,windowsHide:false,detached:true,stdio:'ignore'});}catch{reject(new Problem(502,'未能请求资源管理器，请核对本机环境'));return;}
   if(!child||typeof child.once!=='function'){reject(new Problem(502,'目录打开器没有返回有效回执'));return;}
   child.once('error',()=>reject(new Problem(502,'未能请求资源管理器，请核对本机环境')));
   child.once('spawn',()=>{child.unref?.();resolve();});
  });
  return {...info,status:'requested',effect:'local_directory_open',opener:'windows-explorer',businessWrites:0};
 };
}
