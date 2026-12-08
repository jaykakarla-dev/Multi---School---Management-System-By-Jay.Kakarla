import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces';

export async function downloadPdf(title:string, content:Content, landscape=false) {
  const [{default:pdfMake},{default:fonts}] = await Promise.all([
    import('pdfmake/build/pdfmake'), import('pdfmake/build/vfs_fonts')
  ]);
  const document:TDocumentDefinitions={
    info:{title,creator:'Campus Atlas'},pageOrientation:landscape?'landscape':'portrait',
    pageMargins:[36,42,36,42], defaultStyle:{fontSize:10,color:'#1a2923'},
    footer:(page,total)=>({text:page+' / '+total,alignment:'right',margin:[0,8,36,0],fontSize:9}),
    content:[{text:title,bold:true,fontSize:19,color:'#116849',margin:[0,0,0,14]},content],
  };
  const filename=(title.replace(/[^\p{L}\p{N}_-]+/gu,'-').replace(/^-+|-+$/g,'').slice(0,100)||'document')+'.pdf';
  await new Promise<void>((resolve)=>pdfMake.createPdf(document,undefined,undefined,fonts).download(filename,resolve));
}
export function rowsForPdf(columns:string[],rows:Record<string,unknown>[]):Content {
  if(!rows.length)return {text:'No records in this selection.'};
  if(columns.length>6)return rows.map((row,i)=>({stack:[
    {text:'Record '+(i+1),bold:true,margin:[0,7,0,4]},...columns.map(key=>({text:[{text:key+'  ',bold:true},String(row[key]??'')]}))
  ]}));
  return {layout:'lightHorizontalLines',table:{headerRows:1,widths:columns.map(()=>'*'),
    body:[columns.map(c=>({text:c,bold:true})),...rows.map(row=>columns.map(c=>String(row[c]??'')))]}};
}
