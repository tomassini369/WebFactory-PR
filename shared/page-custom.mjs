// What an owner can change on top of a template or page style, by chat with Factory AI or by hand.
// Everything is a named choice or a checked value: never CSS, HTML or code from a conversation.
const font=(id,en,file,weight,wide,track,lead)=>Object.freeze({id,en,file,weight,wide,track,lead});
/** Letters for names and titles, with the measures that keep a long name inside the cover. */
export const pageFonts=Object.freeze([
  font('clean','clean modern sans','figtree',800,.6,'-.055em',.94),font('geometric','geometric modern','outfit',700,.6,'-.055em',.9),
  font('wide','wide and technical','krona-one',400,.85,'-.065em',1),font('condensed','tall and narrow, strong','anton',400,.53,'-.01em',.98),
  font('heavy','very heavy poster','bowlby-one',400,.76,'-.045em',.94),font('block','chunky blocks','bungee',400,.73,'-.03em',1),
  font('round','round and friendly','fredoka',700,.6,'-.03em',.92),font('bubbly','bubbly, for children','dynapuff',700,.63,'-.04em',.96),
  font('soft','soft and light','comfortaa',700,.65,'-.06em',.98),font('tech','digital, cars and technology','orbitron',800,.73,'-.04em',1.02),
  font('classic','classic roman capitals','cinzel',500,.73,'-.03em',1),font('elegant','thin elegant serif','bellefair',400,.51,'-.02em',.94),
  font('editorial','magazine serif, high contrast','dm-serif-display',400,.58,'-.025em',.96),font('fashion','fashion, fine lines','tenor-sans',400,.66,'-.035em',1),
  font('oldstyle','old printed book','im-fell-double-pica',400,.57,'-.01em',.98),font('slab','sturdy slab serif','zilla-slab',700,.58,'-.04em',.94),
  font('western','western, old sign','rye',400,.73,'0em',1.04),font('deco','art deco','limelight',400,.7,'-.02em',1),
  font('retro','retro 70s','shrikhand',400,.74,'-.02em',.96),font('diner','diner, hand-painted sign','lobster',400,.58,'-.01em',1.14),
  font('script','wedding calligraphy','great-vibes',400,.56,'0em',1),font('handwritten','handwritten with a brush','caveat-brush',400,.47,'0em',.88),
  font('marker','marker pen','permanent-marker',400,.72,'-.02em',1),font('gothic','gothic blackletter','pirata-one',400,.46,'-.02em',.86),
]);
export const pageFont=id=>pageFonts.find(entry=>entry.id===id);
export const describePageFonts=()=>pageFonts.map(entry=>`${entry.id} (${entry.en})`).join(', ');
export const pageSections=Object.freeze(['about','team','gallery','social','music']);
export const pageTexts=Object.freeze(['headline','book','browse','services','team','about']);
const choices={mode:['auto','light','dark'],corners:['square','soft','round'],title:['small','large'],cover:['photo'],side:['swap'],motion:['off']};
const hex=value=>typeof value==='string'&&/^#[a-f\d]{6}$/i.test(value.trim())?value.trim().toLowerCase():'';
const words=(value,max)=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f<>]/g,' ').replace(/\s+/g,' ').trim().slice(0,max):'';
const record=value=>value&&typeof value==='object'&&!Array.isArray(value)?value:{};

/** The saved form: only known choices, and nothing at all when the page is as the template made it. */
export function cleanPageCustom(input){
  const value=record(input),out={};
  if(hex(value.second))out.second=hex(value.second);
  if(pageFont(value.font))out.font=value.font;
  for(const [key,allowed] of Object.entries(choices))if(allowed.includes(value[key]))out[key]=value[key];
  const texts={};
  for(const key of pageTexts){
    const row=record(record(value.texts)[key]),max=key==='headline'?160:key==='book'||key==='browse'?28:60,en=words(row.en,max),es=words(row.es,max);
    if(en||es)texts[key]={en:en||es,es:es||en};
  }
  if(Object.keys(texts).length)out.texts=texts;
  return Object.keys(out).length?out:undefined;
}
export const withPageCustom=(design,...given)=>{const {custom:old,...rest}=design||{},custom=cleanPageCustom(given.length?given[0]:old);return custom?{...rest,custom}:rest};
export const cleanHiddenSections=value=>Array.isArray(value)?pageSections.filter(key=>value.includes(key)):[];

// ---- What Factory AI asks for ----
const plain={mode:'style',corners:'style',title:'normal',cover:'object',side:'normal',motion:'on'};
const resets=['colors','mode','font','corners','title','cover','side','motion','texts','all'];
/** The model's "customize", without anything that is not on the list. */
export function readCustomize(input){
  const value=record(input),out={};
  for(const key of ['main','second','button'])if(hex(value[key]))out[key]=hex(value[key]);
  if(pageFont(value.font))out.font=value.font;
  for(const [key,allowed] of Object.entries(choices))if([...allowed,plain[key]].includes(value[key]))out[key]=value[key];
  for(const key of ['hide','show'])if(cleanHiddenSections(value[key]).length)out[key]=cleanHiddenSections(value[key]);
  const texts=cleanPageCustom({texts:Object.fromEntries(Object.entries(record(value.texts)).map(([key,row])=>[key,Array.isArray(row)?{en:row[0],es:row[1]}:row]))})?.texts;
  if(texts)out.texts=texts;
  const reset=Array.isArray(value.reset)?resets.filter(key=>value.reset.includes(key)):[];
  if(reset.length)out.reset=reset;
  return Object.keys(out).length?out:undefined;
}
/** Applies it to a draft. The colours of the page and of the buttons live where the colour pickers already keep them. */
export function applyCustomize(design,hidden,change){
  if(!change)return {design,hidden:hidden||[]};
  const reset=key=>change.reset?.includes(key)||change.reset?.includes('all'),custom={...design.custom};
  let marks=new Set(design.templateOverrides||[]),next={...design};
  if(reset('colors')){delete custom.second;marks.delete('primary');marks.delete('secondary')}
  for(const key of ['mode','font','corners','title','cover','side','motion','texts'])if(change.reset?.includes(key)||key!=='mode'&&reset(key))delete custom[key];
  if(change.main){next.primary=change.main;marks.add('primary')}
  if(change.button){next.secondary=change.button;marks.add('secondary')}
  for(const key of ['second','mode','font','corners','title','cover','side','motion'])if(change[key])custom[key]=change[key];
  if(change.texts)custom.texts={...custom.texts,...change.texts};
  next=withPageCustom({...next,templateOverrides:[...marks]},custom);
  const shown=change.show||(reset('all')?pageSections:[]);
  return {design:next,hidden:cleanHiddenSections([...(hidden||[]).filter(key=>!shown.includes(key)),...(change.hide||[])])};
}
/** A new style or template brings its own look; the owner's words and the light or dark choice stay. */
export const keepWordsOnly=design=>withPageCustom({...design,templateOverrides:[]},{texts:design?.custom?.texts,mode:design?.custom?.mode});

// ---- Colours anyone can read ----
const rgb=value=>[1,3,5].map(at=>parseInt(value.slice(at,at+2),16));
const mix=(a,b,part)=>'#'+rgb(a).map((channel,i)=>Math.round(channel+(rgb(b)[i]-channel)*part).toString(16).padStart(2,'0')).join('');
const light=value=>rgb(value).map(channel=>(channel/=255)<=.03928?channel/12.92:((channel+.055)/1.055)**2.4).reduce((sum,channel,i)=>sum+channel*[.2126,.7152,.0722][i],0);
export const contrast=(a,b)=>{const [x,y]=[light(a),light(b)];return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
const best=ground=>contrast(ground,'#ffffff')>=contrast(ground,'#000000')?'#ffffff':'#000000';
/** Moves a colour toward another only as far as it takes to read it on every ground. */
const readable=(color,toward,grounds,ratio)=>{for(let part=0;part<1;part+=.06){const now=mix(color,toward,part);if(grounds.every(ground=>contrast(now,ground)>=ratio))return now}return toward};
/** A colour for small words, as close to the chosen one as the ground allows. */
export const wordsOn=(color,grounds)=>readable(color.toLowerCase(),best(grounds[0]),grounds,4.6);
/** The original design has one light ground with dark words and dark bands with light words: each colour goes where it can be read. */
export function classicPalette({main,second}){
  const pale=color=>color&&contrast(color,'#111111')>=9,out={},ground=[main,second].find(pale);
  const deep=[main,second].find(color=>color&&!pale(color));
  if(ground)out.cream=ground;
  if(deep||ground)out.dark=readable(deep||ground,'#000000',['#ffffff',...(ground?[ground]:[])],ground?7:4.5);
  return out;
}
/** The whole palette from the colours the owner chose: 60% page, 30% second, 10% buttons. */
export function pagePalette({main,second,button}){
  const vars={},ink=main&&best(main);
  if(main){
    const away=ink==='#ffffff'?'#000000':'#ffffff';let panel=mix(main,away,.16);if(contrast(panel,main)<1.05)panel=mix(main,ink,.06);
    const well=mix(panel,ink,.09),grounds=[main,panel,well],text=readable(mix(ink,main,.06),ink,grounds,Math.min(7,contrast(ink,well)));
    Object.assign(vars,{'--bg':main,'--ink':text,'--soft':readable(mix(text,main,.22),ink,grounds,4.6),'--panel':panel,'--line':mix(main,ink,.32)});
    second||=mix(main,ink,.88);
  }
  if(second)Object.assign(vars,{'--second':second,'--on-second':best(second)});
  if(button){
    // A button the same colour as the page would disappear.
    const accent=main?readable(button,ink,[main],1.5):button;
    Object.assign(vars,{'--accent':accent,'--on':best(accent)});
  }
  return vars;
}
