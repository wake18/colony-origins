
"use strict";

window.World = (() => {

  const SIZE = 200;

  let map = [];
  let trees = [];
  let rocks = [];
  let caves = [];
  let ponds = [];

  function random(min, max) {
    return Math.random() * (max - min) + min;
  }

  function inClearing(x, y) {
    return x >= 92 && x <= 108 && y >= 92 && y <= 108;
  }

  function generate() {
    map = [];
    trees = [];
    rocks = [];
    caves = [];
    ponds = [];

    for (let y = 0; y < SIZE; y++) {
      map[y] = [];

      for (let x = 0; x < SIZE; x++) {
        let type = "grass";
        const forest = Math.random();

        if (forest < 0.025) {
          type = "iron";
        } else if (forest < 0.075) {
          type = "rock";
        } else if (forest < 0.23) {
          type = "tree";
        }

        // Clairière de départ
        if (inClearing(x, y)) {
          type = "grass";
        }

        const tile = {
          x,
          y,
          type,
          variation: Math.floor(random(0, 5))
        };

        map[y][x] = tile;

        if (type === "tree") {
          trees.push({
            id: "tree_" + x + "_" + y,
            x,
            y,
            health: 100,
            wood: Math.floor(random(12, 25)),
            alive: true,
            reserved: false
          });
        }

        if (type === "rock" || type === "iron") {
          rocks.push({
            id: (type === "iron" ? "iron_" : "rock_") + x + "_" + y,
            x,
            y,
            kind: type,
            health: 100,
            stone: type === "rock" ? Math.floor(random(15, 30)) : 0,
            ironOre: type === "iron" ? Math.floor(random(18, 36)) : 0,
            alive: true,
            reserved: false
          });
        }
      }
    }

    generateRiver();
    generatePonds();
    placeCaves();

    return true;
  }


  // Rivière naturelle sinueuse, générée avant les grottes.
  // Elle évite la clairière de départ pour préserver l'espace initial.
  function generateRiver() {
    const phase = random(0, Math.PI * 2);
    const offset = random(28, 48);
    for (let y = 0; y < SIZE; y++) {
      const center = Math.round(offset + Math.sin(y / 19 + phase) * 9 + Math.sin(y / 7.5) * 2);
      const width = (y % 23 < 3) ? 3 : 2;
      for (let dx = -width; dx <= width; dx++) {
        const x = center + dx;
        if (x < 2 || x >= SIZE - 2 || inClearing(x, y)) continue;
        const tile = getTile(x, y);
        if (!tile) continue;
        const tree = trees.find(t => t.x === x && t.y === y && t.alive);
        if (tree) tree.alive = false;
        const rock = rocks.find(r => r.x === x && r.y === y && r.alive);
        if (rock) rock.alive = false;
        tile.type = "water";
        tile.variation = (x + y) % 4;
      }
    }
  }


  // Étangs organiques inspirés de la planche de sprites fournie.
  // Les mares restent éloignées de la clairière et de la rivière principale.
  function pondSeed(x, y, extra = 0) {
    let n = (Math.imul(x + 1, 374761393) +
      Math.imul(y + 1, 668265263) +
      Math.imul(extra + 1, 2246822519)) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return (n ^ (n >>> 16)) >>> 0;
  }

  function generatePonds() {
    // Trois étangs placés dans des zones accessibles et distinctes de la rivière.
    // Les positions fixes garantissent qu'ils sont présents à chaque nouvelle partie.
    const placements = [
      { x: 76, y: 58, rx: 6, ry: 5 },
      { x: 78, y: 145, rx: 6, ry: 5 },
      { x: 132, y: 68, rx: 6, ry: 5 }
    ];

    for (const pond of placements) {
      const { x: cx, y: cy, rx, ry } = pond;
      for (let y = cy - ry - 2; y <= cy + ry + 2; y++) {
        for (let x = cx - rx - 2; x <= cx + rx + 2; x++) {
          const tile = getTile(x, y);
          if (!tile || inClearing(x, y)) continue;

          const nx = (x - cx) / rx;
          const ny = (y - cy) / ry;
          const wobble = ((pondSeed(x, y, cx + cy) % 100) / 100 - 0.5) * 0.26;
          if (nx * nx + ny * ny + wobble <= 0.91) {
            clearForWater(x, y);
            tile.type = "water";
            tile.variation = pondSeed(x, y, 17) % 4;
          }
        }
      }
      ponds.push({
        x: cx,
        y: cy,
        rx,
        ry,
        sprite: pondSeed(cx, cy, 91) % 4
      });
    }
  }

  function clearForWater(x, y) {
    const tile = getTile(x, y);
    if (!tile) return;

    const tree = trees.find(t => t.x === x && t.y === y && t.alive);
    if (tree) {
      tree.alive = false;
      tree.reserved = false;
    }

    const rock = rocks.find(r => r.x === x && r.y === y && r.alive);
    if (rock) {
      rock.alive = false;
      rock.reserved = false;
    }
  }

  // Place des entrées de grotte isolées, loin de la clairière,
  // de préférence près de zones rocheuses.
  function placeCaves() {
    const targets = 10;
    const minDistFromSpawn = 22;
    const minDistBetween = 14;
    let attempts = 0;

    while (caves.length < targets && attempts < 800) {
      attempts += 1;

      const x = Math.floor(random(8, SIZE - 8));
      const y = Math.floor(random(8, SIZE - 8));

      if (inClearing(x, y)) continue;
      const candidateTile = getTile(x, y);
      if (!candidateTile || candidateTile.type === "water") continue;

      const dx = x - 100;
      const dy = y - 100;
      if (Math.sqrt(dx * dx + dy * dy) < minDistFromSpawn) continue;

      let tooClose = false;
      for (const cave of caves) {
        const cx = cave.x - x;
        const cy = cave.y - y;
        if (Math.sqrt(cx * cx + cy * cy) < minDistBetween) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      // Préférer les zones avec des rochers autour
      let rockScore = 0;
      for (let oy = -3; oy <= 3; oy++) {
        for (let ox = -3; ox <= 3; ox++) {
          const tile = getTile(x + ox, y + oy);
          if (!tile) continue;
          if (tile.type === "rock" || tile.type === "iron") rockScore += 1;
        }
      }

      // Accepter plus facilement si zone rocheuse, sinon 25 % de chance
      if (rockScore < 2 && Math.random() > 0.25) continue;

      // Nettoyer la case et le voisinage immédiat (pas d'arbre/rocher dessus)
      clearForCave(x, y);
      clearForCave(x - 1, y);
      clearForCave(x + 1, y);
      clearForCave(x, y - 1);

      const tile = getTile(x, y);
      if (!tile) continue;

      tile.type = "cave";
      tile.variation = Math.floor(random(0, 4));

      caves.push({
        id: "cave_" + x + "_" + y,
        x,
        y,
        variation: tile.variation,
        discovered: false
      });
    }
  }

  function clearForCave(x, y) {
    const tile = getTile(x, y);
    if (!tile) return;

    if (tile.type === "tree") {
      const tree = trees.find(t => t.x === x && t.y === y && t.alive);
      if (tree) {
        tree.alive = false;
        tree.reserved = false;
      }
    }

    if (tile.type === "rock" || tile.type === "iron") {
      const rock = rocks.find(r => r.x === x && r.y === y && r.alive);
      if (rock) {
        rock.alive = false;
        rock.reserved = false;
      }
    }

    if (tile.type !== "cave") {
      tile.type = "grass";
    }
  }

  function getTile(x, y) {
    if (
      x < 0 || y < 0 ||
      x >= SIZE || y >= SIZE
    ) {
      return null;
    }

    return map[y][x];
  }

  function isWalkable(x, y) {
    const tile = getTile(x, y);

    if (!tile) return false;

    // Les grottes bloquent le passage (façade), le reste comme avant
    if (tile.type !== "grass") return false;

    if (
      window.Construction &&
      window.Construction.isBlocked(x, y)
    ) {
      return false;
    }

    return true;
  }

  function getTrees() {
    return trees.filter(tree => tree.alive);
  }

  function getRocks() {
    return rocks.filter(rock => rock.alive);
  }

  function getCaves() {
    return caves;
  }

  function getPonds() {
    return ponds;
  }

  function getMap() {
    return map;
  }

  function removeTree(treeOrId) {
    if (!treeOrId) return false;

    const tree = typeof treeOrId === "string"
      ? trees.find(item => item.id === treeOrId)
      : treeOrId;

    if (!tree || !tree.alive) return false;

    tree.alive = false;
    tree.reserved = false;

    const tile = getTile(tree.x, tree.y);

    if (tile && tile.type !== "cave") {
      tile.type = "grass";
    }

    return true;
  }

  function removeRock(rockOrId) {
    if (!rockOrId) return false;

    const rock = typeof rockOrId === "string"
      ? rocks.find(item => item.id === rockOrId)
      : rockOrId;

    if (!rock || !rock.alive) return false;

    rock.alive = false;
    rock.reserved = false;

    const tile = getTile(rock.x, rock.y);

    if (tile && tile.type !== "cave") {
      tile.type = "grass";
    }

    return true;
  }

  function getState() {
    return JSON.parse(JSON.stringify({ map, trees, rocks, caves, ponds }));
  }

  function restore(state) {
    if (!state || !Array.isArray(state.map) || state.map.length !== SIZE) return false;
    map=state.map; trees=Array.isArray(state.trees)?state.trees.map(item=>({...item,reserved:false})):[];
    rocks=Array.isArray(state.rocks)?state.rocks.map(item=>({...item,reserved:false})):[]; caves=Array.isArray(state.caves)?state.caves:[];
    ponds=Array.isArray(state.ponds)?state.ponds:[]; return true;
  }

  return {
    getState, restore,
    SIZE,
    generate,
    getTile,
    getMap,
    getTrees,
    getRocks,
    getCaves,
    getPonds,
    isWalkable,
    removeTree,
    removeRock
  };

})();
