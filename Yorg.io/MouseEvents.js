let off = { x: 0, y: 0, zoom: 1 };
let db = { x: false, y: false, xx: false, yy: false, times: 0 };
let selectedBuildType = false;
let touchPinchDistance = false;
let ignoreTouchGesture = false;

function setupMobileControls() {
  for (const button of document.querySelectorAll("[data-build]")) {
    button.addEventListener("touchstart", (event) => event.stopPropagation());
    button.addEventListener("touchend", (event) => event.stopPropagation());
    button.addEventListener("click", () => {
      selectedBuildType = button.dataset.build;
      for (const other of document.querySelectorAll("[data-build]"))
        other.setAttribute("aria-pressed", other === button ? "true" : "false");
      const hint = document.querySelector(".build-hint");
      if (hint) hint.textContent = "点击空地放置建筑。";
    });
    button.setAttribute("aria-pressed", "false");
  }
}

function touchDistance() {
  if (!touches || touches.length < 2) return 0;
  return dist(touches[0].x, touches[0].y, touches[1].x, touches[1].y);
}

function touchStarted(event) {
  if (event.touches && event.touches.length > 1) {
    ignoreTouchGesture = true;
    touchPinchDistance = touchDistance();
    db = { x: false, y: false, xx: false, yy: false, times: 0 };
    return false;
  }
  mousePressed();
  return false;
}

function touchMoved(event) {
  if (ignoreTouchGesture && (!event.touches || event.touches.length < 2))
    return false;
  if (event.touches && event.touches.length > 1) {
    const nextDistance = touchDistance();
    if (touchPinchDistance && nextDistance) {
      off.zoom = constrain(off.zoom * (nextDistance / touchPinchDistance), 0.25, 10);
      touchPinchDistance = nextDistance;
    }
    return false;
  }
  if (touches && touches.length === 1 && db.x !== false) {
    off.x += touches[0].x - db.x;
    off.y += touches[0].y - db.y;
    db.x = touches[0].x;
    db.y = touches[0].y;
    db.times++;
  }
  return false;
}

function touchEnded(event) {
  if (ignoreTouchGesture) {
    if (!event.touches || event.touches.length === 0) {
      ignoreTouchGesture = false;
      touchPinchDistance = false;
      db = { x: false, y: false, xx: false, yy: false, times: 0 };
    }
    return false;
  }
  if (touchPinchDistance) {
    touchPinchDistance = false;
    return false;
  }
  mouseReleased({ button: 0 });
  return false;
}

function mousePressed() {
  db = { x: mouseX, y: mouseY, xx: mouseX, yy: mouseY, times: db.times };
}

function mouseReleased(event) {
  if (db.times < 20 && sqrt((mouseX - db.xx) ** 2 + (mouseY - db.yy) ** 2) < 25)
    justClicked(event);
  db = { x: false, y: false, xx: false, yy: false, times: 0 };
}

function mouseWheel(event) {
  if (event.delta < 0) {
    if (off.zoom < 10) off.zoom *= 1.15;
  } else if (off.zoom >= 0.25) off.zoom /= 1.15;
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}

function justClicked(event) {
  if (event.button === 2)
    zombies.push(
      new Zombie({
        pos: { x: (mouseX - off.x) / off.zoom, y: (mouseY - off.y) / off.zoom },
      })
    );
  else {
    if (selected && mouseX < 500 && mouseY > height - 150) clickOnUpgradeMenu();
    else if (mouseX > width - 75 && mouseY < 60) {
      if (mouseY < 30) {
        loadGame();
      } else {
        saveGame();
      }
    } else clickOnMap();
  }
}

function clickOnUpgradeMenu() {
  if (
    base !== selected &&
    20 < mouseX &&
    mouseX < 120 &&
    height - 60 < mouseY &&
    mouseY < height - 10
  ) {
    selected.sell();
    towers.splice(towers.indexOf(selected), 1);
    selected = false;
  }
  if (
    150 < mouseX &&
    mouseX < 270 &&
    height - 60 < mouseY &&
    mouseY < height - 10
  ) {
    selected.tryUpgrade();
  }
}

function clickOnMap() {
  selected = false;
  const gridPos = getGridPos(mouseX, mouseY);
  if (thePosIsNotUsed(gridPos)) {
    clickedOnUnusedPos(gridPos);
  } else {
    clickedOnUsedPos(gridPos);
  }
}

function clickedOnUnusedPos(_gridPos = gridPos) {
  if (base) {
    const buildType = selectedBuildType
      ? selectedBuildType.charCodeAt(0)
      : keyCode;

    if (buildType === 67 && Canon.buyAble()) Canon.buy(_gridPos);
    if (buildType === 70 && Factory.buyAble()) Factory.buy(_gridPos);
    if (buildType === 77 && Mine.buyAble()) Mine.buy(_gridPos);
    if (buildType === 83 && CanonBallFacory.buyAble())
      CanonBallFacory.buy(_gridPos);
    if (buildType === 87 && Wall.buyAble()) Wall.buy(_gridPos);

    selectedBuildType = false;
    for (const button of document.querySelectorAll("[data-build]"))
      button.setAttribute("aria-pressed", "false");
    const hint = document.querySelector(".build-hint");
    if (hint) hint.textContent = "选择建筑，然后点击空地。";
    keyCode = false;
  } else base = new Base({ pos: { x: _gridPos.x, y: _gridPos.y } });
}

function clickedOnUsedPos(_gridPos = gridPos) {
  const selectedTower = getTowerAtPos(_gridPos);
  if (selectedTower) {
    selected = selectedTower;
  }
}

function mousePressedOnBuyingMenu() {
  textSize(25);
  if (
    base !== selected &&
    20 < mouseX &&
    mouseX < 120 &&
    height - 60 < mouseY &&
    mouseY < height - 10
  ) {
    stroke("#800");
    fill("#a11");
    rect(20, height - 10, 100, -50, 10);

    noStroke();
    fill(10);
    text("出售", 45, height - 26);
  }
  if (
    150 < mouseX &&
    mouseX < 270 &&
    height - 60 < mouseY &&
    mouseY < height - 10
  ) {
    stroke("#070");
    fill("#1a1");
    rect(150, height - 10, 120, -50, 10);

    noStroke();
    fill(10);
    text("升级", 178, height - 26);
  }
}
