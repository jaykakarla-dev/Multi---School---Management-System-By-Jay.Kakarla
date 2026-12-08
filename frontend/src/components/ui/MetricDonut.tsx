import { chartPoint } from './ChartTooltip';
export type Slice={label:string;value:number;color:string};
type Props={name:string;items:Slice[];format?:(value:number)=>string;context:string;center:string;caption:string;small?:boolean};
export function MetricDonut({name,items,format=String,context,center,caption,small}:Props){
  const total=items.reduce((sum,s)=>sum+s.value,0);
  if (total === 0) return <div className="metric-empty" data-chart-group={name} role="status">
    <span className="metric-empty-ring" aria-hidden="true"/><div><strong>No records</strong><small>{context}</small></div>
  </div>;
  let position=0;
  const data=items.map(item=>{
    const fraction=item.value/total, start=position;
    position+=fraction;
    const detail=format(item.value)+' of '+format(total)+' · '+(100*fraction).toLocaleString(undefined,{maximumFractionDigits:1})+'% · '+context;
    return {...item,fraction,start,props:chartPoint(item.label,detail,item.label)};
  });
  const point=(turn:number)=>[50+39*Math.sin(2*Math.PI*turn),50-39*Math.cos(2*Math.PI*turn)].join(' ');
  return <div data-chart-group={name} className={'metric-donut'+(small?' metric-donut-small':'')}>
    <div className="metric-ring"><svg viewBox="0 0 100 100" role="group" aria-label={name}>
      <circle cx="50" cy="50" r="39" stroke="var(--chart-empty,#d8e1db)" strokeWidth="10" fill="none"/>
      {data.filter(s=>s.fraction>0).map(s=>s.fraction>=1 ?
        <circle key={s.label} {...s.props} cx="50" cy="50" r="39" stroke={s.color} className="metric-arc"/> :
        <path key={s.label} {...s.props} d={'M '+point(s.start)+' A 39 39 0 '+(s.fraction>.5?'1':'0')+' 1 '+point(s.start+s.fraction)} stroke={s.color} className="metric-arc"/>)}
      <circle className="metric-summary" cx="50" cy="50" r="30" fill="transparent" {...chartPoint(name,center+' '+caption+' · '+format(total)+' total · '+context)}/>
    </svg><div className="metric-center"><strong>{center}</strong><small>{caption}</small></div></div>
    <div className="metric-legend">{data.map(s=><button type="button" key={s.label} {...s.props}><span className="metric-dot" style={{background:s.color}}/><span>{s.label}</span><strong>{format(s.value)}{total > 0 && <small className="metric-share">{(100 * s.fraction).toLocaleString(undefined, {maximumFractionDigits: 1})}%</small>}</strong></button>)}</div>
  </div>;
}
