// Factory AI adaptation of the native Vuesax vs-prompt source supplied by the owner.
// Retains the native textarea, custom submit event, file picker/chips, drag/drop,
// paste and border-beam concept; removes vendor and effort selectors.
import {createElement} from 'react'
import {createRoot,type Root} from 'react-dom/client'
import LiquidFileInput from './LiquidFileInput'
import liquidUploadStyles from './liquid-upload.css?raw'
import factoryPressMotion from './factory-press-motion.css?raw'
const styles=`
:host{display:block;width:100%;font:inherit;color:inherit}
.tb{position:relative;border-radius:20px;padding:2px;background:var(--factory-border,#22324a);isolation:isolate;overflow:hidden}
.tb::before{content:"";position:absolute;inset:-150%;z-index:-1;background:conic-gradient(from 0deg,transparent 0 60%,#285fa6 66%,#4d96f3 73%,#b5dcff 77%,#3c86f6 80%,transparent 88%);opacity:.8;animation:bm-spin 3.2s linear infinite;animation-play-state:paused}
.tb.is-beam::before{animation-play-state:running;opacity:1}
@keyframes bm-spin{to{transform:rotate(360deg)}}
.tb__field{display:flex;flex-direction:column;gap:10px;padding:12px;background:var(--factory-surface,#0e1829);border-radius:18px}
.tb__control{color:inherit;border:0;background:transparent;resize:none;width:100%;box-sizing:border-box;font:inherit;font-size:16px;line-height:1.5;outline:none;min-height:50px;max-height:192px;overflow:auto}
.tb__control::placeholder{color:var(--factory-muted,#9fb1ca)}
.tb__bar{display:flex;gap:8px;align-items:center}.tb__spacer{flex:1}
button{border:1px solid var(--factory-border,#22324a);border-radius:999px;background:transparent;color:inherit;min-width:44px;min-height:44px;font:inherit;cursor:pointer}
button:focus-visible,.tb:focus-within{outline:2px solid var(--factory-accent,#78a7e4);outline-offset:2px}
.tb__add,.tb__send{display:grid;place-items:center;width:44px;height:44px;flex:none;padding:0;border:0;background:transparent}
.tb__icon{width:44px;height:44px;box-sizing:border-box;border-radius:50%;display:grid;place-items:center;border:1px solid var(--factory-border,#22324a)}
.tb__icon svg{display:block;width:24px;height:24px;flex:none}
.tb__send .tb__icon{background:#285fa6;color:white;border:0}
.tb__add:disabled,.tb__send:disabled{opacity:.45;cursor:default}
@media(hover:hover){.tb__add:not(:disabled):hover .tb__icon{background:var(--factory-border,#22324a)}.tb__send:not(:disabled):hover .tb__icon{box-shadow:0 2px 8px rgb(0 0 0 / 18%)}}
@media(prefers-reduced-motion:no-preference){.tb__add:not(:disabled):active,.tb__send:not(:disabled):active{transform:scale(.95)}}
@media(forced-colors:active){.tb__add .tb__icon,.tb__send .tb__icon{border:1px solid ButtonText}}

.tb__files{display:flex;gap:6px;flex-wrap:wrap}.tb__files:empty{display:none}
.tb__file{display:flex;align-items:center;gap:6px;max-width:100%;background:var(--factory-surface,#0e1829);border:1px solid var(--factory-border,#22324a);border-radius:12px;padding:4px;font-size:12px}
.tb__file img{object-fit:cover;width:36px;height:36px;border-radius:6px}.tb__meta{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:140px}.tb__file button{border:0;font-size:19px}.tb__picker-panel[hidden]{display:none}.tb__picker-panel{max-width:280px}.tb__picker-panel .wf-liquid-upload-wrap{min-width:0}.tb.is-drop{outline:3px dashed #4d96f3}.factory-mark{font-size:13px;white-space:nowrap;display:flex;align-items:center;gap:6px}
@media(prefers-reduced-motion:reduce){.tb::before{animation:none}}
`
export class VsPrompt extends HTMLElement{
  private input:HTMLTextAreaElement
  private picker:HTMLInputElement|null=null
  private pickerPanel:HTMLDivElement
  private pickerRoot:Root|null=null
  private tray:HTMLDivElement
  private root:HTMLDivElement
  private send:HTMLButtonElement
  private add:HTMLButtonElement
  private attachments:File[]=[]
  private urls:string[]=[]
  private status:HTMLSpanElement
  static observedAttributes=['placeholder','disabled','active','lang']
  constructor(){
    super()
    const shadow=this.attachShadow({mode:'open'})
    shadow.innerHTML='<style>'+styles+factoryPressMotion+liquidUploadStyles+'</style><div class="tb"><div class="tb__field"><div class="tb__files"></div><textarea class="tb__control" rows="2" maxlength="4000"></textarea><div class="tb__bar"><button type="button" class="tb__add"><span class="tb__icon factory-motion-surface"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 5v14M5 12h14"/></svg></span></button><span class="factory-mark"><slot name="brand"></slot>Factory AI</span><span class="tb__spacer"></span><button type="button" class="tb__send"><span class="tb__icon factory-motion-surface"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 19V5m-6 6 6-6 6 6"/></svg></span></button></div><div class="tb__picker-panel" hidden></div><span role="status" style="font-size:12px"></span></div></div>'
    this.input=shadow.querySelector('textarea')!
    this.pickerPanel=shadow.querySelector('.tb__picker-panel')!
    this.root=shadow.querySelector('.tb')!
    this.tray=shadow.querySelector('.tb__files')!
    this.send=shadow.querySelector('.tb__send')!
    this.add=shadow.querySelector('.tb__add')!
    this.status=shadow.querySelector('[role=status]')!
    this.add.onclick=()=>{
      this.animateAction(this.add)
      // Do not expand the chat for a cancelled native chooser. A real
      // selection reveals the original upload animation via onChange.
      if(this.picker)this.picker.click()
      else this.pickerPanel.hidden=false
    }
    this.send.onclick=()=>this.submit()
    this.input.oninput=()=>{this.grow();this.sync();this.dispatchEvent(new CustomEvent('input',{detail:{value:this.value},bubbles:true,composed:true}))}
    this.input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();this.submit()}}
    this.input.onpaste=e=>{if(e.clipboardData?.files.length){e.preventDefault();this.addFiles(e.clipboardData.files)}}
    this.root.ondragover=e=>{if(e.dataTransfer?.types.includes('Files')){e.preventDefault();this.root.classList.add('is-drop')}}
    this.root.ondragleave=()=>this.root.classList.remove('is-drop')
    this.root.ondrop=e=>{e.preventDefault();this.root.classList.remove('is-drop');if(e.dataTransfer?.files)this.addFiles(e.dataTransfer.files)}
  }
  connectedCallback(){if(!this.pickerRoot)this.pickerRoot=createRoot(this.pickerPanel);this.sync();this.renderFiles()}
  disconnectedCallback(){this.urls.forEach(URL.revokeObjectURL);this.urls=[];queueMicrotask(()=>{if(!this.isConnected){this.pickerRoot?.unmount();this.pickerRoot=null;this.picker=null}})}
  attributeChangedCallback(){if(this.input)this.sync()}
  get value(){return this.input.value}
  set value(v:string){this.input.value=v;this.grow();this.sync()}
  get files(){return [...this.attachments]}
  clearFiles(){this.attachments=[];this.pickerPanel.hidden=true;this.renderFiles()}
  private grow(){this.input.style.height='auto';this.input.style.height=Math.min(192,Math.max(50,this.input.scrollHeight))+'px'}
  private get es(){return this.getAttribute('lang')==='es'}
  private sync(){const disabled=this.hasAttribute('disabled');this.input.disabled=disabled;this.add.disabled=disabled;this.renderPicker(disabled);this.send.disabled=disabled||(!this.value.trim()&&!this.attachments.length);this.root.classList.toggle('is-beam',this.hasAttribute('active'));this.input.placeholder=this.getAttribute('placeholder')|| (this.es?'Escribe tu mensaje…':'Write a message…');this.input.setAttribute('aria-label',this.input.placeholder);this.add.setAttribute('aria-label',this.es?'Adjuntar archivos':'Attach files');this.send.setAttribute('aria-label',this.es?'Enviar mensaje':'Send message')}
  private renderPicker(disabled:boolean){
    this.pickerRoot?.render(createElement(LiquidFileInput,{
      lang:this.es?'es':'en',compact:true,multiple:true,disabled,
      'aria-label':this.es?'Adjuntar archivos':'Attach files',
      accept:'image/png,image/jpeg,image/webp,image/heic,image/heif,audio/mpeg,text/plain,text/csv,.png,.jpg,.jpeg,.webp,.heic,.heif,.mp3,.txt,.csv',
      inputRef:node=>{this.picker=node},
      onChange:event=>{this.pickerPanel.hidden=false;this.addFiles(event.currentTarget.files||[]);event.currentTarget.value=''}
    }))
  }
  addFiles(list:FileList|File[]){if(this.hasAttribute('disabled'))return;this.status.textContent='';for(const original of Array.from(list)){const suffix=original.name.split(".").pop()?.toLowerCase()||"";const aliases:Record<string,string>={png:"image/png",jpg:"image/jpeg",jpeg:"image/jpeg",webp:"image/webp",heic:"image/heic",heif:"image/heif",mp3:"audio/mpeg",txt:"text/plain",csv:"text/csv"};const type=(!original.type||original.type==="application/octet-stream"||original.type==="audio/mp3"||(suffix==="csv"&&original.type==="application/vnd.ms-excel"))?aliases[suffix]||original.type:original.type;const file=type===original.type?original:new File([original],original.name,{type,lastModified:original.lastModified});if(!['image/png','image/jpeg','image/webp','image/heic','image/heif','audio/mpeg','text/plain','text/csv'].includes(file.type)||file.size>(file.type==='audio/mpeg'?4*1024*1024:file.type.startsWith('text/')?128*1024:8*1024*1024)||this.attachments.length>=10){this.status.textContent=this.es?'Imágenes ≤8 MB, MP3 ≤4 MB, TXT/CSV ≤128 KB; máximo 10 por mensaje.':'Images ≤8 MB, MP3 ≤4 MB, TXT/CSV ≤128 KB; up to 10 per message.';continue}if(!this.attachments.some(f=>f.name===file.name&&f.size===file.size&&f.lastModified===file.lastModified))this.attachments.push(file)}this.renderFiles()}
  private renderFiles(){this.urls.forEach(URL.revokeObjectURL);this.urls=[];this.tray.replaceChildren();this.attachments.forEach((file,index)=>{const row=document.createElement('div');row.className='tb__file';const img=document.createElement('img');img.alt='';const url=URL.createObjectURL(file);this.urls.push(url);img.src=url;const label=document.createElement('span');label.className='tb__meta';label.textContent=file.name+' · '+Math.max(1,Math.round(file.size/1024))+' KB';const remove=document.createElement('button');remove.type='button';remove.textContent='×';remove.setAttribute('aria-label',(this.es?'Quitar ':'Remove ')+file.name);remove.onclick=()=>{this.attachments.splice(index,1);this.renderFiles()};if(file.type.startsWith('image/'))row.append(img);else{const icon=document.createElement('span');icon.textContent=file.type==='audio/mpeg'?'♫':'▤';row.append(icon)}row.append(label,remove);this.tray.append(row)});this.sync();this.dispatchEvent(new Event('wf-files'))}
  private animateAction(button:HTMLButtonElement){
    // Keep the native button focused; restart only its decorative surface on activation.
    const surface=button.querySelector('.factory-motion-surface');if(!surface)return
    const next=surface.cloneNode(true) as HTMLElement;next.dataset.activated='true';surface.replaceWith(next)
  }
  submit(){if(this.send.disabled)return;this.animateAction(this.send);const ok=this.dispatchEvent(new CustomEvent('submit',{detail:{value:this.value,files:this.files},bubbles:true,composed:true,cancelable:true}));if(ok){this.value='';this.clearFiles()}this.input.focus()}
}
if(!customElements.get('vs-prompt'))customElements.define('vs-prompt',VsPrompt)
