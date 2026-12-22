// One search path for the browser and read-only local project tools.
// The caller scopes both rows and personal aliases before building each index.
import {preferred,isTrial,receiptFor,sideFor,sideKey} from './binding.mjs';
export function createLookup(db,frames,savedVersion=()=>null){
 const byId=new Map(db.rows.map(r=>[r.id,r]));
 if(byId.size!==db.rows.length)throw Error('Duplicate action identity in one scope');
 const stampFor=s=>receiptFor(byId.get(s.id),s,db);
 const sourceName=db.title;
 const models=db.fonts;
 const weapons=['双匕首','重锤','长镰'];
 const directions=['前进','右前','向右','右后','后退','左后','向左','左前'];
 const scopeKeys={weapon:'武器与道具',body:'身体结构',source:'来源',scope:'用途'};
 const types=['全部','进攻','防御','移动','待机','受击','表演'];
 const hit=new Set(['穿刃','旋刃','飞刃','回收','流血','技能命中','蓄力命中','强化命中','命中']);
 function eventName(e){
  if(e.type==='hit')return hit.has(e.hitLabel)?e.hitLabel:'命中';
  if(e.type==='relayClose')return e.consumed?'接力兑现':'接力结束';
  return ({break:'破招',switch:'换武',catch:'接握',release:'离手',start:'出招',swing:'判定开始',hurt:'受击',death:'倒地',dash:'冲刺',bladeGround:'刃片落地',bladeEmbed:'刃片嵌入',charge:'蓄力',full:'蓄满',relayOpen:'接力开启',cast:'施放',enemySwing:'敌人出手'})[e.type]||''
 }
 const meta=s=>frames[sideKey(s)];
 function markers(s){
  const m=meta(s);if(!m||m.stamp!==stampFor(s))return [];
  return m.events.filter(e=>Number.isInteger(e.frame)&&eventName(e)&&e.frame>=0&&e.frame/120<=m.duration+1e-6).map(e=>({label:eventName(e),type:e.type,at:e.frame/120,frame:e.frame}))
 }
 const flat=t=>String(t||'').normalize('NFKC').toLowerCase().replace(/[\s_.·、，:：/()（）\-]/g,'');
 const lookup=[
  [['左横砍','左手横切','左手横砍','左横切'],'左手横切'],[['右横砍','右手横切','右手横砍','右横切'],'右手横切'],
  [['持盾','持盾牌','盾牌','剑盾','拿盾牌','带盾牌','带盾','拿盾','盾战士','盾','有盾'],'盾'],
  [['镰刀','长柄镰刀','大镰刀','长镰'],'长镰'],[['持剑','拿剑','剑士'],'持剑'],[['匕首','短刀','双匕首'],'匕首'],
  [['上个版本','上一版','第2稿','r2','第二稿','上一稿'],'上一稿'],[['轻甲骑士','轻甲'],'轻甲'],[['重甲卫士','重甲'],'重甲'],
  [['坠锤','后撤坠锤'],'后撤坠锤'],[['铸铁卫士','敌人','敌方'],'敌人'],
  [['持盾攻击','盾牌攻击','盾攻击','带盾攻击','盾击','顶盾','持盾进攻','用盾攻击','剑盾攻击','举盾攻击','攻击盾牌','盾牌撞击','持盾atk','盾撞','盾攻','盾打','举盾冲击','冲盾','盾冲','持盾打击'],'持盾攻击'],
  [['防守','格挡','防御','防护','防反','防御架势'],'防御'],[['重剑','双手剑','巨剑','大剑'],'大剑'],
  [['双持','双刃'],'双持'],[['武器很重','重型武器','大武器','重武器','重兵器','双手武器','双手重武器','heavy'],'重武器'],
  [['锤子','大锤','战锤','锤击','重锤','锤','hammer'],'重锤'],[['三连击','三段连击','三连','三击连招'],'三连'],
  [['第三锤','第三下','第3击','第三击'],'第三击'],[['疾跑','奔跑','跑步','跑','奔跑动作','run'],'跑'],[['动物','兽类','非人形','非人','非人型','野兽'],'动物'],
  [['旋转','回旋','旋风斩','转圈','旋斩'],'旋转'],[['攻击','attack','进攻'],'进攻'],[['移动','位移','运动'],'移动'],
  [['命中强化','强化命中'],'强化命中'],[['破招','打断'],'破招'],[['切换武器','换武器','换武','切武器','切武'],'换武'],
  [['人型','人形','类人'],'人形'],[['无武器','空手','徒手'],'徒手'],[['雾港信号','fogharbor'],'雾港信号']
 ];
 const concept=t=>lookup.find(([arr])=>arr.includes(t))?.[1]||t;
 const syn=t=>lookup.find(([,canon])=>canon===t)?.[0]||[t];
 const alias={
  shield:'顶盾 撞盾 持盾攻击 举盾攻击 盾冲 盾击 盾牌攻击 盾牌冲撞 盾兵',
  third:'重锤第三击 后拉蓄力 第三击 后举越顶前砸 单独第三击 第3击 第三下',
  join:'重锤第二击接第三击 2接3 第三击 重锤第三下 衔接',
  'hammer-m1':'重锤普通三连 新重锤 重锤m1 M1三连',
  m2:'M2双匕首 双匕首M2 双匕首三连 新旧同屏 三武试锋',m3:'M3长镰 长镰M3 长镰三连 新旧同屏 三武试锋',
  beat:'重锤破招只差一拍', window:'长镰刃片接力 抓准与错过 镰刀接力',
  hammer:'重锤三段连击',charge:'蓄力与发刃 游刃者',
  fox:'赤狐 四足动物 狐狸',bird:'飞鸟 飞行 起飞'
 };
 const allEvents=new Map();
 for(const r of db.rows){
  let events=[];
  if(r.kind==='project')for(let step=0;step<(r.steps?.length||1);step++)
  for(let variant=0;variant<(r.variants?.labels?.length||1);variant++){
    const s=sideFor(r,{step,variant});
    for(const t of markers(s))events.push({...t,side:s})
  }
  allEvents.set(r.id,events)
 }
 const data=new Map(),identities=new Map();
 // Opaque IDs are valid exact locators, never words. For example "br-2…"
 // must not be indexed as "r2", which means the previous hammer take.
 const opaque=s=>/^(?:br|lib|mixamo)-[0-9a-f]{10,}$/i.test(s);
 const weaponHeavy=v=>['大剑','重锤','双斧','长镰','双手斧','巨斧'].includes(v);
 const heavy=r=>r.steps||weaponHeavy(r.weapon);
 const weaponsOf=r=>r.steps?weapons:[r.weapon];
 for(const r of db.rows){
  identities.set(r.id,new Set([r.id,r.ref,...r.group||[]].filter(Boolean).map(t=>String(t).toLowerCase())));
  let nm=[r.name,r.raw,r.clip,r.ref,r.id,r.preset,r.spec?.label,r.tags,alias[r.id],...r.group||[],...r.aliases||[],r.pack,r.source,r.type,r.body,...weaponsOf(r),models[r.family],r.scope,(r.steps||heavy(r))?'重武器':'',r.weapon==='剑盾'?'持盾 盾牌 盾战士':'',r.models.includes('medium')?'骑士 卫士':''].filter(w=>!opaque(w)).map(flat).join('|');
  data.set(r.id,nm)
 }
 const emptyFilter=()=>({q:'',type:'全部',fav:false,weapon:[],scope:[],source:[],body:[],model:'',fitOnly:false,sort:'order'});
 const filterCount=f=>Object.keys(scopeKeys).reduce((s,k)=>s+f[k].length,0)+(f.model?1:0);
 const uniq=arr=>[...new Set(arr)];
 const facets=(rows,key)=>uniq(rows.flatMap(r=>key==='weapon'?weaponsOf(r):[r[key]]));
 // Recognise concrete words separately. Optional request wording carries no subject tag.
 const dirs=[['前进','向前','前冲'],['右前','右前方','右前切入'],['向右','右移','右侧'],['右后','右后撤步'],['后退','后撤','向后','后撤坠锤'],['左后','左后撤步'],['向左','左移','左侧'],['左前','左前切入']];
 const matchWeapon=q=>({重锤:'重锤',长镰:'长镰',匕首:'双匕首',双持:'双匕首'})[concept(q)];
 const terms=[...new Set([...lookup.flatMap(v=>v[0]),...dirs.flat(),...weapons,
  'm4','m5','提前接握','同拍出手','窗口内','窗口外','命中再冲','出手前冲','冲刺','原握法','竖握第二稿','竖握','双刀','重锤第三击','挥空','命中','强化','收势','命中硬直','接力','破招','移动交锋','下劈','砍劈','持剑','格挡','m1','m2','m3','新版','原版','重甲','轻甲','试套','向左','向右','敌人','轻甲骑士','重甲卫士','卫士','游刃者','铸铁卫士','大剑','单剑','长剑','匕首','双斧','盾','刃片','接握','换武','后撤坠锤','待机','受击','飞行','四足','横扫','蓄力','穿刃','旋刃','飞刃','强化','转身','发刃','前进','重击','长镰','连击','僵直','翻滚','闪避','斩击','跑动','抽刀','双刺','发射','后退','倒地','命中','挥剑','舞蹈','战斗','姿势','举盾','轻甲骑士','刺击','骨架','第三击','防御','进攻','原版'
 ])].sort((a,b)=>b.length-a.length);
 const filler=/^(?:所有的|所有|全部|现有的|现有|已有的|已有|我想给|想给|我想看看|我想看|给我看|给我|适合|适用|能用的|可用的|角色|给一个|有没有|我想要|我想|帮我|请|找一下|找一找|找几个|找个|找出|找|挑几个|挑一个|挑个|看看|看下|看|一个|几个|一些|想要|可以|带着|拿着|使用|拿着|的|时的|用|做|挥动|拿|带|有|动画|动作|素材|片段)+/u;
 function prepare(q,nm,exact){
  const raw=flat(q);if(!raw)return [];
  if(exact||nm.includes(raw)&&/[a-z0-9]/i.test(raw)&&!raw.endsWith('r2'))return [raw];
  const words=q.trim().split(/[\s,，]+/g).map(flat).filter(Boolean),out=[];
  for(const w of words){
    let left=w,items=[];
    while(left){
     const head=terms.find(t=>left.startsWith(t));
     if(head){items.push(head);left=left.slice(head.length);continue}
     const cut=left.replace(filler,'');if(left===cut){items.push(left);break}
     left=cut
    }
    if(items.length)out.push(...items)
  }
  return out.length?out:[raw]
 }
 function match(r,f,stars=[]){
  if(f.fav&&!stars.includes(r.id)||(f.type==='重武器'?!heavy(r):f.type!=='全部'&&r.type!==f.type)||f.model&&f.fitOnly&&!r.models.includes(f.model))return null;
  for(const k of Object.keys(scopeKeys)){
    const vals=k==='weapon'?weaponsOf(r):[r[k]];if(f[k].length&&!f[k].some(v=>vals.includes(v)))return null
  }
  const phrase=r.asset==='relay-m45'&&r.fromWeapon?
    f.q.replaceAll('提前换武','提前接握').replaceAll('同拍换武','同拍出手'):f.q;
  const nm=data.get(r.id),raw=flat(phrase);
  // Treat "A → B" as an ordered pair. Splitting into two weapon names
  // can put the reverse swap ahead of the requested action.
  const change=raw.match(/(?:从)?(双匕首|匕首|短刀|长镰|镰刀|重锤|大锤|战锤|锤子|锤)(?:→|=>|>|换入|切换到|切换成|换到|换成|换|转|切到|切)(双匕首|匕首|短刀|长镰|镰刀|重锤|大锤|战锤|锤子|锤)/);
  if(change&&(r.fromWeapon!==matchWeapon(change[1])||r.weapon!==matchWeapon(change[2])))return null;
  if(raw==='全部'||raw==='所有')return {r,rank:0,moment:null,side:sideFor(r)};
  if(raw&&identities.get(r.id).has(f.q.trim().toLowerCase())&&opaque(f.q.trim())){
    return {r,rank:30,moment:null,side:sideFor(r)}
  }
  // Full source filenames are exact lookups. Do not split them into
  // independent words, which also matches other numbered takes.
  if(/\.fbx$/i.test(f.q.trim())&&r.kind==='proxy'){
    const filename=f.q.trim().normalize('NFC').toLowerCase();
    if(!r.memberNames?.some(t=>t.normalize('NFC').toLowerCase()===filename))return null;
    return {r,rank:16,moment:null,side:sideFor(r)}
  }
  if(/\.(?:fbx|glb|bvh)$/i.test(f.q.trim())&&!nm.includes(raw))return null;
  const saved=savedVersion(r.id);
  const was=saved&&saved.hash===r.signature&&saved.key===(r.ref||[r.asset,r.preset].join('/'))?flat(saved.name):'';
  const previous=!!raw&&r.oldNames?.some(t=>flat(t)===raw);
  const original=!!raw&&r.memberNames?.some(t=>flat(t)===raw);
  if(original||previous)return {r,rank:original?16:10,moment:null,side:sideFor(r)};
  const exact=flat(r.name)===raw||!!was&&was===raw;
  let words=prepare(phrase,nm,exact),rank=exact?14:0,moment=null,step=0,events=allEvents.get(r.id),model=r.family,variant=r.start||0;
  if(change){
    const rest=raw.replace(change[0],'');
    rank+=r.asset==='relay-m45'?25:18;
    words=rest?prepare(rest,nm,false):[]
  }
  for(const [key,n]of Object.entries(r.nativeRigs||{})){
    if(raw&&[n.id,n.label].some(value=>flat(value)===raw)){model=key;rank+=20}
  }
  if(r.asset==='dagger-grip'){
    if(raw.includes('原握法'))variant=0;
    events=events.filter(e=>e.side.variant===variant);
  }
  if(r.asset==='relay-m45'){
    const which=r.variants.labels.findIndex(k=>k.split(' · ').some(part=>raw.includes(flat(part))));
    if(which>=0){
      variant=which;
      if(raw.includes(flat(r.variants.labels[which])))rank+=9;
      events=events.filter(e=>e.side.variant===variant)
    }
  }
  if(r.asset==='edge-m23'&&r.variants?.key==='lane'){
    const old=raw.includes('原版')||raw.includes('三武试锋')||raw.includes('试锋');
    if(old)variant=0;
    if(old||raw.includes('新版')||raw.includes(r.id))events=events.filter(e=>e.side.variant===variant);
    else events=events.slice().sort((a,b)=>b.side.variant-a.side.variant)
  }
  if(r.steps){
    const requested=raw.includes('坠锤')?'重锤':words.map(word=>matchWeapon(word)).find(Boolean)||weapons.find(w=>raw.includes(w));
    const scoped=weapons.filter(w=>(!f.weapon.length||f.weapon.includes(w))&&(f.type!=='重武器'&& !words.some(word=>concept(word)==='重武器')||weaponHeavy(w)));
    const wanted=requested||scoped[0];if(!scoped.includes(wanted))return null;
    let d=dirs.findIndex(arr=>arr.some(v=>raw.includes(v)));if(d<0)d=0;
    step=weapons.indexOf(wanted)*8+d;
    events=events.filter(e=>e.side.step===step);
  }
  for(const word of words){
    if(!word)continue;const tag=concept(word);
    const ev=events.find(e=>e.label===tag)||events.find(e=>word.length>1&&e.label.includes(word));
    const ref=tag==='轻甲'?'medium':tag==='重甲'?'large':null;
    let ok=false;
    if(ref){ok=r.models.includes(ref)&&(!f.model||f.model===ref);if(ok){model=words.includes('试套')?ref:preferred(r,ref);if(!isTrial(r,model))rank+=3}}
    else if(tag==='重武器')ok=heavy(r);
    else if(tag==='持盾攻击')ok=r.weapon==='剑盾'&&r.type==='进攻';
    else if(tag==='盾')ok=r.weapon==='剑盾';
    else if(tag==='双刀')ok=['双刀','双匕首'].includes(r.weapon);
    else if(tag==='持剑')ok=['剑盾','长剑','单剑','大剑'].includes(r.weapon);
    else if(tag==='进攻'||tag==='防御')ok=r.type===tag;
    else if(tag==='动物')ok=['四足','飞行'].includes(r.body)||r.kind==='clip'&&r.skeleton&&r.family!=='human';
    else if(tag==='第三击'||word==='重锤第三击'){ok=(!word.startsWith('重锤')||r.weapon==='重锤')&&(/^third-(single|entry|pair|key-)/.test(r.preset)||!r.extra&&nm.includes('第三击')||r.spec?.params?.action==='third'||flat(r.name).includes('第三击'));if(r.id==='third')rank+=14}
    else if(tag==='跑')ok=['fox','sprint','run'].includes(r.id)||/跑|奔袭/.test(nm);
    else if(tag==='双持')ok=['双匕首','双刀','双斧'].includes(r.weapon)||nm.includes(word);
    else if(tag==='匕首')ok=(word==='双匕首'?r.weapon==='双匕首':['双匕首','双刀'].includes(r.weapon));
    else if(r.steps&&dirs[step%8].includes(word))ok=true;
    else if(tag==='试套')ok=r.models.some(m=>isTrial(r,m)&&(!f.model||m===f.model));
    else if(tag==='后撤坠锤')ok=!!r.steps&&step===12;
    else if(tag==='上一稿'){if(r.variants?.key!=='load_variant')return null;ok=true;variant=1}
    else if(tag==='强化'&&r.steps){ok=true;variant=1}
    else if(tag==='挥空'&&r.id==='hammer'){ok=true;variant=0}
    else ok=nm.includes(word)||nm.includes(tag)||syn(tag).some(a=>a.length>=2&&nm.includes(a))||r.steps&&flat(r.steps[step].label).includes(word);
    if(!ok&&!ev&&!exact&&(word==='run'||!nm.includes(raw)))return null;
    if(ev){moment=ev;rank+=6}
    if(flat(r.name)===word)rank+=9;else if(flat(r.name).startsWith(word)&&tag!=='持盾攻击')rank+=2
  }
  if(words.includes('试套')&&words.some(w=>['重甲','轻甲'].includes(concept(w)))&&!isTrial(r,model))return null;
  if(words.includes('试套')&&!isTrial(r,model))model=r.models.find(m=>isTrial(r,m))||r.family;
  return {r,rank,moment,side:moment?.side||sideFor(r,{step,model,variant})}
 }
 function search(rows,f,stars,all=false){
  const scoped=all||f.fav||f.q.trim()||f.source.includes('雾港信号')||f.scope.includes('项目实录')||['hero','guard'].includes(f.model)||f.body.length||f.weapon.length||f.type!=='全部';
  const order=(scoped?rows:rows.filter(r=>!r.extra)).map(r=>match(r,f,stars)).filter(Boolean);
  return order.sort((a,b)=>f.sort==='name'?a.r.name.localeCompare(b.r.name,'zh-Hans-CN'):f.sort==='time'?(meta(a.side)?.duration||a.r.duration||0)-(meta(b.side)?.duration||b.r.duration||0):b.rank-a.rank)
 }
 const reasons={
   static_pose:'这是一个定格姿势，没有连续动作。',
   skeleton_calibration:'这段素材用于校准骨架。',
   original_bvh_only:'只有动作源文件，还没做成预览。',
   original_blend_only:'只有模型工程文件，还没做成预览。',
   catalog_only_not_downloaded:'目录里有这条记录，本机还没有原片。',
   catalog_only_not_installed:'本机还没有安装这套素材。',
   catalog_only_fetch_previously_403:'上次没能取得这份素材。',
   separate_review:'这份素材的使用范围还在核对。',
   unreviewed_rig:'还没确认适用的角色骨架，暂时无法预览。',
   still_reference:'这是参考图，没有对应的动画。'
 };
 function unavailableReason(q){
  const wanted=q.trim().normalize('NFKC').toLowerCase();
  if(!wanted)return '';
  const hit=db.unavailable?.find(e=>e.keys.some(k=>k.normalize('NFKC').toLowerCase()===wanted));
  return hit?reasons[hit.why]||'这份素材还没有预览。':''
 }
 function explain(r){
  if(r.kind==='proxy')return '本机骨架预览。用于挑选参考，项目用法待核对。';
  if(r.kind==='project')return [r.pack,r.status||'已登记'].join(' · ');
  if(r.skeleton)return '骨架预览来自 Mesh2Motion，未绑定角色外形。';
  if(r.family==='fox'||r.family==='bird')return '动作来自 Mesh2Motion，外形用于预览。';
  if(r.family==='ual')return 'UAL 原动作，沿用训练人偶。';
  return 'KayKit 原动作，盔甲与武器为试穿示意。'
 }

 return {sourceName,models,weapons,directions,scopeKeys,types,eventName,meta,markers,
 heavy,weaponsOf,emptyFilter,filterCount,uniq,facets,match,search,unavailableReason,explain}
}
