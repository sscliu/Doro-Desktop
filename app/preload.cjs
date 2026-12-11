const {contextBridge, ipcRenderer} = require("electron");
contextBridge.exposeInMainWorld("desktop", {
  getPetMode: ()=>ipcRenderer.invoke("get-pet-mode"),
  petDrag: (phase,x,y)=>ipcRenderer.send("pet-drag",phase,x,y),
  checkUpdate: ()=>ipcRenderer.invoke("release-check"),
  installUpdate: (addWalls=false)=>ipcRenderer.invoke("release-install",addWalls===true),
  audioChanged: ()=>ipcRenderer.send("audio-device-change"),
  masterMute: value=>ipcRenderer.send("master-mute",value),
  pin: value=>ipcRenderer.send("lobby-on-top",value),
  action: name => ipcRenderer.send("window-action",name),
  onPet: callback => ipcRenderer.on("pet",(_,active)=>callback(active))
});
