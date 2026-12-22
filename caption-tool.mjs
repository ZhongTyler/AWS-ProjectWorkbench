import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

function time(value){
  const m=/^(\d{2}):([0-5]\d):([0-5]\d),(\d{3})$/.exec(value);
  if(!m)throw Error('时间码格式无效');
  return ((Number(m[1])*60+Number(m[2]))*60+Number(m[3]))*1000+Number(m[4]);
}
function stamp(ms){
  const val=Math.abs(ms),pad=(n,w)=>String(n).padStart(w,'0');
  return (ms<0?'-':'')+pad(Math.floor(val/3600000),2)+':'+pad(Math.floor(val/60000)%60,2)+':'+pad(Math.floor(val/1000)%60,2)+','+pad(val%1000,3);
}
export function correctSrt(source,version,offset){
  if(!['v1','v2'].includes(version)||!Number.isSafeInteger(offset)||Math.abs(offset)>60000)throw Error('需要有效的版本和 ±60000 内的整数毫秒');
  const blocks=source.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim().split(/\n[ \t]*\n/);
  if(blocks.length>100)throw Error('当前单例最多 100 条字幕');
  const rows=blocks.map(block=>{
    const [number,range,...lines]=block.split('\n');
    if(!/^\d+$/.test(number)||!lines.length)throw Error('需要 SRT 序号、时间区间和字幕内容');
    const times=(range??'').split(/\s+-->\s+/);
    if(times.length!==2)throw Error('字幕时间区间无效');
    const input=times.map(time);
    if(input[1]<input[0])throw Error('字幕结束早于开始');
    const raw=input.map(ms=>ms+offset);
    if(input[1]>86400000||raw[1]>86400000)throw Error('本预设支持单日之内的字幕区间');
    const actual=[version==='v1'?raw[0]:Math.max(0,raw[0]),Math.max(0,raw[1])];
    return {number,body:lines.join('\n'),input,actual,expected:raw.map(ms=>Math.max(0,ms))};
  });
  const srt=rows.map(r=>r.number+'\n'+r.actual.map(stamp).join(' --> ')+'\n'+r.body).join('\n\n')+'\n';
  return {rows,srt,passed:rows.every(r=>r.actual.every((v,i)=>v===r.expected[i]))};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{const input=JSON.parse(readFileSync(0,'utf8'));console.log(JSON.stringify(correctSrt(input.source,input.version,input.offset)));}
  catch(e){console.error(e.message);process.exitCode=1;}
}
