"use strict";

window.Raiders = (() => {
  let raiders = [];
  let nextId = 1;
  let nextRaidAt = 300;
  let raidCount = 0;

  function spawn(type = "raider") {
    if (!window.World) return null;
    for (let attempt=0;attempt<500;attempt++) {
      const side=Math.floor(Math.random()*4);
      const edge=Math.floor(Math.random()*World.SIZE);
      const x=side===0?2:side===1?World.SIZE-3:edge;
      const y=side===2?2:side===3?World.SIZE-3:edge;
      if (!World.isWalkable(x,y)) continue;
      const unit={
        id:nextId++,name:"Pillard",type,x:x+0.5,y:y+0.5,
        health:100,maxHealth:100,speed:2.1,damage:5,
        attackTimer:1,moveTimer:0,path:[],targetId:null,
        alive:true,reserved:false,state:"approaching"
      };
      raiders.push(unit); return unit;
    }
    return null;
  }

  function initialize() {
    raiders=[];nextId=1;raidCount=0;nextRaidAt=300;
    return true;
  }

  function getAll(){return raiders.filter(r=>r.alive);}
  function getById(id){return raiders.find(r=>r.id===id)||null;}

  function damage(id,amount) {
    const unit=getById(id);
    if(!unit||!unit.alive||!Number.isFinite(amount)||amount<=0)return false;
    unit.health=Math.max(0,unit.health-amount);
    if(unit.health<=0){unit.alive=false;unit.state="downed";unit.reserved=false;unit.path=[];}
    return true;
  }

  function findPath(startX,startY,targetX,targetY) {
    const sx=Math.floor(startX),sy=Math.floor(startY);
    const tx=Math.floor(targetX),ty=Math.floor(targetY);
    const key=(x,y)=>x+","+y;
    const queue=[[sx,sy]],came=new Map(),seen=new Set([key(sx,sy)]);
    const dirs=[[1,0],[-1,0],[0,1],[0,-1]];
    let head=0,goal=null,visited=0;
    while(head<queue.length&&visited<30000){
      const [x,y]=queue[head++];visited++;
      if(Math.abs(x-tx)+Math.abs(y-ty)<=1){goal=[x,y];break;}
      for(const [dx,dy] of dirs){
        const nx=x+dx,ny=y+dy,k=key(nx,ny);
        if(seen.has(k)||!World.isWalkable(nx,ny))continue;
        seen.add(k);came.set(k,key(x,y));queue.push([nx,ny]);
      }
    }
    if(!goal)return null;
    const path=[];let cursor=key(goal[0],goal[1]),start=key(sx,sy);
    while(cursor!==start){
      const [x,y]=cursor.split(",").map(Number);
      path.push({x:x+0.5,y:y+0.5});
      cursor=came.get(cursor);if(!cursor)return null;
    }
    return path.reverse();
  }

  function spawnRaid() {
    raidCount++;
    const count=Math.min(4,2+Math.floor((raidCount-1)/3));
    let made=0;
    for(let i=0;i<count;i++)if(spawn())made++;
    nextRaidAt += 600;
    if(window.dispatchEvent&&typeof CustomEvent!=="undefined"){
      window.dispatchEvent(new CustomEvent("raidevent",{detail:{count:made,raid:raidCount}}));
    }
  }

  function update(dt,speed=1,gameTime=0) {
    if(!window.World||!window.Colonists)return;
    const delta=Math.max(0,Math.min(Number(dt)||0,0.05))*Math.max(0,Number(speed)||0);
    if(gameTime>=nextRaidAt)spawnRaid();

    for(const unit of raiders){
      if(!unit.alive)continue;
      const targets=Colonists.getAll().filter(c=>c.health>0&&c.state!=="downed");
      if(!targets.length){unit.state="waiting";unit.path=[];continue;}
      targets.sort((a,b)=>Math.hypot(unit.x-a.x,unit.y-a.y)-Math.hypot(unit.x-b.x,unit.y-b.y));
      const target=targets[0];
      if(unit.targetId!==target.id){unit.targetId=target.id;unit.path=[];unit.moveTimer=0;}
      const distance=Math.hypot(unit.x-target.x,unit.y-target.y);
      if(distance<=1.35){
        unit.state="attacking";unit.path=[];
        unit.attackTimer-=delta;
        if(unit.attackTimer<=0){
          if(window.Colonists&&typeof Colonists.takeDamage==="function")Colonists.takeDamage(target.id,unit.damage,"torso");
          else target.health=Math.max(0,target.health-unit.damage);
          unit.attackTimer=1.6;
        }
        continue;
      }
      unit.state="approaching";
      unit.moveTimer-=delta;
      if(unit.path.length===0||unit.moveTimer<=0){
        const path=findPath(unit.x,unit.y,target.x,target.y);
        if(path)unit.path=path;
        unit.moveTimer=1.25;
      }
      if(!unit.path.length)continue;
      const point=unit.path[0],dx=point.x-unit.x,dy=point.y-unit.y;
      const d=Math.hypot(dx,dy),step=unit.speed*delta;
      if(d<=step||d<0.001){unit.x=point.x;unit.y=point.y;unit.path.shift();}
      else{unit.x+=dx/d*step;unit.y+=dy/d*step;}
    }
    raiders=raiders.filter(r=>r.alive);
  }

  function getStatistics(){return {alive:getAll().length,raids:raidCount,nextRaidAt};}
  function getState(){return {raiders:JSON.parse(JSON.stringify(raiders)),nextId,nextRaidAt,raidCount};}
  function restore(state){if(!state||!Array.isArray(state.raiders))return false;raiders=state.raiders.map(r=>({...r,reserved:false,path:[]}));nextId=Number(state.nextId)||1;nextRaidAt=Number(state.nextRaidAt)||300;raidCount=Number(state.raidCount)||0;return true;}
  function reset(){initialize();}

  return {initialize,spawn,getAll,getById,damage,update,getStatistics,getState,restore,reset};
})();
