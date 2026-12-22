import {captionInputs,previewCaption,recordCaption,acceptCaption} from './caption-fix.mjs';
import {releaseState,runCaptionChecks} from './caption-release.mjs';
import {moduleCanWrite} from './extensions.mjs';
import {Problem} from './store.mjs';
import {recordProbe} from './level-demo.mjs';
import {board,decide,ensureTask} from './handoff.mjs';

const fixModules=['timeline','cases','versions','checks','tasks'];
const releaseModules=['goals','versions','cases','checks','deps'];
export function readOperation(root,db,config,input,peers=new Map()){
  if(input.operation==='handoff')return board(root,db,peers);
  if(input.operation==='srt-inputs'||input.operation==='srt-preview'){
    if(config.preset!=='software-fix'||!config.modules.some(id=>fixModules.includes(id)))throw new Problem(409,'当前未启用字幕修复流程');
    return input.operation==='srt-inputs'?captionInputs(root):previewCaption(root,input.name,Number(input.offset));
  }
  if(input.operation==='caption'){
    if(!config.demo||!config.modules.some(id=>releaseModules.includes(id)))throw new Problem(409,'当前没有启用交付回归示例');
    return releaseState(db);
  }
  throw new Problem(404,'未登记该专业读取操作');
}

export function writeOperation(root,db,config,{operation,data},peers=new Map()){
  const needs=operation==='srt-run'?['cases','versions','checks','tasks']:operation==='srt-accept'?['tasks']:['caption-check','level-probe'].includes(operation)?['checks']:operation==='decide'?['links']:operation==='trial'?['links','tasks']:null;
  if(!needs)throw new Problem(404,'未登记该专业写入操作');
  if(!needs.every(kind=>config.modules.includes(kind)&&moduleCanWrite(config,kind)))throw new Problem(403,'该专业操作的写入模块未启用或不可写');
  if(operation==='srt-run')return recordCaption(root,db,data??{});
  if(operation==='srt-accept')return acceptCaption(root,db,data??{});
  if(operation==='level-probe')return recordProbe(root,db,data??{});
  if(operation==='decide')return decide(root,db,peers,data);
  if(operation==='trial')return ensureTask(root,db,data);
  if(!config.demo)throw new Problem(409,'当前没有交付回归示例');
  const current=releaseState(db);
  if(!['source','cases','qa'].every(key=>data?.[key]?.id===current[key].id&&data[key].rev===current[key].rev))throw new Problem(409,'候选、用例或领取记录已更新，请重新核对再验证');
  return runCaptionChecks(root,db);
}
