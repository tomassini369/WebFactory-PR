/** Looks a template can wear. A style changes how the page looks and moves, never what it does.
    cover: photo used until the business uploads its own.
    colors: primary (dark ground), accent (what you tap) and cream (ground of the windows). */
const music=['sonido-vivo-artist','pulse-dj-services'];
const style=(id,templates,es,en,photo,primary,accent,cream)=>Object.freeze({id,templates:Object.freeze(templates),es,en,cover:`/template-images/${photo}.jpg`,colors:Object.freeze({primary,accent,cream})});
export const pageStyles=Object.freeze([
  style('electronica',music,'Electrónica','Electronic',27676345,'#050806','#3dff8b','#0d1410'),
  style('pop',music,'Pop','Pop',18472967,'#8a0a4b','#ffe14a','#ffd3e8'),
  style('orquesta',music,'Orquesta','Orchestra',4750559,'#410c17','#e5c07b','#561420'),
  style('covers',music,'Banda de covers','Cover band',9419380,'#2a1a12','#b0281a','#fbf1da'),
  style('urbano',music,'Reggaetón urbano','Urban reggaeton',7971871,'#04100f','#ffe83d','#5fe0d6'),
  style('trap',music,'Trap','Trap',7955539,'#0a0c0f','#7fdcff','#14181d'),
  style('rock',music,'Rock / Metal','Rock / Metal',38714914,'#130c0a','#d42a18','#221613'),
  style('tropical',music,'Salsa y tropical','Salsa and tropical',11489333,'#0c4332','#b81f3a','#ffe3a0'),
]);
const firstStyle=Object.freeze({'sonido-vivo-artist':'urbano','pulse-dj-services':'electronica'});
export const pageStylesFor=templateSlug=>pageStyles.filter(entry=>entry.templates.includes(templateSlug));
/** The style shown first in the gallery. Pages already made keep the classic look until their owner picks one. */
export const defaultPageStyle=templateSlug=>firstStyle[templateSlug]||'';
/** A known style of this template, or '' for its classic look. */
export const normalizePageStyle=(value,templateSlug)=>pageStylesFor(templateSlug).some(entry=>entry.id===value)?value:'';
export const pageStyle=(value,templateSlug)=>pageStylesFor(templateSlug).find(entry=>entry.id===value);
/** The design with a valid style, or without the field. */
export function withPageStyle(design,value=design?.pageStyle){
  const {pageStyle:_old,...rest}=design||{},id=normalizePageStyle(value,rest.templateSlug);
  return id?{...rest,pageStyle:id}:rest;
}
export const describePageStyles=()=>pageStyles.map(entry=>`${entry.id} (${entry.en}; only for ${entry.templates.join(' or ')})`).join(', ');
/** The style of a draft after Factory AI proposes a design: its own choice, the first one of a new template, or the current one. */
export function proposedPageStyle(current,design){
  const slug=design.templateSlug??current.templateSlug,changed=slug!==current.templateSlug;
  return normalizePageStyle(design.pageStyle??(changed?defaultPageStyle(slug):current.pageStyle),slug);
}
