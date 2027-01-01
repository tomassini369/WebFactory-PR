import QRCode from 'qrcode'
import {PDFDocument,StandardFonts,rgb} from 'pdf-lib'
import {tablePath} from '../../shared/tables.mjs'

// Helvetica only covers Latin letters; anything else would stop the whole file.
const printable=text=>String(text||'').replace(/[^\x20-\x7e\xa0-\xff]/g,'').trim()
/** One vector path per code, so it prints sharp at any size. */
function codePath(target){
 const {modules}=QRCode.create(target,{errorCorrectionLevel:'Q'}),{size}=modules
 let path=''
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  if(!modules.get(y,x))continue
  let run=1;while(x+run<size&&modules.get(y,x+run))run++
  // A hair of overlap keeps white lines from showing between rows.
  path+=`M${x} ${y}h${run}v1.02h-${run}z`;x+=run
 }
 return {path,size}
}
/** Letter pages with six cards to cut out: business, table number and its code. */
export async function renderTableCodes({origin,slug,name,location,count,lang='es'}){
 const pdf=await PDFDocument.create(),bold=await pdf.embedFont(StandardFonts.HelveticaBold),regular=await pdf.embedFont(StandardFonts.Helvetica)
 const es=lang==='es',ink=rgb(.04,.08,.16),muted=rgb(.36,.37,.4),line=rgb(.78,.8,.84),width=264,height=238,side=132
 pdf.setTitle(printable(`${name} · ${es?'Códigos QR de las mesas':'Table QR codes'}`))
 let page
 for(let index=0;index<count;index++){
  const at=index%6
  if(!at)page=pdf.addPage([612,792])
  const left=36+(at%2)*(width+12),top=759-Math.floor(at/2)*(height+5)
  const center=(text,font,size,y,color=ink)=>{let shown=printable(text);while(shown.length>1&&font.widthOfTextAtSize(shown,size)>width-24)shown=shown.slice(0,-1);page.drawText(shown,{x:left+(width-font.widthOfTextAtSize(shown,size))/2,y,size,font,color})}
  page.drawRectangle({x:left,y:top-height,width,height,borderColor:line,borderWidth:.75,borderDashArray:[4,4]})
  center(location?`${name} · ${location.name}`:name,regular,10,top-19,muted)
  center(`${es?'Mesa':'Table'} ${index+1}`,bold,27,top-48)
  const {path,size}=codePath(origin+tablePath(slug,index+1,location?.id))
  page.drawSvgPath(path,{x:left+(width-side)/2,y:top-64,scale:side/size,color:ink,borderWidth:0})
  center(es?'Escanea para pedir desde tu mesa':'Scan to order from your table',regular,11,top-221)
 }
 return pdf.save()
}
