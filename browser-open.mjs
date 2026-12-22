import {spawn} from 'node:child_process';
import {join} from 'node:path';
import {existsSync} from 'node:fs';
import {Problem} from './store.mjs';

export async function openLocalBrowser(entry,{platform=process.platform,launch=spawn,exists=existsSync,programFilesX86=process.env['ProgramFiles(x86)']??'C:\\Program Files (x86)',programFiles=process.env.ProgramFiles??'C:\\Program Files',localAppData=process.env.LOCALAPPDATA}={}){
 let url;try{url=new URL(entry);}catch{throw new Problem(400,'浏览器入口需为本机工作台链接');}
 if(typeof entry!=='string'||entry.length>2048||!/^http:\/\/127\.0\.0\.1:\d+\//.test(entry)||url.protocol!=='http:'||url.hostname!=='127.0.0.1'||!url.port||url.username||url.password||url.pathname!=='/open'||[...url.searchParams.keys()].join(',')!=='key'||!/^[a-f0-9]{48}$/.test(url.searchParams.get('key')??''))throw new Problem(400,'仅打开已生成的本机工作台入口');
 if(platform!=='win32')throw new Problem(501,'当前平台请使用上方本机链接打开工作台');
 const browser=[...([programFiles,programFilesX86,...(localAppData?[localAppData]:[])].map(root=>({executable:join(root,'Google/Chrome/Application/chrome.exe'),opener:'google-chrome'}))),...([programFilesX86,programFiles].map(root=>({executable:join(root,'Microsoft/Edge/Application/msedge.exe'),opener:'microsoft-edge'})))].find(browser=>exists(browser.executable));
 if(!browser)throw new Problem(501,'未找到已安装的Chrome或Edge浏览器，请手动打开上方本机链接');
 await new Promise((resolve,reject)=>{
  let child;try{child=launch(browser.executable,['--new-window',entry],{shell:false,windowsHide:false,detached:true,stdio:'ignore'});}catch{reject(new Problem(502,'未能请求浏览器，请使用上方本机链接'));return;}
  if(!child||typeof child.once!=='function'){reject(new Problem(502,'浏览器打开器没有返回有效回执'));return;}
  child.once('error',()=>reject(new Problem(502,'未能请求浏览器，请使用上方本机链接')));
  child.once('spawn',()=>{child.unref?.();resolve();});
 });
 return {status:'requested',effect:'local_browser_open',opener:browser.opener};
}
