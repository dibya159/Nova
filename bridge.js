import {collection,getDocs} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

export async function initBridge(ctx,{listEl,firestoreDb}){
  const listeners=new Map();
  const commands=new Map();

  const on=(event,fn)=>{
    if(!listeners.has(event))listeners.set(event,new Set());
    listeners.get(event).add(fn);
    return ()=>listeners.get(event)?.delete(fn);
  };

  const emit=async(event,payload)=>{
    const fns=listeners.get(event);
    if(!fns)return;
    for(const fn of fns){
      try{await fn(payload,ctx);}catch(e){console.error("Bridge event error:",event,e);}
    }
  };

  const registerCommand=(prefix,handler)=>{
    commands.set(prefix.toLowerCase(),handler);
  };

  const handleCommand=async(rawText)=>{
    const trimmed=rawText.trim();
    if(!trimmed.startsWith("/"))return false;
    const [cmd,...rest]=trimmed.split(/\s+/);
    const fn=commands.get(cmd.toLowerCase());
    if(!fn)return false;
    await fn(rest.join(" "),ctx);
    return true;
  };

  const bridgeCtx={
    ...ctx,
    bridge:{on,emit,registerCommand}
  };

  if(listEl)listEl.innerHTML="";
  const loadedNames=new Set();

  // 1. Local static modules from ./features.json
  try{
    const res=await fetch("./features.json",{cache:"no-store"});
    if(res.ok){
      const cfg=await res.json();
      const items=Array.isArray(cfg.features)?cfg.features:[];
      for(const item of items){
        if(!item?.enabled||!item?.entry)continue;
        await loadModule(item.name||item.entry,item.entry);
      }
    }
  }catch(e){
    console.warn("features.json not loaded:",e);
  }

  // 2. Optional dynamic JS modules stored in Firestore collection "modules"
  if(firestoreDb){
    try{
      const snap=await getDocs(collection(firestoreDb,"modules"));
      for(const d of snap.docs){
        const m=d.data();
        if(m.enabled===false||!m.code)continue;
        const name=m.name||d.id;
        if(loadedNames.has(name))continue;
        const blobUrl=URL.createObjectURL(new Blob([m.code],{type:"text/javascript"}));
        await loadModule(name,blobUrl,()=>URL.revokeObjectURL(blobUrl));
      }
    }catch(e){
      // Rules restricted ho to ignore kar sakta hai
    }
  }

  async function loadModule(label,url,cleanup){
    const li=document.createElement("li");
    li.textContent="• "+label;
    try{
      const mod=await import(url);
      if(typeof mod.default==="function"){
        await mod.default(bridgeCtx);
      }
      loadedNames.add(label);
      li.textContent+=" ✓";
    }catch(err){
      console.error("Module load failed:",label,err);
      li.textContent+=" ✗";
    }finally{
      if(cleanup)cleanup();
      if(listEl)listEl.append(li);
    }
  }

  return {on,emit,registerCommand,handleCommand};
}
