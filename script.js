(() => {
  "use strict";

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  const countElement = document.getElementById("connected-count");
  const statusElement = document.getElementById("status-text");
  const phaseElement = document.getElementById("phase-number");
  const continueButton = document.getElementById("continue-button");
  const resetButton = document.getElementById("reset-button");

  const WORLD_WIDTH = 960;
  const WORLD_HEIGHT = 500;
  const CELL_SIZE = 82;
  const CELL_GAP = 12;
  const GRID_SIZE = CELL_SIZE * 3 + CELL_GAP * 2;
  const GRID_X = (WORLD_WIDTH - GRID_SIZE) / 2;
  const GRID_Y = (WORLD_HEIGHT - GRID_SIZE) / 2;
  const PORT_LENGTH = 33;
  const DIRECTIONS = [
    { x: 0, y: -1, opposite: 2 },
    { x: 1, y: 0, opposite: 3 },
    { x: 0, y: 1, opposite: 0 },
    { x: -1, y: 0, opposite: 1 }
  ];

  const shapeLayout = [
    [["N", "E"], ["E", "W"], ["S", "W"]],
    [["E", "W"], ["E", "W"], ["E", "W"]],
    [["W", "N"], ["E", "W"], ["S", "E"]]
  ];

  let tiles = [];
  let connectedOrder = [];
  let connectedSet = new Set();
  let isSolved = false;
  let victoryStartedAt = 0;
  let phase = 1;
  let canvasWidth = 0;
  let canvasHeight = 0;
  let pixelRatio = 1;
  let worldScale = 1;
  let worldOffsetX = 0;
  let worldOffsetY = 0;

  const directionNames = { N: 0, E: 1, S: 2, W: 3 };

  function makeTiles() {
    tiles = [];
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 3; col += 1) {
        const basePorts = shapeLayout[row][col].map((name) => directionNames[name]);
        const rotation = row === 1 ? 1 : (row + col + phase) % 4;
        tiles.push({
          row,
          col,
          basePorts,
          rotation,
          visualAngle: rotation * 90,
          animating: false,
          animFrom: 0,
          animTo: 0,
          animStartedAt: 0
        });
      }
    }
    victoryStartedAt = 0;
    isSolved = false;
    evaluateCircuit();
  }

  function portsFor(tile) {
    return tile.basePorts.map((direction) => (direction + tile.rotation) % 4);
  }

  function tileAt(row, col) {
    if (row < 0 || row > 2 || col < 0 || col > 2) return null;
    return tiles[row * 3 + col];
  }

  function evaluateCircuit() {
    connectedOrder = [];
    connectedSet = new Set();
    const first = tileAt(1, 0);

    if (first && portsFor(first).includes(3)) {
      const queue = [first];
      connectedSet.add(first);
      while (queue.length) {
        const tile = queue.shift();
        connectedOrder.push(tile);
        for (const direction of portsFor(tile)) {
          const vector = DIRECTIONS[direction];
          const neighbor = tileAt(tile.row + vector.y, tile.col + vector.x);
          if (!neighbor || connectedSet.has(neighbor)) continue;
          if (portsFor(neighbor).includes(vector.opposite)) {
            connectedSet.add(neighbor);
            queue.push(neighbor);
          }
        }
      }
    }

    const rightTile = tileAt(1, 2);
    const solvedNow = connectedSet.has(rightTile) && portsFor(rightTile).includes(1);
    if (solvedNow && !isSolved) victoryStartedAt = performance.now();
    if (!solvedNow) victoryStartedAt = 0;
    isSolved = solvedNow;

    countElement.textContent = String(connectedSet.size);
    statusElement.textContent = isSolved
      ? "Exit powered"
      : connectedSet.size
        ? "Signal flowing"
        : "Not connected";
    statusElement.classList.toggle("is-solved", isSolved);
    continueButton.disabled = !isSolved;
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    canvasWidth = rect.width;
    canvasHeight = rect.height;
    pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(canvasWidth * pixelRatio);
    canvas.height = Math.round(canvasHeight * pixelRatio);
    worldScale = Math.min(canvasWidth / WORLD_WIDTH, canvasHeight / WORLD_HEIGHT);
    worldOffsetX = (canvasWidth - WORLD_WIDTH * worldScale) / 2;
    worldOffsetY = (canvasHeight - WORLD_HEIGHT * worldScale) / 2;
  }

  function roundedRect(context, x, y, width, height, radius) {
    context.beginPath();
    context.roundRect(x, y, width, height, radius);
  }

  function glowLine(context, color, width, blur) {
    context.strokeStyle = color;
    context.lineWidth = width;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.shadowColor = color;
    context.shadowBlur = blur;
  }

  function drawBackground(time) {
    const gradient = ctx.createRadialGradient(480, 244, 30, 480, 244, 540);
    gradient.addColorStop(0, "rgba(12, 38, 58, 0.18)");
    gradient.addColorStop(1, "rgba(3, 12, 23, 0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    ctx.save();
    ctx.strokeStyle = "rgba(54, 116, 151, 0.075)";
    ctx.lineWidth = 1;
    for (let x = 26; x < WORLD_WIDTH; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, WORLD_HEIGHT);
      ctx.stroke();
    }
    for (let y = 16; y < WORLD_HEIGHT; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WORLD_WIDTH, y);
      ctx.stroke();
    }
    ctx.restore();

    const pulse = .5 + .5 * Math.sin(time / 1000);
    ctx.save();
    ctx.strokeStyle = "rgba(44, 131, 167, 0.2)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(32, 63);
    ctx.lineTo(115, 63);
    ctx.lineTo(132, 80);
    ctx.lineTo(132, 116);
    ctx.lineTo(164, 116);
    ctx.moveTo(796, 81);
    ctx.lineTo(850, 81);
    ctx.lineTo(867, 98);
    ctx.lineTo(928, 98);
    ctx.moveTo(41, 410);
    ctx.lineTo(95, 410);
    ctx.lineTo(112, 393);
    ctx.lineTo(112, 370);
    ctx.moveTo(810, 410);
    ctx.lineTo(862, 410);
    ctx.lineTo(879, 393);
    ctx.lineTo(928, 393);
    ctx.stroke();

    for (const [x, y] of [[132, 116], [867, 98], [112, 370], [879, 393]]) {
      ctx.beginPath();
      ctx.arc(x, y, 2 + pulse * .7, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(58, 196, 233, .46)";
      ctx.shadowColor = "#4fd7ff";
      ctx.shadowBlur = 7 + pulse * 3;
      ctx.fill();
    }
    ctx.restore();
  }

  function cellCenter(tile) {
    return {
      x: GRID_X + tile.col * (CELL_SIZE + CELL_GAP) + CELL_SIZE / 2,
      y: GRID_Y + tile.row * (CELL_SIZE + CELL_GAP) + CELL_SIZE / 2
    };
  }

  function drawPowerAndExit(time) {
    const first = tileAt(1, 0);
    const firstPowered = connectedSet.has(first);
    const exitPowered = isSolved;
    const centerY = cellCenter(first).y;
    const cellLeft = GRID_X;
    const cellRight = GRID_X + 2 * (CELL_SIZE + CELL_GAP) + CELL_SIZE;
    const pulse = .65 + Math.sin(time / 170) * .2;

    ctx.save();
    glowLine(ctx, firstPowered ? "rgba(66, 218, 255, .92)" : "rgba(57, 134, 168, .55)", 2, firstPowered ? 12 : 4);
    ctx.beginPath();
    ctx.moveTo(228, centerY);
    ctx.lineTo(cellLeft - 7, centerY);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.arc(211, centerY, 18, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(10, 30, 46, .96)";
    ctx.shadowColor = firstPowered ? "#4ddfff" : "#1f8cb0";
    ctx.shadowBlur = firstPowered ? 23 : 12;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = firstPowered ? "rgba(83, 226, 255, .82)" : "rgba(73, 157, 190, .44)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(211, centerY, 11, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(93, 204, 233, .28)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(213, centerY - 7);
    ctx.lineTo(208, centerY + 1);
    ctx.lineTo(212, centerY + 1);
    ctx.lineTo(209, centerY + 7);
    ctx.strokeStyle = firstPowered ? "#a4f5ff" : "#5fbbd6";
    ctx.lineWidth = 1.8;
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.restore();

    const exitStart = cellRight + 7;
    ctx.save();
    glowLine(ctx, exitPowered ? "rgba(97, 247, 177, .98)" : "rgba(57, 134, 168, .46)", 2, exitPowered ? 14 : 4);
    ctx.beginPath();
    ctx.moveTo(exitStart, centerY);
    ctx.lineTo(749, centerY);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    roundedRect(ctx, 749, centerY - 19, 38, 38, 10);
    ctx.fillStyle = exitPowered ? "rgba(50, 207, 135, .2)" : "rgba(16, 33, 49, .96)";
    ctx.shadowColor = exitPowered ? "#65ffb3" : "#1e6177";
    ctx.shadowBlur = exitPowered ? 31 : 9;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = exitPowered ? "rgba(105, 255, 184, .9)" : "rgba(75, 145, 169, .4)";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    roundedRect(ctx, 758, centerY - 11, 20, 22, 6);
    ctx.strokeStyle = exitPowered ? `rgba(144, 255, 204, ${pulse})` : "rgba(103, 158, 177, .62)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(774, centerY, 1.8, 0, Math.PI * 2);
    ctx.fillStyle = exitPowered ? "#b5ffd8" : "#85a4b2";
    ctx.fill();
    ctx.restore();

    if (exitPowered) {
      const ring = 24 + Math.sin(time / 180) * 2;
      ctx.save();
      ctx.beginPath();
      ctx.arc(768, centerY, ring, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(92, 250, 171, .18)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }

  }

  function portsWithRotation(tile) {
    return tile.basePorts.map((direction) => (direction + tile.rotation) % 4);
  }

  function connectedNeighbor(tile, direction) {
    const vector = DIRECTIONS[direction];
    const neighbor = tileAt(tile.row + vector.y, tile.col + vector.x);
    return neighbor && portsWithRotation(neighbor).includes(vector.opposite) ? neighbor : null;
  }

  function drawMatchedLinks(time) {
    for (const tile of tiles) {
      const center = cellCenter(tile);
      for (const direction of [1, 2]) {
        const neighbor = connectedNeighbor(tile, direction);
        if (!neighbor) continue;
        const neighborCenter = cellCenter(neighbor);
        const start = {
          x: center.x + DIRECTIONS[direction].x * PORT_LENGTH,
          y: center.y + DIRECTIONS[direction].y * PORT_LENGTH
        };
        const end = {
          x: neighborCenter.x - DIRECTIONS[direction].x * PORT_LENGTH,
          y: neighborCenter.y - DIRECTIONS[direction].y * PORT_LENGTH
        };
        const isLive = connectedSet.has(tile) && connectedSet.has(neighbor);
        const wave = .5 + .5 * Math.sin(time / 135 + tile.row + tile.col);
        ctx.save();
        glowLine(
          ctx,
          isLive ? `rgba(77, 220, 255, ${.72 + wave * .22})` : `rgba(60, 170, 207, ${.35 + wave * .16})`,
          isLive ? 3.2 : 2.5,
          isLive ? 12 + wave * 7 : 6
        );
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(end.x, end.y);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function drawTile(tile, time) {
    const center = cellCenter(tile);
    const live = connectedSet.has(tile);
    const flowIndex = connectedOrder.indexOf(tile);
    const flowProgress = isSolved
      ? Math.max(0, Math.min(1, (time - victoryStartedAt - flowIndex * 255) / 510))
      : 0;
    const hasFlow = flowProgress > 0;
    const tilePulse = live ? .5 + .5 * Math.sin(time / 180 + tile.row + tile.col) : 0;

    ctx.save();
    ctx.translate(center.x, center.y);
    ctx.rotate(tile.visualAngle * Math.PI / 180);

    roundedRect(ctx, -CELL_SIZE / 2, -CELL_SIZE / 2, CELL_SIZE, CELL_SIZE, 13);
    ctx.fillStyle = live
      ? `rgba(14, 42, 59, ${.96 + tilePulse * .02})`
      : "rgba(12, 27, 43, .97)";
    ctx.shadowColor = hasFlow ? "#5dffb4" : live ? "#36c9f1" : "rgba(23, 101, 135, .5)";
    ctx.shadowBlur = hasFlow ? 24 : live ? 18 + tilePulse * 7 : 9;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = hasFlow
      ? "rgba(99, 255, 183, .8)"
      : live
        ? `rgba(72, 218, 248, ${.48 + tilePulse * .21})`
        : "rgba(73, 125, 157, .32)";
    ctx.lineWidth = live ? 1.4 : 1;
    ctx.stroke();

    roundedRect(ctx, -CELL_SIZE / 2 + 5, -CELL_SIZE / 2 + 5, CELL_SIZE - 10, CELL_SIZE - 10, 10);
    ctx.strokeStyle = "rgba(127, 179, 205, .055)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.save();
    glowLine(ctx, hasFlow ? "rgba(100, 255, 183, .98)" : live ? "#58ddff" : "#42acd2", 4, hasFlow ? 15 : live ? 11 : 8);
    ctx.beginPath();
    for (const direction of tile.basePorts) {
      const radians = direction * Math.PI / 2;
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.sin(radians) * PORT_LENGTH, -Math.cos(radians) * PORT_LENGTH);
    }
    ctx.stroke();
    ctx.restore();

    if (live || hasFlow) {
      for (const direction of tile.basePorts) {
        const radians = direction * Math.PI / 2;
        ctx.beginPath();
        ctx.arc(Math.sin(radians) * PORT_LENGTH, -Math.cos(radians) * PORT_LENGTH, 2.1, 0, Math.PI * 2);
        ctx.fillStyle = hasFlow ? "#d1ffe5" : "#a8f3ff";
        ctx.shadowColor = hasFlow ? "#63ffb4" : "#54dfff";
        ctx.shadowBlur = 10;
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    }

    ctx.beginPath();
    ctx.arc(0, 0, 2.6, 0, Math.PI * 2);
    ctx.fillStyle = hasFlow ? "#d1ffe5" : "#99e7f8";
    ctx.globalAlpha = hasFlow ? .7 : .38;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();

    if (hasFlow) drawFlowParticle(tile, flowProgress);
  }

  function drawFlowParticle(tile, progress) {
    const center = cellCenter(tile);
    const ports = portsWithRotation(tile);
    const first = ports[0];
    const second = ports[1];
    const pathLength = PORT_LENGTH * 2;
    const distance = progress * pathLength;
    let x = 0;
    let y = 0;

    if (distance <= PORT_LENGTH) {
      const amount = distance / PORT_LENGTH;
      const direction = DIRECTIONS[first];
      x = direction.x * PORT_LENGTH * (1 - amount);
      y = direction.y * PORT_LENGTH * (1 - amount);
    } else {
      const amount = (distance - PORT_LENGTH) / PORT_LENGTH;
      const direction = DIRECTIONS[second];
      x = direction.x * PORT_LENGTH * amount;
      y = direction.y * PORT_LENGTH * amount;
    }

    ctx.save();
    ctx.beginPath();
    ctx.arc(center.x + x, center.y + y, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = "#eafff3";
    ctx.shadowColor = "#6bffb5";
    ctx.shadowBlur = 17;
    ctx.fill();
    ctx.restore();
  }

  function drawGrid(time) {
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 3; col += 1) {
        const x = GRID_X + col * (CELL_SIZE + CELL_GAP);
        const y = GRID_Y + row * (CELL_SIZE + CELL_GAP);
        ctx.save();
        roundedRect(ctx, x - 3, y - 3, CELL_SIZE + 6, CELL_SIZE + 6, 16);
        ctx.strokeStyle = "rgba(54, 128, 161, .11)";
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }
    }
    drawMatchedLinks(time);
    for (const tile of tiles) drawTile(tile, time);
  }

  function draw(time) {
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.clearRect(0, 0, canvasWidth, canvasHeight);
    ctx.save();
    ctx.translate(worldOffsetX, worldOffsetY);
    ctx.scale(worldScale, worldScale);
    drawBackground(time);
    drawPowerAndExit(time);
    drawGrid(time);
    ctx.restore();
  }

  function updateAnimations(time) {
    for (const tile of tiles) {
      if (!tile.animating) continue;
      const progress = Math.min(1, (time - tile.animStartedAt) / 250);
      const eased = 1 - Math.pow(1 - progress, 3);
      tile.visualAngle = tile.animFrom + (tile.animTo - tile.animFrom) * eased;
      if (progress === 1) {
        tile.animating = false;
        tile.visualAngle = tile.animTo;
      }
    }
  }

  function frame(time) {
    updateAnimations(time);
    draw(time);
    window.requestAnimationFrame(frame);
  }

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    const localX = event.clientX - rect.left;
    const localY = event.clientY - rect.top;
    return {
      x: (localX - worldOffsetX) / worldScale,
      y: (localY - worldOffsetY) / worldScale
    };
  }

  function rotateTileAt(event) {
    const point = canvasPoint(event);
    for (const tile of tiles) {
      const x = GRID_X + tile.col * (CELL_SIZE + CELL_GAP);
      const y = GRID_Y + tile.row * (CELL_SIZE + CELL_GAP);
      if (point.x < x || point.x > x + CELL_SIZE || point.y < y || point.y > y + CELL_SIZE) continue;

      tile.rotation = (tile.rotation + 1) % 4;
      tile.animFrom = tile.visualAngle;
      tile.animTo = tile.visualAngle + 90;
      tile.animStartedAt = performance.now();
      tile.animating = true;
      evaluateCircuit();
      return;
    }
  }

  canvas.addEventListener("pointerdown", rotateTileAt);
  canvas.addEventListener("pointermove", (event) => {
    const point = canvasPoint(event);
    const overTile = tiles.some((tile) => {
      const x = GRID_X + tile.col * (CELL_SIZE + CELL_GAP);
      const y = GRID_Y + tile.row * (CELL_SIZE + CELL_GAP);
      return point.x >= x && point.x <= x + CELL_SIZE && point.y >= y && point.y <= y + CELL_SIZE;
    });
    canvas.style.cursor = overTile ? "pointer" : "default";
  });

  resetButton.addEventListener("click", makeTiles);
  continueButton.addEventListener("click", () => {
    if (!isSolved) return;
    phase += 1;
    phaseElement.textContent = String(phase).padStart(2, "0");
    makeTiles();
  });

  const resizeObserver = new ResizeObserver(resizeCanvas);
  resizeObserver.observe(canvas);
  window.addEventListener("resize", resizeCanvas);

  makeTiles();
  resizeCanvas();
  window.requestAnimationFrame(frame);
})();