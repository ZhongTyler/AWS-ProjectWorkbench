import {createHash} from 'node:crypto';
import {catalog,loadConfig} from './instance.mjs';
import {Problem,read,save} from './store.mjs';
import {makeBuild} from './beacon-model.mjs';
const variants=['A','B'];
const ref=row=>({id:row.id,rev:row.rev});
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
function versionOf(row){return variants.find(v=>row?.refs.some(r=>r.id==='beacon-'+v));}
function requireDemo(root,kind){
  const config=loadConfig(root);
  if(!config.demo||!config.modules.includes(kind))throw new Problem(409,'请从已启用的信标示例进入');
}
export function seedBeacon(db){
  for(const v of variants)save(db,catalog,{id:'beacon-'+v,kind:'assets',requestId:'seed-beacon-'+v,expected:0,
    patch:{title:'远景信标 '+v,note:v==='A'?'持续亮光':'每秒两次短脉冲'}});
  save(db,catalog,{id:'beacon-review',kind:'reviews',expected:0,requestId:'seed-beacon-review',patch:{title:'港口远景信标选型',note:'在游戏内尺寸比较亮光，确认远景使用范围。'}});
  pack(db,'A',0);
}
export function beaconStatus(db){
  const review=read(db,'beacon-review'),build=read(db,'beacon-build');
  if(!review||!build)throw new Problem(404,'该项目没有信标示例资料');
  return {review,build,choice:versionOf(review)??null,installed:versionOf(build)};
}
export function pickBeacon(root,db,input){
  requireDemo(root,'reviews');
  if(!variants.includes(input.variant))throw new Problem(400,'请选择一个信标版本');
  const asset=read(db,'beacon-'+input.variant,1);
  return save(db,catalog,{id:'beacon-review',kind:'reviews',expected:input.expected,requestId:input.requestId,patch:{
    title:'港口远景信标选型',note:'用途：港口远景。采用 '+input.variant+'。',refs:[ref(asset)]}});
}
function pack(db,v,expected,review,art){
  const source=read(db,'beacon-'+v,1),bytes=Buffer.from(makeBuild(v,art?.color),'utf8'),h=hash(bytes);
  return save(db,catalog,{id:'beacon-build',kind:'installs',expected,requestId:['beacon-pack',v,expected,review?.rev??0,h].join(':'),
    patch:{title:'码头试玩包 · 信标 '+v,note:'游戏内远景使用 '+v+'。',refs:[ref(source),...(review?[ref(review)]:[]),...(art?[art.input]:[])]}},
    {attachment:{name:'雾港信号-'+v+'.html',hash:h,bytes},basis:review&&ref(review),otherBasis:art?.claim});
}
export function packBeacon(root,db,reviewRev,buildRev){
  requireDemo(root,'installs');
  const review=read(db,'beacon-review',reviewRev),v=versionOf(review);
  if(!v)throw new Problem(409,'该审阅修订尚未选定信标');
  let art;
  const task=read(db,'beacon-code-task');
  if(task&&loadConfig(root).preset==='game-team'){
    if(task.state!=='进行中')throw new Problem(409,'程序需要先领取信标接入任务');
    const input=task.claimedInputs?.find(r=>r.id==='beacon-art-task');
    const asset=input&&read(db,input.id,input.rev)?.artifact;
    const blob=asset&&db.prepare('SELECT bytes FROM attachments WHERE hash=?').get(asset.hash);
    if(!blob||hash(blob.bytes)!==asset.hash)throw new Problem(409,'找不到领取时的美术产物');
    let payload;try{payload=JSON.parse(Buffer.from(blob.bytes).toString('utf8'));}catch{throw new Problem(400,'美术交付需要灯色 JSON');}
    if(payload?.variant!==v||typeof payload.color!=='string'||!/^#[0-9a-f]{6}$/i.test(payload.color))throw new Problem(400,'美术产物的版本或灯色不符');
    art={color:payload.color,input,claim:ref(task)};
  }
  return pack(db,v,buildRev,review,art);
}
