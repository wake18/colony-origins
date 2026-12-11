from pathlib import Path

p = Path("site/js/pixelart.js")
s = p.read_text(encoding="utf-8")

# Réduction des sprites sans déplacer leur point d'ancrage.
s = s.replace(
    'const maxSize = { deer: 42, boar: 40, rabbit: 36, fox: 40 }[type];',
    'const maxSize = { deer: 34, boar: 32, rabbit: 29, fox: 32 }[type];'
)
s = s.replace("const maxH = 52;", "const maxH = 44;")

start = s.find("  function drawWater(ctx, x, y) {")
end = s.find("\n  function drawDirt", start)
if start < 0 or end < 0:
    raise SystemExit("Impossible de trouver drawWater dans pixelart.js")

water = r'''  function drawWater(ctx, x, y) {
    const ox = x * TILE, oy = y * TILE;
    const t = Date.now() / 1000;
    const phase = (t * 0.7 + seed(x, y, 13) % 10) % 6.28;

    // Bleu profond au centre, eau plus claire et translucide vers les rives.
    const depth = ctx.createLinearGradient(ox, oy, ox + TILE, oy + TILE);
    depth.addColorStop(0, "#287f9b");
    depth.addColorStop(0.48, "#176783");
    depth.addColorStop(1, "#124d70");
    ctx.fillStyle = depth;
    ctx.fillRect(ox, oy, TILE, TILE);

    const map = window.World && World.getMap ? World.getMap() : null;
    const isLand = (tx, ty) => {
      const row = map && map[ty];
      return !row || !row[tx] || row[tx].type !== "water";
    };

    // Liseré peu profond sur les côtés qui touchent la berge.
    ctx.fillStyle = "rgba(117, 218, 204, 0.48)";
    if (isLand(x - 1, y)) ctx.fillRect(ox, oy, 5, TILE);
    if (isLand(x + 1, y)) ctx.fillRect(ox + TILE - 5, oy, 5, TILE);
    if (isLand(x, y - 1)) ctx.fillRect(ox, oy, TILE, 5);
    if (isLand(x, y + 1)) ctx.fillRect(ox, oy + TILE - 5, TILE, 5);

    // Voile lumineux transparent, comme la lumière qui traverse l'eau.
    const sheen = ctx.createRadialGradient(
      ox + 11 + Math.sin(phase) * 3, oy + 9 + Math.cos(phase) * 3, 1,
      ox + 20, oy + 20, 27
    );
    sheen.addColorStop(0, "rgba(173, 246, 232, 0.24)");
    sheen.addColorStop(1, "rgba(83, 190, 195, 0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(ox, oy, TILE, TILE);

    // Petites ondulations décalées dans le temps.
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = "#b9f4e8";
    ctx.lineWidth = 1;
    const waveX = (seed(x, y, 31) % 18) + ((t * 8) % 22);
    const waveY = 10 + Math.sin(phase) * 5;
    ctx.beginPath();
    ctx.moveTo(ox + waveX - 5, oy + waveY);
    ctx.quadraticCurveTo(ox + waveX, oy + waveY - 2, ox + waveX + 6, oy + waveY);
    ctx.stroke();
    const glintX = (seed(x, y, 47) % 24) + ((t * 5) % 15);
    ctx.fillStyle = "#d8fff2";
    ctx.fillRect(ox + (glintX % 34), oy + 27 + Math.sin(phase + 1) * 2, 4, 1);
    ctx.restore();

    // Ombre bleutée sous la surface pour suggérer la profondeur.
    ctx.fillStyle = "rgba(5, 39, 67, 0.12)";
    ctx.fillRect(ox, oy, TILE, TILE);
  }'''
s = s[:start] + water + s[end:]
p.write_text(s, encoding="utf-8")
