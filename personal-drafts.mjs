import {DatabaseSync} from 'node:sqlite';
import {existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash,randomBytes} from 'node:crypto';
import {Problem} from './store.mjs';

const secretName=project=>'wb_draft_'+project;
export const draftPath=project=>'/private-drafts/'+encodeURIComponent(project);
function token(req,project){
  const key=secretName(project)+'=';
  const value=(req.headers.cookie??'').split(';').map(part=>part.trim()).find(part=>part.startsWith(key))?.slice(key.length);
  return /^[0-9a-f]{48}$/.test(value??'')?value:null;
}
export function bootstrapDraftCookie(project){
  return secretName(project)+'='+randomBytes(24).toString('hex')+'; Path='+draftPath(project)+'; HttpOnly; SameSite=Strict; Max-Age=31536000';
}
export function draftOwner(req,project){const secret=token(req,project);return secret&&createHash('sha256').update(secret).digest('hex');}
function database(root,write){
  const dir=join(root,'workbench','.private'),path=join(dir,'drafts.sqlite');
  if(!write&&!existsSync(path))return null;
  if(write){mkdirSync(dir,{recursive:true});const ignore=join(dir,'.gitignore');try{writeFileSync(ignore,'*\n',{flag:'wx'});}catch(e){if(e.code!=='EEXIST')throw e;}}
  const db=new DatabaseSync(path,{readOnly:!write});db.exec('PRAGMA busy_timeout=5000');
  if(write)db.exec('CREATE TABLE IF NOT EXISTS drafts(owner TEXT,slot TEXT,rev INTEGER NOT NULL,body TEXT NOT NULL,PRIMARY KEY(owner,slot))');
  return db;
}
export const privateFormFormat='workbench-private-form-1';
export const privateFileLimit=16*1024*1024;
const fileKey=key=>typeof key==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(key);
function fileMetadata(db,owner,key){
  if(!fileKey(key)||!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='draft_files'").get())throw new Problem(404,'未找到本浏览器的暂存文件');
  const row=db.prepare('SELECT name,hash,length(bytes) AS size FROM draft_files WHERE owner=? AND key=?').get(owner,key);if(!row)throw new Problem(404,'未找到本浏览器的暂存文件');return {key,...row};
}
export function stagePrivateFile(root,owner,key,name,bytes){
  if(!fileKey(key)||typeof name!=='string'||!name.trim()||name.length>180||/[\\/\x00-\x1f]/.test(name)||!bytes.length||bytes.length>privateFileLimit)throw new Problem(400,'暂存文件需有效名称、身份及1字节至16 MiB的原件');
  const db=database(root,true);owner=scopedOwner(owner,privateFormFormat);const hash=createHash('sha256').update(bytes).digest('hex');
  try{db.exec('CREATE TABLE IF NOT EXISTS draft_files(owner TEXT,key TEXT,name TEXT,hash TEXT,bytes BLOB,PRIMARY KEY(owner,key))');db.exec('BEGIN IMMEDIATE');const prior=db.prepare('SELECT name,hash,bytes FROM draft_files WHERE owner=? AND key=?').get(owner,key);if(prior&&(prior.name!==name||prior.hash!==hash||createHash('sha256').update(prior.bytes).digest('hex')!==hash))throw new Problem(409,'暂存文件身份已用于其他字节或名称');if(!prior)db.prepare('INSERT INTO draft_files VALUES(?,?,?,?,?)').run(owner,key,name,hash,bytes);db.exec('COMMIT');return {key,name,hash,size:bytes.length};}catch(error){if(db.isTransaction)db.exec('ROLLBACK');throw error;}finally{db.close();}
}
export function privateFile(root,owner,key){
  const db=database(root,false);if(!db)throw new Problem(404,'未找到本浏览器的暂存文件');owner=scopedOwner(owner,privateFormFormat);
  try{const meta=fileMetadata(db,owner,key),row=db.prepare('SELECT bytes FROM draft_files WHERE owner=? AND key=?').get(owner,key);if(createHash('sha256').update(row.bytes).digest('hex')!==meta.hash)throw new Problem(409,'暂存文件字节与摘要不符，请保全后核对');return {...meta,bytes:row.bytes};}finally{db.close();}
}
function scopedOwner(owner,format){
  if(format===undefined||format===null)return owner;
  if(format!==privateFormFormat)throw new Problem(400,'草稿格式不支持');
  return 'forms:'+owner;
}
function validateForm(draft,catalog){
  const types={'task-next':['tasks','tasks'],'task-control':['tasks','tasks'],'feedback-verdict':['reviews','reviews'],'harbor-capture':['tasks','builds'],'task-feedback':['reviews','reviews'],'research-comment':['reviews','drafts'],'team-time':['tasks','budget'],'level-rule':['level','level'],'brainstorm-resume':['sessions','sessions'],'brainstorm-idea':['ideas','ideas'],'brainstorm-conclusion':['decisions','decisions'],'asset-choice':['reviews','compare'],'project-opinion':['links','links']};
  types['native-atlas-review']=['reviews','reviews'];
  const contract=draft?.type==='artifact-upload'&&['assets','builds','installs'].includes(draft.kind)?[draft.kind,draft.kind]:types[draft?.type],text=(value,max=30000)=>typeof value==='string'&&value.length<=max;
  const shape=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
  const refs=value=>Array.isArray(value)&&value.length<=200&&value.every(ref=>shape(ref,['id','rev'])&&text(ref.id,180)&&ref.id&&Number.isSafeInteger(ref.rev)&&ref.rev>0)&&new Set(value.map(ref=>JSON.stringify(ref))).size===value.length;
  if(!shape(draft,['id','kind','baseRev','type','area','title','data'])||!contract||draft.kind!==contract[0]||draft.area!==contract[1]||!Object.hasOwn(catalog.modules,draft.kind)||!text(draft.id,['project-opinion','native-atlas-review'].includes(draft.type)?500:180)||!draft.id||!Number.isSafeInteger(draft.baseRev)||(draft.type==='artifact-upload'?draft.baseRev<0:['project-opinion','harbor-capture','native-atlas-review'].includes(draft.type)?draft.baseRev!==0:draft.baseRev<1)||!text(draft.title,500))throw new Problem(400,'专业草稿来源或类型无效');
  const data=draft.data;if(!data||!text(data.requestId,150)||!data.requestId)throw new Problem(400,'专业草稿请求身份无效');
  let valid=false;
  if(draft.type==='native-atlas-review')valid=shape(data,['module','taskId','sourceRev','accessRevision','assetId','versionId','versionKey','decision','scope','note','actor','requestId','submitted'])&&text(data.module,200)&&data.module&&text(data.taskId,1800)&&data.taskId&&text(data.assetId,200)&&data.assetId&&text(data.versionId,200)&&data.versionId&&[data.sourceRev,data.accessRevision,data.versionKey].every(value=>/^[a-f0-9]{64}$/.test(value))&&['adopted','revise','rejected'].includes(data.decision)&&text(data.scope,1000)&&text(data.note,12000)&&text(data.actor,100)&&typeof data.submitted==='boolean'&&draft.id===JSON.stringify([data.module,data.assetId,data.sourceRev]);
  if(draft.type==='research-comment')valid=shape(data,['note','requestId'])&&text(data.note);
  if(draft.type==='task-feedback')valid=shape(data,['note','choice','requestId'])&&text(data.note)&&['通过','需要修改'].includes(data.choice);
  if(draft.type==='feedback-verdict')valid=shape(data,['note','choice','requestId','task','finishTask'])&&text(data.note,10000)&&['通过','需要修改'].includes(data.choice)&&refs([data.task])&&typeof data.finishTask==='boolean';
  if(draft.type==='task-next')valid=shape(data,['target','actor','action','reason','recordedBy','requestId'])&&['user','owner','external','unknown'].includes(data.target)&&text(data.actor,180)&&text(data.action,2000)&&text(data.reason,2000)&&text(data.recordedBy,180);
  if(draft.type==='task-control')valid=shape(data,['action','reason','actor','requestId'])&&['pause','resume'].includes(data.action)&&text(data.reason,2000)&&text(data.actor,180);
  if(draft.type==='artifact-upload')valid=shape(data,['title','file','requestId'])&&text(data.title,500)&&(data.file===null||shape(data.file,['key','name','size','hash'])&&fileKey(data.file.key)&&text(data.file.name,180)&&data.file.name&&!/[\\/\x00-\x1f]/.test(data.file.name)&&Number.isSafeInteger(data.file.size)&&data.file.size>0&&data.file.size<=privateFileLimit&&/^[a-f0-9]{64}$/.test(data.file.hash));
  if(draft.type==='harbor-capture'){
    valid=shape(data,['key','version','x','y','note','goal','png','requestId'])&&text(data.key,80)&&/^[-a-z0-9]{12,80}$/i.test(data.key)&&draft.id==='capture:'+data.key&&[1,2].includes(data.version)&&text(data.note,2000)&&(data.goal===null||refs([data.goal]))&&(data.x===null&&data.y===null&&data.png===null||Number.isInteger(data.x)&&data.x>=0&&data.x<240&&Number.isInteger(data.y)&&data.y>=0&&data.y<112&&text(data.png,160000)&&/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(data.png));
    if(valid&&data.png){const bytes=Buffer.from(data.png.split(',')[1],'base64');valid=bytes.length>=45&&bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a'&&bytes.toString('ascii',12,16)==='IHDR'&&bytes.readUInt32BE(16)===240&&bytes.readUInt32BE(20)===112&&bytes.subarray(-8).toString('hex')==='49454e44ae426082';}
  }
  if(draft.type==='team-time')valid=shape(data,['estimateMinutes','spentMinutes','requestId'])&&text(data.estimateMinutes,30)&&text(data.spentMinutes,30);
  if(draft.type==='level-rule')valid=shape(data,['value','center','requestId'])&&text(data.value,30)&&Number.isFinite(data.center);
  if(draft.type==='brainstorm-resume')valid=shape(data,['next','refs','requestId'])&&text(data.next)&&refs(data.refs);
  if(draft.type==='brainstorm-idea')valid=shape(data,['id','title','note','requestId'])&&text(data.id,180)&&data.id&&text(data.title,500)&&text(data.note);
  if(draft.type==='brainstorm-conclusion')valid=shape(data,['id','title','note','nextAction','shared','refs','requestId'])&&text(data.id,180)&&data.id&&text(data.title,500)&&text(data.note)&&text(data.nextAction)&&typeof data.shared==='boolean'&&refs(data.refs);
  if(draft.type==='asset-choice')valid=shape(data,['selected','purpose','note','selectedChoice','key','requestId'])&&Array.isArray(data.selected)&&data.selected.length<=2&&data.selected.every(ref=>shape(ref,['id','rev','head'])&&text(ref.id,180)&&ref.id&&Number.isSafeInteger(ref.rev)&&ref.rev>0&&Number.isSafeInteger(ref.head)&&ref.head>0)&&new Set(data.selected.map(ref=>JSON.stringify([ref.id,ref.rev]))).size===data.selected.length&&text(data.purpose,500)&&text(data.note,4000)&&[0,1].includes(data.selectedChoice)&&text(data.key,100)&&data.key;
  if(draft.type==='project-opinion')valid=shape(data,['source','id','rev','original','expected','note','seen','choice','requestId'])&&text(data.source,180)&&data.source&&text(data.id,180)&&data.id&&Number.isSafeInteger(data.rev)&&data.rev>0&&Number.isSafeInteger(data.expected)&&data.expected>=0&&Number.isSafeInteger(data.seen)&&data.seen>=0&&text(data.original)&&text(data.note)&&['','试做','搁置'].includes(data.choice)&&draft.id===JSON.stringify([data.source,data.id]);
  if(!valid)throw new Problem(400,'专业草稿字段无效');
}
function validateRecordDraft(draft,catalog){
  if(!draft||typeof draft.id!=='string'||!draft.id||draft.id.length>180||!Object.hasOwn(catalog.modules,draft.kind)||!Number.isSafeInteger(draft.baseRev)||draft.baseRev<0)throw new Problem(400,'草稿缺少来源');
  const fields=['title','owner','state','note'];
  if(!draft.patch||Object.keys(draft.patch).length!==fields.length||!fields.every(k=>typeof draft.patch[k]==='string'&&draft.patch[k].length<=30000))throw new Problem(400,'草稿字段无效');
}
export function inspectPrivateDrafts(root,catalog,sourceRead){
  const db=database(root,false);if(!db)return;
  try{
    if(db.prepare('PRAGMA quick_check').get().quick_check!=='ok')throw Error('私有草稿库完整性检查失败');
    let number=0;for(const row of db.prepare('SELECT owner,slot,rev,body FROM drafts').iterate()){
      number++;try{
        if(typeof row.owner!=='string'||!row.owner||!/^[-a-f0-9]{36}$/i.test(row.slot)||!Number.isSafeInteger(row.rev)||row.rev<1)throw Error('标识或修订无效');
        const draft=JSON.parse(row.body);if(draft===null)continue;
        (row.owner.startsWith('forms:')?validateForm:validateRecordDraft)(draft,catalog);
        if(draft.baseRev&&!sourceRead(draft.id,draft.baseRev))throw Error('原依据不可读取');
        for(const ref of draft.data?.refs??[])if(!sourceRead(ref.id,ref.rev))throw Error('原候选依据不可读取');
        if(draft.type==='harbor-capture'&&draft.data.goal&&sourceRead(draft.data.goal.id,draft.data.goal.rev)?.kind!=='goals')throw Error('原里程碑依据不可读取');
        if(draft.type==='feedback-verdict'&&(sourceRead(draft.id,draft.baseRev)?.kind!=='reviews'||sourceRead(draft.data.task.id,draft.data.task.rev)?.kind!=='tasks'))throw Error('原复验意见或任务依据不可读取');
        if(['task-control','task-next'].includes(draft.type)&&sourceRead(draft.id,draft.baseRev)?.kind!=='tasks')throw Error('原暂停任务依据不可读取');
        for(const ref of draft.type==='asset-choice'?draft.data.selected:[])if(!sourceRead(ref.id,ref.rev)||!sourceRead(ref.id,ref.head))throw Error('原比较依据不可读取');
        if(draft.type==='artifact-upload'&&draft.data.file){const meta=fileMetadata(db,row.owner,draft.data.file.key);if(['key','name','hash','size'].some(key=>meta[key]!==draft.data.file[key]))throw Error('暂存文件依据不符');}
      }catch{throw Error('私有草稿第 '+number+' 条的格式或原依据无效；请保全后核对，不自动删除。');}
    }
    if(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='draft_files'").get())for(const file of db.prepare('SELECT owner,key,name,bytes,hash FROM draft_files').iterate())if(typeof file.owner!=='string'||!file.owner.startsWith('forms:')||!fileKey(file.key)||typeof file.name!=='string'||!file.name||file.name.length>180||/[\\/\x00-\x1f]/.test(file.name)||!file.bytes?.length||file.bytes.length>privateFileLimit||createHash('sha256').update(file.bytes).digest('hex')!==file.hash)throw Error('私有暂存文件字节或摘要无效；请保全后核对，不自动删除。');
  }finally{db.close();}
}
export function privateDrafts(root,owner,format){
  owner=scopedOwner(owner,format);
  const db=database(root,false);if(!db)return [];
  try{return db.prepare('SELECT slot,rev,body FROM drafts WHERE owner=? AND body<>? ORDER BY rowid DESC').all(owner,'null').map(r=>({slot:r.slot,rev:r.rev,draft:JSON.parse(r.body)}));}finally{db.close();}
}
export function writeDraft(root,owner,input,catalog){
  const {slot,expected,draft}=input??{};
  owner=scopedOwner(owner,input?.format);
  if(typeof slot!=='string'||!/^[-a-f0-9]{36}$/i.test(slot)||!Number.isSafeInteger(expected)||expected<0)throw new Problem(400,'草稿标识或修订无效');
  if(draft!==null){
    if(input.format===privateFormFormat)validateForm(draft,catalog);
    else validateRecordDraft(draft,catalog);
  }
  const db=database(root,true);
  try{
    db.exec('BEGIN IMMEDIATE');
    if(draft?.type==='artifact-upload'&&draft.data.file){const meta=fileMetadata(db,owner,draft.data.file.key);if(['key','name','hash','size'].some(key=>meta[key]!==draft.data.file[key]))throw new Problem(409,'草稿与暂存文件不匹配');}
    const row=db.prepare('SELECT rev,body FROM drafts WHERE owner=? AND slot=?').get(owner,slot);
    const body=JSON.stringify(draft);
    if(!row&&draft===null){db.exec('COMMIT');return {slot,rev:0};}
    if(row&&row.body===body){db.exec('COMMIT');return {slot,rev:row.rev};}
    if((row?.rev??0)!==expected)throw new Problem(409,'此草稿已有其他编辑');
    const rev=expected+1;
    db.prepare('INSERT INTO drafts VALUES(?,?,?,?) ON CONFLICT(owner,slot) DO UPDATE SET rev=excluded.rev,body=excluded.body').run(owner,slot,rev,body);
    db.exec('COMMIT');return {slot,rev};
  }catch(e){try{db.exec('ROLLBACK');}catch{}throw e;}finally{db.close();}
}
