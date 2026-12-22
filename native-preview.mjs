import http from 'node:http';
import {randomBytes} from 'node:crypto';

// A distinct origin permits the game's storage without giving it the workbench origin.
export async function nativePreview(parentOrigin,bytes) {
  const key=randomBytes(24).toString('hex');
  const server=http.createServer((req,res)=>{
    const host='127.0.0.1:'+server.address().port,url=new URL(req.url,'http://'+host);
    if(req.method!=='GET'||req.headers.host!==host||url.pathname!=='/game'||url.searchParams.get('key')!==key){res.writeHead(403);return res.end();}
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
      'Content-Security-Policy':`sandbox allow-scripts allow-same-origin; default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'none'; frame-ancestors ${parentOrigin}; base-uri 'none'; form-action 'none'`});
    res.end(bytes);
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  return {url:'http://127.0.0.1:'+server.address().port+'/game?key='+key,server};
}
