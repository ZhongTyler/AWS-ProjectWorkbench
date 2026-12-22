(async()=>{
 window.addEventListener('hashchange',()=>location.reload());
 const hash=new URLSearchParams(location.hash.slice(1)),key=hash.get('key');
 if(key){hash.delete('key');history.replaceState(null,'','/#'+hash.toString())}
 try{
 if(key){const r=await fetch('/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key})});if(!r.ok)throw Error('login')}
 let r=await fetch('/me');if(!r.ok)throw Error('login');window.AWBME=await r.json();
 const check=await fetch('/fresh');if(!check.ok)throw Error('state');window.AWBSTATE=await check.json();
 window.animRuntimes={};const load=k=>new Promise((ok,no)=>{const src=document.createElement('script');src.onload=ok;src.onerror=no;src.src='/'+k;document.body.append(src)});
 const sheet=document.createElement('link');sheet.rel='stylesheet';sheet.href='/ui.css';document.head.append(sheet);
 await load('data.js');await load('events.js');await load('catalog.js');await load('app.js')
 }catch(e){document.getElementById('start').innerHTML='<strong>AnimationWB</strong><p>请双击「启动 AnimationWB.cmd」，再打开动作库。</p>'}
})();