export const W:number,H:number,M:number;
export class UploadEngine {
 constructor(root:HTMLElement,options:{text:{choose:()=>string;uploading:()=>string;selected:()=>string;uploaded:()=>string;failed:()=>string}});
 setTransfer(state:'idle'|'uploading'|'success'|'error',progress?:number|null):void;
 wake():void;
 destroy():void;
}
