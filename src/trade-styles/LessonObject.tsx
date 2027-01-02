import type {CSSProperties} from 'react'
import type {LessonStyleId} from '../../shared/page-styles.mjs'

const labels:Record<LessonStyleId,[string,string,string,string]>={
 abaco:['Contar con el ábaco','Devolver las cuentas','Count on the abacus','Put the beads back'],compas:['Trazar el círculo','Borrar el círculo','Draw the circle','Erase the circle'],
 bocadillo:['Empezar la conversación','Terminar la conversación','Start the conversation','End the conversation'],ateneo:['Abrir el libro','Cerrar el libro','Open the book','Close the book'],
 repaso:['Voltear la tarjeta','Guardar las tarjetas','Turn the card over','Put the cards away'],
}
export const isLesson=(id:string):id is LessonStyleId=>id in labels
const vars=(values:Record<string,number|string>)=>values as CSSProperties
const around=(count:number)=>Array.from({length:count},(_,i)=>i)
/** Beads that cross each rod: 3, 5 and 2. */
const rods=[[3,'#ff6b4a'],[5,'#ffd45c'],[2,'#6fc7ff']] as const
const words=[['Hola','2%','6%','-5deg','#5b1fa6','#fff','72%'],['Hello','64%','0%','4deg','#fff','#2f1257','24%'],['Bonjour','61%','66%','-4deg','#2f1257','#f5eaff','22%'],['Ciao','0%','52%','5deg','#fff','#2f1257','74%'],['Olá','38%','86%','-3deg','#5b1fa6','#fff','50%']] as const

/** Tutors: beads are counted, a circle is drawn, people answer, a book opens and a card turns over. */
export default function LessonObject({kind,photo,es,on,toggle}:{kind:LessonStyleId;photo:string;es:boolean;on:boolean;toggle:()=>void}){
 const img=<img src={photo} alt=""/>
 return <button type="button" className={'ag-object ts-'+kind+'-object'} aria-pressed={on} aria-label={labels[kind][(es?0:2)+(on?1:0)]} onClick={toggle}>
  {kind==='abaco'&&<span className="ls-frame"><span className="ls-rods">{rods.map(([cross,tone],row)=><span key={row} className="ls-rod" style={{top:16+row*31+'%'}}>{around(8).map(i=>{const moves=i>=8-cross;return <i key={i} className="ls-bead" style={vars({'--i':i,'--c':tone,'--go':moves?3.6:0,'--d':row*2+(7-i)})}/>})}</span>)}</span><span className="ls-pic">{img}</span></span>}
  {kind==='compas'&&<><span className="ls-graph"/><span className="ls-disc">{img}</span><span className="ls-half"><i/></span><span className="ls-half"><i/></span><span className="ls-compass"><svg viewBox="0 0 600 600" aria-hidden="true"><path d="M404 60 306 288l-6 14 0-18L376 52z" fill="#fff"/><path d="m404 60 138 214 10 26-22-18L376 74z" fill="#dfe8ff"/><path d="m514 232 28 42 10 26-22-18-26-40z" fill="#ffd23f"/><path d="m542 274 10 26-20-16z" fill="#122a66"/><path d="M340 168q66 30 132 4" stroke="#122a66" strokeWidth="9" fill="none"/><circle cx="390" cy="58" r="30" fill="#122a66"/><circle cx="390" cy="58" r="11" fill="#ffd23f"/><path d="M382-14h16v46h-16z" fill="#122a66"/></svg></span></>}
  {kind==='bocadillo'&&<><span className="ls-talk"><svg viewBox="0 0 100 100" aria-hidden="true"><path d="M20 0h70Q60 70 0 98 26 50 20 0z" fill="#f5eaff"/></svg><span>{img}</span></span>{words.map(([word,x,y,r,b,t,o],i)=><span key={word} className="ls-say" aria-hidden="true" style={vars({'--x':x,'--y':y,'--r':r,'--b':b,'--t':t,'--o':o,'--i':i})}>{word}</span>)}</>}
  {kind==='ateneo'&&<><span className="ls-block"><span className="ls-plate"><span>{img}</span></span></span><span className="ls-face back"><svg viewBox="0 0 420 540" preserveAspectRatio="none" aria-hidden="true"><path d="M0 14h400v512H0z" fill="#e6d3ab"/>{around(7).flatMap(row=>around(6).map(col=><path key={row+'-'+col} d={`M${34+col*66} ${20+row*74}q30 34 0 68-30-34 0-68z`} fill={(row+col)%2?'#b0495a':'#3f6b66'} opacity=".75"/>))}</svg></span><span className="ls-face front"><svg viewBox="0 0 420 540" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0h46v540H0z" fill="#541a27"/><g fill="none" stroke="#e3bf7d"><path d="M70 28h322v484H70z" strokeWidth="5"/><path d="M84 42h294v456H84z" strokeWidth="1.5"/><path d="M84 96q54 0 54-54M378 96q-54 0-54-54M84 444q54 0 54 54M378 444q-54 0-54 54" strokeWidth="2.5"/></g><g fill="#e3bf7d"><path d="M231 176c60 0 92 42 92 94s-32 94-92 94-92-42-92-94 32-94 92-94zm0 10c-52 0-80 36-80 84s28 84 80 84 80-36 80-84-28-84-80-84z"/><path d="M231 212l14 42h44l-36 26 14 42-36-26-36 26 14-42-36-26h44z"/></g></svg></span></>}
  {kind==='repaso'&&<><span className="ls-card" style={vars({'--b':'#0d3b33','--t':'#dafff0','--x':'-20%','--y':'-3%','--r':'-10deg'})}><svg viewBox="0 0 400 540" aria-hidden="true"><path d="M26 60l12 13 24-28" stroke="#ffcf4d" strokeWidth="11" fill="none" strokeLinecap="round" strokeLinejoin="round"/></svg></span><span className="ls-card" style={vars({'--b':'#ffcf4d','--t':'#062b22','--x':'21%','--y':'3%','--r':'9deg'})}><svg viewBox="0 0 400 540" aria-hidden="true"><path d="m370 432 8 20 21 2-16 14 5 21-18-11-18 11 5-21-16-14 21-2z" fill="#062b22"/></svg></span><span className="ls-flip q"><svg viewBox="0 0 400 540" aria-hidden="true" width="100%" height="100%"><path d="M128 208q0-74 74-74t74 68q0 46-46 68-30 15-30 54" stroke="#fff" strokeWidth="40" fill="none" strokeLinecap="round"/><circle cx="200" cy="396" r="25" fill="#fff"/></svg></span><span className="ls-flip a">{img}</span></>}
 </button>
}
