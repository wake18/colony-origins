
"use strict";

window.Resources = (() => {

  // Inventaire de la colonie
  const inventory = {
    wood: 0,
    stone: 0,
    ironOre: 0,
    plantFiber: 0,
    rawMeat: 0,
    cookedMeat: 0,
    leather: 0,
    hide: 0,
    fur: 0,
    bones: 0,
    berries: 0,
    vegetables: 0,
    meals: 0,
    medicine: 0,
    cloth: 0,
    planks: 0,
    stoneBlocks: 0
  };

  // Informations sur les ressources
  const definitions = {
    wood: {
      name: "Bois",
      icon: "🪵",
      category: "construction"
    },
    stone: {
      name: "Pierre",
      icon: "🪨",
      category: "construction"
    },
    ironOre: { name: "Minerai de fer", icon: "⛏️", category: "material" },
    plantFiber: {
      name: "Fibres végétales",
      icon: "🌿",
      category: "material"
    },
    rawMeat: {
      name: "Viande crue",
      icon: "🥩",
      category: "food"
    },
    cookedMeat: {
      name: "Viande cuite",
      icon: "🍖",
      category: "food"
    },
    leather: {
      name: "Cuir",
      icon: "🟤",
      category: "material"
    },
    hide: {
      name: "Peaux",
      icon: "🐾",
      category: "material"
    },
    fur: {
      name: "Fourrure",
      icon: "🧶",
      category: "material"
    },
    bones: {
      name: "Os",
      icon: "🦴",
      category: "material"
    },
    berries: {
      name: "Baies",
      icon: "🫐",
      category: "food"
    },
    vegetables: {
      name: "Légumes",
      icon: "🥕",
      category: "food"
    },
    meals: {
      name: "Repas préparés",
      icon: "🍲",
      category: "food"
    },
    medicine: {
      name: "Médicaments",
      icon: "💊",
      category: "medical"
    },
    cloth: {
      name: "Tissu",
      icon: "🧵",
      category: "material"
    },
    planks: {
      name: "Planches",
      icon: "🪵",
      category: "construction"
    },
    stoneBlocks: {
      name: "Blocs de pierre",
      icon: "🧱",
      category: "construction"
    }
  };

  // Vérifier qu'une ressource existe
  function exists(resource) {
    return Object.prototype.hasOwnProperty.call(
      inventory,
      resource
    );
  }

  // Vérifier une quantité
  function validAmount(amount, allowZero = false) {
    amount = Number(amount);

    if (!Number.isFinite(amount)) return false;

    if (allowZero) return amount >= 0;

    return amount > 0;
  }

  // Ajouter des ressources
  function add(resource, amount) {
    if (!exists(resource)) return false;
    if (!validAmount(amount)) return false;

    amount = Number(amount);

    inventory[resource] += amount;

    return true;
  }

  // Retirer des ressources
  function remove(resource, amount) {
    if (!exists(resource)) return false;
    if (!validAmount(amount)) return false;

    amount = Number(amount);

    if (inventory[resource] < amount) {
      return false;
    }

    inventory[resource] -= amount;

    return true;
  }

  // Vérifier si une quantité est disponible
  function has(resource, amount = 1) {
    if (!exists(resource)) return false;
    if (!validAmount(amount, true)) return false;

    return inventory[resource] >= Number(amount);
  }

  // Obtenir la quantité d'une ressource
  function get(resource) {
    if (!exists(resource)) return 0;

    return inventory[resource];
  }

  // Obtenir tout l'inventaire
  function getAll() {
    return { ...inventory };
  }

  // Obtenir les informations d'une ressource
  function getDefinition(resource) {
    return definitions[resource] || null;
  }

  // Obtenir toutes les définitions
  function getAllDefinitions() {
    return { ...definitions };
  }

  // Vérifier si la colonie peut payer un coût
  function canAfford(costs) {
    if (!costs || typeof costs !== "object") {
      return false;
    }

    for (const resource in costs) {

      if (!exists(resource)) return false;

      const amount = Number(costs[resource]);

      if (
        !Number.isFinite(amount) ||
        amount < 0 ||
        inventory[resource] < amount
      ) {
        return false;
      }
    }

    return true;
  }

  // Dépenser plusieurs ressources
  function spend(costs) {
    if (!canAfford(costs)) return false;

    for (const resource in costs) {
      inventory[resource] -= Number(costs[resource]);
    }

    return true;
  }

  // Transférer des ressources vers un autre inventaire
  function transfer(resource, amount, destination) {
    if (!exists(resource)) return false;
    if (!validAmount(amount)) return false;

    amount = Number(amount);

    if (!has(resource, amount)) {
      return false;
    }

    if (
      !destination ||
      typeof destination.add !== "function"
    ) {
      return false;
    }

    if (!destination.add(resource, amount)) {
      return false;
    }

    inventory[resource] -= amount;

    return true;
  }

  // Définir directement une quantité
  function set(resource, amount) {
    if (!exists(resource)) return false;
    if (!validAmount(amount, true)) return false;

    inventory[resource] = Number(amount);

    return true;
  }

  // Compter toutes les ressources
  function getTotalItems() {
    return Object.values(inventory).reduce(
      (total, amount) => total + amount,
      0
    );
  }

  // Réinitialiser l'inventaire
  function reset() {
    for (const resource in inventory) {
      inventory[resource] = 0;
    }
  }

  // Restaurer un inventaire sauvegardé
  function restore(data) {
    if (!data || typeof data !== "object") {
      return false;
    }

    for (const resource in inventory) {

      if (
        Object.prototype.hasOwnProperty.call(data, resource) &&
        Number.isFinite(data[resource]) &&
        data[resource] >= 0
      ) {
        inventory[resource] = data[resource];
      }
    }

    return true;
  }

  return {
    exists,
    add,
    remove,
    has,
    get,
    getAll,
    getDefinition,
    getAllDefinitions,
    canAfford,
    spend,
    transfer,
    set,
    getTotalItems,
    reset,
    restore
  };

})();
