/* Preview-only fittings. Shapes follow the animated bones. These props are
   deliberately not exported, nor used for verifying project gameplay. */
import * as T from 'three';
const colours={
 sea:['#08746c','#103947','#7ce4ce','#f2ac52','#bde8e2'],
 ember:['#a93c28','#3b2832','#fc7a35','#f4c16e','#f7dbba'],
 amber:['#b76425','#333250','#ffc452','#f3cd75','#d9eaf8'],
 ocean:['#285180','#122c53','#6fdeda','#ffd574','#c3edf8'],
 iris:['#644887','#2b2246','#e2a6ff','#f7bc70','#efe2ec'],
 ink:['#35536b','#112333','#75ced0','#e4b867','#d0e1ed'],
 rust:['#b74d3d','#35263c','#ffbd87','#fbd585','#ffe4ce'],
 sand:['#995329','#352d36','#f5ac56','#f3bf7c','#ffe5cc']
};
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
export function costume(rig,row,model){
 const mats=new Map(),geos=new Map(),updates=[];
 const [main,ink,glow,gold,steel]=colours[row.tone]||colours.sea;
 const mat=(color,metal=.12)=>{
   const code=color+'/'+metal;
   if(!mats.has(code))mats.set(code,new T.MeshStandardMaterial({color,metalness:metal,roughness:.63,flatShading:true,side:T.DoubleSide}));
   return mats.get(code)
 };
 const g=(id,gen)=>{if(!geos.has(id))geos.set(id,gen());return geos.get(id)};
 const node=(n)=>rig.getObjectByName(n);
 const group=(p,x=0,y=0,z=0)=>{const o=new T.Group();o.position.set(x,y,z);p.add(o);return o};
 function mesh(p,geo,color,x,y,z,a=1,b=1,c=1,metal=.12){
    const o=new T.Mesh(geo,mat(color,metal));p.add(o);o.position.set(x,y,z);o.scale.set(a,b,c);o.userData.fitting=1;return o
 }
 function box(p,c,x,y,z,w,h,d,m){return mesh(p,g('box',()=>new T.BoxGeometry()),c,x,y,z,w,h,d,m)}
 function gem(p,c,x,y,z,w,h,d,q=0){return mesh(p,g('oct'+q,()=>new T.IcosahedronGeometry(1,q)),c,x,y,z,w,h,d)}
 function cy(p,c,x,y,z,a,b,h,zf=1,n=8){return mesh(p,g('cy'+[a,b,h,n],()=>new T.CylinderGeometry(a,b,h,n,1,false,Math.PI/n)),c,x,y,z,1,1,zf)}
 function poly(p,c,z,pts,depth=.045){
    const s=new T.Shape();pts.forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y));s.closePath();
    return mesh(p,new T.ExtrudeGeometry(s,{depth,bevelEnabled:false}),c,0,0,z)
 }
 rig.updateMatrixWorld(true);
 function rest(n,sz=1){
   const o=node(n),p=group(o);
   p.quaternion.copy(o.getWorldQuaternion(new T.Quaternion())).invert();
   p.scale.setScalar(sz).divide(o.getWorldScale(V()));return p
 }
 const pos=n=>node(n).getWorldPosition(V());
 function bridge(a,b,c,width,height=width,rx=1,ry=1){
   const root=group(rig);
   const geom=g('link'+[height/width],()=>new T.CylinderGeometry(height/width,1,1,8,1,false,.3927));
   const o=mesh(root,geom,c,0,0,0);
   const av=node(a),bv=node(b),axis=V(0,1,0),start=V(),end=V(),delta=V();
   updates.push(()=>{
      start.setFromMatrixPosition(av.matrixWorld);end.setFromMatrixPosition(bv.matrixWorld);
      rig.worldToLocal(start);rig.worldToLocal(end);delta.subVectors(end,start);
      o.position.lerpVectors(start,end,.5);o.scale.set(width*rx,delta.length()*1.09,width*ry);
      o.quaternion.setFromUnitVectors(axis,delta.normalize())
   })
 }
 const place=(p,c,w,h,d,off=0)=>gem(rest(p),c,0,0,off,w,h,d,1);
 if(model==='medium'||model==='large'){
    const big=model==='large',s=big?2.2:1;
    rig.traverse(m=>{
     if(!m.isMesh)return;
     if(/_Head/i.test(m.name)){m.visible=false;return}
     m.material=mat(/_Body/i.test(m.name)?main:/_Leg/i.test(m.name)?ink:big?'#435261':'#304155')
    });
    const head=rest('head',big?1.05:1);
    if(big)head.position.z+=.25;
    const chest=rest('chest',s),belt=rest('hips',s);
    // Join the two equipment pieces even in tucked or seated poses.
    bridge('chest','head',ink,.125*s,.106*s);
    cy(head,ink,0,.025,0,.134,.129,.23,1,10);
    // Narrow banded helmet, recessed visor and comb.
    cy(head,ink,0,.39,.002,.451,.35,.67,1.1,10);
    cy(head,main,0,.74,-.013,.354,.484,.295,1.045,10);
    cy(head,main,0,.915,-.02,.218,.356,.066,1,10);
    cy(head,gold,0,.597,-.013,.485,.496,.05,1.04,10);
    if(!big){
      const comb=group(head);comb.rotation.y=Math.PI/2;
      poly(comb,glow,-.05,[[-.19,.87],[-.27,.95],[-.14,1.12],[.16,1.16],[.45,1.02],[.55,.89],[.18,.98],[.07,.92],[0,.87]],.10);
      poly(comb,main,-.052,[[-.19,.87],[-.13,1],[.07,1.04],[.31,.979],[.17,.967],[0,.87]],.103)
    }else{
      for(const sign of [-1,1]){
       const spike=group(head,.39*sign,.72,-.049);spike.rotation.z=-sign*.85;
       cy(spike,gold,0,.11,0,0,.11,.38)
      }
      box(head,steel,0,.735,.408,.094,.32,.105)
    }
    cy(head,main,0,.219,-.01,.439,.36,.27,1.074,10);
    cy(head,ink,0,.093,-.016,.372,.36,.053,1.094,10);
    box(head,main,0,.449,.448,.077,.358,.094);
    for(const sign of [-1,1]){
     box(head,'#fff2b1',.173*sign,.47,.462,.176,.052,.028).rotation.z=sign*.14;
     const ear=cy(head,steel,sign*.423,.469,-.025,.118,.118,.074);ear.rotation.z=Math.PI/2;
     cy(head,gold,sign*.464,.466,-.025,.064,.064,.041).rotation.z=Math.PI/2;
     for(let j=0;j<2;j++)box(head,ink,sign*(.107+.074*j),.236,.412,.034,.12,.029).rotation.z=.12*sign;
     const arm=rest('upperarm'+(sign>0?'l':'r'),s);
     const shoulder=group(arm,sign*(big?.13:.138),.042,0);
     cy(shoulder,main,0,.028,0,big?.148:.129,big?.235:.19,big?.23:.21,1.06);
     cy(shoulder,big?steel:gold,0,-.069,0,big?.237:.19,big?.233:.19,.036,1.06);
     const hand=rest('hand'+(sign>0?'l':'r'),s);
     gem(hand,ink,.061*sign,0,0,.153,.139,.132,1)
    }
    cy(chest,ink,0,.20,0,big?.425:.31,big?.46:.355,.138,.86);
    cy(chest,big?main:glow,0,.234,.023,big?.46:.339,big?.472:.355,.085,.89);
    cy(belt,ink,0,.11,0,big?.346:.335,big?.332:.325,.135,.79);
    box(belt,gold,0,.117,.256,.162,.106,.072);
    const badge=group(chest,0,.01,big?.331:.284);
    poly(badge,gold,0,[[0,-.15],[-.132,.067],[0,.027],[.132,.067]]);
    if(row.weapon==='剑盾'){
       const anchor=group(node('handslotl'));anchor.scale.setScalar(s*(big?1.04:1));
       const pts=[[0,.59],[.467,.432],[.448,-.12],[.27,-.413],[0,-.59],[-.27,-.413],[-.448,-.12],[-.467,.432]];
       for(const [color,z,sz,d] of [[ink,.03,1,.10],[gold,.135,.99,.05],[main,.188,.894,.03],[ink,.22,.72,.018]]){
         const p=poly(anchor,color,z,pts.map(([x,y])=>[x*sz,y*sz]),d);
       }
       poly(anchor,glow,.24,[[0,.302],[.106,.104],[.052,-.05],[0,-.237],[-.052,-.05],[-.106,.104]]);
       for(const f of [-1,1]){
        poly(anchor,gold,.24,[[.13*f,.063],[.27*f,.176],[.236*f,0],[.102*f,-.127]]);
        gem(anchor,steel,.349*f,.35,.206,.033,.033,.033)
       }
       box(anchor,ink,0,0,.052,.1,.41,.118)
    }
    function blade(hand,kind){
       const p=group(node('handslot'+hand));p.scale.setScalar(s);
       const double=['大剑','重锤'].includes(kind);
       cy(p,'#633c2a',0,double?.25:.016,0,.045,.045,double?1.26:.57,1.05);
       cy(p,gold,0,double?-.36:-.269,0,.073,.072,.10);
       if(kind==='重锤'){
          cy(p,ink,0,1,0,.092,.082,.87);
          box(p,ink,0,1.29,0,.406,.462,.762);
          box(p,main,0,1.296,0,.443,.516,.354);
          for(const q of [-1,1]){
            box(p,steel,0,1.285,q*.391,.458,.49,.127);
            box(p,gold,0,1.285,q*.289,.417,.479,.044);
            gem(p,gold,.233*q,1.302,0,.048,.117,.113);
          }
          cy(p,gold,0,1.57,0,.108,.139,.106);
       }else if(kind==='双斧'){
          box(p,ink,0,.67,0,.112,1,.11);
          const axe=group(p);axe.rotation.y=Math.PI*.5;
          poly(axe,steel,-.06,[[-.16,1.14],[.089,1.13],[.304,1.24],[.356,.944],[.302,.771],[.152,.874],[-.16,.926]],.12);
          box(p,gold,0,1.04,0,.166,.238,.132)
       }else{
          const steelRoot=group(p,0,double?.63:.229,0);
          steelRoot.rotation.y=Math.PI*.5;
          const l=double?1.576:kind==='双刀'?.74:1.055, w=double?.158:.093;
          box(steelRoot,ink,0,0,0,double?.69:.447,.086,.137);
          box(steelRoot,gold,0,.049,0,double?.576:.36,.051,.143);
          poly(steelRoot,steel,-.042,[[-w,.083],[w,.083],[w*.975,l*.82],[0,l],[-w*.98,l*.82]],.084);
          poly(steelRoot,'#7693a4',.043,[[-w,.083],[0,.083],[0,l],[-w*.98,l*.82]],.003);
          box(steelRoot,gold,0,.13,0,w*1.37,.1,.114)
       }
    }
    if(['单剑','剑盾','大剑','重锤','双刀','双斧'].includes(row.weapon))blade('r',row.weapon);
    if(['双刀','双斧'].includes(row.weapon))blade('l',row.weapon)
 }else if(model==='fox'){
   const red='#cd4d17',copper='#ed7229',chocolate='#472c2e',white='#fff1d8';
   bridge('hips','spine_1',red,.255,.266);bridge('spine_1','spine_3',copper,.269,.246);
   bridge('spine_3','spine_5',copper,.23,.202);bridge('spine_5','head',white,.212,.18);
   place('hips',red,.253,.248,.303);place('spine_3',copper,.241,.288,.287);
   const chest=rest('spine_4');gem(chest,white,0,-.094,.061,.202,.292,.215,1);
   const h=rest('head');gem(h,copper,0,.01,-.015,.282,.242,.242,1);
   gem(h,white,0,-.08,.123,.212,.143,.221);
   gem(h,copper,0,.01,.14,.18,.117,.199);
   gem(h,chocolate,0,-.039,.32,.064,.05,.041,1);
   for(const f of [-1,1]){
      const ear=group(h,.167*f,.203,-.025);ear.rotation.z=-.246*f;ear.rotation.x=-.12;
      cy(ear,red,0,.06,0,.008,.137,.331,.65,4);
      cy(ear,chocolate,0,.094,.037,.003,.096,.25,.55,4);
      gem(h,white,f*.173,-.068,.026,.154,.123,.152);
      gem(h,chocolate,f*.139,.05,.182,.033,.043,.026,1);
      gem(h,white,f*.141,.066,.2,.009,.011,.011);
      for(const isBack of [true,false]){
       const n=k=>(isBack?'back':'front')+'_leg_'+k+'_'+(f>0?'l':'r');
       const knee=n('lower'),up=n('upper'),foot=n('foot'),ankle=n('ankle');
       bridge(up,knee,red,isBack?.156:.112,.067);
       place(up,copper,isBack?.139:.117,isBack?.25:.21,isBack?.185:.114);
       bridge(knee,ankle,chocolate,.074,.05);
       bridge(ankle,foot,chocolate,.054,.045);
       place(foot,chocolate,.064,.05,.103,.04)
      }
   }
   for(let [i,w,w2]of [[1,.088,.146],[2,.146,.193],[3,.193,.153],[4,.153,.019]])
     bridge('tail_'+i,i===4?'tail_tip':'tail_'+(i+1),i===4?white:red,w,w2);
 }else if(model==='bird'){
   const blue='#245473',teal='#167f93',ch='#e89830',paper='#fff4d7';
   place('hips',blue,.171,.132,.226);bridge('hips','spine_2',blue,.18,.145,1,1.035);
   place('spine_1',teal,.173,.165,.254);bridge('spine_2','head',paper,.14,.105);
   const h=rest('head');gem(h,teal,0,.025,0,.141,.143,.168,1);
   const mouth=group(h,0,-.016,.208);mouth.rotation.x=Math.PI*.55;cy(mouth,ch,0,0,0,.006,.072,.264);
   for(const sign of [-1,1]){
     gem(h,'#102631',sign*.109,.049,.086,.029,.029,.029);
     const leg=x=>x+'_'+(sign>0?'L':'R'),wing=n=>leg('wing_'+n);
     bridge(leg('UpperLeg'),leg('LowerLeg'),blue,.047,.027);
     bridge(leg('LowerLeg'),leg('AnkleLeg'),ch,.027,.018);
     bridge(leg('AnkleLeg'),leg('Foot'),ch,.019,.013);
     bridge(leg('Foot'),leg('Toes_tip'),ch,.019,.01);
     for(let i=1;i<5;i++){
       bridge(wing(i),wing(i+1),i<3?teal:blue,.077-i*.008,.066-i*.008,1.1,1.5);
       const a=wing('feather_'+i+'_1'),b=wing('feather_'+i+'_2');
       bridge(a,b,i<3?teal:blue,.071,.027,1.26,1);
       const o=group(rig);const pts=[wing(i),wing(i+1),b,a].map(n=>node(n));const geom=new T.BufferGeometry();
       const verts=new Float32Array(12);geom.setAttribute('position',new T.BufferAttribute(verts,3));geom.setIndex([0,1,2,0,2,3]);
       mesh(o,geom,i<3?teal:blue,0,0,0);
       updates.push(()=>{pts.forEach((v,k)=>rig.worldToLocal(V().setFromMatrixPosition(v.matrixWorld)).toArray(verts,k*3));geom.attributes.position.needsUpdate=true;geom.computeVertexNormals();geom.computeBoundingBox();geom.computeBoundingSphere()})
     }
     bridge(wing(5),leg('wing_tip'),blue,.056,.007)
   }
   bridge('tail_1','tail_tip',blue,.098,.023,1.8,1);
 }else if(row.skeleton){
    // Skeleton-only sources stay visibly unskinned. Use actual node lengths.
    const joints=[];
    rig.updateMatrixWorld(true);
    rig.traverse(o=>{ if(o.isBone||o.name&&o.parent&&o.parent!==rig&&o.type==='Object3D')joints.push(o) });
    const edges=joints.filter(o=>joints.includes(o.parent));
    const span=new T.Box3();
    for(const j of joints)span.expandByPoint(j.getWorldPosition(V()));
    const scale=Math.max(.001,span.getSize(V()).length());
    const dark=mat('#ffffff'),middle=mat(ink);
    const point=g('joint',()=>new T.IcosahedronGeometry(1,1)),shaft=g('rod',()=>new T.CylinderGeometry(.72,1,1,7));
    const ball=new T.InstancedMesh(point,dark,joints.length);
    const rods=new T.InstancedMesh(shaft,middle,edges.length);
    ball.frustumCulled=rods.frustumCulled=false;
    rig.add(ball,rods);
    const tmp=new T.Object3D(),up=V(0,1,0),a=V(),b=V(),delta=V(),local=new T.Matrix4();
    updates.push(()=>{
      local.copy(rig.matrixWorld).invert();
      for(const [i,j] of joints.entries()){
        const root=/hips|spine|head/.test(j.name);
        tmp.position.setFromMatrixPosition(j.matrixWorld).applyMatrix4(local);
        tmp.scale.setScalar(scale*(root?.014:.008));
        tmp.quaternion.identity();tmp.updateMatrix();ball.setMatrixAt(i,tmp.matrix);
        ball.setColorAt(i,root?new T.Color(gold):new T.Color(main))
      }
      for(const [i,j] of edges.entries()){
        a.setFromMatrixPosition(j.parent.matrixWorld).applyMatrix4(local);
        b.setFromMatrixPosition(j.matrixWorld).applyMatrix4(local);delta.subVectors(b,a);
        tmp.position.lerpVectors(a,b,.5);
        tmp.scale.set(scale*.008,delta.length(),scale*.008);
        tmp.quaternion.setFromUnitVectors(up,delta.normalize());tmp.updateMatrix();rods.setMatrixAt(i,tmp.matrix)
      }
      ball.instanceMatrix.needsUpdate=rods.instanceMatrix.needsUpdate=true;
      if(ball.instanceColor)ball.instanceColor.needsUpdate=true
    })
  }else if(model==='ual'){
    rig.traverse(m=>{if(m.isMesh)m.material=mat(/_2$/.test(m.name)?ink:main)})
 }
 return ()=>{if(updates.length){rig.updateMatrixWorld(true);updates.forEach(f=>f())}}
}
