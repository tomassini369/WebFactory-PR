/** Day and night colours for the pages a customer opens from a business link, made from that business's own page.
    The hue belongs to the business; lightness gives way whenever it would be hard to read. */
const parse=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))
const mix=(a,b,share)=>{const to=parse(b);return '#'+parse(a).map((v,i)=>Math.round(v+(to[i]-v)*share).toString(16).padStart(2,'0')).join('')}
const light=hex=>{const [r,g,b]=parse(hex).map(v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4);return r*.2126+g*.7152+b*.0722}
export const contrast=(a,b)=>{const x=light(a),y=light(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
const readable=(color,grounds,ratio,toward)=>{for(let share=0;share<1;share+=.05){const next=mix(color,toward,share);if(grounds.every(ground=>contrast(next,ground)>=ratio))return next}return toward}
const ink=color=>contrast(color,'#000000')>=contrast(color,'#ffffff')?'#000000':'#ffffff'

function palette({primary,accent,cream},night){
 let canvas=night?mix(primary,'#000000',.45):cream
 if(night)while(light(canvas)>.012)canvas=mix(canvas,'#000000',.2)
 else if(light(canvas)<.8)canvas=mix(accent,'#ffffff',.94)
 const end=night?'#ffffff':'#000000',surface=night?mix(canvas,'#ffffff',.07):'#ffffff',raised=night?mix(canvas,'#ffffff',.14):mix(accent,'#ffffff',.88)
 const grounds=[canvas,surface,raised],text=night?'#f7f7f8':readable(primary,grounds,10,end)
 const muted=readable(mix(text,surface,.35),grounds,4.6,end),control=readable(mix(text,surface,.55),grounds,3,end)
 const mark=readable(accent,grounds,3,end),accentText=readable(accent,grounds,4.6,end),second=night?raised:primary
 return {'--mk-canvas':canvas,'--mk-surface':surface,'--mk-raised':raised,'--mk-text':text,'--mk-muted':muted,'--mk-line':mix(text,surface,.84),'--mk-control':control,'--mk-focus':accentText,'--ca-icon':accentText,
  '--biz-main':accent,'--biz-main-ink':ink(accent),'--biz-mark':mark,'--biz-mark-ink':ink(mark),'--biz-glow':mark+'66',
  '--biz-second':second,'--biz-second-ink':ink(second),'--biz-second-edge':night?control:readable(primary,[surface],3,end),'--biz-initial':readable(accent,['#ffffff'],4.6,'#000000')}
}
export const businessScreenColors=look=>({light:palette(look,false),dark:palette(look,true)})
