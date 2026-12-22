import {inspectSources} from './install-plan.mjs';
import {readFileSync,statSync} from 'node:fs';
import {join,basename} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {catalog,home,loadConfig} from './instance.mjs';
import {read,save,Problem} from './store.mjs';
import {correctSrt} from './caption-tool.mjs';

const hash=data=>createHash('sha256').update(data).digest('hex');
const reference=row=>({id:row.id,rev:row.rev});
const packaged='demo:三句字幕.srt';
function inputs(root,config){
  const files=inspectSources(root).filter(file=>file.toLowerCase().endsWith('.srt'));
  return files.length?files:config.demo?[packaged]:[];
}
export function captionInputs(root){
  const config=loadConfig(root);
  if(config.preset!=='software-fix')throw new Problem(409,'需要字幕修复预设');
  return inputs(root,config);
}
function sourceFile(root,name){
  const choices=captionInputs(root);
  if(!choices.includes(name))throw new Problem(400,'请从项目中的 SRT 输入选择');
  const path=name===packaged?join(home,'caption-demo.srt'):join(root,name);
  if(statSync(path).size>24000)throw new Problem(400,'单个字幕输入最多 24 KB');
  const bytes=readFileSync(path);
  return {source:bytes.toString('utf8'),name:name===packaged?'三句字幕.srt':name,bytes,digest:hash(bytes)};
}
export function previewCaption(root,name,offset){
  const src=sourceFile(root,name);
  try{return {digest:src.digest,before:correctSrt(src.source,'v1',offset).rows,after:correctSrt(src.source,'v2',offset).rows};}
  catch(e){throw new Problem(400,e.message);}
}
export function recordCaption(root,db,{name,version,offset,digest}){
  const c=loadConfig(root);
  if(!['cases','versions','checks','tasks'].every(kind=>c.modules.includes(kind)))throw new Problem(409,'保存字幕复验需要用例、工具版本、验证记录和待办');
  const src=sourceFile(root,name);
  if(src.digest!==digest)throw new Problem(409,'输入文件已更新，请重新预览');
  if(!['v1','v2'].includes(version)||!Number.isSafeInteger(offset)||Math.abs(offset)>60000)throw new Problem(400,'版本或偏移无效');
  const toolPath=join(home,'caption-tool.mjs'),toolHash=hash(readFileSync(toolPath,'utf8').replaceAll('\r\n','\n'));
  const processResult=spawnSync(process.execPath,[toolPath],{encoding:'utf8',input:JSON.stringify({source:src.source,version,offset}),timeout:5000,windowsHide:true});
  if(processResult.error||processResult.status!==0)throw new Problem(400,processResult.stderr?.trim()||'字幕工具未返回结果');
  const result=JSON.parse(processResult.stdout),outBytes=Buffer.from(result.srt);
  const passed=result.rows.every(r=>r.input.every((t,i)=>r.actual[i]===Math.max(0,t+offset)));
  const put=(id,kind,patch,extra={})=>save(db,catalog,{id,kind,expected:0,requestId:id,patch},extra);
  const file=(bytes,name)=>({bytes,name,hash:hash(bytes)});
  const key=hash(JSON.stringify([src.name,src.digest,offset])).slice(0,32);
  const original=put('srt-case:'+key,'cases',{title:src.name+' · '+offset+' ms',note:'原始 SRT 与偏移量',intervalCases:result.rows.map(r=>({input:r.input,offset,expected:r.expected}))},{attachment:file(src.bytes,basename(src.name))});
  const tool=put('srt-tool:'+version+':'+toolHash.slice(0,24),'versions',{title:'字幕校正器 '+version,note:'执行文件 SHA-256 '+toolHash});
  const check=put('srt-check:'+key+':'+tool.id,'checks',{title:src.name+' · '+version+' · '+(passed?'通过':'未通过'),note:result.rows.map(r=>r.input.join('–')+' → '+r.actual.join('–')).join('\n'),refs:[original,tool].map(reference),passed},{testReceipt:true,attachment:file(outBytes,passed?'校正字幕.srt':'旧版输出.srt')});
  const issueId='srt-issue:'+key;
  const issue=read(db,issueId)??put(issueId,'tasks',{title:'核对 '+src.name+' 的字幕偏移',note:'按相同输入和偏移复验，保留两版输出。',refs:[reference(original)]});
  return {check,issue,passed};
}
export function acceptCaption(root,db,{id,rev,checkId}){
  const config=loadConfig(root);if(config.preset!=='software-fix'||!config.modules.includes('tasks'))throw new Problem(409,'当前未启用字幕修复待办');
  const issue=read(db,id,rev),check=read(db,checkId);
  if(!issue?.id.startsWith('srt-issue:')||!check?.id.startsWith('srt-check:')||!check.passed||!check.artifact||issue.refs[0]?.id!==check.refs[0]?.id)throw new Problem(409,'需要同一输入和偏移的通过输出');
  const state=({'待处理':'进行中','进行中':'待确认','待确认':'已完成'})[issue.state];
  if(!state)throw new Problem(409,'问题已闭合');
  return save(db,catalog,{id,kind:'tasks',expected:rev,requestId:'srt-accept:'+id+':'+rev+':'+hash(checkId).slice(0,16),patch:{state,refs:[issue.refs[0],reference(check)]}});
}
