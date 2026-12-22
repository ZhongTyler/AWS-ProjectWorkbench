import {landing,examples,styles as landingStyles} from './home/landing.mjs';
import {notebook} from './home/notebook.mjs';
import {postOffice} from './home/post.mjs';
import {motion} from './AnimationWB/desk.mjs';
import {reader} from './home/reader.mjs';
const paths=process.argv.slice(3).filter(x=>x!=='--legacy');
const peers=new Map();
let book,post,studio,harbor;
import {homedir} from 'node:os';
import {openLocalBrowser} from './browser-open.mjs';
import http from 'node:http';
import {randomBytes,randomUUID} from 'node:crypto';
import {mkdirSync,readdirSync,readFileSync,writeFileSync,existsSync,lstatSync,statSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {install,loadConfig,catalog,externalTarget} from './instance.mjs';
import {selected} from './start.mjs';
import {releasePlan,upgrade,rollback} from './release.mjs';
import {registeredWorkspaceSources} from './workspace-registry.mjs';

const library=[
  ['游戏原型',[['game-play','雾港信号','在两版码头寻找暗门'],['game-level','仓库暗门','改变触发距离，用同一坐标复验']]],
  ['游戏内容制作',[['game-art','灯塔信标','比较远景亮光，交回可玩的构建'],['game-team','信标交付','美术交回后，由程序接入并核对工时']]],
  ['软件工具',[['software-fix','字幕时间轴','对照校正前后的时间并导出字幕'],['software-release','字幕交付回归','比较两个候选版的零点与普通区间']]],
  ['Brainstorm 工作流',[['brainstorm-solo','暗门提示讨论','比较三个候选，留下下次的问题'],['brainstorm-project','讨论与项目去向','同一候选交给两个虚构项目']]],
  ['研究与内容',[['research','教学提示研究笔记','从稿件的一句话查回三份观察']]],
  ['通用',[['standard','通用项目标准版','查看本期目标、待办与待审事项'],['blank','空白组合','体验未启用业务模块的基础工作台']]]
];
const choices=new Map(library.flatMap(([,items])=>items.map(([id,title])=>[id,title])));
const projectNames={'demo-harbor':'雾港信号','demo-post':'夜间邮局'};
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const base=resolve(process.argv[2]??join(homedir(),'ProjectWorkbench-Examples'));
const legacy=process.argv.includes('--legacy')||process.env.WORKBENCH_LEGACY_EXAMPLES==='1';
const marker=join(base,'gallery.json');
externalTarget(base);
mkdirSync(base,{recursive:true});
if(!existsSync(marker)){
  if(readdirSync(base).length)throw Error('示例库目录已有其他内容，请选择空目录');
  writeFileSync(marker,JSON.stringify({format:'project-workbench-examples',version:1}),{flag:'wx'});
}
if(JSON.parse(readFileSync(marker,'utf8')).format!=='project-workbench-examples')throw Error('示例库身份不符');
const key=randomBytes(24).toString('hex'),active=new Map();
const sessionsRoot=join(base,'experiences');
const sessionPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
function checkedDirectory(path){
  if(!lstatSync(path).isDirectory())throw Error('体验目录不可用');
  return path;
}
function sessionRoot(session,create=false){
  if(!sessionPattern.test(session))throw Error('体验编号无效');
  if(create)mkdirSync(sessionsRoot,{recursive:true});
  checkedDirectory(sessionsRoot);
  const dir=join(sessionsRoot,session);
  const created=create&&mkdirSync(dir,{recursive:true});
  checkedDirectory(dir);
  const marker=join(dir,'gallery.json');
  if(created)writeFileSync(marker,JSON.stringify({format:'project-workbench-examples',version:1,session}),{flag:'wx'});
  if(!lstatSync(marker).isFile())throw Error('体验记录不是普通文件');
  const identity=JSON.parse(readFileSync(marker,'utf8'));
  if(identity.format!=='project-workbench-examples'||identity.session!==session)throw Error('体验目录身份不符');
  return dir;
}
function setup(group,id,preset=id,title=choices.get(id)){
  const root=join(group,id);
  if(existsSync(root))checkedDirectory(root);
  if(existsSync(join(root,'workbench','instance.json'))){
    if(!loadConfig(root).demo)throw Error('该位置不是隔离示例');
  }else install(root,preset,{demo:true,title});
  return root;
}
function exampleRoot(id,session){
  if(!choices.has(id)&&!Object.hasOwn(projectNames,id))throw Error('未知示例');
  const group=session?sessionRoot(session):base;
  return projectNames[id]?setup(group,id,'game-play',projectNames[id]):setup(group,id);
}
function versionPage(id,session,plan){
  const suffix=session?'?session='+session:'',fields=action=>'<input type="hidden" name="revision" value="'+plan.revision+'"><input type="hidden" name="target" value="'+escape(action==='rollback'?plan.previous:plan.target)+'">'+(session?'<input type="hidden" name="session" value="'+session+'">':'');
  const changes=plan.changes.map(file=>'<li>'+escape(file)+'</li>').join(''),conflicts=plan.conflicts.map(file=>'<li>'+escape(file)+'</li>').join('');
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>示例版本与升级</title><link rel="stylesheet" href="/gallery.css"><main>
    <a href="/${suffix}">返回示例库</a><h1>版本与升级</h1><h2>${escape(choices.get(id)??projectNames[id])}</h2>
    <p>更新运行时，保留当前任务、交付及项目配置。已打开的页面仍使用原运行时。</p>
    ${plan.conflicts.length?`<section role="alert"><h2>本地改动需先核对</h2><p>保留这些文件，不自动覆盖。可继续使用原版本，或从原升级入口处理。</p><ul>${conflicts}</ul></section>`:''}
    ${plan.changes.length?`<details><summary>将更新 ${plan.changes.length} 个受管文件</summary><ul>${changes}</ul></details>`:'<p>当前已是本模板版本。</p>'}
    <form method="post" action="/version/upgrade/${id}">${fields('upgrade')}<button${!plan.changes.length||plan.conflicts.length?' disabled':''}>确认升级并打开</button></form>
    <p><a href="/example/${id}${suffix}${suffix?'&':'?'}keep=1">继续使用原版本</a></p>
    ${plan.previous?`<details><summary>回退到上一运行时</summary><p>只切换运行时，保留期间新增的任务与交付。旧版本暂不支持当前来源配置时，只打开本项目内容；关联资料保留，升级后可恢复查看。目标有改动或扩展不兼容时会拒绝回退。</p><form method="post" action="/version/rollback/${id}">${fields('rollback')}<button>确认回退并打开</button></form></details>`:''}
    <details><summary>查看版本信息</summary><dl><dt>当前运行时</dt><dd>${escape(plan.generation)}</dd><dt>目标指纹</dt><dd>${escape(plan.target)}</dd><dt>版本状态序号</dt><dd>${plan.revision}</dd></dl></details>
    </main></html>`;
}
function openExample(id,session){
  const group=session?sessionRoot(session):base,identity=join(group,id);
  if(!active.has(identity)){
    const launching=(async()=>{
      const root=projectNames[id]?setup(group,id,'game-play',projectNames[id]):setup(group,id);let peers=[];
      if(['brainstorm-project','demo-harbor','demo-post'].includes(id)){
        const discussion=setup(group,'brainstorm-project'),harbor=setup(group,'demo-harbor','game-play','雾港信号'),post=setup(group,'demo-post','game-play','夜间邮局');
        peers=id==='brainstorm-project'?[harbor,post]:[discussion];
      }
      const runtime=await import(pathToFileURL(join(selected(root).dir,'server.mjs')).href),{serve}=runtime;
      const discussions={};
      if(peers.length){
        const raw=join(group,'brainstorm-project','workspace','sessions');
        if(existsSync(join(raw,'index.json'))){
          discussions.root=raw;discussions.ids=['bs-20261124-113000-cafe01'];discussions.owner=id==='brainstorm-project';
        }
      }
      const sources=discussions.root&&!legacy&&runtime.serverCapabilities?.nativeSources?[{path:join(group,'brainstorm-project'),adapter:'brainstorm',write:false,title:'原生讨论原文',own:discussions.owner,discussionRoot:'workspace/sessions',sessions:discussions.ids}]:[];
      const compatibleRegistry=(runtime.serverCapabilities?.sourceRegistry??1)>=registeredWorkspaceSources(root).schema;
      const server=await serve(root,0,undefined,peers,false,discussions,{entry:legacy||!compatibleRegistry?'legacy':'workspace',sources});
      return server.url;
    })();
    active.set(identity,launching);launching.catch(()=>active.delete(identity));
  }
  return active.get(identity);
}
function gallery(session){
  const suffix=session?'?session='+session:'';
  const prior=existsSync(sessionsRoot)?readdirSync(checkedDirectory(sessionsRoot),{withFileTypes:true})
    .filter(entry=>{
      if(!entry.isDirectory()||!sessionPattern.test(entry.name))return false;
      try{sessionRoot(entry.name);return true;}catch{return false;}
    })
    .map(entry=>({id:entry.name,time:statSync(join(sessionsRoot,entry.name)).birthtime})).sort((a,b)=>b.time-a.time):[];
  const history=prior.map(({id,time})=>'<li><a href="/presets?session='+id+'">'+time.toLocaleString('zh-CN',{hour12:false})+' · '+id.slice(0,6)+'</a>'+(id===session?'（当前）':'')+'</li>').join('');
  const controls='<details><summary>体验进度</summary><form method="post" action="/start-fresh/'+randomUUID()+'"><button>从头体验全部预设</button></form><p>新体验从各预设的初始状态开始。原有进度可随时打开。</p><ul><li><a href="/">初始体验</a>'+(session?'':'（当前）')+'</li>'+history+'</ul></details>';
  const sections=library.map(([group,items])=>'<section><h2>'+group+'</h2><div class="grid">'+items.map(([id,title,task])=>'<article><a href="/example/'+id+suffix+'" target="_blank" rel="noopener">'+title+'</a>'+(Object.values(catalog.defaults).includes(id)?'<small class="default-preset">标准版</small>':'')+'<p>'+task+'</p><p class="version-link"><a href="/example/'+id+(suffix?suffix+'&':'?')+'versions=1" target="_blank" rel="noopener" aria-label="'+title+'：版本与升级">版本与升级</a></p>'+(id==='brainstorm-project'?'<small>项目侧：<a href="/example/demo-harbor'+suffix+'" target="_blank" rel="noopener">雾港信号</a> ／ <a href="/example/demo-post'+suffix+'" target="_blank" rel="noopener">夜间邮局</a></small>':'')+'</article>').join('')+'</div></section>').join('');
  return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>工作台预设示例</title><link rel="stylesheet" href="/gallery.css"><main><h1>工作台预设示例</h1><p>'+ (session?'当前体验 · '+session.slice(0,6):'每个示例保存各自的操作进度。')+'</p>'+sections+controls+'</main></html>';
}
const styles='*{box-sizing:border-box}body{margin:0;background:#f0f4f5;color:#172f3a;font:16px/1.6 "Segoe UI","Microsoft YaHei",sans-serif}main{max-width:1040px;margin:auto;padding:38px clamp(18px,4vw,48px)}h1{margin:0;font-size:clamp(30px,4vw,48px)}section{margin-top:28px}h2{font-size:18px;border-bottom:2px solid #7f939b;padding-bottom:6px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(200px,100%),1fr));gap:10px}article{padding:17px;background:white;border:1px solid #cedadb}a{color:#174c65;text-underline-offset:3px}article>a{font-size:19px;font-weight:650}article p{margin:8px 0 0;color:#46606c}.default-preset{margin-inline-start:8px;color:#425760}a:focus-visible{outline:3px solid #995600;outline-offset:3px}button{font:inherit;min-height:42px;padding:9px 16px;border:1px solid #b8c9d7;border-radius:6px;background:#315c8a;color:white;cursor:pointer}button:disabled{background:#edf1f5;color:#667484;cursor:default}button:focus-visible{outline:3px solid #995600;outline-offset:3px}form{margin:20px 0}dl{display:grid;grid-template-columns:140px minmax(0,1fr);gap:12px}dd{margin:0;overflow-wrap:anywhere}details{margin:18px 0;border:1px solid #ccd8e3;border-radius:8px;padding:16px;background:#fff}.version-link a{font-size:13px}';
const server=http.createServer(async(req,res)=>{
  try{
    const host='127.0.0.1:'+server.address().port;
    if(req.headers.host!==host||!['GET','POST'].includes(req.method)){res.writeHead(403);return res.end();}
    const url=new URL(req.url,'http://'+host),cookie='wb_library_'+server.address().port;
    res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');
    if(req.method==='GET'&&url.pathname==='/open'&&url.searchParams.get('key')===key){res.writeHead(303,{'Location':'/','Set-Cookie':cookie+'='+key+'; Path=/; HttpOnly; SameSite=Strict'});return res.end();}
    if(!(req.headers.cookie??'').split(';').some(c=>c.trim()===cookie+'='+key)){res.writeHead(403);return res.end('Open the example launcher again.');}
    if(req.method==='POST'&&url.pathname.startsWith('/version/')){
      if(req.headers.origin!=='http://'+host||!String(req.headers['content-type']).startsWith('application/x-www-form-urlencoded')){res.writeHead(403);return res.end();}
      const parts=url.pathname.split('/'),action=parts[2],id=parts[3];if(parts.length!==4||!['upgrade','rollback'].includes(action))throw Error('版本操作无效');
      const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>16000)throw Error('版本请求过大');chunks.push(chunk);}
      const input=new URLSearchParams(Buffer.concat(chunks).toString('utf8'));if(!/^\d+$/.test(input.get('revision')??''))throw Error('需要版本状态序号');
      const session=input.get('session'),root=exampleRoot(id,session),before=releasePlan(root),revision=Number(input.get('revision')),target=input.get('target');
      if(action==='upgrade'){
        if(before.target!==target)throw Error('升级预览已过期，请重新核对');
        if(before.changes.length||before.conflicts.length)upgrade(root,revision,target);
      }else if(before.generation!==target){
        if(before.previous!==target)throw Error('回退预览已过期，请重新核对');rollback(root,revision);
      }
      active.delete(root);res.writeHead(303,{Location:'/continue/'+id+'?'+new URLSearchParams({...session?{session}:{}})});return res.end();
    }
    if(req.method==='POST'){
      const id=url.pathname.slice('/start-fresh/'.length);
      if(req.headers.origin!=='http://'+host||!url.pathname.startsWith('/start-fresh/')||!sessionPattern.test(id)){res.writeHead(403);return res.end();}
      sessionRoot(id,true);res.writeHead(303,{Location:'/presets?session='+id});return res.end();
    }
    const session=url.searchParams.get('session');
    if(session!==null)sessionRoot(session);
    if(url.pathname==='/landing.css'){res.writeHead(200,{'Content-Type':'text/css'});return res.end(landingStyles);}
    if(url.pathname==='/'&&!legacy){
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'"});
      return res.end(landing(examples,{project:'/desk/project',motion:'/desk/motion',play:'/desk/play',library:'/desk/library',ideas:'/desk/ideas',compare:'/desk/compare'}));
    }
    if(url.pathname==='/desk/project'){
      studio??=motion(base,paths).catch(err=>{studio=null;throw err;});
      const motionHref=(await studio).url;
      const assets=[['signal','举锤示意'],['strike','下击'],['hold','警戒'],['step','迈步'],['bow','回礼'],['rest','呼吸'],['grip','短握 · 下击'],['relay','左右手接力']].map(([id,label])=>({id,label,url:motionHref+'&open=focus&id='+id}));
      harbor??=postOffice(base,{reader,motionHref,assets},peers).catch(err=>{harbor=null;throw err;});
      res.writeHead(303,{Location:(await harbor).url});return res.end();
    }
    if(url.pathname==='/desk/motion'){
      studio??=motion(base,paths).catch(err=>{studio=null;throw err;});
      res.writeHead(303,{Location:(await studio).url});return res.end();
    }
    if(url.pathname==='/desk/play'){
      post??=postOffice(base,null,peers).catch(err=>{post=null;throw err;});
      res.writeHead(303,{Location:(await post).url});return res.end();
    }
    if(/^\/desk\/(ideas|compare|library)$/.test(url.pathname)){
      book??=notebook(base,peers).catch(err=>{book=null;throw err;});
      const target=new URL((await book).url);target.searchParams.set('at',url.pathname.slice(6));
      res.writeHead(303,{Location:target.href});return res.end();
    }
    if(url.pathname==='/presets'||legacy&&url.pathname==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Referrer-Policy':'same-origin','Content-Security-Policy':"default-src 'self'; form-action 'self'; frame-ancestors 'none'"});return res.end(gallery(session));}
    if(url.pathname==='/gallery.css'){res.writeHead(200,{'Content-Type':'text/css'});return res.end(styles);}
    if(url.pathname.startsWith('/continue/')){
      const id=url.pathname.slice('/continue/'.length);exampleRoot(id,session);
      const next='/example/'+id+'?'+new URLSearchParams({...session?{session}:{},keep:'1'});
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'self'; form-action 'none'; frame-ancestors 'none'"});
      return res.end('<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="0;url='+escape(next)+'"><title>正在打开工作台</title><link rel="stylesheet" href="/gallery.css"><main><h1>正在打开工作台</h1><p><a href="'+escape(next)+'">打开工作台</a></p></main></html>');
    }
    const id=url.pathname.slice('/example/'.length);
    if(url.pathname.startsWith('/example/')&&(choices.has(id)||['demo-harbor','demo-post'].includes(id))){
      if(!legacy&&url.searchParams.get('keep')!=='1'){
        const plan=releasePlan(exampleRoot(id,session));
        if(url.searchParams.has('versions')||plan.changes.length||plan.conflicts.length){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Referrer-Policy':'same-origin','Content-Security-Policy':"default-src 'self'; form-action 'self'; frame-ancestors 'none'"});return res.end(versionPage(id,session,plan));}
      }
      res.writeHead(303,{Location:await openExample(id,session)});return res.end();
    }
    res.writeHead(404);res.end();
  }catch(e){res.writeHead(409,{'Content-Type':'text/plain; charset=utf-8'});res.end(e.message);}
});
server.listen(0,'127.0.0.1',async()=>{
  const url='http://127.0.0.1:'+server.address().port+'/open?key='+key;
  console.log('工作台预设示例\n'+url);
  process.stdin.once('data',()=>process.exit(0));
  if(process.platform==='win32'&&process.env.WORKBENCH_NO_OPEN!=='1')try{await openLocalBrowser(url);}catch(error){console.error(error.message+'；请打开上方本机链接。');}
});
