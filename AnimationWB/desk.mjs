import {library} from './library.mjs';
import {randomUUID} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import http from 'node:http';
import {randomBytes} from 'node:crypto';
import {readFileSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {profile} from './profile-store.mjs';
export async function motion(base,paths=[]){
 const {data:db,events,media}=library(paths);
 const token=randomBytes(24).toString('hex'),store=profile(join(realpathSync(base),'motion-profile.json'));
 const files=new Map(['index.html','ui.css','app.js','events.js','boot.js','data.js','icon.svg','keeper.glb'].map(k=>[k==='index.html'?'/':k==='keeper.glb'?'/media/keeper':'/'+k,k]));
 const server=http.createServer(async(req,res)=>{
  const host='127.0.0.1:'+server.address().port,origin='http://'+host,cookie='awb_'+server.address().port+'='+token;
  const reply=(n,b,type='application/json')=>{res.writeHead(n,{'Content-Type':type,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'});res.end(type==='application/json'?JSON.stringify(b):b)};
  try{
   if(req.headers.host!==host)return reply(403,{});
   const path=new URL(req.url,origin).pathname;
   if(req.method==='POST'){
    if(req.headers.origin!==origin||req.headers['content-type']!=='application/json')return reply(403,{});
    let size=0;const chunks=[];for await(const c of req){if((size+=c.length)>12*1024*1024)return reply(413,{});chunks.push(c);}
    const data=JSON.parse(Buffer.concat(chunks).toString());
    if(path==='/session'&&data.key===token){res.setHeader('Set-Cookie',cookie+'; Path=/; SameSite=Strict; HttpOnly');return reply(200,{});}
    if(!(req.headers.cookie||'').split(';').some(c=>c.trim()===cookie))return reply(403,{});
    if(path==='/me'){const result=store.save(data);return result?reply(200,result):reply(409,{error:'其他页面已更新'});}
    if(path==='/transfer'&&data.kind==='observation'){
      const note=store.current().notes.find(n=>n.id===data.id),s=data.scene;
      const row=db.rows.find(r=>r.inProject&&r.id===s.id&&r.signature===s.signature&&r.clip===s.clip);
      if(!row||!note||s.kind!=='glb'||note.pose.sides[0]?.id!==s.id||JSON.stringify(note.pose)!==JSON.stringify(s.pose)||s.clock.tick!==Math.round(s.pose.time*120)||s.pose.versions[0]!==events[s.id+'_hero_0_0'].stamp)return reply(409,{error:'请核对记录和动作版本'});
      const file=join(base,'observation-'+randomUUID()+'.json');
      writeFileSync(file,JSON.stringify({note,scene:s},null,2),{flag:'wx'});return reply(200,{file});
    }
    if(path==='/transfer'&&data.kind==='selection'&&Array.isArray(data.refs)&&data.refs.length>0&&data.refs.length<=100&&data.refs.every(x=>db.rows.some(r=>r.id===x.id&&r.signature===x.hash&&r.ref===x.key))){
      const file=join(base,'selection-'+randomUUID()+'.json');
      writeFileSync(file,JSON.stringify(data,null,2),{flag:'wx'});return reply(200,{file});
    }
    return reply(400,{error:'无法核对动作身份'});
   }
   if(req.method!=='GET')return reply(405,{});
   if(!['/','/boot.js','/icon.svg'].includes(path)&&!(req.headers.cookie||'').split(';').some(c=>c.trim()===cookie))return reply(403,{});
   if(/^\/art\/(demo_(start|strike|recover|target)_medium|demo_target_large|shield_(play|side)_(in|touch|out))\.webp$/.test(path))return reply(200,readFileSync(new URL('./desk/'+path.slice(5),import.meta.url)),'image/webp');
   if(path==='/me')return reply(200,store.current());
   if(path==='/data.js')return reply(200,'window.AWB='+JSON.stringify(db)+';','text/javascript');
   if(path==='/events.js')return reply(200,'window.AWBEVENTS='+JSON.stringify(events)+';','text/javascript');
   if(path.startsWith('/media/')&&media.has(path.slice(7)))return reply(200,media.get(path.slice(7)),'model/gltf-binary');
   if(path==='/earlier')return reply(200,{ready:true,records:[]});
   if(path==='/fresh')return reply(200,{});

   if(path==='/catalog.js')return reply(200,'','text/javascript');
   if(!files.has(path))return reply(404,{});
   const f=files.get(path);
   return reply(200,readFileSync(new URL('./desk/'+f,import.meta.url)),{js:'text/javascript',css:'text/css',svg:'image/svg+xml',html:'text/html',glb:'model/gltf-binary'}[f.split('.').pop()]);
  }catch{return reply(400,{error:'请核对本地动作记录。'});}
 });
 await new Promise((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',ok)});
 return {server,url:'http://127.0.0.1:'+server.address().port+'/#key='+token};
}
