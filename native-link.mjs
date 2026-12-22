export const nativeLinkPrefix='linked:';
export const nativeLinkDepth=16;
const hash=/^[a-f0-9]{64}$/;
export function localReferencePath(sourcePath,href){
 if(typeof sourcePath!=='string'||typeof href!=='string'||!href||href.length>1200||/^[a-z][a-z0-9+.-]*:/i.test(href)||href.startsWith('//'))return null;
 let path;try{path=decodeURIComponent(href.split(/[?#]/,1)[0]).replaceAll('\\','/');}catch{return null;}
 if(!path||path.startsWith('/')||path.includes(':')||/[\x00-\x1f]/.test(path))return null;
 const parts=sourcePath.replaceAll('\\','/').split('/').slice(0,-1);
 for(const part of path.split('/')){if(!part||part==='.')continue;if(part==='..'){if(!parts.length)return null;parts.pop();}else parts.push(part);}
 return parts.join('/');
}
export function protectedReferencePath(path){return path.split('/').some(part=>part.toLowerCase()==='node_modules'||part.startsWith('.')&&part!=='.tmp');}
export function readNativeLink(id){
 if(typeof id!=='string'||!id.startsWith(nativeLinkPrefix)||id.length>11000||!/^[A-Za-z0-9_-]+$/.test(id.slice(nativeLinkPrefix.length)))throw Error('引用身份无效');
 let value;try{const raw=id.slice(nativeLinkPrefix.length).replaceAll('-','+').replaceAll('_','/');value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(raw),char=>char.charCodeAt(0))));}catch{throw Error('引用身份无法解码');}
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).sort().join(',')!=='root,rootRev,trail,v'||value.v!==1||typeof value.root!=='string'||!value.root||value.root.length>1000||value.root.startsWith(nativeLinkPrefix)||value.root.startsWith('task:')||!hash.test(value.rootRev)||!Array.isArray(value.trail)||!value.trail.length||value.trail.length>nativeLinkDepth||value.trail.some(row=>!row||typeof row!=='object'||Object.keys(row).sort().join(',')!=='href,parentRev'||typeof row.href!=='string'||!row.href||row.href.length>1200||!hash.test(row.parentRev)))throw Error('引用路径格式无效或超过范围');
 return value;
}
export function encodeNativeLink(value){
 const canonical={v:1,root:value.root,rootRev:value.rootRev,trail:value.trail.map(({href,parentRev})=>({href,parentRev}))},bytes=new TextEncoder().encode(JSON.stringify(canonical));
 const id=nativeLinkPrefix+btoa(Array.from(bytes,byte=>String.fromCharCode(byte)).join('')).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');readNativeLink(id);return id;
}
export function nativeLinkFor(record,href){
 const path=localReferencePath(record?.sourcePath,href);if(!path||!record?.id||!hash.test(record.rev))throw Error('无法绑定原引用');
 const ancestor=record.linkAncestors?.find(row=>row.sourcePath===path);if(ancestor)return {id:ancestor.id,rev:ancestor.rev};
 const basis=record.linkBasis??{v:1,root:record.id,rootRev:record.rev,trail:[]};
 return {id:encodeNativeLink({...basis,trail:[...basis.trail,{href,parentRev:record.rev}]})};
}
