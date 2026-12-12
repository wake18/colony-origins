const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..", "Colony Origins 2", "js");
const context = vm.createContext({ console, Math });
context.window = context;
const modules = [
  "world.js","colonists.js","resources.js","animals.js","raiders.js",
  "work.js","social.js","jobs.js","crafting.js","construction.js",
  "food.js","storage.js","grounditems.js"
];
for (const file of modules) {
  const source = fs.readFileSync(path.join(root, file), "utf8");
  new vm.Script(source, { filename: file }).runInContext(context);
}
const { World, Colonists, Resources, Animals, Raiders, Work, Social, Jobs,
  Crafting, Construction, Food, ColonyStorage, GroundItems } = context;

function reset() {
  World.generate();
  Resources.reset();
  GroundItems.reset();
  ColonyStorage.reset();
  Construction.reset();
  Crafting.reset();
  Food.reset();
  Jobs.reset();
  Colonists.initialize([]);
  for (const colonist of Colonists.getAll()) colonist.needs.hunger = 1000;
  Work.initialize();
  Animals.initialize();
  Raiders.initialize();
  Social.initialize();
  ColonyStorage.createZone("stockpile",97,97,6,6);
}
function tick(count, dt=0.05) {
  for(let i=0;i<count;i++) {
    Colonists.update(dt,1);
    Jobs.update(dt,1);
    Animals.update(dt,1);
    Raiders.update(dt,1,i*dt);
    Social.update(dt,1);
    Food.update(dt,1);
  }
}
function nearestTree() {
  return World.getTrees().slice().sort((a,b)=>
    Math.hypot(a.x-100,a.y-100)-Math.hypot(b.x-100,b.y-100)
  )[0];
}

reset();
{
  const c=Colonists.getAll()[0];
  assert.equal(Jobs.orderMove(c.id,102,100),true);
  assert.equal(Jobs.orderMove(c.id,104,100),true);
  assert.equal(c.orderQueue.length,2);
  tick(600);
  assert.equal(c.orderQueue.length,0);
  assert.ok(Math.abs(c.x-104.5)<0.02);
}

reset();
{
  GroundItems.seedStartingSupplies();
  tick(1000);
  assert.equal(Resources.get("wood"),35);
  assert.equal(Resources.get("stone"),24);
  assert.equal(Resources.get("ironOre"),12);
  assert.equal(Food.getAvailable("berries"),8);
  assert.equal(GroundItems.getAll().filter(item=>Resources.exists(item.type)).length,0);
}

reset();
{
  const tree=nearestTree();
  const colonists=Colonists.getAll();
  for(const c of colonists) Work.setPriority(c.id,"plants",0);
  assert.equal(Jobs.designate("harvesting",tree.id),false);
  Work.setPriority(colonists[0].id,"plants",1);
  assert.equal(Jobs.designate("harvesting",tree.id),true);
  tick(4000);
  assert.equal(tree.wood,0);
}

reset();
{
  GroundItems.seedStartingSupplies();
  const plan=Construction.plan("campfire",104,100);
  assert.ok(plan);
  assert.equal(Jobs.designateBuild(plan.id),true);
  tick(15000);
  assert.equal(Construction.hasWorkstation("stove"),true);
  Food.add("rawMeat",10);
  const order=Crafting.addOrder("simpleMeal",1);
  for (const colonist of Colonists.getAll()) colonist.needs.hunger = 1000;
  tick(1500);
  assert.equal(Crafting.getOrder(order.id).status,"completed");
  assert.equal(Food.getAvailable("meals"),2);
}

reset();
{
  const rabbit=Animals.add("rabbit",104.5,99.5);
  assert.equal(Jobs.designateHunt(rabbit.id),true);
  for (const colonist of Colonists.getAll()) colonist.needs.hunger = 1000;
  tick(1500);
  assert.equal(rabbit.alive,false);
  assert.ok(Food.getAvailable("rawMeat")>=5);

  const c=Colonists.getAll()[0];
  const raider=Raiders.spawn();
  raider.x=c.x+2;
  raider.y=c.y;
  assert.equal(Jobs.orderAttack(c.id,raider.id),true);
  tick(1500);
  assert.equal(raider.alive,false);
}

reset();
{
  const c=Colonists.getAll()[0];
  c.needs.rest=8;
  Colonists.update(0.05,1);
  assert.equal(c.state,"sleeping");
  assert.equal(Work.canDo(c,"hauling"),false);
  tick(1000);
  assert.ok(c.needs.rest>8);
  assert.ok(Social.getRelationships(c.id).length>0);
}

reset();
{
  const c=Colonists.getAll()[0];
  const tree=nearestTree();
  Jobs.orderMove(c.id,102,100);
  Jobs.orderHarvest(c.id,tree.id);
  const plan=Construction.plan("wall",105,100);
  Jobs.designateBuild(plan.id);
  GroundItems.seedStartingSupplies();
  const snapshot={
    world:World.getState(),colonists:Colonists.getState(),resources:Resources.getAll(),
    animals:Animals.getState(),raiders:Raiders.getState(),construction:Construction.getState(),
    storage:ColonyStorage.getState(),groundItems:GroundItems.getState(),food:Food.getState(),
    crafting:Crafting.getState(),jobs:Jobs.getState()
  };
  const encoded=JSON.stringify(snapshot);
  assert.ok(encoded.length<4_800_000,"save payload should fit common browser localStorage quotas");

  reset();
  assert.equal(World.restore(snapshot.world),true);
  assert.equal(Resources.restore(snapshot.resources),true);
  assert.equal(Construction.restore(snapshot.construction),true);
  assert.equal(ColonyStorage.restore(snapshot.storage),true);
  assert.equal(GroundItems.restore(snapshot.groundItems),true);
  assert.equal(Colonists.restore(snapshot.colonists),true);
  assert.equal(Animals.restore(snapshot.animals),true);
  assert.equal(Raiders.restore(snapshot.raiders),true);
  assert.equal(Food.restore(snapshot.food),true);
  assert.equal(Crafting.restore(snapshot.crafting),true);
  Work.initialize();Social.initialize();Jobs.reset();Jobs.restoreState(snapshot.jobs);
  assert.equal(Colonists.getById(c.id).orderQueue.length,2);
  assert.equal(Construction.getBlueprints().length,1);
  assert.equal(Jobs.getAll().filter(job=>job.designated).length,1);
}

console.log("Colony Origins V1 core simulation tests: PASS");
