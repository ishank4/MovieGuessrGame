const ROUND_SECONDS = 15;
const RING_LENGTH = 326.73;
const WINNING_SCORE = 10;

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
  scored: false,
  scores: [0, 0],
  playerNames: ["Player 1", "Player 2"],
  winner: null,
  soundOn: true,
  audio: null
};

const els = {
  stage: document.querySelector(".stage"),
  roundNumber: document.querySelector("#roundNumber"),
  roundTotal: document.querySelector("#roundTotal"),
  player1Card: document.querySelector("#player1Card"),
  player2Card: document.querySelector("#player2Card"),
  player1Label: document.querySelector("#player1Label"),
  player2Label: document.querySelector("#player2Label"),
  player1Score: document.querySelector("#player1Score"),
  player2Score: document.querySelector("#player2Score"),
  player1Name: document.querySelector("#player1Name"),
  player2Name: document.querySelector("#player2Name"),
  nameSetup: document.querySelector("#nameSetup"),
  winnerBanner: document.querySelector("#winnerBanner"),
  winnerText: document.querySelector("#winnerText"),
  secondsLeft: document.querySelector("#secondsLeft"),
  timerProgress: document.querySelector("#timerProgress"),
  englishTitle: document.querySelector("#englishTitle"),
  answerPanel: document.querySelector("#answerPanel"),
  movieAnswer: document.querySelector("#movieAnswer"),
  startButton: document.querySelector("#startButton"),
  showButton: document.querySelector("#showButton"),
  player1Button: document.querySelector("#player1Button"),
  player2Button: document.querySelector("#player2Button"),
  nextButton: document.querySelector("#nextButton"),
  shuffleButton: document.querySelector("#shuffleButton"),
  soundButton: document.querySelector("#soundButton"),
  burstLayer: document.querySelector("#burstLayer")
};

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

  if (name === "score") {
    playTone(659.25, 0.07, "triangle", 0.1);
    playTone(880, 0.1, "triangle", 0.12, 0.07);
  }

  if (name === "win") {
    playNoise(0.24, 0.08);
    playTone(523.25, 0.1, "triangle", 0.13);
    playTone(659.25, 0.1, "triangle", 0.13, 0.1);
    playTone(783.99, 0.1, "triangle", 0.13, 0.2);
    playTone(1046.5, 0.24, "triangle", 0.14, 0.3);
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

function cleanPlayerName(value, fallback) {
  return value.trim().replace(/\s+/g, " ") || fallback;
}

function updatePlayerNames() {
  state.playerNames = [
    cleanPlayerName(els.player1Name.value, "Player 1"),
    cleanPlayerName(els.player2Name.value, "Player 2")
  ];
  els.player1Label.textContent = state.playerNames[0];
  els.player2Label.textContent = state.playerNames[1];
  els.player1Button.textContent = `${state.playerNames[0]} +1`;
  els.player2Button.textContent = `${state.playerNames[1]} +1`;
}

function updateScores() {
  updatePlayerNames();
  els.player1Score.textContent = String(state.scores[0]);
  els.player2Score.textContent = String(state.scores[1]);
  els.player1Card.classList.toggle("is-leading", state.scores[0] >= state.scores[1]);
  els.player2Card.classList.toggle("is-leading", state.scores[1] >= state.scores[0]);
}

function setScoreButtons(enabled) {
  const canScore = enabled && state.running && !state.scored && !state.winner;
  els.player1Button.disabled = !canScore;
  els.player2Button.disabled = !canScore;
}

function resetGameScore() {
  state.scores = [0, 0];
  state.winner = null;
  state.scored = false;
  els.winnerBanner.hidden = true;
  els.winnerText.textContent = "";
  updateScores();
  setScoreButtons(false);
}

function awardPoint(playerIndex) {
  if (!state.running || state.scored || state.winner) {
    return;
  }

  state.scores[playerIndex] += 1;
  state.scored = true;
  updateScores();
  setScoreButtons(false);
  playCue("score");

  if (!state.revealed) {
    revealAnswer();
  }

  if (state.scores[playerIndex] >= WINNING_SCORE) {
    state.winner = playerIndex + 1;
    window.clearInterval(state.timerId);
    state.running = false;
    els.winnerText.textContent = `${state.playerNames[playerIndex]} wins!`;
    els.winnerBanner.hidden = false;
    els.nextButton.disabled = true;
    els.showButton.disabled = true;
    playCue("win");
    launchBurst();
  }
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
  setScoreButtons(true);
  els.stage.classList.add("is-revealed");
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
  state.scored = false;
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
  setScoreButtons(true);
  startTimer();
}

function startGame() {
  if (!state.movies.length) {
    return;
  }

  state.index = 0;
  updatePlayerNames();
  els.nameSetup.hidden = true;
  resetGameScore();
  playCue("start");
  showRound();
}

function nextRound() {
  if (!state.movies.length) {
    return;
  }
  if (state.winner) {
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
  setTimer(ROUND_SECONDS);
  updateSoundButton();
  updateScores();
  setScoreButtons(false);
}

els.startButton.addEventListener("click", startGame);
els.showButton.addEventListener("click", revealAnswer);
els.player1Button.addEventListener("click", () => awardPoint(0));
els.player2Button.addEventListener("click", () => awardPoint(1));
els.player1Name.addEventListener("input", updatePlayerNames);
els.player2Name.addEventListener("input", updatePlayerNames);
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
  resetGameScore();
  els.nameSetup.hidden = false;
  els.roundNumber.textContent = "0";
  els.englishTitle.textContent = "Press Start to play";
  els.answerPanel.hidden = true;
  els.showButton.disabled = true;
  els.nextButton.disabled = true;
  els.startButton.textContent = "Start";
  els.stage.classList.remove("is-revealed");
  setTimer(ROUND_SECONDS);
  playCue("shuffle");
});

loadMovies();
