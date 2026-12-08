export function parseCsv(csvText:string) {
  const records:string[][]=[];
  let fields:string[]=[], cell='', quoted=false, closed=false;
  const endRow=()=>{fields.push(cell);if(fields.length>1 || fields[0]!.trim()) records.push(fields);fields=[];cell='';closed=false;};
  const input=csvText.replace(/^\uFEFF/,'');
  for(let i=0;i<input.length;i++){
    const ch=input[i]!;
    if(quoted){
      if(ch!=='"') cell+=ch;
      else if(input[i+1]==='"'){cell+='"';i++;}
      else {quoted=false;closed=true;}
    } else if(ch===','){fields.push(cell);cell='';closed=false;}
    else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&input[i+1]==='\n')i++;endRow();}
    else if(ch==='"'&&!cell&&!closed) quoted=true;
    else if(closed||ch==='"') throw Error('Invalid quotation in CSV.');
    else cell+=ch;
  }
  if(quoted)throw Error('Unclosed quoted CSV field.');
  endRow();
  const columns=(records.shift()||[]).map(v=>v.trim());
  if(!columns.length||columns.some(c=>!c)||new Set(columns).size!==columns.length)throw Error('Use a nonempty, unique name for each column.');
  const rows=records.map((record,i)=>{
    if(record.length!==columns.length)throw Error('Column count differs in record '+(i+2)+'.');
    return Object.fromEntries(columns.map((column,index)=>[column,record[index]!]));
  });
  return {columns,rows};
}
