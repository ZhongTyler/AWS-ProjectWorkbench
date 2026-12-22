import {renderMarkdown} from './markdown-view.js';
const openContexts=new Set();
export function rememberProgressContexts(root){
 for(const node of root.querySelectorAll('details[data-progress-context]')){
  const key=node.dataset.progressContext;
  if(node.open)openContexts.add(key);else openContexts.delete(key);
 }
}
export function progressPreview(module,escape){
 const excerpt=module.progressExcerpts?.[0];if(!excerpt)return '';
 return `<div class="progress-preview"><h3>${escape(excerpt.label??excerpt.heading)}</h3>${excerpt.preview?`<blockquote>${escape(excerpt.preview)}</blockquote>`:''}<p class="small muted">${excerpt.crossSource?'关联原文 · '+escape(excerpt.sourceModuleName)+' / ':'原文节选 · '}${escape(excerpt.sourcePath)}${module.progressExcerpts.length>1?' · 共 '+module.progressExcerpts.length+' 节':''}</p></div>`;
}
function tableOverview(row,module,escape){
 if(!row.tableRows||row.crossSource)return '';
 const table=row.tableRows,key=JSON.stringify([module.id,row.documentId,row.heading,row.rev,'table-overview']);
 return `<details class="original-progress-table" data-progress-context="${escape(key)}"${openContexts.has(key)?' open':''}><summary>原表各项进度 · ${table.rows.length} 项</summary><p class="small muted">保留原表状态和依赖，不折算为任务完成率。</p><table><thead><tr><th scope="col">${escape(table.keyColumn)}</th><th scope="col">${escape(table.valueColumn)}</th></tr></thead><tbody>${table.rows.map(item=>`<tr${item.key===row.previewRow?.key?' class="selected-progress-row"':''}><th scope="row">${escape(item.key)}</th><td>${escape(item.value)}</td></tr>`).join('')}</tbody></table></details>`;
}
export function progressPanel(module,escape,button){
 const rows=module.progressExcerpts??[];if(!rows.length)return '';
 return `<section class="panel native-progress-panel"><div class="panel-header"><h2>当前进度原记录</h2><span class="small muted">原文节选</span></div>${rows.map(row=>{const condensed=row.crossSource||!!row.preview&&(row.previewSelected||row.note.length>2400),key=JSON.stringify([module.id,row.sourceModuleId??module.id,row.documentId,row.heading,row.rev]);return `<article class="progress-excerpt ${row.crossSource?'related-progress':''} ${condensed?'is-condensed':''}"><h3>${escape(row.label??row.heading)}</h3>${condensed?(row.previewRow?'<p class="small muted">'+escape(row.previewRow.column)+'：'+escape(row.previewRow.key)+'</p>':'')+'<blockquote>'+escape(row.preview)+'</blockquote>'+tableOverview(row,module,escape)+'<details data-progress-context="'+escape(key)+'"'+(openContexts.has(key)?' open':'')+'><summary>'+(row.crossSource?'查看原安排与上下文':'查看原进度与上下文')+'</summary>':''}<div class="markdown-body">${renderMarkdown(row.note,{module:row.sourceModuleId?{...module,id:row.sourceModuleId}:module,record:{id:row.documentId,sourcePath:row.sourcePath,rev:row.rev}})}</div>${condensed?'</details>':''}<footer><span class="small muted">${row.crossSource?'来自 '+escape(row.sourceModuleName)+' / ':''}${escape(row.sourcePath)} / ${escape(row.rev.slice(0,12))}</span>${button('打开完整原文','native-document',`data-module="${escape(row.sourceModuleId??module.id)}" data-document="${escape(row.documentId)}" data-rev="${escape(row.rev)}" ${row.crossSource?'data-return-module="'+escape(module.id)+'" data-anchor="'+escape(row.heading)+'"':''}`,'text-button')}</footer></article>`;}).join('')}</section>`;
}
