// Code-owned catalog of existing, tested renderer resources. No uploaded code,
// URLs, sample business content, tenant records or credentials are admitted here.
// The parity suite checks all descriptors against the existing storefront data.
const nativeRows = [
  ["brisa-cocina","Restaurant","Brisa Cocina","Bold",true,true,true,true],
  ["northline-barber","Barber","Northline Barber Studio","Modern",true,true,true,true],
  ["aura-beauty","Beauty","Aura Beauty Lab","Luxury",true,true,true,true],
  ["balance-wellness","Wellness","Balance Wellness Room","Minimal",true,true,true,true],
  ["luna-market","Retail","Luna Market Boutique","Bold",true,false,true,false],
  ["summit-advisory","Professional Services","Summit Advisory Group","Minimal",false,true,false,true],
  ["isla-living","Real Estate","Isla Living Realty","Luxury",false,true,false,true],
  ["atelier-nueve","Other","Atelier Nueve","Bold",true,true,true,true],
  ["aqua-shine-carwash","Car Wash","Aqua Shine Car Wash","Modern",true,true,true,true],
  ["verde-vivo-landscaping","Landscaping","Verde Vivo Landscaping","Modern",false,true,false,true],
  ["sonido-vivo-artist","Music Artist","Sonido Vivo","Modern",false,true,false,true],
  ["motorlab-garage","Auto Repair","MotorLab Garage","Modern",false,true,false,true],
  ["manos-de-confianza-care","Care Services","Manos de Confianza","Modern",false,true,false,true],
  ["pour-house-bartending","Bartending","Pour House Events","Modern",false,true,false,true],
  ["mesa-boricua-catering","Catering","Mesa Boricua Catering","Modern",false,true,false,true],
  ["pulse-dj-services","DJ Services","Pulse DJ Services","Modern",false,true,false,true],
  ["solid-build-construction","Construction","Solid Build Construction","Modern",false,true,false,true],
  ["fresh-home-cleaning","House Cleaning","Fresh Home Cleaning","Modern",false,true,false,true],
  ["sealpro-roofing","Roof Sealing","SealPro Roofing","Modern",false,true,false,true],
  ["agua-clara-plumbing","Plumbing","Agua Clara Plumbing","Modern",false,true,false,true],
  ["volt-pro-electric","Electrician","Volt Pro Electric","Modern",false,true,false,true],
  ["precision-auto-body","Auto Body","Precision Auto Body","Modern",false,true,false,true],
  ["bella-vita-salon","Cosmetology","Bella Vita Salon","Modern",false,true,false,true],
  ["mesa-viva","Restaurant","Mesa Viva","Bold",true,true,true,true],
  ["sazon-en-ruedas","Food Truck","Sazón en Ruedas","Bold",true,true,true,true],
  ["tinta-norte","Tattoo","Tinta Norte","Bold",true,true,true,true],
  ["fuerza-local","Gym","Fuerza Local","Bold",true,true,true,true],
  ["patitas-club","Pet Care","Patitas Club","Modern",true,true,true,true],
  ["luz-propia","Photography","Luz Propia","Modern",true,true,true,true],
  ["dia-grande","Weddings & Events","Día Grande","Modern",true,true,true,true],
  ["masa-y-miga","Bakery","Masa y Miga","Modern",true,true,true,true],
  ["aula-clara","Tutoring","Aula Clara","Modern",true,true,true,true],
];

export const TEMPLATE_LIBRARY_REVISION = "native-v1";
export const TEMPLATE_CATALOG = Object.freeze(Object.fromEntries(nativeRows.map(
  ([slug,category,name]) => [slug,Object.freeze({category,name})]
)));
// Actual fields accepted by the current draft agent. Server checks remain authoritative.
export const FACTORY_FEATURES=Object.freeze(["products","services","cart","whatsapp","calls","social","form","maps","bookings","calendar"]);
export const FACTORY_SECTIONS=Object.freeze(["catalog","team","about","gallery","contact"]);
export const FACTORY_LAYOUTS=Object.freeze(["split","centered","editorial","showcase"]);
export const FACTORY_STYLES=Object.freeze(["Modern","Luxury","Minimal","Bold"]);
const profiles = Object.freeze(Object.fromEntries(nativeRows.map(
  ([slug,category,name,defaultStyle,products,services,cart,bookings]) => [slug,
    Object.freeze({slug,category,name,defaultStyle,
      defaults:Object.freeze({products,services,cart,bookings,calendar:bookings})})]
)));

export function getNativeTemplate(slug) {
  return typeof slug === "string" && Object.hasOwn(profiles,slug) ? profiles[slug] : null;
}

// These are configuration controls that the existing renderer already accepts,
// not separately importable components. Cross-template animation/component
// composition remains unavailable until real renderers and versioning exist.
export function getFactoryTemplateResources() {
  return {
    revision:TEMPLATE_LIBRARY_REVISION,
    templates:Object.values(profiles),
    nativeControls:{
      styles:FACTORY_STYLES,
      customLayouts:FACTORY_LAYOUTS,
      sections:FACTORY_SECTIONS,
      features:FACTORY_FEATURES,
    },
    crossTemplateComponents:false,
    crossTemplateAnimations:false,
    importedTemplates:false,
  };
}

export function describeFactoryTemplateResources() {
  const resources=getFactoryTemplateResources();
  const templates=resources.templates.map(t =>
    t.slug+" ("+t.category+"; default style "+t.defaultStyle+"; defaults "+
      Object.keys(t.defaults).filter(key=>t.defaults[key]).join("/")+")"
  ).join(", ");
  return [
    "Select one existing base Template or Custom. Approved native bases: "+templates+".",
    "A base's default style and commercial defaults are descriptive, not business facts or permission to enable services.",
    "For an explicit visual request, use only independent supported style ("+FACTORY_STYLES.join(", ")+"), palette colors and section ordering ("+FACTORY_SECTIONS.join(", ")+"). Custom mode additionally allows layout ("+FACTORY_LAYOUTS.join(", ")+").",
    "Do not copy sample business content, or claim to combine another template's component, animation or code. Arbitrary imports and cross-template component/animation composition are not available in this revision. Offer the closest native configuration or ask which base to use.",
  ].join("\n- ");
}
