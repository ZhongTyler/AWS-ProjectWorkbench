import {createHash} from 'node:crypto';
import {posix} from 'node:path';
import {Problem} from './store.mjs';

// This is a single original-API action, not a general native-record write grant.
export function atlasReviewGrant(source){
  const grant=source.atlasReview;
  if(grant===undefined)return null;
  const document=source.documents?.find(item=>item.id===grant?.documentId);
  if(!grant||Array.isArray(grant)||grant.schema!==1||Object.keys(grant).some(key=>!['schema','documentId','projectId','lockFile'].includes(key))||!['documents','html-demo'].includes(source.adapter)||source.writable===true||source.write===true||!document?.taskAtlas||typeof document.taskAtlas.moduleFile!=='string'||typeof grant.projectId!=='string'||!grant.projectId.trim()||grant.projectId.length>180||grant.lockFile!==posix.join(posix.dirname(document.taskAtlas.moduleFile),'.runtime/.asset-atlas.lock'))throw new Problem(409,'原资源审阅需明确绑定原项目、已核对目录和该模块的本机服务锁');
  return {schema:1,documentId:grant.documentId,projectId:grant.projectId,lockFile:grant.lockFile};
}
export function atlasReviewAccess(source){
  const grant=atlasReviewGrant(source);
  if(!grant)throw new Problem(403,'该来源未开放原资源意见保存');
  return createHash('sha256').update(JSON.stringify({id:source.id,path:source.path,adapter:source.adapter,documents:source.documents,grant})).digest('hex');
}
