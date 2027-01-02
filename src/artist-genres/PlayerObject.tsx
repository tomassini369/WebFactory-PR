import type {GenreId} from './genres'

const range=(count:number)=>Array.from({length:count},(_,i)=>i)
const beats=['1000100010001000','0000100000001000','1010101010101010','1001000100100001']

/** The thing that plays music in each style: it comes alive while the song plays. Decorative; the real controls are beside it. */
export default function PlayerObject({genre,photo,name,song}:{genre:GenreId;photo:string;name:string;song:string}){
 if(genre==='electronica')return <div className="ag-steps">{beats.map((row,r)=>[...row].map((on,c)=><i key={r+'-'+c} data-on={on==='1'||undefined} style={{'--c':c} as React.CSSProperties}/>))}</div>
 if(genre==='pop')return <div className="ag-cd"><div className="ag-spin"><img src={photo} alt=""/><i/></div></div>
 if(genre==='orquesta')return <div className="ag-theatre"><img src={photo} alt=""/><i className="left"/><i className="right"/><b/></div>
 if(genre==='covers')return <svg className="ag-tape" viewBox="0 0 400 252" role="presentation">
  <rect width="400" height="252" rx="16" fill="#2b2320"/><rect x="6" y="6" width="388" height="240" rx="12" fill="#3a302b"/>
  <rect x="24" y="20" width="352" height="164" rx="9" fill="#fbf4e4"/>
  <path d="M24 128h352v14H24z" fill="#b0281a"/><path d="M24 142h352v14H24z" fill="#e88b2d"/><path d="M24 156h352v14H24z" fill="#2f7f79"/>
  <path d="M44 62h312" stroke="#b9ab92" strokeWidth="1.5"/>
  <text x="48" y="52" className="ag-tape-song">{song}</text>
  <rect x="96" y="82" width="208" height="66" rx="33" fill="#2b2320"/><rect x="164" y="94" width="72" height="42" rx="4" fill="#6e5a4c"/>
  {[131,269].map(x=><g key={x}><circle cx={x} cy="115" r="24" fill="#f2e8d5"/><g className="ag-reel">{range(6).map(i=><rect key={i} x={x-3} y="94" width="6" height="11" fill="#2b2320" transform={`rotate(${i*60} ${x} 115)`}/>)}<circle cx={x} cy="115" r="23.5" fill="none" stroke="#2b2320"/></g></g>)}
  <path d="M92 246l12-46h192l12 46z" fill="#2b2320"/><circle cx="130" cy="226" r="6" fill="#fbf4e4"/><circle cx="270" cy="226" r="6" fill="#fbf4e4"/>
  {[[17,17],[383,17],[17,235],[383,235]].map(([x,y])=><circle key={x+'-'+y} cx={x} cy={y} r="4" fill="#8b7869"/>)}
 </svg>
 if(genre==='urbano')return <div className="ag-wall">{range(4).map(i=><div className="ag-box" key={i}><i/><i/><b/></div>)}</div>
 if(genre==='trap')return <svg className="ag-pendant" viewBox="0 0 220 460" role="presentation">
  <defs><linearGradient id="ag-chrome" x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stopColor="#fff"/><stop offset=".3" stopColor="#8d99a6"/><stop offset=".48" stopColor="#f5f8fb"/><stop offset=".56" stopColor="#3b444e"/><stop offset=".8" stopColor="#c3ced8"/><stop offset="1" stopColor="#5f6b77"/></linearGradient></defs>
  <g className="ag-swing">{[-1,1].map(side=>range(15).map(i=>{const y=i*21,x=110+side*(96-(i/14)**1.5*88);return <ellipse key={side+'-'+i} cx={x} cy={y} rx={i%2?6:9} ry="13" fill="none" stroke="url(#ag-chrome)" strokeWidth="5" transform={`rotate(${side*(14+i*1.4)} ${x} ${y})`}/>}))}
   <circle cx="110" cy="316" r="11" fill="none" stroke="url(#ag-chrome)" strokeWidth="6"/><circle cx="110" cy="384" r="66" fill="url(#ag-chrome)"/><circle cx="110" cy="384" r="56" fill="#0b0d10"/>
   <text x="110" y="413" textAnchor="middle" className="ag-initial" fill="url(#ag-chrome)">{name.slice(0,1)}</text></g>
 </svg>
 if(genre==='neo')return <div className="ag-tiles"><span><img src={photo} alt=""/></span>{range(5).map(i=><i key={i} style={{'--i':i} as React.CSSProperties}/>)}</div>
 if(genre==='gala')return <div className="ag-rings"><i/><i/><i/><span><img src={photo} alt=""/></span></div>
 if(genre==='rock')return <div className="ag-amp"><div className="ag-panel"><em>{song}</em>{[-50,20,70,110].map((angle,i)=><i key={angle} style={{'--a':angle+'deg','--i':i} as React.CSSProperties}/>)}<b/></div><div className="ag-grille"/></div>
 return <div className="ag-lp"><div className="ag-vinyl"><i className="ag-spin"><em>{name}</em></i></div><div className="ag-sleeve"><img src={photo} alt=""/></div></div>
}
