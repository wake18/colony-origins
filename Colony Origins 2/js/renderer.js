"use strict";

  let offscreenNameHitAreas = [];

window.Renderer = (() => {

  // =========================================
  // VARIABLES
  // =========================================

  let canvas = null;
  let ctx = null;
  let camera = null;
  let minimapVisible = false;
  let minimapCanvas = null;
  let minimapBounds = null;
  let pixelCanvas = null;
  let pixelCtx = null;

  // Rendu plein rés. + nearest-neighbor : pixels nets, pas de bouillie.
  // (L'ancien 0.5 + zoom non entier créait un flou de re-échantillonage.)
  const PIXEL_SCALE = 1;

  const TILE = 40;

  const MARKER_COLORS = [
    "#f0c66b",
    "#75c7e8",
    "#e58c78",
    "#b8d68a",
    "#c5a0e8"
  ];

  const grassColors = [
    "#82916b",
    "#879674",
    "#7d8c65",
    "#899875",
    "#808e69",
    "#84916d",
    "#7b8962"
  ];

  // =========================================
  // INITIALISATION
  // =========================================

  function init(targetCanvas, cameraModule) {

    canvas = targetCanvas;
    ctx = canvas.getContext("2d");
    camera = cameraModule;

    buildMinimapTerrain();

    if (camera && typeof camera.onHudTap === "function") {
      camera.onHudTap(handleHudTap);
    }
  }

  // =========================================
  // MINI-CARTE
  // =========================================

  function buildMinimapTerrain() {

    if (!window.World || !World.getMap) return;

    minimapCanvas = document.createElement("canvas");
    minimapCanvas.width = World.SIZE;
    minimapCanvas.height = World.SIZE;

    const miniCtx = minimapCanvas.getContext("2d");

    if (!miniCtx) return;

    const map = World.getMap();

    for (let y = 0; y < World.SIZE; y++) {
      for (let x = 0; x < World.SIZE; x++) {

        const tile = map[y] && map[y][x];

        if (!tile) continue;

        let color = grassColors[
          Number.isInteger(tile.variation)
            ? tile.variation % grassColors.length
            : 0
        ];

        if (tile.type === "water") color = "#35c8e3";
        if (tile.type === "tree") color = "#315638";
        if (tile.type === "rock") color = "#858b86";
        if (tile.type === "iron") color = "#9b6653";
        if (tile.type === "cave") color = "#2a2e32";

        miniCtx.fillStyle = color;
        miniCtx.fillRect(x, y, 1, 1);
      }
    }

    // Marquer les étangs explicitement sur la mini-carte.
    if (World.getPonds) {
      for (const pond of World.getPonds()) {
        miniCtx.save();
        miniCtx.fillStyle = "#238fae";
        miniCtx.strokeStyle = "#d5f5ee";
        miniCtx.lineWidth = 1.5;
        miniCtx.beginPath();
        miniCtx.ellipse(pond.x, pond.y, pond.rx + 1.5, pond.ry + 1.5, 0, 0, Math.PI * 2);
        miniCtx.fill();
        miniCtx.stroke();
        miniCtx.restore();
      }
    }
  }

  function getMinimapLayout(width, height) {

    const size = Math.max(
      112,
      Math.min(154, width * 0.38)
    );

    const margin = 10;

    return {
      button: {
        x: width - 94 - margin,
        y: 10,
        width: 84,
        height: 30
      },
      map: {
        x: width - size - margin,
        y: height - size - margin,
        width: size,
        height: size
      }
    };
  }

  function handleHudTap(x, y) {

    if (!canvas || !camera) return false;

    const width = canvas.clientWidth;
    const height = canvas.clientHeight;

    const layout = getMinimapLayout(width, height);
    const button = layout.button;

    // Les noms des colons hors écran servent directement de raccourcis caméra.
    for (let i = offscreenNameHitAreas.length - 1; i >= 0; i--) {
      const hit = offscreenNameHitAreas[i];
      if (x >= hit.x && x <= hit.x + hit.width &&
          y >= hit.y && y <= hit.y + hit.height) {
        if (camera.centerOnTile) camera.centerOnTile(hit.colonist.x, hit.colonist.y);
        return true;
      }
    }

    if (
      x >= button.x &&
      x <= button.x + button.width &&
      y >= button.y &&
      y <= button.y + button.height
    ) {

      minimapVisible = !minimapVisible;

      return true;
    }

    if (minimapVisible) {

      const map = layout.map;

      if (
        x >= map.x &&
        x <= map.x + map.width &&
        y >= map.y &&
        y <= map.y + map.height
      ) {

        const worldX =
          ((x - map.x) / map.width) * World.SIZE;

        const worldY =
          ((y - map.y) / map.height) * World.SIZE;

        const state = camera.getState();

        camera.setPosition(
          width / 2 - worldX * TILE * state.zoom,
          height / 2 - worldY * TILE * state.zoom
        );

        return true;
      }
    }

    return false;
  }

  function roundedRect(x, y, width, height, radius) {

    ctx.beginPath();

    ctx.moveTo(x + radius, y);

    ctx.lineTo(x + width - radius, y);

    ctx.quadraticCurveTo(
      x + width,
      y,
      x + width,
      y + radius
    );

    ctx.lineTo(x + width, y + height - radius);

    ctx.quadraticCurveTo(
      x + width,
      y + height,
      x + width - radius,
      y + height
    );

    ctx.lineTo(x + radius, y + height);

    ctx.quadraticCurveTo(
      x,
      y + height,
      x,
      y + height - radius
    );

    ctx.lineTo(x, y + radius);

    ctx.quadraticCurveTo(
      x,
      y,
      x + radius,
      y
    );

    ctx.closePath();
  }

  function drawMinimap(width, height, state) {

    const layout = getMinimapLayout(width, height);
    const button = layout.button;

    ctx.save();

    ctx.fillStyle = minimapVisible
      ? "rgba(91,108,72,0.96)"
      : "rgba(38,47,38,0.94)";

    ctx.strokeStyle = "#d3b878";
    ctx.lineWidth = 1.5;

    roundedRect(
      button.x,
      button.y,
      button.width,
      button.height,
      7
    );

    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#f0e7d0";
    ctx.font = "bold 11px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.fillText(
      minimapVisible ? "FERMER CARTE" : "MINI-CARTE",
      button.x + button.width / 2,
      button.y + button.height / 2
    );

    ctx.restore();

    if (!minimapVisible) {
      minimapBounds = null;
      return;
    }

    const map = layout.map;

    minimapBounds = map;

    ctx.save();

    ctx.fillStyle = "rgba(24,30,24,0.96)";

    ctx.fillRect(
      map.x - 4,
      map.y - 4,
      map.width + 8,
      map.height + 8
    );

    if (minimapCanvas) {

      ctx.imageSmoothingEnabled = false;

      ctx.drawImage(
        minimapCanvas,
        map.x,
        map.y,
        map.width,
        map.height
      );
    }

    if (window.Construction) {

      for (const building of Construction.getAll()) {

        const px =
          map.x + (building.x / World.SIZE) * map.width;

        const py =
          map.y + (building.y / World.SIZE) * map.height;

        ctx.fillStyle = "#e2c18a";

        ctx.fillRect(px - 1.5, py - 1.5, 3, 3);
      }
    }

    if (window.Construction && Construction.getBlueprints) {
      for (const blueprint of Construction.getBlueprints()) {
        if (blueprint.x < left-1 || blueprint.x > right+1 || blueprint.y < top-1 || blueprint.y > bottom+1) continue;
        objects.push({ y: blueprint.y + 0.82, type: "blueprint", object: blueprint });
      }
    }

    if (window.Raiders) {
      for (const raider of Raiders.getAll()) {
        if (raider.x < left-1 || raider.x > right+1 || raider.y < top-1 || raider.y > bottom+1) continue;
        objects.push({ y:raider.y, type:"raider", object:raider });
      }
    }

    if (window.Animals) {

      for (const animal of Animals.getAll()) {

        const px =
          map.x + (animal.x / World.SIZE) * map.width;

        const py =
          map.y + (animal.y / World.SIZE) * map.height;

        ctx.fillStyle = "#d18b52";

        ctx.fillRect(px - 1, py - 1, 2, 2);
      }
    }

    const colonists = Colonists.getAll();

    for (let i = 0; i < colonists.length; i++) {

      const colonist = colonists[i];

      const px =
        map.x + (colonist.x / World.SIZE) * map.width;

      const py =
        map.y + (colonist.y / World.SIZE) * map.height;

      ctx.fillStyle =
        MARKER_COLORS[i % MARKER_COLORS.length];

      ctx.beginPath();
      ctx.arc(px, py, 3, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#20251f";
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    const viewLeft =
      (-state.x / (TILE * state.zoom)) /
      World.SIZE * map.width;

    const viewTop =
      (-state.y / (TILE * state.zoom)) /
      World.SIZE * map.height;

    const viewWidth =
      (width / (TILE * state.zoom)) /
      World.SIZE * map.width;

    const viewHeight =
      (height / (TILE * state.zoom)) /
      World.SIZE * map.height;

    ctx.strokeStyle = "#fff1bd";
    ctx.lineWidth = 1.5;

    ctx.strokeRect(
      map.x + Math.max(0, viewLeft),
      map.y + Math.max(0, viewTop),
      Math.max(2, Math.min(viewWidth, map.width)),
      Math.max(2, Math.min(viewHeight, map.height))
    );

    ctx.strokeStyle = "rgba(20,25,20,0.9)";
    ctx.lineWidth = 2;

    ctx.strokeRect(
      map.x,
      map.y,
      map.width,
      map.height
    );

    ctx.restore();
  }

 
  // =========================================
  // REPÈRES DES COLONS HORS ÉCRAN
  // =========================================

  function drawOffscreenColonists(width, height, state) {

    offscreenNameHitAreas = [];
    const colonists = Colonists.getAll();

    const centerX = width / 2;
    const centerY = height / 2;

    const margin = 24;

    colonists.forEach((colonist, index) => {

      const screenX =
        state.x + colonist.x * TILE * state.zoom;

      const screenY =
        state.y + colonist.y * TILE * state.zoom;

      const onScreen =
        screenX >= margin &&
        screenX <= width - margin &&
        screenY >= margin &&
        screenY <= height - margin;

      if (onScreen) return;

      const dx = screenX - centerX;
      const dy = screenY - centerY;

      if (Math.abs(dx) + Math.abs(dy) < 0.001) {
        return;
      }

      const scaleX =
        (centerX - margin) / Math.max(Math.abs(dx), 0.001);

      const scaleY =
        (centerY - margin) / Math.max(Math.abs(dy), 0.001);

      const scale = Math.min(scaleX, scaleY, 1);

      const markerX = centerX + dx * scale;
      const markerY = centerY + dy * scale;

      const angle = Math.atan2(dy, dx);

      const color =
        MARKER_COLORS[index % MARKER_COLORS.length];

      ctx.save();

      ctx.translate(markerX, markerY);
      ctx.rotate(angle);

      ctx.fillStyle = "rgba(25,31,25,0.9)";

      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = color;
      ctx.strokeStyle = "#20251f";
      ctx.lineWidth = 1.5;

      ctx.beginPath();
      ctx.moveTo(11, 0);
      ctx.lineTo(-7, -7);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-7, 7);
      ctx.closePath();

      ctx.fill();
      ctx.stroke();

      ctx.restore();

      ctx.save();

      ctx.font = "bold 11px Arial";
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";

      const label = colonist.name || "Colon";

      const labelWidth =
        ctx.measureText(label).width + 10;

      const labelX = Math.max(
        labelWidth / 2 + 3,
        Math.min(width - labelWidth / 2 - 3, markerX)
      );

      const labelY =
        Math.max(14, Math.min(height - 4, markerY - 13));

      offscreenNameHitAreas.push({
        x: labelX - labelWidth / 2,
        y: labelY - 15,
        width: labelWidth,
        height: 17,
        colonist
      });

      ctx.fillStyle = "rgba(25,31,25,0.88)";

      roundedRect(
        labelX - labelWidth / 2,
        labelY - 15,
        labelWidth,
        17,
        5
      );

      ctx.fill();

      ctx.fillStyle = color;

      ctx.fillText(
        label,
        labelX,
        labelY - 2
      );

      ctx.restore();
    });
  }

  // =========================================
  // DESSIN PRINCIPAL
  // =========================================

  function draw() {

    if (
      !canvas ||
      !ctx ||
      !camera ||
      !window.World ||
      !window.Colonists
    ) {
      return;
    }

    const state = camera.getState();

    const width = canvas.clientWidth;
    const height = canvas.clientHeight;

    // On dessine toute la scène sur un petit canevas intermédiaire.
    // L'agrandissement final utilise le plus proche voisin : aucun flou.
    const outputCtx = ctx;
    const pixelWidth = Math.max(1, Math.ceil(width * PIXEL_SCALE));
    const pixelHeight = Math.max(1, Math.ceil(height * PIXEL_SCALE));

    if (!pixelCanvas) {
      pixelCanvas = document.createElement("canvas");
      pixelCtx = pixelCanvas.getContext("2d");
    }

    if (
      pixelCanvas.width !== pixelWidth ||
      pixelCanvas.height !== pixelHeight
    ) {
      pixelCanvas.width = pixelWidth;
      pixelCanvas.height = pixelHeight;
      pixelCtx = pixelCanvas.getContext("2d");
    }

    if (!pixelCtx) {
      ctx = outputCtx;
      return;
    }

    ctx = pixelCtx;
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(
      pixelWidth / width,
      0,
      0,
      pixelHeight / height,
      0,
      0
    );

    ctx.clearRect(0, 0, width, height);

    ctx.fillStyle = "#59694b";
    ctx.fillRect(0, 0, width, height);

    ctx.save();

    // Translation arrondie : évite le flou sous-pixel.
    ctx.translate(Math.round(state.x), Math.round(state.y));
    ctx.scale(state.zoom, state.zoom);

    const left = Math.max(
      0,
      Math.floor(-state.x / (TILE * state.zoom)) - 1
    );

    const top = Math.max(
      0,
      Math.floor(-state.y / (TILE * state.zoom)) - 1
    );

    const right = Math.min(
      World.SIZE,
      Math.ceil((width - state.x) / (TILE * state.zoom)) + 1
    );
    const bottom = Math.min(
      World.SIZE,
      Math.ceil((height - state.y) / (TILE * state.zoom)) + 1
    );

    drawGround(left, top, right, bottom);

    // Les mares utilisent les sprites complets fournis, au-dessus des cases
    // d'eau de fond et sous les arbres/objets du monde.
    if (window.PixelArt && PixelArt.drawPond && World.getPonds) {
      for (const pond of World.getPonds()) {
        const pondLeft = pond.x - pond.rx - 2;
        const pondRight = pond.x + pond.rx + 2;
        const pondTop = pond.y - pond.ry - 2;
        const pondBottom = pond.y + pond.ry + 2;
        if (pondRight < left || pondLeft > right || pondBottom < top || pondTop > bottom) continue;
        PixelArt.drawPond(ctx, pond);
      }
    }

    const objects = [];

    for (const tree of World.getTrees()) {

      if (!tree.alive) continue;

      if (
        tree.x < left - 1 ||
        tree.x > right + 1 ||
        tree.y < top - 1 ||
        tree.y > bottom + 1
      ) {
        continue;
      }

      objects.push({
        y: tree.y + 0.7,
        type: "tree",
        object: tree
      });
    }

    for (const rock of World.getRocks()) {

      if (!rock.alive) continue;

      if (
        rock.x < left - 1 ||
        rock.x > right + 1 ||
        rock.y < top - 1 ||
        rock.y > bottom + 1
      ) {
        continue;
      }

      objects.push({
        y: rock.y + 0.7,
        type: "rock",
        object: rock
      });
    }

    if (typeof World.getCaves === "function") {
      for (const cave of World.getCaves()) {
        if (
          cave.x < left - 2 ||
          cave.x > right + 2 ||
          cave.y < top - 2 ||
          cave.y > bottom + 2
        ) {
          continue;
        }

        objects.push({
          y: cave.y + 0.9,
          type: "cave",
          object: cave
        });
      }
    }

    if (window.Construction) {

      for (const building of Construction.getAll()) {

        if (
          building.x < left - 1 ||
          building.x > right + 1 ||
          building.y < top - 1 ||
          building.y > bottom + 1
        ) {
          continue;
        }

        objects.push({
          y: building.y + 0.85,
          type: "building",
          object: building
        });
      }
    }

    if (window.Animals) {

      for (const animal of Animals.getAll()) {

        if (
          animal.x < left - 1 ||
          animal.x > right + 1 ||
          animal.y < top - 1 ||
          animal.y > bottom + 1
        ) {
          continue;
        }

        objects.push({
          y: animal.y,
          type: "animal",
          object: animal
        });
      }
    }

    for (const colonist of Colonists.getAll()) {

      if (
        colonist.x < left - 1 ||
        colonist.x > right + 1 ||
        colonist.y < top - 1 ||
        colonist.y > bottom + 1
      ) {
        continue;
      }

      objects.push({
        y: colonist.y,
        type: "colonist",
        object: colonist
      });
    }

    objects.sort((a, b) => a.y - b.y);

    for (const item of objects) {

      if (item.type === "tree") {
        drawTree(item.object);
      }

      if (item.type === "rock") {
        if (item.object.kind === "iron" && window.PixelArt && PixelArt.drawIronOre) {
          PixelArt.drawIronOre(ctx, item.object.x, item.object.y, item.object.x * 5 + item.object.y * 11);
        } else {
          drawRock(item.object);
          if (item.object.kind === "iron") {
            const ox = item.object.x * TILE, oy = item.object.y * TILE;
            ctx.fillStyle = "#9b5846";
            ctx.fillRect(ox + 17, oy + 12, 5, 4);
            ctx.fillRect(ox + 24, oy + 19, 6, 4);
            ctx.fillStyle = "#d18a67";
            ctx.fillRect(ox + 18, oy + 12, 2, 2);
            ctx.fillRect(ox + 25, oy + 19, 2, 2);
          }
        }
      }

      if (item.type === "cave") {
        if (window.PixelArt && PixelArt.drawCaveEntrance) {
          PixelArt.drawCaveEntrance(
            ctx,
            item.object.x,
            item.object.y,
            item.object.variation || 0
          );
        }
      }

      if (item.type === "blueprint") {
        const bx = item.object.x * TILE, by = item.object.y * TILE;
        ctx.save();
        ctx.fillStyle = "rgba(110,190,220,0.22)";
        ctx.fillRect(bx+3,by+3,TILE-6,TILE-6);
        ctx.strokeStyle = "#8bd5e8";
        ctx.lineWidth = 2;
        ctx.setLineDash([5,3]);
        ctx.strokeRect(bx+3,by+3,TILE-6,TILE-6);
        ctx.setLineDash([]);
        ctx.fillStyle = "#e5f7fa";
        ctx.font = "bold 10px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(item.object.name,bx+TILE/2,by+24);
        ctx.restore();
      }

      if (item.type === "building") {
        if (window.PixelArt && PixelArt.drawBuilding) {
          PixelArt.drawBuilding(ctx, item.object);
        } else {
          drawBuilding(item.object);
        }
      }

      if (item.type === "raider") {
        const x=item.object.x*TILE,y=item.object.y*TILE;
        ctx.save();
        ctx.fillStyle="rgba(20,15,15,.3)";ctx.fillRect(x+8,y+33,24,5);
        ctx.fillStyle="#543d3a";ctx.fillRect(x+13,y+15,14,18);
        ctx.fillStyle="#9b5147";ctx.fillRect(x+12,y+6,16,12);
        ctx.fillStyle="#d7a58a";ctx.fillRect(x+16,y+8,8,7);
        ctx.fillStyle="#29211f";ctx.fillRect(x+14,y+3,12,5);
        ctx.fillStyle="#e9b5a2";ctx.fillRect(x+18,y+10,2,2);
        ctx.restore();
      }

      if (item.type === "animal") {
        if (window.PixelArt && PixelArt.drawAnimal) {
          PixelArt.drawAnimal(ctx, item.object);
        } else {
          drawAnimal(item.object);
        }
      }

      if (item.type === "colonist") {
        if (window.PixelArt && PixelArt.drawColonist) {
          PixelArt.drawColonist(ctx, item.object);
        } else {
          drawColonist(item.object);
        }
      }
    }

    drawGroundItems();
    drawPaths();

    ctx.restore();

    drawOffscreenColonists(width, height, state);
    drawMinimap(width, height, state);

    // Restitution sur le canevas visible avec interpolation désactivée.
    ctx = outputCtx;
    outputCtx.save();
    outputCtx.setTransform(1, 0, 0, 1, 0, 0);
    outputCtx.imageSmoothingEnabled = false;
    outputCtx.clearRect(0, 0, canvas.width, canvas.height);
    outputCtx.drawImage(
      pixelCanvas,
      0,
      0,
      pixelCanvas.width,
      pixelCanvas.height,
      0,
      0,
      canvas.width,
      canvas.height
    );
    outputCtx.restore();
  }

  // =========================================
  // OUTILS DE DESSIN
  // =========================================

  function circle(x, y, radius, color) {

    ctx.fillStyle = color;

    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  function ellipse(x, y, rx, ry, color) {

    ctx.fillStyle = color;

    ctx.beginPath();

    ctx.ellipse(
      x,
      y,
      rx,
      ry,
      0,
      0,
      Math.PI * 2
    );

    ctx.fill();
  }

  function randomSeed(x, y) {
    return Math.abs((x * 73856093 ^ y * 19349663) >>> 0);
  }

  // =========================================
  // TERRAIN
  // =========================================

  function drawGroundItems() {
    if (!window.GroundItems) return;
    for (const item of GroundItems.getAll()) {
      if (window.PixelArt && PixelArt.drawGroundItem) {
        PixelArt.drawGroundItem(ctx, item.x, item.y, item.type, item.amount || 1);
        continue;
      }
      const x = item.x * TILE, y = item.y * TILE;
      const colors = { wood: "#a97842", stone: "#a6aaa0", ironOre: "#9b6653", berries: "#bd4d65", rawMeat: "#b85c55", weapon: "#c5cbd0" };
      ctx.fillStyle = "rgba(15,18,14,.32)";
      ctx.fillRect(x + 13, y + 31, 15, 4);
      ctx.fillStyle = colors[item.type] || "#d2c49b";
      if (item.type === "wood") {
        ctx.fillRect(x + 10, y + 19, 19, 5);
        ctx.fillRect(x + 14, y + 15, 15, 4);
      } else if (item.type === "weapon") {
        ctx.fillRect(x + 19, y + 8, 3, 23);
        ctx.fillRect(x + 14, y + 23, 12, 3);
      } else {
        ctx.fillRect(x + 13, y + 17, 14, 12);
        ctx.fillRect(x + 17, y + 13, 7, 4);
      }
      if (item.amount > 1) {
        ctx.fillStyle = "#fff4d8";
        ctx.font = "bold 9px sans-serif";
        ctx.textAlign = "right";
        ctx.fillText(String(item.amount), x + 36, y + 38);
      }
    }
  }

  function drawGround(left, top, right, bottom) {
    for (let y = top; y < bottom; y++) {
      for (let x = left; x < right; x++) {
        const tile = World.getTile(x, y);
        if (!tile) continue;
        if (window.PixelArt) {
          if (tile.type === "water" && PixelArt.drawWater) {
            const isLand = (tx, ty) => {
              const neighbor = World.getTile(tx, ty);
              return !neighbor || neighbor.type !== "water";
            };
            PixelArt.drawWater(ctx, x, y, {
              top: isLand(x, y - 1),
              right: isLand(x + 1, y),
              bottom: isLand(x, y + 1),
              left: isLand(x - 1, y),
              topLeftLand: isLand(x - 1, y - 1),
              topRightLand: isLand(x + 1, y - 1),
              bottomLeftLand: isLand(x - 1, y + 1),
              bottomRightLand: isLand(x + 1, y + 1)
            });
          } else {
            // Les rochers, minerais et grottes sont dessinés comme objets
            // transparents au-dessus du terrain, jamais comme dalles carrées.
            PixelArt.drawGrass(ctx, x, y, tile.variation || 0);
          }
        } else {
          ctx.fillStyle = grassColors[(tile.variation || 0) % grassColors.length];
          ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
        }
      }
    }

    // Deuxième passe : dessiner les berges au-dessus de toutes les cases de terrain.
    // Ainsi, une tuile d'herbe voisine ne peut plus recouvrir le bord de l'eau.
    if (window.PixelArt && PixelArt.drawWater) {
      for (let y = top; y < bottom; y++) {
        for (let x = left; x < right; x++) {
          const tile = World.getTile(x, y);
          if (!tile || tile.type !== "water") continue;
          const isLand = (tx, ty) => {
            const neighbor = World.getTile(tx, ty);
            return !neighbor || neighbor.type !== "water";
          };
          const edge = {
            top: isLand(x, y - 1),
            right: isLand(x + 1, y),
            bottom: isLand(x, y + 1),
            left: isLand(x - 1, y)
          };
          if (edge.top || edge.right || edge.bottom || edge.left) {
            PixelArt.drawShoreEdge && PixelArt.drawShoreEdge(ctx, x, y, edge);
          }
        }
      }
    }

    if (window.ColonyStorage) {
      for (const zone of ColonyStorage.getAll()) {
        if (!zone.enabled || zone.x > right || zone.x+zone.width < left || zone.y > bottom || zone.y+zone.height < top) continue;
        ctx.save();
        ctx.fillStyle = zone.type === "freezer" ? "rgba(110,190,230,0.16)" : zone.type === "refrigerator" ? "rgba(90,170,190,0.15)" : "rgba(220,190,120,0.12)";
        ctx.strokeStyle = zone.type === "freezer" ? "#8bd5ee" : zone.type === "refrigerator" ? "#7ac5d1" : "#d6bb7c";
        ctx.lineWidth = 2;
        ctx.setLineDash([6,4]);
        ctx.fillRect(zone.x*TILE,zone.y*TILE,zone.width*TILE,zone.height*TILE);
        ctx.strokeRect(zone.x*TILE,zone.y*TILE,zone.width*TILE,zone.height*TILE);
        ctx.setLineDash([]);
        ctx.restore();
      }
    }
  }
  // =========================================
  // ARBRES
  // =========================================

  function drawTree(tree) {
    if (window.PixelArt && PixelArt.drawTree) {
      PixelArt.drawTree(ctx, tree.x, tree.y, tree.x * 7 + tree.y * 13);
      return;
    }

    const x = tree.x * TILE;
    const y = tree.y * TILE;

    const seed = randomSeed(tree.x, tree.y);

    const variants = [
      {
        dark: "#25452d",
        middle: "#355d38",
        light: "#527a45",
        highlight: "#75945a"
      },
      {
        dark: "#294831",
        middle: "#416b3e",
        light: "#5c8149",
        highlight: "#86a05d"
      },
      {
        dark: "#304b32",
        middle: "#45643a",
        light: "#66804a",
        highlight: "#91a566"
      }
    ];

    const colors = variants[seed % variants.length];

    ctx.save();

    ellipse(
      x + 21,
      y + 35,
      20,
      7,
      "rgba(20,27,18,0.30)"
    );

    ellipse(
      x + 21,
      y + 27,
      17,
      8,
      "rgba(18,30,19,0.20)"
    );

    ctx.strokeStyle = "#59442e";
    ctx.lineWidth = 3;

    ctx.beginPath();

    ctx.moveTo(x + 21, y + 29);
    ctx.lineTo(x + 14, y + 36);

    ctx.moveTo(x + 21, y + 29);
    ctx.lineTo(x + 28, y + 36);

    ctx.stroke();

    ctx.fillStyle = "#543c29";
    ctx.fillRect(x + 16, y + 16, 11, 20);

    ctx.fillStyle = "#795638";
    ctx.fillRect(x + 18, y + 18, 5, 16);

    ctx.fillStyle = "#a17a4f";
    ctx.fillRect(x + 19, y + 20, 2, 10);

    ctx.strokeStyle = "#60452e";
    ctx.lineWidth = 4;

    ctx.beginPath();

    ctx.moveTo(x + 20, y + 23);
    ctx.lineTo(x + 9, y + 12);

    ctx.moveTo(x + 22, y + 22);
    ctx.lineTo(x + 32, y + 11);

    ctx.stroke();

    circle(x + 20, y + 17, 19, colors.dark);
    circle(x + 8, y + 23, 12, colors.dark);
    circle(x + 32, y + 23, 12, colors.dark);
    circle(x + 20, y + 5, 11, colors.dark);

    circle(x + 17, y + 13, 14, colors.middle);
    circle(x + 29, y + 17, 12, colors.middle);
    circle(x + 8, y + 18, 11, colors.middle);
    circle(x + 20, y + 25, 13, colors.middle);

    circle(x + 14, y + 8, 8, colors.light);
    circle(x + 25, y + 9, 8, colors.light);
    circle(x + 7, y + 17, 6, colors.light);
    circle(x + 30, y + 19, 6, colors.light);

    circle(x + 13, y + 5, 4, colors.highlight);
    circle(x + 23, y + 6, 4, colors.highlight);
    circle(x + 6, y + 15, 3, colors.highlight);

    circle(x + 19, y + 17, 2, colors.dark);
    circle(x + 29, y + 25, 2, colors.dark);
    circle(x + 11, y + 25, 2, colors.dark);
    circle(x + 22, y + 28, 2, colors.light);

    ctx.restore();
  }

  // =========================================
  // ROCHERS
  // =========================================

  function drawRock(rock) {
    if (window.PixelArt && PixelArt.drawRock) {
      if (rock.kind === "iron" && PixelArt.drawIronOre) {
        PixelArt.drawIronOre(ctx, rock.x, rock.y, rock.x * 5 + rock.y * 11);
      } else {
        PixelArt.drawRock(ctx, rock.x, rock.y, rock.x * 5 + rock.y * 11);
      }
      return;
    }

    const x = rock.x * TILE;
    const y = rock.y * TILE;

    ctx.save();

    ellipse(
      x + 21,
      y + 34,
      19,
      7,
      "rgba(25,30,27,0.25)"
    );

    ctx.fillStyle = "#626a65";

    ctx.beginPath();

    ctx.moveTo(x + 4, y + 31);
    ctx.lineTo(x + 8, y + 15);
    ctx.lineTo(x + 19, y + 6);
    ctx.lineTo(x + 31, y + 11);
    ctx.lineTo(x + 38, y + 27);
    ctx.lineTo(x + 35, y + 34);

    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#a0a49a";

    ctx.beginPath();

    ctx.moveTo(x + 8, y + 15);
    ctx.lineTo(x + 19, y + 6);
    ctx.lineTo(x + 26, y + 19);
    ctx.lineTo(x + 16, y + 25);

    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#7e8780";

    ctx.beginPath();

    ctx.moveTo(x + 19, y + 6);
    ctx.lineTo(x + 31, y + 11);
    ctx.lineTo(x + 26, y + 19);

    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "rgba(45,52,48,0.4)";
    ctx.lineWidth = 1;

    ctx.beginPath();

    ctx.moveTo(x + 12, y + 26);
    ctx.lineTo(x + 20, y + 29);
    ctx.lineTo(x + 28, y + 25);

    ctx.stroke();

    ctx.restore();
  }

  // =========================================
  // BÂTIMENTS
  // =========================================

  function drawBuilding(building) {

    const x = building.x * TILE;
    const y = building.y * TILE;
    const type = building.type;

    ctx.save();

    ctx.fillStyle = "rgba(20,25,20,0.25)";
    ctx.fillRect(x + 4, y + 32, 32, 6);

    if (type === "floor") {

      ctx.fillStyle = "#96734e";
      ctx.fillRect(x + 2, y + 2, 36, 36);

      ctx.fillStyle = "#b18a5d";

      for (let i = 0; i < 3; i++) {
        ctx.fillRect(x + 3, y + 4 + i * 11, 34, 8);
      }

      ctx.strokeStyle = "#654b35";

      for (let i = 0; i < 3; i++) {
        ctx.strokeRect(x + 3, y + 4 + i * 11, 34, 8);
      }
    } else if (type === "wall") {

      ctx.fillStyle = "#65472f";
      ctx.fillRect(x + 2, y + 5, 36, 30);

      ctx.fillStyle = "#9c7147";

      ctx.fillRect(x + 4, y + 7, 32, 7);
      ctx.fillRect(x + 4, y + 17, 32, 7);
      ctx.fillRect(x + 4, y + 27, 32, 5);

      ctx.strokeStyle = "#513a29";
      ctx.strokeRect(x + 2, y + 5, 36, 30);

    } else if (type === "stoneWall") {

      ctx.fillStyle = "#747a74";
      ctx.fillRect(x + 2, y + 5, 36, 30);

      ctx.strokeStyle = "#4c554e";
      ctx.lineWidth = 1.5;

      ctx.strokeRect(x + 2, y + 5, 36, 30);

      ctx.beginPath();

      ctx.moveTo(x + 2, y + 19);
      ctx.lineTo(x + 38, y + 19);

      ctx.moveTo(x + 20, y + 5);
      ctx.lineTo(x + 20, y + 19);

      ctx.moveTo(x + 12, y + 19);
      ctx.lineTo(x + 12, y + 35);

      ctx.moveTo(x + 29, y + 19);
      ctx.lineTo(x + 29, y + 35);

      ctx.stroke();

    } else if (type === "door") {

      ctx.fillStyle = "#513a29";
      ctx.fillRect(x + 8, y + 3, 24, 35);

      ctx.fillStyle = "#997047";
      ctx.fillRect(x + 11, y + 5, 18, 31);

      ctx.strokeStyle = "#59402b";
      ctx.strokeRect(x + 11, y + 5, 18, 31);

      circle(x + 25, y + 21, 2, "#d4b36b");

    } else if (type === "bed") {

      ctx.fillStyle = "#60442e";
      ctx.fillRect(x + 5, y + 5, 30, 31);

      ctx.fillStyle = "#ddd3b7";
      ctx.fillRect(x + 8, y + 8, 24, 25);

      ctx.fillStyle = "#8295aa";
      ctx.fillRect(x + 8, y + 8, 24, 10);

      ctx.fillStyle = "#eee7d5";
      ctx.fillRect(x + 11, y + 10, 9, 6);

      ctx.strokeStyle = "#493522";
      ctx.strokeRect(x + 5, y + 5, 30, 31);

    } else if (type === "farmPlot") {
      ctx.fillStyle="#76563a";ctx.fillRect(x+2,y+5,36,31);
      ctx.fillStyle="#9b754b";
      for(let row=0;row<3;row++)ctx.fillRect(x+4,y+9+row*9,32,4);
      const growth=Math.max(0,Math.min(1,(building.growth||0)/100));
      const height=4+growth*12;
      ctx.fillStyle="#4d7b3d";
      for(let row=0;row<3;row++){
        for(let plant=0;plant<4;plant++){
          const px=x+7+plant*8,py=y+9+row*9;
          ctx.fillRect(px,py-height/2,3,height);
          ctx.fillRect(px-2,py-height/2+3,3,3);
        }
      }
      if(growth>=1){ctx.fillStyle="#d6b84f";for(let plant=0;plant<4;plant++)ctx.fillRect(x+7+plant*8,y+7,4,4);}
    } else if (type === "storage") {

      ctx.fillStyle = "#694a30";
      ctx.fillRect(x + 4, y + 8, 32, 27);

      ctx.fillStyle = "#a27a4d";
      ctx.fillRect(x + 6, y + 10, 28, 22);

      ctx.strokeStyle = "#543a25";
      ctx.strokeRect(x + 6, y + 10, 28, 22);

      ctx.beginPath();
      ctx.moveTo(x + 6, y + 21);
      ctx.lineTo(x + 34, y + 21);
      ctx.stroke();

    } else if (type === "campfire") {

      ctx.fillStyle = "#795638";

      ctx.beginPath();

      ctx.ellipse(
        x + 20,
        y + 25,
        16,
        9,
        0,
        0,
        Math.PI * 2
      );

      ctx.fill();

      ctx.fillStyle = "#d67a38";

      ctx.beginPath();

      ctx.moveTo(x + 20, y + 5);

      ctx.quadraticCurveTo(
        x + 34,
        y + 21,
        x + 20,
        y + 31
      );

      ctx.quadraticCurveTo(
        x + 6,
        y + 21,
        x + 20,
        y + 5
      );

      ctx.fill();

      ctx.fillStyle = "#edc66a";

      ctx.beginPath();

      ctx.moveTo(x + 20, y + 13);

      ctx.quadraticCurveTo(
        x + 27,
        y + 23,
        x + 20,
        y + 27
      );

      ctx.quadraticCurveTo(
        x + 13,
        y + 23,
        x + 20,
        y + 13
      );

      ctx.fill();

    } else if (type === "stove") {

      drawMachine(x, y, "#777d7c");

      ctx.fillStyle = "#353a39";

      ctx.beginPath();

      ctx.arc(x + 13, y + 15, 5, 0, Math.PI * 2);
      ctx.arc(x + 27, y + 15, 5, 0, Math.PI * 2);

      ctx.fill();

      ctx.fillStyle = "#c6c8bc";
      ctx.fillRect(x + 9, y + 26, 22, 7);

    } else if (type === "sawmill") {

      drawMachine(x, y, "#986b42");

      ctx.fillStyle = "#c49b65";
      ctx.fillRect(x + 7, y + 9, 26, 7);

      ctx.fillStyle = "#6b4a2d";
      ctx.fillRect(x + 8, y + 22, 24, 5);

      ctx.strokeStyle = "#4d3827";
      ctx.lineWidth = 2;

      ctx.beginPath();
      ctx.moveTo(x + 20, y + 8);
      ctx.lineTo(x + 20, y + 30);
      ctx.stroke();

    } else if (type === "stonecutter") {

      drawMachine(x, y, "#777d77");

      ctx.fillStyle = "#b1b5ad";

      ctx.beginPath();

      ctx.moveTo(x + 8, y + 27);
      ctx.lineTo(x + 12, y + 12);
      ctx.lineTo(x + 25, y + 8);
      ctx.lineTo(x + 33, y + 26);

      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "#4b514c";
      ctx.stroke();

    } else if (type === "loom") {

      ctx.fillStyle = "#785536";
      ctx.fillRect(x + 5, y + 5, 30, 31);

      ctx.strokeStyle = "#dfd2ad";
      ctx.lineWidth = 2;

      for (let i = 0; i < 5; i++) {

        ctx.beginPath();

        ctx.moveTo(x + 10 + i * 5, y + 8);
        ctx.lineTo(x + 10 + i * 5, y + 32);

        ctx.stroke();
      }

      ctx.strokeStyle = "#a8a0a0";

      ctx.beginPath();

      ctx.moveTo(x + 7, y + 17);
      ctx.lineTo(x + 33, y + 17);

      ctx.moveTo(x + 7, y + 25);
      ctx.lineTo(x + 33, y + 25);

      ctx.stroke();

    } else if (type === "tannery") {

      drawMachine(x, y, "#8c6744");

      ctx.fillStyle = "#b68b58";

      ctx.beginPath();

      ctx.ellipse(
        x + 20,
        y + 21,
        12,
        8,
        0,
        0,
        Math.PI * 2
      );

      ctx.fill();
      ctx.strokeStyle = "#5e412b";
      ctx.stroke();

    } else if (type === "refrigerator") {

      drawMachine(x, y, "#aebbc0");

      ctx.fillStyle = "#e4ecec";
      ctx.fillRect(x + 11, y + 7, 18, 26);

      ctx.strokeStyle = "#58696d";
      ctx.strokeRect(x + 11, y + 7, 18, 26);

      ctx.fillStyle = "#71868b";
      ctx.fillRect(x + 25, y + 13, 2, 6);

    } else if (type === "freezer") {

      drawMachine(x, y, "#91b5c5");

      ctx.fillStyle = "#d8edf2";
      ctx.fillRect(x + 8, y + 8, 24, 25);

      ctx.strokeStyle = "#496c7b";
      ctx.strokeRect(x + 8, y + 8, 24, 25);

      ctx.strokeStyle = "#5b9ab2";
      ctx.lineWidth = 2;

      ctx.beginPath();

      ctx.moveTo(x + 20, y + 12);
      ctx.lineTo(x + 20, y + 29);

      ctx.moveTo(x + 13, y + 20);
      ctx.lineTo(x + 27, y + 20);

      ctx.stroke();
    }

    ctx.restore();
  }

  function drawMachine(x, y, color) {

    ctx.fillStyle = "#493d30";
    ctx.fillRect(x + 4, y + 7, 32, 29);

    ctx.fillStyle = color;
    ctx.fillRect(x + 7, y + 5, 26, 27);

    ctx.strokeStyle = "#443c34";
    ctx.lineWidth = 1.5;

    ctx.strokeRect(x + 7, y + 5, 26, 27);
  }

  // =========================================
  // ANIMAUX
  // =========================================

  function drawAnimal(animal) {

    const x = animal.x * TILE;
    const y = animal.y * TILE;

    const type = animal.species;

    const styles = {

      deer: ["#a8794b", "#67482e", 1.15],
      boar: ["#756052", "#40352f", 1.15],
      rabbit: ["#c2b49b", "#827967", 0.75],
      fox: ["#bd703e", "#703f2b", 0.9]
    };

    const style = styles[type] || styles.rabbit;

    const bodyColor = style[0];
    const darkColor = style[1];
    const size = style[2];

    ctx.save();

    ctx.translate(x, y);
    ctx.scale(size, size);

    ellipse(0, 5, 11, 4, "rgba(0,0,0,0.22)");

    circle(
      -10,
      0,
      type === "rabbit" ? 3 : 4,
      darkColor
    );

    if (type === "fox") {

      ctx.fillStyle = "#e0d3bd";

      ctx.beginPath();

      ctx.ellipse(
        -10,
        0,
        7,
        3,
        -0.5,
        0,
        Math.PI * 2
      );

      ctx.fill();
    }

    ctx.fillStyle = bodyColor;

    ctx.beginPath();

    ctx.ellipse(
      0,
      0,
      10,
      6,
      0,
      0,
      Math.PI * 2
    );

    ctx.fill();

    circle(-2, -3, 3, "rgba(255,230,190,0.20)");
    circle(8, -3, 4.5, bodyColor);

    if (type === "rabbit") {

      ctx.fillStyle = bodyColor;

      ctx.beginPath();

      ctx.ellipse(
        6, -11, 2.5, 7,
        -0.2, 0, Math.PI * 2
      );

      ctx.ellipse(
        11, -11, 2.5, 7,
        0.2, 0, Math.PI * 2
      );

      ctx.fill();

      ctx.fillStyle = "#d99b9b";

      ctx.beginPath();

      ctx.ellipse(
        6, -11, 1, 5,
        -0.2, 0, Math.PI * 2
      );

      ctx.ellipse(
        11, -11, 1, 5,
        0.2, 0, Math.PI * 2
      );

      ctx.fill();

    } else if (type === "fox") {

      ctx.fillStyle = darkColor;

      ctx.beginPath();

      ctx.moveTo(6, -6);
      ctx.lineTo(7, -13);
      ctx.lineTo(12, -6);

      ctx.fill();

      ctx.beginPath();

      ctx.moveTo(11, -6);
      ctx.lineTo(15, -12);
      ctx.lineTo(16, -3);

      ctx.fill();

    } else if (type === "deer") {

      ctx.strokeStyle = "#59452f";
      ctx.lineWidth = 1.5;

      ctx.beginPath();

      ctx.moveTo(7, -6);
      ctx.lineTo(5, -12);
      ctx.lineTo(2, -15);

      ctx.moveTo(5, -12);
      ctx.lineTo(8, -15);

      ctx.moveTo(12, -6);
      ctx.lineTo(14, -12);
      ctx.lineTo(17, -15);

      ctx.moveTo(14, -12);
      ctx.lineTo(11, -15);

      ctx.stroke();
    }

    circle(12, -2, 1.5, darkColor);
    circle(9, -4, 1, "#171713");

    ctx.strokeStyle = darkColor;
    ctx.lineWidth = 2;

    ctx.beginPath();

    ctx.moveTo(-6, 3);
    ctx.lineTo(-7, 8);

    ctx.moveTo(-1, 3);
    ctx.lineTo(-1, 8);

    ctx.moveTo(5, 3);
    ctx.lineTo(6, 8);

    ctx.stroke();

    if (type === "deer") {
      circle(-3, -2, 1, "#e4c18c");
      circle(1, 1, 1, "#e4c18c");
    }

    ctx.restore();
  }

  // =========================================
  // COLONISTES
  // =========================================

  function drawColonist(c) {

    const x = c.x * TILE;
    const y = c.y * TILE;

    const a = c.appearance || {};
    const race = c.race || a.race || "human";

    const skin = a.skin || "#d6a17d";
    const hair = a.hair || "#49372e";
    const clothes = a.clothes || "#477bb5";
    const pants = a.pants || "#393d42";
    const shoes = a.shoes || "#59402f";

    const hairstyle = a.hairstyle || "short";
    const beard = a.beard || "none";

    const eyeColor = a.eyeColor || "#29231e";

    const selected =
      Colonists.getSelected()?.id === c.id;

    const walking = c.state === "moving";
    const working = c.state === "working";

    const animation = c.walkAnimation || 0;
    const workAnimation = c.workAnimation || 0;

    const step = walking
      ? Math.sin(animation) * 2.2
      : 0;

    const armSwing = walking
      ? Math.sin(animation) * 0.18
      : 0;

    ctx.save();

    // Ombre

    ellipse(
      x,
      y + 5,
      10,
      5,
      "rgba(0,0,0,0.32)"
    );

    // Sélection

    if (selected) {

      ctx.strokeStyle = "#e8c77d";
      ctx.lineWidth = 2;

      ctx.beginPath();

      ctx.ellipse(
        x,
        y + 2,
        14,
        8,
        0,
        0,
        Math.PI * 2
      );

      ctx.stroke();

      ctx.fillStyle = "rgba(232,199,125,0.10)";
      ctx.fill();
    }

    ctx.save();

    const idleBob = !walking && !working && c.state !== "sleeping"
      ? Math.sin(c.idleAnimation || 0) * 0.65
      : 0;
    ctx.translate(x, y + idleBob);
    ctx.scale(c.facing || 1, 1);

    // Jambes

    ctx.lineCap = "round";
    ctx.strokeStyle = pants;
    ctx.lineWidth = 4.5;

    ctx.beginPath();

    ctx.moveTo(-3, 1);
    ctx.lineTo(-5, 8 + step);

    ctx.stroke();

    ctx.beginPath();

    ctx.moveTo(3, 1);
    ctx.lineTo(5, 8 - step);

    ctx.stroke();

    // Chaussures

    ctx.strokeStyle = shoes;
    ctx.lineWidth = 3.5;

    ctx.beginPath();

    ctx.moveTo(-7, 9 + step);
    ctx.lineTo(-3, 9 + step);

    ctx.moveTo(3, 9 - step);
    ctx.lineTo(7, 9 - step);

    ctx.stroke();

    // Bras

    ctx.strokeStyle = clothes;
    ctx.lineWidth = 4;

    ctx.beginPath();

    ctx.moveTo(-6, -5);
    ctx.lineTo(-8, 2 + armSwing * 10);

    ctx.stroke();

    ctx.beginPath();

    ctx.moveTo(6, -5);
    ctx.lineTo(8, 2 - armSwing * 10);

    ctx.stroke();

    // Mains

    circle(-8, 3 + armSwing * 10, 2, skin);
    circle(8, 3 - armSwing * 10, 2, skin);

    // Corps

    ctx.fillStyle = "#282c27";

    ctx.beginPath();

    ctx.moveTo(-7, -7);
    ctx.lineTo(-5, -10);
    ctx.lineTo(5, -10);
    ctx.lineTo(7, -7);
    ctx.lineTo(7, 3);
    ctx.lineTo(4, 5);
    ctx.lineTo(-4, 5);
    ctx.lineTo(-7, 3);

    ctx.closePath();
    ctx.fill();

    // Vêtement

    ctx.fillStyle = clothes;

    ctx.beginPath();

    ctx.moveTo(-6, -7);
    ctx.lineTo(-4, -9);
    ctx.lineTo(4, -9);
    ctx.lineTo(6, -7);
    ctx.lineTo(6, 2);
    ctx.lineTo(4, 4);
    ctx.lineTo(-4, 4);
    ctx.lineTo(-6, 2);

    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.fillRect(-5, -1, 10, 4);

    ctx.fillStyle = "rgba(255,255,255,0.16)";
    ctx.fillRect(-4, -7, 2, 7);

    // Col

    ctx.fillStyle = "#d8cbb1";

    ctx.beginPath();

    ctx.moveTo(-3, -9);
    ctx.lineTo(0, -6);
    ctx.lineTo(3, -9);

    ctx.closePath();
    ctx.fill();

    // Ceinture

    ctx.fillStyle = "#59412d";
    ctx.fillRect(-5, 1, 10, 2);

    // Outil de travail

    if (working) {

      ctx.save();

      const swing =
        Math.sin(workAnimation) * 0.45;

      ctx.translate(8, -3);
      ctx.rotate(swing);

      ctx.strokeStyle = "#795638";
      ctx.lineWidth = 2.5;
      ctx.lineCap = "round";

      ctx.beginPath();

      ctx.moveTo(0, 5);
      ctx.lineTo(5, -7);

      ctx.stroke();

      ctx.fillStyle = "#aeb7b8";
      ctx.strokeStyle = "#535d5c";
      ctx.lineWidth = 1;

      ctx.beginPath();

      ctx.moveTo(2, -8);
      ctx.lineTo(8, -11);
      ctx.lineTo(12, -8);
      ctx.lineTo(7, -5);

      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    }

    // Cou

    ctx.fillStyle = skin;
    ctx.fillRect(-2, -12, 4, 4);

    // Forme de tête selon la race

    ctx.fillStyle = "#382d27";

    ctx.beginPath();

    if (race === "rocky") {

      ctx.moveTo(-6, -17);
      ctx.lineTo(-4, -22);
      ctx.lineTo(3, -23);
      ctx.lineTo(6, -18);
      ctx.lineTo(5, -11);
      ctx.lineTo(-4, -10);
      ctx.closePath();

    } else if (race === "insectoid") {

      ctx.ellipse(
        0,
        -15,
        6.5,
        6.5,
        0,
        0,
        Math.PI * 2
      );

    } else {

      ctx.ellipse(
        0,
        -15,
        6,
        6.5,
        0,
        0,
        Math.PI * 2
      );
    }

    ctx.fill();

    // Visage

    ctx.fillStyle = skin;

    ctx.beginPath();

    if (race === "rocky") {

      ctx.moveTo(-5, -17);
      ctx.lineTo(-3, -21);
      ctx.lineTo(3, -21);
      ctx.lineTo(5, -17);
      ctx.lineTo(4, -11);
      ctx.lineTo(-4, -11);
      ctx.closePath();

    } else if (race === "insectoid") {

      ctx.ellipse(
        0,
        -15,
        5.5,
        5.5,
        0,
        0,
        Math.PI * 2
      );

    } else {

      ctx.ellipse(
        0,
        -15,
        5,
        5.5,
        0,
        0,
        Math.PI * 2
      );
    }

    ctx.fill();

    // Ombre du visage

    ctx.fillStyle = "rgba(90,52,35,0.20)";

    ctx.beginPath();

    ctx.ellipse(
      0,
      -12.5,
      4,
      2,
      0,
      0,
      Math.PI
    );

    ctx.fill();

    // Oreilles sylvaines

    if (race === "sylvan") {

      ctx.fillStyle = skin;

      ctx.beginPath();

      ctx.moveTo(-4, -17);
      ctx.lineTo(-11, -20);
      ctx.lineTo(-5, -13);

      ctx.closePath();
      ctx.fill();

      ctx.beginPath();

      ctx.moveTo(4, -17);
      ctx.lineTo(11, -20);
      ctx.lineTo(5, -13);

      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "#668e53";
      ctx.lineWidth = 0.8;

      ctx.beginPath();

      ctx.moveTo(-5, -16);
      ctx.lineTo(-9, -19);

      ctx.moveTo(5, -16);
      ctx.lineTo(9, -19);

      ctx.stroke();
    }

    // Plaques minérales des Rocheux

    if (race === "rocky") {

      ctx.fillStyle = "#727c78";

      ctx.beginPath();

      ctx.moveTo(-5, -17);
      ctx.lineTo(-10, -19);
      ctx.lineTo(-7, -12);
      ctx.lineTo(-4, -13);

      ctx.closePath();
      ctx.fill();

      ctx.beginPath();

      ctx.moveTo(5, -17);
      ctx.lineTo(10, -19);
      ctx.lineTo(7, -12);
      ctx.lineTo(4, -13);

      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#d2d7cd";

      ctx.fillRect(-3, -20, 2, 2);
      ctx.fillRect(2, -19, 2, 2);

      ctx.strokeStyle = "#59625d";
      ctx.lineWidth = 0.8;

      ctx.beginPath();

      ctx.moveTo(-3, -13);
      ctx.lineTo(-1, -11);

      ctx.moveTo(2, -16);
      ctx.lineTo(3, -13);

      ctx.stroke();
    }

    // Antennes des Insectoïdes

    if (race === "insectoid") {

      ctx.strokeStyle = "#536d38";
      ctx.lineWidth = 1.5;

      ctx.beginPath();

      ctx.moveTo(-2, -20);
      ctx.quadraticCurveTo(-7, -27, -8, -29);

      ctx.moveTo(2, -20);
      ctx.quadraticCurveTo(7, -27, 8, -29);

      ctx.stroke();

      circle(-8, -29, 2, "#c8d77b");
      circle(8, -29, 2, "#c8d77b");

      circle(-8, -29, 0.8, "#f5e5a0");
      circle(8, -29, 0.8, "#f5e5a0");
    }

    // Cheveux : pas de cheveux pour les Insectoïdes

    if (race !== "insectoid" && hairstyle !== "none") {

      ctx.fillStyle = hair;

      if (hairstyle === "long") {

        ctx.fillRect(-5, -20, 3, 11);
        ctx.fillRect(3, -20, 3, 11);

        ellipse(0, -18, 5.7, 4, hair);

      } else if (hairstyle === "messy") {

        ellipse(0, -18, 6, 4, hair);

        circle(-4, -20, 2.5, hair);
        circle(0, -22, 2.5, hair);
        circle(4, -20, 2.5, hair);

      } else {

        ctx.beginPath();

        ctx.ellipse(
          0,
          -18,
          5.7,
          4,
          0,
          Math.PI,
          Math.PI * 2
        );

        ctx.fill();

        ctx.beginPath();

        ctx.moveTo(-5, -18);
        ctx.lineTo(-4, -21);
        ctx.lineTo(-1, -20);
        ctx.lineTo(1, -22);
        ctx.lineTo(4, -19);
        ctx.lineTo(5, -17);

        ctx.closePath();
        ctx.fill();
      }
    }
    // Barbe

    if (beard === "short") {

      ctx.fillStyle = hair;

      ctx.beginPath();

      ctx.ellipse(
        0,
        -11.8,
        3.8,
        1.7,
        0,
        0,
        Math.PI
      );

      ctx.fill();

    } else if (beard === "full") {

      ctx.fillStyle = hair;

      ctx.beginPath();

      ctx.moveTo(-4, -14);
      ctx.lineTo(-4, -11);
      ctx.lineTo(-2, -9);
      ctx.lineTo(0, -8.5);
      ctx.lineTo(2, -9);
      ctx.lineTo(4, -11);
      ctx.lineTo(4, -14);

      ctx.closePath();
      ctx.fill();
    }

    // Yeux

    if (race === "insectoid") {

      // Grands yeux composés

      circle(-2.5, -15, 2.1, "#536d38");
      circle(2.5, -15, 2.1, "#536d38");

      circle(-2.5, -15, 1.5, eyeColor);
      circle(2.5, -15, 1.5, eyeColor);

      circle(-3, -15.7, 0.6, "#fff3c1");
      circle(2, -15.7, 0.6, "#fff3c1");

    } else {

      ctx.fillStyle = eyeColor;

      ctx.fillRect(-2.5, -15, 1.3, 1.3);
      ctx.fillRect(1.3, -15, 1.3, 1.3);
    }

    // Nez

    if (race !== "insectoid") {
      circle(0, -13.5, 0.8, "#a66f54");
    }

    // Détails rocheux

    if (race === "rocky") {

      ctx.fillStyle = "rgba(230,235,225,0.45)";

      ctx.fillRect(-3, -18, 1, 2);
      ctx.fillRect(2, -17, 1, 2);

      ctx.fillStyle = "rgba(60,70,65,0.35)";

      ctx.fillRect(-2, -12, 4, 1);
    }

    ctx.restore();

    // Nom au-dessus du coloniste

    ctx.font = "bold 11px Arial";
    ctx.textAlign = "center";
    ctx.lineWidth = 3;

    ctx.strokeStyle = "rgba(20,25,20,0.9)";
    ctx.strokeText(c.name, x, y - 25);

    ctx.fillStyle = "#f3eddf";
    ctx.fillText(c.name, x, y - 25);

    ctx.restore();
  }

  // =========================================
  // CHEMINS
  // =========================================

  function drawPaths() {

    for (const c of Colonists.getAll()) {

      if (!c.path || c.path.length === 0) {
        continue;
      }

      ctx.strokeStyle = "#e8c878";
      ctx.lineWidth = 2;

      ctx.setLineDash([5, 5]);

      ctx.beginPath();

      ctx.moveTo(
        c.x * TILE,
        c.y * TILE
      );

      for (const point of c.path) {
        ctx.lineTo(
          point.x * TILE,
          point.y * TILE
        );
      }

      ctx.stroke();

      ctx.setLineDash([]);
    }
  }

  // =========================================
  // API PUBLIQUE
  // =========================================

  return {
    init,
    draw
  };

})();