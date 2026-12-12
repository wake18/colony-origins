
"use strict";

window.Jobs = (() => {

  let jobs = [];
  let nextJobId = 1;
  let enabled = true;

  const priorities = {
    harvesting: 3,
    mining: 2,
    crafting: 3
  };

  let dispatchTimer = 0;

  const AUTONOMOUS_TARGETS = {
    harvesting: { resource: "wood", groundType: "wood", target: 60 },
    mining: { resource: "stone", groundType: "stone", target: 45 }
  };

  const WORK_SKILLS = {
    harvesting: "plants",
    crafting: "crafting"
  };

  // --------------------------------------------------
  // OUTILS
  // --------------------------------------------------

  function getColonists() {
    return window.Colonists
      ? Colonists.getAll()
      : [];
  }

  function getSkill(colonist, skill) {
    if (!colonist || !colonist.skills) return 0;
    return Number(colonist.skills[skill]) || 0;
  }

  function distance(a, b) {
    return Math.hypot(
      a.x - b.x,
      a.y - b.y
    );
  }

  function isNearTarget(colonist, target) {

    if (!colonist || !target) return false;

    const colonistTileX = Math.floor(colonist.x);
    const colonistTileY = Math.floor(colonist.y);

    const d =
      Math.abs(colonistTileX - target.x) +
      Math.abs(colonistTileY - target.y);

    return d <= 1;
  }

  function getJobById(id) {
    return jobs.find(job => job.id === id) || null;
  }

  function createJob(data) {

    const job = {
      id: nextJobId++,
      status: "available",
      assignedTo: null,
      progress: 0,
      manual: true,
      createdAt: Date.now(),
      ...data
    };

    jobs.push(job);

    return job;
  }

  // --------------------------------------------------
  // CHEMIN A*
  // --------------------------------------------------

  function findPath(startX, startY, endX, endY) {

    if (!window.World) return null;

    const start = {
      x: Math.floor(startX),
      y: Math.floor(startY)
    };

    const end = {
      x: Math.floor(endX),
      y: Math.floor(endY)
    };

    if (!World.isWalkable(end.x, end.y)) {
      return null;
    }

    const key = (x, y) => `${x},${y}`;

    const heuristic = (a, b) =>
      Math.abs(a.x - b.x) +
      Math.abs(a.y - b.y);

    const open = [{
      x: start.x,
      y: start.y,
      g: 0,
      f: heuristic(start, end),
      parent: null
    }];

    const visited = new Map();

    let iterations = 0;

    while (
      open.length > 0 &&
      iterations < 5000
    ) {

      iterations++;

      open.sort((a, b) => a.f - b.f);

      const current = open.shift();

      const currentKey = key(
        current.x,
        current.y
      );

      if (visited.has(currentKey)) continue;

      visited.set(currentKey, current);

      if (
        current.x === end.x &&
        current.y === end.y
      ) {

        const path = [];
        let node = current;

        while (node && node.parent) {

          path.unshift({
            x: node.x + 0.5,
            y: node.y + 0.5
          });

          node = node.parent;
        }

        return path;
      }

      const directions = [
        { x: 1, y: 0 },
        { x: -1, y: 0 },
        { x: 0, y: 1 },
        { x: 0, y: -1 }
      ];

      for (const direction of directions) {

        const nx = current.x + direction.x;
        const ny = current.y + direction.y;

        const nextKey = key(nx, ny);

        if (
          visited.has(nextKey) ||
          !World.isWalkable(nx, ny)
        ) {
          continue;
        }

        const g = current.g + 1;

        open.push({
          x: nx,
          y: ny,
          g,
          f: g + heuristic(
            { x: nx, y: ny },
            end
          ),
          parent: current
        });
      }
    }

    return null;
  }

  // --------------------------------------------------
  // CHEMIN JUSQU'À UNE CIBLE
  // --------------------------------------------------

  function findWorkPath(colonist, target) {

    if (!colonist || !target || !window.World) {
      return null;
    }

    const spots = [
      { x: target.x, y: target.y - 1 },
      { x: target.x, y: target.y + 1 },
      { x: target.x - 1, y: target.y },
      { x: target.x + 1, y: target.y }
    ];

    let bestPath = null;

    for (const spot of spots) {

      if (
        !World.isWalkable(
          Math.floor(spot.x),
          Math.floor(spot.y)
        )
      ) {
        continue;
      }

      const path = findPath(
        colonist.x,
        colonist.y,
        spot.x,
        spot.y
      );

      if (
        path !== null &&
        (
          bestPath === null ||
          path.length < bestPath.length
        )
      ) {
        bestPath = path;
      }
    }

    return bestPath;
  }

  // --------------------------------------------------
  // LIBÉRER UNE TÂCHE
  // --------------------------------------------------

  function releaseJob(jobOrId) {

    const job = typeof jobOrId === "object"
      ? jobOrId
      : getJobById(jobOrId);

    if (!job) return false;

    const previousColonistId = job.assignedTo;

    if (
      job.type === "crafting" &&
      window.Crafting
    ) {
      Crafting.releaseOrder(
        job.orderId,
        previousColonistId
      );
    }

    if (
      (job.type === "harvesting" || job.type === "mining" || job.type === "hunting" || job.type === "attack" || job.type === "hauling") &&
      job.target
    ) {
      job.target.reserved = false;
    }
    if (job.type === "building" && window.Construction) Construction.setBlueprintReserved(job.blueprintId,false);
    if (job.type === "research" && window.Research) Research.release(previousColonistId);

    const colonist = getColonists().find(c =>
      c.id === previousColonistId
    );

    if (job.type === "hauling" && job.haulAmount > 0 && window.GroundItems) {
      const dropX = colonist ? Math.floor(colonist.x) : 100;
      const dropY = colonist ? Math.floor(colonist.y) : 100;
      GroundItems.add(job.haulType, job.haulAmount, dropX, dropY);
      job.haulAmount = 0;
    }

    if (colonist && Array.isArray(colonist.orderQueue)) {
      colonist.orderQueue = colonist.orderQueue.filter(item => item !== job);
    }

    if (colonist && colonist.job === job) {

      colonist.job = null;
      colonist.path = [];
      colonist.state = "idle";
      colonist.workProgress = 0;
    }

    const designationStillValid = job.designated && (
      (job.type === "harvesting" && job.target && job.target.alive && job.target.wood > 0) ||
      (job.type === "mining" && job.target && job.target.alive && (job.target.stone > 0 || job.target.ironOre > 0)) ||
      (job.type === "hunting" && job.target && job.target.alive) ||
      (job.type === "building" && window.Construction && Construction.getBlueprintById(job.blueprintId))
    );
    job.status = designationStillValid ? "available" : "cancelled";
    job.assignedTo = null;

    return true;
  }

  // --------------------------------------------------
  // ATTRIBUER UN ORDRE MANUEL
  // --------------------------------------------------

  function enqueueManualJob(colonist, job) {
    if (!colonist || !job) return false;
    // Un ordre forcé interrompt une tâche automatique, mais s'ajoute derrière les ordres forcés déjà donnés.
    if (colonist.job && colonist.job.manual === false) releaseJob(colonist.job);
    if (!Array.isArray(colonist.orderQueue)) colonist.orderQueue = [];
    job.status = "queued";
    job.assignedTo = colonist.id;
    colonist.orderQueue.push(job);
    return true;
  }

  function assignManualJob(colonistId, job, target) {
    if (!enabled || !window.Colonists) return false;
    const colonist = Colonists.getById(colonistId);
    if (!colonist || colonist.health <= 0 || !job || !target) return false;
    if (findWorkPath(colonist, target) === null) return false;
    return enqueueManualJob(colonist,job);
  }

  function designate(type, targetId) {
    if (!window.World || !window.Work) return false;
    const source = type === "harvesting" ? World.getTrees() : type === "mining" ? World.getRocks() : [];
    const target = source.find(item => item.id === targetId && item.alive && !item.reserved);
    if (!target) return false;
    const taskId = type === "harvesting" ? "plants" : "mining";
    if (!Colonists.getAll().some(c => Work.canDo(c, taskId))) return false;
    const reachable = Colonists.getAll().some(c => c.health > 0 && findWorkPath(c, target) !== null);
    if (!reachable) return false;
    const job = createJob({ type, target, skill: taskId, priority: 2, manual: false, designated: true });
    target.reserved = true;
    job.status = "available";
    job.assignedTo = null;
    return true;
  }

  function dispatchDesignatedJobs() {
    if (!window.Work) return;
    const pending = jobs.filter(j => j.designated && j.status === "available").sort((a,b)=>a.createdAt-b.createdAt);
    for (const job of pending) {
      const taskId = job.type === "harvesting" ? "plants" : job.type === "mining" ? "mining" : job.type === "building" ? "construction" : job.type === "hunting" ? "hunting" : null;
      if (!taskId) continue;
      const colonist = Work.chooseColonist(taskId, job.target);
      if (!colonist) continue;
      const path = findWorkPath(colonist, job.target);
      if (path === null) {
        job.status = "cancelled";
        if (job.target) job.target.reserved = false;
        if (job.type === "building" && window.Construction) Construction.setBlueprintReserved(job.blueprintId,false);
        continue;
      }
      job.status="working"; job.assignedTo=colonist.id;
      Colonists.setPath(colonist.id,path);
      Colonists.assignJob(colonist.id,job);
    }

    dispatchMedicalJobs();
    dispatchFarmingJobs();
    dispatchResearchJobs();

    // Les commandes d'atelier en attente sont prises automatiquement selon la priorité Artisanat/Cuisine.
    if (window.Crafting && window.Construction) {
      for (const order of Crafting.getOrders().filter(item => item.status === "waiting")) {
        const recipe = Crafting.getRecipe(order.recipeId);
        if (!recipe || !Crafting.canCraft(recipe.id)) continue;
        const workstation = Construction.getAll().find(building => building.built && building.workstation === recipe.workstation);
        if (!workstation) continue;
        const taskId = recipe.skill === "cooking" ? "cooking" : "crafting";
        const colonist = Work.chooseColonist(taskId,workstation);
        if (colonist && orderCrafting(colonist.id,order.id)) {
          const assigned = jobs.find(job => job.type === "crafting" && job.orderId === order.id);
          if (assigned) assigned.manual = false;
        }
      }
    }

    // Le transport des ressources au sol est distribué selon la priorité Transport.
    if (window.GroundItems && window.Resources) {
      const looseItems = GroundItems.getAll()
        .filter(item => !item.reserved && Resources.exists(item.type))
        .sort((a,b) => Math.hypot(a.x-100,a.y-100)-Math.hypot(b.x-100,b.y-100));
      for (const item of looseItems) {
        const colonist = Work.chooseColonist("hauling",item);
        if (!colonist) break;
        if (!getHaulDestination(colonist,item.type)) continue;
        const path = findWorkPath(colonist,item);
        if (path === null) continue;
        const job = createJob({type:"hauling",target:item,skill:null,priority:2,manual:false,haulStage:"pickup"});
        item.reserved = true;
        job.status = "working";
        job.assignedTo = colonist.id;
        Colonists.setPath(colonist.id,path);
        Colonists.assignJob(colonist.id,job);
      }
    }
  }

  function orderMove(colonistId, x, y) {
    if (!window.Colonists || !window.World) return false;
    const colonist = Colonists.getById(colonistId);
    if (!colonist || colonist.health <= 0 || !World.isWalkable(Math.floor(x), Math.floor(y))) return false;
    const job = createJob({ type: "move", target: { x: Math.floor(x), y: Math.floor(y) }, priority: 4, manual: true });
    return enqueueManualJob(colonist,job);
  }

  function startNextJob(colonist) {
    if (!colonist || colonist.health <= 0 || colonist.job || !Array.isArray(colonist.orderQueue)) return;
    while (colonist.orderQueue.length) {
      const job = colonist.orderQueue.shift();
      if (!job || job.status === "cancelled") continue;
      let path = [];
      if (job.type === "move") {
        path = findPath(colonist.x, colonist.y, job.target.x, job.target.y);
      } else {
        path = findWorkPath(colonist, job.target);
      }
      if (path === null) {
        job.status = "cancelled";
        job.assignedTo = null;
        if (job.target && ["harvesting","mining","hunting","attack","hauling"].includes(job.type)) job.target.reserved = false;
        if (job.type === "building" && window.Construction) Construction.setBlueprintReserved(job.blueprintId,false);
        continue;
      }
      job.status = "working";
      Colonists.setPath(colonist.id, path);
      Colonists.assignJob(colonist.id, job);
      return;
    }
  }

  // --------------------------------------------------
  // ORDRE : COUPER UN ARBRE
  // --------------------------------------------------

  function orderHarvest(colonistId, treeId) {

    if (!window.World || !window.Colonists) {
      return false;
    }

    const colonist = Colonists.getById(colonistId);

    const tree = World.getTrees().find(t =>
      t.id === treeId &&
      t.alive &&
      t.wood > 0
    );

    if (
      !colonist ||
      colonist.health <= 0 ||
      !tree ||
      tree.reserved
    ) {
      return false;
    }

    const path = findWorkPath(colonist, tree);

    if (path === null) {
      return false;
    }

    const job = createJob({
      type: "harvesting",
      target: tree,
      skill: "plants",
      priority: 4,
      manual: true
    });
    tree.reserved = true;
    if (assignManualJob(colonistId, job, tree)) return true;
    tree.reserved = false;
    jobs = jobs.filter(item => item !== job);
    return false;
  }

  // --------------------------------------------------
  // ORDRE : MINER UN ROCHER
  // --------------------------------------------------

  function orderMining(colonistId, rockId) {
    if (!window.World || !window.Colonists) return false;
    const colonist = Colonists.getById(colonistId);
    const rock = World.getRocks().find(r =>
      r.id === rockId && r.alive && (r.stone > 0 || r.ironOre > 0)
    );
    if (!colonist || colonist.health <= 0 || !rock || rock.reserved) return false;
    const path = findWorkPath(colonist, rock);
    if (path === null) return false;
    const job = createJob({
      type: "mining",
      target: rock,
      skill: "mining",
      priority: 4,
      manual: true
    });
    rock.reserved = true;
    if (assignManualJob(colonistId, job, rock)) return true;
    rock.reserved = false;
    jobs = jobs.filter(item => item !== job);
    return false;
  }

  function designateHunt(animalId) {
    if (!window.Animals || !window.Work) return false;
    const animal=Animals.getById(animalId);
    if(!animal||!animal.alive||animal.reserved)return false;
    if(!Colonists.getAll().some(c=>Work.canDo(c,"hunting")&&findWorkPath(c,animal)!==null))return false;
    const job=createJob({type:"hunting",target:animal,skill:"hunting",priority:2,manual:false,designated:true});
    animal.reserved=true; job.status="available"; job.assignedTo=null; return true;
  }

  function orderAttack(colonistId, raiderId) {
    if (!window.Raiders || !window.Colonists) return false;
    const colonist=Colonists.getById(colonistId), target=Raiders.getById(raiderId);
    if(!colonist||colonist.health<=0||!target||!target.alive)return false;
    if(findWorkPath(colonist,target)===null)return false;
    const job=createJob({type:"attack",target,skill:"hunting",priority:4,manual:true});
    target.reserved=true;
    if(assignManualJob(colonistId,job,target))return true;
    target.reserved=false;jobs=jobs.filter(item=>item!==job);return false;
  }

  function updateAttack(job,colonist,dt,speed) {
    const target=job.target;
    if(!target||!target.alive){completeJob(job);return;}
    const distance=Math.hypot(colonist.x-target.x,colonist.y-target.y);
    if(distance>1.45){
      if(job.chaseTimer===undefined||job.chaseTimer<=0){
        const path=findWorkPath(colonist,target);
        if(path===null){releaseJob(job);return;}
        Colonists.setPath(colonist.id,path);Colonists.assignJob(colonist.id,job);job.chaseTimer=0.8;
      }else job.chaseTimer-=dt*speed;
      return;
    }
    job.progress+=dt*speed*(1+getSkill(colonist,"hunting")*0.2);
    if(job.progress>=1.4){
      job.progress=0;
      Raiders.damage(target.id,8+getSkill(colonist,"hunting")*1.8);
      if(!target.alive)completeJob(job);
    }
  }

  function orderHunt(colonistId, animalId) {
    if (!window.Animals || !window.Colonists) return false;
    const colonist = Colonists.getById(colonistId);
    const animal = Animals.getById(animalId);
    if (!colonist || colonist.health <= 0 || !animal || !animal.alive || animal.reserved) return false;
    if (getSkill(colonist, "hunting") <= 0) return false;
    if (findWorkPath(colonist, animal) === null) return false;
    const job = createJob({ type:"hunting", target:animal, skill:"hunting", priority:4, manual:true });
    animal.reserved = true;
    if (assignManualJob(colonistId, job, animal)) return true;
    animal.reserved = false;
    jobs = jobs.filter(item=>item!==job);
    return false;
  }

  function updateHunting(job, colonist, dt, speed) {
    const animal = job.target;
    if (!animal || !animal.alive) {
      if (animal && window.Food) Food.butcher(animal.id);
      completeJob(job);
      return;
    }
    const distance = Math.hypot(colonist.x-animal.x, colonist.y-animal.y);
    if (distance > 1.65) {
      if (job.chaseTimer === undefined || job.chaseTimer <= 0) {
        const path = findWorkPath(colonist, animal);
        if (path === null) { releaseJob(job); return; }
        Colonists.setPath(colonist.id,path);
        Colonists.assignJob(colonist.id,job);
        job.chaseTimer = 0.8;
      } else {
        job.chaseTimer -= dt * speed;
      }
      return;
    }
    job.progress += dt * speed * Math.max(1,getSkill(colonist,"hunting"));
    if (job.progress >= 1.5) {
      job.progress = 0;
      const damage = 8 + getSkill(colonist,"hunting") * 2;
      Animals.damage(animal.id,damage);
      if (animal.alive && animal.aggression > 0) {
        Colonists.takeDamage(colonist.id,Math.min(5,animal.aggression*0.7),"torso");
      }
      if (!animal.alive && window.Food) {
        Food.butcher(animal.id);
        completeJob(job);
      }
    }
  }

  function dispatchFarmingJobs() {
    if(!window.Farming||!window.Work)return;
    for(const plot of Farming.getMaturePlots()){
      if(jobs.some(job=>job.type==="farming"&&job.target&&job.target.id===plot.id&&(job.status==="working"||job.status==="queued")))continue;
      const farmer=Work.chooseColonist("farming",plot);
      if(!farmer)continue;
      const path=findWorkPath(farmer,plot);
      if(path===null)continue;
      const job=createJob({type:"farming",target:plot,skill:"farming",priority:2,manual:false});
      job.status="working";job.assignedTo=farmer.id;
      Colonists.setPath(farmer.id,path);Colonists.assignJob(farmer.id,job);
    }
  }

  function updateFarming(job,farmer,dt,speed) {
    if(!window.Farming||!Farming.isMature(job.target.id)){completeJob(job);return;}
    if(!isNearTarget(farmer,job.target))return;
    job.progress+=dt*speed*Math.max(1,getSkill(farmer,"farming"));
    if(job.progress<2)return;
    const harvested=Farming.harvest(job.target.id);
    if(harvested)completeJob(job);else releaseJob(job);
  }

  function dispatchResearchJobs() {
    if(!window.Research||!window.Construction||!window.Work)return;
    const project=Research.getCurrentProject();
    if(!project||Research.getAssignedTo()!==null)return;
    if(jobs.some(job=>job.type==="research"&&(job.status==="working"||job.status==="queued")))return;
    const bench=Construction.getAll().find(building=>building.built&&building.workstation==="research");
    if(!bench)return;
    const researcher=Work.chooseColonist("research",bench);
    if(!researcher)return;
    const path=findWorkPath(researcher,bench);
    if(path===null)return;
    if(!Research.claim(researcher.id))return;
    const job=createJob({type:"research",target:bench,skill:"research",priority:2,manual:false});
    job.status="working";job.assignedTo=researcher.id;
    Colonists.setPath(researcher.id,path);Colonists.assignJob(researcher.id,job);
  }

  function updateResearch(job,researcher,dt,speed) {
    if(!window.Research||!window.Construction||!Research.getCurrentProject()){completeJob(job);return;}
    const bench=Construction.getById(job.target.id);
    if(!bench||bench.workstation!=="research"){releaseJob(job);return;}
    if(!isNearTarget(researcher,job.target))return;
    const amount=dt*speed*Math.max(1,getSkill(researcher,"research"));
    if(Research.work(researcher.id,amount))completeJob(job);
  }

  function updateMedical(job,doctor,dt,speed) {
    const patient=job.target;
    if(!patient||patient.health>=100&&(!patient.injuries||patient.injuries.length===0)){completeJob(job);return;}
    if(!isNearTarget(doctor,patient))return;
    const skill=Math.max(1,getSkill(doctor,"medicine"));
    const medicalModifier=window.Research?Research.getModifier("medicalEfficiency"):1;
    job.progress+=dt*speed*skill*medicalModifier;
    if(job.progress<4)return;
    job.progress=0;
    const hasMedicine=window.Resources&&Resources.get("medicine")>0;
    if(hasMedicine)Resources.remove("medicine",1);
    Colonists.heal(patient.id,Math.round((hasMedicine?22:7)*medicalModifier));
    if(patient.health>=95&&(!patient.injuries||patient.injuries.length===0))completeJob(job);
  }

  function dispatchMedicalJobs() {
    if(!window.Work||!window.Colonists)return;
    for(const patient of getColonists()){
      if(patient.health>=95&&(!patient.injuries||patient.injuries.length===0))continue;
      if(jobs.some(job=>job.type==="medical"&&job.target&&job.target.id===patient.id&&(job.status==="working"||job.status==="queued")))continue;
      const doctor=Work.chooseColonist("medical",patient,[patient.id]);
      if(!doctor)continue;
      const path=findWorkPath(doctor,patient);
      if(path===null)continue;
      const job=createJob({type:"medical",target:patient,skill:"medicine",priority:1,manual:false});
      job.status="working";job.assignedTo=doctor.id;
      Colonists.setPath(doctor.id,path);Colonists.assignJob(doctor.id,job);
    }
  }

  function getHaulDestination(colonist, resourceType) {
    if (!window.ColonyStorage || !window.Resources || !window.World) return {x:100,y:100};
    const definition = Resources.getDefinition(resourceType);
    const category = definition && definition.category === "food" ? "food"
      : definition && definition.category === "medical" ? "medicine"
      : resourceType === "weapon" ? "weapons"
      : definition && (definition.category === "construction" || definition.category === "material") ? "materials"
      : "materials";
    const zones = ColonyStorage.getAll().filter(zone => zone.enabled && zone.allowed && zone.allowed[category]);
    let best = null, bestDistance = Infinity;
    for (const zone of zones) {
      for (let y=zone.y;y<zone.y+zone.height;y++) for(let x=zone.x;x<zone.x+zone.width;x++) {
        if (!World.isWalkable(x,y)) continue;
        const distance = Math.hypot(colonist.x-(x+0.5),colonist.y-(y+0.5));
        if(distance<bestDistance){bestDistance=distance;best={x,y};}
      }
    }
    return best;
  }

  function orderHaul(colonistId, itemId) {
    if (!window.GroundItems || !window.Resources || !window.Colonists) return false;
    const colonist = Colonists.getById(colonistId);
    const item = GroundItems.getAll().find(entry => entry.id === itemId);
    if (!colonist || colonist.health <= 0 || !item || item.reserved || !Resources.exists(item.type) || !getHaulDestination(colonist,item.type)) return false;
    if (findWorkPath(colonist, item) === null) return false;
    const job = createJob({ type:"hauling", target:item, skill:null, priority:4, manual:true, haulStage:"pickup" });
    item.reserved = true;
    if (assignManualJob(colonistId,job,item)) return true;
    item.reserved = false;
    jobs = jobs.filter(entry=>entry!==job);
    return false;
  }

  function updateHauling(job, colonist, dt, speed) {
    if (!window.Resources || !window.GroundItems) { releaseJob(job); return; }
    if (job.haulStage === "pickup") {
      const item = GroundItems.getAll().find(entry => entry.id === job.target.id);
      if (!item) { releaseJob(job); return; }
      if (!isNearTarget(colonist,item)) return;
      job.haulType = item.type;
      job.haulAmount = item.amount;
      const taken = GroundItems.take(item.id,item.amount);
      if (taken <= 0) { releaseJob(job); return; }
      job.haulAmount = taken;
      job.haulStage = "deliver";
      const destination = getHaulDestination(colonist,job.haulType);
      if (!destination) { GroundItems.add(job.haulType,job.haulAmount,Math.floor(colonist.x),Math.floor(colonist.y)); job.haulAmount=0; releaseJob(job); return; }
      job.target = { x:destination.x, y:destination.y };
      const path = findPath(colonist.x,colonist.y,destination.x,destination.y);
      if (path === null) { GroundItems.add(job.haulType,job.haulAmount,Math.floor(colonist.x),Math.floor(colonist.y)); job.haulAmount=0; releaseJob(job); return; }
      Colonists.setPath(colonist.id,path);
      Colonists.assignJob(colonist.id,job);
      return;
    }
    if (job.haulStage === "deliver" && (!colonist.path || colonist.path.length===0)) {
      const foodTypes = window.Food && Food.definitions && Food.definitions[job.haulType];
      const delivered = foodTypes
        ? Boolean(Food.add(job.haulType,job.haulAmount))
        : Resources.add(job.haulType,job.haulAmount);
      if (delivered) {
        job.haulAmount=0;
        completeJob(job);
      } else {
        GroundItems.add(job.haulType,job.haulAmount,Math.floor(colonist.x),Math.floor(colonist.y));
        job.haulAmount=0;
        completeJob(job);
      }
    }
  }

  function orderBuild(colonistId, blueprintId) {
    if (!window.Construction || !window.Colonists) return false;
    const colonist = Colonists.getById(colonistId);
    const blueprint = Construction.getBlueprintById(blueprintId);
    if (!colonist || colonist.health <= 0 || !blueprint || blueprint.reserved || getSkill(colonist,"construction") <= 0) return false;
    if (findWorkPath(colonist,blueprint) === null) return false;
    Construction.setBlueprintReserved(blueprintId,true);
    const job = createJob({type:"building",target:blueprint,blueprintId,skill:"construction",priority:4,manual:true});
    if (assignManualJob(colonistId,job,blueprint)) return true;
    Construction.removeBlueprint(blueprintId);
    jobs=jobs.filter(item=>item!==job);
    return false;
  }

  function designateBuild(blueprintId) {
    if (!window.Construction || !window.Work) return false;
    const blueprint=Construction.getBlueprintById(blueprintId);
    if(!blueprint || blueprint.reserved || !Colonists.getAll().some(c=>Work.canDo(c,"construction")))return false;
    Construction.setBlueprintReserved(blueprintId,true);
    const job=createJob({type:"building",target:blueprint,blueprintId,skill:"construction",priority:2,manual:false,designated:true});
    job.status="available"; job.assignedTo=null;
    return true;
  }

  function updateBuilding(job,colonist,dt,speed) {
    const blueprint=Construction.getBlueprintById(job.blueprintId);
    if(!blueprint){completeJob(job);return;}
    if(!isNearTarget(colonist,blueprint))return;
    if(!Resources.canAfford(blueprint.cost))return;
    const constructionModifier = window.Research ? Research.getModifier("constructionSpeed") : 1;
    job.progress += dt*speed*Math.max(1,getSkill(colonist,"construction"))*constructionModifier;
    if(job.progress >= (blueprint.workRequired||4)) {
      const building=Construction.completeBlueprint(job.blueprintId);
      if(building) completeJob(job);
      else releaseJob(job);
    }
  }

  // --------------------------------------------------
  // ORDRE : FABRIQUER
  // --------------------------------------------------

  function orderCrafting(colonistId, orderId) {

    if (
      !window.Crafting ||
      !window.Construction
    ) {
      return false;
    }

    const colonist = Colonists.getById(colonistId);
    const order = Crafting.getOrder(orderId);

    if (
      !colonist ||
      colonist.health <= 0 ||
      !order ||
      order.status === "completed" ||
      order.status === "cancelled"
    ) {
      return false;
    }

    const recipe = Crafting.getRecipe(order.recipeId);

    if (!recipe) return false;

    const workstation = Construction.getAll().find(building =>
      building.built &&
      building.workstation === recipe.workstation
    );

    if (!workstation) return false;

    const skillName = recipe.skill || "crafting";

    if (getSkill(colonist, skillName) <= 0) {
      return false;
    }

    const path = findWorkPath(colonist, workstation);

    if (path === null) return false;

    if (!Crafting.claimOrder(orderId, colonistId)) return false;

    const job = createJob({
      type: "crafting",
      orderId,
      recipeId: order.recipeId,
      target: workstation,
      skill: skillName,
      priority: 4,
      workRequired: recipe.work,
      manual: true
    });

    if (assignManualJob(colonist.id, job, workstation)) return true;
    Crafting.releaseOrder(orderId, colonistId);
    jobs = jobs.filter(item => item !== job);
    return false;
  }

  // --------------------------------------------------
  // TERMINER UNE TÂCHE
  // --------------------------------------------------

  function completeJob(job) {

    if (!job) return false;

    const colonist = getColonists().find(c =>
      c.id === job.assignedTo
    );

    if (colonist && colonist.job === job) {

      colonist.job = null;
      colonist.path = [];
      colonist.state = "idle";
      colonist.workProgress = 0;
    }

    if (
      (job.type === "harvesting" || job.type === "mining" || job.type === "hunting" || job.type === "attack" || job.type === "hauling") &&
      job.target
    ) {
      job.target.reserved = false;
    }
    if (job.type === "research" && window.Research) Research.release(job.assignedTo);

    job.status = "completed";
    job.assignedTo = null;

    return true;
  }

  // --------------------------------------------------
  // TRAVAIL : RÉCOLTE
  // --------------------------------------------------

  function updateHarvesting(job, colonist, dt, speed) {

    const tree = job.target;

    if (
      !tree ||
      !tree.alive ||
      tree.wood <= 0
    ) {
      completeJob(job);
      return;
    }

    if (!isNearTarget(colonist, tree)) return;

    const skill = Math.max(
      1,
      getSkill(colonist, "plants")
    );

    job.progress += dt * speed * skill;

    colonist.workAnimation =
      (colonist.workAnimation || 0) + dt * speed * 4;

    if (job.progress >= 3) {

      const amount = Math.min(5, tree.wood);

      if (window.GroundItems) {
        GroundItems.add("wood", amount, tree.x, tree.y);
      } else if (window.Resources) {
        Resources.add("wood", amount);
      }

      tree.wood -= amount;
      job.progress = 0;

      if (tree.wood <= 0) {

        World.removeTree(tree.id);
        completeJob(job);
      }
    }
  }

  // --------------------------------------------------
  // TRAVAIL : EXTRACTION DE PIERRE ET DE MINERAI
  // --------------------------------------------------

  function updateMining(job, colonist, dt, speed) {
    const rock = job.target;
    if (!rock || !rock.alive || (rock.stone <= 0 && rock.ironOre <= 0)) {
      if (rock && rock.alive) World.removeRock(rock.id);
      completeJob(job);
      return;
    }
    if (!isNearTarget(colonist, rock)) return;
    const skill = Math.max(1, getSkill(colonist, "mining"));
    job.progress += dt * speed * skill;
    colonist.workAnimation = (colonist.workAnimation || 0) + dt * speed * 5;
    if (job.progress < 3.5) return;
    job.progress = 0;
    if (rock.kind === "iron" && rock.ironOre > 0) {
      const yieldModifier = window.Research ? Research.getModifier("miningYield") : 1;
      const amount = Math.min(rock.ironOre, Math.max(1, Math.floor(3 * yieldModifier)));
      if (window.GroundItems) GroundItems.add("ironOre", amount, rock.x, rock.y);
      else if (window.Resources) Resources.add("iron_ore", amount);
      rock.ironOre -= amount;
    } else {
      const yieldModifier = window.Research ? Research.getModifier("miningYield") : 1;
      const amount = Math.min(rock.stone, Math.max(1, Math.floor(4 * yieldModifier)));
      if (window.GroundItems) GroundItems.add("stone", amount, rock.x, rock.y);
      else if (window.Resources) Resources.add("stone", amount);
      rock.stone -= amount;
    }
    if (rock.stone <= 0 && rock.ironOre <= 0) {
      World.removeRock(rock.id);
      completeJob(job);
    }
  }

  // --------------------------------------------------
  // TRAVAIL : FABRICATION
  // --------------------------------------------------

  function updateCrafting(job, colonist, dt, speed) {

    if (
      !window.Crafting ||
      !window.Construction
    ) {
      releaseJob(job);
      return;
    }

    const workstation = Construction.getById(
      job.target.id
    );

    if (!workstation) {
      releaseJob(job);
      return;
    }

    if (!isNearTarget(colonist, job.target)) return;

    const order = Crafting.getOrder(job.orderId);

    if (!order) {
      completeJob(job);
      return;
    }

    const skill = Math.max(
      1,
      getSkill(colonist, job.skill || "crafting")
    );

    const workAmount = dt * speed * skill;

    colonist.workAnimation =
      (colonist.workAnimation || 0) + dt * speed * 4;

    const result = Crafting.workOnOrder(
      job.orderId,
      workAmount,
      colonist.id
    );

    const updatedOrder = Crafting.getOrder(job.orderId);

    if (
      !updatedOrder ||
      updatedOrder.status === "completed"
    ) {
      completeJob(job);
      return;
    }

    if (result === false) {
      releaseJob(job);
    }
  }

  // --------------------------------------------------
  // ANNULER UNE TÂCHE
  // --------------------------------------------------

  function cancelJob(jobOrId) {

    const job = typeof jobOrId === "object"
      ? jobOrId
      : getJobById(jobOrId);

    if (!job) return false;

    const colonistId = job.assignedTo;

    if (
      job.type === "crafting" &&
      window.Crafting
    ) {
      Crafting.cancelOrder(job.orderId);
    }

    if (
      (job.type === "harvesting" || job.type === "mining" || job.type === "hunting" || job.type === "attack" || job.type === "hauling") &&
      job.target
    ) {
      job.target.reserved = false;
    }
    if (job.type === "building" && window.Construction) Construction.setBlueprintReserved(job.blueprintId,false);
    if (job.type === "research" && window.Research) Research.release(colonistId);

    const colonist = getColonists().find(c =>
      c.id === colonistId
    );

    if (job.type === "hauling" && job.haulAmount > 0 && window.GroundItems) {
      const dropX = colonist ? Math.floor(colonist.x) : 100;
      const dropY = colonist ? Math.floor(colonist.y) : 100;
      GroundItems.add(job.haulType, job.haulAmount, dropX, dropY);
      job.haulAmount = 0;
    }

    if (colonist && Array.isArray(colonist.orderQueue)) {
      colonist.orderQueue = colonist.orderQueue.filter(item => item !== job);
    }

    if (colonist && colonist.job === job) {

      colonist.job = null;
      colonist.path = [];
      colonist.state = "idle";
      colonist.workProgress = 0;
    }

    job.status = "cancelled";
    job.assignedTo = null;

    return true;
  }

  // --------------------------------------------------
  // ATTRIBUTION AUTONOME DES TÂCHES
  // --------------------------------------------------

  function getAvailableAmount(resource, groundType) {
    let amount = window.Resources ? Resources.get(resource) : 0;

    if (window.GroundItems) {
      for (const item of GroundItems.getAll()) {
        if (item.type === groundType) amount += item.amount || 0;
      }
    }

    return amount;
  }

  function dispatchAutonomousJobs(colonists) {
    if (!enabled || !window.World || !window.Colonists) return;

    const idleColonists = colonists.filter(colonist =>
      colonist.health > 0 &&
      !colonist.job &&
      (!colonist.path || colonist.path.length === 0)
    );

    for (const colonist of idleColonists) {
      const candidates = [];

      for (const [type, config] of Object.entries(AUTONOMOUS_TARGETS)) {
        if (priorities[type] <= 0) continue;
        if (getSkill(colonist, WORK_SKILLS[type] || (type === "mining" ? "mining" : "plants")) <= 0) continue;
        if (getAvailableAmount(config.resource, config.groundType) >= config.target) continue;

        const targets = type === "harvesting"
          ? World.getTrees().filter(target => target.alive && target.wood > 0 && !target.reserved)
          : World.getRocks().filter(target => target.alive && target.stone > 0 && !target.reserved && target.kind !== "iron");

        for (const target of targets) {
          candidates.push({
            type,
            target,
            score: distance(colonist, target) - priorities[type] * 2
          });
        }
      }

      candidates.sort((a, b) => a.score - b.score);

      // Limite les recherches A* par colon et par cycle.
      for (const candidate of candidates.slice(0, 8)) {
        const path = findWorkPath(colonist, candidate.target);
        if (path === null) continue;

        const job = createJob({
          type: candidate.type,
          target: candidate.target,
          skill: candidate.type === "harvesting" ? "plants" : "mining",
          priority: priorities[candidate.type],
          manual: false
        });

        candidate.target.reserved = true;
        job.status = "working";
        job.assignedTo = colonist.id;
        Colonists.setPath(colonist.id, path);
        Colonists.assignJob(colonist.id, job);
        break;
      }
    }
    // Le transport est un travail prioritaire : les ressources au sol rejoignent le stock central.
    if (window.GroundItems && window.Resources) {
      const looseItems = GroundItems.getAll()
        .filter(item => !item.reserved && Resources.exists(item.type))
        .sort((a,b) => Math.hypot(a.x-100,a.y-100)-Math.hypot(b.x-100,b.y-100));
      for (const item of looseItems) {
        const colonist = Work.chooseColonist("hauling", item);
        if (!colonist) break;
        const path = findWorkPath(colonist,item);
        if (path === null) continue;
        const job = createJob({type:"hauling",target:item,skill:null,priority:2,manual:false,haulStage:"pickup"});
        item.reserved=true;
        job.status="working"; job.assignedTo=colonist.id;
        Colonists.setPath(colonist.id,path);
        Colonists.assignJob(colonist.id,job);
      }
    }
  }

  // --------------------------------------------------
  // MISE À JOUR
  // --------------------------------------------------

  function update(dt, speed = 1) {

    if (!enabled) return;

    const delta = Math.max(
      0,
      Math.min(Number(dt) || 0, 0.05)
    );

    const gameSpeed = Math.max(
      0,
      Number(speed) || 0
    );

    const colonists = getColonists();

    dispatchDesignatedJobs();

    // Les ordres manuels sont exécutés séquentiellement, dans l'ordre donné.
    for (const colonist of colonists) startNextJob(colonist);

    for (const job of jobs) {

      if (
        job.status !== "working" ||
        !job.assignedTo
      ) {
        continue;
      }

      const colonist = colonists.find(c =>
        c.id === job.assignedTo
      );

      if (!colonist) {
        releaseJob(job);
        continue;
      }

      if (colonist.path && colonist.path.length > 0) {
        continue;
      }

      if (job.type === "move") {
        if (!colonist.path || colonist.path.length === 0) completeJob(job);
      }

      if (job.type === "harvesting") {

        updateHarvesting(
          job,
          colonist,
          delta,
          gameSpeed
        );
      }

      if (job.type === "mining") {
        updateMining(job, colonist, delta, gameSpeed);
      }

      if (job.type === "hunting") {
        updateHunting(job, colonist, delta, gameSpeed);
      }

      if (job.type === "attack") {
        updateAttack(job, colonist, delta, gameSpeed);
      }

      if (job.type === "medical") {
        updateMedical(job, colonist, delta, gameSpeed);
      }

      if (job.type === "research") {
        updateResearch(job, colonist, delta, gameSpeed);
      }

      if (job.type === "farming") {
        updateFarming(job, colonist, delta, gameSpeed);
      }

      if (job.type === "hauling") {
        updateHauling(job, colonist, delta, gameSpeed);
      }

      if (job.type === "building") {
        updateBuilding(job, colonist, delta, gameSpeed);
      }

      if (job.type === "crafting") {

        updateCrafting(
          job,
          colonist,
          delta,
          gameSpeed
        );
      }
    }

    for (const colonist of colonists) startNextJob(colonist);

    jobs = jobs.filter(job =>
      job.status !== "completed" &&
      job.status !== "cancelled"
    );
  }

  // --------------------------------------------------
  // PRIORITÉS
  // --------------------------------------------------

  function setPriority(type, value) {

    if (!(type in priorities)) return false;

    const priority = Number(value);

    if (!Number.isFinite(priority)) return false;

    priorities[type] = Math.max(
      1,
      Math.min(4, Math.floor(priority))
    );

    return true;
  }

  function getPriorities() {
    return { ...priorities };
  }

  // --------------------------------------------------
  // STATISTIQUES
  // --------------------------------------------------

  function getAll() {
    return jobs;
  }

  function getStatistics() {

    return {
      total: jobs.length,

      available: jobs.filter(job =>
        job.status === "available"
      ).length,

      working: jobs.filter(job =>
        job.status === "working"
      ).length,
      queued: jobs.filter(job =>
        job.status === "queued"
      ).length
    };
  }

  // --------------------------------------------------
  // ACTIVATION
  // --------------------------------------------------

  function setEnabled(value) {
    enabled = Boolean(value);
  }

  // --------------------------------------------------
  // RÉINITIALISATION
  // --------------------------------------------------

  function reset() {

    jobs = [];
    nextJobId = 1;
    enabled = true;

    priorities.harvesting = 3;
    priorities.mining = 2;
    priorities.crafting = 3;
    dispatchTimer = 0;
    for (const colonist of getColonists()) colonist.orderQueue = [];
  }

  function describeManualOrder(colonistId,job) {
    const data={colonistId,type:job.type};
    if(job.type==="move"){data.x=job.target.x;data.y=job.target.y;}
    else if(job.type==="harvesting"||job.type==="mining"||job.type==="hunting"||job.type==="attack"){data.targetId=job.target&&job.target.id;}
    else if(job.type==="hauling"){
      if(job.haulStage==="deliver"){data.type="hauling-carried";data.haulType=job.haulType;data.haulAmount=job.haulAmount;}
      else data.targetId=job.target&&job.target.id;
    }
    else if(job.type==="building")data.blueprintId=job.blueprintId;
    else if(job.type==="crafting")data.orderId=job.orderId;
    return data;
  }

  function getState() {
    const manualOrders=[];
    for(const colonist of getColonists()){
      if(colonist.job&&(colonist.job.manual||(colonist.job.type==="hauling"&&colonist.job.haulStage==="deliver")))manualOrders.push(describeManualOrder(colonist.id,colonist.job));
      for(const queued of (colonist.orderQueue||[]))if(queued.manual)manualOrders.push(describeManualOrder(colonist.id,queued));
    }
    const designations=jobs.filter(job=>job.designated&&job.status!=="cancelled").map(job=>({
      type:job.type,targetId:job.target&&job.target.id,blueprintId:job.blueprintId
    }));
    return {manualOrders,designations};
  }

  function restoreState(state) {
    if(!state||!Array.isArray(state.manualOrders)||!Array.isArray(state.designations))return false;
    jobs=[];nextJobId=1;
    for(const colonist of getColonists()){colonist.job=null;colonist.path=[];colonist.orderQueue=[];if(colonist.health>0)colonist.state="idle";}
    for(const order of state.manualOrders){
      const colonist=Colonists.getById(order.colonistId);
      if(!colonist||colonist.health<=0)continue;
      if(order.type==="move")orderMove(colonist.id,order.x,order.y);
      else if(order.type==="harvesting")orderHarvest(colonist.id,order.targetId);
      else if(order.type==="mining")orderMining(colonist.id,order.targetId);
      else if(order.type==="hunting")orderHunt(colonist.id,order.targetId);
      else if(order.type==="attack")orderAttack(colonist.id,order.targetId);
      else if(order.type==="hauling")orderHaul(colonist.id,order.targetId);
      else if(order.type==="hauling-carried"&&window.GroundItems){
        const made=GroundItems.add(order.haulType,order.haulAmount,Math.floor(colonist.x),Math.floor(colonist.y));
        if(made.length)orderHaul(colonist.id,made[0].id);
      }
      else if(order.type==="building")orderBuild(colonist.id,order.blueprintId);
      else if(order.type==="crafting")orderCrafting(colonist.id,order.orderId);
    }
    for(const designation of state.designations){
      if(designation.type==="harvesting"||designation.type==="mining")designate(designation.type,designation.targetId);
      else if(designation.type==="hunting")designateHunt(designation.targetId);
      else if(designation.type==="building")designateBuild(designation.blueprintId);
    }
    return true;
  }

  // --------------------------------------------------
  // API PUBLIQUE
  // --------------------------------------------------

  return {

    update,

    getAll,
    getJobById,
    getStatistics,
    getState,
    restoreState,

    setPriority,
    getPriorities,
    setEnabled,

    orderHarvest,
    orderMining,
    orderHunt,
    orderAttack,
    designateHunt,
    orderHaul,
    orderBuild,
    designateBuild,
    orderMove,
    designate,
    orderCrafting,

    releaseJob,
    cancelJob,
    completeJob,

    reset
  };

})();
