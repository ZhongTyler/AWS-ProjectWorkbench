import {createHash} from 'node:crypto';
import {posix} from 'node:path';
import {Problem} from './store.mjs';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const stages=['clarify','queued','working','self-review','producer-review','revise','accepted','archived'];
const labels={clarify:'待确认需求',queued:'待制作',working:'制作中','self-review':'待自审','producer-review':'待审阅',revise:'需修改',accepted:'已采用',archived:'已归档'};
export const atlasAssetId=(document,assetId)=>'asset:'+encodeURIComponent(document.id)+':'+encodeURIComponent(assetId);
export function atlasAssetRecord(document,item,revision,owner='原资源owner'){
 const {asset,current,stage,reviewHistory}=item;
 return {id:atlasAssetId(document,asset.id),title:asset.atlas?.name||asset.id,originalId:asset.id,kind:'native-asset',rev:revision,phase:labels[stage],sourceStatus:stage,owner,nativeAsset:true,nativeAtlas:true,native:true,readOnly:true,format:'text',note:asset.atlas?.requirement||asset.purpose||'',refs:[],sourceDocument:document.id,sourcePath:document.path,revisionScope:'原catalog、已登记发布及模块合同组合摘要',atlasCandidate:current?{id:current.id,key:current.key,label:current.label??current.id,files:current.files,reviews:current.reviews,decision:current.decision}:{id:null,key:null,label:'尚未登记版本',files:[],reviews:[],decision:'pending'},atlasReviewHistory:reviewHistory,originalAsset:asset,...(item.needsReview?{taskId:'task:'+encodeURIComponent(document.id)+':'+encodeURIComponent(asset.id)}:{})};
}
export function atlasAssetSummaries(document,atlas){
 return atlas.items.map(item=>({id:atlasAssetId(document,item.asset.id),originalId:item.asset.id,title:item.asset.atlas?.name||item.asset.id,rev:atlas.revision,sourceStatus:item.stage,phase:labels[item.stage],visible:item.visible,registrationRole:item.asset.atlas?.registration_role??null,versionId:item.current?.id??null,versionLabel:item.current?.label??item.current?.id??null,decision:item.current?.decision??null,fileCount:item.current?.files.length??0,thumbnail:item.current?.files.find(file=>/\.(png|jpe?g|gif|webp)$/i.test(file.path))?.path??null,...(item.needsReview?{taskId:'task:'+encodeURIComponent(document.id)+':'+encodeURIComponent(item.asset.id)}:{})}));
}
function fail(message){throw new Problem(409,'原资源审阅来源：'+message);}
function path(value){if(typeof value!=='string'||!value||value.length>700||value.startsWith('/')||/[\\:?#]/.test(value)||value.split('/').some(part=>!part||part==='.'||part==='..'))fail('需登记项目内的明确相对文件');return value;}
function parsed(bytes){try{return JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,''));}catch{fail('JSON格式无效');}}
// Metadata projection of the explicitly pinned art-asset-workbench 1.8.10 contract.
// No source JavaScript is executed. Media bytes and installation remain separate.
export function atlasProjection(document,content,read,owner='原资源owner'){
 const map=document.taskAtlas;
 if(!map||typeof map!=='object'||Array.isArray(map)||map.schema!==1||!document.path.toLowerCase().endsWith('.json')||Object.keys(map).some(key=>!['schema','moduleFile','moduleHash','releaseFiles'].includes(key))||!/^([a-f0-9]{64})$/.test(map.moduleHash??'')||!Array.isArray(map.releaseFiles)||map.releaseFiles.length>200||new Set(map.releaseFiles).size!==map.releaseFiles.length||document.taskTable||document.taskObject||document.taskSequence)fail('映射合同不兼容');
 const inputs=[{path:document.path,hash:hash(content)}];let total=content.length;
 function input(file){path(file);const bytes=read(file);total+=bytes.length;if(total>16*1024*1024)fail('元数据输入超过16MiB范围');inputs.push({path:file,hash:hash(bytes)});return bytes;}
 const moduleBytes=input(map.moduleFile),module=parsed(moduleBytes);
 if(hash(moduleBytes)!==map.moduleHash||module.schema_version!==1||module.id!=='art-asset-workbench'||module.version!=='1.8.10')fail('原工作台合同已改变，需重新核对映射');
 const directory=posix.dirname(map.moduleFile);
 for(const file of ['scripts/asset-atlas-store.mjs','scripts/project.mjs','scripts/external-media.mjs'])if(hash(input(posix.join(directory,file)))!==module.files?.[file])fail('原读取器与已核对合同不一致');
 const catalog=parsed(content);
 if(catalog.schema_version!==1||!Array.isArray(catalog.assets)||catalog.assets.length>5000||catalog.atlas?.schema_version!==1||!Array.isArray(catalog.atlas.reviews))fail('catalog或原审阅合同无效');
 const reviews=catalog.atlas.reviews;
 for(const review of reviews)if(typeof review.asset_id!=='string'||!/^[a-f0-9]{64}$/.test(review.version_key??'')||!['pending','adopted','revise','rejected'].includes(review.decision)||['scope','note','actor','at'].some(field=>review[field]!==undefined&&typeof review[field]!=='string'))fail('原审阅身份、版本键或决定无效');
 const releases=new Map();
 for(const file of map.releaseFiles){const release=parsed(input(file));if(typeof release.bundle!=='string'||typeof release.revision!=='string'||!Array.isArray(release.assets))fail('发布清单格式无效');for(const asset of release.assets){if(typeof asset.asset_id!=='string')fail('发布资源身份缺失');const version={id:'release:'+release.bundle+':'+release.revision,label:'交付 '+release.bundle+'/'+release.revision,kind:'release',evidence:[file],files:[{path:posix.join(posix.dirname(file),asset.path),sha256:asset.delivered_sha256}]};if(!releases.has(asset.asset_id))releases.set(asset.asset_id,[]);releases.get(asset.asset_id).push(version);}}
 const seenAssets=new Set(),items=[];
 for(const asset of catalog.assets){
  if(typeof asset.id!=='string'||!asset.id||asset.id.length>200||seenAssets.has(asset.id)||!asset.source||!Array.isArray(asset.source.files)||asset.atlas?.versions!==undefined&&!Array.isArray(asset.atlas.versions)||asset.atlas?.name!==undefined&&(typeof asset.atlas.name!=='string'||!asset.atlas.name.trim())||asset.purpose!==undefined&&typeof asset.purpose!=='string'||asset.atlas?.requirement!==undefined&&typeof asset.atlas.requirement!=='string')fail('资源身份、名称或版本列表无效');seenAssets.add(asset.id);
  const versions=[...(asset.atlas?.versions??[])];if(asset.source.files.length)versions.push({id:'source:'+asset.source.version,label:'来源 '+asset.source.version,kind:'source',files:asset.source.files,evidence:asset.source.receipt?[asset.source.receipt]:[]});versions.push(...(releases.get(asset.id)??[]));
  const seenVersions=new Set(),unique=[];
  for(const version of versions){if(typeof version.id!=='string'||!version.id||!Array.isArray(version.files))fail('候选版本身份或文件列表缺失');if(seenVersions.has(version.id))continue;seenVersions.add(version.id);for(const file of version.files){path(file.path);if(!/^[a-f0-9]{64}$/.test(file.sha256??''))fail('版本文件缺少SHA256');}const key=hash(JSON.stringify({id:version.id,files:version.files,binding:version.binding||null})),matching=reviews.filter(review=>review.asset_id===asset.id&&review.version_key===key);unique.push({...version,key,reviews:matching,decision:matching.at(-1)?.decision??'pending'});}
  const current=unique.find(version=>version.id===asset.atlas?.current_version)||unique.find(version=>version.kind==='candidate')||unique[0];
  const originalStage=asset.atlas?.demand_stage??{planned:'queued',acquired:'self-review',working:'working',review:'producer-review',ready:'accepted',retired:'archived'}[asset.stage];if(!stages.includes(originalStage))fail('未知制作进度：'+asset.id);
  const stage=originalStage==='archived'?originalStage:['revise','rejected'].includes(current?.decision)?'revise':current?.decision==='adopted'?'accepted':originalStage;
  const visible=!['source','historical'].includes(asset.atlas?.registration_role),hasResource=unique.some(version=>version.files.length)||(asset.atlas?.registration_role!=='demand'&&!['clarify','queued'].includes(asset.atlas?.demand_stage)&&(asset.consumers?.some(consumer=>consumer.kind==='procedural-runtime')||asset.source.kind==='procedural'&&asset.stage==='ready'));
  const needsReview=visible&&hasResource&&['self-review','producer-review','revise'].includes(stage)&&!!current?.files.length&&current.decision!=='adopted';
  const reviewHistory=reviews.flatMap((review,sourceIndex)=>{
   if(review.asset_id!==asset.id)return [];
   const version=unique.find(version=>version.key===review.version_key);
   return [{sourceIndex,versionId:version?.id??null,versionLabel:version?.label??version?.id??null,versionKey:review.version_key,matched:!!version,current:current?.key===review.version_key,review}];
  });
  items.push({asset,current,stage,visible,needsReview,reviewHistory});
 }
 const revision=hash(JSON.stringify(inputs)),tasks=items.filter(item=>item.needsReview).map(({asset,current,stage,reviewHistory})=>{
  const user=stage==='producer-review',name=asset.atlas?.name||asset.id;
  return {id:'task:'+encodeURIComponent(document.id)+':'+encodeURIComponent(asset.id),title:name,originalId:asset.id,kind:'native-task',rev:revision,state:user?'待确认':'进行中',phase:labels[stage],sourceStatus:stage,owner,nativeTask:true,nativeAtlas:true,note:asset.atlas?.requirement||asset.purpose||'',refs:[],readOnly:true,native:true,format:'text',sourceDocument:document.id,sourcePath:document.path,revisionScope:'原catalog、已登记发布及模块合同组合摘要',nextAction:{status:'current',target:user?'user':'owner',actor:user?'制作人':owner,action:user?'审阅原资源当前候选':stage==='revise'?'按原意见修改并提交新版本':'完成原候选自审',reason:'原资源工作台制作进度：'+labels[stage],sourceTarget:stage,source:'original'},atlasCandidate:{id:current.id,key:current.key,label:current.label??current.id,files:current.files,reviews:current.reviews,decision:current.decision},atlasReviewHistory:reviewHistory,originalAsset:asset};
 });
 return {tasks,items,revision,inputs,summary:{catalogEntries:items.length,visibleEntries:items.filter(item=>item.visible).length,reviewCandidates:tasks.length,producerReview:tasks.filter(task=>task.sourceStatus==='producer-review').length,stages:Object.fromEntries(stages.map(stage=>[stage,items.filter(item=>item.visible&&item.stage===stage).length])),coverage:'原资源制作与当前版本审阅；未核验全部媒体、安装、工程门或项目任务总量'}};
}
