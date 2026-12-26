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
   SOUND EFFECTS (made in the browser, no files needed)
---------------------------------- */

let soundContext = null;
let noiseBuffer = null;

// Browsers only allow sound after the user touches the page.
function getSoundContext() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;

  if (!soundContext) {
    soundContext = new AudioContextClass();

    // Two seconds of random noise, used for the swish and steam sounds.
    noiseBuffer = soundContext.createBuffer(
      1, soundContext.sampleRate * 2, soundContext.sampleRate
    );
    const samples = noiseBuffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) {
      samples[i] = Math.random() * 2 - 1;
    }
  }

  if (soundContext.state !== "running") {
    soundContext.resume().catch(() => {});
  }

  return soundContext;
}

["pointerdown", "pointerup", "keydown"].forEach(type => {
  document.addEventListener(type, getSoundContext, { passive: true });
});

// One piece of filtered noise whose pitch slides and volume rises then fades.
function playNoise({ delay = 0, duration, type, from, to, q = 1, volume, attack = .02 }) {
  const context = getSoundContext();
  if (!context) return;

  const start = context.currentTime + delay;
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();

  source.buffer = noiseBuffer;
  filter.type = type;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(to, start + duration);
  gain.gain.setValueAtTime(.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + attack);
  gain.gain.exponentialRampToValueAtTime(.0001, start + duration);

  source.connect(filter).connect(gain).connect(context.destination);
  source.start(start, Math.random() * .4);
  source.stop(start + duration + .02);
}

// One soft musical note whose pitch slides.
function playTone({ delay = 0, duration, from, to, volume, wave = "sine" }) {
  const context = getSoundContext();
  if (!context) return;

  const start = context.currentTime + delay;
  const oscillator = context.createOscillator();
  const gain = context.createGain();

  oscillator.type = wave;
  oscillator.frequency.setValueAtTime(from, start);
  oscillator.frequency.exponentialRampToValueAtTime(to, start + duration * .6);
  gain.gain.setValueAtTime(.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + .012);
  gain.gain.exponentialRampToValueAtTime(.0001, start + duration);

  oscillator.connect(gain).connect(context.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + .02);
}

// Paper card: a crisp snap followed by a swish.
function playThrowSound(strength) {
  const loudness = .25 + Math.min(1, strength) * .2;

  playNoise({ duration: .05, type: "highpass", from: 3500, to: 2500,
              volume: loudness * .7, attack: .003 });
  playNoise({ duration: .3, type: "bandpass", from: 3200, to: 600,
              q: .9, volume: loudness, attack: .045 });
}

// The swish backwards, ending with a soft tap as the card lands.
function playReturnSound(seconds) {
  playNoise({ duration: seconds, type: "bandpass", from: 600, to: 2800,
              q: .9, volume: .3, attack: seconds * .75 });
  playNoise({ delay: seconds, duration: .07, type: "lowpass", from: 1400,
              to: 500, volume: .35, attack: .003 });
}

// Cute "bloop" that goes a little higher for each digit.
function playDigitSound(position, delay = 0) {
  const note = [523, 659, 784, 1047][position] || 659;

  playTone({ delay, duration: .16, from: note * .75, to: note * 1.25, volume: .2 });
  playTone({ delay: delay + .06, duration: .12, from: note * 2, to: note * 2.5,
             volume: .06, wave: "triangle" });
}

// Water turning into steam: tiny bubbles, then a long fading hiss.
function playSteamSound() {
  for (let i = 0; i < 9; i++) {
    const pitch = 280 + Math.random() * 500;
    playTone({ delay: i * .032 + Math.random() * .02, duration: .06,
               from: pitch, to: pitch * 2.2, volume: .07 });
  }

  playNoise({ duration: 1.25, type: "highpass", from: 1800, to: 7500,
              volume: .22, attack: .09 });
  playNoise({ delay: .05, duration: .85, type: "bandpass", from: 3000,
              to: 9000, q: .7, volume: .14, attack: .12 });
}

/* ----------------------------------
   CARD DECK
---------------------------------- */

const GRAVITY = 3200;          // pixels per second, per second
const DECK_DEPTH = 2;          // cards visible under the top card
const flightPaths = new Map(); // how each thrown card flew, for "Previous"

function setPose(card, pose) {
  card.style.transform =
    `translate3d(${pose.x}px, ${pose.y}px, 0) rotate(${pose.a}rad)`;
}

// Where a card sits in the deck. depth 0 is the top card.
function deckTransform(depth) {
  const tilt = depth === 0 ? 0 : (depth % 2 ? 1 : -1) * Math.min(depth, 1) * .9;

  // How much of each lower card peeks out (less on short screens).
  const peek = window.innerHeight <= 650 ? 4.5 : 6;
  const drop = depth * (cards[0].offsetHeight * .0175 + peek);

  return `translate3d(0, ${drop}px, 0) rotate(${tilt}deg) ` +
         `scale(${1 - depth * .035})`;
}

// "lift" (0 to 1) raises the cards underneath while the top one is dragged.
function layoutDeck(lift = 0) {
  cards.forEach((card, i) => {
    const depth = i - currentIndex;
    const isTop = depth === 0;

    card.classList.toggle("active", isTop);
    card.inert = !isTop;

    // Cards that are flying or being dragged are positioned elsewhere.
    if (card.motion || (drag && drag.card === card)) return;

    const visible = depth >= 0 && depth <= DECK_DEPTH;

    card.classList.toggle("in-deck", visible && !isTop);
    card.style.transition = lift && !isTop ? "none" : "";
    card.style.zIndex = visible ? String(10 - depth) : "";
    card.style.transform = visible
      ? deckTransform(isTop ? 0 : depth - lift)
      : "";
  });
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

function showCard(index) {
  currentIndex = index;
  layoutDeck();
  updateControls();
}

function stopMotion(card) {
  if (card.motion) cancelAnimationFrame(card.motion.frame);
  card.motion = null;
  card.classList.remove("flying");
}

function cancelDrag() {
  if (!drag) return;

  cancelAnimationFrame(drag.frame);
  drag.card.classList.remove("dragging");
  document.body.classList.remove("dragging-background");
  drag = null;
}

function restackAllCards() {
  cancelDrag();
  cards.forEach(stopMotion);
  flightPaths.clear();
  showCard(0);
  playThrowSound(.4);

  stage.classList.remove("shake");
  void stage.offsetWidth;
  stage.classList.add("shake");
}

/* ----------------------------------
   PHYSICS DRAG AND THROW
---------------------------------- */

let drag = null;

function updateBackground(x, y, force) {
  const px = Math.max(0, Math.min(100, (x / window.innerWidth) * 100));
  const py = Math.max(0, Math.min(100, (y / window.innerHeight) * 100));

  document.body.style.setProperty("--glow-x", `${px}%`);
  document.body.style.setProperty("--glow-y", `${py}%`);

  document.body.classList.toggle("dragging-background", force > 2);
}

const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value));

// Position of the card so that the held point stays under the finger
// while the card swings around it.
function heldPose(d) {
  const cos = Math.cos(d.angle);
  const sin = Math.sin(d.angle);

  return {
    x: d.x + d.grabX - (d.grabX * cos - d.grabY * sin),
    y: d.y + d.grabY - (d.grabX * sin + d.grabY * cos),
    a: d.angle
  };
}

// Runs every screen frame while a card is held.
function swing(now) {
  if (!drag) return;

  const dt = Math.min(.032, Math.max(.001, (now - drag.frameTime) / 1000));
  drag.frameTime = now;

  const { w, h, grabX, grabY } = drag;
  const distance = Math.hypot(drag.x, drag.y);

  // Finger speed fades out when the finger stops moving.
  const idle = performance.now() - drag.lastTime > 60;
  const vx = idle ? 0 : drag.velocityX;
  const vy = idle ? 0 : drag.velocityY;

  // The far side of the card trails behind the finger...
  const trail = (-(grabY / h) * vx + (grabX / w) * vy) * .22;
  // ...and the heavier side sags down under gravity.
  const sag = -(grabX / (w / 2)) * .13 * Math.min(1, distance / 50);
  const lean = (-(grabY / h) * drag.x + (grabX / w) * drag.y) * .0012;

  const target = clamp(trail + sag + lean, .55);

  // Damped spring, so the card swings and settles naturally.
  drag.spin += ((target - drag.angle) * 170 - drag.spin * 17) * dt;
  drag.angle += drag.spin * dt;

  setPose(drag.card, heldPose(drag));
  layoutDeck(currentIndex < cards.length - 1 ? Math.min(1, distance / 140) : 0);

  drag.frame = requestAnimationFrame(swing);
}

function pointerDown(event) {
  const card = event.currentTarget;

  if (!card.classList.contains("active") || card.motion || drag) return;
  if (event.button !== 0) return;

  // Inputs and buttons should work normally, not trigger dragging.
  if (event.target.closest("input, button, textarea, select, a")) {
    return;
  }

  const rect = stage.getBoundingClientRect();
  const now = performance.now();

  drag = {
    card,
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    // The held point, measured from the centre of the card.
    grabX: event.clientX - (rect.left + rect.width / 2),
    grabY: event.clientY - (rect.top + rect.height / 2),
    w: card.offsetWidth,
    h: card.offsetHeight,
    samples: [{ x: event.clientX, y: event.clientY, t: now }],
    lastTime: now,
    frameTime: now,
    velocityX: 0,
    velocityY: 0,
    x: 0,
    y: 0,
    angle: 0,
    spin: 0
  };

  card.classList.add("dragging");
  card.style.transition = "none";
  card.setPointerCapture(event.pointerId);
  drag.frame = requestAnimationFrame(swing);
}

// Finger speed (pixels per second) over the last tenth of a second.
function trackVelocity(event) {
  const now = performance.now();

  drag.samples.push({ x: event.clientX, y: event.clientY, t: now });
  while (drag.samples.length > 2 && now - drag.samples[0].t > 100) {
    drag.samples.shift();
  }

  const first = drag.samples[0];
  const seconds = Math.max(.016, (now - first.t) / 1000);

  drag.velocityX = (event.clientX - first.x) / seconds;
  drag.velocityY = (event.clientY - first.y) / seconds;
  drag.lastTime = now;
}

function pointerMove(event) {
  if (!drag || event.pointerId !== drag.pointerId) return;

  drag.x = event.clientX - drag.startX;
  drag.y = event.clientY - drag.startY;
  trackVelocity(event);

  updateBackground(event.clientX, event.clientY, Math.hypot(drag.x, drag.y));
}

function pointerUp(event) {
  if (!drag || event.pointerId !== drag.pointerId) return;

  const data = drag;

  // A finger that paused before lifting is not a flick.
  if (performance.now() - data.lastTime > 90) {
    data.velocityX = 0;
    data.velocityY = 0;
  }

  const distance = Math.hypot(data.x, data.y);
  const speed = Math.hypot(data.velocityX, data.velocityY);

  const shouldThrow =
    event.type === "pointerup" &&
    currentIndex < cards.length - 1 &&
    (distance > 75 || (speed > 550 && distance > 12));

  cancelDrag();

  if (shouldThrow) {
    throwCard(data);
  } else {
    returnCard(data.card);
  }
}

function returnCard(card) {
  layoutDeck();
  card.style.transition = "transform .45s cubic-bezier(.2, 1.3, .35, 1)";
  card.style.transform = deckTransform(0);
}

function throwCard(data) {
  const card = data.card;
  const pose = heldPose(data);
  const distance = Math.hypot(data.x, data.y) || 1;

  let vx = data.velocityX;
  let vy = data.velocityY;
  const speed = Math.hypot(vx, vy);

  // A slow drag still gets enough push to leave the screen.
  const minimumSpeed = 1100;

  if (speed < minimumSpeed) {
    const dirX = speed > 100 ? vx / speed : data.x / distance;
    const dirY = speed > 100 ? vy / speed : data.y / distance;
    vx = dirX * minimumSpeed;
    vy = dirY * minimumSpeed - 250;
  }

  vx = clamp(vx, 3200);
  vy = clamp(vy, 3200);

  // A push away from the centre makes the card spin (like a real card).
  const inertia = (data.w * data.w + data.h * data.h) / 12;
  const spin = clamp(
    (data.grabX * vy - data.grabY * vx) / inertia * .8 + data.spin * .5,
    11
  );

  const rect = stage.getBoundingClientRect();
  const centreX = rect.left + rect.width / 2;
  const centreY = rect.top + rect.height / 2;
  const radius = Math.hypot(data.w, data.h) / 2;

  const path = [{ ...pose, t: 0 }];
  flightPaths.set(card, path);

  card.motion = { frame: 0 };
  card.classList.add("flying");
  card.classList.remove("in-deck");
  card.style.transition = "none";
  card.style.zIndex = String(100 - currentIndex);

  playThrowSound(speed / 2500);
  showCard(currentIndex + 1); // the next card is ready immediately

  let start = null;
  let previous = 0;

  function fly(now) {
    if (start === null) start = now - 16;

    const t = (now - start) / 1000;
    const dt = Math.min(.032, t - previous);
    previous = t;

    vy += GRAVITY * dt;
    pose.x += vx * dt;
    pose.y += vy * dt;
    pose.a += spin * dt;

    setPose(card, pose);
    path.push({ ...pose, t });

    const x = centreX + pose.x;
    const y = centreY + pose.y;
    const gone =
      x < -radius || x > window.innerWidth + radius ||
      y > window.innerHeight + radius || y < -radius;

    if (gone || t > 2) {
      stopMotion(card);
      layoutDeck();
    } else {
      card.motion.frame = requestAnimationFrame(fly);
    }
  }

  card.motion.frame = requestAnimationFrame(fly);
}

// "Previous Card": play the same flight backwards.
function bringBackCard(index) {
  const card = cards[index];
  const path = flightPaths.get(card);

  stopMotion(card);

  if (!path) {
    showCard(index);
    return;
  }

  flightPaths.delete(card);

  const flightTime = path[path.length - 1].t;
  const settleTime = .2; // from the release point back onto the deck
  const release = path[0];

  card.motion = { frame: 0 };
  card.classList.add("flying");
  card.classList.remove("in-deck");
  card.style.transition = "none";
  card.style.zIndex = String(100 - index);
  setPose(card, path[path.length - 1]);

  playReturnSound(flightTime + settleTime * .6);
  showCard(index);

  let start = null;
  let step = path.length - 1;

  function rewind(now) {
    if (start === null) start = now;

    const elapsed = (now - start) / 1000;

    if (elapsed < flightTime) {
      const t = flightTime - elapsed;
      while (step > 0 && path[step - 1].t >= t) step--;

      const next = path[step];
      const before = path[Math.max(0, step - 1)];
      const mix = (t - before.t) / (next.t - before.t || 1);

      setPose(card, {
        x: before.x + (next.x - before.x) * mix,
        y: before.y + (next.y - before.y) * mix,
        a: before.a + (next.a - before.a) * mix
      });
    } else {
      const p = Math.min(1, (elapsed - flightTime) / settleTime);
      const left = Math.pow(1 - p, 3);

      setPose(card, {
        x: release.x * left,
        y: release.y * left,
        a: release.a * left
      });

      if (p === 1) {
        stopMotion(card);
        layoutDeck();
        return;
      }
    }

    card.motion.frame = requestAnimationFrame(rewind);
  }

  card.motion.frame = requestAnimationFrame(rewind);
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
  if (currentIndex <= 0) return;

  cancelDrag();
  bringBackCard(currentIndex - 1);
});

restackBtn.addEventListener("click", restackAllCards);
window.addEventListener("resize", () => layoutDeck());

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

function animateDigit(input, soundDelay = 0) {
  playDigitSound(yearDigits.indexOf(input), soundDelay);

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
      animateDigit(yearDigits[i], i * .09);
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
  if (yearDigits.some(input => input.value)) playSteamSound();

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