import {validRule} from './level-model.mjs';
import {validMinutes,validateNeeds,dependencyStatus} from './work-plan.mjs';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID, createHash } from 'node:crypto';
import { join } from 'node:path';
import { mkdirSync, existsSync, lstatSync } from 'node:fs';

export class Problem extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const schema='CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY, kind TEXT NOT NULL, rev INTEGER NOT NULL, data TEXT NOT NULL); CREATE TABLE IF NOT EXISTS history(id TEXT, rev INTEGER, data TEXT NOT NULL, PRIMARY KEY(id,rev)); CREATE TABLE IF NOT EXISTS receipts(key TEXT PRIMARY KEY, digest TEXT NOT NULL, result TEXT NOT NULL);';
export function connect(root, create = false, readOnly = false) {
  const dir = join(root, 'project-data');
  const path = join(dir, 'workbench.sqlite');
  if (!create && !existsSync(path)) throw new Problem(404,'未找到项目资料');
  if (create) mkdirSync(dir,{recursive:true});
  const db = new DatabaseSync(path,{readOnly});
  db.exec('PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON');
  if (create) db.exec(schema);
  return db;
}
export function initializeStore(root,projectId,seed){
  const dir=join(root,'project-data'),path=join(dir,'workbench.sqlite');
  mkdirSync(dir,{recursive:true});
  if(!lstatSync(dir).isDirectory()||(existsSync(path)&&!lstatSync(path).isFile()))throw new Problem(409,'项目资料需要使用普通目录和文件');
  const db=new DatabaseSync(path);
  try{
    db.exec('PRAGMA busy_timeout=10000; BEGIN IMMEDIATE');
    const tables=db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
    if(!tables.length){
      db.exec(schema);
      seed(db);
      db.exec('CREATE TABLE installation_origin(project_id TEXT PRIMARY KEY)');
      db.prepare('INSERT INTO installation_origin VALUES(?)').run(projectId);
    }else if(!tables.some(t=>t.name==='installation_origin')||db.prepare('SELECT project_id FROM installation_origin').get()?.project_id!==projectId){
      throw new Problem(409,'已有数据库与此次安装记录不符，请核对原项目资料');
    }
    db.exec('COMMIT');
  }finally{if(db.isTransaction)db.exec('ROLLBACK');db.close();}
}
function parse(row) { return row && {...JSON.parse(row.data),id:row.id,kind:row.kind,rev:row.rev}; }
export function list(db) {return db.prepare('SELECT * FROM records ORDER BY rowid').all().map(parse);}
export function read(db,id,rev) {
  if (rev === undefined) return parse(db.prepare('SELECT * FROM records WHERE id=?').get(id));
  const row=db.prepare('SELECT data FROM history WHERE id=? AND rev=?').get(id,Number(rev));
  return row && JSON.parse(row.data);
}
export const transitions = { '待处理':['进行中'], '进行中':['待确认','待处理'], '待确认':['已完成','进行中'], '已完成':[] };
const allowed=new Set(['title','note','owner','state','refs']);
const handledRecord=prefix=>`CASE WHEN json_valid(json_extract(${prefix}.data,'$.note')) THEN json_extract(json_extract(${prefix}.data,'$.note'),'$.handling.schema')=1 ELSE 0 END`;
export const feedbackGuardSql=[
  `CREATE TRIGGER feedback_receipt_insert BEFORE INSERT ON records WHEN NEW.kind='reviews' AND (${handledRecord('NEW')}) BEGIN SELECT CASE WHEN COALESCE((SELECT enabled FROM feedback_write_guard WHERE slot=1),0)<>1 THEN RAISE(ABORT,'请使用支持反馈回执的当前运行时') END; END`,
  `CREATE TRIGGER feedback_receipt_update BEFORE UPDATE ON records WHEN OLD.kind='reviews' AND ((${handledRecord('OLD')}) OR (${handledRecord('NEW')})) BEGIN SELECT CASE WHEN COALESCE((SELECT enabled FROM feedback_write_guard WHERE slot=1),0)<>1 THEN RAISE(ABORT,'请使用支持反馈回执的当前运行时') END; END`
];
export function ensureFeedbackGuard(db){db.exec('CREATE TABLE IF NOT EXISTS feedback_write_guard(slot INTEGER PRIMARY KEY CHECK(slot=1),enabled INTEGER NOT NULL CHECK(enabled IN(0,1))); INSERT OR IGNORE INTO feedback_write_guard VALUES(1,0)');for(const sql of feedbackGuardSql)db.exec(sql.replace('CREATE TRIGGER ','CREATE TRIGGER IF NOT EXISTS '));}
const controlChanged="json_extract(OLD.data,'$.taskControl') IS NOT json_extract(NEW.data,'$.taskControl')";
export const taskControlGuardSql=[
 `CREATE TRIGGER task_control_insert BEFORE INSERT ON records WHEN NEW.kind='tasks' AND json_type(NEW.data,'$.taskControl') IS NOT NULL AND NOT EXISTS(SELECT 1 FROM records WHERE id=NEW.id) BEGIN SELECT CASE WHEN COALESCE((SELECT enabled FROM task_control_write_guard WHERE slot=1),0)<>1 THEN RAISE(ABORT,'请使用支持任务暂停回执的当前运行时') END; END`,
 `CREATE TRIGGER task_control_update BEFORE UPDATE ON records WHEN OLD.kind='tasks' AND (${controlChanged}) BEGIN SELECT CASE WHEN COALESCE((SELECT enabled FROM task_control_write_guard WHERE slot=1),0)<>1 THEN RAISE(ABORT,'请使用支持任务暂停回执的当前运行时') END; END`,
 `CREATE TRIGGER task_paused_execution BEFORE UPDATE ON records WHEN OLD.kind='tasks' AND json_extract(OLD.data,'$.taskControl.paused')=1 AND (${['state','artifact','claimedInputs','refs','requiresDelivery'].map(key=>`json_extract(OLD.data,'$.${key}') IS NOT json_extract(NEW.data,'$.${key}')`).join(' OR ')}) BEGIN SELECT RAISE(ABORT,'任务已暂停，请先明确恢复再推进或交付'); END`
];
export function ensureTaskControlGuard(db){db.exec('CREATE TABLE IF NOT EXISTS task_control_write_guard(slot INTEGER PRIMARY KEY CHECK(slot=1),enabled INTEGER NOT NULL CHECK(enabled IN(0,1))); INSERT OR IGNORE INTO task_control_write_guard VALUES(1,0)');for(const sql of taskControlGuardSql)db.exec(sql.replace('CREATE TRIGGER ','CREATE TRIGGER IF NOT EXISTS '));}
export const taskNextGuardSql=[
 `CREATE TRIGGER task_next_insert BEFORE INSERT ON records WHEN NEW.kind='tasks' AND json_type(NEW.data,'$.taskNext') IS NOT NULL AND NOT EXISTS(SELECT 1 FROM records WHERE id=NEW.id) BEGIN SELECT CASE WHEN COALESCE((SELECT enabled FROM task_next_write_guard WHERE slot=1),0)<>1 THEN RAISE(ABORT,'请使用支持下一行动回执的当前运行时') END; END`,
 `CREATE TRIGGER task_next_update BEFORE UPDATE ON records WHEN OLD.kind='tasks' AND (json_extract(OLD.data,'$.taskNext') IS NOT json_extract(NEW.data,'$.taskNext')) BEGIN SELECT CASE WHEN COALESCE((SELECT enabled FROM task_next_write_guard WHERE slot=1),0)<>1 THEN RAISE(ABORT,'请使用支持下一行动回执的当前运行时') END; END`
];
export function ensureTaskNextGuard(db){db.exec('CREATE TABLE IF NOT EXISTS task_next_write_guard(slot INTEGER PRIMARY KEY CHECK(slot=1),enabled INTEGER NOT NULL CHECK(enabled IN(0,1))); INSERT OR IGNORE INTO task_next_write_guard VALUES(1,0)');for(const sql of taskNextGuardSql)db.exec(sql.replace('CREATE TRIGGER ','CREATE TRIGGER IF NOT EXISTS '));}
export function save(db,catalog,input,options={}){
  if(!options.feedbackHandling&&!options.taskControl&&!options.taskAction)return saveRecord(db,catalog,input,options);
  if([options.feedbackHandling,options.taskControl,options.taskAction].filter(Boolean).length>1)throw new Problem(400,'一次动作只能修改一种专用回执');
  const guard=options.taskAction?'task_next_write_guard':options.taskControl?'task_control_write_guard':'feedback_write_guard';
  const nested=db.isTransaction;if(!nested)db.exec('BEGIN IMMEDIATE');
  try{db.exec('UPDATE '+guard+' SET enabled=1 WHERE slot=1');const result=saveRecord(db,catalog,input,options);db.exec('UPDATE '+guard+' SET enabled=0 WHERE slot=1');if(!nested)db.exec('COMMIT');return result;}
  catch(error){db.exec('UPDATE '+guard+' SET enabled=0 WHERE slot=1');if(!nested&&db.isTransaction)db.exec('ROLLBACK');throw error;}
}
function saveRecord(db, catalog, input, {decision=false,trialDecision,attachment,basis,otherBasis,testReceipt=false,harborRetest=false,imported=false,deliveryAcknowledgement=false,artifactChoice=false,feedbackHandling=false,taskControl=false,taskAction=false}={}) {
  if (!input || typeof input!=='object') throw new Problem(400,'缺少提交');
  const {requestId,id,kind,expected,patch}=input;
  if(typeof requestId!=='string'||!requestId.trim()||requestId.length>180||typeof id!=='string'||!id.trim()||id.length>180||!Number.isSafeInteger(expected)||expected<0||!patch||typeof patch!=='object'||Array.isArray(patch)||!Object.keys(patch).length) throw new Problem(400,'请提供请求标识、对象、修订及改动');
  if(id.startsWith('rfile:')&&!imported)throw new Problem(409,'该修订来自项目原文，请从原文件修改并重新登记');
  const fields=new Set(allowed);if(imported)fields.add('sourceLocator');
  if(taskControl&&kind==='tasks'){if(Object.keys(patch).length!==1||!patch.taskControl||patch.taskControl.schema!==1)throw new Problem(400,'暂停控制只修改自身回执');fields.add('taskControl');}
  if(taskAction&&kind==='tasks'){if(Object.keys(patch).length!==1||!patch.taskNext||patch.taskNext.schema!==1)throw new Problem(400,'下一行动只修改自身回执');fields.add('taskNext');}
  if(deliveryAcknowledgement&&kind==='tasks')fields.add('deliveryAcknowledgements');
  if(decision){fields.add('origin');fields.add('choice');}
  if(kind==='tasks')for(const k of ['estimateMinutes','spentMinutes','requiresDelivery','budgetId','milestoneId','phase','area','priority'])fields.add(k);
  if(kind==='decisions'){fields.add('nextAction');fields.add('shareConclusion');}
  if(kind==='level')fields.add('rule');
  if(testReceipt&&kind==='checks')fields.add('passed');
  if(kind==='goals'){fields.add('nextJudgment');fields.add('gateTask');fields.add('gateCases');}
  if(kind==='cases')fields.add('intervalCases');
  if(kind==='budget')fields.add('capacityMinutes');
  if(!Object.hasOwn(catalog.modules,kind) || Object.keys(patch).some(k=>!fields.has(k))) throw new Problem(400,'模块或字段未登记');
  for (const [key,value] of Object.entries(patch)) {
    if(key==='taskNext'&&taskAction){if(typeof value!=='object'||Array.isArray(value))throw new Problem(400,'下一行动回执无效');}
    else if(key==='taskControl'&&taskControl){
      if(typeof value!=='object'||Array.isArray(value))throw new Problem(400,'任务暂停回执无效');
    }else if(key==='deliveryAcknowledgements'&&deliveryAcknowledgement){
      if(!Array.isArray(value)||value.some(item=>typeof item?.id!=='string'||!Number.isSafeInteger(item.rev)||item.rev<1||!Number.isFinite(Date.parse(item.at))))throw new Problem(400,'交付关注记录无效');
    }else if(key==='sourceLocator'&&imported){if(typeof value?.path!=='string'||(value.paragraph!==null&&!Number.isSafeInteger(value.paragraph)))throw new Problem(400,'原文位置无效');}
    else if(key==='shareConclusion'){if(typeof value!=='boolean')throw new Problem(400,'请指定是否交给关联项目');}
    else if(key==='passed'&&testReceipt){if(typeof value!=='boolean')throw new Problem(400,'验证结果无效');}
    else if(key==='intervalCases'){
      const interval=v=>Array.isArray(v)&&v.length===2&&v.every(n=>Number.isSafeInteger(n)&&n>=0&&n<=86400000)&&v[0]<=v[1];
      if(!Array.isArray(value)||!value.length||value.length>100||!value.every(r=>r&&interval(r.input)&&interval(r.expected)&&Number.isInteger(r.offset)&&Math.abs(r.offset)<=60000))throw new Problem(400,'字幕复现用例需要有效的输入区间、偏移和预期区间');
    }else if(key==='rule'){
      if(!validRule(value))throw new Problem(400,'门心或触发距离超出范围');
    }else if(['estimateMinutes','spentMinutes','capacityMinutes'].includes(key)){
      if(!validMinutes(value))throw new Problem(400,'工时应为非负整数分钟');
    }else if(key==='requiresDelivery'){
      if(!Array.isArray(value))throw new Problem(400,'前置任务应为清单');
    }else if(key==='origin'&&decision){
      if(!value||typeof value.projectId!=='string'||typeof value.id!=='string'||!Number.isSafeInteger(value.rev)||value.rev<1)throw new Problem(400,'决定缺少来源修订');
    }else if(key==='refs'){
      if(!Array.isArray(value)||value.some(r=>!r||typeof r.id!=='string'||!Number.isSafeInteger(r.rev)||r.rev<1))throw new Problem(400,'引用需要对象和版本');
    }else if(typeof value!=='string'||value.length>30000) throw new Problem(400,'字段值不合法');
  }
  const content=[id,kind,expected,Object.entries(patch).sort(([a],[b])=>a.localeCompare(b))];
  if(attachment)content.push(attachment.hash,attachment.name);
  const digest=createHash('sha256').update(JSON.stringify(content)).digest('hex');
  const nested=db.isTransaction,commit=nested?'RELEASE record_write':'COMMIT';
  db.exec(nested?'SAVEPOINT record_write':'BEGIN IMMEDIATE');
  try {
    const prior=db.prepare('SELECT digest,result FROM receipts WHERE key=?').get(requestId);
    if(prior) {
      if(prior.digest!==digest)throw new Problem(409,'此请求标识已用于其他改动');
      db.exec(commit); return JSON.parse(prior.result);
    }
    if([basis,otherBasis].some(input=>input&&read(db,input.id)?.rev!==input.rev))throw new Problem(409,'输入修订已更新，请重新核对');
    const old=read(db,id);
    if(kind==='tasks'&&old?.taskControl?.paused&&(attachment||['state','refs','requiresDelivery'].some(key=>Object.hasOwn(patch,key)&&JSON.stringify(patch[key])!==JSON.stringify(old[key]))))throw new Problem(409,'任务已暂停，请先明确恢复再推进或交付');
    if(kind==='reviews'&&!feedbackHandling){
      const handled=value=>{try{return JSON.parse(value)?.handling?.schema===1;}catch{return false;}};
      if(handled(old?.note)||handled(patch.note))throw new Problem(409,'该意见已有处理回执，请从反馈处理入口继续');
    }
    if(kind==='reviews'&&!artifactChoice){
      const structured=value=>{try{return JSON.parse(value)?.type==='asset-review';}catch{return false;}};
      if(id.startsWith('asset-review:')||structured(old?.note)||structured(patch.note))throw new Problem(409,'请从资源选型入口维护用途和候选版本');
    }
    if(id.startsWith('harbor-feedback:')&&patch.state==='已完成'&&old?.state!=='已完成'&&!harborRetest)throw new Problem(409,'请试玩交回版本后确认复验');
    if((id.startsWith('gate:')||id.startsWith('srt-check:'))&&!testReceipt)throw new Problem(409,'请通过实际回归生成验证回执');
    if(id.startsWith('trial:')&&!old&&!trialDecision)throw new Problem(409,'请从项目的试做决定建立任务');
    if(trialDecision){
      const current=read(db,trialDecision.id);
      if(current?.rev!==trialDecision.rev||current.choice!=='试做')throw new Problem(409,'试做决定已变化');
    }
    if(old&&id.startsWith('trial:')&&Object.hasOwn(patch,'refs'))throw new Problem(409,'试做来源引用固定');
    if((old?.origin||id.startsWith('adoption:'))&&!decision)throw new Problem(409,'请在关联工作流中修订项目处置');
    if((old?.rev??0)!==expected)throw new Problem(409,'来源已更新，请对照新版后再保存');
    if(old&&old.kind!==kind)throw new Problem(400,'对象类型不符');
    const data={title:'',note:'',owner:'',state:'待处理',refs:[],...old,...patch};
    if(attachment){
      db.exec('CREATE TABLE IF NOT EXISTS attachments(hash TEXT PRIMARY KEY, bytes BLOB NOT NULL)');
      db.prepare('INSERT OR IGNORE INTO attachments VALUES(?,?)').run(attachment.hash,attachment.bytes);
      data.artifact={hash:attachment.hash,name:attachment.name,size:attachment.bytes.length};
    }
    if(!data.title.trim()||!Object.hasOwn(transitions,data.state))throw new Problem(400,'标题或状态无效');
    if(!old&&data.state!=='待处理'||old&&data.state!==old.state&&!transitions[old.state].includes(data.state))throw new Problem(409,'当前事项不能这样流转');
    for(const ref of data.refs)if(!read(db,ref.id,ref.rev))throw new Problem(400,'引用的原版本不可用');
    if(kind==='decisions'&&Object.hasOwn(data,'nextAction')){
      const [discussion,...candidates]=data.refs;
      if(!data.note.trim()||!data.nextAction.trim()||!discussion||read(db,discussion.id,discussion.rev)?.kind!=='sessions'||!candidates.length)throw new Problem(400,'讨论结论需要依据、下一步、讨论及候选修订');
      const seen=new Set();
      for(const ref of candidates){
        const idea=read(db,ref.id,ref.rev);
        if(seen.has(ref.id)||idea.kind!=='ideas'||!idea.refs.some(link=>link.id===discussion.id))throw new Problem(400,'候选必须来自同一次讨论且不可重复');
        seen.add(ref.id);
      }
    }
    delete data.id; delete data.kind; delete data.rev;
    if(kind==='goals'&&data.gateTask){
      if(read(db,data.gateCases)?.kind!=='cases'||read(db,data.gateTask)?.kind!=='tasks')throw new Problem(400,'缺少对应的候选任务或复现用例');
      if(['待确认','已完成'].includes(data.state)){
        const dep=read(db,data.gateTask),cases=read(db,data.gateCases),check=read(db,['gate',dep.id,dep.rev,cases.id,cases.rev].join(':'));
        if(!check?.passed||!dep.artifact||!['待确认','已完成'].includes(dep.state))throw new Problem(409,'当前候选版尚无通过的回归');
        data.refs=[{id:check.id,rev:check.rev}];
      }
    }
    if(old?.gateTask&&(data.gateTask!==old.gateTask||data.gateCases!==old.gateCases))throw new Problem(409,'保留既有里程碑的验收依据');
    if(kind==='tasks'){
      if(Object.hasOwn(patch,'milestoneId')&&(!old?.milestoneRev||patch.milestoneId!==old.milestoneId)){
        if(data.milestoneId){
          const milestone=read(db,data.milestoneId);
          if(milestone?.kind!=='goals')throw new Problem(400,'找不到所选里程碑');
          data.milestoneRev=milestone.rev;
        }else delete data.milestoneRev;
      }
      if(Object.hasOwn(patch,'priority')&&!['','优先','常规','稍后'].includes(patch.priority))throw new Problem(400,'排序优先级无效');
      for(const k of ['phase','area'])if(Object.hasOwn(patch,k)&&patch[k].length>80)throw new Problem(400,'阶段与模块名称最多 80 字');
      if(old&&id.startsWith('srt-issue:')){
        if(data.refs[0]?.id!==old.refs[0]?.id||data.refs[0]?.rev!==old.refs[0]?.rev)throw new Problem(409,'修复问题的原始用例固定');
        if(['待确认','已完成'].includes(data.state)){
          const check=data.refs[1]&&read(db,data.refs[1].id,data.refs[1].rev);
          if(!check?.id.startsWith('srt-check:')||!check.passed||!check.artifact||check.refs[0]?.id!==data.refs[0].id)throw new Problem(409,'需要同一输入的通过输出');
        }
      }
      if(Object.hasOwn(patch,'budgetId')&&patch.budgetId!==''&&read(db,patch.budgetId)?.kind!=='budget')throw new Problem(400,'找不到对应预算');
      if(Object.hasOwn(patch,'requiresDelivery')){
        if(old&&old.state!=='待处理')throw new Problem(409,'任务开始后须保留领取时的依赖');
        try{validateNeeds(id,patch.requiresDelivery,key=>read(db,key));}catch(e){throw new Problem(400,e.message);}
      }
      if(old?.state==='待处理'&&data.state==='进行中'){
        const inputs=dependencyStatus(data,key=>read(db,key));
        if(inputs.some(item=>!item.ready))throw new Problem(409,'仍有前置任务未交付文件');
        if(inputs.length)data.claimedInputs=inputs.map(item=>({id:item.id,rev:item.rev}));
        else delete data.claimedInputs;
      }
      if(old?.state==='待确认'&&data.state==='进行中'&&!attachment)delete data.artifact;
    }
    const rev=expected+1, result={...data,id,kind,rev};
    db.prepare('INSERT INTO records VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET rev=excluded.rev,data=excluded.data').run(id,kind,rev,JSON.stringify(data));
    db.prepare('INSERT INTO history VALUES(?,?,?)').run(id,rev,JSON.stringify(result));
    db.prepare('INSERT INTO receipts VALUES(?,?,?)').run(requestId,digest,JSON.stringify(result));
    db.exec(commit);
    return result;
  } catch(error) {db.exec(nested?'ROLLBACK TO record_write; RELEASE record_write':'ROLLBACK');throw error;}
}
export function newRecord(db,catalog,kind,title,note='',refs=[]) {
  return save(db,catalog,{id:randomUUID(),requestId:randomUUID(),kind,expected:0,patch:{title,note,refs}});
}
