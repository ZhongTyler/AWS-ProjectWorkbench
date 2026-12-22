const stages={clarify:'待确认需求',queued:'待制作',working:'制作中','self-review':'待自审','producer-review':'待审阅',revise:'需修改',accepted:'已采用',archived:'已归档'};
const collator=new Intl.Collator('zh-CN',{numeric:true});
export const atlasLibraryPageSize=12;
export function atlasLibrarySelection(module,state){
 const selected=state.assetModule===module.id?state:{};
 return {query:String(selected.assetQuery??'').slice(0,300),stage:Object.hasOwn(stages,selected.assetStage)?selected.assetStage:'all',scope:['current','all','references'].includes(selected.assetScope)?selected.assetScope:'current',sort:selected.assetSort==='name'?'name':'order',page:Number.isSafeInteger(selected.assetPage)&&selected.assetPage>0?selected.assetPage:1};
}
export function atlasLibraryRows(module,state){
 const selection=atlasLibrarySelection(module,state),query=selection.query.trim().normalize('NFKC').toLocaleLowerCase('zh-CN');
 const rows=(module.nativeAssets??[]).filter(item=>(selection.scope==='all'||selection.scope==='current'&&item.visible||selection.scope==='references'&&!item.visible)&&(selection.stage==='all'||item.sourceStatus===selection.stage)&&(!query||(item.title+' '+item.originalId).normalize('NFKC').toLocaleLowerCase('zh-CN').includes(query)));
 if(selection.sort==='name')rows.sort((a,b)=>collator.compare(a.title,b.title)||collator.compare(a.originalId,b.originalId));
 const pages=Math.max(1,Math.ceil(rows.length/atlasLibraryPageSize)),page=Math.min(selection.page,pages);
 return {selection:{...selection,page},total:rows.length,pages,rows:rows.slice((page-1)*atlasLibraryPageSize,page*atlasLibraryPageSize)};
}
export function atlasLibraryView(module,{state,escape,button}){
 if(!module.nativeAssetLibrary)return '';
 if(!Array.isArray(module.nativeAssets))return '<section class="panel native-asset-library"><div class="panel-header"><h2>原资源</h2></div><p class="panel-body error" role="alert">原资源目录暂不可读取。请核对来源检查，恢复后再查阅。</p></section>';
 const {selection,total,pages,rows}=atlasLibraryRows(module,state),option=(value,title,selected)=>'<option value="'+value+'"'+(value===selected?' selected':'')+'>'+title+'</option>';
 return `<section class="panel native-asset-library"><div class="panel-header"><h2 tabindex="-1">原资源</h2><span class="small muted">${module.nativeAssets.length} 项原登记</span></div><div class="panel-body"><form id="native-assets-filter"><div class="native-asset-search"><div class="field"><label for="native-asset-query">查找资源名称或编号</label><input id="native-asset-query" type="search" maxlength="300" value="${escape(selection.query)}"></div><button type="submit">查找</button></div><div class="native-asset-filters"><div class="field"><label for="native-asset-stage">原阶段</label><select id="native-asset-stage">${option('all','全部阶段',selection.stage)}${Object.entries(stages).map(([value,title])=>option(value,title,selection.stage)).join('')}</select></div><div class="field"><label for="native-asset-scope">登记范围</label><select id="native-asset-scope">${option('current','项目资源',selection.scope)}${option('all','全部登记',selection.scope)}${option('references','历史与来源',selection.scope)}</select></div><div class="field"><label for="native-asset-sort">排序</label><select id="native-asset-sort">${option('order','登记顺序',selection.sort)}${option('name','名称',selection.sort)}</select></div></div></form><p class="small muted">阶段和版本来自原资源目录；工程安装沿原项目记录。</p><p class="native-asset-count" role="status">${total?'显示 '+((selection.page-1)*atlasLibraryPageSize+1)+'–'+((selection.page-1)*atlasLibraryPageSize+rows.length)+' / '+total+' 项':'没有匹配的原资源'}</p><div class="native-asset-grid">${rows.map(item=>{
  const media=item.thumbnail?'/api/native-media?'+new URLSearchParams({module:module.id,id:item.id,rev:item.rev,href:item.thumbnail}):null;
  return `<article class="native-asset-card"><button class="native-asset-open" data-action="native-document" data-module="${escape(module.id)}" data-document="${escape(item.id)}" data-rev="${escape(item.rev)}" data-native-asset-id="${escape(item.originalId)}" aria-label="打开${escape(item.title)}"><span class="native-asset-thumbnail">${media?'<img data-atlas-thumbnail src="'+escape(media)+'" alt="" loading="lazy"><span hidden>原图暂不可用</span>':'<span>暂无可预览原图</span>'}</span><span class="native-asset-title">${escape(item.title)}</span><span class="native-asset-meta">${escape(item.phase)} · ${escape(item.versionLabel??'尚未登记版本')}</span><span class="native-asset-id">${escape(item.originalId)}</span></button>${item.taskId?button(item.sourceStatus==='producer-review'?'进入审阅':'查看处理任务','go',`data-page="task" data-module="${escape(module.id)}" data-task="${escape(item.taskId)}"`,'text-button native-asset-task'):''}</article>`;
 }).join('')}</div>${total?'<nav class="native-asset-pages" aria-label="原资源分页">'+button('上一页','native-asset-page',`data-page="${selection.page-1}" ${selection.page===1?'disabled':''}`)+'<span>'+selection.page+' / '+pages+'</span>'+button('下一页','native-asset-page',`data-page="${selection.page+1}" ${selection.page===pages?'disabled':''}`)+'</nav>':''}</div></section>`;
}
export function bindAtlasLibraryMedia(root){
 for(const image of root.querySelectorAll('img[data-atlas-thumbnail]')){
  const failed=()=>{image.hidden=true;if(image.nextElementSibling)image.nextElementSibling.hidden=false;};image.addEventListener('error',failed,{once:true});if(image.complete&&!image.naturalWidth)failed();
 }
}
