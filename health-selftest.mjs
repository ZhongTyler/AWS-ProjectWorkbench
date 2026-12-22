import {mkdtempDisposableSync,readFileSync,writeFileSync,appendFileSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {install,catalog} from './instance.mjs';
import {connect,save} from './store.mjs';
import {rules} from './health.mjs';
import {writeDraft,privateFormFormat,stagePrivateFile} from './personal-drafts.mjs';
import {DatabaseSync} from 'node:sqlite';
import {workspaceFeedback,receiveFeedback,returnFeedback,verifyFeedback} from './workspace-feedback.mjs';
import {deliver} from './handoff.mjs';
import {controlTask} from './task-control.mjs';
import {setTaskNext} from './task-next.mjs';
function nextFixture(root,stale=false){withDatabase(root,db=>{const task=create(db,'next-task');const changed=setTaskNext(db,catalog,{id:task.id,expected:task.rev,target:'user',actor:'合成审阅者',action:'查看本版方案',reason:'需要具体决定',recordedBy:'合成主责',requestId:'fixture-next'}).task;if(stale)save(db,catalog,{id:task.id,kind:'tasks',expected:changed.rev,requestId:'next-content-change',patch:{note:'新的工作内容，旧下一动作待重核'}});});}
function nativeReviewFixture(root,bad=false){
  mkdirSync(join(root,'workbench/.private'),{recursive:true});const db=new DatabaseSync(join(root,'workbench/.private/native-review.sqlite'));
  try{db.exec('CREATE TABLE requests(source TEXT,key TEXT,digest TEXT,access TEXT,basis TEXT,before_ids TEXT,result TEXT)');db.prepare('INSERT INTO requests VALUES(?,?,?,?,?,?,?)').run('native:fixture','original-request',bad?'invalid':'a'.repeat(64),'b'.repeat(64),'c'.repeat(64),'[]',null);}finally{db.close();}
}
function nativeReviewDraftFixture(root){
  const data={module:'native:fixture',taskId:'task:catalog:synthetic',assetId:'synthetic',sourceRev:'a'.repeat(64),accessRevision:'b'.repeat(64),versionId:'v1',versionKey:'c'.repeat(64),decision:'revise',scope:'',note:'未提交的原资源意见',actor:'',requestId:'synthetic-native-input',submitted:false};
  writeDraft(root,'synthetic-native-owner',{format:privateFormFormat,slot:'00000000-0000-4000-8000-000000000010',expected:0,draft:{id:JSON.stringify([data.module,data.assetId,data.sourceRev]),kind:'reviews',baseRev:0,type:'native-atlas-review',area:'reviews',title:'合成原资源草稿',data}},catalog);
}
function controlFixture(root,resume=false){withDatabase(root,db=>{const task=create(db,'control-task');const paused=controlTask(db,catalog,{id:task.id,expected:task.rev,action:'pause',actor:'合成操作者',reason:'等待确认',requestId:'fixture-pause'}).task;if(resume)controlTask(db,catalog,{id:task.id,expected:paused.rev,action:'resume',actor:'合成操作者',reason:'确认后继续',requestId:'fixture-resume'});});}
function handlingFixture(root,verdict){withDatabase(root,db=>{
  let task=create(db,'handled-task');task=save(db,catalog,{id:task.id,kind:'tasks',expected:task.rev,requestId:'handled-start',patch:{state:'进行中'}});
  const file=join(root,'fixture.txt');writeFileSync(file,'fixture-v1');task=deliver(db,task.id,task.rev,file);
  let review=workspaceFeedback(db,catalog,{id:'handled-review',task:task.id,expected:task.rev,requestId:'handled-opinion',note:'合成处理意见',choice:'需要修改'});
  const received=receiveFeedback(db,catalog,{id:review.id,expected:review.rev,taskExpected:task.rev,requestId:'handled-receive',actor:'合成执行者'});
  writeFileSync(file,'fixture-v2');task=deliver(db,task.id,received.task.rev,file);
  review=returnFeedback(db,catalog,{id:review.id,expected:received.review.rev,taskRev:task.rev,requestId:'handled-return',actor:'合成执行者',summary:'合成交回说明'}).review;
  if(verdict)verifyFeedback(db,catalog,{id:review.id,expected:review.rev,taskExpected:task.rev,requestId:'handled-verdict',choice:verdict,note:'合成复验结论',finishTask:false});
});}
function formFixture(root){
  const row=withDatabaseResult(root,db=>create(db,'form-original'));
  writeDraft(root,'synthetic-private-owner',{slot:'00000000-0000-4000-8000-000000000001',expected:0,format:privateFormFormat,draft:{id:row.id,kind:'reviews',baseRev:row.rev,type:'research-comment',area:'drafts',title:'合成未交批注',data:{note:'合成私有正文不进入报告',requestId:'fixture'}}},catalog);
}
function withDatabaseResult(root,change){const db=connect(root);try{return change(db);}finally{db.close();}}
function typedFormFixture(root,type){
  const original=withDatabaseResult(root,db=>create(db,'typed-original'));
  const row=type==='feedback-verdict'?withDatabaseResult(root,db=>save(db,catalog,{id:'typed-review',kind:'reviews',expected:0,requestId:'typed-review',patch:{title:'合成原意见'}})):original,requestId='typed-fixture',ref={id:row.id,rev:row.rev};
  const goal=type==='harbor-capture'?withDatabaseResult(root,db=>save(db,catalog,{id:'typed-goal',kind:'goals',expected:0,requestId:'typed-goal',patch:{title:'合成里程碑'}})):null;
  const file=type==='artifact-upload'?stagePrivateFile(root,'synthetic-typed-owner','00000000-0000-4000-8000-000000000005','fixture.bin',Buffer.from('synthetic file bytes')):null;
  const fixtures={
    'task-next':['tasks','tasks',{target:'user',actor:'',action:'尚未完成的行动输入',reason:'',recordedBy:'合成记录者',requestId}],
    'task-control':['tasks','tasks',{action:'pause',reason:'尚未提交的恢复条件',actor:'合成操作者',requestId}],
    'feedback-verdict':['reviews','reviews',{note:'合成未交复验',choice:'需要修改',finishTask:false,task:{id:original.id,rev:original.rev},requestId}],
    'task-feedback':['reviews','reviews',{note:'合成任务意见',choice:'需要修改',requestId}],
    'harbor-capture':['tasks','builds',{key:requestId,version:2,x:null,y:null,note:'尚未选点',png:null,goal:{id:goal?.id,rev:goal?.rev},requestId:'capture:'+requestId}],
    'artifact-upload':['assets','assets',{title:'合成上传',file,requestId}],
    'team-time':['tasks','budget',{estimateMinutes:'240',spentMinutes:'',requestId}],
    'level-rule':['level','level',{value:'12',center:160,requestId}],
    'brainstorm-resume':['sessions','sessions',{next:'合成续接',refs:[ref],requestId}],
    'brainstorm-idea':['ideas','ideas',{id:'new-idea',title:'合成候选',note:'仅限本试验',requestId}],
    'brainstorm-conclusion':['decisions','decisions',{id:'new-conclusion',title:'合成结论',note:'合成依据',nextAction:'试做',shared:false,refs:[ref],requestId}],
    'asset-choice':['reviews','compare',{selected:[{...ref,head:row.rev}],purpose:'合成用途',note:'未采用',selectedChoice:0,key:'fixture-choice',requestId}],
    'project-opinion':['links','links',{source:'offline-source',id:'foreign-candidate',rev:1,original:'合成外部候选',expected:0,note:'未提交意见',seen:0,choice:'',requestId}]
  },[kind,area,data]=fixtures[type];
  writeDraft(root,'synthetic-typed-owner',{slot:'00000000-0000-4000-8000-000000000004',expected:0,format:privateFormFormat,draft:{id:type==='project-opinion'?JSON.stringify([data.source,data.id]):type==='harbor-capture'?'capture:'+requestId:type==='artifact-upload'?'new-upload':row.id,kind,baseRev:['project-opinion','harbor-capture','artifact-upload'].includes(type)?0:row.rev,type,area,title:'合成专业草稿',data}},catalog);
}

function withDatabase(root,change){const db=connect(root);try{change(db);}finally{db.close();}}
function create(db,id,refs=[],attachment){
  return save(db,catalog,{id,kind:'tasks',expected:0,requestId:'fixture:'+id,patch:{title:id,refs}},{attachment});
}
function choiceFixture(root){withDatabase(root,db=>{
  const bytes=Buffer.from('fixture original'),hash=createHash('sha256').update(bytes).digest('hex');
  const source=save(db,catalog,{id:'choice-source',kind:'assets',expected:0,requestId:'choice-source',patch:{title:'原件'}},{attachment:{name:'fixture.txt',bytes,hash}});
  const ref={id:source.id,rev:source.rev};
  save(db,catalog,{id:'asset-review:canary',kind:'reviews',expected:0,requestId:'choice-canary',patch:{title:'用途选择',note:JSON.stringify({type:'asset-review',purpose:'健康样例',comment:'',choice:ref,candidates:[ref]}),refs:[ref]}},{artifactChoice:true});
});}
const faults={
  'agent-capabilities':root=>{const file=join(root,'workbench/runtime/agent-capabilities.mjs'),text=readFileSync(file,'utf8');if(!text.includes('capabilityContract=2'))throw Error('请更新能力清单合同夹具');writeFileSync(file,text.replace('capabilityContract=2','capabilityContract=99'));},
  'task-next'(root){nextFixture(root);withDatabase(root,db=>db.exec("UPDATE history SET data=json_set(data,'$.taskNext.actor','') WHERE id='next-task' AND rev=2"));},
  'task-control'(root){controlFixture(root);withDatabase(root,db=>db.exec("UPDATE history SET data=json_set(data,'$.taskControl.actor','') WHERE id='control-task' AND rev=2"));},
  observations(root){mkdirSync(join(root,'workbench/.private'),{recursive:true});writeFileSync(join(root,'workbench/.private/workspace-events.jsonl'),'{"type":"synthetic","at":"invalid"}\n');},
  'feedback-handling'(root){handlingFixture(root);withDatabase(root,db=>{
    const row=db.prepare("SELECT data FROM records WHERE id='handled-review'").get(),data=JSON.parse(row.data),note=JSON.parse(data.note);note.handling.returned.artifact='not-the-returned-file';data.note=JSON.stringify(note);
    db.exec('BEGIN IMMEDIATE; UPDATE feedback_write_guard SET enabled=1 WHERE slot=1');
    db.prepare("UPDATE records SET data=? WHERE id='handled-review'").run(JSON.stringify(data));db.prepare("UPDATE history SET data=? WHERE id='handled-review' AND rev=?").run(JSON.stringify({...data,id:'handled-review',kind:'reviews',rev:3}),3);
    db.exec('UPDATE feedback_write_guard SET enabled=0 WHERE slot=1; COMMIT');
  });},
  'private-drafts'(root){formFixture(root);const db=new DatabaseSync(join(root,'workbench/.private/drafts.sqlite'));try{db.prepare('UPDATE drafts SET body=?').run('{invalid-private-fixture');}finally{db.close();}},
  'native-atlas-review'(root){nativeReviewFixture(root,true);},
  database(root){writeFileSync(join(root,'project-data/workbench.sqlite'),'synthetic invalid database');},
  modules(root){const file=join(root,'workbench/instance.json'),cfg=JSON.parse(readFileSync(file));cfg.modules=['tasks','tasks'];writeFileSync(file,JSON.stringify(cfg));},
  revisions(root){withDatabase(root,db=>{
    create(db,'revision-canary');
    db.prepare("UPDATE records SET data=json_set(data,'$.note','fixture difference') WHERE id='revision-canary'").run();
  });},
  references(root){withDatabase(root,db=>{
    const source=create(db,'source'),ref=create(db,'link',[{id:source.id,rev:1}]);
    save(db,catalog,{id:ref.id,kind:ref.kind,expected:1,requestId:'unlink',patch:{refs:[]}});
    db.prepare("UPDATE history SET data=json_set(data,'$.refs[0].id','missing-history') WHERE id='link' AND rev=1").run();
  });},
  'artifact-choices'(root){choiceFixture(root);withDatabase(root,db=>{
    const note=JSON.stringify({type:'asset-review',purpose:'健康样例',comment:'',choice:{id:'not-the-choice',rev:1},candidates:[{id:'choice-source',rev:1}]});
    db.prepare("UPDATE records SET data=json_set(data,'$.note',?) WHERE id='asset-review:canary'").run(note);
    db.prepare("UPDATE history SET data=json_set(data,'$.note',?) WHERE id='asset-review:canary'").run(note);
  });},
  attachments(root){withDatabase(root,db=>{
    const bytes=Buffer.from('test artifact'),hash=createHash('sha256').update(bytes).digest('hex');
    create(db,'artifact',[],{bytes,hash,name:'sample.txt'});
    db.prepare('UPDATE attachments SET bytes=? WHERE hash=?').run(Buffer.from('different'),hash);
  });},
  release(root){appendFileSync(join(root,'workbench/runtime/style.css'),'\n/* health fixture */');}
};
export function healthSelftest(){
  const folder=mkdtempDisposableSync(join(tmpdir(),'wb-health-rules-')),observations=[];
  const expected=rules.checks.map(r=>r.id);
  function probe(label,inject,issue){
    const root=join(folder.path,label);install(root,'blank');
    inject?.(root);
    const child=spawnSync(process.execPath,[join(root,'workbench/start.mjs'),'health',root],{encoding:'utf8',timeout:15000,windowsHide:true});
    let report;try{report=JSON.parse(child.stdout);}catch{report={issues:[],checks:[]};}
    const detected=report.issues.map(entry=>entry.check);
    const ok=report.policyVersion===rules.version&&(issue?child.status===1&&report.ok===false&&detected.includes(issue):
      child.status===0&&report.ok===true&&expected.every(name=>report.checks.some(c=>c.name===name&&c.ok)));
    observations.push({fixture:label,expected:issue??'healthy',exit:child.status,detected,ok});
  }
  try{
    probe('blank');
    probe('source-move-declaration-missing',root=>{const file=join(root,'workbench/runtime/agent-capabilities.mjs'),text=readFileSync(file,'utf8');writeFileSync(file,text.replace("{command:'workspace-source-move-apply',effect:'source_configuration_write'}","{command:'omitted-source-move',effect:'source_configuration_write'}"));},'agent-capabilities');
    for(const variant of ['valid','missing-receipt','wrong-path'])probe('source-move-identity-'+variant,root=>withDatabase(root,db=>{
      const cfg=JSON.parse(readFileSync(join(root,'workbench/instance.json'))),id='native:'+'a'.repeat(32),path='../offline-source',key='fixture-source-move';
      const source={id,path,title:'原迁移来源',owner:'原owner',writable:false,adapter:'documents',documents:[],nativeIdentity:{schema:1,id,receipt:key}};
      db.exec('CREATE TABLE workspace_configuration(slot TEXT PRIMARY KEY,rev INTEGER NOT NULL,data TEXT NOT NULL)');
      db.prepare("INSERT INTO workspace_configuration VALUES('sources',1,?)").run(JSON.stringify({schema:4,hostProjectId:cfg.projectId,sources:[source],connections:[]}));
      if(variant!=='missing-receipt')db.prepare('INSERT INTO receipts VALUES(?,?,?)').run(key,'synthetic-fixture',JSON.stringify({hostProjectId:cfg.projectId,relocation:{schema:1,sourceId:id,toPath:variant==='wrong-path'?'../different-source':path}}));
    }),variant==='valid'?undefined:'modules');
    probe('directory-query-missing',root=>{const file=join(root,'workbench/runtime/agent-capabilities.mjs'),text=readFileSync(file,'utf8');if(!text.includes("['workspace-directory',"))throw Error('请更新原目录查询夹具');writeFileSync(file,text.replace("['workspace-directory',","['omitted-directory',"));},'agent-capabilities');
    probe('directory-action-misclassified',root=>{const file=join(root,'workbench/runtime/agent-capabilities.mjs'),text=readFileSync(file,'utf8');if(!text.includes("effect:'local_open'"))throw Error('请更新原目录动作夹具');writeFileSync(file,text.replace("effect:'local_open'","effect:'read'"));},'agent-capabilities');
    for(const invalid of [false,true])probe('progress-reference-binding-'+(invalid?'invalid':'valid'),root=>withDatabase(root,db=>{
      const cfg=JSON.parse(readFileSync(join(root,'workbench/instance.json')));
      db.exec('CREATE TABLE workspace_configuration(slot TEXT PRIMARY KEY,rev INTEGER NOT NULL,data TEXT NOT NULL)');
      db.prepare("INSERT INTO workspace_configuration VALUES('sources',1,?)").run(JSON.stringify({schema:1,hostProjectId:cfg.projectId,sources:[{id:'native:project',path:'../original',title:'原项目',owner:'原主责',writable:false,adapter:'documents',documents:[],progressReferences:invalid?'not-a-list':[{sourceId:'native:original-board',documentId:'board',pick:{heading:'当前安排'}}]}]}));
    }),invalid?'modules':undefined);
    probe('native-review-pending-valid',root=>nativeReviewFixture(root));
    probe('private-native-review-valid',nativeReviewDraftFixture);
    probe('private-native-review-bad-basis',root=>{nativeReviewDraftFixture(root);const db=new DatabaseSync(join(root,'workbench/.private/drafts.sqlite'));try{db.exec("UPDATE drafts SET body=json_set(body,'$.data.sourceRev','not-a-revision')");}finally{db.close();}},'private-drafts');
    probe('private-native-review-wrong-identity',root=>{nativeReviewDraftFixture(root);const db=new DatabaseSync(join(root,'workbench/.private/drafts.sqlite'));try{db.exec("UPDATE drafts SET body=json_set(body,'$.data.module','another-source')");}finally{db.close();}},'private-drafts');
    probe('native-review-missing-handler',root=>{nativeReviewFixture(root,true);const file=join(root,'workbench/runtime/health.mjs'),text=readFileSync(file,'utf8'),call="run('native-atlas-review',";if(!text.includes(call))throw Error('请更新原审阅漏调用夹具');writeFileSync(file,text.replace(call,'if(false)'+call));},'rule-coverage');
    probe('agent-observations-query-missing',root=>{const file=join(root,'workbench/runtime/agent-capabilities.mjs'),text=readFileSync(file,'utf8'),line=/^ \['workspace-observations',\[\],.*\r?\n/m.exec(text);if(!line)throw Error('请更新任务观测查询夹具');writeFileSync(file,text.replace(line[0],''));},'agent-capabilities');
    probe('agent-capabilities-missing-handler',root=>{const file=join(root,'workbench/runtime/health.mjs'),text=readFileSync(file,'utf8'),call="run('agent-capabilities',";if(!text.includes(call))throw Error('请更新能力清单漏调用夹具');writeFileSync(file,text.replace(call,'if(false)'+call));},'rule-coverage');
    probe('next-action-valid',root=>nextFixture(root));
    probe('next-action-outdated-valid',root=>nextFixture(root,true));
    probe('next-action-missing-basis',root=>{nextFixture(root);withDatabase(root,db=>db.exec("DELETE FROM history WHERE id='next-task' AND rev=1"));},'task-next');
    probe('next-action-missing-guard',root=>{nextFixture(root);withDatabase(root,db=>db.exec('DROP TRIGGER task_next_update'));},'task-next');
    probe('next-action-missing-handler',root=>{nextFixture(root);const file=join(root,'workbench/runtime/health.mjs'),text=readFileSync(file,'utf8'),call="run('task-next',";if(!text.includes(call))throw Error('请更新下一行动漏调用夹具');writeFileSync(file,text.replace(call,'if(false)'+call));},'rule-coverage');
    probe('private-next-invalid-target',root=>{typedFormFixture(root,'task-next');const db=new DatabaseSync(join(root,'workbench/.private/drafts.sqlite'));try{db.exec("UPDATE drafts SET body=json_set(body,'$.data.target','everyone')");}finally{db.close();}},'private-drafts');
    probe('task-paused-valid',root=>controlFixture(root));
    probe('task-resumed-valid',root=>controlFixture(root,true));
    probe('task-control-missing-basis',root=>{controlFixture(root);withDatabase(root,db=>db.exec("DELETE FROM history WHERE id='control-task' AND rev=1"));},'task-control');
    probe('task-control-missing-guard',root=>{controlFixture(root);withDatabase(root,db=>db.exec('DROP TRIGGER task_paused_execution'));},'task-control');
    probe('task-control-missing-handler',root=>{controlFixture(root);const file=join(root,'workbench/runtime/health.mjs'),text=readFileSync(file,'utf8'),call="run('task-control',";if(!text.includes(call))throw Error('请更新暂停检查漏调用夹具');writeFileSync(file,text.replace(call,'if(false)'+call));},'rule-coverage');
    probe('private-control-invalid-action',root=>{typedFormFixture(root,'task-control');const db=new DatabaseSync(join(root,'workbench/.private/drafts.sqlite'));try{db.exec("UPDATE drafts SET body=json_set(body,'$.data.action','stop-all')");}finally{db.close();}},'private-drafts');
    probe('archived-asset-choice',choiceFixture);
    probe('feedback-returned-valid',root=>handlingFixture(root));
    probe('feedback-approved-valid',root=>handlingFixture(root,'通过'));
    probe('feedback-rework-valid',root=>handlingFixture(root,'需要修改'));
    probe('private-form-valid',formFixture);
    for(const type of ['task-next','task-control','feedback-verdict','task-feedback','harbor-capture','artifact-upload','team-time','level-rule','brainstorm-resume','brainstorm-idea','brainstorm-conclusion','asset-choice','project-opinion'])probe('private-form-'+type,root=>typedFormFixture(root,type));
    probe('private-verdict-missing-task',root=>{typedFormFixture(root,'feedback-verdict');const db=new DatabaseSync(join(root,'workbench/.private/drafts.sqlite'));try{db.exec("UPDATE drafts SET body=json_set(body,'$.data.task.id','missing-task')");}finally{db.close();}},'private-drafts');
    probe('private-upload-without-file',root=>writeDraft(root,'synthetic-upload-owner',{format:privateFormFormat,slot:'00000000-0000-4000-8000-000000000006',expected:0,draft:{id:'new-upload',kind:'builds',area:'builds',baseRev:0,type:'artifact-upload',title:'尚未选文件',data:{title:'只输入名称',file:null,requestId:'pending-upload'}}},catalog));
    probe('private-upload-missing-file',root=>{typedFormFixture(root,'artifact-upload');const db=new DatabaseSync(join(root,'workbench/.private/drafts.sqlite'));try{db.exec('DELETE FROM draft_files');}finally{db.close();}},'private-drafts');
    probe('private-upload-corrupt-bytes',root=>{typedFormFixture(root,'artifact-upload');const db=new DatabaseSync(join(root,'workbench/.private/drafts.sqlite'));try{const row=db.prepare('SELECT length(bytes) AS size FROM draft_files').get();db.prepare('UPDATE draft_files SET bytes=?').run(Buffer.alloc(row.size,43));}finally{db.close();}},'private-drafts');
    probe('private-capture-missing-goal',root=>{typedFormFixture(root,'harbor-capture');const db=new DatabaseSync(join(root,'workbench/.private/drafts.sqlite'));try{db.exec("UPDATE drafts SET body=json_set(body,'$.data.goal.id','missing-goal')");}finally{db.close();}},'private-drafts');
    probe('private-form-missing-candidate',root=>{
      typedFormFixture(root,'brainstorm-conclusion');const db=new DatabaseSync(join(root,'workbench/.private/drafts.sqlite'));
      try{db.exec("UPDATE drafts SET body=json_set(body,'$.data.refs[0].id','missing-candidate')");}finally{db.close();}
    },'private-drafts');
    probe('private-record-new',root=>writeDraft(root,'synthetic-record-owner',{slot:'00000000-0000-4000-8000-000000000003',expected:0,draft:{id:'not-created',kind:'knowledge',baseRev:0,patch:{title:'尚未建项',owner:'',state:'待处理',note:'合成未交正文'}}},catalog));
    probe('private-form-missing-basis',root=>{
      formFixture(root);const db=new DatabaseSync(join(root,'workbench/.private/drafts.sqlite'));
      try{db.exec("UPDATE drafts SET body=json_set(body,'$.id','missing-original')");}finally{db.close();}
    },'private-drafts');
    for(const id of expected){
      if(faults[id])probe(id,faults[id],id);
      else observations.push({fixture:id,ok:false,reason:'规则缺少独立故障样本'});
    }
    probe('milestone-history',root=>withDatabase(root,db=>{
      const row=create(db,'milestone-sample');
      db.prepare("UPDATE history SET data=json_set(data,'$.milestoneId','missing-goal','$.milestoneRev',1) WHERE id=? AND rev=1").run(row.id);
    }),'references');
    probe('delivery-attention-history',root=>withDatabase(root,db=>{
      create(db,'delivery-task');
      db.prepare("UPDATE history SET data=json_set(data,'$.deliveryAcknowledgements',json(?)) WHERE id='delivery-task' AND rev=1").run(JSON.stringify([{id:'missing-delivery',rev:1,at:'2026-11-27T00:00:00Z'}]));
    }),'references');
    probe('workspace-registry-contract',root=>withDatabase(root,db=>{
      db.exec('CREATE TABLE workspace_configuration(slot TEXT PRIMARY KEY,rev INTEGER NOT NULL,data TEXT NOT NULL)');
      db.prepare("INSERT INTO workspace_configuration VALUES('sources',1,?)").run(JSON.stringify({schema:99,hostProjectId:'unknown',sources:[]}));
    }),'modules');
    probe('native-source-write-scope',root=>withDatabase(root,db=>{
      const cfg=JSON.parse(readFileSync(join(root,'workbench/instance.json')));
      db.exec('CREATE TABLE workspace_configuration(slot TEXT PRIMARY KEY,rev INTEGER NOT NULL,data TEXT NOT NULL)');
      db.prepare("INSERT INTO workspace_configuration VALUES('sources',1,?)").run(JSON.stringify({schema:1,hostProjectId:cfg.projectId,sources:[{id:'native:test',path:'../native',title:'只读来源',owner:'原owner',writable:true,adapter:'documents',documents:[]}]}));
    }),'modules');
    for(const valid of [true,false])probe(valid?'owner-goal-binding-valid':'owner-goal-binding-remote',root=>withDatabase(root,db=>{
      const cfg=JSON.parse(readFileSync(join(root,'workbench/instance.json')));db.exec('CREATE TABLE workspace_configuration(slot TEXT PRIMARY KEY,rev INTEGER NOT NULL,data TEXT NOT NULL)');
      db.prepare("INSERT INTO workspace_configuration VALUES('sources',1,?)").run(JSON.stringify({schema:2,hostProjectId:cfg.projectId,sources:[{id:'goal-source-fixture',path:'../offline-goal-source',title:'主责来源',owner:'原owner',writable:false,codexGoal:{hostId:valid?'local':'remote',threadId:'00000000-0000-4000-8000-000000000001'}}],connections:[]}));
    }),valid?undefined:'modules');
    for(const valid of [true,false])probe(valid?'workflow-connections-valid':'workflow-connections-dangling',root=>withDatabase(root,db=>{
      const cfg=JSON.parse(readFileSync(join(root,'workbench/instance.json')));
      db.exec('CREATE TABLE workspace_configuration(slot TEXT PRIMARY KEY,rev INTEGER NOT NULL,data TEXT NOT NULL)');
      db.prepare("INSERT INTO workspace_configuration VALUES('sources',1,?)").run(JSON.stringify({schema:2,hostProjectId:cfg.projectId,sources:[{id:'peer-fixture',path:'../offline-peer',title:'关联来源',owner:'原owner',writable:false}],connections:[{from:cfg.projectId,to:valid?'peer-fixture':'not-registered'}]}));
    }),valid?undefined:'modules');
    probe('legacy-connection-format',root=>withDatabase(root,db=>{
      const cfg=JSON.parse(readFileSync(join(root,'workbench/instance.json')));db.exec('CREATE TABLE workspace_configuration(slot TEXT PRIMARY KEY,rev INTEGER NOT NULL,data TEXT NOT NULL)');
      db.prepare("INSERT INTO workspace_configuration VALUES('sources',1,?)").run(JSON.stringify({schema:1,hostProjectId:cfg.projectId,sources:[],connections:[]}));
    }));
    probe('private-contract',root=>{
      const file=join(root,'workbench/instance.json'),config=JSON.parse(readFileSync(file));
      config.extensions={contract:77,modules:[],themes:[]};writeFileSync(file,JSON.stringify(config));
    },'modules');
    probe('disconnected-handler',root=>{
      const file=join(root,'workbench/runtime/health.mjs'),text=readFileSync(file,'utf8'),before="run('references',";
      if(!text.includes(before))throw Error('请更新漏调用夹具以匹配当前入口');
      faults.references(root);
      writeFileSync(file,text.replace(before,"if(false)"+before));
    },'rule-coverage');
    return {ok:observations.every(row=>row.ok),policyVersion:rules.version,entry:'installed start.mjs health',observations};
  }finally{folder.remove();}
}
