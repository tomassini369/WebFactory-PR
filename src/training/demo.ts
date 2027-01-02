/** The demonstration uses the practice controls the way a person would. */
type Text=HTMLInputElement|HTMLTextAreaElement
const pause=(time:number)=>new Promise<void>(resolve=>setTimeout(resolve,time))
const textIn=(control:HTMLElement)=>{const text='input:not([type=checkbox],[type=radio],[type=file]),textarea';return control.matches(text)?control as Text:control.matches('button,a,summary')?null:control.querySelector<Text>(text)}
function write(field:Text,value:string){
 if(!field.isConnected)return
 // The native setter lets React notice the change as if it had been typed.
 Object.getOwnPropertyDescriptor(field instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value')!.set!.call(field,value)
 field.dispatchEvent(new Event('input',{bubbles:true}))
}
/** Practice questions are accepted for the learner and shown in the bubble. */
export function answerQuestions(onAsked:(question:string)=>void){
 const native=window.confirm;window.confirm=question=>{onAsked(String(question||''));return true}
 return()=>{window.confirm=native}
}
export const choiceIn=(control:HTMLSelectElement)=>{const options=[...control.options].filter(option=>option.value&&!option.disabled);return options.find(option=>option.value.startsWith('practice-'))||options.find(option=>option.value!==control.value)}
export async function operate(control:HTMLElement,sample:string,instant:boolean,stopped:()=>boolean){
 if(control instanceof HTMLSelectElement){
  const choice=choiceIn(control)
  if(choice){Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value')!.set!.call(control,choice.value);control.dispatchEvent(new Event('change',{bubbles:true}))}
  return
 }
 const field=textIn(control)
 if(!field){control.click();return}
 const value=sample||(field.type==='email'?'demo@example.invalid':field.type==='number'?'12':'Ejemplo')
 if(instant||field.type==='email'){write(field,value);return}
 // Leaving halfway still completes the word, so no field is left cut.
 for(let length=1;length<=value.length;length++){if(stopped()){write(field,value);return}write(field,value.slice(0,length));await pause(135)}
}
