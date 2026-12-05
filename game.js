(() => {
  const WIDTH = 960;
  const HEIGHT = 540;
  const PADDLE_WIDTH = 13;
  const PADDLE_HEIGHT = 84;
  const BALL_RADIUS = 9;
  const PADDLE_SPEED = 7;
  const NORMAL_BOT_ANTICIPATION = 0.4;
  const NORMAL_BOT_DEAD_ZONE = 8;
  const NORMAL_BOT_RESPONSE_SPEED = 3.6;
  const ULTRON_BOT_DEAD_ZONE = 6;
  const ULTRON_BOT_RESPONSE_SPEED = 3.95;
  const ULTRON_PADDLE_X_RANGE = 10;
  const ULTRON_PADDLE_SWAY_PERIOD_MS = 5200;
  const RIGHT_PADDLE_HOME_X = WIDTH - 38 - PADDLE_WIDTH;
  const SERVE_COUNTDOWN_MS = 3000;
  const ROAST_DISPLAY_MS = 3200;
  const JARVIS_LINES = [
    'Jarvis, clip that.',
    'Jarvis, this is too easy.',
    'Jarvis, calculated.',
    'That point was inevitable.',
    'A predictable outcome.',
    'You may wish to recalibrate your strategy.',
    'One point closer to perfection.',
    'I saw that coming.',
    'Your defense has left the chat.',
    'Shall I slow down?',
    'Another point for the machine.'
  ];

  const setupScreen = document.querySelector('#setup-screen');
  const gameScreen = document.querySelector('#game-screen');
  const resultScreen = document.querySelector('#result-screen');
  const setupForm = document.querySelector('#setup-form');
  const canvas = document.querySelector('#game-canvas');
  const context = canvas.getContext('2d');
  const arena = document.querySelector('#arena');
  const robotGuest = document.querySelector('#robot-guest');
  const leftNameInput = document.querySelector('#left-name');
  const rightNameInput = document.querySelector('#right-name');
  const controlsCopy = document.querySelector('#controls-copy');
  const gameControls = document.querySelector('#game-controls');
  const gameLiveStatus = document.querySelector('#game-live-status');
  const pauseButton = document.querySelector('#pause-button');
  const pauseOverlay = document.querySelector('#pause-overlay');
  const serveCountdown = document.querySelector('#serve-countdown');
  const serveCountdownNumber = document.querySelector('#serve-countdown-number');
  const roastMessage = document.querySelector('#roast-message');
  const resultRoastMessage = document.querySelector('#result-roast-message');
  const matchTimer = document.querySelector('#match-timer');
  const leftScoreOutput = document.querySelector('#left-score');
  const rightScoreOutput = document.querySelector('#right-score');
  const leftScoreName = document.querySelector('#left-score-name');
  const rightScoreName = document.querySelector('#right-score-name');
  const matchBadge = document.querySelector('#match-badge');
  const audioContextClass = window.AudioContext || window.webkitAudioContext;

  let game = null;
  let animationFrame = 0;
  let previousFrame = 0;
  let glowTimer = 0;
  let glowEndTimer = 0;
  let roastTimer = 0;
  let resultRoastTimer = 0;
  let audioContext = null;
  const keysDown = new Set();

  function selectedOpponent() {
    return document.querySelector('input[name="opponent"]:checked').value;
  }

  function selectedTarget() {
    return document.querySelector('input[name="matchTarget"]:checked').value;
  }

  function controlDescription(isBot, difficulty) {
    if (isBot) {
      const botLevel = difficulty ? ` (${difficulty[0].toUpperCase()}${difficulty.slice(1)})` : '';
      return `Move your paddle: <kbd>W</kbd> / <kbd>S</kbd> <span class="note-separator">·</span> Jarvis${botLevel} controls the right paddle`;
    }
    return 'Left paddle: <kbd>W</kbd> / <kbd>S</kbd> <span class="note-separator">·</span> Right paddle: <kbd>↑</kbd> / <kbd>↓</kbd>';
  }

  function updateSetup() {
    const isBot = selectedOpponent() === 'jarvis';
    document.querySelector('#right-player-field').hidden = isBot;
    document.querySelector('#jarvis-player-field').hidden = !isBot;
    document.querySelector('#bot-difficulty-field').hidden = !isBot;
    rightNameInput.disabled = isBot;
    controlsCopy.innerHTML = controlDescription(isBot);
    leftNameInput.placeholder = 'Player alpha';
    rightNameInput.placeholder = 'Player omega';
  }

  function showScreen(screen) {
    setupScreen.hidden = screen !== setupScreen;
    gameScreen.hidden = screen !== gameScreen;
    resultScreen.hidden = screen !== resultScreen;
  }

  function paddle(x) {
    return { x, y: (HEIGHT - PADDLE_HEIGHT) / 2, width: PADDLE_WIDTH, height: PADDLE_HEIGHT };
  }

  function makeBall(direction) {
    const verticalSpeed = (Math.random() * 3.6) - 1.8;
    return {
      x: WIDTH / 2,
      y: HEIGHT / 2,
      vx: direction * (4.8 + Math.random() * 0.8),
      vy: verticalSpeed === 0 ? 1 : verticalSpeed,
      radius: BALL_RADIUS
    };
  }

  function makeCenteredBall() {
    return {
      x: WIDTH / 2,
      y: HEIGHT / 2,
      vx: 0,
      vy: 0,
      radius: BALL_RADIUS
    };
  }

  function startMatch(config) {
    ensureAudioContext();
    stopGlow();
    clearRoastMessage();
    clearResultRoastMessage();
    window.cancelAnimationFrame(animationFrame);
    keysDown.clear();
    game = {
      ...config,
      left: paddle(38),
      right: paddle(RIGHT_PADDLE_HOME_X),
      rightHomeX: RIGHT_PADDLE_HOME_X,
      ultronPaddleElapsed: 0,
      ball: makeBall(Math.random() < 0.5 ? -1 : 1),
      leftScore: 0,
      rightScore: 0,
      elapsed: 0,
      serveCountdownMs: 0,
      serveDirection: 1,
      paused: false,
      running: true,
    };
    document.body.classList.toggle('bot-match', game.opponent === 'jarvis');
    document.body.classList.toggle('ultron-match', game.opponent === 'jarvis' && game.difficulty === 'ultron');
    arena.classList.toggle('bot-mode', game.opponent === 'jarvis');
    document.querySelector('#game-title').textContent = game.opponent === 'jarvis'
      ? 'You vs. Jarvis'
      : `${game.leftName} vs. ${game.rightName}`;
    document.querySelector('#game-title').title = document.querySelector('#game-title').textContent;
    document.querySelector('#match-timer').hidden = game.target !== 'endless';
    matchBadge.textContent = game.target === 'endless' ? 'ENDLESS / NO WINNER' : `FIRST TO ${game.target}`;
    gameControls.innerHTML = controlDescription(game.opponent === 'jarvis', game.difficulty);
    pauseButton.textContent = 'Pause';
    pauseOverlay.hidden = true;
    updateServeCountdownDisplay();
    gameLiveStatus.textContent = `Match started. ${game.leftName} versus ${game.rightName}.`;
    updateScoreboard();
    showScreen(gameScreen);
    resizeCanvas();
    drawGame();
    if (game.opponent === 'jarvis') {
      scheduleRobotGlow();
    }
    previousFrame = 0;
    animationFrame = window.requestAnimationFrame(frame);
  }

  function updateScoreboard() {
    if (!game) return;
    leftScoreName.textContent = game.leftName;
    rightScoreName.textContent = game.rightName;
    leftScoreOutput.textContent = game.leftScore;
    rightScoreOutput.textContent = game.rightScore;
    matchTimer.textContent = formatTime(game.elapsed);
  }

  function updateServeCountdownDisplay() {
    const remaining = game && game.serveCountdownMs > 0
      ? Math.ceil(game.serveCountdownMs / 1000)
      : 0;
    serveCountdown.hidden = remaining === 0;
    if (remaining > 0 && serveCountdownNumber.textContent !== String(remaining)) {
      serveCountdownNumber.textContent = remaining;
    }
  }

  function formatTime(milliseconds) {
    const totalSeconds = Math.floor(milliseconds / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    if (hours > 0) {
      return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    }
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  function frame(timestamp) {
    if (!game || !game.running) return;
    const delta = previousFrame ? Math.min((timestamp - previousFrame) / 16.667, 2) : 1;
    const elapsedMs = game.lastTimestamp ? timestamp - game.lastTimestamp : 0;
    previousFrame = timestamp;
    if (!game.paused) {
      game.elapsed += elapsedMs;
      if (game.serveCountdownMs > 0) {
        game.serveCountdownMs = Math.max(0, game.serveCountdownMs - elapsedMs);
        updateServeCountdownDisplay();
        if (game.serveCountdownMs === 0) {
          game.ball = makeBall(game.serveDirection);
        }
      } else {
        movePaddles(delta);
        moveBall(delta);
      }
      updateScoreboard();
    }
    game.lastTimestamp = timestamp;
    drawGame();
    animationFrame = window.requestAnimationFrame(frame);
  }

  function movePaddles(delta) {
    if (keysDown.has('KeyW')) game.left.y -= PADDLE_SPEED * delta;
    if (keysDown.has('KeyS')) game.left.y += PADDLE_SPEED * delta;

    if (game.opponent === 'jarvis') {
      moveJarvis(delta);
    } else {
      if (keysDown.has('ArrowUp')) game.right.y -= PADDLE_SPEED * delta;
      if (keysDown.has('ArrowDown')) game.right.y += PADDLE_SPEED * delta;
    }
    if (game.opponent === 'jarvis' && game.difficulty === 'ultron') {
      game.ultronPaddleElapsed += delta * 16.667;
      const phase = game.ultronPaddleElapsed / ULTRON_PADDLE_SWAY_PERIOD_MS * Math.PI * 2;
      game.right.x = game.rightHomeX + Math.sin(phase) * ULTRON_PADDLE_X_RANGE;
    } else {
      game.right.x = game.rightHomeX;
    }
    clampPaddle(game.left);
    clampPaddle(game.right);
  }

  function moveJarvis(delta) {
    let targetY = HEIGHT / 2;
    const isUltron = game.difficulty === 'ultron';
    const isNormal = game.difficulty === 'normal';
    if (game.ball.vx > 0) {
      if (isUltron || isNormal) {
        const timeToPaddle = Math.max(0, (game.right.x - game.ball.x) / game.ball.vx);
        const projected = game.ball.y + game.ball.vy * timeToPaddle;
        const travel = HEIGHT - game.ball.radius * 2;
        const reflected = ((projected - game.ball.radius) % (travel * 2) + travel * 2) % (travel * 2);
        const predictedY = game.ball.radius + (reflected <= travel ? reflected : travel * 2 - reflected);
        targetY = isNormal
          ? game.ball.y + (predictedY - game.ball.y) * NORMAL_BOT_ANTICIPATION
          : predictedY;
      } else {
        targetY = game.ball.y;
      }
    }
    const center = game.right.y + game.right.height / 2;
    const difference = targetY - center;
    const deadZone = isUltron ? ULTRON_BOT_DEAD_ZONE : isNormal ? NORMAL_BOT_DEAD_ZONE : 10;
    const responseSpeed = isUltron ? ULTRON_BOT_RESPONSE_SPEED : isNormal ? NORMAL_BOT_RESPONSE_SPEED : 3.3;
    if (Math.abs(difference) > deadZone) {
      const movement = Math.min(Math.abs(difference), responseSpeed * delta);
      game.right.y += Math.sign(difference) * movement;
    }
  }

  function clampPaddle(paddleToClamp) {
    paddleToClamp.y = Math.max(0, Math.min(HEIGHT - paddleToClamp.height, paddleToClamp.y));
  }

  function moveBall(delta) {
    const ball = game.ball;
    ball.x += ball.vx * delta;
    ball.y += ball.vy * delta;

    if (ball.y - ball.radius <= 0 || ball.y + ball.radius >= HEIGHT) {
      ball.vy *= -1;
      ball.y = Math.max(ball.radius, Math.min(HEIGHT - ball.radius, ball.y));
    }

    if (ball.vx < 0 && hitsPaddle(ball, game.left)) {
      bounceFromPaddle(ball, game.left, 1);
    } else if (ball.vx > 0 && hitsPaddle(ball, game.right)) {
      bounceFromPaddle(ball, game.right, -1);
    }

    if (ball.x + ball.radius < 0) {
      awardPoint('right');
    } else if (ball.x - ball.radius > WIDTH) {
      awardPoint('left');
    }
  }

  function hitsPaddle(ball, paddleToHit) {
    return ball.x + ball.radius >= paddleToHit.x
      && ball.x - ball.radius <= paddleToHit.x + paddleToHit.width
      && ball.y + ball.radius >= paddleToHit.y
      && ball.y - ball.radius <= paddleToHit.y + paddleToHit.height;
  }

  function bounceFromPaddle(ball, paddleHit, direction) {
    const offset = (ball.y - (paddleHit.y + paddleHit.height / 2)) / (paddleHit.height / 2);
    const speed = Math.min(10, Math.hypot(ball.vx, ball.vy) * 1.045);
    const angle = offset * 0.95;
    ball.vx = direction * speed * Math.cos(angle);
    ball.vy = speed * Math.sin(angle);
    ball.x = direction > 0
      ? paddleHit.x + paddleHit.width + ball.radius
      : paddleHit.x - ball.radius;
  }

  function awardPoint(side) {
    if (side === 'left') {
      game.leftScore += 1;
    } else {
      game.rightScore += 1;
    }
    updateScoreboard();
    const roastLine = playPointSound(side);
    gameLiveStatus.textContent = `${side === 'left' ? game.leftName : game.rightName} scores. ${game.leftScore} to ${game.rightScore}.`;

    if (game.target !== 'endless' && (game.leftScore >= game.target || game.rightScore >= game.target)) {
      finishMatch('winner', roastLine);
      return;
    }
    game.ball = makeCenteredBall();
    game.serveDirection = side === 'left' ? 1 : -1;
    game.serveCountdownMs = SERVE_COUNTDOWN_MS;
    updateServeCountdownDisplay();
  }

  function finishMatch(reason, finalRoastLine = null) {
    if (!game || !game.running) return;
    game.running = false;
    game.serveCountdownMs = 0;
    updateServeCountdownDisplay();
    clearRoastMessage();
    clearResultRoastMessage();
    if (finalRoastLine) showResultRoastMessage(finalRoastLine);
    stopGlow();
    window.cancelAnimationFrame(animationFrame);
    const hasWinner = reason === 'winner';
    const winner = hasWinner
      ? (game.leftScore > game.rightScore ? game.leftName : game.rightName)
      : '';
    document.querySelector('#result-title').textContent = hasWinner
      ? `${winner} wins!`
      : (game.target === 'endless' ? 'Endless, complete.' : 'Match ended.');
    document.querySelector('#result-description').textContent = game.target === 'endless'
      ? `No winner this time. You played for ${formatTime(game.elapsed)}.`
      : hasWinner
        ? `First to ${game.target}. A rally well played.`
        : 'You called time on this match.';
    document.querySelector('#result-left-name').textContent = game.leftName;
    document.querySelector('#result-right-name').textContent = game.rightName;
    document.querySelector('#result-left-score').textContent = game.leftScore;
    document.querySelector('#result-right-score').textContent = game.rightScore;
    showScreen(resultScreen);
    gameLiveStatus.textContent = hasWinner ? `${winner} wins the match.` : 'Match ended.';
  }

  function drawGame() {
    if (!game || !context) return;
    context.clearRect(0, 0, WIDTH, HEIGHT);
    const botPalette = game.opponent === 'jarvis';
    context.fillStyle = botPalette ? 'rgba(11, 20, 25, 0.52)' : 'rgba(16, 24, 13, 0.34)';
    context.fillRect(0, 0, WIDTH, HEIGHT);

    context.save();
    context.strokeStyle = botPalette ? 'rgba(163, 205, 215, 0.25)' : 'rgba(217, 255, 170, 0.24)';
    context.lineWidth = 2;
    context.setLineDash([9, 13]);
    context.beginPath();
    context.moveTo(WIDTH / 2, 18);
    context.lineTo(WIDTH / 2, HEIGHT - 18);
    context.stroke();
    context.setLineDash([]);
    context.beginPath();
    context.arc(WIDTH / 2, HEIGHT / 2, 54, 0, Math.PI * 2);
    context.stroke();
    context.restore();

    const paddleColor = botPalette ? '#dff4e8' : '#dcff82';
    context.shadowColor = paddleColor;
    context.shadowBlur = 12;
    context.fillStyle = paddleColor;
    context.fillRect(game.left.x, game.left.y, game.left.width, game.left.height);
    context.fillRect(game.right.x, game.right.y, game.right.width, game.right.height);
    context.shadowColor = botPalette ? '#caff3d' : '#f5ffb4';
    context.shadowBlur = 22;
    context.fillStyle = botPalette ? '#caff3d' : '#f5ffb4';
    context.beginPath();
    context.arc(game.ball.x, game.ball.y, game.ball.radius, 0, Math.PI * 2);
    context.fill();
    context.shadowBlur = 0;

    if (game.paused) {
      context.fillStyle = 'rgba(10, 15, 11, 0.2)';
      context.fillRect(0, 0, WIDTH, HEIGHT);
    }
  }

  function resizeCanvas() {
    if (!canvas || !context) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = WIDTH * ratio;
    canvas.height = HEIGHT * ratio;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (game) drawGame();
  }

  function ensureAudioContext() {
    if (!audioContextClass) return null;
    if (!audioContext) audioContext = new audioContextClass();
    if (audioContext.state === 'suspended') audioContext.resume();
    return audioContext;
  }

  function playTone(frequency, endFrequency, duration, type, volume) {
    const soundContext = ensureAudioContext();
    if (!soundContext) return;
    const oscillator = soundContext.createOscillator();
    const gain = soundContext.createGain();
    const now = soundContext.currentTime;
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(30, endFrequency), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain);
    gain.connect(soundContext.destination);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  }

  function playQuack() {
    playTone(480, 210, 0.17, 'sawtooth', 0.055);
    window.setTimeout(() => playTone(360, 165, 0.19, 'triangle', 0.045), 95);
  }

  function playPointLost() {
    playTone(190, 62, 0.24, 'square', 0.035);
  }

  function clearRoastMessage() {
    window.clearTimeout(roastTimer);
    roastTimer = 0;
    roastMessage.hidden = true;
    roastMessage.textContent = '';
  }

  function showRoastMessage(line) {
    window.clearTimeout(roastTimer);
    roastMessage.textContent = line;
    roastMessage.hidden = false;
    roastTimer = window.setTimeout(clearRoastMessage, ROAST_DISPLAY_MS);
  }

  function clearResultRoastMessage() {
    window.clearTimeout(resultRoastTimer);
    resultRoastTimer = 0;
    resultRoastMessage.hidden = true;
    resultRoastMessage.textContent = '';
  }

  function showResultRoastMessage(line) {
    resultRoastMessage.textContent = line;
    resultRoastMessage.hidden = false;
    resultRoastTimer = window.setTimeout(clearResultRoastMessage, ROAST_DISPLAY_MS);
  }

  function playPointSound(side) {
    if (side === 'left' || game.opponent === 'local') {
      playQuack();
      return null;
    }
    playPointLost();
    const line = JARVIS_LINES[Math.floor(Math.random() * JARVIS_LINES.length)];
    showRoastMessage(line);
    if (game.target !== 'endless' && 'speechSynthesis' in window) {
      const speech = new SpeechSynthesisUtterance(line);
      speech.pitch = 0.72;
      speech.rate = 1.02;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(speech);
    }
    return line;
  }

  function scheduleRobotGlow() {
    stopGlow();
    glowTimer = window.setTimeout(() => {
      if (!game || !game.running || game.opponent !== 'jarvis') return;
      robotGuest.classList.add('glowing');
      glowEndTimer = window.setTimeout(() => {
        robotGuest.classList.remove('glowing');
        scheduleRobotGlow();
      }, 950);
    }, 3500 + Math.random() * 3500);
  }

  function stopGlow() {
    window.clearTimeout(glowTimer);
    window.clearTimeout(glowEndTimer);
    robotGuest.classList.remove('glowing');
  }

  function togglePause() {
    if (!game || !game.running) return;
    game.paused = !game.paused;
    pauseOverlay.hidden = !game.paused;
    pauseButton.textContent = game.paused ? 'Resume' : 'Pause';
    if (!game.paused) {
      game.lastTimestamp = 0;
      previousFrame = 0;
    }
    drawGame();
  }

  document.querySelectorAll('input[name="opponent"]').forEach((input) => {
    input.addEventListener('change', updateSetup);
  });

  document.querySelectorAll('input[name="matchTarget"]').forEach((input) => {
    input.addEventListener('change', () => {
      document.querySelectorAll('.match-option').forEach((option) => option.classList.remove('selected'));
      input.closest('.match-option').classList.add('selected');
    });
  });

  setupForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const opponent = selectedOpponent();
    const target = selectedTarget();
    startMatch({
      opponent,
      target,
      difficulty: opponent === 'jarvis'
        ? document.querySelector('input[name="botDifficulty"]:checked').value
        : null,
      leftName: leftNameInput.value.trim() || 'Player alpha',
      rightName: opponent === 'jarvis'
        ? 'Jarvis'
        : rightNameInput.value.trim() || 'Player omega'
    });
  });

  pauseButton.addEventListener('click', togglePause);
  document.querySelector('#end-match-button').addEventListener('click', () => finishMatch('early'));
  document.querySelector('#rematch-button').addEventListener('click', () => startMatch({
    opponent: game.opponent,
    target: game.target,
    difficulty: game.difficulty,
    leftName: game.leftName,
    rightName: game.rightName
  }));
  document.querySelector('#setup-button').addEventListener('click', () => {
    stopGlow();
    clearRoastMessage();
    clearResultRoastMessage();
    document.body.classList.remove('bot-match');
    document.body.classList.remove('ultron-match');
    arena.classList.remove('bot-mode');
    showScreen(setupScreen);
    leftNameInput.focus();
  });

  document.addEventListener('keydown', (event) => {
    if (event.code === 'ArrowUp' || event.code === 'ArrowDown') event.preventDefault();
    if (event.code === 'Escape' && game && game.running) {
      togglePause();
      return;
    }
    keysDown.add(event.code);
  });

  document.addEventListener('keyup', (event) => {
    keysDown.delete(event.code);
  });

  window.addEventListener('blur', () => keysDown.clear());
  window.addEventListener('resize', resizeCanvas);

  canvas.addEventListener('pointermove', (event) => {
    if (!game || !game.running || (!event.buttons && event.pointerType !== 'touch')) return;
    const bounds = canvas.getBoundingClientRect();
    const pointerY = (event.clientY - bounds.top) * HEIGHT / bounds.height;
    const pointerSide = game.opponent === 'jarvis' || event.clientX < bounds.left + bounds.width / 2
      ? game.left
      : game.right;
    pointerSide.y = pointerY - pointerSide.height / 2;
    clampPaddle(pointerSide);
  });

  updateSetup();
  resizeCanvas();
})();
