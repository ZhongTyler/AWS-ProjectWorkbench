import {drawHarbor} from './beacon-model.mjs';

export const locations=['旧吊机','渔船','仓库门'];
export function harborBuild(version){
  if(![1,2].includes(version))throw Error('未知码头版本');
  return {scene:'harbor-door-1',version,outline:version===2};
}
export function readHarborBuild(value){
  if(!value||value.scene!=='harbor-door-1'||typeof value.outline!=='boolean')throw Error('需要码头场景的构建描述');
  const spec=harborBuild(value.version);
  if(value.outline!==spec.outline)throw Error('提示配置与版本不符');
  return spec;
}
export function drawDock(canvas,spec,position){
  drawHarbor(canvas,'A',0,position??22);
  const g=canvas.getContext('2d');
  function block(x,y,w,h,color){g.fillStyle=color;g.fillRect(x,y,w,h);}
  block(27,38,5,48,'#656d68');block(20,38,41,4,'#a59d84');block(55,41,1,16,'#b5ad94');block(53,57,5,3,'#9b967b');
  block(93,77,38,5,'#955c4d');block(99,82,25,3,'#845747');block(110,57,2,19,'#c5a187');block(113,62,7,12,'#a7bdb6');
  block(182,48,44,38,'#576365');block(178,45,52,5,'#7c7568');block(194,58,16,28,'#454f52');
  if(spec.outline){g.strokeStyle='#ffe89b';g.lineWidth=2;g.strokeRect(194,58,16,27);}
}
export const harborX=[33,111,199];
