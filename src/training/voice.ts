import type {Language} from './curriculum'
/** The guide speaks with the voice of the device: nothing is sent or charged. */
const KEY='wf-training-voice',synth=()=>typeof window!=='undefined'&&'speechSynthesis' in window&&'SpeechSynthesisUtterance' in window?window.speechSynthesis:null
export const canSpeak=()=>Boolean(synth())
export const voiceOn=()=>{try{return localStorage.getItem(KEY)!=='off'}catch{return true}}
export const saveVoice=(on:boolean)=>{try{localStorage.setItem(KEY,on?'on':'off')}catch{/* Applies to this session only. */}}
/** iPhone allows speech only after one that starts inside a touch. */
export const unlockVoice=()=>{const speech=synth();if(!speech||!voiceOn())return;speech.getVoices();const silent=new SpeechSynthesisUtterance(' ');silent.volume=0;speech.speak(silent)}
/** Whether the device is still talking; without a voice installed it never is. */
export const talking=()=>{const speech=synth();return Boolean(speech&&speech.getVoices().length&&(speech.speaking||speech.pending))}
export const hush=()=>synth()?.cancel()
const order={es:['es-pr','es-us','es-mx','es-419','es'],en:['en-us','en']}
function pickVoice(speech:SpeechSynthesis,lang:Language){
 const voices=speech.getVoices(),tag=(voice:SpeechSynthesisVoice)=>voice.lang.toLowerCase().replace('_','-')
 for(const wanted of order[lang]){const match=voices.filter(voice=>tag(voice).startsWith(wanted));if(match.length)return match.find(voice=>/natural|premium|enhanced|mejorada|google/i.test(voice.name))||match.find(voice=>voice.localService)||match[0]}
}
/** Symbols and sample addresses are written for the eye. */
export const spoken=(text:string,lang:Language)=>text.replace(/an @example\.invalid/g,'a sample').replace(/@example\.invalid/g,lang==='es'?'de ejemplo':'sample').replace(/[“”"«»]/g,'').replace(/(^|\s)[+·→↗▯▱−–](?=\s)/g,'$1').replace(/\s+/g,' ').trim()
export function say(text:string,lang:Language,queue=false){
 const speech=synth(),clean=spoken(text,lang);if(!speech||!clean)return
 if(!queue)speech.cancel()
 const voice=pickVoice(speech,lang)
 // Short sentences: some browsers cut a long one off.
 for(const sentence of clean.match(/[^.!?:;]+[.!?:;]*(\s|$)|.+$/g)||[clean]){const line=new SpeechSynthesisUtterance(sentence.trim());line.lang=voice?.lang||(lang==='es'?'es-US':'en-US');if(voice)line.voice=voice;line.rate=.98;speech.speak(line)}
}
