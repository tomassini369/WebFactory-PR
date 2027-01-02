export type MusicStyleId='electronica'|'pop'|'orquesta'|'covers'|'urbano'|'trap'|'rock'|'tropical'|'gala'|'neo'
export type TradeStyleId='poste'|'maquina'|'navaja'|'platino'|'linea'|'fonda'|'costa'|'autor'|'perla'|'fresco'|'agua'|'urgencia'|'hogar'|'marmol'|'flujo'|CareStyleId|BuildStyleId|ShineStyleId|HandStyleId|FrontStyleId|FeastStyleId|TruckStyleId|CityStyleId|MomentStyleId|LessonStyleId
/** Beauty, hair salons and wellness. */
export type LessonStyleId='abaco'|'compas'|'bocadillo'|'ateneo'|'repaso'
export type MomentStyleId='instante'|'carrete'|'ciclorama'|'paspartu'|'diafragma'|'sobre'|'vals'|'globos'|'velo'|'pista'|'hogaza'|'bizcocho'|'dona'|'estuche'|'tostada'
export type CityStyleId='flash'|'trazo'|'ola'|'relicario'|'calco'|'discos'|'asalto'|'cinta'|'sauna'|'carril'|'lazo'|'correa'|'gatera'|'corona'|'huella'
export type TruckStyleId='papel'|'taco'|'pincho'|'marquesina'|'ruta'
export type FeastStyleId='mecha'|'torno'|'brocha'|'marco'|'riso'|'coctelera'|'barra'|'coco'|'salon'|'hielo'|'caldero'|'plato'|'brasa'|'campana'|'puestos'
export type FrontStyleId='percha'|'caja'|'toldo'|'joya'|'giro'|'grafica'|'sello'|'paraguas'|'balanza'|'puntos'|'llave'|'rotulo'|'maleta'|'porton'|'torre'
export type HandStyleId='tuerca'|'freno'|'tablero'|'faro'|'bateria'|'golpe'|'spray'|'piezas'|'laca'|'escaner'|'cubos'|'album'|'familia'|'serenata'|'rutina'
export type ShineStyleId='espuma'|'esponja'|'mudanza'|'lino'|'nitido'|'cesped'|'poda'|'hojas'|'cipres'|'sendero'|'rodillos'|'brillo'|'canon'|'charol'|'tunel'
export type BuildStyleId='bloque'|'plano'|'grua'|'travertino'|'modulo'|'aguacero'|'sellado'|'teja'|'cobre'|'dron'|'bombilla'|'breaker'|'chispa'|'candelabro'|'domo'
export type CareStyleId='rocio'|'esmalte'|'mirada'|'oro'|'lumen'|'blower'|'tinte'|'rizos'|'seda'|'geometra'|'loto'|'piedras'|'brisa'|'onsen'|'pulso'
export type PageStyleId=MusicStyleId|TradeStyleId
export type PageStyle={id:PageStyleId;templates:readonly string[];es:string;en:string;cover:string;colors:{primary:string;accent:string;cream:string}}
export const pageStyles:readonly PageStyle[]
export function pageStylesFor(templateSlug?:string):PageStyle[]
export function defaultPageStyle(templateSlug?:string):PageStyleId|''
export function normalizePageStyle(value:unknown,templateSlug?:string):PageStyleId|''
export function pageStyle(value:unknown,templateSlug?:string):PageStyle|undefined
export function withPageStyle<T extends {templateSlug?:string}>(design:T,value?:unknown):T&{pageStyle?:PageStyleId}
export function describePageStyles():string
type DesignLook={templateSlug?:string;pageStyle?:string}
export function proposedPageStyle(current:DesignLook,design:DesignLook):PageStyleId|''
export function isMusicStyle(id:unknown):id is MusicStyleId
export const isFoodStyle:(id:string)=>boolean
export type TradeBodyKind='barber'|'bakery'|'plumbing'
export const tradeBody:(id:string)=>TradeBodyKind|undefined
