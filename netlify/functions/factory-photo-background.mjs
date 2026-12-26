import {photoHandler} from '../lib/factory-photo.mjs'
export default photoHandler(true)
export const config={rateLimit:{windowLimit:3,windowSize:60,aggregateBy:['ip']}}
