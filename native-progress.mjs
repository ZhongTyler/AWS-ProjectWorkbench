import {createHash} from 'node:crypto';
import {Marked} from './marked-v17.mjs';
import {Problem} from './store.mjs';
const inline=tokens=>(tokens??[]).map(token=>['image','code'].includes(token.type)?'':token.tokens?inline(token.tokens):token.text??token.raw??'').join('');
const textBlocks=tokens=>(tokens??[]).flatMap(token=>token.type==='paragraph'?[inline(token.tokens)]:token.type==='list'?token.items.map(item=>inline(item.tokens)):token.type==='blockquote'?textBlocks(token.tokens):[]);
function tablePreview(body,selection){
 const {keyColumn,key,valueColumn}=selection,required=[keyColumn,valueColumn];
 const tables=body.filter(token=>token.type==='table'&&required.every(label=>token.header.filter(cell=>cell.text===label).length===1));
 if(tables.length!==1)throw new Problem(409,'原进度预览表缺失或列不唯一');
 const table=tables[0],columns=table.header.map(cell=>cell.text),cellText=cell=>inline(cell?.tokens).trim();
 const rows=table.rows.filter(row=>cellText(row[columns.indexOf(keyColumn)])===key);
 if(rows.length!==1)throw new Problem(409,'原进度预览行缺失或重复：'+key);
 const preview=cellText(rows[0][columns.indexOf(valueColumn)]);
 if(!preview)throw new Problem(409,'原进度预览单元格为空：'+key);
 return {preview,tableRows:{keyColumn,valueColumn,rows:table.rows.map(row=>({key:cellText(row[columns.indexOf(keyColumn)]),value:cellText(row[columns.indexOf(valueColumn)])}))}};
}

// Display selected original sections. A paragraph is never a new task or a status.
export function progressExcerpts(document,content){
 const selected=document.progressSections;
 if(selected===undefined)return [];
 const picks=Array.isArray(selected)?selected.map(value=>typeof value==='string'?{heading:value}:value):[];
 if(document.role!=='progress'||!String(document.path).toLowerCase().endsWith('.md')||!Array.isArray(selected)||!picks.length||picks.length>6||picks.some(value=>!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(key=>!['heading','previewContains','previewSentenceContains','previewTable'].includes(key))||typeof value.heading!=='string'||!value.heading.trim()||value.heading.length>180||value.previewContains!==undefined&&(typeof value.previewContains!=='string'||!value.previewContains.trim()||value.previewContains.length>200)||value.previewSentenceContains!==undefined&&(typeof value.previewSentenceContains!=='string'||!value.previewSentenceContains.trim()||value.previewSentenceContains.length>200||value.previewContains!==undefined||value.previewTable!==undefined)||value.previewTable!==undefined&&(!value.previewTable||typeof value.previewTable!=='object'||Array.isArray(value.previewTable)||Object.keys(value.previewTable).sort().join(',')!=='key,keyColumn,valueColumn'||Object.values(value.previewTable).some(item=>typeof item!=='string'||!item.trim()||item.length>180)||value.previewTable.keyColumn===value.previewTable.valueColumn||value.previewContains!==undefined))||new Set(picks.map(value=>value.heading)).size!==picks.length)throw new Problem(409,'原进度节选需要Markdown进度原文及最多6个唯一标题');
 const tokens=new Marked().lexer(content.toString('utf8').replace(/^\uFEFF/,'')),rev=createHash('sha256').update(content).digest('hex');
 return picks.map(({heading,previewContains,previewSentenceContains,previewTable})=>{
  const matches=tokens.map((token,index)=>({token,index})).filter(({token})=>token.type==='heading'&&token.text===heading);
  if(matches.length!==1)throw new Problem(409,'原进度标题缺失或重复：'+heading);
  const {index}=matches[0];let end=tokens.findIndex((token,at)=>at>index&&token.type==='heading');if(end<0)end=tokens.length;
  const body=tokens.slice(index+1,end),note=body.map(token=>token.raw).join('');
  if(!note.trim()||note.length>24000)throw new Problem(409,'原进度段落为空或超过节选范围：'+heading);
  const blocks=body.flatMap(token=>token.type==='paragraph'?[inline(token.tokens)]:token.type==='list'?token.items.map(item=>inline(item.tokens)):[]);
  const candidates=textBlocks(body);
  const matched=previewContains===undefined?blocks.slice(0,1):candidates.filter(text=>text.includes(previewContains));
  if(previewContains!==undefined&&matched.length!==1)throw new Problem(409,'原进度预览段落缺失或重复：'+heading);
  const sentences=previewSentenceContains===undefined?[]:candidates.flatMap(block=>[...new Intl.Segmenter('zh',{granularity:'sentence'}).segment(block)].map(part=>part.segment.trim())).filter(sentence=>sentence.includes(previewSentenceContains));
  if(previewSentenceContains!==undefined&&sentences.length!==1)throw new Problem(409,'原进度预览句缺失或重复：'+heading);
  const table=previewTable?tablePreview(body,previewTable):null,preview=table?table.preview:previewSentenceContains!==undefined?sentences[0]:matched[0]??'';
  return {heading,documentId:document.id,sourcePath:document.path,rev,note,preview,...(previewContains!==undefined||previewSentenceContains!==undefined||previewTable?{previewSelected:true}:{}),...(previewTable?{previewRow:{column:previewTable.keyColumn,key:previewTable.key},tableRows:table.tableRows}:{})};
 });
}
