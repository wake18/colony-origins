
"use strict";

window.Animals = (() => {

  let animals = [];
  let nextId = 1;

  const species = {
    deer: {
      name: "Cerf",
      health: 100,
      speed: 2.8,
      meat: 18,
      leather: 5,
      fur: 0,
      aggression: 0,
      fleeDistance: 9
    },

    boar: {
      name: "Sanglier",
      health: 140,
      speed: 2,
      meat: 25,
      leather: 3,
      fur: 0,
      aggression: 3,
      fleeDistance: 5
    },

    rabbit: {
      name: "Lapin",
      health: 35,
      speed: 3.5,
      meat: 5,
      leather: 0,
      fur: 2,
      aggression: 0,
      fleeDistance: 12
    },

    fox: {
      name: "Renard",
      health: 65,
      speed: 3.2,
      meat: 8,
      leather: 1,
      fur: 3,
      aggression: 1,
      fleeDistance: 8
    }
  };

  function create(type, x, y) {
    const data = species[type];

    if (!data) return null;

    return {
      id: nextId++,
      species: type,
      name: data.name,

      x: Number(x),
      y: Number(y),

      health: data.health,
      maxHealth: data.health,

      hunger: 100,
      age: 1,

      state: "wandering",

      targetX: Number(x),
      targetY: Number(y),
      direction8: 4,

      moveTimer: 0,
      fleeTimer: 0,

      alive: true,
      reserved: false,
      harvested: false,

      meat: data.meat,
      leather: data.leather,
      fur: data.fur,

      speed: data.speed,
      aggression: data.aggression,
      fleeDistance: data.fleeDistance
    };
  }

  function initialize() {
    animals = [];
    nextId = 1;

    const counts = {
      deer: 35,
      boar: 20,
      rabbit: 55,
      fox: 15
    };

    for (const type in counts) {
      for (let i = 0; i < counts[type]; i++) {
        spawnRandom(type);
      }
    }

    return getAll();
  }

  function spawnRandom(type) {
    if (!window.World) return null;

    for (let attempt = 0; attempt < 100; attempt++) {
      const x = Math.floor(Math.random() * World.SIZE);
      const y = Math.floor(Math.random() * World.SIZE);

      if (!World.isWalkable(x, y)) continue;

      const animal = create(
        type,
        x + 0.5,
        y + 0.5
      );

      if (!animal) return null;

      animals.push(animal);
      return animal;
    }

    return null;
  }

  function add(type, x, y) {
    if (!window.World) return null;

    if (
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      !World.isWalkable(Math.floor(x), Math.floor(y))
    ) {
      return null;
    }

    const animal = create(type, x, y);

    if (!animal) return null;

    animals.push(animal);
    return animal;
  }

  function getAll() {
    return animals.filter(a => a.alive);
  }

  function getState() { return { animals: JSON.parse(JSON.stringify(animals)), nextId }; }
  function restore(state) {
    if (!state || !Array.isArray(state.animals)) return false;
    animals=state.animals.map(a=>({...a,reserved:false})); nextId=Number(state.nextId)||animals.reduce((m,a)=>Math.max(m,a.id||0),0)+1; return true;
  }

  function getById(id) {
    return animals.find(a => a.id === id) || null;
  }

  function getSpecies() {
    return Object.keys(species);
  }

  function getSpeciesInfo(type) {
    return species[type] ? { ...species[type] } : null;
  }

  function setTarget(animal, x, y) {
    if (!animal || !animal.alive || !window.World) {
      return false;
    }

    if (
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      !World.isWalkable(Math.floor(x), Math.floor(y))
    ) {
      return false;
    }

    animal.targetX = Math.floor(x) + 0.5;
    animal.targetY = Math.floor(y) + 0.5;

    animal.moveTimer = 0;

    return true;
  }

  function flee(animal, threatX, threatY) {
    if (!animal || !animal.alive || !window.World) {
      return false;
    }

    const dx = animal.x - threatX;
    const dy = animal.y - threatY;

    const length = Math.hypot(dx, dy) || 1;
    const distance = animal.fleeDistance;

    const targetX = animal.x + dx / length * distance;
    const targetY = animal.y + dy / length * distance;

    const x = Math.max(
      0,
      Math.min(World.SIZE - 1, Math.floor(targetX))
    );

    const y = Math.max(
      0,
      Math.min(World.SIZE - 1, Math.floor(targetY))
    );

    if (!World.isWalkable(x, y)) {
      return false;
    }

    animal.targetX = x + 0.5;
    animal.targetY = y + 0.5;
    animal.state = "fleeing";
    animal.fleeTimer = 4;
    animal.moveTimer = 0;

    return true;
  }

  function checkThreats(animal) {
    if (
      !window.Colonists ||
      typeof Colonists.getAll !== "function"
    ) {
      return;
    }

    // Les animaux non agressifs fuient les colonistes proches.
    if (animal.aggression > 0) return;

    const colonists = Colonists.getAll();

    for (const colonist of colonists) {
      if (!colonist || colonist.health <= 0) continue;

      const distance = Math.hypot(
        animal.x - colonist.x,
        animal.y - colonist.y
      );

      if (distance <= animal.fleeDistance) {
        flee(animal, colonist.x, colonist.y);
        return;
      }
    }
  }

  function chooseDestination(animal) {
    if (!window.World) return;

    const angle = Math.random() * Math.PI * 2;
    const distance = 2 + Math.random() * 5;

    const x = Math.max(
      0,
      Math.min(
        World.SIZE - 1,
        Math.floor(animal.x + Math.cos(angle) * distance)
      )
    );

    const y = Math.max(
      0,
      Math.min(
        World.SIZE - 1,
        Math.floor(animal.y + Math.sin(angle) * distance)
      )
    );

    if (World.isWalkable(x, y)) {
      animal.targetX = x + 0.5;
      animal.targetY = y + 0.5;
    }
  }

  function update(dt, speed = 1) {
    if (!window.World) return;

    const delta = Math.min(Math.max(dt, 0), 0.05) *
      Math.max(0, speed);

    for (const animal of animals) {
      if (!animal.alive) continue;

      animal.age += delta / 86400;

      animal.hunger = Math.max(
        0,
        animal.hunger - delta * 0.02
      );

      if (animal.fleeTimer > 0) {
        animal.fleeTimer -= delta;

        if (animal.fleeTimer <= 0) {
          animal.fleeTimer = 0;
          animal.state = "wandering";
        }
      }

      checkThreats(animal);

      animal.moveTimer -= delta;

      if (animal.moveTimer <= 0) {
        if (animal.state !== "fleeing") {
          chooseDestination(animal);
        }

        animal.moveTimer = 2 + Math.random() * 5;
      }

      const dx = animal.targetX - animal.x;
      const dy = animal.targetY - animal.y;
      if (Math.abs(dx) + Math.abs(dy) > 0.0001) {
        const angle = Math.atan2(dx, -dy);
        animal.direction8 = ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8;
      }

      const distance = Math.hypot(dx, dy);

      if (distance <= 0.05) continue;

      const movement = animal.speed * delta;

      let nextX;
      let nextY;

      if (distance <= movement) {
        nextX = animal.targetX;
        nextY = animal.targetY;
      } else {
        nextX = animal.x + dx / distance * movement;
        nextY = animal.y + dy / distance * movement;
      }

      // Empêche les animaux de traverser les obstacles.
      if (
        !World.isWalkable(
          Math.floor(nextX),
          Math.floor(nextY)
        )
      ) {
        animal.targetX = animal.x;
        animal.targetY = animal.y;
        animal.moveTimer = 0;
        continue;
      }

      animal.x = nextX;
      animal.y = nextY;
    }
  }

  function damage(id, amount) {
    const animal = getById(id);

    if (
      !animal ||
      !animal.alive ||
      !Number.isFinite(amount) ||
      amount <= 0
    ) {
      return false;
    }

    animal.health = Math.max(
      0,
      animal.health - amount
    );

    if (animal.health <= 0) {
      animal.alive = false;
      animal.state = "dead";
      animal.reserved = false;
      animal.fleeTimer = 0;
    } else {
      animal.state = "fleeing";
      animal.fleeTimer = 4;
    }

    return true;
  }

  function harvest(id) {
    const animal = getById(id);

    if (
      !animal ||
      animal.alive ||
      animal.harvested
    ) {
      return null;
    }

    // Empêche de récupérer plusieurs fois les mêmes ressources.
    animal.harvested = true;

    return {
      rawMeat: animal.meat,
      leather: animal.leather,
      fur: animal.fur
    };
  }

  function getStatistics() {
    const result = {};

    for (const type in species) {
      result[type] = animals.filter(
        a => a.alive && a.species === type
      ).length;
    }

    return result;
  }

  function reset() {
    animals = [];
    nextId = 1;
  }

  return {
    initialize,
    create,
    add,
    spawnRandom,
    getAll,
    getState,
    restore,
    getById,
    getSpecies,
    getSpeciesInfo,
    setTarget,
    flee,
    update,
    damage,
    harvest,
    getStatistics,
    reset
  };

})();
