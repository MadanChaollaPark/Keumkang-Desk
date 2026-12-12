import {zip} from './archive-fixture.mjs';
const main='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
export const t=s=>`<t>${s}</t>`;
export const sheet=rows=>`<worksheet xmlns="${main}"><sheetData>${rows}</sheetData></worksheet>`;
export const row=(i,cols)=>`<row r="${i}">${cols.map((c,j)=>{
 if(c==null)return '';
 const cell=typeof c==='number'?`<v>${c}</v>`:typeof c==='string'?`t="inlineStr"><is>${t(c)}</is>`:c.raw;
 return `<c r="${String.fromCharCode(65+j)}${i}"${cell.startsWith('<')?'>':' '}${cell}</c>`
}).join('')}</row>`;
export function workbook(rows,options={}){
 const {first='sheet1',others=[],extra=[],shared=[],book='',state='',mode='',target='worksheets/'+first+'.xml'}=options;
 const pages=[[first,sheet(rows)],...others];
 const out=[
 ['xl/workbook.xml',`<workbook xmlns="${main}" xmlns:r="${rel}"><workbookPr ${book}/><sheets>${pages.map(([f],i)=>`<sheet name="${f}" sheetId="${i+1}" r:id="rId${i+5}" ${i?'':state}/>`).join('')}</sheets></workbook>`],
 ['xl/_rels/workbook.xml.rels',`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${pages.map(([f],i)=>`<Relationship Id="rId${i+5}" Type="${rel}/worksheet" Target="${i?'worksheets/'+f+'.xml':target}" ${i?'':mode}/>`).join('')}${shared.length?`<Relationship Id="rId1" Type="${rel}/sharedStrings" Target="sharedStrings.xml"/>`:''}</Relationships>`],
 ...pages.map(([f,data])=>['xl/worksheets/'+f+'.xml',data]),
 ...(shared.length?[['xl/sharedStrings.xml',`<sst xmlns="${main}">${shared.map(s=>`<si>${s}</si>`).join('')}</sst>`]]:[]),...extra
 ];
 return zip(out)
}
