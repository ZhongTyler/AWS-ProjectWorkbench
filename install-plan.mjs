import {existsSync,readdirSync} from 'node:fs';
import {join} from 'node:path';

const families=[
  {id:'game',need:/试玩|游戏原型|玩家能否|关卡调校|触发范围|可玩构建/,files:/(?:^|\/)(?:project\.godot|.*试玩.*\.html|builds\/[^/]+\.html)$/i},
  {id:'art',need:/资源审阅|资源制作|资源交付|美术交付|内容制作|远景信标|资产对比|工程接入/,files:/(?:^|\/)(?:asset-catalog\.json|美术清单\.json|资产清单\.json|assets\/catalog\.json)$/i},
  {id:'software',need:/字幕|软件工具|工具发版/,files:/\.(srt|vtt)$/i},
  {id:'brainstorm',need:/脑暴|brainstorm|讨论续接|续接讨论|交给两个项目/i,files:/(?:^|\/)(?:session-state\.json|讨论记录\.md)$/i},
  {id:'research',need:/研究|论文|论据|原观察|稿件审阅/,files:/(?:^|\/)(?:研究问题|观察[-_\d一二三]*|研究草稿|论文草稿)\.md$/}
];
const stages=[
  ['game','game-level',/关卡调校|触发范围|触发距离/],
  ['art','game-team',/并行|多会话|交接|预算|多人协作/],
  ['software','software-release',/发版|交付前|发布回归/],
  ['brainstorm','brainstorm-project',/跨项目|交给项目|两个项目|项目去向/]
];
const sourceFolders=new Set(['assets','builds','captions','subtitles','research','sources','sessions','字幕','观察','资料','草稿','构建']);
export function inspectSources(root){
  if(!existsSync(root))return [];
  const paths=[];
  function visit(dir,prefix,depth){
    for(const entry of readdirSync(dir,{withFileTypes:true})){
      if(entry.name.startsWith('.'))continue;
      const path=prefix+entry.name;
      if(entry.isFile()&&families.some(f=>f.files.test(path)))paths.push(path);
      if(depth===0&&entry.isDirectory()&&sourceFolders.has(entry.name.toLowerCase()))visit(join(dir,entry.name),path+'/',1);
    }
  }
  visit(root,'',0);return paths.sort();
}
export function choosePreset(root,need,defaults){
  const files=inspectSources(root);
  const signals=families.map(f=>({family:f.id,task:(need.match(f.need)??[])[0]??null,files:files.filter(path=>f.files.test(path))})).filter(s=>s.task||s.files.length);
  const explicit=signals.filter(s=>s.task),eligible=explicit.length?explicit:signals;
  const candidates=eligible.map(s=>{
    const stage=stages.find(([id,,pattern])=>id===s.family&&pattern.test(need));
    return {family:s.family,standard:defaults[s.family],branch:stage?.[1]??defaults[s.family],stage:stage?(need.match(stage[2])??[])[0]:null};
  });
  const matches=candidates.map(c=>c.branch),recommended=matches.length===1?matches[0]:'standard';
  return {recommended,matches,candidates,signals,files,requiresChoice:matches.length>1,
    reason:matches.length>1?'多个方向均有依据，请选项目当前任务':matches.length===0?'未找到明确专业方向，使用通用标准版':explicit.length?'按本轮任务选择，目录资料列作依据':'按项目资料推荐'};
}
