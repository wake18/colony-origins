

"use strict";

window.Food = (() => {

  let lots = [];
  let nextId = 1;
  let processedAnimals = [];

  const definitions = {

    rawMeat: {
      name: "Viande crue",
      shelfLife: 2,
      category: "meat"
    },

    cookedMeat: {
      name: "Viande cuite",
      shelfLife: 4,
      category: "cooked"
    },

    berries: {
      name: "Baies",
      shelfLife: 3,
      category: "plant"
    },

    vegetables: {
      name: "Légumes",
      shelfLife: 5,
      category: "plant"
    },

    meals: {
      name: "Repas simple",
      shelfLife: 4,
      category: "meal"
    }

  };

  // Température ambiante
  let ambientTemperature = 20;

  // Obtenir la température de conservation
  function getTemperature() {

    if (
      window.ColonyStorage &&
      typeof window.ColonyStorage.getFoodTemperature === "function"
    ) {
      return window.ColonyStorage.getFoodTemperature();
    }

    return ambientTemperature;
  }

  // Calculer la durée de conservation
  function getShelfLife(type, temperature) {

    const definition = definitions[type];

    if (!definition) return 0;

    let days = definition.shelfLife;

    if (temperature <= -10) {
      return days * 100;
    }

    if (temperature <= 5) {
      return days * 4;
    }

    if (temperature >= 30) {
      return days * 0.4;
    }

    return days;
  }

  // Ajouter un lot alimentaire
  function add(type, quantity) {

    const definition = definitions[type];

    quantity = Math.floor(Number(quantity));

    if (
      !definition ||
      !Number.isFinite(quantity) ||
      quantity <= 0 ||
      !window.Resources
    ) {
      return null;
    }

    if (!Resources.add(type, quantity)) {
      return null;
    }

    const temperature = getTemperature();

    const lot = {

      id: nextId++,
      type,
      name: definition.name,
      quantity,

      createdAt: 0,
      age: 0,

      shelfLife: getShelfLife(
        type,
        temperature
      ),

      temperature,
      spoiled: false

    };

    lots.push(lot);

    return lot;
  }

  // Ajouter une récolte alimentaire
  function addHarvest(type, quantity) {

    if (!definitions[type]) return null;

    return add(type, quantity);
  }

  // Transformer un animal mort en ressources
  function butcher(animalId) {

    if (
      !window.Animals ||
      !window.Resources
    ) {
      return false;
    }

    if (processedAnimals.includes(animalId)) {
      return false;
    }

    const animal = Animals.getById(animalId);

    if (!animal || animal.alive) {
      return false;
    }

    const products = Animals.harvest(animalId);

    if (!products) return false;

    // Viande
    if (products.rawMeat > 0) {

      if (!add("rawMeat", products.rawMeat)) {
        return false;
      }

    }

    // Peaux
    if (products.leather > 0) {
      Resources.add("hide", products.leather);
    }

    // Fourrures
    if (products.fur > 0) {
      Resources.add("fur", products.fur);
    }

    processedAnimals.push(animalId);

    return true;
  }

  // Cuisiner des repas
  // 5 viandes crues donnent 2 repas
  function cook(quantity = 1) {

    quantity = Math.floor(Number(quantity));

    if (
      !Number.isFinite(quantity) ||
      quantity < 1 ||
      !window.Resources
    ) {
      return false;
    }

    const meatNeeded = quantity * 5;

    // Vérifier les lots réellement disponibles
    if (getAvailable("rawMeat") < meatNeeded) {
      return false;
    }

    // Retirer la viande des lots et de l'inventaire
    if (!consume("rawMeat", meatNeeded)) {
      return false;
    }

    // Ajouter les repas
    const result = add("meals", quantity * 2);

    return result !== null;
  }

  // Consommer un aliment
  function consume(type, quantity = 1) {

    quantity = Math.floor(Number(quantity));

    if (
      !definitions[type] ||
      !Number.isFinite(quantity) ||
      quantity < 1 ||
      !window.Resources
    ) {
      return false;
    }

    // Récupérer les lots encore consommables
    const available = lots
      .filter(lot =>
        lot.type === type &&
        !lot.spoiled &&
        lot.quantity > 0
      )
      .sort((a, b) => {

        const remainingA = a.shelfLife - a.age;
        const remainingB = b.shelfLife - b.age;

        return remainingA - remainingB;

      });

    const total = available.reduce(
      (sum, lot) => sum + lot.quantity,
      0
    );

    if (total < quantity) {
      return false;
    }

    if (!Resources.has(type, quantity)) {
      return false;
    }

    let remaining = quantity;

    // Consommer les lots qui périment le plus tôt
    for (const lot of available) {

      if (remaining <= 0) break;

      const used = Math.min(
        remaining,
        lot.quantity
      );

      lot.quantity -= used;
      remaining -= used;

    }

    Resources.remove(type, quantity);

    lots = lots.filter(lot =>
      lot.quantity > 0 &&
      !lot.spoiled
    );

    return true;
  }

  // Mise à jour de la conservation
  // dt est exprimé en secondes de jeu
  function update(dt, speed = 1) {

    const gameDays = Math.max(
      0,
      dt * speed
    ) / 60;

    const temperature = getTemperature();

    for (const lot of lots) {

      if (
        lot.spoiled ||
        lot.quantity <= 0
      ) {
        continue;
      }

      lot.temperature = temperature;

      const shelfLife = getShelfLife(
        lot.type,
        temperature
      );

      lot.shelfLife = shelfLife;

      lot.age += gameDays;

      // Aliment périmé
      if (lot.age >= shelfLife) {

        lot.spoiled = true;

        Resources.remove(
          lot.type,
          lot.quantity
        );

        lot.quantity = 0;

      }

    }

    // Supprimer les lots périmés
    lots = lots.filter(lot =>
      !lot.spoiled &&
      lot.quantity > 0
    );

  }

  // Modifier la température ambiante
  function setAmbientTemperature(value) {

    const temperature = Number(value);

    if (!Number.isFinite(temperature)) {
      return false;
    }

    ambientTemperature = temperature;

    return true;
  }

  // Obtenir les lots alimentaires
  function getLots() {

    return lots.map(lot => ({
      ...lot
    }));

  }

  // Obtenir la quantité disponible
  function getAvailable(type) {

    return lots
      .filter(lot =>
        (!type || lot.type === type) &&
        !lot.spoiled &&
        lot.quantity > 0
      )
      .reduce(
        (sum, lot) => sum + lot.quantity,
        0
      );

  }

  // Statistiques alimentaires
  function getStatistics() {

    const result = {};

    for (const type in definitions) {
      result[type] = getAvailable(type);
    }

    result.totalLots = lots.length;
    result.temperature = getTemperature();

    return result;
  }

  function getState() { return { lots: JSON.parse(JSON.stringify(lots)), nextId, processedAnimals: processedAnimals.slice(), ambientTemperature }; }
  function restore(state) {
    if(!state||!Array.isArray(state.lots))return false;
    lots=state.lots;nextId=Number(state.nextId)||1;processedAnimals=Array.isArray(state.processedAnimals)?state.processedAnimals:[];ambientTemperature=Number(state.ambientTemperature)||20;return true;
  }

  // Réinitialiser le système alimentaire
  function reset() {

    lots = [];
    nextId = 1;

    processedAnimals = [];

    ambientTemperature = 20;

  }

  return {

    definitions,

    add,
    addHarvest,
    butcher,
    cook,
    consume,

    update,

    setAmbientTemperature,
    getTemperature,

    getLots,
    getState,
    restore,
    getAvailable,
    getStatistics,

    reset

  };

})();
