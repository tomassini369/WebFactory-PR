export type ServiceMode='local'|'mobile'|'online'|'hybrid'
export type ServiceFields={serviceMode?:ServiceMode;serviceMunicipalities?:string[];internationalService?:boolean}
export function serviceModeOf(b:ServiceFields):ServiceMode
export function withoutStorefront(mode?:ServiceMode):boolean
export function serviceFields(input:ServiceFields,current?:ServiceFields):ServiceFields
export function serviceCoverageLabel(b:ServiceFields,es:boolean,compact?:boolean):string
export function missingServiceArea(b:ServiceFields):boolean
