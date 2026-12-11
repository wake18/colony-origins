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
    const phase = (t * 0.65 + seed(x, y, 13) % 10) % 6.28;

    // Surface uniforme : aucun dégradé ni contour ne redémarre aux limites des cases.
    // La couche bleue laisse voir le terrain déjà dessiné sous l'eau.
    ctx.fillStyle = "rgba(23, 103, 131, 0.66)";
    ctx.fillRect(ox, oy, TILE + 0.75, TILE + 0.75);

    // Variation organique très douce, sans motif carré.
    ctx.fillStyle = "rgba(91, 190, 190, 0.10)";
    const patchX = 5 + (seed(x, y, 21) % 23);
    const patchY = 5 + (seed(x, y, 22) % 23);
    ctx.beginPath();
    ctx.ellipse(ox + patchX, oy + patchY, 12, 8, phase * 0.15, 0, Math.PI * 2);
    ctx.fill();

    // Ondulations discrètes et reflets animés.
    ctx.save();
    ctx.globalAlpha = 0.42;
    ctx.strokeStyle = "#a9e8df";
    ctx.lineWidth = 1;
    const waveX = 7 + (seed(x, y, 31) % 18);
    const waveY = 9 + (seed(x, y, 32) % 18) + Math.sin(phase) * 1.5;
    ctx.beginPath();
    ctx.moveTo(ox + waveX - 4, oy + waveY);
    ctx.quadraticCurveTo(ox + waveX, oy + waveY - 2, ox + waveX + 5, oy + waveY);
    ctx.stroke();

    if ((seed(x, y, 47) % 4) === 0) {
      ctx.fillStyle = "rgba(220, 255, 246, 0.55)";
      const glintX = 6 + (seed(x, y, 48) % 25);
      const glintY = 6 + (seed(x, y, 49) % 25) + Math.sin(phase + 1) * 1.5;
      ctx.fillRect(ox + glintX, oy + glintY, 3, 1);
    }
    ctx.restore();

    ctx.fillStyle = "rgba(5, 39, 67, 0.035)";
    ctx.fillRect(ox, oy, TILE + 0.75, TILE + 0.75);
  }'''
s = s[:start] + water + s[end:]
p.write_text(s, encoding="utf-8")
