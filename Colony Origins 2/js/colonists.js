
"use strict";

window.Colonists = (() => {

  let colonists = [];
  let selectedId = null;
  let nextId = 1;

  const RACES = {
    human: {
      name: "Humain",
      emoji: "🧑",
      description: "Polyvalent et équilibré.",
      color: "#d8aa85",
      clothes: "#477bb5",
      modifiers: {}
    },

    sylvan: {
      name: "Sylvain",
      emoji: "🧝",
      description: "Proche de la nature, excellent botaniste.",
      color: "#a9c98b",
      clothes: "#477d55",
      modifiers: {
        construction: -1,
        hunting: 1,
        farming: 2,
        plants: 2,
        mining: -1
      }
    },

    rocky: {
      name: "Rocheux",
      emoji: "🪨",
      description: "Solide et puissant, expert en extraction.",
      color: "#a5a39a",
      clothes: "#777b82",
      modifiers: {
        construction: 2,
        hunting: -1,
        farming: -1,
        crafting: 1,
        plants: -1,
        mining: 3
      }
    },

    insectoid: {
      name: "Insectoïde",
      emoji: "🪲",
      description: "Vif et observateur, doté de sens aiguisés.",
      color: "#9ebc78",
      clothes: "#536d48",
      modifiers: {
        construction: -1,
        hunting: 2,
        cooking: -1,
        crafting: 1,
        mining: 1
      }
    }
  };

  function applyRaceSkills(baseSkills, raceId) {
    const race = RACES[raceId] || RACES.human;
    const result = {};

    for (const key of Object.keys(baseSkills)) {
      result[key] = Math.max(
        0,
        Math.min(
          10,
          (Number(baseSkills[key]) || 0) +
          (race.modifiers[key] || 0)
        )
      );
    }

    return result;
  }

  // =========================================
  // CRÉATION D'UN COLONISTE
  // =========================================

  function create(
    name,
    x,
    y,
    appearance = {},
    skills = {},
    raceId = "human"
  ) {

    const race = RACES[raceId] ? raceId : "human";

    return {
      id: nextId++,

      name: name || "Coloniste",
      race,

      x: Number(x) || 0,
      y: Number(y) || 0,

      appearance: {
        clothes: appearance.clothes || RACES[race].clothes,
        skin: appearance.skin || RACES[race].color,
        hair: appearance.hair || "#49372e",
        hairstyle: appearance.hairstyle || "short",
        beard: appearance.beard || "none",
        pants: appearance.pants || "#393d42",
        shoes: appearance.shoes || "#59402f",
        race: appearance.race || race,
        ears: appearance.ears || "human",
        eyeColor: appearance.eyeColor || "#29231e"
      },

      skills: {
        construction: Number(skills.construction) || 0,
        hunting: Number(skills.hunting) || 0,
        cooking: Number(skills.cooking) || 0,
        farming: Number(skills.farming) || 0,
        crafting: Number(skills.crafting) || 0,
        plants: Number(skills.plants) || 0,
        mining: Number(skills.mining) || 0
      },

      needs: {
        hunger: 100,
        rest: 100,
        recreation: 100,
        social: 100,
        mood: 100
      },

      relationships: {},
      socialCooldown: 0,
      lastSocialInteraction: null,

      workPriorities: {
        construction: (Number(skills.construction) || 0) > 0 ? 3 : 0,
        hunting: (Number(skills.hunting) || 0) > 0 ? 3 : 0,
        hauling: 3,
        mining: (Number(skills.mining) || 0) > 0 ? 3 : 0,
        plants: (Number(skills.plants) || 0) > 0 ? 3 : 0,
        crafting: (Number(skills.crafting) || 0) > 0 ? 3 : 0,
        cooking: (Number(skills.cooking) || 0) > 0 ? 3 : 0
      },

      // Les besoins évoluent avec le temps de jeu.
      needUpdateTimer: 0,

      health: 100,

      state: "idle",
      job: null,
      orderQueue: [],
      path: [],

      workProgress: 0,
      facing: 1,
      // 0 = gauche, 1 = dos, 2 = face, 3 = droite.
      direction: 2,
      lastDirection: 2,
      direction8: 4,

      walkAnimation: 0,
      workAnimation: 0
    };
  }

  // =========================================
  // COLONISTES DE DÉPART
  // =========================================

  function initialize(config = []) {

    colonists = [];
    selectedId = null;
    nextId = 1;

    const starters = [
      {
        name: "Alex",
        x: 99.5,
        y: 99.5,
        appearance: {
          clothes: "#477bb5",
          skin: "#d8aa85",
          hair: "#49372e",
          hairstyle: "short",
          beard: "short",
          pants: "#343c49",
          shoes: "#59402f"
        },
        skills: {
          construction: 3,
          hunting: 5,
          cooking: 2,
          farming: 2,
          crafting: 3,
          plants: 4,
          mining: 2
        }
      },

      {
        name: "Morgan",
        x: 100.5,
        y: 99.5,
        appearance: {
          clothes: "#ad624a",
          skin: "#e1b58d",
          hair: "#68472f",
          hairstyle: "long",
          beard: "none",
          pants: "#494044",
          shoes: "#654a36"
        },
        skills: {
          construction: 2,
          hunting: 3,
          cooking: 5,
          farming: 3,
          crafting: 4,
          plants: 2,
          mining: 3
        }
      },

      {
        name: "Sam",
        x: 99.5,
        y: 100.5,
        appearance: {
          clothes: "#77934e",
          skin: "#bd8965",
          hair: "#292521",
          hairstyle: "messy",
          beard: "full",
          pants: "#343b31",
          shoes: "#493c2e"
        },
        skills: {
          construction: 5,
          hunting: 2,
          cooking: 3,
          farming: 5,
          crafting: 2,
          plants: 4,
          mining: 4
        }
      }
    ];

    starters.forEach((base, index) => {

      const choice = Array.isArray(config)
        ? (config[index] || {})
        : {};

      const raceId = RACES[choice.race]
        ? choice.race
        : "human";

      const appearance = { ...base.appearance };

      const raceLooks = {

        human: {
          skin: base.appearance.skin,
          clothes: base.appearance.clothes,
          hair: base.appearance.hair,
          hairstyle: base.appearance.hairstyle,
          beard: base.appearance.beard,
          ears: "human",
          eyeColor: "#29231e"
        },

        sylvan: {
          skin: "#a9c98b",
          clothes: "#477d55",
          hair: "#4b7546",
          hairstyle: "long",
          beard: "none",
          ears: "pointed",
          eyeColor: "#b8e889"
        },

        rocky: {
          skin: "#969d98",
          clothes: "#777b82",
          hair: "#424b48",
          hairstyle: "short",
          beard: "full",
          ears: "rocky",
          eyeColor: "#d8e0d8"
        },

        insectoid: {
          skin: "#a9b96d",
          clothes: "#536d48",
          hair: "#37412d",
          hairstyle: "none",
          beard: "none",
          ears: "none",
          eyeColor: "#ffb347"
        }
      };

      Object.assign(
        appearance,
        raceLooks[raceId] || raceLooks.human
      );

      appearance.race = raceId;

      colonists.push(
        create(
          choice.name || base.name,
          base.x,
          base.y,
          appearance,
          applyRaceSkills(base.skills, raceId),
          raceId
        )
      );
    });

    return colonists;
  }

  function getRaces() {
    return Object.entries(RACES).map(([id, race]) => ({
      id,
      ...race,
      modifiers: { ...race.modifiers }
    }));
  }

  // =========================================
  // RÉCUPÉRATION
  // =========================================

  function getAll() {
    return colonists;
  }

  function getState() {
    return { colonists: colonists.map(c => ({ ...c, job:null, orderQueue:[], path:[] })), selectedId, nextId };
  }

  function restore(state) {
    if (!state || !Array.isArray(state.colonists)) return false;
    colonists=state.colonists.map(c=>({ ...c, job:null, orderQueue:[], path:[], state:c.health<=0?"downed":"idle" }));
    nextId=Number(state.nextId)||colonists.reduce((m,c)=>Math.max(m,c.id||0),0)+1;
    selectedId=colonists.some(c=>c.id===state.selectedId)?state.selectedId:null;
    return true;
  }

  function getById(id) {
    return colonists.find(c => c.id === id) || null;
  }

  function getSelected() {
    return getById(selectedId);
  }

  // =========================================
  // SÉLECTION
  // =========================================

  function select(id) {

    const colonist = getById(id);

    if (!colonist) return false;

    selectedId = id;

    return true;
  }

  function selectAt(x, y, radius = 0.65) {

    let nearest = null;
    let nearestDistance = Infinity;

    for (const colonist of colonists) {

      const d = Math.hypot(
        colonist.x - x,
        colonist.y - y
      );

      if (d <= radius && d < nearestDistance) {
        nearest = colonist;
        nearestDistance = d;
      }
    }

    if (!nearest) return null;

    selectedId = nearest.id;

    return nearest;
  }

  function deselect() {
    selectedId = null;
    return true;
  }

  // =========================================
  // DÉPLACEMENTS
  // =========================================

  function setPath(id, path) {

    const colonist = getById(id);

    if (!colonist || !Array.isArray(path)) {
      return false;
    }

    colonist.path = path.map(point => ({
      x: Number(point.x),
      y: Number(point.y)
    })).filter(point =>
      Number.isFinite(point.x) &&
      Number.isFinite(point.y)
    );

    colonist.state =
      colonist.path.length > 0 ? "moving" : "idle";

    colonist.job = null;
    colonist.workProgress = 0;

    return true;
  }

  // =========================================
  // ORDRES DE TRAVAIL
  // =========================================

  function assignJob(id, job) {

    const colonist = getById(id);

    if (!colonist || !job) return false;

    colonist.job = job;
    colonist.workProgress = 0;

    colonist.state =
      colonist.path.length > 0 ? "moving" : "working";

    return true;
  }

  function clearJob(id) {

    const colonist = getById(id);

    if (!colonist) return false;

    const job = colonist.job;

    if (
      job &&
      window.Jobs &&
      typeof Jobs.cancelJob === "function"
    ) {
      Jobs.cancelJob(job);
    }

    colonist.job = null;
    colonist.path = [];
    colonist.workProgress = 0;
    colonist.state = "idle";

    return true;
  }

  // =========================================
  // BESOINS : FAIM, REPOS ET HUMEUR
  // =========================================

  function tryAutoEat(colonist) {
    if (
      colonist.needs.hunger > 35 ||
      !window.Food ||
      typeof Food.consume !== "function"
    ) {
      return false;
    }

    // Les repas préparés sont privilégiés, puis les aliments simples.
    const preferredFoods = ["meals", "cookedMeat", "vegetables", "berries"];
    for (const food of preferredFoods) {
      if (Food.getAvailable(food) > 0 && Food.consume(food, 1)) {
        colonist.needs.hunger = Math.min(100, colonist.needs.hunger + (
          food === "meals" ? 48 : food === "cookedMeat" ? 38 : 25
        ));
        return true;
      }
    }

    return false;
  }

  function updateNeeds(colonist, delta) {
    if (!colonist.needs || colonist.health <= 0 || delta <= 0) return;

    const active = colonist.state === "moving" || colonist.state === "working";

    // La faim augmente continuellement, même pendant le repos.
    colonist.needs.hunger = Math.max(
      0,
      colonist.needs.hunger - delta * 0.8
    );

    // Le repos n'est récupéré que pendant le sommeil ; l'inactivité ne remplace pas une nuit.
    if (colonist.state === "sleeping") {
      colonist.needs.rest = Math.min(100, colonist.needs.rest + delta * 2.5);
      colonist.needs.recreation = Math.min(100, colonist.needs.recreation + delta * 0.5);
      if (colonist.needs.rest >= 96) colonist.state = "idle";
    } else {
      colonist.needs.rest = Math.max(0, colonist.needs.rest - delta * (active ? 1.5 : 0.3));
      colonist.needs.recreation = Math.max(0, colonist.needs.recreation - delta * (active ? 0.3 : 0.1));
      if (colonist.needs.rest <= 8 && colonist.job && colonist.job.manual === false && window.Jobs) {
        Jobs.releaseJob(colonist.job);
      }
      if (
        colonist.needs.rest <= 8 &&
        !colonist.job &&
        (!colonist.path || colonist.path.length === 0) &&
        (!Array.isArray(colonist.orderQueue) || colonist.orderQueue.length === 0)
      ) colonist.state = "sleeping";
    }

    colonist.needs.social = Math.max(0,colonist.needs.social - delta * 0.02);

    // Manger automatiquement dès que la faim devient préoccupante.
    tryAutoEat(colonist);

    // La faim et la fatigue pèsent sur l'humeur.
    const hungerPenalty = Math.max(0, 55 - colonist.needs.hunger) * 0.9;
    const restPenalty = Math.max(0, 45 - colonist.needs.rest) * 0.75;
    const recreationPenalty = Math.max(0, 35 - colonist.needs.recreation) * 0.25;
    const socialPenalty = Math.max(0, 40 - colonist.needs.social) * 0.3;
    const relationValues = Object.values(colonist.relationships || {});
    const averageRelation = relationValues.length ? relationValues.reduce((sum,value)=>sum+(Number(value)||0),0)/relationValues.length : 0;
    const relationPenalty = Math.max(0,-averageRelation) * 0.15;
    const healthPenalty = Math.max(0, 70 - colonist.health) * 0.35;

    colonist.needs.mood = Math.max(
      0,
      Math.min(100, 100 - hungerPenalty - restPenalty - recreationPenalty - socialPenalty - relationPenalty - healthPenalty)
    );

    // La famine finit par affecter la santé.
    if (colonist.needs.hunger <= 0) {
      colonist.health = Math.max(0, colonist.health - delta * 0.08);
    }

    // L'épuisement extrême ralentit la récupération et dégrade la santé.
    if (colonist.needs.rest <= 0) {
      colonist.health = Math.max(0, colonist.health - delta * 0.025);
    }
  }

  function updateSocialInteractions(delta) {
    if (delta <= 0) return;
    for (const colonist of colonists) {
      colonist.socialCooldown = Math.max(0, (colonist.socialCooldown || 0) - delta);
      if (
        colonist.health <= 0 ||
        colonist.state === "sleeping" ||
        colonist.state === "downed" ||
        colonist.job ||
        (colonist.path && colonist.path.length) ||
        (Array.isArray(colonist.orderQueue) && colonist.orderQueue.length) ||
        colonist.socialCooldown > 0 ||
        colonist.needs.social > 70
      ) continue;

      const partner = colonists
        .filter(other =>
          other !== colonist &&
          other.health > 0 &&
          other.state !== "sleeping" &&
          other.state !== "downed" &&
          !other.job &&
          (!other.path || other.path.length === 0) &&
          (!Array.isArray(other.orderQueue) || other.orderQueue.length === 0) &&
          (other.socialCooldown || 0) <= 0 &&
          Math.hypot(other.x-colonist.x,other.y-colonist.y) <= 4.5
        )
        .sort((a,b) =>
          Math.hypot(a.x-colonist.x,a.y-colonist.y) -
          Math.hypot(b.x-colonist.x,b.y-colonist.y)
        )[0];

      if (!partner) continue;

      const previous = Number(colonist.relationships[partner.id]) || 0;
      const positive = Math.random() < 0.85;
      const next = Math.max(-100, Math.min(100, previous + (positive ? 2 : -1)));
      colonist.relationships[partner.id] = next;
      partner.relationships[colonist.id] = next;
      colonist.needs.social = Math.min(100, colonist.needs.social + 22);
      partner.needs.social = Math.min(100, partner.needs.social + 16);
      colonist.needs.recreation = Math.min(100, colonist.needs.recreation + 5);
      partner.needs.recreation = Math.min(100, partner.needs.recreation + 4);
      colonist.socialCooldown = 24;
      partner.socialCooldown = 24;
      colonist.lastSocialInteraction = partner.id;
      partner.lastSocialInteraction = colonist.id;
    }
  }

  // =========================================
  // MISE À JOUR
  // =========================================

  function update(dt, speed = 1) {

    const delta = Math.max(
      0,
      Math.min(Number(dt) || 0, 0.05) *
      Math.max(0, Number(speed) || 0)
    );

    for (const colonist of colonists) {

      updateNeeds(colonist, delta);

      if (colonist.health <= 0) {
        if (colonist.job && window.Jobs) Jobs.releaseJob(colonist.job);
        if (Array.isArray(colonist.orderQueue) && window.Jobs) {
          for (const queued of [...colonist.orderQueue]) Jobs.cancelJob(queued);
        }
        colonist.orderQueue = [];
        colonist.job = null;
        colonist.state = "downed";
        colonist.path = [];
        continue;
      }

      // Déplacement
      if (colonist.path.length > 0) {

        colonist.state = "moving";

        const target = colonist.path[0];

        if (
          window.World &&
          !World.isWalkable(
            Math.floor(target.x),
            Math.floor(target.y)
          )
        ) {

          if (colonist.job && window.Jobs) {
            Jobs.releaseJob(colonist.job);
          } else {
            colonist.job = null;
          }

          colonist.path = [];
          colonist.workProgress = 0;
          colonist.state = "idle";

          continue;
        }

        const dx = target.x - colonist.x;
        const dy = target.y - colonist.y;

        const distance = Math.hypot(dx, dy);
        const movement = 2.4 * delta;

        // Orientation 8 directions : N, NE, E, SE, S, SW, W, NW.
        if (Math.abs(dx) + Math.abs(dy) > 0.0001) {
          const angle = Math.atan2(dx, -dy);
          colonist.direction8 = ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8;
        }

        // Oriente le sprite selon le déplacement réel sur les deux axes.
        // L'orientation reste mémorisée lorsque le colon est immobile.
        if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 0.0001) {
          colonist.direction = dx < 0 ? 0 : 3;
          colonist.facing = dx > 0 ? 1 : -1;
        } else if (Math.abs(dy) > 0.0001) {
          colonist.direction = dy < 0 ? 1 : 2;
        }
        colonist.lastDirection = colonist.direction;

        if (distance <= movement || distance < 0.001) {

          colonist.x = target.x;
          colonist.y = target.y;

          colonist.path.shift();

        } else {

          colonist.x += dx / distance * movement;
          colonist.y += dy / distance * movement;
        }

        colonist.walkAnimation += delta * 9;

        if (colonist.path.length === 0) {
          colonist.state = colonist.job
            ? "working"
            : "idle";
        }

        continue;
      }

      // Travail manuel uniquement
      if (colonist.job) {

        colonist.state = "working";
        colonist.workAnimation += delta * 4;

      } else if (colonist.state !== "sleeping") {

        colonist.state = "idle";
      }
    }

    updateSocialInteractions(delta);
  }

  // =========================================
  // STATISTIQUES
  // =========================================

  function getStatistics() {

    return {
      total: colonists.length,

      idle: colonists.filter(
        c => c.state === "idle"
      ).length,

      moving: colonists.filter(
        c => c.state === "moving"
      ).length,

      working: colonists.filter(
        c => c.state === "working"
      ).length
    };
  }

  // =========================================
  // AJOUT DE COLONISTE
  // =========================================

  function addColonist(
    name,
    x,
    y,
    appearance = {},
    skills = {}
  ) {

    if (
      !Number.isFinite(Number(x)) ||
      !Number.isFinite(Number(y))
    ) {
      return null;
    }

    if (
      window.World &&
      !World.isWalkable(
        Math.floor(Number(x)),
        Math.floor(Number(y))
      )
    ) {
      return null;
    }

    const colonist = create(
      name,
      x,
      y,
      appearance,
      skills
    );

    colonists.push(colonist);

    return colonist;
  }

  // =========================================
  // API PUBLIQUE
  // =========================================

  return {
    initialize,
    create,
    getRaces,

    getAll,
    getState,
    restore,
    getById,
    getSelected,

    select,
    selectAt,
    deselect,

    setPath,
    assignJob,
    clearJob,

    update,
    getStatistics,

    addColonist
  };

})();
