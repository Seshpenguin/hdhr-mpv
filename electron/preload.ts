import { contextBridge, ipcRenderer } from "electron";
import { CHANNEL, type Bridge } from "./ipc";

const bridge: Bridge = {
  invoke: (command, args) => ipcRenderer.invoke(CHANNEL, command, args),
};

contextBridge.exposeInMainWorld("hdhr", bridge);
