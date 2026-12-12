
"use strict";

window.Construction = (() => {

  let buildings = [];
  let blueprints = [];
  let nextId = 1;
  let nextBlueprintId = 1;

  // DÉFINITIONS DES BÂTIMENTS

  const definitions = {

    wall: {
      name: "Mur en bois",
      category: "structure",
      cost: { wood: 5 },
      blocksMovement: true,
      workstation: null
    },

    stoneWall: {
      name: "Mur en pierre",
      category: "structure",
      cost: { stoneBlocks: 4 },
      blocksMovement: true,
      workstation: null
    },

    door: {
      name: "Porte en bois",
      category: "structure",
      cost: { wood: 6 },
      blocksMovement: false,
      workstation: null
    },

    floor: {
      name: "Sol en bois",
      category: "floor",
      cost: { wood: 2 },
      blocksMovement: false,
      workstation: null
    },

    farmPlot: {
      name: "Champ cultivable",
      category: "farming",
      cost: { wood: 4 },
      blocksMovement: false,
      workstation: null
    },

    researchBench: {
      name: "Table de recherche",
      category: "production",
      cost: { wood: 30, stone: 15 },
      blocksMovement: false,
      workstation: "research"
    },

    bed: {
      name: "Lit",
      category: "furniture",
      cost: { wood: 12, cloth: 2 },
      blocksMovement: false,
      workstation: null
    },

    storage: {
      name: "Stockage",
      category: "storage",
      cost: { wood: 8 },
      blocksMovement: false,
      workstation: null
    },

    campfire: {
      name: "Feu de camp",
      category: "production",
      cost: { wood: 10, stone: 5 },
      blocksMovement: false,
      workstation: "stove"
    },

    stove: {
      name: "Cuisinière",
      category: "production",
      cost: { wood: 15, stone: 10 },
      blocksMovement: false,
      workstation: "stove"
    },

    sawmill: {
      name: "Scierie",
      category: "production",
      cost: { wood: 20, stone: 5 },
      blocksMovement: false,
      workstation: "sawmill"
    },

    stonecutter: {
      name: "Tailleur de pierre",
      category: "production",
      cost: { wood: 10, stone: 15 },
      blocksMovement: false,
      workstation: "stonecutter"
    },

    loom: {
      name: "Métier à tisser",
      category: "production",
      cost: { wood: 15, plantFiber: 5 },
      blocksMovement: false,
      workstation: "loom"
    },

    tannery: {
      name: "Tannerie",
      category: "production",
      cost: { wood: 15, stone: 5 },
      blocksMovement: false,
      workstation: "tannery"
    },

    refrigerator: {
      name: "Réfrigérateur",
      category: "storage",
      cost: { planks: 10, stone: 5 },
      blocksMovement: false,
      workstation: null,
      powered: true,
      temperature: 4
    },

    freezer: {
      name: "Congélateur",
      category: "storage",
      cost: { planks: 15, stone: 8 },
      blocksMovement: false,
      workstation: null,
      powered: true,
      temperature: -18
    }

  };

  // OBTENIR LES DÉFINITIONS

  function getDefinitions() {

    return Object.entries(definitions).map(
      ([id, definition]) => ({
        id,
        ...definition,
        cost: { ...definition.cost }
      })
    );

  }

  function getDefinition(type) {

    const definition = definitions[type];

    if (!definition) return null;

    return {
      ...definition,
      cost: { ...definition.cost }
    };

  }

  // OBTENIR LES BÂTIMENTS

  function getAll() {

    return buildings.map(building => ({
      ...building
    }));

  }

  function getById(id) {

    const building = buildings.find(
      building => building.id === id
    );

    return building
      ? { ...building }
      : null;

  }

  function getAt(x, y) {

    x = Math.floor(Number(x));
    y = Math.floor(Number(y));

    return buildings.find(building =>
      building.x === x &&
      building.y === y
    ) || null;

  }

  // VÉRIFIER SI UN EMPLACEMENT EST LIBRE

  function canPlace(type, x, y) {

    const definition = definitions[type];

    if (
      !definition ||
      !window.World ||
      !window.Resources
    ) {
      return false;
    }

    x = Number(x);
    y = Number(y);

    if (
      !Number.isFinite(x) ||
      !Number.isFinite(y)
    ) {
      return false;
    }

    x = Math.floor(x);
    y = Math.floor(y);

    if (
      x < 0 ||
      y < 0 ||
      x >= World.SIZE ||
      y >= World.SIZE
    ) {
      return false;
    }

    // Vérifier le terrain
    if (!World.isWalkable(x, y)) {
      return false;
    }

    // Vérifier qu'aucun bâtiment n'occupe la case
    if (getAt(x, y)) {
      return false;
    }

    // Vérifier les ressources disponibles
    if (!Resources.canAfford(definition.cost)) {
      return false;
    }

    return true;

  }

  // PLANS DE CONSTRUCTION : les colons doivent réaliser le travail.
  function plan(type, x, y) {
    const definition = definitions[type];
    if (!definition || !window.World) return null;
    x = Math.floor(Number(x)); y = Math.floor(Number(y));
    if (!Number.isFinite(x) || !Number.isFinite(y) ||
        x < 0 || y < 0 || x >= World.SIZE || y >= World.SIZE ||
        !World.isWalkable(x,y) || getAt(x,y) ||
        blueprints.some(b => b.x === x && b.y === y)) return null;
    const blueprint = { id: nextBlueprintId++, type, name: definition.name, x, y, cost: { ...definition.cost }, workRequired: 4, progress: 0, reserved: false };
    blueprints.push(blueprint);
    return { ...blueprint, cost: { ...blueprint.cost } };
  }

  function getBlueprints() {
    return blueprints.map(b => ({ ...b, cost: { ...b.cost } }));
  }

  function getBlueprintById(id) {
    const b = blueprints.find(item => item.id === id);
    return b ? { ...b, cost: { ...b.cost } } : null;
  }

  function completeBlueprint(id) {
    const blueprint = blueprints.find(item => item.id === id);
    if (!blueprint || !Resources.canAfford(blueprint.cost)) return null;
    const building = place(blueprint.type, blueprint.x, blueprint.y);
    if (!building) return null;
    blueprints = blueprints.filter(item => item !== blueprint);
    return building;
  }

  function setBlueprintReserved(id, value) {
    const blueprint = blueprints.find(item => item.id === id);
    if (!blueprint) return false;
    blueprint.reserved = Boolean(value);
    return true;
  }

  function removeBlueprint(id) {
    const before = blueprints.length;
    blueprints = blueprints.filter(item => item.id !== id);
    return blueprints.length !== before;
  }

  // CONSTRUIRE UN BÂTIMENT

  function place(type, x, y) {

    const definition = definitions[type];

    if (!definition) return null;

    if (!canPlace(type, x, y)) {
      return null;
    }

    // Dépenser les ressources
    if (!Resources.spend(definition.cost)) {
      return null;
    }

    const building = {

      id: nextId++,

      type,
      name: definition.name,

      x: Math.floor(Number(x)),
      y: Math.floor(Number(y)),

      category: definition.category,

      blocksMovement: definition.blocksMovement,

      workstation: definition.workstation || null,

      powered: definition.powered || false,

      powerOn: false,

      temperature: definition.temperature ?? null,

      health: 100,
      growth: type === "farmPlot" ? 0 : null,
      cropType: type === "farmPlot" ? "vegetables" : null,
      harvests: 0,

      built: true

    };

    buildings.push(building);

    return building;

  }

  function updateFarmPlot(id,amount) {
    const plot=buildings.find(b=>b.id===id&&b.type==="farmPlot");
    if(!plot||plot.growth>=100)return false;
    plot.growth=Math.min(100,plot.growth+Math.max(0,Number(amount)||0));
    return true;
  }

  function harvestFarmPlot(id) {
    const plot=buildings.find(b=>b.id===id&&b.type==="farmPlot");
    if(!plot||plot.growth<100)return false;
    plot.growth=0;plot.harvests=(plot.harvests||0)+1;
    return {type:plot.cropType||"vegetables",amount:6};
  }

  // SUPPRIMER UN BÂTIMENT

  function remove(id, refund = false) {

    const index = buildings.findIndex(
      building => building.id === id
    );

    if (index === -1) return false;

    const building = buildings[index];

    // Remboursement de la moitié des matériaux
    if (refund && window.Resources) {

      const definition = definitions[building.type];

      if (definition) {

        for (const resource in definition.cost) {

          const amount = Math.floor(
            definition.cost[resource] / 2
          );

          if (amount > 0) {

            Resources.add(
              resource,
              amount
            );

          }

        }

      }

    }

    buildings.splice(index, 1);

    return true;

  }

  // VÉRIFIER SI UN BÂTIMENT BLOQUE LE PASSAGE

  function isBlocked(x, y) {

    const building = getAt(x, y);

    if (!building) return false;

    return building.blocksMovement;

  }

  // VÉRIFIER LA PRÉSENCE D'UN ATELIER

  function hasWorkstation(type) {

    return buildings.some(building =>

      building.built &&
      building.workstation === type

    );

  }

  // GÉRER L'ALIMENTATION D'UN BÂTIMENT

  function setPower(id, enabled) {

    const building = buildings.find(
      building => building.id === id
    );

    if (!building || !building.powered) {
      return false;
    }

    building.powerOn = Boolean(enabled);

    return true;

  }

  function getPoweredBuildings() {

    return buildings
      .filter(building =>
        building.powered && building.powerOn
      )
      .map(building => ({ ...building }));

  }

  // STATISTIQUES

  function getStatistics() {

    const result = {
      total: buildings.length,
      powered: 0
    };

    for (const building of buildings) {

      result[building.type] =
        (result[building.type] || 0) + 1;

      if (building.powerOn) {
        result.powered++;
      }

    }

    return result;

  }

  function getState() { return { buildings: JSON.parse(JSON.stringify(buildings)), blueprints: JSON.parse(JSON.stringify(blueprints)), nextId, nextBlueprintId }; }
  function restore(state) {
    if(!state||!Array.isArray(state.buildings)||!Array.isArray(state.blueprints))return false;
    buildings=state.buildings;blueprints=state.blueprints.map(b=>({...b,reserved:false}));nextId=Number(state.nextId)||1;nextBlueprintId=Number(state.nextBlueprintId)||1;return true;
  }

  // RÉINITIALISER

  function reset() {

    buildings = [];
    blueprints = [];
    nextId = 1;
    nextBlueprintId = 1;

  }

  return {

    getDefinitions,
    getDefinition,
    getState,
    restore,

    getAll,
    getById,
    plan,
    getBlueprints,
    getBlueprintById,
    setBlueprintReserved,
    completeBlueprint,
    removeBlueprint,
    getAt,

    canPlace,
    place,
    updateFarmPlot,
    harvestFarmPlot,
    remove,

    isBlocked,

    hasWorkstation,

    setPower,
    getPoweredBuildings,

    getStatistics,

    reset

  };

})();
