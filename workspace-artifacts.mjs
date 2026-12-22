import {createHash} from 'node:crypto';
import {read,save,Problem} from './store.mjs';
import {catalog} from './instance.mjs';
import {projectCatalog,moduleCanWrite} from './extensions.mjs';
import {deliveredFile} from './handoff.mjs';

export const artifactLimit=16*1024*1024;
export function attachArtifact(db,config,input){
  const {id,kind,expected,requestId,title,name,content}=input??{};
  if(typeof id!=='string'||!id.trim()||id.length>180||!Number.isSafeInteger(expected)||expected<0||typeof requestId!=='string'||!requestId.trim()||requestId.length>180)throw new Problem(400,'原件需要事项身份、修订和请求标识');
  if(!['assets','builds','installs'].includes(kind)||!config.modules.includes(kind)||!moduleCanWrite(config,kind))throw new Problem(409,'原件所属模块未启用或不可写');
  if(typeof name!=='string'||!name.trim()||name.length>180||/[\\/\x00-\x1f]/.test(name))throw new Problem(400,'原件文件名无效');
  if(typeof content!=='string'||content.length%4!==0)throw new Problem(400,'原件编码无效');
  if(content.length>Math.ceil(artifactLimit/3)*4)throw new Problem(413,'单份原件最大16 MiB');
  const bytes=Buffer.from(content,'base64');
  if(!bytes.length||bytes.toString('base64')!==content||bytes.length>artifactLimit)throw new Problem(400,'原件编码或大小无效');
  const before=read(db,id,expected);
  if(before&&before.kind!==kind)throw new Problem(409,'原件所属事项类型不一致');
  const value=before?.title??title??name;
  if(typeof value!=='string'||!value.trim()||value.length>(before?30000:500))throw new Problem(400,'请填写原件名称，最多500字');
  return save(db,projectCatalog(catalog,config),{id,kind,expected,requestId,patch:{title:value}}, {attachment:{name,bytes,hash:createHash('sha256').update(bytes).digest('hex')}});
}
export function artifactHistory(db,id){
  const current=read(db,id);if(!current)throw new Problem(404,'原事项不可用');
  const rows=db.prepare('SELECT rev FROM history WHERE id=? ORDER BY rev DESC LIMIT 100').all(id).map(row=>read(db,id,row.rev)).filter(row=>row.artifact);
  return {current:current.rev,rows};
}
export function artifactMedia(db,id,rev){
  const file=deliveredFile(db,[],{id,rev});
  if(file.bytes.length>artifactLimit)throw new Problem(413,'该原图超过当前预览范围，请下载查阅');
  const bytes=Buffer.from(file.bytes),type=bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a'?'image/png':bytes[0]===255&&bytes[1]===216?'image/jpeg':bytes.subarray(0,3).toString()==='GIF'?'image/gif':bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP'?'image/webp':null;
  if(!type)throw new Problem(415,'当前仅内嵌PNG、JPEG、GIF或WebP；原文件仍可下载');
  return {...file,type};
}
export function reviewArtifacts(db,config,input){
  if(!config.modules.includes('reviews')||!moduleCanWrite(config,'reviews'))throw new Problem(409,'请先启用原项目审阅模块');
  const {id,expected,requestId,purpose,note,candidates,selected}=input??{};
  if(typeof purpose!=='string'||!purpose.trim()||purpose.length>500||typeof note!=='string'||note.length>4000||!Array.isArray(candidates)||!candidates.length||candidates.length>2||!Number.isInteger(selected)||!candidates[selected])throw new Problem(400,'请提供用途、候选版本与选择');
  if(candidates.some(item=>!item)||new Set(candidates.map(item=>item.id+':'+item.rev)).size!==candidates.length)throw new Problem(400,'候选版本重复');
  const rows=candidates.map(item=>{
    if(typeof item.id!=='string'||!Number.isSafeInteger(item.rev)||item.rev<1||!Number.isSafeInteger(item.head)||item.head<1)throw new Problem(400,'候选需固定修订和当前核对版本');
    const row=read(db,item.id,item.rev);if(!row?.artifact)throw new Problem(409,'候选原件不可用');deliveredFile(db,[],item);return row;
  });
  const order=[selected,...rows.map((_,i)=>i).filter(i=>i!==selected)],choice=rows[selected];
  return save(db,projectCatalog(catalog,config),{id,kind:'reviews',expected,requestId,patch:{title:(purpose.trim()+' · 选择 '+choice.title).slice(0,180),note:JSON.stringify({type:'asset-review',purpose:purpose.trim(),comment:note,choice:{id:choice.id,rev:choice.rev},candidates:candidates.map(item=>({id:item.id,rev:item.rev}))}),refs:order.map(i=>({id:rows[i].id,rev:rows[i].rev}))}}, {artifactChoice:true,basis:{id:candidates[0].id,rev:candidates[0].head},otherBasis:candidates[1]&&{id:candidates[1].id,rev:candidates[1].head}});
}
