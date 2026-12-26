export const TEMPLATE_COMPOSITION_SCHEMA_VERSION: 1;
export const TEMPLATE_COMPOSITION_REVISION: 'native-sections-v1';
export type TemplateCompositionSlot = 'about' | 'gallery';
export type NativeCompositionResource =
  | Readonly<{id:'about-luxury-v1';slot:'about';renderer:'template-story';visualStyle:'luxury';sourceTemplates:readonly string[];motionPreset?:never}>
  | Readonly<{id:'about-minimal-v1';slot:'about';renderer:'template-story';visualStyle:'minimal';sourceTemplates:readonly string[];motionPreset?:never}>
  | Readonly<{id:'gallery-luxury-v1';slot:'gallery';renderer:'template-gallery';visualStyle:'luxury';sourceTemplates:readonly string[];motionPreset?:never}>
  | Readonly<{id:'about-luxury-editorial-motion-v1';slot:'about';renderer:'template-story';visualStyle:'luxury';sourceTemplates:readonly string[];motionPreset:'editorial-image-reveal-v1'}>
  | Readonly<{id:'gallery-luxury-image-motion-v1';slot:'gallery';renderer:'template-gallery';visualStyle:'luxury';sourceTemplates:readonly string[];motionPreset:'gallery-image-reveal-v1'}>;
export type NativeCompositionSelection = Readonly<{
  slot: TemplateCompositionSlot;
  resourceId: NativeCompositionResource['id'];
  sourceTemplateSlug: string;
}>;
export type NativeTemplateComposition = Readonly<{
  schemaVersion: 1;
  revision: 'native-sections-v1';
  baseTemplateSlug: string;
  selections: readonly NativeCompositionSelection[];
}>;
export function getNativeCompositionCandidates(): Readonly<{
  schemaVersion:1;
  revision:'native-sections-v1';
  enabled:false;
  slots:readonly TemplateCompositionSlot[];
  resources:readonly NativeCompositionResource[];
}>;
export function validateTemplateComposition(value:unknown,expectedBase:unknown): NativeTemplateComposition|null;
export function resolveTemplateComposition(value:unknown,expectedBase:unknown): Readonly<{
  manifest: NativeTemplateComposition;
  sections:Readonly<Partial<Record<TemplateCompositionSlot,NativeCompositionResource>>>;
}>|null;

