"use strict";

window.Social = (() => {
  let interactionTimer = 0;

  function clamp(value,min,max){return Math.max(min,Math.min(max,value));}

  function initialize(){
    interactionTimer=0;
    if(!window.Colonists)return;
    for(const colonist of Colonists.getAll()){
      if(!colonist.relationships||typeof colonist.relationships!=="object")colonist.relationships={};
      for(const other of Colonists.getAll()){
        if(other.id!==colonist.id&&!Number.isFinite(colonist.relationships[other.id]))colonist.relationships[other.id]=0;
      }
    }
  }

  function interact(a,b){
    if(!a.relationships)a.relationships={};
    if(!b.relationships)b.relationships={};
    const current=Number(a.relationships[b.id])||0;
    const change=Math.random()<0.78?1.5:-1;
    const next=clamp(current+change,-100,100);
    a.relationships[b.id]=next;
    b.relationships[a.id]=next;
    a.needs.social=clamp((a.needs.social||0)+9,0,100);
    b.needs.social=clamp((b.needs.social||0)+9,0,100);
    a.needs.recreation=clamp((a.needs.recreation||0)+4,0,100);
    b.needs.recreation=clamp((b.needs.recreation||0)+4,0,100);
  }

  function update(dt,speed=1){
    if(!window.Colonists)return;
    interactionTimer+=Math.max(0,Number(dt)||0)*Math.max(0,Number(speed)||0);
    if(interactionTimer<10)return;
    interactionTimer=0;
    const colonists=Colonists.getAll().filter(c=>c.health>0&&c.state!=="sleeping"&&c.state!=="downed");
    for(let i=0;i<colonists.length;i++){
      for(let j=i+1;j<colonists.length;j++){
        const a=colonists[i],b=colonists[j];
        if(Math.hypot(a.x-b.x,a.y-b.y)>3.5)continue;
        if((a.path&&a.path.length)||(b.path&&b.path.length))continue;
        interact(a,b);
      }
    }
  }

  function getRelationships(colonistId){
    if(!window.Colonists)return [];
    const colonist=Colonists.getById(colonistId);
    if(!colonist)return [];
    return Colonists.getAll().filter(other=>other.id!==colonistId).map(other=>({
      colonistId:other.id,name:other.name,value:Number((colonist.relationships||{})[other.id])||0
    })).sort((a,b)=>b.value-a.value);
  }

  function reset(){interactionTimer=0;}
  return {initialize,update,getRelationships,reset};
})();
