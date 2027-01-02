import {pageStyle} from '../shared/page-styles.mjs'
import {classicPalette,cleanPageCustom,pageFont,pagePalette,wordsOn,type PageCustom} from '../shared/page-custom.mjs'
import type {CSSProperties} from 'react'
import {templateVisualStyle, type TemplateConfig} from './templateData'
import {templateButtonInk} from './templateVisual'
import {normalizeTemplateOverrides} from '../shared/template-overrides.mjs'

type Design={custom?:unknown;templateSlug?:string;pageStyle?:string;style?:string;primary?:string;secondary?:string;templateOverrides?:string[]}
const corners={square:['0px','0px'],soft:['12px','14px'],round:['99px','28px']}
/** The owner's own letters, corners and colours, over the ones of the style or template. */
function customVars(custom:PageCustom,colors:{main?:string;button?:string}){
  const font=pageFont(custom.font),round=custom.corners&&corners[custom.corners]
  return {...pagePalette({...colors,second:custom.second}),
    ...(font?{'--font':`'PF ${font.id}'`,'--weight':font.weight,'--wide':font.wide,'--track':font.track,'--lead':font.lead,'--title-fit':.9}:{}),
    ...(round?{'--r':round[0],'--card-r':round[1],'--por':round[1]}:{}),
    ...(custom.title==='small'?{'--title-size':.72,'--title-fit':.72}:custom.title==='large'?{'--title-size':1.35}:{})}
}
export function templateAppearance(template?:TemplateConfig,design:Design={}) {
  const overrides=normalizeTemplateOverrides(design.templateOverrides)
  const choose=(field:'primary'|'secondary',base:string)=>{
    const custom=design[field]
    return (!template||overrides.includes(field))&&custom&&/^#[a-f\d]{6}$/i.test(custom)?custom:base
  }
  // A page style brings its own colours; the owner can still choose the one of the buttons.
  const look=pageStyle(design.pageStyle,template?.slug)
  const chosen=choose('primary',look?.colors.primary||template?.dark||'#0B1529')
  const accent=choose('secondary',look?.colors.accent||template?.accent||'#3C86F6')
  const own=cleanPageCustom(design.custom)||{},main=look&&overrides.includes('primary')?chosen.toLowerCase():undefined,button=look&&(main||accent!==look.colors.accent)?accent.toLowerCase():undefined
  const plain=look?{}:classicPalette({main:!template||overrides.includes('primary')?chosen.toLowerCase():undefined,second:own.second})
  const primary=plain.dark||chosen
  const vars=customVars(look?own:{...own,second:undefined},{main,button}) as Record<string,string>
  const cream=vars['--panel']||plain.cream||look?.colors.cream||template?.cream||'#F3F6FB'
  const accent2=!look&&own.second||template?.accent2||'#4D96F3'
  const style=(!template||overrides.includes('style'))?design.style?.toLowerCase():undefined
  const visualStyle=look?'modern':style&&['modern','luxury','minimal','bold'].includes(style)?style:template?templateVisualStyle(template.category):'modern'
  const styles={
    ...vars,
    '--template-accent':accent,
    '--template-button-ink':templateButtonInk(accent),
    '--template-accent-2':accent2,
    '--template-dark':primary,
    '--template-dark-ink':templateButtonInk(primary),
    '--template-cream-ink':templateButtonInk(cream),
    '--template-cream':cream,
    '--cs-primary':primary,
    '--cs-accent':accent,
  } as CSSProperties
  const classic=!look&&Boolean(plain.cream||plain.dark)
  if(classic)Object.assign(styles,{'--words-light':wordsOn(accent,[cream,...(templateButtonInk(cream)==='#fff'?[]:['#ffffff'])]),'--words-dark':wordsOn(accent2,[primary]),'--words-white':wordsOn(accent,['#ffffff'])})
  const attributes={'data-colors':main||look&&own.second?'own':classic?'classic':undefined,'data-font':own.font,'data-corners':own.corners,'data-side':own.side,'data-motion':own.motion}
  return {primary,accent:vars['--accent']||accent,accent2,cream,visualStyle,styles,look:look?.id,custom:own,attributes}
}
