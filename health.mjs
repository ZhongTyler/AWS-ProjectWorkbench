import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {readFileSync} from 'node:fs';
import {checkImages,projectCatalog,apiAt,validateExtensions,validateDependencies} from './extensions.mjs';
import {catalog,loadConfig,home} from './instance.mjs';
import {selected} from './start.mjs';
import {list,read,connect} from './store.mjs';
import {releasePlan} from './release.mjs';
import {readWorkspaceRegistry} from './workspace-registry.mjs';
import {agentCapabilities} from './agent-capabilities.mjs';
import {inspectNativeAtlasReviews} from './native-atlas-review.mjs';
import {inspectPrivateDrafts} from './personal-drafts.mjs';
import {inspectFeedback} from './workspace-feedback.mjs';
import {inspectTaskControls} from './task-control.mjs';
import {inspectTaskNext} from './task-next.mjs';
import {readObservationLedger} from './workspace-observations.mjs';
import {join} from 'node:path';

export function inspectInstance(root){
  let db;
  try{
    let config;
    try{config=loadConfig(root);}catch(e){return {ok:false,policyVersion:rules.version,checks:[],issues:[{check:'modules',detail:e.message,recovery:'核对实例配置、模式版本及预设 ID。'}]};}
    try{db=connect(root,false,true);}catch(e){return {ok:false,projectId:config.projectId,policyVersion:rules.version,checks:[],issues:[{check:'database',detail:e.message,recovery:'检查项目资料目录并从备份核对数据库。'}]};}
    return health(root,db,config);
  }finally{db?.close();}
}
export const rules=JSON.parse(readFileSync(new URL('./health-contract.json',import.meta.url),'utf8'));
export function health(root,db,config){
  const checks=[],issues=[];
  const run=(name,check)=>{
    const start=issues.length;
    try{check();}catch(e){issues.push({check:name,detail:e.message});}
    checks.push({name,ok:issues.length===start});
  };
  run('database',()=>{for(const r of db.prepare('PRAGMA integrity_check').all())if(r.integrity_check!=='ok')issues.push({check:'database',detail:r.integrity_check});});
  run('modules',()=>{
    readWorkspaceRegistry(db,config.projectId);
    if(config.extensions){validateExtensions(config.extensions,apiAt(home),catalog);validateDependencies(config.modules,config.extensions);checkImages(root,config.extensions);}
    if(!Array.isArray(config.modules)||new Set(config.modules).size!==config.modules.length||config.modules.some(k=>!Object.hasOwn(projectCatalog(catalog,config).modules,k)))throw Error('实例模块清单无效');
  });
  run('agent-capabilities',()=>{agentCapabilities(root);});
  run('native-atlas-review',()=>{inspectNativeAtlasReviews(root);});
  run('revisions',()=>{
    for(const row of list(db))if(!isDeepStrictEqual(row,read(db,row.id,row.rev)))issues.push({check:'revisions',id:row.id,rev:row.rev});
  });
  run('references',()=>{
    for(const rev of db.prepare('SELECT id,rev,data FROM history').iterate()){
      const item=JSON.parse(rev.data);
      if(item.milestoneRev&&read(db,item.milestoneId,item.milestoneRev)?.kind!=='goals')issues.push({check:'references',id:rev.id,rev:rev.rev,missing:{id:item.milestoneId,rev:item.milestoneRev}});
      for(const ref of [...(item.refs??[]),...(item.claimedInputs??[])])if(!read(db,ref.id,ref.rev))issues.push({check:'references',id:rev.id,rev:rev.rev,missing:ref});
      for(const acknowledgement of item.deliveryAcknowledgements??[]){
        const receipt=read(db,acknowledgement.id,acknowledgement.rev);
        let details;try{details=JSON.parse(receipt?.note);}catch{}
        if(details?.type!=='delivery'||details.taskId!==item.id||!Number.isFinite(Date.parse(acknowledgement.at)))issues.push({check:'references',id:rev.id,rev:rev.rev,detail:'交付已了解记录的来源、关联任务或时间无效'});
      }
    }
  });
  run('feedback-handling',()=>inspectFeedback(db));
  run('task-control',()=>inspectTaskControls(db));
  run('task-next',()=>inspectTaskNext(db));
  run('observations',()=>{const ledger=readObservationLedger(join(root,'workbench/.private/workspace-events.jsonl'));if(ledger.invalidLines.length)throw Error('操作记录存在不可解析行：'+ledger.invalidLines.join('、')+'；保留原文件并核对写入入口');});
  run('artifact-choices',()=>{
    for(const revision of db.prepare('SELECT id,rev,data FROM history').iterate()){
      const row=JSON.parse(revision.data);if(row.kind!=='reviews')continue;
      let note;try{note=JSON.parse(row.note);}catch{}
      if(note?.type!=='asset-review'&&!revision.id.startsWith('asset-review:'))continue;
      const same=(a,b)=>a?.id===b?.id&&a?.rev===b?.rev;
      const valid=note?.type==='asset-review'&&typeof note.purpose==='string'&&note.purpose.trim()&&typeof note.comment==='string'&&Array.isArray(note.candidates)&&note.candidates.length>=1&&note.candidates.length<=2&&note.candidates.every(item=>item&&typeof item.id==='string'&&Number.isSafeInteger(item.rev)&&item.rev>0)&&new Set(note.candidates.map(item=>JSON.stringify(item))).size===note.candidates.length&&note.candidates.some(item=>same(item,note.choice))&&Array.isArray(row.refs)&&row.refs.length===note.candidates.length&&same(row.refs[0],note.choice)&&note.candidates.every(item=>row.refs.some(ref=>same(item,ref))&&read(db,item?.id,item?.rev)?.artifact);
      if(!valid)issues.push({check:'artifact-choices',id:revision.id,rev:revision.rev,detail:'用途选择与候选原件的固定修订不一致'});
    }
  });
  run('attachments',()=>{
    const checked=new Set();
    for(const r of db.prepare('SELECT id,rev,data FROM history').iterate()){
      const a=JSON.parse(r.data).artifact;if(!a)continue;
      const key=a.hash+'/'+a.size;if(checked.has(key))continue;checked.add(key);
      const row=db.prepare('SELECT bytes FROM attachments WHERE hash=?').get(a.hash);
      if(!row||row.bytes.length!==a.size||createHash('sha256').update(row.bytes).digest('hex')!==a.hash)issues.push({check:'attachments',id:r.id,rev:r.rev});
    }
  });
  run('private-drafts',()=>inspectPrivateDrafts(root,projectCatalog(catalog,config),(id,rev)=>read(db,id,rev)));
  run('release',()=>{const p=releasePlan(root);for(const file of p.conflicts)issues.push({check:'release',file});});
  const declared=new Set();
  for(const rule of rules.checks){
    if(!rule.id||!rule.scope||!rule.recovery||declared.has(rule.id)||checks.filter(check=>check.name===rule.id).length!==1)
      issues.push({check:'rule-coverage',id:rule.id,detail:'维护规则与实际运行的检查不匹配'});
    declared.add(rule.id);
  }
  for(const check of checks)if(!declared.has(check.name))issues.push({check:'rule-coverage',id:check.name,detail:'检查未登记'});
  return {ok:!issues.length,projectId:config.projectId,preset:config.preset,schema:config.schema,generation:selected(root).state.generation,
    policyVersion:rules.version,enabledModules:config.modules,checks,issues:issues.map(issue=>({...issue,recovery:rules.checks.find(r=>r.id===issue.check)?.recovery??'核对固定运行时的规则清单与总入口。'})),
    outsideScope:['真人体验','人工采用决定','外部来源可用性']};
}
