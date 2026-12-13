
"use strict";

window.PixelArt = (() => {

  const TILE = 40;

  const ASSET = "assets/nature/";
  const imageCache = {};
  function sprite(name) {
    if (!imageCache[name]) {
      const img = new Image();
      img.src = ASSET + name;
      imageCache[name] = img;
    }
    const img = imageCache[name];
    return img.complete && img.naturalWidth > 0 ? img : null;
  }
  function drawTileSprite(ctx, name, x, y, frame = 0) {
    const img = sprite("tiles/" + name + ".png");
    if (!img) return false;
    const sx = frame * 16;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, sx, 0, 16, 16, x * TILE, y * TILE, TILE, TILE);
    ctx.restore();
    return true;
  }

  function seed(x, y, extra = 0) {
    let value = (
      Math.imul(x + 1, 374761393) +
      Math.imul(y + 1, 668265263) +
      Math.imul(extra + 1, 2246822519)
    ) | 0;
    value = Math.imul(value ^ (value >>> 13), 1274126177);
    return (value ^ (value >>> 16)) >>> 0;
  }

  function px(ctx, x, y, color, w = 2, h = w) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
  }

  function rect(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
  }

  // Palette proche d'un colony builder top-down soigné (verts doux, bois chaud)
  const PALETTES = {
    grass: {
      base: "#6d9a4e",
      dark: "#4f7a38",
      mid: "#7aab58",
      light: "#8fbc6a",
      blade: "#3f6a2e"
    },
    grassLight: {
      base: "#78a456",
      dark: "#568240",
      mid: "#86b462",
      light: "#9ac674",
      blade: "#457234"
    },
    grassDark: {
      base: "#5c8a42",
      dark: "#426c30",
      mid: "#6c9a50",
      light: "#7eac5e",
      blade: "#365a28"
    },
    dirt: {
      base: "#a88654",
      dark: "#7a5e3a",
      mid: "#b89864",
      light: "#c8aa74"
    },
    stone: {
      base: "#8a8e86",
      dark: "#5a6058",
      mid: "#9aa098",
      light: "#b4b8b0"
    }
  };

  // -------------------------------------------------
  // Sol : quasi uni, variation de teinte entre cases
  // -------------------------------------------------

  function drawGrass(ctx, x, y, variation = 0) {
    // Herbe plus douce : moins de pixels contrastés et une répartition stable
    // qui traverse les limites des cases sans créer de quadrillage visuel.
    const pal = PALETTES.grass;
    const ox = x * TILE, oy = y * TILE;
    rect(ctx, ox, oy, TILE, TILE, "#72a653");
    for (let i = 0; i < 10; i++) {
      const n = seed(x, y, variation + i * 31);
      const px0 = ox + 2 + (n % 18) * 2;
      const py0 = oy + 2 + ((n >>> 5) % 18) * 2;
      const colors = [pal.mid, "#80ad5b", pal.dark];
      rect(ctx, px0, py0, 2, 2, colors[(n >>> 11) % colors.length]);
    }
    // Quelques brins discrets, sans motif répétitif de dalle.
    const n = seed(x, y, variation + 91);
    if (n % 4 === 0) rect(ctx, ox + 9 + (n % 12), oy + 10 + ((n >>> 4) % 12), 2, 2, "#9abd70");
  }

  // Eau continue : le motif est ancré aux coordonnées du monde, pas aux cases.
  // Cela évite les coutures visibles entre les tuiles.
  function waterNoise(x, y, n = 0) {
    return seed(x, y, n) / 4294967295;
  }

  function drawWaterSurface(ctx, x, y, variation = 0) {
    const frame = Math.floor(Date.now() / 360) % 3;
    const img = sprite("tiles/water_frame_" + (frame + 1) + ".png");
    const ox = x * TILE, oy = y * TILE;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (img) {
      // Les trois images d'eau sont des textures complètes : on les adapte à une tuile.
      ctx.drawImage(img, ox, oy, TILE, TILE);
    } else {
      ctx.fillStyle = "#155574";
      ctx.fillRect(ox, oy, TILE, TILE);
      for (let i = 0; i < 4; i++) {
        const n = seed(x, y, 701 + i * 37);
        const px0 = ox + 2 + ((n + frame * (3 + i)) % 30);
        const py0 = oy + 4 + ((n >>> 6) % 32);
        ctx.fillStyle = "rgba(184,224,222,.72)";
        ctx.fillRect(px0, py0, 6, 2);
      }
    }
    ctx.restore();
  }

  function drawShoreEdge(ctx, x, y, edge = null) {
    if (!edge) return;
    const ox = x * TILE, oy = y * TILE;
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // Les PNG ont été extraits à une échelle proche de 3x :
    // on conserve leur ratio au lieu de les écraser dans un carré 40x40.
    const drawAt = (name, anchorX = .5, anchorY = .5, scale = 1 / 3) => {
      const img = sprite("tiles/" + name + ".png");
      if (!img) return false;
      const w = img.naturalWidth * scale;
      const h = img.naturalHeight * scale;
      ctx.drawImage(img, ox + TILE * anchorX - w * anchorX,
        oy + TILE * anchorY - h * anchorY, w, h);
      return true;
    };

    // Les côtés sont orientés par leur sprite dédié et restent à leur taille réelle.
    if (edge.top) drawAt("shore_top", .5, 0);
    if (edge.right) drawAt("shore_right", 1, .5);
    if (edge.bottom) drawAt("shore_bottom", .5, 1);
    if (edge.left) drawAt("shore_left", 0, .5);

    // Les coins sont dessinés en dernier pour ne pas être masqués par les côtés.
    if (edge.top && edge.left) drawAt("shore_top_left", 0, 0);
    if (edge.top && edge.right) drawAt("shore_top_right", 1, 0);
    if (edge.bottom && edge.left) drawAt("shore_bottom_left", 0, 1);
    if (edge.bottom && edge.right) drawAt("shore_bottom_right", 1, 1);

    // Petits éléments décoratifs : taille native réduite, placement local,
    // et apparition moins rare pour qu'ils soient réellement visibles.
    const n = seed(x, y, 1771);
    if ((n % 7) === 0) drawAt("wave_detail_" + (1 + (n % 3)), .5, .55, 1 / 3);
    if ((n % 13) === 0) drawAt("sparkle_" + (1 + (n % 3)), .5, .35, 1 / 3);
    if ((n % 23) === 0) drawAt("rock_detail", .5, .72, 1 / 3);
    if ((n % 31) === 0) drawAt("reeds_" + (1 + (n % 2)), .78, .72, 1 / 3);
    if ((n % 37) === 0) drawAt("lily_pad_" + (1 + (n % 3)), .28, .72, 1 / 3);
    ctx.restore();
  }

  function drawWater(ctx, x, y, edge = null) {
    drawWaterSurface(ctx, x, y, 0);
    drawShoreEdge(ctx, x, y, edge);
  }

  function drawPond(ctx, pond) {
    if (!pond) return false;
    const rx = Math.max(2, Math.floor(pond.rx));
    const ry = Math.max(2, Math.floor(pond.ry));
    const left = Math.round(pond.x - rx - 1), right = Math.round(pond.x + rx + 1);
    const top = Math.round(pond.y - ry - 1), bottom = Math.round(pond.y + ry + 1);
    const inside = (tx, ty) => {
      const nx = (tx - pond.x) / (rx + .1);
      const ny = (ty - pond.y) / (ry + .1);
      const wobble = (waterNoise(tx, ty, 71) - .5) * .18;
      return nx * nx + ny * ny + wobble < .94;
    };

    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        if (!inside(x, y)) continue;
        drawWaterSurface(ctx, x, y, 113);
        const edge = {
          top: !inside(x, y - 1),
          right: !inside(x + 1, y),
          bottom: !inside(x, y + 1),
          left: !inside(x - 1, y),
          topLeftLand: !inside(x - 1, y - 1),
          topRightLand: !inside(x + 1, y - 1),
          bottomLeftLand: !inside(x - 1, y + 1),
          bottomRightLand: !inside(x + 1, y + 1)
        };
        drawShoreEdge(ctx, x, y, edge);
      }
    }

    // Quelques détails discrets, dessinés sans réutiliser de mauvaises cases d'atlas.
    ctx.save();
    ctx.fillStyle = "rgba(46,111,63,.9)";
    const details = [
      [pond.x - 1, pond.y - 1], [pond.x + 2, pond.y + 1]
    ];
    for (const [dx, dy] of details) {
      if (!inside(dx, dy)) continue;
      const px0 = dx * TILE + 19, py0 = dy * TILE + 19;
      ctx.fillRect(px0 - 4, py0, 8, 3);
      ctx.fillRect(px0 - 2, py0 - 2, 4, 7);
      ctx.fillStyle = "rgba(125,190,115,.75)";
      ctx.fillRect(px0 - 1, py0 - 1, 2, 2);
      ctx.fillStyle = "rgba(46,111,63,.9)";
    }
    ctx.restore();
    return true;
  }

  function drawDirt(ctx, x, y) {
    const p = PALETTES.dirt;
    const ox = x * TILE;
    const oy = y * TILE;
    rect(ctx, ox, oy, TILE, TILE, p.base);
    const r = seed(x, y, 9);
    px(ctx, ox + 6 + (r % 8) * 2, oy + 8 + ((r >>> 3) % 8) * 2, p.dark, 4, 2);
    px(ctx, ox + 18 + ((r >>> 5) % 6) * 2, oy + 20 + ((r >>> 7) % 6) * 2, p.light, 2, 2);
  }

  function drawStone(ctx, x, y, variation = 0) {
    const ox=x*TILE, oy=y*TILE;
    // Terrain rocheux naturel posé sur l'herbe, sans bordure carrée de dalle.
    const palettes=[
      {shadow:"#34443a",dark:"#58645e",mid:"#89958b",light:"#b8c0b5",shine:"#d5d9cb"},
      {shadow:"#3c3a42",dark:"#66616b",mid:"#938b98",light:"#c0b8c2",shine:"#ded4df"},
      {shadow:"#3c4036",dark:"#686e5b",mid:"#92977a",light:"#bec29a",shine:"#dce0b7"}
    ];
    const c=palettes[Math.abs(variation)%palettes.length];
    // base mossy shadow and irregular boulder cluster
    rect(ctx,ox+5,oy+31,31,5,"rgba(23,31,22,.30)");
    rect(ctx,ox+8,oy+18,24,14,c.shadow);
    rect(ctx,ox+12,oy+11,19,21,c.dark);
    rect(ctx,ox+17,oy+7,13,20,c.dark);
    rect(ctx,ox+10,oy+17,25,12,c.mid);
    rect(ctx,ox+15,oy+12,15,12,c.light);
    rect(ctx,ox+19,oy+9,8,7,c.shine);
    rect(ctx,ox+8,oy+22,7,6,c.dark);
    rect(ctx,ox+29,oy+20,6,7,c.dark);
    // small cracks and moss
    px(ctx,ox+19,oy+19,c.mid,3,2);
    px(ctx,ox+26,oy+16,c.shine,2,2);
    px(ctx,ox+7,oy+29,"#6b8d45",5,2);
    px(ctx,ox+30,oy+30,"#6b8d45",4,2);
  }

  // -------------------------------------------------
  // Arbres ronds (style colony builder)
  // -------------------------------------------------

  function drawTree(ctx, x, y, variation = 0) {
    const oak = sprite("sprites/oak_tree_sheet.png");
    const pine = sprite("sprites/pine_tree_sheet.png");
    const usePine = Math.abs(variation) % 4 === 0;
    const img = usePine ? pine : oak;
    const frameCount = usePine ? 4 : 4;
    if (img) {
      const fw = usePine ? 24 : 32;
      const frame = Math.floor(Date.now() / 420 + variation) % frameCount;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = "rgba(20,28,16,.22)";
      ctx.fillRect(x * TILE + 7, y * TILE + 35, 26, 4);
      ctx.drawImage(img, frame * fw, 0, fw, 40,
        x * TILE + (TILE - fw) / 2, y * TILE, fw, 40);
      ctx.restore();
      return;
    }
    const ox=x*TILE, oy=y*TILE;
    rect(ctx,ox+10,oy+14,24,14,"#2a5a28"); rect(ctx,ox+14,oy+8,16,20,"#3e7a38");
    rect(ctx,ox+17,oy+24,6,12,"#6a4828");
  }

  function drawBush(ctx, x, y, variation = 0) {
    const name = variation % 2 ? "berry_bush.png" : "bush.png";
    const img = sprite("sprites/" + name);
    if (img) {
      ctx.save(); ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, x*TILE+12, y*TILE+20, 16, 16); ctx.restore(); return;
    }
    rect(ctx,x*TILE+10,y*TILE+20,20,12,"#3e7a38");
  }

  function drawRock(ctx, x, y, variation = 0) {
    const ox=x*TILE, oy=y*TILE;
    const palettes=[
      ["#343d43","#68747b","#929da0","#c1c8c0","#e0e1d4"],
      ["#3c3742","#706477","#9b8da0","#c2b8c5","#e2d9df"],
      ["#3c4035","#6d765b","#99a17a","#c3c99e","#e2e4bd"]
    ];
    const [outline,shadow,mid,light,shine]=palettes[Math.abs(variation)%palettes.length];
    // Ombre douce au sol, sans plaque ou carré de fond.
    ctx.fillStyle="rgba(20,27,19,.28)";
    ctx.beginPath(); ctx.ellipse(ox+20,oy+33,14,4,0,0,Math.PI*2); ctx.fill();
    // Contour polygonal irrégulier, construit en gros pixels nets.
    px(ctx,ox+9,oy+21,outline,6,9); px(ctx,ox+13,oy+14,outline,7,15);
    px(ctx,ox+19,oy+10,outline,10,17); px(ctx,ox+27,oy+16,outline,6,13);
    px(ctx,ox+31,oy+22,outline,3,7);
    px(ctx,ox+11,oy+22,shadow,7,7); px(ctx,ox+15,oy+16,shadow,14,14);
    px(ctx,ox+20,oy+12,mid,10,13); px(ctx,ox+15,oy+20,mid,15,9);
    px(ctx,ox+19,oy+15,light,10,8); px(ctx,ox+22,oy+12,shine,5,4);
    px(ctx,ox+13,oy+24,shadow,5,4); px(ctx,ox+28,oy+23,shadow,5,5);
    // Fissures, facettes et petits éclats.
    px(ctx,ox+18,oy+21,outline,2,5); px(ctx,ox+25,oy+19,mid,3,2);
    px(ctx,ox+17,oy+17,shine,3,2); px(ctx,ox+27,oy+27,light,2,2);
    // Quelques brins de mousse au pied, jamais de fond opaque.
    px(ctx,ox+7,oy+31,"#648b42",4,2); px(ctx,ox+29,oy+32,"#648b42",5,2);
  }

  function drawIronOre(ctx, x, y, variation = 0) {
    drawRock(ctx,x,y,variation);
    const ox=x*TILE, oy=y*TILE;
    // Distinct copper/rust coloured mineral seams.
    px(ctx,ox+17,oy+14,"#7f3e32",5,3);
    px(ctx,ox+18,oy+13,"#e39a61",4,2);
    px(ctx,ox+23,oy+21,"#a64f3b",6,4);
    px(ctx,ox+24,oy+20,"#efb071",3,2);
    px(ctx,ox+13,oy+24,"#a64f3b",4,3);
  }

  function drawFlower(ctx, x, y, color = "#e8d878") {
    const ox = x * TILE;
    const oy = y * TILE;
    px(ctx, ox + 18, oy + 18, "#c8a040", 4, 4);
    px(ctx, ox + 18, oy + 14, color, 4, 4);
    px(ctx, ox + 14, oy + 18, color, 4, 4);
    px(ctx, ox + 22, oy + 18, color, 4, 4);
    px(ctx, ox + 18, oy + 22, color, 4, 4);
  }

  // -------------------------------------------------
  // Entrée de grotte (falaise + ouverture noire)
  // -------------------------------------------------

  function drawCaveEntrance(ctx, x, y, variation = 0) {
    const ox = x * TILE;
    const oy = y * TILE;
    const stone = variation % 2 === 0
      ? { d: "#2c302c", b: "#5a564c", m: "#7a7268", l: "#9a9080", moss: "#4a6c34" }
      : { d: "#2a2e32", b: "#525860", m: "#6e7680", l: "#949ca4", moss: "#4a6c38" };

    // Ombre
    rect(ctx, ox - 6, oy + 30, 52, 8, "rgba(10,12,10,0.35)");

    // Falaise
    rect(ctx, ox - 6, oy - 4, 52, 28, stone.d);
    rect(ctx, ox - 2, oy - 2, 44, 24, stone.b);
    rect(ctx, ox + 2, oy + 0, 36, 18, stone.m);

    // Ouverture
    rect(ctx, ox + 10, oy + 6, 20, 26, stone.d);
    rect(ctx, ox + 12, oy + 10, 16, 24, "#050608");

    // Cadre
    rect(ctx, ox + 10, oy + 4, 20, 4, stone.l);
    rect(ctx, ox + 8, oy + 8, 4, 18, stone.b);
    rect(ctx, ox + 28, oy + 8, 4, 18, stone.b);

    // Mousse
    px(ctx, ox + 0, oy - 2, stone.moss, 6, 4);
    px(ctx, ox + 32, oy - 2, stone.moss, 6, 4);
    px(ctx, ox + 4, oy + 4, stone.moss, 4, 2);

    // Cailloux devant
    px(ctx, ox + 4, oy + 30, stone.d, 6, 4);
    px(ctx, ox + 30, oy + 30, stone.d, 6, 4);
    px(ctx, ox + 8, oy + 30, stone.l, 4, 2);
  }

  // -------------------------------------------------
  // Objets au sol
  // -------------------------------------------------

  function drawGroundItem(ctx, x, y, type, amount = 1) {
    const ox = x * TILE;
    const oy = y * TILE;
    rect(ctx, ox + 12, oy + 32, 16, 4, "rgba(12,14,12,0.28)");

    if (type === "wood") {
      rect(ctx, ox + 10, oy + 20, 20, 6, "#6a4428");
      rect(ctx, ox + 12, oy + 16, 16, 6, "#8a5e34");
      rect(ctx, ox + 14, oy + 14, 12, 4, "#a87848");
      px(ctx, ox + 16, oy + 18, "#c49860", 4, 2);
    } else if (type === "stone") {
      rect(ctx, ox + 12, oy + 18, 16, 12, "#5a6058");
      rect(ctx, ox + 14, oy + 16, 12, 10, "#8a9088");
      px(ctx, ox + 16, oy + 18, "#b0b8ae", 4, 4);
    } else if (type === "ironOre") {
      rect(ctx, ox + 12, oy + 18, 16, 12, "#4a4038");
      rect(ctx, ox + 14, oy + 16, 12, 10, "#7a5a48");
      px(ctx, ox + 16, oy + 18, "#b06048", 6, 4);
      px(ctx, ox + 18, oy + 22, "#d07858", 4, 2);
    } else if (type === "berries") {
      rect(ctx, ox + 14, oy + 20, 12, 8, "#3a582e");
      px(ctx, ox + 16, oy + 16, "#c04058", 4, 4);
      px(ctx, ox + 20, oy + 18, "#a03048", 4, 4);
      px(ctx, ox + 14, oy + 20, "#d85870", 4, 4);
    } else if (type === "rawMeat") {
      rect(ctx, ox + 12, oy + 18, 16, 12, "#8a4038");
      rect(ctx, ox + 14, oy + 16, 12, 10, "#b05850");
      px(ctx, ox + 16, oy + 18, "#d07870", 6, 4);
    } else if (type === "weapon") {
      rect(ctx, ox + 18, oy + 10, 4, 20, "#6a5030");
      rect(ctx, ox + 14, oy + 24, 12, 4, "#8a7048");
      rect(ctx, ox + 16, oy + 8, 8, 6, "#a0a8a8");
      px(ctx, ox + 18, oy + 6, "#c0c8c8", 4, 4);
    } else {
      rect(ctx, ox + 14, oy + 18, 12, 10, "#c0b488");
      rect(ctx, ox + 16, oy + 16, 8, 4, "#d8cc9c");
    }

    if (amount > 1) {
      ctx.fillStyle = "#fff4d8";
      ctx.font = "bold 9px monospace";
      ctx.textAlign = "right";
      ctx.fillText(String(amount), ox + 36, oy + 38);
    }
  }

  // -------------------------------------------------
  // Bâtiments (toits lisibles, style colony)
  // -------------------------------------------------

  function drawBuilding(ctx, building) {
    const ox = building.x * TILE;
    const oy = building.y * TILE;
    const type = building.type;

    rect(ctx, ox + 4, oy + 34, 32, 4, "rgba(16,20,16,0.28)");

    if (type === "farmPlot") {
      rect(ctx, ox + 2, oy + 5, 36, 31, "#4b3828");
      rect(ctx, ox + 4, oy + 7, 32, 27, "#79563a");
      for (let row = 0; row < 3; row++) {
        const y = oy + 11 + row * 8;
        rect(ctx, ox + 6, y, 28, 2, "#5b422e");
        const growth = Math.max(0, Math.min(1, (Number(building.growth) || 0) / 100));
        for (let plant = 0; plant < 5; plant++) {
          const x = ox + 8 + plant * 6;
          const height = Math.round(2 + growth * 8);
          rect(ctx, x + 1, y - height, 2, height + 1, growth > 0.65 ? "#4c8b3c" : "#6e8a43");
          if (growth > 0.8) {
            px(ctx, x - 1, y - height, "#8bb85a", 4, 2);
          }
        }
      }
      rect(ctx, ox + 3, oy + 4, 34, 2, "#9a764c");
    } else if (type === "floor") {
      // Plancher bois clair
      rect(ctx, ox + 0, oy + 0, 40, 40, "#6a4a30");
      rect(ctx, ox + 2, oy + 2, 36, 36, "#a07848");
      for (let i = 0; i < 4; i++) {
        rect(ctx, ox + 2, oy + 2 + i * 9, 36, 2, "#7a5838");
      }
      px(ctx, ox + 4, oy + 4, "#c09860", 4, 2);
    } else if (type === "wall") {
      // Mur bois + toit simple
      rect(ctx, ox + 2, oy + 10, 36, 26, "#5a3e28");
      rect(ctx, ox + 4, oy + 12, 32, 22, "#8a6040");
      // Lignes de planches
      rect(ctx, ox + 4, oy + 18, 32, 2, "#6a482e");
      rect(ctx, ox + 4, oy + 26, 32, 2, "#6a482e");
      // Toit
      rect(ctx, ox + 0, oy + 4, 40, 10, "#4a3020");
      rect(ctx, ox + 2, oy + 6, 36, 6, "#6a4430");
      px(ctx, ox + 6, oy + 8, "#8a6048", 4, 2);
    } else if (type === "stoneWall") {
      rect(ctx, ox + 2, oy + 8, 36, 28, "#4a504c");
      rect(ctx, ox + 4, oy + 10, 16, 12, "#7a827c");
      rect(ctx, ox + 20, oy + 10, 16, 12, "#6a7270");
      rect(ctx, ox + 4, oy + 22, 12, 12, "#6a706c");
      rect(ctx, ox + 16, oy + 22, 20, 12, "#808880");
      // Toit pierre
      rect(ctx, ox + 0, oy + 2, 40, 10, "#3a403c");
      rect(ctx, ox + 2, oy + 4, 36, 6, "#5a605c");
      px(ctx, ox + 6, oy + 12, "#a8b0a8", 4, 2);
    } else if (type === "door") {
      rect(ctx, ox + 8, oy + 4, 24, 32, "#3e2a1c");
      rect(ctx, ox + 10, oy + 6, 20, 28, "#8a6040");
      rect(ctx, ox + 12, oy + 8, 16, 24, "#a07848");
      rect(ctx, ox + 12, oy + 8, 16, 2, "#5a4028");
      rect(ctx, ox + 12, oy + 20, 16, 2, "#5a4028");
      px(ctx, ox + 24, oy + 20, "#d4b36b", 4, 4);
    } else if (type === "bed") {
      rect(ctx, ox + 4, oy + 8, 32, 28, "#4a3420");
      rect(ctx, ox + 6, oy + 10, 28, 24, "#d0c8b0");
      rect(ctx, ox + 6, oy + 10, 28, 10, "#6a8098");
      rect(ctx, ox + 10, oy + 12, 10, 6, "#e8e0cc");
    } else if (type === "storage") {
      rect(ctx, ox + 4, oy + 10, 32, 26, "#4a3420");
      rect(ctx, ox + 6, oy + 12, 28, 22, "#8a6040");
      rect(ctx, ox + 8, oy + 14, 24, 8, "#a07848");
      rect(ctx, ox + 8, oy + 24, 24, 8, "#a07848");
      rect(ctx, ox + 6, oy + 22, 28, 2, "#5a4028");
      px(ctx, ox + 18, oy + 16, "#d4b36b", 4, 2);
    } else if (type === "campfire") {
      rect(ctx, ox + 8, oy + 26, 24, 8, "#5a5040");
      px(ctx, ox + 6, oy + 28, "#7a7060", 6, 4);
      px(ctx, ox + 28, oy + 28, "#7a7060", 6, 4);
      rect(ctx, ox + 12, oy + 24, 16, 4, "#5a3e28");
      rect(ctx, ox + 16, oy + 12, 8, 14, "#d06828");
      rect(ctx, ox + 14, oy + 16, 12, 10, "#e88838");
      rect(ctx, ox + 18, oy + 10, 4, 8, "#f0c050");
      px(ctx, ox + 18, oy + 8, "#fff0a0", 4, 4);
    } else if (
      type === "stove" || type === "sawmill" ||
      type === "stonecutter" || type === "loom" || type === "research" || type === "researchBench"
    ) {
      const body = type === "sawmill" ? "#8a6040" : type === "loom" ? "#705030" : "#6a706e";
      rect(ctx, ox + 4, oy + 10, 32, 26, "#3a342c");
      rect(ctx, ox + 6, oy + 8, 28, 26, body);
      rect(ctx, ox + 8, oy + 10, 24, 6, "#9aa09a");
      if (type === "stove") {
        px(ctx, ox + 12, oy + 18, "#2a2e2c", 6, 6);
        px(ctx, ox + 22, oy + 18, "#2a2e2c", 6, 6);
        rect(ctx, ox + 10, oy + 28, 20, 4, "#b8bab0");
      } else if (type === "sawmill") {
        rect(ctx, ox + 8, oy + 18, 24, 4, "#c49b65");
        rect(ctx, ox + 18, oy + 14, 4, 16, "#4d3827");
      } else if (type === "stonecutter") {
        rect(ctx, ox + 10, oy + 16, 20, 12, "#a8aca4");
      } else if (type === "loom") {
        for (let i = 0; i < 5; i++) {
          rect(ctx, ox + 10 + i * 4, oy + 12, 2, 20, "#dfd2ad");
        }
      } else {
        rect(ctx, ox + 10, oy + 16, 20, 12, "#c8c4b0");
        px(ctx, ox + 14, oy + 18, "#4a6a88", 4, 4);
        px(ctx, ox + 22, oy + 18, "#4a6a88", 4, 4);
      }
    } else {
      rect(ctx, ox + 4, oy + 10, 32, 26, "#5a4a38");
      rect(ctx, ox + 6, oy + 12, 28, 22, "#8a7a60");
      rect(ctx, ox + 0, oy + 4, 40, 10, "#4a3a28");
      rect(ctx, ox + 2, oy + 6, 36, 6, "#6a5238");
    }
  }

  // -------------------------------------------------
  // Animaux
  // -------------------------------------------------

  // Planche unique : 8 colonnes (N, NE, E, SE, S, SW, W, NW)
  // et 8 lignes (humain, insectoïde, rocheux, sylvain, cerf, sanglier, lapin, renard).
  const DIRECTIONS_8 = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const CHARACTER_SHEET_PATH = "assets/7B5280CC-1992-4F11-99F8-CD8E1BA4C4FC.png";
  let characterSheet = null;
  let characterSheetReady = false;
  let characterSheetProcessing = false;

  function getCharacterSheet() {
    if (!characterSheet) {
      characterSheet = new Image();
      characterSheet.onload = () => {
        if (characterSheetProcessing) return;
        characterSheetProcessing = true;
        try {
          // L'image source a un fond noir : on rend transparent uniquement
          // le noir connecté aux bords, afin de préserver les contours sombres.
          const canvas = document.createElement("canvas");
          canvas.width = characterSheet.naturalWidth;
          canvas.height = characterSheet.naturalHeight;
          const sheetCtx = canvas.getContext("2d", { willReadFrequently: true });
          sheetCtx.drawImage(characterSheet, 0, 0);
          const image = sheetCtx.getImageData(0, 0, canvas.width, canvas.height);
          const { data, width, height } = image;
          const visited = new Uint8Array(width * height);
          const stack = new Int32Array(width * height);
          let count = 0;
          const add = (index) => {
            if (index < 0 || index >= width * height || visited[index]) return;
            const p = index * 4;
            if (data[p] > 22 || data[p + 1] > 22 || data[p + 2] > 22) return;
            visited[index] = 1;
            stack[count++] = index;
          };
          for (let x = 0; x < width; x++) { add(x); add((height - 1) * width + x); }
          for (let y = 0; y < height; y++) { add(y * width); add(y * width + width - 1); }
          while (count > 0) {
            const index = stack[--count];
            const p = index * 4;
            data[p + 3] = 0;
            const x = index % width;
            if (x > 0) add(index - 1);
            if (x + 1 < width) add(index + 1);
            if (index >= width) add(index - width);
            if (index + width < width * height) add(index + width);
          }
          sheetCtx.putImageData(image, 0, 0);
          const cleaned = new Image();
          cleaned.onload = () => {
            characterSheet = cleaned;
            characterSheetReady = true;
          };
          cleaned.src = canvas.toDataURL("image/png");
        } catch (error) {
          // Si le traitement du fond échoue, l'image originale reste utilisable.
          characterSheetReady = true;
        }
      };
      characterSheet.src = CHARACTER_SHEET_PATH;
    }
    return characterSheetReady && characterSheet && characterSheet.naturalWidth > 0
      ? characterSheet : null;
  }

  function direction8Of(entity) {
    const value = entity.direction8 ?? entity.direction ?? entity.lastDirection ?? entity.facing8;
    if (typeof value === "number" && Number.isFinite(value)) {
      if (entity.direction8 == null && value >= 0 && value <= 3) {
        const legacy = [6, 0, 4, 2];
        return legacy[Math.round(value)];
      }
      return ((Math.round(value) % 8) + 8) % 8;
    }
    const raw = String(value || "").toLowerCase();
    if (raw.includes("north") || raw.includes("haut")) {
      if (raw.includes("east") || raw.includes("droite")) return 1;
      if (raw.includes("west") || raw.includes("gauche")) return 7;
      return 0;
    }
    if (raw.includes("south") || raw.includes("bas")) {
      if (raw.includes("east") || raw.includes("droite")) return 3;
      if (raw.includes("west") || raw.includes("gauche")) return 5;
      return 4;
    }
    if (raw.includes("east") || raw.includes("right") || raw.includes("droite")) return 2;
    if (raw.includes("west") || raw.includes("left") || raw.includes("gauche")) return 6;
    return 4;
  }

  const directionalSpriteCache = Object.create(null);
  const spriteBoundsCache = new WeakMap();

  // Détecte les pixels réellement visibles dans un sprite PNG transparent.
  // Les marges variables des différentes directions ne doivent pas déplacer
  // la tête ou les pieds d'un colon d'une image à l'autre.
  function getSpriteAlphaBounds(img, sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight) {
    let entries = spriteBoundsCache.get(img);
    if (!entries) {
      entries = new Map();
      spriteBoundsCache.set(img, entries);
    }
    const key = [sx, sy, sw, sh].join(":");
    if (entries.has(key)) return entries.get(key);

    let bounds = { left: 0, top: 0, right: sw, bottom: sh };
    try {
      const canvas = document.createElement("canvas");
      canvas.width = sw;
      canvas.height = sh;
      const sample = canvas.getContext("2d", { willReadFrequently: true });
      if (!sample) return bounds;
      sample.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      const pixels = sample.getImageData(0, 0, sw, sh).data;
      let left = sw, top = sh, right = -1, bottom = -1;
      for (let py = 0; py < sh; py++) {
        for (let px = 0; px < sw; px++) {
          if (pixels[(py * sw + px) * 4 + 3] <= 8) continue;
          if (px < left) left = px;
          if (px > right) right = px;
          if (py < top) top = py;
          if (py > bottom) bottom = py;
        }
      }
      if (right >= left && bottom >= top) {
        bounds = { left, top, right: right + 1, bottom: bottom + 1 };
      }
    } catch (error) {
      // Un canvas non lisible ne doit jamais empêcher l'affichage du sprite.
    }
    entries.set(key, bounds);
    return bounds;
  }

  // Dessine la partie visible d'une image avec un point d'ancrage aux pieds.
  // La taille conserve l'échelle originale : seules les marges transparentes
  // sont ignorées et toutes les directions reposent sur la même ligne de sol.
  function drawTrimmedSprite(ctx, img, sx, sy, sw, sh, x, groundY, frameHeight) {
    const bounds = getSpriteAlphaBounds(img, sx, sy, sw, sh);
    const scale = frameHeight / sh;
    const visibleWidth = (bounds.right - bounds.left) * scale;
    const visibleHeight = (bounds.bottom - bounds.top) * scale;
    if (visibleWidth <= 0 || visibleHeight <= 0) return false;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      img,
      sx + bounds.left, sy + bounds.top,
      bounds.right - bounds.left, bounds.bottom - bounds.top,
      Math.round(x - visibleWidth / 2),
      Math.round(groundY - visibleHeight),
      Math.round(visibleWidth), Math.round(visibleHeight)
    );
    return true;
  }

  // Sprites découpés individuellement : centrage horizontal sur la silhouette,
  // ancrage vertical commun au niveau des pieds.
  function drawDirectionalSprite(ctx, collection, species, direction, x, groundY, targetHeight) {
    const facing = DIRECTIONS_8[direction] || "S";
    const key = collection + "/" + species + "/" + facing;
    let img = directionalSpriteCache[key];
    if (!img) {
      img = new Image();
      img.src = "assets/" + key + ".png";
      directionalSpriteCache[key] = img;
    }
    if (!img.complete || !img.naturalWidth) return false;
    return drawTrimmedSprite(
      ctx, img, 0, 0, img.naturalWidth, img.naturalHeight,
      x, groundY, targetHeight
    );
  }

  // Planche historique conservée comme solution de repli si un fichier directionnel manque.
  function drawSheetCell(ctx, row, direction, x, y, targetHeight) {
    const img = getCharacterSheet();
    if (!img) return false;
    const cellWidth = img.naturalWidth / 8;
    const cellHeight = img.naturalHeight / 8;
    const height = targetHeight;
    const width = cellWidth * (height / cellHeight);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      img,
      direction * cellWidth, row * cellHeight, cellWidth, cellHeight,
      Math.round(x - width / 2), Math.round(y - height / 2),
      Math.round(width), Math.round(height)
    );
    return true;
  }

  function drawAnimal(ctx, animal) {
    const x = Math.round(animal.x * TILE + TILE / 2);
    const y = Math.round(animal.y * TILE + TILE / 2);
    const type = String(animal.species || "rabbit").toLowerCase();
    const rows = { deer: 4, boar: 5, rabbit: 6, fox: 7 };
    const row = rows[type] ?? rows.rabbit;
    const direction = direction8Of(animal);
    ctx.save();
    ctx.fillStyle = "rgba(25,35,27,.22)";
    ctx.beginPath();
    ctx.ellipse(x, y + 12, 12, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    if (!drawDirectionalSprite(ctx, "animals_8", type, direction, x, y, 52) &&
        !drawSheetCell(ctx, row, direction, x, y, 52)) {
      // Petit repère provisoire pendant le chargement des sprites.
      px(ctx, x - 5, y - 4, "#a9784b", 10, 8);
    }
    ctx.restore();
  }

  function drawColonist(ctx, c) {
    const raceRaw = String(c.race || (c.appearance && c.appearance.race) || "human").toLowerCase();
    const race = raceRaw.includes("insect") ? "insectoid" :
      (raceRaw.includes("rock") ? "rocky" :
      (raceRaw.includes("sylv") || raceRaw.includes("elf") ? "sylvan" : "human"));
    const rows = { human: 0, insectoid: 1, rocky: 2, sylvan: 3 };
    const row = rows[race] ?? 0;
    const direction = direction8Of(c);
    const x = Math.round(c.x * TILE + TILE / 2);
    const y = Math.round(c.y * TILE + TILE / 2);
    const selected = window.Colonists && Colonists.getSelected && Colonists.getSelected()?.id === c.id;
    ctx.save();
    ctx.fillStyle = "rgba(12,18,14,.32)";
    ctx.beginPath();
    ctx.ellipse(x, y + 15, 10, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    if (selected) {
      ctx.strokeStyle = "#f4d477";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(x, y + 14, 14, 5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Le bas de la silhouette rejoint l'ombre au sol, même si chaque PNG
    // possède une marge transparente différente en haut ou en bas.
    if (!drawDirectionalSprite(ctx, "colonists_8", race, direction, x, y + 15, 58) &&
        !drawSheetCell(ctx, row, direction, x, y - 4, 58)) {
      px(ctx, x - 5, y - 10, "#34302d", 10, 20);
      px(ctx, x - 4, y - 20, "#d5a17c", 8, 9);
    }
    ctx.restore();
  }

  return {
    TILE,
    PALETTES,
    seed,
    pixel: px,
    drawGrass,
    drawWater,
    drawShoreEdge,
    drawPond,
    drawDirt,
    drawStone,
    drawBush,
    drawRock,
    drawIronOre,
    drawTree,
    drawFlower,
    drawCaveEntrance,
    drawGroundItem,
    drawBuilding,
    drawAnimal,
    drawColonist
  };

})();
