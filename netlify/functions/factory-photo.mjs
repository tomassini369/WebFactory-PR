import {photoHandler} from '../lib/factory-photo.mjs'
export default photoHandler()
export const config={rateLimit:{windowLimit:60,windowSize:60,aggregateBy:['ip']}}
