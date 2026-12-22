import {Marked} from './marked-v17.mjs';
import {localReferencePath,nativeLinkFor,protectedReferencePath} from './native-link.mjs';
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const slug=value=>String(value).toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu,'').trim().replace(/\s+/g,'-');
const decode=value=>{try{return decodeURIComponent(value);}catch{return value;}};
export const markdownText=tokens=>(tokens??[]).map(token=>token.tokens?markdownText(token.tokens):token.text??token.raw??'').join('');
export function markdownReferences(text){
 const parser=new Marked(),seen=new Set(),rows=[];parser.walkTokens(parser.lexer(String(text??'')),token=>{if(token.type==='link'&&token.href&&!/^[a-z][a-z0-9+.-]*:/i.test(token.href)&&!token.href.startsWith('#')&&!seen.has(token.href)){seen.add(token.href);rows.push({label:token.text??token.href,href:token.href});}});return rows;
}
export function renderMarkdown(text,{module,record,omitTitle}={}) {
  const headings=new Map();
  let skipTitle=false;
  const parser=new Marked({gfm:true,renderer:{
    html({text}){return escape(text);},
    heading({text,tokens,depth}){const base=slug(text),count=headings.get(base)??0;headings.set(base,count+1);const id=`doc-${escape(base)}${count?'-'+count:''}`;if(skipTitle&&depth===1){skipTitle=false;return `<span id="${id}" class="doc-title-anchor" aria-hidden="true"></span>`;}return `<h${depth} id="${id}">${this.parser.parseInline(tokens)}</h${depth}>`;},
    link({href,tokens}){
      const label=this.parser.parseInline(tokens);
      if(/^https?:\/\//i.test(href))return `<a href="${escape(href)}" target="_blank" rel="noopener noreferrer">${label} ↗</a>`;
      if(!href||/^[a-z][a-z0-9+.-]*:/i.test(href)||href.startsWith('//'))return label;
      if(href.startsWith('#'))return `<a href="#doc-${escape(slug(decode(href.slice(1))))}">${label}</a>`;
      try{
        const path=localReferencePath(record?.sourcePath,href),fragment=href.includes('#')?'doc-'+slug(decode(href.slice(href.indexOf('#')+1))):'';
        if(path&&path===record?.sourcePath&&fragment)return `<a href="#${escape(fragment)}">${label}</a>`;
        const registered=path&&module?.documents.some(item=>item.path?.toLowerCase()===path.toLowerCase()||item.id==='project-state'&&path==='project-state.json');
        if(module&&record&&path&&(registered||module.linkedDocuments!==false&&!protectedReferencePath(path)&&/\.(md|txt)$/i.test(path))){const link=nativeLinkFor(record,href);return `<button class="text-button" data-action="native-document" data-module="${escape(module.id)}" data-document="${escape(link.id)}" ${link.rev?`data-rev="${escape(link.rev)}"`:''} ${fragment?`data-anchor="${escape(fragment)}"`:''}>${label}</button>`;}
      }catch{}
      return `<span class="native-reference" title="原引用：${escape(href)}">${label}</span>`;
    },
    image({href,text}){
      if(!record?.sourcePath||!href||/^[a-z][a-z0-9+.-]*:/i.test(href)||href.startsWith('//'))return `<span class="source-info">图片：${escape(text||href)}（原链接保留）</span>`;
      const query=new URLSearchParams({module:module.id,id:record.id,rev:record.rev,href});
      return `<figure><img src="/api/native-media?${escape(query)}" data-source-href="${escape(href)}" alt="${escape(text)}" loading="lazy"><figcaption>${escape(text)}</figcaption></figure>`;
    }
  }});
  const tokens=parser.lexer(String(text??'')),first=tokens.find(token=>token.type!=='space');skipTitle=first?.type==='heading'&&first.depth===1&&markdownText(first.tokens)===omitTitle;return parser.parser(tokens);
}
