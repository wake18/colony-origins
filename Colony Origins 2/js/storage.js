
"use strict";

window.ColonyStorage = (() => {

  let zones = [];
  let nextId = 1;

  let powerAvailable = true;

  const types = {

    stockpile: {
      name: "Stockage classique",
      temperature: 20,
      refrigerated: false
    },

    refrigerator: {
      name: "Réfrigérateur",
      temperature: 4,
      refrigerated: true
    },

    freezer: {
      name: "Congélateur",
      temperature: -18,
      refrigerated: true
    }

  };

  // Obtenir les types de stockage
  function getTypes() {

    return Object.entries(types).map(
      ([id, data]) => ({
        id,
        ...data
      })
    );

  }

  // Obtenir toutes les zones
  function getAll() {

    return zones.map(zone => ({
      ...zone,
      allowed: { ...zone.allowed }
    }));

  }

  // Obtenir une zone par son identifiant
  function getById(id) {

    const zone = zones.find(
      zone => zone.id === id
    );

    if (!zone) return null;

    return {
      ...zone,
      allowed: { ...zone.allowed }
    };

  }

  // Trouver une zone à une position
  function getAt(x, y) {

    return zones.find(zone =>

      zone.enabled &&

      x >= zone.x &&
      y >= zone.y &&
      x < zone.x + zone.width &&
      y < zone.y + zone.height

    ) || null;

  }

  // Vérifier le chevauchement de deux zones
  function overlaps(x, y, width, height) {

    return zones.some(zone => {

      const separated =
        x + width <= zone.x ||
        zone.x + zone.width <= x ||
        y + height <= zone.y ||
        zone.y + zone.height <= y;

      return !separated;

    });

  }

  // Créer une zone de stockage
  function createZone(
    type,
    x,
    y,
    width = 3,
    height = 3
  ) {

    if (!types[type]) return null;

    if (!window.World) return null;

    x = Number(x);
    y = Number(y);
    width = Number(width);
    height = Number(height);

    if (
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      !Number.isFinite(width) ||
      !Number.isFinite(height)
    ) {
      return null;
    }

    x = Math.floor(x);
    y = Math.floor(y);
    width = Math.floor(width);
    height = Math.floor(height);

    if (
      width < 1 ||
      height < 1 ||
      x < 0 ||
      y < 0 ||
      x + width > World.SIZE ||
      y + height > World.SIZE
    ) {
      return null;
    }

    // Empêcher les zones de se chevaucher
    if (overlaps(x, y, width, height)) {
      return null;
    }

    const zone = {

      id: nextId++,

      type,
      name: types[type].name,

      x,
      y,
      width,
      height,

      priority: 2,
      enabled: true,

      allowed: {

        food: true,
        materials: true,
        weapons: true,
        clothing: true,
        medicine: true

      }

    };

    zones.push(zone);

    return getById(zone.id);

  }

  // Supprimer une zone
  function removeZone(id) {

    const index = zones.findIndex(
      zone => zone.id === id
    );

    if (index === -1) return false;

    zones.splice(index, 1);

    return true;

  }

  // Modifier la priorité d'une zone
  function setPriority(id, priority) {

    const zone = zones.find(
      zone => zone.id === id
    );

    priority = Number(priority);

    if (
      !zone ||
      !Number.isFinite(priority)
    ) {
      return false;
    }

    zone.priority = Math.max(
      1,
      Math.min(4, Math.floor(priority))
    );

    return true;

  }

  // Activer ou désactiver une zone
  function setEnabled(id, enabled) {

    const zone = zones.find(
      zone => zone.id === id
    );

    if (!zone) return false;

    zone.enabled = Boolean(enabled);

    return true;

  }

  // Autoriser ou interdire une catégorie
  function setAllowed(id, category, value) {

    const zone = zones.find(
      zone => zone.id === id
    );

    if (
      !zone ||
      !Object.prototype.hasOwnProperty.call(
        zone.allowed,
        category
      )
    ) {
      return false;
    }

    zone.allowed[category] = Boolean(value);

    return true;

  }

  // Modifier l'alimentation électrique
  function setPowerAvailable(value) {

    powerAvailable = Boolean(value);

    return powerAvailable;

  }

  // Vérifier l'électricité
  function hasPower() {

    return powerAvailable;

  }

  // Obtenir la température d'une zone
  function getZoneTemperature(zone) {

    if (!zone || !types[zone.type]) {
      return 20;
    }

    const definition = types[zone.type];

    if (!definition.refrigerated) {
      return definition.temperature;
    }

    if (!powerAvailable) {
      return 20;
    }

    return definition.temperature;

  }

  // Température globale utilisée par Food.js
  function getFoodTemperature() {

    const activeZones = zones.filter(zone =>

      zone.enabled &&
      zone.type !== "stockpile"

    );

    if (!powerAvailable || activeZones.length === 0) {
      return 20;
    }

    // Priorité au congélateur
    const freezer = activeZones.find(
      zone => zone.type === "freezer"
    );

    if (freezer) {
      return -18;
    }

    // Sinon, réfrigérateur
    const refrigerator = activeZones.find(
      zone => zone.type === "refrigerator"
    );

    if (refrigerator) {
      return 4;
    }

    return 20;

  }

  // Statistiques
  function getStatistics() {

    return {

      totalZones: zones.length,

      stockpiles: zones.filter(
        zone => zone.type === "stockpile"
      ).length,

      refrigerators: zones.filter(
        zone => zone.type === "refrigerator"
      ).length,

      freezers: zones.filter(
        zone => zone.type === "freezer"
      ).length,

      activeZones: zones.filter(
        zone => zone.enabled
      ).length,

      powerAvailable

    };

  }

  function getState() { return { zones: JSON.parse(JSON.stringify(zones)), nextId, powerAvailable }; }
  function restore(state) {
    if(!state||!Array.isArray(state.zones))return false;
    zones=state.zones;nextId=Number(state.nextId)||1;powerAvailable=state.powerAvailable!==false;return true;
  }

  // Réinitialiser le stockage
  function reset() {

    zones = [];
    nextId = 1;

    powerAvailable = true;

  }

  return {

    getTypes,
    getAll,
    getState,
    restore,
    getById,
    getAt,

    createZone,
    removeZone,

    setPriority,
    setEnabled,
    setAllowed,

    setPowerAvailable,
    hasPower,

    getZoneTemperature,
    getFoodTemperature,

    getStatistics,
    reset

  };

})();
