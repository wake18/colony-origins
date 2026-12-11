"use strict";

window.Camera = (() => {

  let canvas = null;

  const TILE = 40;

  const camera = {
    x: 0,
    y: 0,
    zoom: 1,
    minZoom: 0.5,
    maxZoom: 2
  };

  // Zoom en crans nets pour éviter le flou de re-échantillonage.
  const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2];

  function snapZoom(value) {
    let best = ZOOM_STEPS[0];
    let bestDist = Math.abs(value - best);
    for (let i = 1; i < ZOOM_STEPS.length; i++) {
      const d = Math.abs(value - ZOOM_STEPS[i]);
      if (d < bestDist) {
        best = ZOOM_STEPS[i];
        bestDist = d;
      }
    }
    return best;
  }

  let pointers = new Map();
  let startPoint = null;
  let moved = false;
  let pinchDistance = 0;
  let tapHandler = null;
  let hudTapHandler = null;

  // Initialisation
  function init(targetCanvas) {

    canvas = targetCanvas;

    pointers.clear();

    camera.zoom = 1;

    // Centrer la caméra sur la colonie.
    camera.x =
      canvas.clientWidth / 2 - 100 * TILE;

    camera.y =
      canvas.clientHeight / 2 - 100 * TILE;

    canvas.addEventListener(
      "pointerdown",
      onPointerDown
    );

    canvas.addEventListener(
      "pointermove",
      onPointerMove
    );

    canvas.addEventListener(
      "pointerup",
      onPointerUp
    );

    canvas.addEventListener(
      "pointercancel",
      onPointerUp
    );

    return camera;
  }

  // Appui sur l'écran
  function onPointerDown(event) {

    event.preventDefault();

    if (canvas.setPointerCapture) {
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch (error) {
        // Certains navigateurs refusent la capture.
      }
    }

    const point = {
      x: event.clientX,
      y: event.clientY
    };

    pointers.set(event.pointerId, point);

    if (pointers.size === 1) {
      startPoint = point;
      moved = false;
    }

    if (pointers.size === 2) {

      const points = [...pointers.values()];

      pinchDistance = distance(
        points[0],
        points[1]
      );

      moved = true;
    }
  }

  // Mouvement du doigt
  function onPointerMove(event) {

    if (!pointers.has(event.pointerId)) return;

    event.preventDefault();

    const previous = pointers.get(event.pointerId);

    const current = {
      x: event.clientX,
      y: event.clientY
    };

    pointers.set(event.pointerId, current);

    // Déplacement avec un doigt
    if (pointers.size === 1) {

      if (
        startPoint &&
        distance(startPoint, current) > 7
      ) {
        moved = true;
      }

      if (moved) {

        camera.x += current.x - previous.x;
        camera.y += current.y - previous.y;

      }
    }

    // Zoom avec deux doigts
    if (pointers.size === 2) {

      const points = [...pointers.values()];

      const center = midpoint(
        points[0],
        points[1]
      );

      const newDistance = distance(
        points[0],
        points[1]
      );

      if (pinchDistance > 0) {

        zoomAt(
          center.x,
          center.y,
          camera.zoom * newDistance / pinchDistance
        );

      }

      pinchDistance = newDistance;
    }
  }

  // Relâchement du doigt
  function onPointerUp(event) {

    if (!pointers.has(event.pointerId)) return;

    const wasSingle = pointers.size === 1;
    const wasTap = wasSingle && !moved;

    const point = pointers.get(event.pointerId);

    pointers.delete(event.pointerId);

    if (wasTap && point && tapHandler) {

      const rect = canvas.getBoundingClientRect();

      const tapX = point.x - rect.left;
      const tapY = point.y - rect.top;

      // L'interface dessinée sur la carte peut intercepter les appuis.
      const hudHandled = hudTapHandler
        ? hudTapHandler(tapX, tapY)
        : false;

      if (!hudHandled) {
        tapHandler(tapX, tapY);
      }
    }

    if (pointers.size === 1) {

      startPoint = [...pointers.values()][0];
      moved = true;

    } else {

      // Fin du pinch : accrocher le zoom à un cran net
      if (pinchDistance > 0 && canvas) {
        const rect = canvas.getBoundingClientRect();
        const cx = rect.width / 2;
        const cy = rect.height / 2;
        zoomAt(cx, cy, camera.zoom, true);
      }

      startPoint = null;
      pinchDistance = 0;

    }
  }

  // Distance entre deux points
  function distance(a, b) {

    return Math.hypot(
      a.x - b.x,
      a.y - b.y
    );
  }

  // Centre entre deux doigts
  function midpoint(a, b) {

    return {
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2
    };
  }

  // Zoom autour d'un point
  function zoomAt(x, y, newZoom, doSnap = false) {

    const worldX =
      (x - camera.x) / camera.zoom;

    const worldY =
      (y - camera.y) / camera.zoom;

    let z = Math.max(
      camera.minZoom,
      Math.min(camera.maxZoom, newZoom)
    );

    if (doSnap) z = snapZoom(z);

    camera.zoom = z;
    camera.x = x - worldX * camera.zoom;
    camera.y = y - worldY * camera.zoom;
  }

  // Coordonnées écran vers monde
  function screenToWorld(x, y) {

    return {
      x: (x - camera.x) / camera.zoom,
      y: (y - camera.y) / camera.zoom
    };
  }

  // Coordonnées écran vers case
  function screenToTile(x, y) {

    const position = screenToWorld(x, y);

    return {
      x: Math.floor(position.x / TILE),
      y: Math.floor(position.y / TILE)
    };
  }

  // Coordonnées monde vers écran
  function worldToScreen(x, y) {

    return {
      x: x * camera.zoom + camera.x,
      y: y * camera.zoom + camera.y
    };
  }

  // Position de la caméra
  function setPosition(x, y) {

    camera.x = x;
    camera.y = y;
  }

  // Recentrer la vue sur une position de colon.
  function centerOnTile(tileX, tileY) {
    if (!canvas) return;
    camera.x = canvas.clientWidth / 2 - (tileX * TILE + TILE / 2) * camera.zoom;
    camera.y = canvas.clientHeight / 2 - (tileY * TILE + TILE / 2) * camera.zoom;
  }

  // Modifier le zoom
  function setZoom(value) {

    camera.zoom = snapZoom(Math.max(
      camera.minZoom,
      Math.min(camera.maxZoom, value)
    ));

    return camera.zoom;
  }

  // Enregistrer un clic
  function onTap(callback) {

    tapHandler = callback;
  }

  // Enregistrer les appuis destinés aux éléments d'interface sur la carte.
  function onHudTap(callback) {
    hudTapHandler = callback;
  }

  // État actuel de la caméra
  function getState() {

    return camera;
  }

  return {

    init,
    screenToWorld,
    screenToTile,
    worldToScreen,
    setPosition,
    centerOnTile,
    setZoom,
    zoomAt,
    onTap,
    onHudTap,
    getState

  };

})();