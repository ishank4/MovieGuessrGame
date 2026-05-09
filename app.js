const ROUND_SECONDS = 15;
const RING_LENGTH = 326.73;

const fallbackMovies = [
  { answer: "Kabhi Khushi Kabhie Gham...", prompt: "Sometimes Happiness, Sometimes Sorrow" },
  { answer: "Yeh Jawaani Hai Deewani", prompt: "This Youth Is Crazy" },
  { answer: "Dilwale Dulhania Le Jayenge", prompt: "The Big-Hearted One Will Take the Bride" },
  { answer: "Kuch Kuch Hota Hai", prompt: "Something Happens" },
  { answer: "Kal Ho Naa Ho", prompt: "Tomorrow May Never Come" }
];

const state = {
  movies: [],
  index: -1,
  secondsLeft: ROUND_SECONDS,
  timerId: null,
  revealed: false,
  running: false,
  soundOn: true,
  audio: null
};

const els = {
  stage: document.querySelector(".stage"),
  roundNumber: document.querySelector("#roundNumber"),
  roundTotal: document.querySelector("#roundTotal"),
  secondsLeft: document.querySelector("#secondsLeft"),
  timerProgress: document.querySelector("#timerProgress"),
  englishTitle: document.querySelector("#englishTitle"),
  answerPanel: document.querySelector("#answerPanel"),
  movieAnswer: document.querySelector("#movieAnswer"),
  roundHint: document.querySelector("#roundHint"),
  startButton: document.querySelector("#startButton"),
  showButton: document.querySelector("#showButton"),
  nextButton: document.querySelector("#nextButton"),
  shuffleButton: document.querySelector("#shuffleButton"),
  soundButton: document.querySelector("#soundButton"),
  burstLayer: document.querySelector("#burstLayer")
};

const hints = [
  "Act it out, sing it, gesture wildly. No judgment here.",
  "The clock is your villain. Go fast.",
  "Team up, shout guesses, enjoy the chaos.",
  "Tiny clue, big drama. Make it cinematic.",
  "Someone knows this. They just need to panic correctly."
];

function decodeEntities(value) {
  const textarea = document.createElement("textarea");
  textarea.innerHTML = value;
  return textarea.value;
}

function cleanText(value) {
  return decodeEntities(value)
    .replace(/â€œ|â€/g, "\"")
    .replace(/â€™/g, "'")
    .replace(/[“”]/g, "\"")
    .trim()
    .replace(/^"+|"+$/g, "")
    .trim();
}

function ensureAudio() {
  if (!state.soundOn) {
    return null;
  }

  if (!state.audio) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) {
      state.soundOn = false;
      updateSoundButton();
      return null;
    }
    state.audio = new AudioContext();
  }

  if (state.audio.state === "suspended") {
    state.audio.resume();
  }

  return state.audio;
}

function playTone(frequency, duration = 0.12, type = "sine", volume = 0.12, delay = 0) {
  const audio = ensureAudio();
  if (!audio) {
    return;
  }

  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  const start = audio.currentTime + delay;
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain);
  gain.connect(audio.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.03);
}

function playNoise(duration = 0.16, volume = 0.08) {
  const audio = ensureAudio();
  if (!audio) {
    return;
  }

  const buffer = audio.createBuffer(1, audio.sampleRate * duration, audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  }

  const source = audio.createBufferSource();
  const gain = audio.createGain();
  source.buffer = buffer;
  gain.gain.value = volume;
  source.connect(gain);
  gain.connect(audio.destination);
  source.start();
}

function playCue(name) {
  if (!state.soundOn) {
    return;
  }

  if (name === "start") {
    playTone(392, 0.08, "triangle", 0.12);
    playTone(523.25, 0.1, "triangle", 0.12, 0.08);
    playTone(659.25, 0.12, "triangle", 0.12, 0.16);
  }

  if (name === "tick") {
    playTone(880, 0.05, "square", 0.06);
  }

  if (name === "warning") {
    playTone(220, 0.08, "sawtooth", 0.08);
  }

  if (name === "reveal") {
    playNoise(0.18, 0.06);
    playTone(523.25, 0.09, "triangle", 0.13);
    playTone(659.25, 0.09, "triangle", 0.13, 0.08);
    playTone(783.99, 0.16, "triangle", 0.14, 0.16);
  }

  if (name === "shuffle") {
    playTone(311.13, 0.05, "square", 0.07);
    playTone(415.3, 0.05, "square", 0.07, 0.06);
    playTone(554.37, 0.05, "square", 0.07, 0.12);
  }
}

function parseMovies(text) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const separator = line.includes("→") ? "→" : "->";
      const parts = line.split(separator);
      if (parts.length < 2) {
        return null;
      }

      return {
        answer: cleanText(parts[0]),
        prompt: cleanText(parts.slice(1).join(separator))
      };
    })
    .filter((movie) => movie && movie.answer && movie.prompt);
}

function shuffleMovies() {
  for (let i = state.movies.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [state.movies[i], state.movies[j]] = [state.movies[j], state.movies[i]];
  }
}

function updateSoundButton() {
  els.soundButton.textContent = state.soundOn ? "Sound On" : "Sound Off";
  els.soundButton.setAttribute("aria-pressed", String(state.soundOn));
}

function setHint(message) {
  els.roundHint.textContent = message;
}

function launchBurst() {
  const colors = ["#f2b84b", "#3fc1b8", "#ef7dc0", "#f7f2e9"];
  const centerX = window.innerWidth / 2;
  const centerY = window.innerHeight * 0.58;

  for (let i = 0; i < 22; i += 1) {
    const spark = document.createElement("span");
    const angle = (Math.PI * 2 * i) / 22;
    const distance = 90 + Math.random() * 150;
    spark.className = "spark";
    spark.style.left = `${centerX}px`;
    spark.style.top = `${centerY}px`;
    spark.style.setProperty("--spark-x", `${Math.cos(angle) * distance}px`);
    spark.style.setProperty("--spark-y", `${Math.sin(angle) * distance}px`);
    spark.style.setProperty("--spark-color", colors[i % colors.length]);
    els.burstLayer.appendChild(spark);
    window.setTimeout(() => spark.remove(), 820);
  }
}

function setTimer(seconds) {
  state.secondsLeft = seconds;
  els.secondsLeft.textContent = String(seconds);
  const elapsed = ROUND_SECONDS - seconds;
  const offset = (elapsed / ROUND_SECONDS) * RING_LENGTH;
  els.timerProgress.style.strokeDashoffset = String(offset);
  els.stage.classList.toggle("is-low", seconds <= 5);

  if (state.running && !state.revealed && seconds > 0 && seconds <= 5) {
    playCue(seconds <= 3 ? "warning" : "tick");
    setHint(seconds <= 3 ? "Last chance. Say something brave." : "Five seconds. The room should be loud now.");
  }
}

function revealAnswer() {
  if (!state.movies.length || state.revealed) {
    return;
  }

  state.revealed = true;
  window.clearInterval(state.timerId);
  els.answerPanel.hidden = false;
  els.movieAnswer.textContent = state.movies[state.index].answer;
  els.showButton.disabled = true;
  els.nextButton.disabled = false;
  els.stage.classList.add("is-revealed");
  setHint("Answer revealed. Lock in the reactions.");
  playCue("reveal");
  launchBurst();
}

function startTimer() {
  window.clearInterval(state.timerId);
  setTimer(ROUND_SECONDS);
  state.timerId = window.setInterval(() => {
    setTimer(state.secondsLeft - 1);
    if (state.secondsLeft <= 0) {
      revealAnswer();
    }
  }, 1000);
}

function showRound() {
  const movie = state.movies[state.index];
  state.revealed = false;
  els.stage.classList.remove("is-revealed");
  els.englishTitle.textContent = movie.prompt;
  els.movieAnswer.textContent = "";
  els.answerPanel.hidden = true;
  els.roundNumber.textContent = String(state.index + 1);
  els.roundTotal.textContent = String(state.movies.length);
  els.showButton.disabled = false;
  els.nextButton.disabled = true;
  els.startButton.textContent = "Restart";
  state.running = true;
  setHint(hints[state.index % hints.length]);
  startTimer();
}

function startGame() {
  if (!state.movies.length) {
    return;
  }

  state.index = 0;
  playCue("start");
  showRound();
}

function nextRound() {
  if (!state.movies.length) {
    return;
  }

  state.index += 1;
  if (state.index >= state.movies.length) {
    shuffleMovies();
    state.index = 0;
  }
  playCue("start");
  showRound();
}

async function loadMovies() {
  try {
    const response = await fetch("movies.txt", { cache: "no-store" });
    if (!response.ok) {
      throw new Error("Could not load movies.txt");
    }
    state.movies = parseMovies(await response.text());
  } catch (error) {
    state.movies = fallbackMovies;
  }

  if (!state.movies.length) {
    state.movies = fallbackMovies;
  }

  shuffleMovies();
  els.roundTotal.textContent = String(state.movies.length);
  els.englishTitle.textContent = "Press Start to play";
  setHint("Press Start when everyone is ready.");
  setTimer(ROUND_SECONDS);
  updateSoundButton();
}

els.startButton.addEventListener("click", startGame);
els.showButton.addEventListener("click", revealAnswer);
els.nextButton.addEventListener("click", nextRound);
els.soundButton.addEventListener("click", () => {
  state.soundOn = !state.soundOn;
  updateSoundButton();
  if (state.soundOn) {
    playCue("start");
  }
});
els.shuffleButton.addEventListener("click", () => {
  shuffleMovies();
  state.index = -1;
  window.clearInterval(state.timerId);
  state.running = false;
  state.revealed = false;
  els.roundNumber.textContent = "0";
  els.englishTitle.textContent = "Press Start to play";
  setHint("Fresh order. Same pressure.");
  els.answerPanel.hidden = true;
  els.showButton.disabled = true;
  els.nextButton.disabled = true;
  els.startButton.textContent = "Start";
  els.stage.classList.remove("is-revealed");
  setTimer(ROUND_SECONDS);
  playCue("shuffle");
});

loadMovies();
