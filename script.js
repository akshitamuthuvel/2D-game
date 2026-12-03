(() => {
  "use strict";

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  const countElement = document.getElementById("connected-count");
  const totalCountElement = document.getElementById("total-count");
  const statusElement = document.getElementById("status-text");
  const completionElement = document.getElementById("completion-text");
  const phaseElement = document.getElementById("phase-number");
  const gridDimensionsElement = document.getElementById("grid-dimensions");
  const continueButton = document.getElementById("continue-button");
  const resetButton = document.getElementById("reset-button");
  const messageTitle = document.getElementById("message-title");
  const gameMessage = document.getElementById("game-message");
  const orientationTip = document.getElementById("orientation-tip");
  const completionOverlay = document.getElementById("completion-overlay");
  const completionReplayButton = document.getElementById("completion-replay");

  const WORLD_WIDTH = 960;
  const WORLD_HEIGHT = 500;
  const PORT_LENGTH = 33;
  const DIRECTIONS = [
    { x: 0, y: -1, opposite: 2 },
    { x: 1, y: 0, opposite: 3 },
    { x: 0, y: 1, opposite: 0 },
    { x: -1, y: 0, opposite: 1 }
  ];

  const phaseOneLayout = [
    [["N", "E"], ["E", "W"], ["S", "W"]],
    [["E", "W"], ["E", "W"], ["E", "W"]],
    [["W", "N"], ["E", "W"], ["S", "E"]]
  ];
  const phaseTwoLayout = [
    [["S", "E"], ["E", "W"], ["E", "W"], ["S", "W"]],
    [["W", "N"], ["E", "W"], ["E", "W"], ["N", "E"]],
    [["E", "W"], ["E", "W"], ["E", "W"], ["E", "W"]],
    [["E", "W"], ["E", "W"], ["E", "W"], ["E", "W"]]
  ];
  const phaseTwoRotations = [
    [2, 1, 3, 2],
    [1, 1, 3, 2],
    [1, 3, 1, 3],
    [3, 1, 3, 1]
  ];
  const phaseThreeLayout = [
    [["E", "W"], ["S", "E"], ["S", "E"], ["E", "W"]],
    [["S", "E"], ["E", "W"], ["W", "N"], ["N", "W"]],
    [["N", "S"], ["W", "S"], ["E", "W"], ["S", "W"]],
    [["W", "N"], ["N", "E"], ["E", "W"], ["N", "W"]]
  ];

  let tiles = [];
  let boardSize = 3;
  let cellSize = 82;
  let cellGap = 12;
  let gridSize = 270;
  let gridX = 0;
  let gridY = 0;
  let connectedOrder = [];
  let connectedSet = new Set();
  let selectedTile = null;
  let isSolved = false;
  let phaseThreeRotations = null;
  let victoryStartedAt = 0;
  let phase = 1;
  let canvasWidth = 0;
  let canvasHeight = 0;
  let pixelRatio = 1;
  let worldScale = 1;
  let worldOffsetX = 0;
  let worldOffsetY = 0;

  const directionNames = { N: 0, E: 1, S: 2, W: 3 };

  function createPhaseThreeRotations() {
    return phaseThreeLayout.map((row, rowIndex) => row.map((piece, colIndex) => {
      const basePorts = piece.map((name) => directionNames[name]);
      const isStraight = (basePorts[0] - basePorts[1] + 4) % 2 === 0;
      if (rowIndex === 3 && colIndex === 0) return 1 + Math.floor(Math.random() * 2);
      return isStraight
        ? (Math.random() < .5 ? 1 : 3)
        : 1 + Math.floor(Math.random() * 3);
    }));
  }

  function makeTiles() {
    tiles = [];
    const layout = phase === 1 ? phaseOneLayout : phase === 2 ? phaseTwoLayout : phaseThreeLayout;
    if (phase === 3 && !phaseThreeRotations) phaseThreeRotations = createPhaseThreeRotations();
    boardSize = layout.length;
    cellSize = phase === 1 ? 82 : 68;
    cellGap = phase === 1 ? 12 : 10;
    gridSize = cellSize * boardSize + cellGap * (boardSize - 1);
    gridX = (WORLD_WIDTH - gridSize) / 2;
    gridY = (WORLD_HEIGHT - gridSize) / 2;
    selectedTile = null;
    gridDimensionsElement.textContent = `${boardSize} × ${boardSize} GRID`;
    completionOverlay.hidden = true;
    orientationTip.textContent = phase === 3
      ? "Corners turn the path; align both ends."
      : "Straight tiles: ↔ horizontal · ↕ vertical";

    for (let row = 0; row < boardSize; row += 1) {
      for (let col = 0; col < boardSize; col += 1) {
        const basePorts = layout[row][col].map((name) => directionNames[name]);
        const rotation = phase === 1
          ? (row === 1 ? 1 : (row + col + phase) % 4)
          : phase === 2
            ? phaseTwoRotations[row][col]
            : phaseThreeRotations[row][col];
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
    phaseElement.textContent = String(phase).padStart(2, "0");
    evaluateCircuit();
  }

  function portsFor(tile) {
    return tile.basePorts.map((direction) => (direction + tile.rotation) % 4);
  }

  function tileAt(row, col) {
    if (row < 0 || row >= boardSize || col < 0 || col >= boardSize) return null;
    return tiles[row * boardSize + col];
  }

  function evaluateCircuit() {
    connectedOrder = [];
    connectedSet = new Set();
    const sourceRow = phase === 3 ? boardSize - 1 : Math.min(1, boardSize - 1);
    const exitRow = phase === 3 ? 0 : sourceRow;
    const first = tileAt(sourceRow, 0);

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

    const rightTile = tileAt(exitRow, boardSize - 1);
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
    totalCountElement.textContent = String(tiles.length);
    completionElement.textContent = `${isSolved ? 100 : Math.round(connectedSet.size / tiles.length * 100)}% complete`;
    completionElement.classList.toggle("is-complete", isSolved);

    if (phase === 3) {
      messageTitle.textContent = isSolved ? "Phase 3 complete!" : "Phase 3 · Corner route";
      gameMessage.textContent = isSolved
        ? "The bottom-left source now reaches the top-right exit."
        : "From bottom-left, use corners to turn the signal into the top-right exit.";
      continueButton.querySelector("span").textContent = isSolved ? "Phase 3 complete" : "Connect the path";
      continueButton.disabled = true;
      continueButton.classList.toggle("unlocked", isSolved);
      resetButton.disabled = false;
    } else if (isSolved && phase === 2) {
      messageTitle.textContent = "Circuit complete!";
      gameMessage.textContent = "Electricity reached the exit. Unlock Phase 3 to continue.";
      continueButton.querySelector("span").textContent = "Start Phase 3";
      continueButton.disabled = false;
      continueButton.classList.remove("unlocked");
      resetButton.disabled = false;
    } else {
      messageTitle.textContent = isSolved ? "Phase complete!" : phase === 2 ? "Phase 2 · Route the grid" : "How to play";
      gameMessage.textContent = isSolved
        ? "Circuit connected! Continue to unlock Phase 2."
        : phase === 2
          ? "Connect the power source to the exit through the 4 × 4 grid."
          : "Rotate the tiles until electricity travels from the power source to the exit.";
      continueButton.querySelector("span").textContent = phase === 2 ? "Continue" : "Start Phase 2";
      continueButton.disabled = !isSolved;
      continueButton.classList.remove("unlocked");
      resetButton.disabled = false;
    }
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    canvasWidth = rect.width;
    canvasHeight = rect.height;
    pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(canvasWidth * pixelRatio);
    canvas.height = Math.round(canvasHeight * pixelRatio);
    if (canvasWidth <= 680) {
      const visibleWorldWidth = 787 - 193;
      worldScale = Math.min((canvasWidth - 18) / visibleWorldWidth, canvasHeight / WORLD_HEIGHT);
      worldOffsetX = (canvasWidth - visibleWorldWidth * worldScale) / 2 - 193 * worldScale;
    } else {
      worldScale = Math.min(canvasWidth / WORLD_WIDTH, canvasHeight / WORLD_HEIGHT);
      worldOffsetX = (canvasWidth - WORLD_WIDTH * worldScale) / 2;
    }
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
      x: gridX + tile.col * (cellSize + cellGap) + cellSize / 2,
      y: gridY + tile.row * (cellSize + cellGap) + cellSize / 2
    };
  }

  function drawPowerAndExit(time) {
    const sourceRow = phase === 3 ? boardSize - 1 : Math.min(1, boardSize - 1);
    const exitRow = phase === 3 ? 0 : sourceRow;
    const first = tileAt(sourceRow, 0);
    const last = tileAt(exitRow, boardSize - 1);
    const firstPowered = connectedSet.has(first);
    const sourceConnected = portsWithRotation(first).includes(3);
    const exitConnected = portsWithRotation(last).includes(1);
    const exitPowered = isSolved;
    const sourceY = cellCenter(first).y;
    const exitY = cellCenter(last).y;
    const cellLeft = gridX;
    const cellRight = gridX + (boardSize - 1) * (cellSize + cellGap) + cellSize;
    const pulse = .65 + Math.sin(time / 170) * .2;

    ctx.save();
    glowLine(
      ctx,
      firstPowered ? "rgba(66, 218, 255, .92)" : sourceConnected ? "rgba(57, 134, 168, .55)" : "rgba(238, 92, 111, .42)",
      2,
      firstPowered ? 12 : sourceConnected ? 4 : 5
    );
    ctx.beginPath();
    ctx.moveTo(228, sourceY);
    ctx.lineTo(cellLeft - 7, sourceY);
    if (!sourceConnected) ctx.setLineDash([3, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.arc(211, sourceY, 18, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(10, 30, 46, .96)";
    ctx.shadowColor = firstPowered ? "#4ddfff" : "#1f8cb0";
    ctx.shadowBlur = firstPowered ? 23 : 12;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = firstPowered ? "rgba(83, 226, 255, .82)" : "rgba(73, 157, 190, .44)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(211, sourceY, 11, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(93, 204, 233, .28)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(213, sourceY - 7);
    ctx.lineTo(208, sourceY + 1);
    ctx.lineTo(212, sourceY + 1);
    ctx.lineTo(209, sourceY + 7);
    ctx.strokeStyle = firstPowered ? "#a4f5ff" : "#5fbbd6";
    ctx.lineWidth = 1.8;
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.restore();

    const exitStart = cellRight + 7;
    ctx.save();
    glowLine(
      ctx,
      exitPowered ? "rgba(97, 247, 177, .98)" : exitConnected ? "rgba(57, 134, 168, .55)" : "rgba(238, 92, 111, .42)",
      2,
      exitPowered ? 14 : exitConnected ? 4 : 5
    );
    ctx.beginPath();
    ctx.moveTo(exitStart, exitY);
    ctx.lineTo(749, exitY);
    if (!exitConnected) ctx.setLineDash([3, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    ctx.save();
    roundedRect(ctx, 749, exitY - 19, 38, 38, 10);
    ctx.fillStyle = exitPowered ? "rgba(50, 207, 135, .2)" : "rgba(16, 33, 49, .96)";
    ctx.shadowColor = exitPowered ? "#65ffb3" : "#1e6177";
    ctx.shadowBlur = exitPowered ? 31 : 9;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = exitPowered ? "rgba(105, 255, 184, .9)" : "rgba(75, 145, 169, .4)";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    roundedRect(ctx, 758, exitY - 11, 20, 22, 6);
    ctx.strokeStyle = exitPowered ? `rgba(144, 255, 204, ${pulse})` : "rgba(103, 158, 177, .62)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(774, exitY, 1.8, 0, Math.PI * 2);
    ctx.fillStyle = exitPowered ? "#b5ffd8" : "#85a4b2";
    ctx.fill();
    ctx.restore();

    if (exitPowered) {
      const ring = 24 + Math.sin(time / 180) * 2;
      ctx.save();
      ctx.beginPath();
      ctx.arc(768, exitY, ring, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(92, 250, 171, .18)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }

  }

  function portsWithRotation(tile) {
    return tile.basePorts.map((direction) => (direction + tile.rotation) % 4);
  }

  function drawMatchedLinks(time) {
    for (const tile of tiles) {
      const center = cellCenter(tile);
      const tilePorts = portsWithRotation(tile);
      for (const direction of [1, 2]) {
        const vector = DIRECTIONS[direction];
        const neighbor = tileAt(tile.row + vector.y, tile.col + vector.x);
        if (!neighbor) continue;
        const neighborCenter = cellCenter(neighbor);
        const neighborPorts = portsWithRotation(neighbor);
        const isMatched = tilePorts.includes(direction) && neighborPorts.includes(vector.opposite);
        const start = {
          x: center.x + vector.x * PORT_LENGTH,
          y: center.y + vector.y * PORT_LENGTH
        };
        const end = {
          x: neighborCenter.x - vector.x * PORT_LENGTH,
          y: neighborCenter.y - vector.y * PORT_LENGTH
        };
        const isLive = connectedSet.has(tile) && connectedSet.has(neighbor);
        const wave = .5 + .5 * Math.sin(time / 135 + tile.row + tile.col);
        ctx.save();
        if (isMatched) {
          glowLine(
            ctx,
            isLive ? `rgba(77, 220, 255, ${.72 + wave * .22})` : `rgba(60, 170, 207, ${.45 + wave * .16})`,
            isLive ? 3.2 : 2.5,
            isLive ? 12 + wave * 7 : 7
          );
        } else {
          glowLine(ctx, "rgba(242, 92, 111, .36)", 1.3, 5);
          ctx.setLineDash([2.5, 5]);
        }
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(end.x, end.y);
        ctx.stroke();
        ctx.setLineDash([]);
        if (!isMatched) {
          ctx.fillStyle = "rgba(248, 102, 120, .58)";
          ctx.shadowColor = "#f36a7d";
          ctx.shadowBlur = 7;
          for (const point of [start, end]) {
            ctx.beginPath();
            ctx.arc(point.x, point.y, 1.8, 0, Math.PI * 2);
            ctx.fill();
          }
        }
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

    roundedRect(ctx, -cellSize / 2, -cellSize / 2, cellSize, cellSize, 13);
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

    roundedRect(ctx, -cellSize / 2 + 5, -cellSize / 2 + 5, cellSize - 10, cellSize - 10, 10);
    ctx.strokeStyle = "rgba(127, 179, 205, .055)";
    ctx.lineWidth = 1;
    ctx.stroke();

    if (selectedTile === tile) {
      roundedRect(ctx, -cellSize / 2 + 2, -cellSize / 2 + 2, cellSize - 4, cellSize - 4, 12);
      ctx.strokeStyle = "rgba(141, 238, 255, .95)";
      ctx.lineWidth = 2;
      ctx.shadowColor = "#62ddff";
      ctx.shadowBlur = 13;
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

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

    for (const direction of tile.basePorts) {
      const radians = direction * Math.PI / 2;
      const unitX = Math.sin(radians);
      const unitY = -Math.cos(radians);
      const indicatorColor = hasFlow ? "#d1ffe5" : live ? "#a8f3ff" : "rgba(102, 160, 181, .82)";
      const tipX = unitX * (PORT_LENGTH - 2);
      const tipY = unitY * (PORT_LENGTH - 2);
      const baseX = unitX * (PORT_LENGTH - 8);
      const baseY = unitY * (PORT_LENGTH - 8);
      const perpendicularX = -unitY * 2.2;
      const perpendicularY = unitX * 2.2;

      ctx.beginPath();
      ctx.arc(unitX * PORT_LENGTH, unitY * PORT_LENGTH, 2.1, 0, Math.PI * 2);
      ctx.fillStyle = indicatorColor;
      ctx.shadowColor = hasFlow ? "#63ffb4" : live ? "#54dfff" : "#416879";
      ctx.shadowBlur = hasFlow ? 10 : live ? 8 : 3;
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.beginPath();
      ctx.moveTo(baseX + perpendicularX, baseY + perpendicularY);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(baseX - perpendicularX, baseY - perpendicularY);
      ctx.strokeStyle = indicatorColor;
      ctx.lineWidth = 1.25;
      ctx.stroke();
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
    for (let row = 0; row < boardSize; row += 1) {
      for (let col = 0; col < boardSize; col += 1) {
        const x = gridX + col * (cellSize + cellGap);
        const y = gridY + row * (cellSize + cellGap);
        ctx.save();
        roundedRect(ctx, x - 3, y - 3, cellSize + 6, cellSize + 6, 16);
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
    completionOverlay.hidden = phase !== 3 || !isSolved || time - victoryStartedAt < 2300;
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
    if (isSolved) return;
    const point = canvasPoint(event);
    for (const tile of tiles) {
      const x = gridX + tile.col * (cellSize + cellGap);
      const y = gridY + tile.row * (cellSize + cellGap);
      if (point.x < x || point.x > x + cellSize || point.y < y || point.y > y + cellSize) continue;

      selectedTile = tile;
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
      const x = gridX + tile.col * (cellSize + cellGap);
      const y = gridY + tile.row * (cellSize + cellGap);
      return point.x >= x && point.x <= x + cellSize && point.y >= y && point.y <= y + cellSize;
    });
    canvas.style.cursor = overTile ? "pointer" : "default";
  });

  resetButton.addEventListener("click", makeTiles);
  continueButton.addEventListener("click", () => {
    if (!isSolved) return;
    if (phase === 1) {
      phase = 2;
      makeTiles();
    } else if (phase === 2) {
      phase = 3;
      phaseThreeRotations = createPhaseThreeRotations();
      makeTiles();
    }
  });
  completionReplayButton.addEventListener("click", () => {
    phaseThreeRotations = createPhaseThreeRotations();
    makeTiles();
  });

  const resizeObserver = new ResizeObserver(resizeCanvas);
  resizeObserver.observe(canvas);
  window.addEventListener("resize", resizeCanvas);

  makeTiles();
  resizeCanvas();
  window.requestAnimationFrame(frame);
})();