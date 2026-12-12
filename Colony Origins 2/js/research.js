"use strict";

window.Research = (() => {
  const technologies = [
    { id:"stonecutting", name:"Taille de pierre", description:"Améliore le rendement du minage.", cost:100, prerequisites:[], effects:{miningYield:1.25} },
    { id:"agronomy", name:"Agronomie", description:"Accélère la croissance des cultures.", cost:120, prerequisites:[], effects:{cropGrowth:1.3} },
    { id:"fieldMedicine", name:"Médecine de terrain", description:"Améliore les soins et la stabilisation.", cost:140, prerequisites:["stonecutting"], effects:{medicalEfficiency:1.3} },
    { id:"engineering", name:"Ingénierie", description:"Accélère les travaux de construction.", cost:180, prerequisites:["stonecutting"], effects:{constructionSpeed:1.2} }
  ];
  let researched=[];
  let progress={};
  let currentProject=null;
  let assignedTo=null;

  function getDefinition(id){const tech=technologies.find(item=>item.id===id);return tech?{...tech,prerequisites:tech.prerequisites.slice(),effects:{...tech.effects}}:null;}
  function isResearched(id){return researched.includes(id);}
  function isAvailable(id){const tech=technologies.find(item=>item.id===id);return Boolean(tech&&!isResearched(id)&&tech.prerequisites.every(isResearched));}
  function selectProject(id){
    if(!isAvailable(id))return false;
    if(assignedTo!==null&&currentProject!==id)return false;
    currentProject=id;
    return true;
  }
  function getCurrentProject(){
    const tech=getDefinition(currentProject);
    return tech?{...tech,progress:Number(progress[currentProject])||0,progressPercent:Math.min(100,((Number(progress[currentProject])||0)/tech.cost)*100)}:null;
  }
  function getAssignedTo(){return assignedTo;}
  function claim(colonistId){if(!currentProject||assignedTo!==null||!Number.isFinite(Number(colonistId)))return false;assignedTo=colonistId;return true;}
  function release(colonistId){if(assignedTo===null)return false;if(colonistId!==undefined&&colonistId!==null&&assignedTo!==colonistId)return false;assignedTo=null;return true;}
  function work(colonistId,amount){
    if(!currentProject||assignedTo!==colonistId||!Number.isFinite(amount)||amount<=0)return false;
    progress[currentProject]=(Number(progress[currentProject])||0)+amount;
    const tech=technologies.find(item=>item.id===currentProject);
    if(progress[currentProject]<tech.cost)return false;
    researched.push(currentProject);
    currentProject=null;
    assignedTo=null;
    return true;
  }
  function getModifier(key){
    return researched.reduce((value,id)=>{
      const tech=technologies.find(item=>item.id===id);
      return value*(tech&&tech.effects[key]?tech.effects[key]:1);
    },1);
  }
  function getTechnologies(){
    return technologies.map(tech=>({
      ...tech,
      prerequisites:tech.prerequisites.slice(),
      effects:{...tech.effects},
      researched:isResearched(tech.id),
      available:isAvailable(tech.id),
      current:currentProject===tech.id,
      progress:Number(progress[tech.id])||0,
      progressPercent:Math.min(100,((Number(progress[tech.id])||0)/tech.cost)*100)
    }));
  }
  function getState(){return {researched:researched.slice(),progress:{...progress},currentProject,assignedTo};}
  function restore(state){
    if(!state||!Array.isArray(state.researched)||!state.progress||typeof state.progress!=="object")return false;
    researched=state.researched.filter(id=>technologies.some(t=>t.id===id));
    progress={};
    for(const tech of technologies)progress[tech.id]=Math.max(0,Number(state.progress[tech.id])||0);
    currentProject=technologies.some(t=>t.id===state.currentProject&&!researched.includes(t.id))?state.currentProject:null;
    assignedTo=currentProject?state.assignedTo??null:null;
    return true;
  }
  function reset(){researched=[];progress={};currentProject=null;assignedTo=null;}
  return {getDefinition,isResearched,isAvailable,selectProject,getCurrentProject,getAssignedTo,claim,release,work,getModifier,getTechnologies,getState,restore,reset};
})();
