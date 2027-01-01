import {pageStyle} from '../shared/page-styles.mjs'
import type {CSSProperties} from 'react'
import {templateVisualStyle, type TemplateConfig} from './templateData'
import {templateButtonInk} from './templateVisual'
import {normalizeTemplateOverrides} from '../shared/template-overrides.mjs'

type Design={templateSlug?:string;pageStyle?:string;style?:string;primary?:string;secondary?:string;templateOverrides?:string[]}
export function templateAppearance(template?:TemplateConfig,design:Design={}) {
  const overrides=normalizeTemplateOverrides(design.templateOverrides)
  const choose=(field:'primary'|'secondary',base:string)=>{
    const custom=design[field]
    return (!template||overrides.includes(field))&&custom&&/^#[a-f\d]{6}$/i.test(custom)?custom:base
  }
  // A page style brings its own colours; the owner can still choose the one of the buttons.
  const look=pageStyle(design.pageStyle,template?.slug)
  const primary=look?.colors.primary||choose('primary',template?.dark||'#0B1529')
  const accent=choose('secondary',look?.colors.accent||template?.accent||'#3C86F6')
  const cream=look?.colors.cream||template?.cream||'#F3F6FB'
  const accent2=template?.accent2||'#4D96F3'
  const style=(!template||overrides.includes('style'))?design.style?.toLowerCase():undefined
  const visualStyle=look?'modern':style&&['modern','luxury','minimal','bold'].includes(style)?style:template?templateVisualStyle(template.category):'modern'
  const styles={
    ...(look&&accent!==look.colors.accent?{'--accent':accent,'--on':templateButtonInk(accent)}:{}),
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
  return {primary,accent,accent2,cream,visualStyle,styles,look:look?.id}
}
