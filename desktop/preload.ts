import {contextBridge,ipcRenderer} from 'electron'
contextBridge.exposeInMainWorld('studio',{
 request:(op:string,data?:unknown)=>ipcRenderer.invoke('studio',op,data),
 saveOnExit:(p:unknown)=>ipcRenderer.sendSync('studio-save-exit',p),
 onProgress:(callback:(data:unknown)=>void)=>{ipcRenderer.on('studio-progress',(_,data)=>callback(data))}
})
