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

water = r'''  function drawWater(ctx, x, y, edge = null) {
    const ox = x * TILE, oy = y * TILE;
    const t = Date.now() / 1000;
    const phase = (t * 0.9 + seed(x, y, 13) % 10) % 6.28;

    // Couche translucide : le terrain reste visible sous l'eau.
    ctx.fillStyle = "rgba(23, 103, 131, 0.66)";
    ctx.fillRect(ox, oy, TILE + 0.75, TILE + 0.75);

    // Reflets diffus qui bougent doucement sous la surface.
    const shimmerX = 8 + (seed(x, y, 21) % 22) + Math.sin(phase) * 2;
    const shimmerY = 8 + (seed(x, y, 22) % 22) + Math.cos(phase) * 2;
    const glow = ctx.createRadialGradient(
      ox + shimmerX, oy + shimmerY, 1,
      ox + shimmerX, oy + shimmerY, 12
    );
    glow.addColorStop(0, "rgba(181, 244, 230, 0.18)");
    glow.addColorStop(1, "rgba(181, 244, 230, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(ox, oy, TILE, TILE);

    // Trois petites crêtes ondulantes animées à la surface.
    ctx.save();
    ctx.lineCap = "round";
    const drift = (t * 7 + (seed(x, y, 31) % 18)) % (TILE + 12);
    for (let i = 0; i < 3; i++) {
      const baseX = ((drift + i * 13) % (TILE + 8)) - 4;
      const baseY = 7 + ((seed(x, y, 32 + i) % 25));
      const sway = Math.sin(phase + i * 1.7) * 2;
      ctx.beginPath();
      ctx.moveTo(ox + baseX - 5, oy + baseY + sway);
      ctx.quadraticCurveTo(
        ox + baseX, oy + baseY - 2 + sway,
        ox + baseX + 6, oy + baseY + sway
      );
      ctx.strokeStyle = i === 1
        ? "rgba(218, 255, 246, 0.62)"
        : "rgba(157, 224, 218, 0.42)";
      ctx.lineWidth = i === 1 ? 1.5 : 1;
      ctx.stroke();
    }

    // Petits éclats de lumière qui glissent sur les crêtes.
    if ((seed(x, y, 47) % 3) === 0) {
      const glintX = (drift * 0.7 + seed(x, y, 48) % 20) % TILE;
      const glintY = 6 + (seed(x, y, 49) % 27) + Math.sin(phase + 1) * 1.5;
      ctx.fillStyle = "rgba(232, 255, 250, 0.7)";
      ctx.fillRect(ox + glintX, oy + glintY, 3, 1);
    }
    ctx.restore();

    // Bordure de rive uniquement au contact de la terre.
    if (edge) {
      ctx.save();
      const dark = "#164f78";
      const rim = "#8bd8e8";
      const foam = "#d1f4ef";
      const drawH = (bottom) => {
        const yy = oy + (bottom ? TILE - 5 : 0);
        ctx.fillStyle = dark; ctx.fillRect(ox, yy, TILE + 0.5, 5);
        ctx.fillStyle = rim; ctx.fillRect(ox, yy, TILE + 0.5, 2);
        ctx.fillStyle = foam;
        for (let i = 0; i < 5; i++) {
          const n = seed(x, y, i + (bottom ? 40 : 0));
          ctx.fillRect(ox + i * 9 + (n % 3), yy + 2, 5, 2);
        }
      };
      const drawV = (right) => {
        const xx = ox + (right ? TILE - 5 : 0);
        ctx.fillStyle = dark; ctx.fillRect(xx, oy, 5, TILE + 0.5);
        ctx.fillStyle = rim; ctx.fillRect(xx, oy, 2, TILE + 0.5);
        ctx.fillStyle = foam;
        for (let i = 0; i < 5; i++) {
          const n = seed(x, y, i + (right ? 60 : 20));
          ctx.fillRect(xx + 2, oy + i * 9 + (n % 3), 2, 5);
        }
      };
      if (edge.top) drawH(false);
      if (edge.bottom) drawH(true);
      if (edge.left) drawV(false);
      if (edge.right) drawV(true);
      ctx.restore();
    }
  }'''
s = s[:start] + water + s[end:]
p.write_text(s, encoding="utf-8")
