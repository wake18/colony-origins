"use strict";

// Ressources réellement posées sur la carte. Les piles gardent les limites
// propres à chaque type d'objet (les armes/équipements ne s'empilent pas).
window.GroundItems = (() => {
  const STACK_LIMITS = {
    wood: 75, stone: 75, ironOre: 50, plantFiber: 75,
    rawMeat: 10, cookedMeat: 10, berries: 10, vegetables: 10,
    leather: 50, hide: 10, fur: 50, bones: 50, medicine: 10,
    cloth: 50, planks: 75, stoneBlocks: 50,
    weapon: 1, apparel: 1, armor: 1
  };
  const LABELS = {
    wood: "Bois", stone: "Pierre", ironOre: "Minerai de fer",
    berries: "Baies", rawMeat: "Viande crue", cookedMeat: "Viande cuite",
    weapon: "Arme", medicine: "Médicaments", plantFiber: "Fibres"
  };
  let items = [];
  let nextId = 1;
  function limit(type) { return STACK_LIMITS[type] || 1; }
  function add(type, amount, x, y, extra = {}) {
    amount = Math.max(1, Math.floor(Number(amount) || 1));
    x = Math.floor(Number(x)); y = Math.floor(Number(y));
    if (!Number.isFinite(x) || !Number.isFinite(y)) return [];
    const made = [];
    while (amount > 0) {
      const stack = Math.min(limit(type), amount);
      const item = { id: nextId++, type, amount: stack, x, y, label: LABELS[type] || type, ...extra };
      items.push(item); made.push(item); amount -= stack;
    }
    return made;
  }
  function getAll() { return items.slice(); }
  function getState() { return { items: JSON.parse(JSON.stringify(items)), nextId }; }
  function restore(state) { if(!state||!Array.isArray(state.items))return false;items=state.items.map(i=>({...i,reserved:false}));nextId=Number(state.nextId)||items.reduce((m,i)=>Math.max(m,i.id||0),0)+1;return true; }
  function getAt(x, y) { return items.filter(i => i.x === x && i.y === y); }
  function take(id, amount) {
    const item = items.find(i => i.id === id); if (!item) return 0;
    const n = Math.min(item.amount, Math.max(1, Math.floor(amount || 1)));
    item.amount -= n; if (!item.amount) items = items.filter(i => i !== item); return n;
  }
  function remove(id) { const n = items.length; items = items.filter(i => i.id !== id); return items.length !== n; }
  function reset() { items = []; nextId = 1; }
  function seedStartingSupplies() {
    // Les stocks initiaux sont directement placés dans l'inventaire de la colonie.
    // Aucun colon n'a besoin de les ramasser au sol.
    if (window.Resources) {
      Resources.add("wood", 35);
      Resources.add("stone", 24);
      Resources.add("ironOre", 12);
      Resources.add("medicine", 3);
    }
    if (window.Food) {
      Food.add("berries", 18);
      Food.add("meals", 6);
    }
    // Seuls les équipements uniques restent posés sur la carte.
    add("weapon", 1, 101, 103, { name: "Lance de fortune" });
    add("weapon", 1, 100, 103, { name: "Arc rudimentaire" });
  }
  return { STACK_LIMITS, add, getAll, getState, restore, getAt, take, remove, reset, seedStartingSupplies };
})();
