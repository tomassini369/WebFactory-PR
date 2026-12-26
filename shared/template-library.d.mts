export type FactoryStyle = 'Modern' | 'Luxury' | 'Minimal' | 'Bold';
export type NativeTemplateProfile = Readonly<{
  slug: string;
  category: string;
  name: string;
  defaultStyle: FactoryStyle;
  defaults: Readonly<Record<'products'|'services'|'cart'|'bookings'|'calendar', boolean>>;
}>;
export const TEMPLATE_LIBRARY_REVISION: string;
export const TEMPLATE_CATALOG: Readonly<Record<string, Readonly<{category:string;name:string}>>>;
export const FACTORY_FEATURES: readonly string[];
export const FACTORY_SECTIONS: readonly string[];
export const FACTORY_LAYOUTS: readonly string[];
export const FACTORY_STYLES: readonly FactoryStyle[];
export function getNativeTemplate(slug: unknown): NativeTemplateProfile | null;
export function getFactoryTemplateResources(): {
  revision:string;
  templates:NativeTemplateProfile[];
  nativeControls:{styles:readonly FactoryStyle[];customLayouts:readonly string[];sections:readonly string[];features:readonly string[]};
  crossTemplateComponents:false;
  crossTemplateAnimations:false;
  importedTemplates:false;
};
export function describeFactoryTemplateResources(): string;
