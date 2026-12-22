import {Problem} from './store.mjs';
import {progressExcerpts} from './native-progress.mjs';
export function progressReferenceBindings(source){
 const refs=source.progressReferences;
 if(refs===undefined)return [];
 const text=(value,max)=>typeof value==='string'&&value.trim()&&value.length<=max;
 if(!['documents','html-demo'].includes(source.adapter)||!Array.isArray(refs)||refs.length>8||new Set(refs.map(ref=>JSON.stringify(ref))).size!==refs.length||refs.some(ref=>!ref||Array.isArray(ref)||Object.keys(ref).some(key=>!['sourceId','documentId','pick','label'].includes(key))||!text(ref.sourceId,200)||!text(ref.documentId,180)||ref.label!==undefined&&!text(ref.label,100)||!ref.pick||Array.isArray(ref.pick)||!text(ref.pick.heading,180)||Object.keys(ref.pick).some(key=>!['heading','previewContains','previewSentenceContains','previewTable'].includes(key))))throw new Problem(409,'关联进度需明确登记原来源、原文和最多8处章节选择');
 return refs.map(ref=>structuredClone(ref));
}
export function referencedProgress(sources,source,read,{views,onIssue}={}){
 const result=[];
 for(const ref of progressReferenceBindings(source))try{
  const target=sources.find(item=>item.id===ref.sourceId);
  if(!target||target.id===source.id||!['documents','html-demo'].includes(target.adapter))throw new Problem(409,'关联进度原来源未登记或不能作为独立Markdown来源');
  const document=target.documents.find(item=>item.id===ref.documentId);
  if(!document||!document.path.toLowerCase().endsWith('.md'))throw new Problem(409,'关联进度原文未登记为可读Markdown');
  const record=read(target,document.id);
  if(record.format!=='markdown')throw new Problem(409,'关联进度原文格式已变化');
  if(views&&views.find(module=>module.id===target.id)?.documents.find(item=>item.id===document.id)?.rev!==record.rev)throw new Problem(409,'关联进度原文正在更新或暂不可读，请重新核对');
  const [excerpt]=progressExcerpts({...document,role:'progress',progressSections:[ref.pick]},Buffer.from(record.note));
  result.push({...excerpt,rev:record.rev,label:ref.label??excerpt.heading,sourceModuleId:target.id,sourceModuleName:target.title,crossSource:true});
 }catch(error){if(!onIssue)throw error;onIssue(error,ref);}
 return result;
}
