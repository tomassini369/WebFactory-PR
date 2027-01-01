import {useId} from 'react'

const trap='M400 250V600a92 92 0 0 0 184 0V560a70 70 0 0 1 70-70H860'
/** Our own drawing of the pipes under a sink: leaking and worn, or repaired. */
export default function PipeScene({fixed=false}:{fixed?:boolean}){
 const id=useId().replace(/:/g,''),c=fixed
  ?{wall:'#dcebf2',line:'#c3d9e4',floor:'#b9a58c',floorLine:'#a8937a',edge:'#5f7886',body:'#a9bdc8',light:'#f7fcff',nut:'#8ba3b0',basin:'#ffffff',basinShade:'#dfe9ee'}
  :{wall:'#c9c4ae',line:'#b3ad94',floor:'#8d7a62',floorLine:'#7b6953',edge:'#4d3a2b',body:'#8a6a4c',light:'#b99672',nut:'#6b4d36',basin:'#ece7d8',basinShade:'#cfc8b3'}
 const nut=(x:number,y:number,turned=false)=><g transform={`translate(${x} ${y})${turned?' rotate(90)':''}`}><rect x="-62" y="-27" width="124" height="54" rx="12" fill={c.nut} stroke={c.edge} strokeWidth="5"/><path d="M-30-24V24M2-24V24M34-24V24" stroke={c.edge} strokeWidth="5" opacity=".45"/></g>
 return <svg className={fixed?'wfc-pipes':'wfc-pipes worn'} viewBox="0 0 900 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs><pattern id={id+'t'} width="150" height="150" patternUnits="userSpaceOnUse"><rect width="150" height="150" fill={c.wall}/><path d="M0 0H150M0 0V150" stroke={c.line} strokeWidth="7"/></pattern></defs>
  <rect width="900" height="1000" fill={`url(#${id}t)`}/>
  {!fixed&&<><path d="M610 380c60-34 176-20 226 40 46 56 30 168-34 204-72 40-190 10-226-52-32-56-26-158 34-192Z" fill="#8f8254" opacity=".34"/><path d="M640 424c44-24 124-14 158 28 32 40 20 116-24 142-52 28-132 8-158-36-22-40-18-110 24-134Z" fill="#6f6340" opacity=".3"/><path d="M96 340 132 410 104 470 150 548" fill="none" stroke="#9a9379" strokeWidth="6"/></>}
  <rect y="850" width="900" height="150" fill={c.floor}/><path d="M0 850H900M210 850 150 1000M520 850 540 1000M790 850 860 1000" stroke={c.floorLine} strokeWidth="7"/>
  <path d="M90 0H710l-34 128c-16 62-62 92-122 92H246c-60 0-106-30-122-92Z" fill={c.basin} stroke={c.edge} strokeWidth="6"/><path d="M128 120c20 54 58 78 118 78h308c60 0 98-24 118-78-4 62-58 100-118 100H246c-60 0-114-38-118-100Z" fill={c.basinShade}/>
  <g fill="none" strokeLinejoin="round"><path d={trap} stroke={c.edge} strokeWidth="92"/><path d={trap} stroke={c.body} strokeWidth="80"/><path d={trap} stroke={c.light} strokeWidth="16" transform="translate(-16 -14)" opacity={fixed?.95:.55}/></g>
  {!fixed&&<g fill="#5f8f72" opacity=".75"><path d="M364 452c16-10 40-4 46 14s-12 34-30 30-30-34-16-44Z"/><path d="M470 672c22-12 58-4 62 12s-26 26-46 20-34-22-16-32Z"/><path d="M700 458c20-6 46 4 44 20s-32 18-46 10-16-24 2-30Z"/></g>}
  {nut(400,258)}{nut(400,540)}{nut(584,584)}{nut(806,490,true)}
  <circle cx="872" cy="490" r="76" fill={c.nut} stroke={c.edge} strokeWidth="6"/>
  {fixed?<><g transform="translate(150 850)"><rect x="-56" y="-116" width="112" height="116" rx="10" fill="#cf7a4b"/><path d="M-62-122H62v28H-62Z" fill="#b9673a"/><path d="M0-120c-10-60-50-84-84-84 0 48 32 82 84 84Zm0 0c6-76 44-116 86-124 6 62-28 112-86 124Zm0 0c-8-70 0-116 16-150 24 46 18 104-16 150Z" fill="#3f8a5b"/></g><path d="M330 850h180" stroke="#a08a70" strokeWidth="10" opacity=".4"/></>
  :<><ellipse cx="404" cy="918" rx="220" ry="42" fill="#6fa9c4" opacity=".85"/><ellipse cx="380" cy="910" rx="120" ry="17" fill="#b9dcea" opacity=".8"/><path d="M350 560c-8 22-16 32-16 44a16 16 0 0 0 32 0c0-12-8-22-16-44Z" fill="#6fb4d6"/>
   <path className="wfc-drip" d="M352 620c-9 24-18 36-18 50a18 18 0 0 0 36 0c0-14-9-26-18-50Z" fill="#7cc0e0"/><path className="wfc-drip late" d="M436 586c-7 20-14 30-14 42a14 14 0 0 0 28 0c0-12-7-22-14-42Z" fill="#7cc0e0"/></>}
 </svg>
}
