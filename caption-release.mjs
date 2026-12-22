import {createHash} from 'node:crypto';
import {catalog,loadConfig} from './instance.mjs';
import {save,read,Problem} from './store.mjs';
import {shiftInterval} from './examples.mjs';
const pinned=row=>({id:row.id,rev:row.rev});
export function seedCaptionRelease(db){
  const add=(id,kind,patch)=>save(db,catalog,{id,kind,expected:0,requestId:'seed-'+id,patch});
  add('caption-dev','tasks',{title:'交回字幕校正候选版',owner:'开发',note:'交回 JSON，algorithm 取 offset-v1 或 offset-v2。'});
  add('caption-qa','tasks',{title:'复跑交付前字幕用例',owner:'验证',requiresDelivery:['caption-dev']});
  add('caption-cases','cases',{title:'提前半秒 · 零点和普通区间',intervalCases:[{input:[200,1200],offset:-500,expected:[0,700]},{input:[2200,3200],offset:-500,expected:[1700,2700]}],note:'200–1200 → 0–700；2200–3200 → 1700–2700。两例均按毫秒比较。'});
  add('caption-version','versions',{title:'字幕校正器候选版',note:'开发交回的 JSON 选择该次运行使用的算法版本。',refs:[{id:'caption-dev',rev:1}]});
  add('caption-goal','goals',{title:'字幕工具交付就绪',gateTask:'caption-dev',gateCases:'caption-cases',note:'以当前交付版本的两项回归为依据。'});
}
export function releaseState(db){
  const source=read(db,'caption-dev'),qa=read(db,'caption-qa'),cases=read(db,'caption-cases'),goal=read(db,'caption-goal');
  if(!goal||!source||!qa||!cases)throw new Problem(404,'没有字幕交付样例');
  const check=read(db,['gate',source.id,source.rev,cases.id,cases.rev].join(':'));
  return {source,qa,cases,goal,check,ready:!!check?.passed&&['待确认','已完成'].includes(source.state)};
}
export function runCaptionChecks(root,db){
  if(!loadConfig(root).modules.includes('checks'))throw new Problem(409,'验证模块已收起');
  const {source,qa,cases}=releaseState(db);
  if(qa.state!=='进行中'||!qa.claimedInputs?.some(r=>r.id===source.id&&r.rev===source.rev))throw new Problem(409,'验证人需要先领取当前候选版；旧任务可退回待处理再领取');
  if(!source.artifact||!['待确认','已完成'].includes(source.state))throw new Problem(409,'需要开发交回当前候选版');
  const blob=db.prepare('SELECT bytes FROM attachments WHERE hash=?').get(source.artifact.hash);
  if(!blob||createHash('sha256').update(blob.bytes).digest('hex')!==source.artifact.hash)throw new Problem(409,'候选版内容校验失败');
  let artifact;try{artifact=JSON.parse(Buffer.from(blob.bytes).toString('utf8'));}catch{throw new Problem(400,'候选版格式无效');}
  if(!['offset-v1','offset-v2'].includes(artifact?.algorithm))throw new Problem(400,'未知字幕算法');
  const results=cases.intervalCases.map(({input,expected,offset})=>{
    const actual=shiftInterval(input,offset,artifact.algorithm==='offset-v1');return {input,expected,actual,ok:actual.every((ms,j)=>ms===expected[j])};
  });
  const passed=results.every(r=>r.ok),id=['gate',source.id,source.rev,cases.id,cases.rev].join(':');
  return save(db,catalog,{id,expected:0,kind:'checks',requestId:id,patch:{title:artifact.algorithm+' · '+(passed?'通过':'未通过'),
    note:results.map(r=>r.input.join('–')+' → '+r.actual.join('–')+'（预期 '+r.expected.join('–')+'）').join('\n'),
    refs:[source,qa,cases,read(db,'caption-version')].map(pinned),passed}},{testReceipt:true,basis:pinned(source),otherBasis:pinned(cases)});
}
