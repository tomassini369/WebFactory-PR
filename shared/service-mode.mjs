import {municipalities} from './pr-municipalities.mjs'

export const withoutStorefront = mode => mode==='mobile'||mode==='online'
export function serviceModeOf(b={}){
  if(['mobile','online','hybrid','local'].includes(b.serviceMode))return b.serviceMode
  if(!b.serviceMunicipalities?.length)return 'local'
  return b.address||b.mapsUrl||b.locations?.some(l=>l.active!==false)?'hybrid':'mobile'
}

// An omitted field in a partial portal edit must never change the existing visibility.
export function serviceFields(input={},current={}){
  const fail=message=>{throw Object.assign(new Error(message),{status:400})}
  const mode=input.serviceMode===undefined?current.serviceMode:input.serviceMode
  const towns=input.serviceMunicipalities===undefined?current.serviceMunicipalities:input.serviceMunicipalities
  if(mode!==undefined&&!['local','mobile','online','hybrid'].includes(mode))fail('Invalid service mode.')
  if(towns!==undefined&&(!Array.isArray(towns)||towns.length>78||towns.some(t=>!municipalities.includes(t))))fail('Invalid service municipalities.')
  if((mode==='mobile'||mode==='hybrid')&&!towns?.length)fail('Select at least one service municipality. / Selecciona al menos un municipio.')
  if(!mode&&towns===undefined)return {}
  const international=mode==='online'&&(input.internationalService===undefined?current.internationalService:input.internationalService)===true
  if(mode==='online'&&!international&&input.serviceMunicipalities?.length===0)fail('Select online coverage. / Selecciona la cobertura online.')
  const coverage=mode==='local'?[]:mode==='online'&&(international||!towns?.length)?municipalities:towns||[]
  return {...(mode?{serviceMode:mode,internationalService:international}:{}),serviceMunicipalities:[...new Set(coverage)]}
}
