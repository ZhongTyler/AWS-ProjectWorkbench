import {Problem} from './store.mjs';

// A path-derived native identity may survive a move only with the original
// host's committed relocation receipt. The marker is not an arbitrary alias.
export function verifyNativeIdentity(db,hostId,source,schema){
 const marker=source.nativeIdentity;if(marker===undefined)return;
 if(schema!==4||!source.adapter||source.writable||marker?.schema!==1||Object.keys(marker).sort().join(',')!=='id,receipt,schema'||marker.id!==source.id||!/^native:[a-f0-9]{32}$/.test(marker.id)||typeof marker.receipt!=='string'||!marker.receipt||marker.receipt.length>150)throw new Problem(409,'原生来源迁移身份不兼容');
 const row=db.prepare('SELECT result FROM receipts WHERE key=?').get(marker.receipt);
 let proof;try{proof=JSON.parse(row?.result??'null');}catch{}
 if(proof?.hostProjectId!==hostId||proof.relocation?.schema!==1||proof.relocation.sourceId!==source.id||proof.relocation.toPath!==source.path)throw new Problem(409,'原生来源迁移缺少匹配的原回执');
}
