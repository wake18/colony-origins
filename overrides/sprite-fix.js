/* Ajustement des sprites pour l'affichage mobile. */
(() => {
  function applySpriteSizing() {
    if (!window.PixelArt || window.PixelArt.__sizingAdjusted) return false;

    const drawAnimal = window.PixelArt.drawAnimal;
    const drawColonist = window.PixelArt.drawColonist;
    if (typeof drawAnimal !== "function" || typeof drawColonist !== "function") return false;

    const TILE = window.PixelArt.TILE || 40;

    window.PixelArt.drawAnimal = function(ctx, animal) {
      const cx = Math.round(animal.x * TILE + TILE / 2);
      const cy = Math.round(animal.y * TILE + TILE / 2);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(0.78, 0.78);
      ctx.translate(-cx, -cy);
      drawAnimal(ctx, animal);
      ctx.restore();
    };

    window.PixelArt.drawColonist = function(ctx, colonist) {
      const cx = Math.round(colonist.x * TILE + TILE / 2);
      const cy = Math.round(colonist.y * TILE + TILE / 2);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(0.82, 0.82);
      ctx.translate(-cx, -cy);
      drawColonist(ctx, colonist);
      ctx.restore();
    };

    window.PixelArt.__sizingAdjusted = true;
    return true;
  }

  if (!applySpriteSizing()) {
    const timer = setInterval(() => {
      if (applySpriteSizing()) clearInterval(timer);
    }, 50);
    setTimeout(() => clearInterval(timer), 10000);
  }
})();
