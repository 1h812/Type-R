"use strict";

const words = [
  "about", "across", "action", "advice", "afraid", "after", "again", "answer",
  "arrive", "artist", "autumn", "beach", "become", "before", "better", "bottle",
  "bright", "bridge", "broken", "budget", "button", "candle", "careful", "center",
  "change", "choose", "circle", "city", "climate", "cloud", "coffee", "collect",
  "comfort", "common", "country", "create", "curious", "dance", "danger", "decide",
  "detail", "discover", "dream", "during", "early", "earth", "easy", "energy",
  "engine", "enough", "evening", "example", "excited", "explore", "family", "famous",
  "favorite", "feeling", "finish", "flower", "forest", "forward", "freedom", "friendly",
  "future", "garden", "gentle", "golden", "happen", "healthy", "history", "honest",
  "imagine", "island", "journey", "kitchen", "lantern", "launch", "learn", "library",
  "machine", "market", "message", "moment", "morning", "mountain", "natural", "nitro",
  "notice", "number", "orange", "outside", "people", "perfect", "picture", "planet",
  "pocket", "possible", "prepare", "problem", "puzzle", "question", "quiet", "rabbit",
  "reason", "remember", "river", "science", "secret", "sentence", "shadow", "signal",
  "silver", "simple", "someone", "special", "station", "strange", "street", "strong",
  "sudden", "summer", "sunlight", "teacher", "thunder", "together", "travel", "turbo",
  "valley", "weather", "welcome", "window", "wonder", "yellow", "boost",
];
const boostWords = new Set(["turbo", "boost", "launch", "nitro"]);
const finishDistance = 100;

function getElement(id) {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`Required game element #${id} is missing.`);
  }
  return element;
}

const scene = document.querySelector(".scene");
if (!scene) {
  throw new Error("The game scene is missing.");
}

function updateMobileViewport() {
  const viewport = window.visualViewport;
  const height = viewport ? Math.round(viewport.height) : window.innerHeight;
  document.documentElement.style.setProperty("--app-height", `${height}px`);
}

updateMobileViewport();
window.addEventListener("resize", updateMobileViewport);
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", updateMobileViewport);
  window.visualViewport.addEventListener("scroll", updateMobileViewport);
}

function updateTimeOfDay() {
  const nightPreview = new URLSearchParams(window.location.search).get("preview") === "night"
    || window.location.hash === "#night";
  const isNight = nightPreview || new Date().getHours() >= 18;
  scene.classList.toggle("is-night", isNight);
  scene.setAttribute(
    "aria-label",
    `A drag strip beneath a ${isNight ? "nighttime" : "daytime"} sky`,
  );
}

const targetWord = getElement("target-word");
const wordInstruction = getElement("word-instruction");
const wordInput = getElement("word-input");
const letterProgress = getElement("letter-progress");
const speedReadout = getElement("speed-readout");
const gameStatus = getElement("game-status");
const startButton = getElement("start-button");
const restartButton = getElement("restart-button");
const levelIndicator = getElement("level-indicator");
const rivalBubble = getElement("rival-bubble");
const keyboardKeys = Array.from(document.querySelectorAll(".keyboard-key"));
const playerCar = getElement("player-car");
const computerCar = getElement("computer-car");
const playerProgress = getElement("player-progress");
const computerProgress = getElement("computer-progress");
const playerCount = getElement("player-count");
const computerCount = getElement("computer-count");
const playerFill = playerProgress.firstElementChild;
const computerFill = computerProgress.firstElementChild;

if (!playerFill || !computerFill) {
  throw new Error("Race progress bars are missing their fill elements.");
}
if (keyboardKeys.length === 0) {
  throw new Error("The on-screen keyboard is missing its keys.");
}

const state = {
  currentWord: "",
  playerDistance: 0,
  computerDistance: 0,
  playerSpeed: 0,
  boostUntil: 0,
  level: 1,
  finished: false,
  lastWinner: "",
};

const levelCount = 3;
const computerWordIntervals = [2600, 1900, 1300];
const taunts = [
  "See you at the finish line!",
  "Good luck, bye-bye!",
  "See you, buddy!",
  "You are too slow, pal!",
  "Loser!",
  "How are my rear wheels looking?",
  "Learn to drive, buddy!",
];
const recentKeystrokes = [];
let computerTimer = 0;
let computerSmokeTimer = 0;
let speedTimer = 0;
let tauntTimer = 0;
let bubbleTimer = 0;
let countdownTimer = 0;

function chooseWord(previousWord) {
  let word = previousWord;
  while (word === previousWord) {
    word = words[Math.floor(Math.random() * words.length)];
  }
  return word;
}

function updateCarPosition(car, distance, laneStart, laneEnd) {
  const progress = Math.min(distance / finishDistance, 1);
  const lanePosition = laneStart + ((laneEnd - laneStart) * progress);
  const scale = 1 - (progress * 0.8);
  car.style.bottom = `${16 + (progress * 35)}%`;
  car.style.left = `${lanePosition}%`;
  car.style.setProperty("--car-scale", String(scale));
  car.style.setProperty("--car-inverse-scale", String(1 / scale));
}

function updateProgress() {
  const playerDistance = Math.min(state.playerDistance, finishDistance);
  const computerDistance = Math.min(state.computerDistance, finishDistance);
  const playerPercent = (playerDistance / finishDistance) * 100;
  const computerPercent = (computerDistance / finishDistance) * 100;
  playerFill.style.width = `${playerPercent}%`;
  computerFill.style.width = `${computerPercent}%`;
  playerProgress.setAttribute("aria-valuenow", playerDistance.toFixed(1));
  computerProgress.setAttribute("aria-valuenow", computerDistance.toFixed(1));
  playerCount.textContent = `${playerDistance.toFixed(1)} / ${finishDistance}`;
  computerCount.textContent = `${computerDistance.toFixed(1)} / ${finishDistance}`;
  updateCarPosition(playerCar, playerDistance, 39, 45);
  updateCarPosition(computerCar, computerDistance, 61, 55);
  if (computerDistance <= playerDistance) {
    hideRivalBubble();
  }
}

function hideRivalBubble() {
  window.clearTimeout(bubbleTimer);
  rivalBubble.hidden = true;
}

function showRivalTaunt() {
  if (state.finished || state.computerDistance <= state.playerDistance) {
    return;
  }

  const taunt = taunts[Math.floor(Math.random() * taunts.length)];
  rivalBubble.textContent = taunt;
  rivalBubble.hidden = false;
  window.clearTimeout(bubbleTimer);
  bubbleTimer = window.setTimeout(hideRivalBubble, 2400);
}

function scheduleRivalTaunt() {
  if (state.finished) {
    return;
  }

  tauntTimer = window.setTimeout(() => {
    showRivalTaunt();
    scheduleRivalTaunt();
  }, 7000 + Math.random() * 6000);
}

function updateKeyboard(nextLetter) {
  for (const key of keyboardKeys) {
    key.classList.toggle("is-next", key.dataset.key === nextLetter);
  }
}

function updateSpeed() {
  const cutoff = Date.now() - 1500;
  while (recentKeystrokes.length > 0 && recentKeystrokes[0] < cutoff) {
    recentKeystrokes.shift();
  }

  const lettersPerSecond = recentKeystrokes.length / 1.5;
  state.playerSpeed = Math.min(100, Math.round((lettersPerSecond / 4) * 100));

  const speedMultiplier = 1 + (state.playerSpeed / 100) * 1.2;
  const boostMultiplier = Date.now() < state.boostUntil ? 1.35 : 1;
  const totalMultiplier = speedMultiplier * boostMultiplier;
  speedReadout.textContent = `SPEED ${state.playerSpeed}%${boostMultiplier > 1 ? " BOOST" : ""}`;
  playerCar.classList.toggle("is-accelerating", state.playerSpeed >= 10 || boostMultiplier > 1);
  scene.style.setProperty("--texture-duration", `${(1.4 / totalMultiplier).toFixed(2)}s`);
  scene.style.setProperty("--lane-duration", `${(1.1 / totalMultiplier).toFixed(2)}s`);
  scene.style.setProperty("--barrier-duration", `${(1.1 / totalMultiplier).toFixed(2)}s`);
}

function showWord(word) {
  state.currentWord = word;
  const isBoostWord = boostWords.has(word);
  targetWord.textContent = word;
  targetWord.classList.remove("is-countdown");
  targetWord.classList.toggle("is-boost", isBoostWord);
  wordInstruction.textContent = isBoostWord ? "BOOST WORD · EXTRA ACCELERATION" : "TYPE THE WORD";
}

function finishRace(winner) {
  state.finished = true;
  state.lastWinner = winner;
  window.clearTimeout(computerTimer);
  window.clearTimeout(computerSmokeTimer);
  window.clearTimeout(tauntTimer);
  hideRivalBubble();
  computerCar.classList.remove("is-accelerating");
  window.clearInterval(speedTimer);
  recentKeystrokes.length = 0;
  state.boostUntil = 0;
  updateSpeed();
  wordInput.disabled = true;
  updateKeyboard("");
  if (winner === "player" && state.level === levelCount) {
    gameStatus.textContent = "You beat all 3 levels! Champion!";
    restartButton.textContent = "Play again";
  } else if (winner === "player") {
    gameStatus.textContent = `Level ${state.level} complete! The enemy gets faster next level.`;
    restartButton.textContent = "Next level";
  } else {
    gameStatus.textContent = `The enemy won level ${state.level}. Try again!`;
    restartButton.textContent = "Retry level";
  }
  restartButton.hidden = false;
}

function scheduleComputerWord() {
  if (state.finished) {
    return;
  }

  computerTimer = window.setTimeout(() => {
    computerCar.classList.add("is-accelerating");
    window.clearTimeout(computerSmokeTimer);
    computerSmokeTimer = window.setTimeout(() => {
      computerCar.classList.remove("is-accelerating");
    }, 750);
    state.computerDistance = Math.min(finishDistance, state.computerDistance + 8);
    updateProgress();
    if (state.computerDistance >= finishDistance) {
      finishRace("computer");
    } else {
      scheduleComputerWord();
    }
  }, computerWordIntervals[state.level - 1]);
}

function startRace() {
  window.clearTimeout(computerTimer);
  window.clearTimeout(computerSmokeTimer);
  computerCar.classList.remove("is-accelerating");
  state.currentWord = chooseWord("");
  state.playerDistance = 0;
  state.computerDistance = 0;
  state.playerSpeed = 0;
  state.boostUntil = 0;
  state.finished = false;
  state.lastWinner = "";
  recentKeystrokes.length = 0;
  window.clearTimeout(tauntTimer);
  hideRivalBubble();

  levelIndicator.textContent = `LEVEL ${state.level} / ${levelCount}`;
  showWord(state.currentWord);
  wordInput.value = "";
  wordInput.disabled = false;
  updateKeyboard(state.currentWord[0]);
  letterProgress.textContent = `0 / ${state.currentWord.length} letters`;
  gameStatus.textContent = "Type each word to accelerate. First to the finish line wins.";
  restartButton.hidden = true;
  updateProgress();
  updateSpeed();
  wordInput.focus();
  scheduleComputerWord();
  scheduleRivalTaunt();
  window.clearInterval(speedTimer);
  speedTimer = window.setInterval(updateSpeed, 250);
}

function startRaceCountdown() {
  window.clearTimeout(countdownTimer);
  restartButton.hidden = true;
  wordInput.disabled = true;
  targetWord.classList.remove("is-boost");
  targetWord.classList.add("is-countdown");
  gameStatus.textContent = "Get ready!";

  const countdown = ["3", "2", "1", "GO!"];
  let step = 0;
  targetWord.textContent = countdown[step];

  function showNextCount() {
    step += 1;
    if (step === countdown.length) {
      startRace();
      return;
    }

    targetWord.textContent = countdown[step];
    countdownTimer = window.setTimeout(showNextCount, 1000);
  }

  countdownTimer = window.setTimeout(showNextCount, 1000);
}

wordInput.addEventListener("keydown", (event) => {
  if (state.finished || event.repeat || !/^[a-z]$/i.test(event.key)) {
    return;
  }

  const index = wordInput.value.length;
  if (event.key.toLowerCase() === state.currentWord[index]) {
    recentKeystrokes.push(Date.now());
    updateSpeed();
  }
});

wordInput.addEventListener("input", () => {
  if (state.finished) {
    return;
  }

  const typed = wordInput.value.toLowerCase().replace(/[^a-z]/g, "").slice(0, state.currentWord.length);
  wordInput.value = typed;

  let correctLetters = 0;
  while (
    correctLetters < typed.length
    && typed[correctLetters] === state.currentWord[correctLetters]
  ) {
    correctLetters += 1;
  }

  letterProgress.textContent = `${correctLetters} / ${state.currentWord.length} letters`;
  updateKeyboard(state.currentWord[correctLetters] || "");

  if (typed === state.currentWord) {
    const earnedBoost = boostWords.has(state.currentWord);
    state.playerDistance = Math.min(
      finishDistance,
      state.playerDistance + (earnedBoost ? 10 : 8),
    );
    if (earnedBoost) {
      state.boostUntil = Date.now() + 2200;
    }
    updateProgress();
    if (state.playerDistance >= finishDistance) {
      finishRace("player");
      return;
    }

    showWord(chooseWord(state.currentWord));
    wordInput.value = "";
    updateKeyboard(state.currentWord[0]);
    letterProgress.textContent = `0 / ${state.currentWord.length} letters`;
    gameStatus.textContent = earnedBoost ? "BOOST! Extra acceleration!" : "Nice! Keep typing.";
    updateSpeed();
  }
});

startButton.addEventListener("click", () => {
  startButton.hidden = true;
  startRaceCountdown();
});

restartButton.addEventListener("click", () => {
  if (state.lastWinner === "player") {
    state.level = state.level === levelCount ? 1 : state.level + 1;
  }
  startRaceCountdown();
});

wordInput.disabled = true;
gameStatus.textContent = "Press Start race when you are ready.";
updateTimeOfDay();
window.setInterval(updateTimeOfDay, 60_000);
updateProgress();
updateKeyboard("");
updateSpeed();

