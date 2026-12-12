
"use strict";

window.Game = (() => {

  let canvas = null;
  let running = false;
  let paused = false;
  let lastFrame = 0;
  let animationId = null;
  let gameSpeed = 1;
  let gameTime = 0;

  const MAX_DELTA = 0.05;
  const TILE_SIZE = 40;

  function resize() {
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));

    const ctx = canvas.getContext("2d");

    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  function checkModules() {
    const required = [
      "World",
      "Camera",
      "Colonists",
      "Resources",
      "GroundItems",
      "Animals",
      "Raiders",
      "Work",
      "Social",
      "Research",
      "Jobs",
      "Construction",
      "Farming",
      "Crafting",
      "Renderer"
    ];

    for (const name of required) {
      if (!window[name]) {
        console.error("Module manquant : " + name);
        return false;
      }
    }

    return true;
  }

  function resetInterfaceState() {
    if (window.ColonyUI) {
      Object.assign(ColonyUI, {
        commandMode: null,
        panelDismissed: false,
        craftingOpen: false,
        workOpen: false,
        constructionOpen: false,
        buildType: null,
        storageType: null,
        storageOpen: false,
        colonistsOpen: false,
        wildlifeOpen: false,
        researchOpen: false
      });
    }
    for (const id of ["colonistPanel","craftingPanel","workPanel","constructionPanel","storagePanel","colonistsRosterPanel","wildlifePanel","researchPanel"]) {
      const element = document.getElementById(id);
      if (element) element.classList.remove("visible");
    }
  }

  function resetSystems() {
    if (window.Resources) Resources.reset();
    if (window.GroundItems) GroundItems.reset();
    if (window.ColonyStorage) ColonyStorage.reset();
    if (window.Construction) Construction.reset();
    if (window.Crafting) Crafting.reset();
    if (window.Food) Food.reset();
    if (window.Jobs) Jobs.reset();
    if (window.Research) Research.reset();
  }

  function showMessage(message) {
    const element = document.getElementById("commandMessage");

    if (element) {
      element.textContent = message;
    }
  }

  function notifySelection(colonist) {
    window.dispatchEvent(new CustomEvent("colonistselected", {
      detail: {
        colonistId: colonist.id
      }
    }));
  }

  function notifyDeselection() {
    window.dispatchEvent(new CustomEvent("colonistdeselected"));
  }

  // ORDRE DE COUPE DU BOIS

  function handleHarvest(colonist, tileX, tileY) {

    const x = Math.floor(tileX);
    const y = Math.floor(tileY);

    const tree = World.getTrees().find(t =>
      t.x === x &&
      t.y === y &&
      t.alive &&
      t.wood > 0
    );

    if (!tree) {
      showMessage("Aucun arbre à cet endroit.");
      return false;
    }

    const success = Jobs.orderHarvest(
      colonist.id,
      tree.id
    );

    if (success) {

      showMessage(
        "Ordre de coupe ajouté à la file de " + colonist.name + "."
      );

      if (window.ColonyUI) {
        window.ColonyUI.commandMode = null;
      }

      return true;

    }

    showMessage(
      "Impossible de couper cet arbre. Vérifie son accessibilité."
    );

    return false;
  }

  // ORDRE DE MINAGE
  function handleMining(colonist, tileX, tileY) {
    const x = Math.floor(tileX), y = Math.floor(tileY);
    const rock = World.getRocks().find(r =>
      r.x === x && r.y === y && r.alive &&
      (r.stone > 0 || r.ironOre > 0)
    );
    if (!rock) {
      showMessage("Aucun rocher ou minerai à miner ici.");
      return false;
    }
    const success = Jobs.orderMining(colonist.id, rock.id);
    if (success) {
      showMessage("Ordre de minage ajouté à la file de " + colonist.name + ".");
      if (window.ColonyUI) window.ColonyUI.commandMode = null;
      return true;
    }
    showMessage("Impossible d'atteindre ce rocher.");
    return false;
  }

  // TOUCHERS SUR LA CARTE


  function findWalkPath(startX, startY, goalX, goalY) {
    const sx = Math.floor(startX), sy = Math.floor(startY);
    const gx = Math.floor(goalX), gy = Math.floor(goalY);
    if (!World.isWalkable(gx, gy)) return null;
    const key = (x, y) => x + "," + y;
    const queue = [[sx, sy]];
    const came = new Map();
    const seen = new Set([key(sx, sy)]);
    const dirs = [[1,0],[-1,0],[0,1],[0,-1]];
    let found = false, head = 0, visited = 0;
    while (head < queue.length && visited < 12000) {
      const [x,y] = queue[head++]; visited++;
      if (x === gx && y === gy) { found = true; break; }
      for (const [dx,dy] of dirs) {
        const nx=x+dx, ny=y+dy, k=key(nx,ny);
        if (seen.has(k) || !World.isWalkable(nx,ny)) continue;
        seen.add(k); came.set(k,key(x,y)); queue.push([nx,ny]);
      }
    }
    if (!found) return null;
    const path=[];
    let cursor=key(gx,gy), start=key(sx,sy);
    while (cursor !== start) {
      const [x,y]=cursor.split(",").map(Number);
      path.push({x:x+0.5,y:y+0.5});
      cursor=came.get(cursor);
      if (!cursor) return null;
    }
    path.reverse();
    return path;
  }

  function setupSelection() {

    if (
      !window.Camera ||
      typeof Camera.onTap !== "function" ||
      typeof Camera.screenToWorld !== "function"
    ) {
      console.error("Caméra : fonctions de sélection absentes.");
      return;
    }

    Camera.onTap((screenX, screenY) => {

      const worldPosition = Camera.screenToWorld(
        screenX,
        screenY
      );

      if (!worldPosition) return;

      const tileX = worldPosition.x / TILE_SIZE;
      const tileY = worldPosition.y / TILE_SIZE;

      // 1. Chercher un coloniste

      const selectedColonist = Colonists.selectAt(
        tileX,
        tileY
      );

      if (selectedColonist) {
        notifySelection(selectedColonist);
        return;
      }

      // 2. Récupérer l'ordre actif

      const commandMode = window.ColonyUI
        ? window.ColonyUI.commandMode
        : null;

      const colonist = Colonists.getSelected();

      // Déplacement manuel libre vers la case touchée.
      if (commandMode === "move") {
        if (!colonist) {
          showMessage("Sélectionne un coloniste avant de choisir sa destination.");
          return;
        }
        const success = Jobs.orderMove(colonist.id, tileX, tileY);
        if (!success) {
          showMessage("Destination inaccessible : choisis une case libre.");
          return;
        }
        window.ColonyUI.commandMode = null;
        showMessage("Destination ajoutée à la file de " + colonist.name + ".");
        window.dispatchEvent(new CustomEvent("colonistordergiven"));
        return;
      }

      if (commandMode === "haul") {
        if (!colonist) { showMessage("Sélectionne un coloniste avant de transporter."); return; }
        const items = window.GroundItems ? GroundItems.getAt(Math.floor(tileX),Math.floor(tileY)) : [];
        const item = items.find(entry => !entry.reserved && window.Resources && Resources.exists(entry.type));
        if (!item) { showMessage("Aucune ressource transportable sur cette case."); return; }
        const ok = Jobs.orderHaul(colonist.id,item.id);
        showMessage(ok ? "Transport ajouté à la file de " + colonist.name + "." : "Impossible d'atteindre ou de transporter cette ressource.");
        if (ok) window.dispatchEvent(new CustomEvent("colonistordergiven"));
        return;
      }

      if (commandMode === "attack") {
        if (!colonist) { showMessage("Sélectionne un coloniste avant de combattre."); return; }
        const enemy = window.Raiders && Raiders.getAll().find(r => Math.floor(r.x) === Math.floor(tileX) && Math.floor(r.y) === Math.floor(tileY));
        if (!enemy) { showMessage("Aucun pillard vivant sur cette case."); return; }
        const ok = Jobs.orderAttack(colonist.id,enemy.id);
        showMessage(ok ? "Ordre d'attaque ajouté à la file de " + colonist.name + "." : "Impossible d'atteindre ce pillard.");
        if(ok)window.dispatchEvent(new CustomEvent("colonistordergiven"));
        return;
      }

      if (commandMode === "hunt") {
        if (!colonist) { showMessage("Sélectionne un coloniste avant de chasser."); return; }
        const animal = Animals.getAll().find(a => Math.floor(a.x) === Math.floor(tileX) && Math.floor(a.y) === Math.floor(tileY));
        if (!animal) { showMessage("Aucun animal vivant sur cette case."); return; }
        const ok = Jobs.orderHunt(colonist.id, animal.id);
        showMessage(ok ? "Ordre de chasse ajouté à la file de " + colonist.name + "." : "Impossible d'atteindre cet animal ou compétence de chasse insuffisante.");
        if (ok) window.dispatchEvent(new CustomEvent("colonistordergiven"));
        return;
      }

      if (commandMode === "designateHunt") {
        const animal = Animals.getAll().find(a => Math.floor(a.x) === Math.floor(tileX) && Math.floor(a.y) === Math.floor(tileY));
        if (!animal) { if(document.getElementById("workMessage"))document.getElementById("workMessage").textContent="Aucun animal vivant sur cette case."; return; }
        const ok = Jobs.designateHunt(animal.id);
        if(document.getElementById("workMessage"))document.getElementById("workMessage").textContent = ok ? "Animal désigné pour la chasse." : "Aucun chasseur disponible ou animal déjà réservé.";
        return;
      }

      if (commandMode === "placeStorageZone") {
        const type = window.ColonyUI && ColonyUI.storageType || "stockpile";
        const zone = ColonyStorage.createZone(type,Math.floor(tileX),Math.floor(tileY),4,4);
        if (!zone) {
          if(document.getElementById("storageMessage"))document.getElementById("storageMessage").textContent="Zone invalide ou chevauchant une zone existante.";
          return;
        }
        if(document.getElementById("storageMessage"))document.getElementById("storageMessage").textContent="Zone de stockage créée : "+zone.name+". Les transporteurs l'utiliseront selon les catégories autorisées.";
        window.ColonyUI.commandMode=null;
        window.ColonyUI.storageType=null;
        return;
      }

      if (commandMode === "placeBlueprint") {
        const type = window.ColonyUI && ColonyUI.buildType;
        const blueprint = type ? Construction.plan(type,Math.floor(tileX),Math.floor(tileY)) : null;
        if (!blueprint) {
          if (document.getElementById("constructionMessage")) document.getElementById("constructionMessage").textContent = "Emplacement invalide ou déjà occupé.";
          return;
        }
        let ok = false;
        if (colonist) ok = Jobs.orderBuild(colonist.id,blueprint.id);
        else ok = Jobs.designateBuild(blueprint.id);
        if (!ok) {
          Construction.removeBlueprint(blueprint.id);
          if (document.getElementById("constructionMessage")) document.getElementById("constructionMessage").textContent = "Aucun colon qualifié ou emplacement inaccessible.";
          return;
        }
        if (document.getElementById("constructionMessage")) document.getElementById("constructionMessage").textContent = "Plan de " + blueprint.name + " posé. Il sera construit quand les matériaux seront disponibles.";
        window.ColonyUI.commandMode = null;
        window.ColonyUI.buildType = null;
        if (colonist) window.dispatchEvent(new CustomEvent("colonistordergiven"));
        return;
      }

      if (commandMode === "designateTrees" || commandMode === "designateRocks") {
        const type = commandMode === "designateTrees" ? "harvesting" : "mining";
        const target = type === "harvesting"
          ? World.getTrees().find(t => t.x === Math.floor(tileX) && t.y === Math.floor(tileY) && t.alive && t.wood > 0)
          : World.getRocks().find(r => r.x === Math.floor(tileX) && r.y === Math.floor(tileY) && r.alive && (r.stone > 0 || r.ironOre > 0));
        if (!target) {
          if (window.ColonyUI && document.getElementById("workMessage")) document.getElementById("workMessage").textContent = "Aucune ressource valide sur cette case.";
          return;
        }
        const ok = Jobs.designate(type, target.id);
        if (window.ColonyUI && document.getElementById("workMessage")) {
          document.getElementById("workMessage").textContent = ok
            ? "Désignation ajoutée. Les colons la prendront selon leurs priorités."
            : "Impossible de désigner cette ressource (déjà réservée, inaccessible ou aucun colon qualifié).";
        }
        return;
      }

      // 3. Traiter l'ordre de coupe

      if (commandMode === "harvest") {

        if (!colonist) {
          showMessage("Sélectionne un coloniste.");
          return;
        }

        const success = handleHarvest(
          colonist,
          tileX,
          tileY
        );

        if (success) {
          window.dispatchEvent(
            new CustomEvent("colonistordergiven")
          );
        }

        return;
      }

      if (commandMode === "mine") {
        if (!colonist) {
          showMessage("Sélectionne un coloniste.");
          return;
        }
        const success = handleMining(colonist, tileX, tileY);
        if (success) window.dispatchEvent(new CustomEvent("colonistordergiven"));
        return;
      }

      // 4. Terrain touché sans ordre : désélection

      if (!commandMode) {
        Colonists.deselect();
        notifyDeselection();
        return;
      }

      showMessage("Cet ordre n'est pas encore disponible.");
    });
  }

  // INITIALISATION

  function initialize(config = {}) {

    stop();
    resetInterfaceState();

    canvas = document.getElementById("world");

    if (!canvas || !checkModules()) {
      return false;
    }

    try {

      World.generate();

      resetSystems();
      if (window.GroundItems) GroundItems.seedStartingSupplies();
      if (window.ColonyStorage) ColonyStorage.createZone("stockpile",97,97,8,8);

      // Récupération des choix de races
      // Accepte un tableau ou un objet contenant colonists.

      let colonistConfig = [];

      if (Array.isArray(config)) {
        colonistConfig = config;

      } else if (
        config &&
        Array.isArray(config.colonists)
      ) {
        colonistConfig = config.colonists;
      }

      // Création des trois fondateurs avec leurs races choisies.

      Colonists.initialize(colonistConfig);
      if (window.Work) Work.initialize();

      Animals.initialize();
      if (window.Raiders) Raiders.initialize();
      if (window.Social) Social.initialize();

      Camera.init(canvas);
      Renderer.init(canvas, Camera);

      setupSelection();

      resize();

      window.removeEventListener("resize", resize);
      window.addEventListener("resize", resize);

      gameTime = 0;
      updateClockUI();
      gameSpeed = 1;
      lastFrame = 0;
      paused = false;
      running = true;

      animationId = requestAnimationFrame(loop);

      console.log("Colony Origins : moteur initialisé.");

      return true;

    } catch (error) {

      running = false;

      console.error(
        "Erreur d'initialisation :",
        error
      );

      return false;
    }
  }

  function updateClockUI() {
    const day = Math.floor(gameTime / 60) + 1;
    const seasons = [
      { name:"Printemps", icon:"🌱", temperature:16 },
      { name:"Été", icon:"☀️", temperature:27 },
      { name:"Automne", icon:"🍂", temperature:11 },
      { name:"Hiver", icon:"❄️", temperature:-3 }
    ];
    const season = seasons[Math.floor((day-1)/15)%4];
    const dayElement = document.getElementById("dayInfo");
    const seasonElement = document.getElementById("seasonInfo");
    if (dayElement) dayElement.textContent = "Jour " + day;
    if (seasonElement) seasonElement.textContent = season.icon + " " + season.name;
    if (window.Food) Food.setAmbientTemperature(season.temperature);
  }

  // BOUCLE PRINCIPALE

  function loop(timestamp) {

    if (!running) return;

    if (!lastFrame) {
      lastFrame = timestamp;
    }

    const realDelta = Math.min(
      (timestamp - lastFrame) / 1000,
      MAX_DELTA
    );

    lastFrame = timestamp;

    if (!paused) {

      gameTime += realDelta * gameSpeed;
      updateClockUI();

      Colonists.update(realDelta, gameSpeed);
      Animals.update(realDelta, gameSpeed);
      Jobs.update(realDelta, gameSpeed);
      if (window.Raiders) Raiders.update(realDelta, gameSpeed, gameTime);
      if (window.Social) Social.update(realDelta, gameSpeed);

      if (window.Food) {
        Food.update(realDelta, gameSpeed);
      }
      if (window.Farming) Farming.update(realDelta, gameSpeed);
    }

    Renderer.draw();

    animationId = requestAnimationFrame(loop);
  }

  // ARRÊTER LE COLONISTE SÉLECTIONNÉ

  function stopSelectedColonist() {

    const colonist = Colonists.getSelected();

    if (!colonist) {
      showMessage("Aucun coloniste sélectionné.");
      return false;
    }

    if (Array.isArray(colonist.orderQueue)) {
      for (const queuedJob of [...colonist.orderQueue]) {
        Jobs.cancelJob(queuedJob.id);
      }
      colonist.orderQueue = [];
    }

    Colonists.clearJob(colonist.id);

    if (window.ColonyUI) {
      window.ColonyUI.commandMode = null;
    }

    showMessage(colonist.name + " s'arrête.");

    return true;
  }

  // PAUSE

  function togglePause() {
    paused = !paused;
    lastFrame = 0;
    return paused;
  }

  function pause() {
    paused = true;
    lastFrame = 0;
  }

  function resume() {
    paused = false;
    lastFrame = 0;
  }

  // VITESSE

  function setSpeed(value) {

    const speed = Number(value);

    if (!Number.isFinite(speed)) {
      return gameSpeed;
    }

    gameSpeed = Math.max(
      0.25,
      Math.min(3, speed)
    );

    return gameSpeed;
  }

  function stop() {

    running = false;

    if (animationId !== null) {
      cancelAnimationFrame(animationId);
      animationId = null;
    }

    window.removeEventListener("resize", resize);
  }

  const SAVE_KEY = "colony-origins-v1-save";

  function hasSave() {
    try { return Boolean(window.localStorage && localStorage.getItem(SAVE_KEY)); }
    catch (error) { return false; }
  }

  function save() {
    try {
      if (!window.localStorage) return false;
      const state = {
        version: 1,
        gameTime,
        gameSpeed,
        world: World.getState(),
        colonists: Colonists.getState(),
        resources: Resources.getAll(),
        animals: Animals.getState(),
        raiders: Raiders.getState(),
        construction: Construction.getState(),
        storage: ColonyStorage.getState(),
        groundItems: GroundItems.getState(),
        food: Food.getState(),
        crafting: Crafting.getState(),
        research: Research.getState(),
        jobs: Jobs.getState()
      };
      localStorage.setItem(SAVE_KEY,JSON.stringify(state));
      return true;
    } catch (error) {
      console.error("Sauvegarde impossible :",error);
      return false;
    }
  }

  function load() {
    let state;
    try {
      if (!window.localStorage) return false;
      const raw=localStorage.getItem(SAVE_KEY);
      if(!raw)return false;
      state=JSON.parse(raw);
      if(!state||state.version!==1)return false;
    } catch(error) {
      console.error("Lecture de sauvegarde impossible :",error);
      return false;
    }

    if(!initialize())return false;
    if(!World.restore(state.world))return false;
    if(!Resources.restore(state.resources))return false;
    if(!Construction.restore(state.construction))return false;
    if(!ColonyStorage.restore(state.storage))return false;
    if(!GroundItems.restore(state.groundItems))return false;
    if(!Colonists.restore(state.colonists))return false;
    if(!Animals.restore(state.animals))return false;
    if(!Raiders.restore(state.raiders))return false;
    if(!Food.restore(state.food))return false;
    if(!Crafting.restore(state.crafting))return false;
    if(state.research && !Research.restore(state.research))return false;
    if(window.Work)Work.initialize();
    if(window.Social)Social.initialize();
    Jobs.reset();
    if(state.jobs)Jobs.restoreState(state.jobs);
    gameTime=Math.max(0,Number(state.gameTime)||0);
    gameSpeed=Math.max(0.25,Math.min(3,Number(state.gameSpeed)||1));
    updateClockUI();
    lastFrame=0;
    Renderer.init(canvas,Camera);
    return true;
  }

  function clearSave() {
    try { if(window.localStorage)localStorage.removeItem(SAVE_KEY); return true; }
    catch(error) { return false; }
  }

  return {
    initialize,
    save,
    load,
    hasSave,
    clearSave,
    pause,
    resume,
    togglePause,
    setSpeed,
    getSpeed: () => gameSpeed,
    getTime: () => gameTime,
    isPaused: () => paused,
    isRunning: () => running,
    stopSelectedColonist,
    stop
  };

})();
