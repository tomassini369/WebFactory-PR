import type { Proposal } from '../src/BuilderAiAssistant'
export function readFactoryEvents(body:ReadableStream<Uint8Array>|null,options?:{maxEvent?:number}):AsyncGenerator<unknown>;
export function provisionalFactoryReply(raw:string):{language:'es'|'en';text:string}|null;
export function readFactoryReply(response:Response,onProgress?:(reply:{text:string;language:'es'|'en'})=>void):Promise<Proposal>;
