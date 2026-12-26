// CodeXr UI · Upload Button v2, from the owner-supplied ZIP. The preview
// compiles a fixed reviewed entry, never an uploaded path or build config.
// The two shared modules are byte-identical to the supplied motion/shape.
import {build} from 'vite'
import {resolve} from 'node:path'
import {readFile,writeFile} from 'node:fs/promises'
import react from '@vitejs/plugin-react'

export async function buildUploadReference(){
 const outDir='dist/design-preview/upload'
 await build({
  configFile:false,publicDir:false,plugins:[react()],
  resolve:{alias:[
   {find:/^\.\/motion$/,replacement:resolve('src/liquid-upload/motion.mjs')},
   {find:/^\.\/shape$/,replacement:resolve('src/liquid-upload/shape.mjs')},
  ]},
  define:{'process.env.NODE_ENV':'"production"'},
  build:{outDir,emptyOutDir:true,sourcemap:false,
   lib:{entry:resolve('preview/upload-button-v2/main.jsx'),name:'UploadReference',formats:['iife'],fileName:()=> 'reference.js',cssFileName:'reference'}},
 })
 await writeFile(outDir+'/index.html',await readFile('preview/upload-button-v2/reference.html'))
}
