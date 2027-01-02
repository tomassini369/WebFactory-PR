// The 60-30-10 colours of a business page, in light and in dark. One function decides them for the editor,
// the preview and the public page: the same choices always give the same colours.
import {contrast,pagePalette,wordsOn} from './page-custom.mjs';
export const pageModes=Object.freeze(['auto','light','dark']);

// ---- OKLCH: the hue of the brand stays while lightness and strength change ----
const curve=c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4,uncurve=c=>c<=.0031308?c*12.92:1.055*c**(1/2.4)-.055;
export function toTone(hex){
  const [r,g,b]=[1,3,5].map(at=>curve(parseInt(hex.slice(at,at+2),16)/255));
  const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b),m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
  const a=1.9779984951*l-2.428592205*m+.4505937099*s,y=.0259040371*l+.7827717662*m-.808675766*s;
  return {l:.2104542553*l+.793617785*m-.0040720468*s,c:Math.hypot(a,y),h:Math.atan2(y,a)};
}
const channels=({l,c,h})=>{
  const a=c*Math.cos(h),b=c*Math.sin(h),x=(l+.3963377774*a+.2158037573*b)**3,y=(l-.1055613458*a-.0638541728*b)**3,z=(l-.0894841775*a-1.291485548*b)**3;
  return [4.0767416621*x-3.3077115913*y+.2309699292*z,-1.2684380046*x+2.6097574011*y-.3413193965*z,-.0041960863*x-.7034186147*y+1.707614701*z];
};
/** Back to a colour screens can show: strength drops until it fits, the hue never moves. */
export function fromTone(tone){
  let c=tone.c,rgb=channels({...tone,c});
  while(c>0&&rgb.some(v=>v<-.0005||v>1.0005))rgb=channels({...tone,c:c=Math.max(0,c-.004)});
  return '#'+rgb.map(v=>Math.round(Math.min(1,Math.max(0,uncurve(Math.max(0,v))))*255).toString(16).padStart(2,'0')).join('');
}
const grey=tone=>tone.c<.02;
const clamp=(value,low,high)=>Math.min(high,Math.max(low,value));
export const modeOf=ground=>contrast(ground,'#ffffff')>=contrast(ground,'#000000')?'dark':'light';

/** Light Premium: ivory and pearl. Dark Premium: deep black and graphite. Both keep a trace of the brand. */
function ground(mode,color){
  const tone=toTone(color);
  if(grey(tone))return mode==='light'?'#faf9f6':'#0a0a0a';
  return fromTone(mode==='light'?{l:.972,c:Math.min(tone.c*.22,.02),h:tone.h}:{l:.165,c:Math.min(tone.c*.3,.032),h:tone.h});
}
function surface(mode,color){
  const tone=toTone(color);
  if(mode==='light'){
    // A deep brand band already belongs on a light page; anything else turns into a tinted pearl.
    if(tone.l<.48)return color;
    return grey(tone)?'#e9e8e5':fromTone({l:clamp(tone.l,.89,.93),c:Math.min(tone.c*.5,.05),h:tone.h});
  }
  return grey(tone)?'#1c1c1e':fromTone({l:clamp(tone.l,.25,.32),c:Math.min(tone.c*.7,.085),h:tone.h});
}
const shift=(color,by)=>{const tone=toTone(color);return fromTone({...tone,l:clamp(tone.l+by,0,1)})};
const blend=(a,b,part)=>'#'+[1,3,5].map(at=>Math.round(parseInt(a.slice(at,at+2),16)*(1-part)+parseInt(b.slice(at,at+2),16)*part).toString(16).padStart(2,'0')).join('');
const glow=.1;

/**
 * tone: the colours the template or style is drawn with {bg,second,accent}.
 * own: what the owner chose {main,second,button}; anything missing comes from the tone.
 * asked: 'light' or 'dark'; nothing means "as the style was drawn", which is how every page saved before this looks.
 */
export function pageTheme({tone,own={},asked}){
  const natural=modeOf(own.main||tone.bg),mode=asked==='light'||asked==='dark'?asked:natural,derived=mode!==natural;
  const button=own.button||(own.main||derived?tone.accent:undefined);
  let vars;
  if(!derived)vars=pagePalette({main:own.main,second:own.second,button});
  else{
    const main=ground(mode,own.main||tone.bg),second=surface(mode,own.second||tone.second||tone.bg),lit=blend(main,button,glow);
    vars=pagePalette({main,second,button});
    const panel=mode==='light'?blend(main,'#ffffff',.65):shift(main,.05),base=mode==='light'?'#171717':'#f5f5f5',well=mode==='light'?shift(main,-.05):shift(main,.1);
    Object.assign(vars,{'--panel':panel,'--ink':base,'--soft':wordsOn(blend(base,main,.25),[main,panel,lit,well]),'--line':blend(main,base,mode==='light'?.16:.18)});
    for(const key of ['--on','--on-second'])vars[key]=vars[key]==='#ffffff'?vars[key]:contrast('#101010',vars[key==='--on'?'--accent':'--second'])>=4.5?'#101010':'#000000';
  }
  return {mode,natural,derived,vars,tokens:pageTokens({bg:vars['--bg']||tone.bg,second:vars['--second']||tone.second||tone.bg,accent:vars['--accent']||tone.accent,panel:vars['--panel'],ink:vars['--ink'],soft:vars['--soft']},mode),notes:notes(vars['--bg']||tone.bg,own.button||tone.accent,vars['--accent']||tone.accent)};
}
/** The semantic names every template can use, whatever its own variables are called. */
function pageTokens({bg,second,accent,panel,ink,soft},mode){
  const light=mode==='light',calm=light?'#171717':'#f5f5f5',pure=light?'#000000':'#ffffff',text=ink||(contrast(bg,calm)>=6?calm:pure);
  // On a strong mid colour a lighter panel would wash out the words, so it goes deeper instead.
  let raised=panel||(light?blend(bg,'#ffffff',.5):shift(bg,.05));if(contrast(raised,text)<4.6)raised=light?blend(bg,'#ffffff',.25):shift(bg,-.04);
  const grounds=[bg,raised];
  const edge=(color,ratio)=>{for(let part=0;part<=1;part+=.05){const now=blend(color,text,part);if(grounds.every(at=>contrast(now,at)>=ratio))return now}return text};
  let part=light?.3:.38,selection=blend(bg,accent,part);while(part>0&&contrast(text,selection)<4.5)selection=blend(bg,accent,part=Math.max(0,part-.04));
  return {
    '--page-ground':bg,'--page-surface':second,'--page-raised':raised,'--page-text':text,'--page-soft':soft||wordsOn(blend(text,bg,.25),grounds),
    '--page-border':blend(bg,text,light?.12:.1),'--page-control':edge(blend(bg,text,.3),3),
    '--page-accent':accent,'--page-on-accent':contrast(accent,'#ffffff')>=4.5?'#ffffff':contrast(accent,'#101010')>=4.5?'#101010':'#000000','--page-accent-edge':edge(accent,3),
    '--page-link':wordsOn(accent,grounds),'--page-focus':edge(accent,3),'--page-selection':selection,
    '--page-shadow':light?'0 18px 50px rgba(30,24,18,.1)':'0 20px 60px rgba(0,0,0,.55)','--page-glow':`color-mix(in srgb,${accent} ${glow*100}%,transparent)`,
    '--page-danger':wordsOn(light?'#b42318':'#ff8a80',grounds),'--page-good':wordsOn(light?'#067647':'#6ee7a8',grounds),'--page-warn':wordsOn(light?'#93500a':'#fbc96b',grounds),
  };
}
/** What the editor tells the owner when a colour needed help to be read or recognised. */
function notes(bg,chosen,used){
  return [...(used!==chosen?['moved']:[]),...(contrast(used,bg)<3?['edge']:[])];
}
/** "#0AF", "0099FF" or "#0099ff" as a saved colour; anything else is nothing. */
export const cleanColor=value=>{
  const found=String(value??'').trim().match(/^#?([a-f\d]{3}|[a-f\d]{6})$/i)?.[1].toLowerCase();
  return found?'#'+(found.length===3?[...found].map(part=>part+part).join(''):found):'';
};
/** The colours of a logo from its own pixels [r,g,b,a,…]: nothing leaves the device. */
export function logoPalette(data){
  const bins=new Map();let seen=0;
  for(let at=0;at<data.length;at+=4){
    if(data[at+3]<200)continue;
    const color='#'+[0,1,2].map(i=>data[at+i].toString(16).padStart(2,'0')).join(''),tone=toTone(color);seen++;
    if(tone.l>.95&&tone.c<.03)continue;
    const key=tone.c<.035?'grey'+Math.round(tone.l*4):Math.round(tone.h*6/Math.PI)+':'+Math.round(tone.l*5),bin=bins.get(key)||{count:0,sum:[0,0,0],c:0};
    bin.count++;bin.c+=tone.c;[0,1,2].forEach(i=>bin.sum[i]+=data[at+i]);bins.set(key,bin);
  }
  const rows=[...bins.values()].filter(bin=>bin.count>=Math.max(3,seen*.02)).map(bin=>({count:bin.count,strong:bin.c/bin.count,color:'#'+bin.sum.map(v=>Math.round(v/bin.count).toString(16).padStart(2,'0')).join('')})).sort((a,b)=>b.count-a.count);
  if(!rows.length)return undefined;
  const vivid=rows.filter(row=>row.strong>=.06).sort((a,b)=>b.count*b.strong-a.count*a.strong),button=(vivid[0]||rows[0]).color,hue=toTone(button).h;
  const other=rows.find(row=>row.color!==button&&(row.strong<.06||Math.abs(Math.atan2(Math.sin(toTone(row.color).h-hue),Math.cos(toTone(row.color).h-hue)))>.5))?.color;
  // Several strong colours of similar weight: the owner decides, this is only a first proposal.
  return {button,second:other||fromTone({l:.28,c:Math.min(toTone(button).c*.5,.07),h:hue}),unsure:!vivid.length||vivid.length>1&&vivid[1].count*vivid[1].strong>vivid[0].count*vivid[0].strong*.7};
}
