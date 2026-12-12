"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const jsRoot = path.resolve(__dirname, "..", "Colony Origins 2", "js");
const modules = [
  "world.js", "camera.js", "colonists.js", "resources.js", "animals.js", "raiders.js", "social.js",
  "work.js", "jobs.js", "crafting.js", "construction.js", "food.js",
  "storage.js", "grounditems.js"
];

function createGame() {
  const sandbox = { console };
  sandbox.window = sandbox;
  const context = vm.createContext(sandbox);
  for (const file of modules) {
    const source = fs.readFileSync(path.join(jsRoot, file), "utf8");
    vm.runInContext(source, context, { filename: file });
  }
  context.World.generate();
  context.Resources.reset();
  context.GroundItems.reset();
  context.ColonyStorage.reset();
  context.Construction.reset();
  context.Crafting.reset();
  context.Food.reset();
  context.Jobs.reset();
  context.Colonists.initialize([]);
  context.Work.initialize();
  context.Animals.initialize();
  context.Raiders.initialize();
  context.Social.initialize();
  return context;
}

function tick(game, count, { animals = false, food = false, raiders = false } = {}) {
  for (let i = 0; i < count; i++) {
    game.Colonists.update(0.05, 1);
    if (animals) game.Animals.update(0.05, 1);
    game.Jobs.update(0.05, 1);
    if (raiders) game.Raiders.update(0.05, 1, i * 0.05);
    if (food) game.Food.update(0.05, 1);
  }
}

test("les priorités individuelles contrôlent les tâches désignées", () => {
  const game = createGame();
  const colonists = game.Colonists.getAll();
  assert.equal(game.Work.setPriority(colonists[0].id, "plants", 1), true);
  assert.equal(game.Work.setPriority(colonists[1].id, "plants", 2), true);
  assert.equal(game.Work.setPriority(colonists[2].id, "plants", 0), true);
  const tree = game.World.getTrees().sort((a,b) =>
    Math.hypot(a.x-100,a.y-100)-Math.hypot(b.x-100,b.y-100)
  )[0];
  assert.equal(game.Jobs.designate("harvesting", tree.id), true);
  tick(game, 10000);
  assert.equal(tree.wood, 0);
});

test("les désignations de minage sont exécutées", () => {
  const game = createGame();
  const rock = game.World.getRocks().sort((a,b) =>
    Math.hypot(a.x-100,a.y-100)-Math.hypot(b.x-100,b.y-100)
  )[0];
  assert.equal(game.Jobs.designate("mining", rock.id), true);
  tick(game, 12000);
  assert.equal(rock.alive, false);
});

test("les transporteurs livrent les ressources dans une zone autorisée", () => {
  const game = createGame();
  game.ColonyStorage.createZone("stockpile", 97, 97, 6, 6);
  game.GroundItems.seedStartingSupplies();
  tick(game, 12000);
  assert.equal(game.Resources.get("wood"), 35);
  assert.equal(game.Resources.get("stone"), 24);
  assert.equal(game.Resources.get("ironOre"), 12);
});

test("un plan de construction devient un bâtiment après livraison des matériaux", () => {
  const game = createGame();
  game.Resources.add("wood", 100);
  game.Resources.add("stone", 100);
  const plan = game.Construction.plan("wall", 106, 100);
  assert.ok(plan);
  assert.equal(game.Jobs.designateBuild(plan.id), true);
  tick(game, 20000);
  assert.ok(game.Construction.getAll().some(b => b.type === "wall" && b.x === 106 && b.y === 100));
  assert.equal(game.Construction.getBlueprints().length, 0);
});

test("les commandes de fabrication sont prises selon les priorités et exécutées", () => {
  const game = createGame();
  game.Resources.add("wood", 40);
  game.Resources.add("stone", 40);
  game.Food.add("rawMeat", 20);
  const cook = game.Colonists.getAll()[1];
  game.Work.setPriority(cook.id,"cooking",1);
  assert.ok(game.Construction.place("campfire", 101, 100));
  const order = game.Crafting.addOrder("simpleMeal", 2);
  assert.ok(game.Crafting.canCraft("simpleMeal"));
  assert.equal(game.Work.chooseColonist("cooking",game.Construction.getAll()[0]).id,cook.id);
  game.Jobs.update(0.05,1);
  assert.ok(game.Jobs.getAll().some(job=>job.type==="crafting"&&job.orderId===order.id));
  tick(game, 1000);
  assert.equal(game.Crafting.getOrders()[0].status, "completed");
  assert.equal(game.Food.getAvailable("meals"), 4);
  assert.equal(game.Resources.get("rawMeat"), 10);
});

test("un ordre de chasse forcé suit l'animal et produit une carcasse", () => {
  const game = createGame();
  const animal = game.Animals.add("rabbit", 104.5, 99.5);
  assert.ok(animal);
  assert.equal(game.Jobs.orderHunt(game.Colonists.getAll()[0].id, animal.id), true);
  tick(game, 5000, { animals: true });
  assert.equal(animal.alive, false);
  assert.equal(animal.harvested, true);
  assert.equal(game.Food.getAvailable("rawMeat"), 5);
});

test("les colons dorment pour récupérer et ne prennent pas de travail endormis", () => {
  const game = createGame();
  const colonist = game.Colonists.getAll()[0];
  colonist.needs.rest = 5;
  game.Colonists.update(0.05, 1);
  assert.equal(colonist.state, "sleeping");
  assert.equal(game.Work.canDo(colonist, "plants"), false);
  tick(game, 1000);
  assert.ok(colonist.needs.rest > 90);
  assert.equal(colonist.state, "idle");
});

test("les colons peuvent attaquer et neutraliser un raider sur ordre", () => {
  const game = createGame();
  const colonist = game.Colonists.getAll()[0];
  const raider = game.Raiders.spawn();
  assert.ok(raider);
  raider.x = colonist.x + 1;
  raider.y = colonist.y;
  raider.health = 20;
  assert.equal(game.Jobs.orderAttack(colonist.id, raider.id), true);
  tick(game, 1000);
  assert.equal(raider.alive, false);
});

test("annuler un ordre de combat libère le pillard réservé", () => {
  const game = createGame();
  const colonist = game.Colonists.getAll()[0];
  const raider = game.Raiders.spawn();
  raider.x = colonist.x + 1;
  raider.y = colonist.y;
  assert.equal(game.Jobs.orderAttack(colonist.id,raider.id),true);
  assert.equal(raider.reserved,true);
  const queued = colonist.orderQueue.find(job=>job.type==="attack");
  assert.ok(queued);
  assert.equal(game.Jobs.cancelJob(queued),true);
  assert.equal(raider.reserved,false);
});

test("les colons entretiennent leurs relations et leur besoin social", () => {
  const game = createGame();
  const [first, second] = game.Colonists.getAll();
  first.needs.social = 40;
  second.needs.social = 45;
  first.x = 100.5; first.y = 100.5;
  second.x = 102.5; second.y = 100.5;
  game.Social.update(10, 1);
  assert.ok(first.needs.social > 40);
  assert.ok(second.needs.social > 45);
  assert.ok(Number.isFinite(first.relationships[second.id]));
  assert.equal(first.relationships[second.id], second.relationships[first.id]);
});

test("les ordres manuels restent en file et sont exécutés dans l'ordre", () => {
  const game = createGame();
  const colonist = game.Colonists.getAll()[0];
  const targets = [];
  for (let y = 94; y <= 106; y++) {
    for (let x = 94; x <= 112; x++) {
      if (game.World.isWalkable(x,y) && Math.hypot(x-colonist.x,y-colonist.y) > 1) {
        targets.push({x,y});
      }
    }
  }
  targets.sort((a,b) => Math.hypot(a.x-colonist.x,a.y-colonist.y)-Math.hypot(b.x-colonist.x,b.y-colonist.y));
  assert.ok(targets.length >= 2);
  const first = targets[0], second = targets[1];
  assert.equal(game.Jobs.orderMove(colonist.id, first.x, first.y), true);
  assert.equal(game.Jobs.orderMove(colonist.id, second.x, second.y), true);
  assert.equal(colonist.orderQueue.length, 2);
  tick(game, 5000);
  assert.equal(colonist.orderQueue.length, 0);
  assert.ok(Math.hypot(colonist.x-second.x,colonist.y-second.y) < 1.5);
});


test("les raids apparaissent et un ordre de combat élimine un pillard", () => {
  const game = createGame();
  const colonist = game.Colonists.getAll()[0];
  const raider = game.Raiders.spawn();
  assert.ok(raider);

  const candidates = [];
  for (let radius = 2; radius <= 6; radius++) {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (Math.abs(dx) + Math.abs(dy) !== radius) continue;
        const x = Math.floor(colonist.x) + dx;
        const y = Math.floor(colonist.y) + dy;
        if (game.World.isWalkable(x, y)) candidates.push({ x, y });
      }
    }
    if (candidates.length) break;
  }
  assert.ok(candidates.length > 0);
  raider.x = candidates[0].x + 0.5;
  raider.y = candidates[0].y + 0.5;
  assert.equal(game.Jobs.orderAttack(colonist.id, raider.id), true);
  tick(game, 12000, { raiders: true });
  assert.equal(raider.alive, false);

  const raidGame = createGame();
  raidGame.Raiders.update(0.05, 1, 300);
  assert.ok(raidGame.Raiders.getStatistics().raids >= 1);
  assert.ok(raidGame.Raiders.getAll().length >= 1);
});
