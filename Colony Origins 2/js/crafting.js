
"use strict";

window.Crafting = (() => {

  // RECETTES
  const recipes = {

    planks: {
      id: "planks",
      name: "Planches de bois",
      ingredients: { wood: 4 },
      results: { planks: 2 },
      work: 5,
      skill: "crafting",
      workstation: "sawmill"
    },

    stoneBlocks: {
      id: "stoneBlocks",
      name: "Blocs de pierre",
      ingredients: { stone: 5 },
      results: { stoneBlocks: 2 },
      work: 8,
      skill: "crafting",
      workstation: "stonecutter"
    },

    cloth: {
      id: "cloth",
      name: "Tissu",
      ingredients: { plantFiber: 5 },
      results: { cloth: 2 },
      work: 6,
      skill: "crafting",
      workstation: "loom"
    },

    leather: {
      id: "leather",
      name: "Cuir travaillé",
      ingredients: { hide: 3 },
      results: { leather: 2 },
      work: 7,
      skill: "crafting",
      workstation: "tannery"
    },

    simpleMeal: {
      id: "simpleMeal",
      name: "Repas simple",
      ingredients: { rawMeat: 5 },
      results: { meals: 2 },
      work: 5,
      skill: "cooking",
      workstation: "stove"
    }
  };

  let orders = [];
  let nextOrderId = 1;

  // COPIE DES RECETTES
  function copyRecipe(recipe) {

    if (!recipe) return null;

    return {
      ...recipe,
      ingredients: { ...recipe.ingredients },
      results: { ...recipe.results }
    };
  }

  function getRecipes() {
    return Object.values(recipes).map(copyRecipe);
  }

  function getRecipe(id) {
    return copyRecipe(recipes[id]);
  }

  // VÉRIFIER LES INGRÉDIENTS
  function canCraft(recipeId) {

    const recipe = recipes[recipeId];

    if (!recipe || !window.Resources) {
      return false;
    }

    return Resources.canAfford(recipe.ingredients);
  }

  // CRÉER UNE COMMANDE
  function addOrder(recipeId, quantity = 1) {

    const recipe = recipes[recipeId];

    if (!recipe) return null;

    const count = Math.floor(Number(quantity));

    if (
      !Number.isFinite(count) ||
      count < 1
    ) {
      return null;
    }

    const order = {
      id: nextOrderId++,
      recipeId,
      quantity: count,
      completed: 0,
      progress: 0,
      status: "waiting",
      assignedTo: null,
      createdAt: Date.now()
    };

    orders.push(order);

    return { ...order };
  }

  // COMMANDES
  function getOrders() {
    return orders.map(order => ({ ...order }));
  }

  function getOrder(id) {

    const order = orders.find(
      order => order.id === id
    );

    return order ? { ...order } : null;
  }

  // ATTRIBUER UNE COMMANDE
  function claimOrder(orderId, colonistId) {

    const order = orders.find(
      order => order.id === orderId
    );

    if (
      !order ||
      order.status === "completed" ||
      order.status === "cancelled"
    ) {
      return false;
    }

    if (
      order.assignedTo !== null &&
      order.assignedTo !== colonistId
    ) {
      return false;
    }

    if (!canCraft(order.recipeId)) {
      return false;
    }

    order.assignedTo = colonistId;
    order.status = "working";

    return true;
  }

  // LIBÉRER UNE COMMANDE
  function releaseOrder(orderId, colonistId = null) {

    const order = orders.find(
      order => order.id === orderId
    );

    if (
      !order ||
      order.status === "completed"
    ) {
      return false;
    }

    if (
      colonistId !== null &&
      order.assignedTo !== colonistId
    ) {
      return false;
    }

    order.assignedTo = null;
    order.status = "waiting";

    return true;
  }

  // ANNULER UNE COMMANDE
  function cancelOrder(id) {

    const index = orders.findIndex(
      order => order.id === id
    );

    if (index === -1) return false;

    orders.splice(index, 1);

    return true;
  }

  // FABRICATION IMMÉDIATE
  function craft(recipeId) {

    const recipe = recipes[recipeId];

    if (
      !recipe ||
      !window.Resources
    ) {
      return false;
    }

    if (!Resources.canAfford(recipe.ingredients)) {
      return false;
    }
    for (const [ingredient, amount] of Object.entries(recipe.ingredients)) {
      if (window.Food && Food.definitions && Food.definitions[ingredient] &&
          Food.getAvailable(ingredient) < amount) return false;
    }

    for (const [ingredient, amount] of Object.entries(recipe.ingredients)) {
      const isFood = window.Food && Food.definitions && Food.definitions[ingredient];
      const consumed = isFood
        ? Food.consume(ingredient,amount)
        : Resources.remove(ingredient,amount);
      if (!consumed) return false;
    }

    for (const resource in recipe.results) {
      const amount = recipe.results[resource];
      if (window.Food && Food.definitions && Food.definitions[resource]) {
        Food.add(resource,amount);
      } else {
        Resources.add(resource,amount);
      }
    }

    return true;
  }

  // PROGRESSION D'UNE COMMANDE
  function workOnOrder(
    orderId,
    amount,
    colonistId = null
  ) {

    const order = orders.find(
      order => order.id === orderId
    );

    if (
      !order ||
      order.status === "completed" ||
      order.status === "cancelled"
    ) {
      return false;
    }

    if (
      colonistId !== null &&
      order.assignedTo !== colonistId
    ) {
      return false;
    }

    const recipe = recipes[order.recipeId];

    if (!recipe) return false;

    const work = Number(amount);

    if (
      !Number.isFinite(work) ||
      work <= 0
    ) {
      return false;
    }

    if (!window.Resources) {
      return false;
    }

    // Vérifier les ingrédients avant de travailler
    if (!canCraft(recipe.id)) {

      order.status = "waiting";
      order.assignedTo = null;
      order.progress = 0;

      return false;
    }

    order.status = "working";

    order.progress += work;

    // Fabriquer autant d'unités que possible
    while (
      order.progress >= recipe.work &&
      order.completed < order.quantity
    ) {

      // Vérifier les ressources pour chaque fabrication
      if (!canCraft(recipe.id)) {

        order.status = "waiting";
        order.assignedTo = null;

        // On conserve uniquement une progression
        // inférieure au travail nécessaire pour une unité.
        order.progress = Math.min(
          order.progress,
          recipe.work - 0.001
        );

        return false;
      }

      if (!craft(recipe.id)) {

        order.status = "waiting";
        order.assignedTo = null;

        order.progress = Math.min(
          order.progress,
          recipe.work - 0.001
        );

        return false;
      }

      order.progress -= recipe.work;
      order.completed++;
    }

    // COMMANDE TERMINÉE
    if (order.completed >= order.quantity) {

      order.status = "completed";
      order.assignedTo = null;
      order.progress = 0;

      return true;
    }

    return true;
  }

  function getState() { return { orders: JSON.parse(JSON.stringify(orders)), nextOrderId }; }
  function restore(state) {
    if(!state||!Array.isArray(state.orders))return false;
    orders=state.orders.map(order=>({ ...order, assignedTo:null, status:order.status==="completed"?"completed":order.status==="cancelled"?"cancelled":"waiting" }));
    nextOrderId=Number(state.nextOrderId)||orders.reduce((m,o)=>Math.max(m,o.id||0),0)+1;return true;
  }

  // COMMANDES DISPONIBLES
  function getAvailableOrders() {

    return orders
      .filter(order => {

        return (
          order.status === "waiting" &&
          order.assignedTo === null &&
          order.completed < order.quantity &&
          canCraft(order.recipeId)
        );

      })
      .map(order => ({ ...order }));
  }

  // COMMANDES D'UN COLONISTE
  function getOrdersForColonist(colonistId) {

    return orders
      .filter(order =>
        order.assignedTo === colonistId
      )
      .map(order => ({ ...order }));
  }

  // STATISTIQUES
  function getStatistics() {

    return {

      total: orders.length,

      waiting: orders.filter(order =>
        order.status === "waiting"
      ).length,

      working: orders.filter(order =>
        order.status === "working"
      ).length,

      completed: orders.filter(order =>
        order.status === "completed"
      ).length

    };
  }

  // RÉINITIALISATION
  function reset() {

    orders = [];
    nextOrderId = 1;
  }

  return {

    getRecipes,
    getState,
    restore,
    getRecipe,

    canCraft,

    addOrder,
    getOrders,
    getOrder,

    claimOrder,
    releaseOrder,
    getOrdersForColonist,

    cancelOrder,

    craft,
    workOnOrder,

    getAvailableOrders,
    getStatistics,

    reset

  };

})();
