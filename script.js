const stage = document.getElementById("stage");
const cards = [...document.querySelectorAll(".card")];

const previousBtn = document.getElementById("previousBtn");
const restackBtn = document.getElementById("restackBtn");
const bottomHint = document.getElementById("bottomHint");

const themeScreen = document.getElementById("themeScreen");
const startExperience = document.getElementById("startExperience");
const themeOptions = [...document.querySelectorAll(".theme-option")];

const popupOverlay = document.getElementById("popupOverlay");
const popupEmoji = document.getElementById("popupEmoji");
const popupTitle = document.getElementById("popupTitle");
const popupMessage = document.getElementById("popupMessage");
const popupClose = document.getElementById("popupClose");

const yearDigits = [...document.querySelectorAll(".year-digit")];
const clearYear = document.getElementById("clearYear");
const letsGo = document.getElementById("letsGo");

const surpriseOverlay = document.getElementById("surpriseOverlay");
const audio = document.getElementById("surpriceAudio");

const reloadChallenge = document.getElementById("reloadChallenge");
const challengeLabel = document.getElementById("challengeLabel");

let currentIndex = 0;
let selectedTheme = "light";
let isAnimating = false;
let clickCount = 0;

const totalChallengeClicks = 50;

/* ----------------------------------
   THEME SELECTION
---------------------------------- */

themeOptions.forEach(option => {
  option.addEventListener("click", () => {
    selectedTheme = option.dataset.themeChoice;

    themeOptions.forEach(item => item.classList.remove("selected"));
    option.classList.add("selected");
  });
});

startExperience.addEventListener("click", () => {
  document.body.dataset.theme = selectedTheme;

  themeScreen.classList.add("hidden");
  document.getElementById("app").classList.add("ready");
});

/* ----------------------------------
   CARD SETUP
---------------------------------- */

function resetCardPosition(card) {
  card.style.transition = "none";
  card.style.transform = "";
  card.style.opacity = "";
  card.style.zIndex = "";
  card.classList.remove("dragging");
}

function showCard(index) {
  cards.forEach((card, i) => {
    resetCardPosition(card);
    card.classList.toggle("active", i === index);
  });

  currentIndex = index;
  updateControls();
}

function updateControls() {
  previousBtn.disabled = currentIndex === 0;
  previousBtn.style.opacity = currentIndex === 0 ? ".45" : "1";

  if (currentIndex === cards.length - 1) {
    bottomHint.textContent = "Enter the year to reveal your surprise ✨";
  } else {
    bottomHint.textContent = "Hold and swipe a card in any direction";
  }
}

function restackAllCards() {
  if (isAnimating) return;

  showCard(0);
  stage.classList.remove("shake");
  void stage.offsetWidth;
  stage.classList.add("shake");
}

/* ----------------------------------
   PHYSICS DRAG AND THROW
---------------------------------- */

let drag = null;

function getActiveCard() {
  return cards[currentIndex];
}

function updateBackground(x, y, force) {
  const px = Math.max(0, Math.min(100, (x / window.innerWidth) * 100));
  const py = Math.max(0, Math.min(100, (y / window.innerHeight) * 100));

  document.body.style.setProperty("--glow-x", `${px}%`);
  document.body.style.setProperty("--glow-y", `${py}%`);

  document.body.classList.toggle("dragging-background", force > 2);
}

function pointerDown(event) {
  const card = event.currentTarget;

  if (!card.classList.contains("active") || isAnimating) return;

  // Inputs and buttons should work normally, not trigger dragging.
  if (event.target.closest("input, button, textarea, select, a")) {
    return;
  }

  drag = {
    card,
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    lastX: event.clientX,
    lastY: event.clientY,
    startTime: performance.now(),
    lastTime: performance.now(),
    velocityX: 0,
    velocityY: 0,
    x: 0,
    y: 0
  };

  card.classList.add("dragging");
  card.setPointerCapture(event.pointerId);
}

function pointerMove(event) {
  if (!drag || event.pointerId !== drag.pointerId) return;

  const now = performance.now();
  const dx = event.clientX - drag.startX;
  const dy = event.clientY - drag.startY;

  const deltaTime = Math.max(1, now - drag.lastTime);

  drag.velocityX = (event.clientX - drag.lastX) / deltaTime;
  drag.velocityY = (event.clientY - drag.lastY) / deltaTime;

  drag.lastX = event.clientX;
  drag.lastY = event.clientY;
  drag.lastTime = now;

  drag.x = dx;
  drag.y = dy;

  const distance = Math.hypot(dx, dy);
  const rotation = dx * 0.045 + dy * -0.025;
  const scale = Math.max(.94, 1 - distance / 1800);

  drag.card.style.transform =
    `translate3d(${dx}px, ${dy}px, 0) rotate(${rotation}deg) scale(${scale})`;

  updateBackground(event.clientX, event.clientY, distance);
}

function pointerUp(event) {
  if (!drag || event.pointerId !== drag.pointerId) return;

  const data = drag;
  drag = null;

  data.card.classList.remove("dragging");
  document.body.classList.remove("dragging-background");

  const distance = Math.hypot(data.x, data.y);
  const speed = Math.hypot(data.velocityX, data.velocityY);

  const shouldThrow =
  (distance > 75 || speed > 0.55) &&
  currentIndex < cards.length - 1;

  if (shouldThrow && currentIndex < cards.length - 1) {
    throwCard(data);
  } else {
    returnCard(data.card);
  }
}

function returnCard(card) {
  card.style.transition =
    "transform .45s cubic-bezier(.2, 1.3, .35, 1), opacity .3s ease";

  card.style.transform = "translate3d(0,0,0) rotate(0deg) scale(1)";

  setTimeout(() => {
    card.style.transition = "";
    card.style.transform = "";
  }, 480);
}

function throwCard(data) {
  if (isAnimating) return;

  isAnimating = true;

  const card = data.card;

  const dx = data.x;
  const dy = data.y;

  let length = Math.hypot(dx, dy);

  // If the user flicked very quickly without moving far,
  // use the flick velocity to determine throw direction.
  if (length < 5) {
    length = Math.hypot(data.velocityX, data.velocityY) || 1;
  }

  let dirX = dx / length;
  let dirY = dy / length;

  if (Math.hypot(dx, dy) < 5) {
    const velocityLength =
      Math.hypot(data.velocityX, data.velocityY) || 1;

    dirX = data.velocityX / velocityLength;
    dirY = data.velocityY / velocityLength;
  }

  const speed = Math.hypot(data.velocityX, data.velocityY);
  const distance = Math.hypot(dx, dy);

  // More drag distance and speed = stronger throw.
  const force = Math.min(2.8, 1 + distance / 260 + speed * 1.2);

  const throwDistance = Math.max(
    window.innerWidth,
    window.innerHeight
  ) * force;

  const finalX = dx + dirX * throwDistance;
  const finalY = dy + dirY * throwDistance;

  // Rotation depends on the direction and point of movement.
  const rotation =
    (dirX * 28 + dirY * -22) * force +
    (dx - dy) * 0.025;

  // The card rotates around the user's grab point.
  const rect = card.getBoundingClientRect();

  const originX = Math.max(
    0,
    Math.min(100, ((data.startX - rect.left) / rect.width) * 100)
  );

  const originY = Math.max(
    0,
    Math.min(100, ((data.startY - rect.top) / rect.height) * 100)
  );

  card.style.transformOrigin = `${originX}% ${originY}%`;
  card.style.zIndex = "50";

  // Background reacts to the throw direction.
  document.body.style.setProperty(
    "--glow-x",
    `${Math.max(0, Math.min(100, originX))}%`
  );

  document.body.style.setProperty(
    "--glow-y",
    `${Math.max(0, Math.min(100, originY))}%`
  );

  stage.style.transition = "transform .3s ease";
  stage.style.transform =
    `translate(${-dirX * 9}px, ${-dirY * 9}px) rotate(${-rotation * .08}deg)`;

  requestAnimationFrame(() => {
    card.style.transition =
      `transform ${Math.max(360, 650 / force)}ms cubic-bezier(.16,.68,.25,1), opacity .4s ease`;

    card.style.transform =
      `translate3d(${finalX}px, ${finalY}px, 0) rotate(${rotation}deg) scale(.65)`;

    card.style.opacity = "0";
  });

  setTimeout(() => {
    stage.style.transform = "";
    stage.style.transition = "";

    currentIndex++;
    showCard(currentIndex);

    isAnimating = false;
  }, 650);
}

/* Attach pointer handlers to every card */
cards.forEach(card => {
  card.addEventListener("pointerdown", pointerDown);
  card.addEventListener("pointermove", pointerMove);
  card.addEventListener("pointerup", pointerUp);

  card.addEventListener("pointercancel", pointerUp);
});

/* ----------------------------------
   PREVIOUS AND RESTACK
---------------------------------- */

previousBtn.addEventListener("click", () => {
  if (isAnimating || currentIndex <= 0) return;

  showCard(currentIndex - 1);
});

restackBtn.addEventListener("click", restackAllCards);

/* ----------------------------------
   POPUP
---------------------------------- */

function showPopup(emoji, title, message) {
  popupEmoji.textContent = emoji;
  popupTitle.textContent = title;
  popupMessage.textContent = message;

  popupOverlay.classList.add("show");
}

function closePopup() {
  popupOverlay.classList.remove("show");
}

popupClose.addEventListener("click", closePopup);

popupOverlay.addEventListener("click", event => {
  if (event.target === popupOverlay) closePopup();
});

/* ----------------------------------
   YEAR INPUT ANIMATIONS
---------------------------------- */

function animateDigit(input) {
  input.classList.remove("digit-pop");
  void input.offsetWidth;
  input.classList.add("digit-pop");

  const randomRotation = (Math.random() * 18) - 9;
  const randomDelay = Math.random() * 100;

  input.style.setProperty("--random-rotation", `${randomRotation}deg`);
  input.style.animationDelay = `${randomDelay}ms`;

  setTimeout(() => {
    input.style.animationDelay = "";
  }, 150);
}

yearDigits.forEach((input, index) => {
  input.addEventListener("input", () => {
    const digit = input.value.replace(/\D/g, "").slice(-1);
    input.value = digit;

    if (digit) {
      animateDigit(input);

      if (index < yearDigits.length - 1) {
        yearDigits[index + 1].focus();
      } else {
        input.blur();
      }
    }
  });

  input.addEventListener("keydown", event => {
    if (event.key === "Backspace" && !input.value && index > 0) {
      yearDigits[index - 1].focus();
    }

    if (event.key === "ArrowLeft" && index > 0) {
      yearDigits[index - 1].focus();
    }

    if (event.key === "ArrowRight" && index < yearDigits.length - 1) {
      yearDigits[index + 1].focus();
    }

    if (event.key === "Enter") {
      letsGo.click();
    }
  });

  input.addEventListener("paste", event => {
    event.preventDefault();

    const pasted = (event.clipboardData || window.clipboardData)
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, 4);

    pasted.split("").forEach((digit, i) => {
      yearDigits[i].value = digit;
      animateDigit(yearDigits[i]);
    });

    const nextEmpty = yearDigits.find(input => !input.value);

    if (nextEmpty) {
      nextEmpty.focus();
    } else {
      yearDigits[3].blur();
    }
  });
});

/* Clear: digits fly away like steam */
clearYear.addEventListener("click", () => {
  yearDigits.forEach(input => {
    if (input.value) {
      input.classList.remove("steam");
      void input.offsetWidth;
      input.classList.add("steam");
    }
  });

  setTimeout(() => {
    yearDigits.forEach(input => {
      input.value = "";
      input.classList.remove("steam", "digit-pop");
      input.style.animationDelay = "";
    });

    yearDigits[0].focus();
  }, 550);
});

/* ----------------------------------
   YEAR VALIDATION
---------------------------------- */

letsGo.addEventListener("click", () => {
  const yearString = yearDigits.map(input => input.value).join("");

  if (yearString.length !== 4) {
    showPopup("🤔", "Wait a second!", "Please enter all four digits first.");
    return;
  }

  const year = Number(yearString);

  if (year < 2027) {
    showPopup(
      "🕰️",
      "Move on broo!",
      "Year has also Moved on!"
    );
    return;
  }

  if (year > 2027) {
    showPopup(
      "🚀",
      "Hold on!",
      "Where you got Time Machine!?"
    );
    return;
  }

  showSurprise();
});

/* ----------------------------------
   SURPRISE + MUSIC
---------------------------------- */

function showSurprise() {
  surpriseOverlay.classList.add("show");

  // Audio playback is attempted after the user's button click.
  audio.volume = 0.65;

  const playPromise = audio.play();

  if (playPromise && typeof playPromise.catch === "function") {
    playPromise.catch(() => {
      console.log("Audio playback was blocked by the browser.");
    });
  }
}

/* ----------------------------------
   50 CLICK RELOAD CHALLENGE
---------------------------------- */

reloadChallenge.addEventListener("click", () => {
  clickCount++;

  const progress =
    (clickCount / totalChallengeClicks) * 100;

  reloadChallenge.style.setProperty(
    "--progress",
    `${progress}%`
  );

  challengeLabel.textContent =
    `${clickCount} / ${totalChallengeClicks}`;

  if (clickCount >= totalChallengeClicks) {
    challengeLabel.textContent = "Reloading...";

    setTimeout(() => {
      window.location.reload();
    }, 350);
  }
});

/* ----------------------------------
   COPY / SELECTION PREVENTION
---------------------------------- */

document.addEventListener("contextmenu", event => {
  if (!event.target.closest("input")) {
    event.preventDefault();
  }
});

document.addEventListener("copy", event => {
  if (!event.target.closest("input")) {
    event.preventDefault();
  }
});

document.addEventListener("cut", event => {
  if (!event.target.closest("input")) {
    event.preventDefault();
  }
});

document.addEventListener("selectstart", event => {
  if (!event.target.closest("input")) {
    event.preventDefault();
  }
});

/* Prevent accidental image/text dragging */
document.addEventListener("dragstart", event => {
  event.preventDefault();
});

/* ----------------------------------
   INITIAL STATE
---------------------------------- */

showCard(0);