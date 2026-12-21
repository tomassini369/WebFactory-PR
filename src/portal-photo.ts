import type {useWorkspaceApi} from './training/workspace-services'

export async function uploadPortalPhoto(api:ReturnType<typeof useWorkspaceApi>,siteId:string,file:File):Promise<string>{
  const form=new FormData()
  form.append('siteId',siteId)
  form.append('file',file)
  const result=await api('/.netlify/functions/client-asset',{method:'POST',body:form})
  return result.assetKey
}
