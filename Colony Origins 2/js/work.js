"use strict";
window.Work = (() => {
  const TASKS = [
    { id:"construction", label:"Construction", skill:"construction" },
    { id:"hunting", label:"Chasse", skill:"hunting" },
    { id:"hauling", label:"Transport", skill:null },
    { id:"mining", label:"Minage", skill:"mining" },
    { id:"plants", label:"Récolte", skill:"plants" },
    { id:"farming", label:"Agriculture", skill:"farming" },
    { id:"crafting", label:"Artisanat", skill:"crafting" },
    { id:"cooking", label:"Cuisine", skill:"cooking" },
    { id:"medical", label:"Soins", skill:"medicine" },
    { id:"research", label:"Recherche", skill:"research" },
      ];
  function ensure(c) {
    if (!c) return null;
    if (!c.workPriorities || typeof c.workPriorities !== "object") c.workPriorities = {};
    for (const t of TASKS) if (!Number.isInteger(c.workPriorities[t.id])) {
      const skill = t.skill ? Number((c.skills||{})[t.skill])||0 : 1;
      c.workPriorities[t.id] = skill > 0 ? 3 : 0;
    }
    return c.workPriorities;
  }
  function getTasks(){ return TASKS.map(t=>({...t})); }
  function getPriorities(id){ const c=window.Colonists&&Colonists.getById(id); const p=ensure(c); return p?{...p}:null; }
  function setPriority(id,taskId,value){
    const t=TASKS.find(x=>x.id===taskId), c=window.Colonists&&Colonists.getById(id), n=Number(value);
    if(!t||!c||!Number.isInteger(n)||n<0||n>4)return false;
    ensure(c)[taskId]=n; return true;
  }
  function canDo(c,id){
    const t=TASKS.find(x=>x.id===id); if(!t||!c||c.health<=0||c.state==="sleeping"||c.state==="downed")return false;
    if(ensure(c)[id]===0)return false;
    return !t.skill||(Number((c.skills||{})[t.skill])||0)>0;
  }
  function chooseColonist(id,target,excludedIds=[]){
    if(!window.Colonists)return null;
    const excluded=new Set(excludedIds);
    const cs=Colonists.getAll().filter(c=>canDo(c,id)&&!excluded.has(c.id)&&!c.job&&(!c.path||!c.path.length)&&(!Array.isArray(c.orderQueue)||!c.orderQueue.length));
    cs.sort((a,b)=>{
      const pa=ensure(a)[id],pb=ensure(b)[id]; if(pa!==pb)return pa-pb;
      const t=TASKS.find(x=>x.id===id),sa=t.skill?(Number(a.skills[t.skill])||0):0,sb=t.skill?(Number(b.skills[t.skill])||0):0;
      if(sa!==sb)return sb-sa;
      return target?Math.hypot(a.x-target.x,a.y-target.y)-Math.hypot(b.x-target.x,b.y-target.y):a.id-b.id;
    });
    return cs[0]||null;
  }
  function initialize(){if(window.Colonists)Colonists.getAll().forEach(ensure);}
  return {getTasks,getPriorities,setPriority,canDo,chooseColonist,initialize,ensure};
})();