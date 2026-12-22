import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {catalog} from './instance.mjs';
import {read,save,Problem} from './store.mjs';
import {deliveredFile} from './handoff.mjs';

export function attachDocument(db,config,input){
  if(!config.modules.includes('knowledge'))throw new Problem(409,'项目资料模块已收起');
  const {id,expected,requestId,name,content}=input??{};
  if(typeof name!=='string'||!name.trim()||name.length>180||/[\\/\x00-\x1f]/.test(name))throw new Problem(400,'附件文件名无效');
  if(typeof content!=='string'||content.length>1398104||content.length%4!==0)throw new Problem(400,'附件应为有效的 Base64');
  const bytes=Buffer.from(content,'base64');
  if(bytes.toString('base64')!==content)throw new Problem(400,'附件编码无效');
  if(bytes.length>1048576)throw new Problem(413,'单份原始说明最大 1 MiB');
  const origin=read(db,id,expected);
  if(origin?.kind!=='knowledge')throw new Problem(409,'请先保存项目资料再附上原件');
  const hash=createHash('sha256').update(bytes).digest('hex');
  return save(db,catalog,{id,kind:'knowledge',expected,requestId,patch:{title:origin.title}},{attachment:{name,bytes,hash}});
}
export function exportMaterial(db,id,rev,path){
  if(!Number.isSafeInteger(rev)||rev<1||!path)throw new Problem(400,'请指定对象、修订和新的目标文件');
  const {bytes}=deliveredFile(db,[],{id,rev});
  writeFileSync(path,bytes,{flag:'wx'});return {id,rev,size:bytes.length,path};
}
