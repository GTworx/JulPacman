(() => {
  'use strict';

  // =========================================================================
  // CONSTANTS & MAZE DEFINITION
  // =========================================================================
  const TILE = 28;
  const MAZE_TEMPLATE = [
    '#####################',
    '#L..K.....#.....K..L#',
    '#.T#.###..#..###.#T.#',
    '#.##.###..#..###.##.#',
    '#...K.....K.....K...#',
    '#.##.#.#######.#.##.#',
    '#....#....#....#....#',
    '####.###  #  ###.####',
    '####.#         #.####',
    '####.# ###-### #.####',
    '    .  #GGGGG#  .    ',
    '####.# ####### #.####',
    '####.#    B    #.####',
    '####.# ####### #.####',
    '#....K....#....K....#',
    '#.##.###..#..###.##.#',
    '#..#......P......#..#',
    '##.#.#.#######.#.#.##',
    '#....#....#....#....#',
    '#.T###.##.#.##.###T.#',
    '#L....K.......K....L#',
    '#####################'
  ];

  const ROWS = MAZE_TEMPLATE.length;       // 22
  const COLS = MAZE_TEMPLATE[0].length;    // 21
  const LOGICAL_W = COLS * TILE;           // 588
  const LOGICAL_H = ROWS * TILE;           // 616

  const COLORS = {
    bg: '#070B19',
    wallFill: '#0D1736',
    wallStroke: '#1E3A8A',
    neonRed: '#FF2A55',
    neonGreen: '#00FF88',
    neonCyan: '#00F0FF',
    neonGold: '#FFD700',
    bulbs: ['#FF2A55', '#00FF88', '#00F0FF', '#FFD700']
  };

  const DIRS = {
    none:  { x: 0,  y: 0,  angle: 0 },
    right: { x: 1,  y: 0,  angle: 0 },
    left:  { x: -1, y: 0,  angle: Math.PI },
    up:    { x: 0,  y: -1, angle: -Math.PI / 2 },
    down:  { x: 0,  y: 1,  angle: Math.PI / 2 }
  };

  const DIR_LIST = ['up', 'left', 'down', 'right'];
  const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left', none: 'none' };

  const SCORES = {
    pepparkaka: 10,
    kanelbulle: 50,
    lussebulle: 100,
    frysgodis: 150,
    polkagris: 300,
    ghostBase: 200
  };

  const POINTS_PER_LEVEL = 1000;    // level increases every 1000 points
  const MAX_LEVEL = 10;             // 10 levels total (easy -> hard)
  const LUCIA_DURATION = 8.0;       // fallback default seconds
  const BONUS_DURATION = 10.0;      // seconds
  const BONUS_COOLDOWN_MIN = 14.0;  // seconds between polkagris spawns
  const BONUS_COOLDOWN_MAX = 22.0;
  const FREEZER_DURATION = 11.0;          // seconds frysgodis stays on maze
  const FREEZER_EFFECT_DURATION = 6.5;    // seconds ghosts are slowed down
  const FREEZER_SPEED_MULT = 0.48;        // ghost speed multiplier while frozen
  const FREEZER_COOLDOWN_MIN = 15.0;      // seconds between frysgodis spawns
  const FREEZER_COOLDOWN_MAX = 24.0;
  const HIGH_SCORE_KEY = 'julpacman_highscore_v1';

  // =========================================================================
  // RETRO WEB AUDIO SYNTHESIZER (ZERO EXTERNAL ASSETS)
  // =========================================================================
  class RetroAudio {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.wakaToggle = false;
    }

    unlock() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    setMuted(muted) {
      this.muted = muted;
    }

    toggleMute() {
      this.muted = !this.muted;
      return this.muted;
    }

    _tone(freq, startTime, duration, type = 'square', gainPeak = 0.08, endFreq = null) {
      if (this.muted || !this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, startTime);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);
      }

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(gainPeak, startTime + Math.min(0.012, duration * 0.2));
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(startTime);
      osc.stop(startTime + duration + 0.01);
    }

    _noiseCrunch(startTime, duration, gainPeak = 0.03) {
      if (this.muted || !this.ctx) return;
      const bufferSize = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1800;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(gainPeak, startTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(startTime);
    }

    playWaka(isBun = false) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      this.wakaToggle = !this.wakaToggle;
      if (isBun) {
        this._tone(420, now, 0.08, 'triangle', 0.09, 640);
        this._tone(640, now + 0.06, 0.09, 'sine', 0.07, 880);
        this._noiseCrunch(now, 0.06, 0.035);
      } else {
        const startF = this.wakaToggle ? 260 : 340;
        const endF = this.wakaToggle ? 410 : 230;
        this._tone(startF, now, 0.065, 'triangle', 0.065, endF);
        this._noiseCrunch(now, 0.035, 0.02);
      }
    }

    playFestiveChime(isBonus = false) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const notes = isBonus
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
        : [587.33, 739.99, 880.0, 1174.66];
      notes.forEach((f, idx) => {
        const t = now + idx * 0.065;
        this._tone(f, t, 0.16, 'triangle', 0.085);
        this._tone(f * 2, t, 0.12, 'sine', 0.035);
      });
    }

    playBonusSpawn() {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      [880, 1174.66, 1567.98].forEach((f, i) => {
        this._tone(f, now + i * 0.07, 0.18, 'sine', 0.05);
      });
    }

    playFreezeChime() {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      [1318.5, 1046.5, 1567.98, 2093.0].forEach((f, i) => {
        this._tone(f, now + i * 0.055, 0.22, 'sine', 0.065);
        this._tone(f * 0.5, now + i * 0.055, 0.18, 'triangle', 0.035);
      });
    }

    playGhostEaten() {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      this._tone(320, now, 0.11, 'sawtooth', 0.07, 920);
      this._tone(660, now + 0.09, 0.14, 'square', 0.06, 1320);
    }

    playDeath() {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const freqs = [520, 460, 400, 340, 280, 210, 140];
      freqs.forEach((f, i) => {
        this._tone(f, now + i * 0.085, 0.1, 'sawtooth', 0.065, f * 0.78);
      });
    }

    // 8-bit jingle inspired by "Bjällerklang" (Jingle Bells)
    playBjallerklang(isLevelClear = false) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime + 0.03;
      const E5 = 659.25, G5 = 783.99, C5 = 523.25, D5 = 587.33, F5 = 698.46, C6 = 1046.5;

      const melody = isLevelClear
        ? [
            [E5, 0.11], [E5, 0.11], [E5, 0.22],
            [E5, 0.11], [E5, 0.11], [E5, 0.22],
            [E5, 0.11], [G5, 0.11], [C5, 0.14], [D5, 0.09], [E5, 0.26],
            [F5, 0.11], [G5, 0.11], [C6, 0.32]
          ]
        : [
            [E5, 0.11], [E5, 0.11], [E5, 0.22],
            [E5, 0.11], [E5, 0.11], [E5, 0.22],
            [E5, 0.11], [G5, 0.11], [C5, 0.14], [D5, 0.09], [E5, 0.30]
          ];

      let cursor = now;
      for (const [freq, dur] of melody) {
        this._tone(freq, cursor, dur * 0.88, 'square', 0.055);
        this._tone(freq * 0.5, cursor, dur * 0.88, 'triangle', 0.04);
        cursor += dur;
      }
    }
  }

  // =========================================================================
  // SPRITE DRAWING HELPERS (SHARED BY GAME CANVAS, LIVES HUD & LEGEND)
  // =========================================================================
  function drawPepparkaka(ctx, cx, cy, isStar, scale = 1) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    ctx.fillStyle = '#B8652B';
    ctx.strokeStyle = '#FFF3E0';
    ctx.lineWidth = 1.1;

    if (isStar) {
      ctx.beginPath();
      const spikes = 5;
      const outerR = 5.4;
      const innerR = 2.5;
      for (let i = 0; i < spikes * 2; i++) {
        const r = i % 2 === 0 ? outerR : innerR;
        const a = (i * Math.PI) / spikes - Math.PI / 2;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Heart shape
      ctx.beginPath();
      ctx.moveTo(0, 4.4);
      ctx.bezierCurveTo(-5.8, 0.6, -5.8, -4.4, -2.5, -4.4);
      ctx.bezierCurveTo(-0.8, -4.4, 0, -2.8, 0, -2.0);
      ctx.bezierCurveTo(0, -2.8, 0.8, -4.4, 2.5, -4.4);
      ctx.bezierCurveTo(5.8, -4.4, 5.8, 0.6, 0, 4.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawKanelbulle(ctx, cx, cy, scale = 1) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    // Warm golden bun base
    ctx.shadowColor = 'rgba(255, 190, 90, 0.45)';
    ctx.shadowBlur = 5;
    ctx.fillStyle = '#D98A3C';
    ctx.beginPath();
    ctx.arc(0, 0, 7.2, 0, Math.PI * 2);
    ctx.fill();

    // Cinnamon swirl spiral
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#6E3211';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let t = 0; t <= 11.2; t += 0.35) {
      const r = 0.55 * t;
      const x = Math.cos(t) * r;
      const y = Math.sin(t) * r;
      if (t === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // White pearl sugar sprinkles
    ctx.fillStyle = '#FFFFFF';
    const pearls = [
      [-2.8, -3.2], [2.4, -2.6], [-3.4, 1.4],
      [0.4, 0.2], [3.1, 2.0], [-0.8, 3.6]
    ];
    for (const [px, py] of pearls) {
      ctx.beginPath();
      ctx.arc(px, py, 1.05, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawLussebulle(ctx, cx, cy, time = 0, scale = 1) {
    ctx.save();
    ctx.translate(cx, cy);
    const pulse = 1 + Math.sin(time * 5.2) * 0.08;
    ctx.scale(scale * pulse, scale * pulse);

    // Golden Lucia glow
    ctx.shadowColor = '#FFD700';
    ctx.shadowBlur = 12;

    // Classic saffron S-shaped bun
    ctx.strokeStyle = '#FFC928';
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(3.8, -5.6);
    ctx.bezierCurveTo(-5.8, -7.8, -5.8, -0.5, 0, 0);
    ctx.bezierCurveTo(5.8, 0.5, 5.8, 7.8, -3.8, 5.6);
    ctx.stroke();

    // Bright saffron highlight
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#FFE875';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(3.2, -5.6);
    ctx.bezierCurveTo(-4.6, -7.2, -4.6, -0.5, 0, 0);
    ctx.bezierCurveTo(4.6, 0.5, 4.6, 7.2, -3.2, 5.6);
    ctx.stroke();

    // Two dark raisins
    ctx.fillStyle = '#3B1E0E';
    ctx.beginPath();
    ctx.arc(-1.8, -4.1, 1.45, 0, Math.PI * 2);
    ctx.arc(1.8, 4.1, 1.45, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawPolkagris(ctx, cx, cy, time = 0, scale = 1) {
    ctx.save();
    ctx.translate(cx, cy + Math.sin(time * 4.5) * 1.6);
    ctx.rotate(-0.22);
    ctx.scale(scale, scale);

    ctx.shadowColor = '#FF2A55';
    ctx.shadowBlur = 10;

    // White candy cane body
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(-2.5, 8.5);
    ctx.lineTo(-2.5, -3.2);
    ctx.arc(1.7, -3.2, 4.2, Math.PI, 0, false);
    ctx.stroke();

    // Red peppermint stripes clipped via dashed overlay
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#FF2A55';
    ctx.lineWidth = 4.4;
    ctx.setLineDash([3.2, 3.4]);
    ctx.lineDashOffset = -(time * 8) % 6.6;
    ctx.beginPath();
    ctx.moveTo(-2.5, 8.5);
    ctx.lineTo(-2.5, -3.2);
    ctx.arc(1.7, -3.2, 4.2, Math.PI, 0, false);
    ctx.stroke();
    ctx.setLineDash([]);

    // Sparkle star
    const spark = 0.55 + Math.sin(time * 9) * 0.45;
    ctx.fillStyle = `rgba(255, 215, 0, ${spark.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(6.5, -6.5, 1.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawFrysgodis(ctx, cx, cy, time = 0, scale = 1) {
    ctx.save();
    ctx.translate(cx, cy + Math.sin(time * 5.0) * 1.4);
    ctx.rotate(-0.28);
    ctx.scale(scale, scale);

    ctx.shadowColor = '#00F0FF';
    ctx.shadowBlur = 11;

    // Twisted icy candy wrapper ends
    ctx.fillStyle = '#7CEEFF';
    ctx.beginPath();
    ctx.moveTo(-5.5, 0);
    ctx.lineTo(-10.2, -4.4);
    ctx.lineTo(-10.2, 4.4);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(5.5, 0);
    ctx.lineTo(10.2, -4.4);
    ctx.lineTo(10.2, 4.4);
    ctx.closePath();
    ctx.fill();

    // Frosted bonbon center
    const grad = ctx.createRadialGradient(-1.5, -1.8, 1, 0, 0, 6.8);
    grad.addColorStop(0, '#FFFFFF');
    grad.addColorStop(0.45, '#5CEEFF');
    grad.addColorStop(1, '#0284C7');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, 6.6, 5.1, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp snowflake cross on candy
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-3.2, 0);
    ctx.lineTo(3.2, 0);
    ctx.moveTo(0, -3.2);
    ctx.lineTo(0, 3.2);
    ctx.moveTo(-2.1, -2.1);
    ctx.lineTo(2.1, 2.1);
    ctx.moveTo(2.1, -2.1);
    ctx.lineTo(-2.1, 2.1);
    ctx.stroke();

    ctx.restore();
  }

  function drawSantaPacMan(ctx, cx, cy, radius, dirKey, mouthOpen, time, luciaActive = false) {
    ctx.save();
    ctx.translate(cx, cy);

    // Lucia Light Mode golden aura
    if (luciaActive) {
      const auraR = radius + 6 + Math.sin(time * 12) * 2.2;
      const grad = ctx.createRadialGradient(0, 0, radius * 0.4, 0, 0, auraR + 4);
      grad.addColorStop(0, 'rgba(255, 230, 90, 0.55)');
      grad.addColorStop(0.65, 'rgba(255, 215, 0, 0.28)');
      grad.addColorStop(1, 'rgba(255, 215, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, auraR + 4, 0, Math.PI * 2);
      ctx.fill();
    }

    const facingAngle = (DIRS[dirKey] || DIRS.right).angle;

    // Yellow Pac-Man body
    ctx.save();
    ctx.rotate(facingAngle);
    ctx.shadowColor = luciaActive ? '#FFD700' : 'rgba(255, 215, 0, 0.5)';
    ctx.shadowBlur = luciaActive ? 16 : 8;
    ctx.fillStyle = luciaActive ? '#FFF066' : '#FFD829';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, radius, mouthOpen, Math.PI * 2 - mouthOpen);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Tomtemössa (Santa Hat) tilting dynamically with movement direction
    const tiltMap = { right: -0.22, left: 0.22, up: 0.0, down: 0.14, none: -0.12 };
    const hatTilt = tiltMap[dirKey] ?? -0.12;
    const bounce = Math.sin(time * 14) * 1.4;
    const flipX = dirKey === 'left' ? -1 : 1;

    ctx.save();
    ctx.translate(0, -radius * 0.72);
    ctx.rotate(hatTilt);
    ctx.scale(flipX, 1);

    // Red hat cone
    ctx.shadowColor = 'rgba(255, 42, 85, 0.45)';
    ctx.shadowBlur = 5;
    ctx.fillStyle = '#E61E43';
    ctx.beginPath();
    ctx.moveTo(-radius * 0.78, 1.5);
    ctx.quadraticCurveTo(-radius * 0.2, -radius * 1.15, radius * 0.72, -radius * 0.55 + bounce * 0.5);
    ctx.quadraticCurveTo(radius * 0.35, -radius * 0.15, radius * 0.72, 1.5);
    ctx.closePath();
    ctx.fill();

    // White fur trim
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(-radius * 0.88, -1.2, radius * 1.72, 4.2, 2.2);
    ctx.fill();

    // Bouncing white pom-pom
    ctx.beginPath();
    ctx.arc(radius * 0.78, -radius * 0.52 + bounce, 2.9, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    ctx.restore();
  }

  function drawNeonTree(ctx, cx, cy, time) {
    ctx.save();
    ctx.translate(cx, cy);

    // Trunk
    ctx.fillStyle = '#8B5A2B';
    ctx.fillRect(-2.2, 6.5, 4.4, 4.2);

    // Glowing emerald tree tiers
    ctx.shadowColor = COLORS.neonGreen;
    ctx.shadowBlur = 9;
    ctx.fillStyle = '#073B2A';
    ctx.strokeStyle = COLORS.neonGreen;
    ctx.lineWidth = 1.6;

    const tiers = [
      { y: -8, w: 6.5, h: 6.5 },
      { y: -3.5, w: 8.8, h: 6.5 },
      { y: 1.0, w: 10.6, h: 6.5 }
    ];
    for (const t of tiers) {
      ctx.beginPath();
      ctx.moveTo(0, t.y);
      ctx.lineTo(-t.w, t.y + t.h);
      ctx.lineTo(t.w, t.y + t.h);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Gold star topper
    ctx.shadowColor = COLORS.neonGold;
    ctx.shadowBlur = 8;
    ctx.fillStyle = COLORS.neonGold;
    ctx.beginPath();
    ctx.arc(0, -9.2, 2.3, 0, Math.PI * 2);
    ctx.fill();

    // Tiny blinking ornaments
    const blink = Math.sin(time * 5 + cx) > 0;
    ctx.shadowBlur = 5;
    ctx.fillStyle = blink ? COLORS.neonRed : COLORS.neonCyan;
    ctx.beginPath();
    ctx.arc(-3.5, 0.5, 1.3, 0, Math.PI * 2);
    ctx.arc(4.2, 4.5, 1.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = blink ? COLORS.neonGold : COLORS.neonRed;
    ctx.beginPath();
    ctx.arc(2.5, -1.5, 1.2, 0, Math.PI * 2);
    ctx.arc(-4.5, 5.2, 1.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // =========================================================================
  // MAIN GAME ENGINE
  // =========================================================================
  class JulPacManGame {
    constructor() {
      this.canvas = document.getElementById('gameCanvas');
      this.ctx = this.canvas.getContext('2d');
      this.livesCanvas = document.getElementById('livesCanvas');
      this.livesCtx = this.livesCanvas.getContext('2d');

      // DOM elements
      this.scoreEl = document.getElementById('scoreValue');
      this.highScoreEl = document.getElementById('highScoreValue');
      this.levelEl = document.getElementById('levelValue');
      this.levelTierEl = document.getElementById('levelTier');
      this.levelStatBoxEl = document.getElementById('levelStatBox');
      this.luciaBannerEl = document.getElementById('luciaBanner');
      this.luciaTimerEl = document.getElementById('luciaTimer');
      this.freezeBannerEl = document.getElementById('freezeBanner');
      this.freezeTimerEl = document.getElementById('freezeTimer');
      this.levelToastEl = document.getElementById('levelToast');
      this.levelToastTextEl = document.getElementById('levelToastText');
      this.levelBannerEl = document.getElementById('levelBanner');
      this.levelBannerTitleEl = document.getElementById('levelBannerTitle');
      this.levelBannerSubEl = document.getElementById('levelBannerSub');

      this.startOverlay = document.getElementById('startOverlay');
      this.pauseOverlay = document.getElementById('pauseOverlay');
      this.gameOverOverlay = document.getElementById('gameOverOverlay');
      this.finalScoreEl = document.getElementById('finalScore');
      this.finalHighScoreEl = document.getElementById('finalHighScore');
      this.finalLevelEl = document.getElementById('finalLevel');
      this.newRecordBadge = document.getElementById('newRecordBadge');

      this.pauseBtn = document.getElementById('pauseBtn');
      this.pauseIcon = document.getElementById('pauseIcon');
      this.muteBtn = document.getElementById('muteBtn');
      this.muteIcon = document.getElementById('muteIcon');

      this.audio = new RetroAudio();

      // Persistent high score
      this.highScore = this._loadHighScore();
      this.highScoreEl.textContent = String(this.highScore);

      // Game state
      this.state = 'start'; // start | playing | paused | dying | levelup | gameover
      this.score = 0;
      this.level = 1;
      this.lives = 3;
      this.luciaTimer = 0;
      this.freezeTimer = 0;
      this.levelToastTimer = 0;
      this.ghostCombo = 0;
      this.time = 0;
      this.stateTimer = 0;
      this.newRecordAchieved = false;

      // Maze & collectibles
      this.grid = [];
      this.pelletsLeft = 0;
      this.wallLights = [];
      this.treeTiles = [];
      this.walkableTiles = [];
      this.playerSpawn = { col: 10, row: 16 };
      this.bonusSpawn = { col: 10, row: 12 };

      // Polkagris bonus state
      this.bonus = {
        active: false,
        timer: 0,
        cooldown: 12
      };

      // Random Frysgodis (freezer candy) state
      this.freezer = {
        active: false,
        col: 10,
        row: 12,
        timer: 0,
        cooldown: 10
      };

      // Visual FX
      this.popups = [];
      this.snowflakes = this._createSnowflakes(48);

      // Entities
      this.player = null;
      this.ghosts = [];

      // Touch swipe tracking
      this.touchStart = null;

      this._initMazeGeometry();
      this._resetLevel(1, true);
      this._renderLegendIcons();
      this._bindEvents();
      this._handleResize();

      this.lastFrame = performance.now();
      requestAnimationFrame((ts) => this._loop(ts));
    }

    _loadHighScore() {
      try {
        const val = parseInt(localStorage.getItem(HIGH_SCORE_KEY) || '0', 10);
        return Number.isFinite(val) && val > 0 ? val : 0;
      } catch {
        return 0;
      }
    }

    _saveHighScore(val) {
      try {
        localStorage.setItem(HIGH_SCORE_KEY, String(val));
      } catch {
        // Ignore storage errors in private browsing
      }
    }

    _createSnowflakes(count) {
      const flakes = [];
      for (let i = 0; i < count; i++) {
        flakes.push({
          x: Math.random() * LOGICAL_W,
          y: Math.random() * LOGICAL_H,
          r: 0.9 + Math.random() * 1.9,
          vy: 14 + Math.random() * 24,
          vx: -6 + Math.random() * 12,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.18 + Math.random() * 0.34
        });
      }
      return flakes;
    }

    _initMazeGeometry() {
      this.wallLights = [];
      this.treeTiles = [];
      this.walkableTiles = [];

      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const ch = MAZE_TEMPLATE[r][c];
          if (ch === 'P') this.playerSpawn = { col: c, row: r };
          if (ch === 'B') this.bonusSpawn = { col: c, row: r };
          if (ch === 'T') this.treeTiles.push({ col: c, row: r });

          if (ch !== '#' && ch !== 'T' && ch !== '-' && ch !== 'G' && c >= 1 && c <= COLS - 2) {
            this.walkableTiles.push({ col: c, row: r });
          }

          // Place glowing Christmas bulbs along outer & inner wall edges
          if (ch === '#' && !this._isGhostHouseWall(r, c)) {
            const isBorder = r === 0 || r === ROWS - 1 || c === 0 || c === COLS - 1;
            if ((isBorder && (r + c) % 2 === 0) || (!isBorder && (r * 3 + c * 5) % 4 === 0)) {
              this.wallLights.push({
                x: c * TILE + TILE / 2,
                y: r * TILE + TILE / 2,
                color: COLORS.bulbs[(r + c) % COLORS.bulbs.length],
                phase: (r * 0.7 + c * 1.1) % (Math.PI * 2)
              });
            }
          }
        }
      }
    }

    _isGhostHouseWall(r, c) {
      return r >= 9 && r <= 11 && c >= 7 && c <= 13;
    }

    _resetLevel(levelNum, resetScoreAndLives = false) {
      this.level = levelNum;
      if (resetScoreAndLives) {
        this.score = 0;
        this.lives = 3;
        this.newRecordAchieved = false;
      }

      this.luciaTimer = 0;
      this.freezeTimer = 0;
      this.levelToastTimer = 0;
      this.ghostCombo = 0;
      this.popups = [];
      this.bonus = {
        active: false,
        timer: 0,
        cooldown: 11 + Math.random() * 5
      };
      this.freezer = {
        active: false,
        col: this.bonusSpawn.col,
        row: this.bonusSpawn.row,
        timer: 0,
        cooldown: 9 + Math.random() * 6
      };

      // Populate grid & count collectibles
      this.grid = [];
      this.pelletsLeft = 0;
      for (let r = 0; r < ROWS; r++) {
        const row = [];
        for (let c = 0; c < COLS; c++) {
          const ch = MAZE_TEMPLATE[r][c];
          row.push(ch);
          if (ch === '.' || ch === 'K' || ch === 'L') {
            this.pelletsLeft++;
          }
        }
        this.grid.push(row);
      }

      this._resetPositions();
      this._updateHUD();
    }

    _getLevelConfig(level = this.level) {
      const lvl = Math.max(1, Math.min(MAX_LEVEL, level));
      let tierLabel = 'LÄTT';
      let tierClass = 'tier-easy';
      if (lvl >= 9) {
        tierLabel = 'EXTREM';
        tierClass = 'tier-extreme';
      } else if (lvl >= 6) {
        tierLabel = 'SVÅR';
        tierClass = 'tier-hard';
      } else if (lvl >= 3) {
        tierLabel = 'MEDEL';
        tierClass = 'tier-medium';
      }

      const wanderTable = [0.35, 0.24, 0.14, 0.08, 0.04];
      return {
        level: lvl,
        tierLabel,
        tierClass,
        playerSpeed: 126 + (lvl - 1) * 2,
        ghostBaseSpeed: 72 + (lvl - 1) * 9,
        ghostWanderChance: wanderTable[lvl - 1] ?? 0,
        releaseStep: Math.max(1.2, 3.0 - (lvl - 1) * 0.2),
        luciaDuration: Math.max(4.5, 8.5 - (lvl - 1) * 0.4)
      };
    }

    _applyLevelDifficulty() {
      const cfg = this._getLevelConfig(this.level);
      if (this.player) {
        this.player.speed = cfg.playerSpeed;
      }
      for (const g of this.ghosts) {
        g.speed = cfg.ghostBaseSpeed * (g.speedFactor || 1);
      }
    }

    _resetPositions() {
      const cfg = this._getLevelConfig(this.level);
      this.player = {
        x: this.playerSpawn.col * TILE + TILE / 2,
        y: this.playerSpawn.row * TILE + TILE / 2,
        dir: 'left',
        nextDir: 'left',
        speed: cfg.playerSpeed,
        mouthPhase: 0,
        moving: false
      };

      const gBaseSpeed = cfg.ghostBaseSpeed;
      const rStep = cfg.releaseStep;

      // 4 Festive Ghosts with distinct Christmas accessories & AI personalities
      this.ghosts = [
        {
          id: 'rudolf',
          name: 'Rudolf',
          personality: 'chaser',
          accessory: 'antlers',
          color: '#FF2A55',
          homeCorner: { col: COLS - 2, row: 1 },
          x: 10 * TILE + TILE / 2,
          y: 8 * TILE + TILE / 2,
          dir: 'left',
          speedFactor: 1.0,
          speed: gBaseSpeed,
          mode: 'active',
          releaseTimer: 0
        },
        {
          id: 'nisse',
          name: 'Nisse',
          personality: 'ambusher',
          accessory: 'elfhat',
          color: '#FF5EC4',
          homeCorner: { col: 1, row: 1 },
          x: 10 * TILE + TILE / 2,
          y: 10 * TILE + TILE / 2,
          dir: 'up',
          speedFactor: 0.98,
          speed: gBaseSpeed * 0.98,
          mode: 'in_house',
          releaseTimer: rStep
        },
        {
          id: 'frosty',
          name: 'Frosty',
          personality: 'patroller',
          accessory: 'scarf',
          color: '#00E5FF',
          homeCorner: { col: COLS - 2, row: ROWS - 2 },
          x: 9 * TILE + TILE / 2,
          y: 10 * TILE + TILE / 2,
          dir: 'up',
          speedFactor: 0.96,
          speed: gBaseSpeed * 0.96,
          mode: 'in_house',
          releaseTimer: rStep * 2
        },
        {
          id: 'tomten',
          name: 'Tomten',
          personality: 'random',
          accessory: 'santahat',
          color: '#FF9F1C',
          homeCorner: { col: 1, row: ROWS - 2 },
          x: 11 * TILE + TILE / 2,
          y: 10 * TILE + TILE / 2,
          dir: 'up',
          speedFactor: 0.94,
          speed: gBaseSpeed * 0.94,
          mode: 'in_house',
          releaseTimer: rStep * 3
        }
      ];
    }

    // =========================================================================
    // INPUT & UI EVENTS
    // =========================================================================
    _bindEvents() {
      window.addEventListener('resize', () => this._handleResize());

      window.addEventListener('keydown', (e) => {
        const key = e.key.toLowerCase();

        if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'w', 'a', 's', 'd'].includes(key)) {
          e.preventDefault();
        }

        if (key === 'm') {
          this._toggleMute();
          return;
        }

        if (key === 'p' || key === ' ') {
          if (this.state === 'playing' || this.state === 'paused') {
            this._togglePause();
          }
          return;
        }

        if (key === 'enter') {
          if (this.state === 'start' || this.state === 'gameover') {
            this.startNewGame();
          } else if (this.state === 'paused') {
            this._togglePause();
          }
          return;
        }

        const dirMap = {
          arrowup: 'up', w: 'up',
          arrowdown: 'down', s: 'down',
          arrowleft: 'left', a: 'left',
          arrowright: 'right', d: 'right'
        };

        if (dirMap[key]) {
          this.audio.unlock();
          this._setPlayerInput(dirMap[key]);
        }
      });

      // Touch swipe on game stage (responsive mobile controls with queued turns)
      const swipeSurface = document.querySelector('.stage-wrap') || this.canvas;
      const resolveSwipeDir = (dx, dy) =>
        Math.abs(dx) >= Math.abs(dy)
          ? (dx > 0 ? 'right' : 'left')
          : (dy > 0 ? 'down' : 'up');

      swipeSurface.addEventListener('touchstart', (e) => {
        if (e.target.closest('button')) return;
        if (e.touches.length > 0) {
          this.audio.unlock();
          this.touchStart = {
            x: e.touches[0].clientX,
            y: e.touches[0].clientY,
            swipedDir: null
          };
        }
      }, { passive: true });

      swipeSurface.addEventListener('touchmove', (e) => {
        if (!this.touchStart || e.touches.length === 0) return;
        if (this.state === 'playing') {
          e.preventDefault();
        }
        const tx = e.touches[0].clientX;
        const ty = e.touches[0].clientY;
        const dx = tx - this.touchStart.x;
        const dy = ty - this.touchStart.y;
        const threshold = this.touchStart.swipedDir ? 28 : 14;

        if (Math.abs(dx) >= threshold || Math.abs(dy) >= threshold) {
          const dir = resolveSwipeDir(dx, dy);
          this._setPlayerInput(dir);
          this.touchStart = { x: tx, y: ty, swipedDir: dir };
        }
      }, { passive: false });

      swipeSurface.addEventListener('touchend', (e) => {
        if (this.touchStart && !this.touchStart.swipedDir && e.changedTouches.length > 0) {
          const dx = e.changedTouches[0].clientX - this.touchStart.x;
          const dy = e.changedTouches[0].clientY - this.touchStart.y;
          if (Math.abs(dx) >= 10 || Math.abs(dy) >= 10) {
            this._setPlayerInput(resolveSwipeDir(dx, dy));
          }
        }
        this.touchStart = null;
      }, { passive: true });

      swipeSurface.addEventListener('touchcancel', () => {
        this.touchStart = null;
      }, { passive: true });

      // Mobile D-pad buttons
      document.querySelectorAll('.dpad-btn').forEach((btn) => {
        const dir = btn.getAttribute('data-dir');
        const handler = (e) => {
          e.preventDefault();
          this.audio.unlock();
          this._setPlayerInput(dir);
        };
        btn.addEventListener('pointerdown', handler);
      });

      // Buttons
      document.getElementById('startBtn').addEventListener('click', () => this.startNewGame());
      document.getElementById('restartBtn').addEventListener('click', () => this.startNewGame());
      document.getElementById('resumeBtn').addEventListener('click', () => this._togglePause());
      document.getElementById('restartFromPauseBtn').addEventListener('click', () => this.startNewGame());
      this.pauseBtn.addEventListener('click', () => {
        if (this.state === 'playing' || this.state === 'paused') {
          this._togglePause();
        }
      });
      this.muteBtn.addEventListener('click', () => this._toggleMute());
    }

    _handleResize() {
      const stage = document.querySelector('.stage-wrap');
      if (!stage) return;

      const rect = stage.getBoundingClientRect();
      const maxW = Math.max(240, rect.width - 12);
      const maxH = Math.max(240, rect.height - 12);

      const scale = Math.min(maxW / LOGICAL_W, maxH / LOGICAL_H);
      const displayW = Math.floor(LOGICAL_W * scale);
      const displayH = Math.floor(LOGICAL_H * scale);

      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      this.canvas.style.width = `${displayW}px`;
      this.canvas.style.height = `${displayH}px`;
      this.canvas.width = Math.round(LOGICAL_W * dpr);
      this.canvas.height = Math.round(LOGICAL_H * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Keep lives canvas crisp as well
      const lW = 96;
      const lH = 26;
      this.livesCanvas.width = Math.round(lW * dpr);
      this.livesCanvas.height = Math.round(lH * dpr);
      this.livesCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this._renderLives();
    }

    _renderLegendIcons() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      document.querySelectorAll('.legend-icon').forEach((el) => {
        const type = el.getAttribute('data-icon');
        el.width = Math.round(22 * dpr);
        el.height = Math.round(22 * dpr);
        const lctx = el.getContext('2d');
        lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        lctx.clearRect(0, 0, 22, 22);
        if (type === 'pepparkaka') drawPepparkaka(lctx, 11, 11, true, 1.15);
        else if (type === 'kanelbulle') drawKanelbulle(lctx, 11, 11, 1.05);
        else if (type === 'lussebulle') drawLussebulle(lctx, 11, 11, 0, 0.95);
        else if (type === 'polkagris') drawPolkagris(lctx, 11, 11, 0, 0.88);
        else if (type === 'frysgodis') drawFrysgodis(lctx, 11, 11, 0, 0.92);
      });
    }

    _renderLives() {
      const ctx = this.livesCtx;
      ctx.clearRect(0, 0, 96, 26);
      const count = Math.max(0, Math.min(this.lives, 4));
      for (let i = 0; i < count; i++) {
        drawSantaPacMan(ctx, 16 + i * 26, 15, 7.5, 'right', 0.35, 0, false);
      }
    }

    _setPlayerInput(dir) {
      if (!this.player) return;
      this.player.nextDir = dir;
    }

    startNewGame() {
      this.audio.unlock();
      this._resetLevel(1, true);
      this.levelToastTimer = 0;
      this.state = 'playing';
      this.startOverlay.classList.add('hidden');
      this.pauseOverlay.classList.add('hidden');
      this.gameOverOverlay.classList.add('hidden');
      this.levelBannerEl.classList.add('hidden');
      this.levelToastEl.classList.add('hidden');
      this.freezeBannerEl.classList.add('hidden');
      this.pauseIcon.textContent = '⏸';
      this.audio.playBjallerklang(false);
    }

    _togglePause() {
      if (this.state === 'playing') {
        this.state = 'paused';
        this.pauseOverlay.classList.remove('hidden');
        this.pauseIcon.textContent = '▶';
      } else if (this.state === 'paused') {
        this.state = 'playing';
        this.pauseOverlay.classList.add('hidden');
        this.pauseIcon.textContent = '⏸';
      }
    }

    _toggleMute() {
      this.audio.unlock();
      const muted = this.audio.toggleMute();
      this.muteIcon.textContent = muted ? '🔇' : '🔊';
    }

    _addScore(pts, popupX, popupY, color = '#FFD700') {
      this.score += pts;
      if (this.score > this.highScore) {
        this.highScore = this.score;
        this.newRecordAchieved = true;
        this._saveHighScore(this.highScore);
      }

      // Level up every 1000 points up to MAX_LEVEL (10) — ghosts immediately move faster
      const targetLevel = Math.min(MAX_LEVEL, Math.floor(this.score / POINTS_PER_LEVEL) + 1);
      if (targetLevel > this.level) {
        this.level = targetLevel;
        this._applyLevelDifficulty();
        const cfg = this._getLevelConfig(this.level);
        this.levelToastTextEl.textContent = `⚡ NIVÅ ${this.level}/${MAX_LEVEL} (${cfg.tierLabel}) • Snabbare spöken!`;
        this.levelToastEl.classList.remove('hidden');
        this.levelToastTimer = 2.6;
        if (this.levelStatBoxEl) {
          this.levelStatBoxEl.classList.remove('level-bump');
          void this.levelStatBoxEl.offsetWidth;
          this.levelStatBoxEl.classList.add('level-bump');
        }
        this.audio.playFestiveChime(false);
      }

      this._updateHUD();
      if (popupX !== undefined && popupY !== undefined) {
        this.popups.push({
          text: `+${pts}`,
          x: popupX,
          y: popupY,
          color,
          life: 0.95,
          maxLife: 0.95
        });
      }
    }

    _updateHUD() {
      const cfg = this._getLevelConfig(this.level);
      this.scoreEl.textContent = String(this.score);
      this.highScoreEl.textContent = String(this.highScore);
      this.levelEl.textContent = `${this.level}/${MAX_LEVEL}`;
      if (this.levelTierEl) {
        this.levelTierEl.textContent = cfg.tierLabel;
        this.levelTierEl.className = `level-tier ${cfg.tierClass}`;
      }
      this._renderLives();

      if (this.luciaTimer > 0 && this.state === 'playing') {
        this.luciaBannerEl.classList.remove('hidden');
        this.luciaTimerEl.textContent = `${this.luciaTimer.toFixed(1)}s`;
      } else {
        this.luciaBannerEl.classList.add('hidden');
      }

      if (this.freezeTimer > 0 && this.state === 'playing') {
        this.freezeBannerEl.classList.remove('hidden');
        this.freezeTimerEl.textContent = `${this.freezeTimer.toFixed(1)}s`;
      } else {
        this.freezeBannerEl.classList.add('hidden');
      }
    }

    // =========================================================================
    // GRID NAVIGATION HELPERS
    // =========================================================================
    _tileAt(col, row) {
      if (row < 0 || row >= ROWS) return '#';
      // Wrap horizontally on tunnel row
      const wrappedCol = ((col % COLS) + COLS) % COLS;
      return this.grid[row][wrappedCol];
    }

    _isWalkableForPlayer(col, row) {
      const ch = this._tileAt(col, row);
      return ch !== '#' && ch !== 'T' && ch !== '-' && ch !== 'G';
    }

    _isWalkableForGhost(col, row, allowHouse = false) {
      const ch = this._tileAt(col, row);
      if (ch === '#' || ch === 'T') return false;
      if (ch === '-' || ch === 'G') return allowHouse;
      return true;
    }

    // =========================================================================
    // GAME LOOP & UPDATES
    // =========================================================================
    _loop(now) {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrame) / 1000));
      this.lastFrame = now;
      this.time += dt;

      this._updateSnowflakes(dt);

      if (this.state === 'playing') {
        this._updatePlaying(dt);
      } else if (this.state === 'dying') {
        this.stateTimer -= dt;
        this._updatePopups(dt);
        if (this.stateTimer <= 0) {
          if (this.lives <= 0) {
            this._triggerGameOver();
          } else {
            this._resetPositions();
            this.state = 'playing';
          }
        }
      } else if (this.state === 'levelup') {
        this.stateTimer -= dt;
        this._updatePopups(dt);
        if (this.stateTimer <= 0) {
          this.levelBannerEl.classList.add('hidden');
          this._resetLevel(this.level, false);
          this.state = 'playing';
        }
      }

      this._render();
      requestAnimationFrame((ts) => this._loop(ts));
    }

    _updateSnowflakes(dt) {
      for (const f of this.snowflakes) {
        f.y += f.vy * dt;
        f.x += (f.vx + Math.sin(this.time * 1.4 + f.phase) * 8) * dt;
        if (f.y > LOGICAL_H + 4) {
          f.y = -4;
          f.x = Math.random() * LOGICAL_W;
        }
        if (f.x < -4) f.x = LOGICAL_W + 4;
        if (f.x > LOGICAL_W + 4) f.x = -4;
      }
    }

    _updatePopups(dt) {
      for (let i = this.popups.length - 1; i >= 0; i--) {
        const p = this.popups[i];
        p.life -= dt;
        p.y -= 26 * dt;
        if (p.life <= 0) {
          this.popups.splice(i, 1);
        }
      }
    }

    _spawnFreezer() {
      const pCol = this.player ? Math.floor(this.player.x / TILE) : this.playerSpawn.col;
      const pRow = this.player ? Math.floor(this.player.y / TILE) : this.playerSpawn.row;
      const candidates = this.walkableTiles.filter((t) => {
        if (t.col === this.bonusSpawn.col && t.row === this.bonusSpawn.row) return false;
        if (Math.hypot(t.col - pCol, t.row - pRow) < 4) return false;
        return true;
      });
      const pool = candidates.length > 0 ? candidates : this.walkableTiles;
      if (pool.length === 0) return;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      this.freezer.col = pick.col;
      this.freezer.row = pick.row;
      this.freezer.active = true;
      this.freezer.timer = FREEZER_DURATION;
      this.audio.playBonusSpawn();
    }

    _updatePlaying(dt) {
      // Score level-up toast countdown
      if (this.levelToastTimer > 0) {
        this.levelToastTimer = Math.max(0, this.levelToastTimer - dt);
        if (this.levelToastTimer === 0) {
          this.levelToastEl.classList.add('hidden');
        }
      }

      // Lucia Light Mode countdown
      if (this.luciaTimer > 0) {
        this.luciaTimer = Math.max(0, this.luciaTimer - dt);
        this.luciaBannerEl.classList.remove('hidden');
        this.luciaTimerEl.textContent = `${this.luciaTimer.toFixed(1)}s`;
        if (this.luciaTimer === 0) {
          this.ghostCombo = 0;
          this.luciaBannerEl.classList.add('hidden');
          for (const g of this.ghosts) {
            if (g.mode === 'frightened') {
              g.mode = 'active';
            }
          }
        }
      }

      // Frysgodis freeze countdown
      if (this.freezeTimer > 0) {
        this.freezeTimer = Math.max(0, this.freezeTimer - dt);
        this.freezeBannerEl.classList.remove('hidden');
        this.freezeTimerEl.textContent = `${this.freezeTimer.toFixed(1)}s`;
        if (this.freezeTimer === 0) {
          this.freezeBannerEl.classList.add('hidden');
        }
      }

      // Polkagris bonus spawn timer
      if (this.bonus.active) {
        this.bonus.timer -= dt;
        if (this.bonus.timer <= 0) {
          this.bonus.active = false;
          this.bonus.cooldown = BONUS_COOLDOWN_MIN + Math.random() * (BONUS_COOLDOWN_MAX - BONUS_COOLDOWN_MIN);
        }
      } else {
        this.bonus.cooldown -= dt;
        if (this.bonus.cooldown <= 0) {
          this.bonus.active = true;
          this.bonus.timer = BONUS_DURATION;
          this.audio.playBonusSpawn();
        }
      }

      // Random Frysgodis (freezer candy) spawn timer
      if (this.freezer.active) {
        this.freezer.timer -= dt;
        if (this.freezer.timer <= 0) {
          this.freezer.active = false;
          this.freezer.cooldown = FREEZER_COOLDOWN_MIN + Math.random() * (FREEZER_COOLDOWN_MAX - FREEZER_COOLDOWN_MIN);
        }
      } else {
        this.freezer.cooldown -= dt;
        if (this.freezer.cooldown <= 0) {
          this._spawnFreezer();
        }
      }

      this._updatePlayer(dt);
      this._checkCollectibles();
      this._updateGhosts(dt);
      this._checkGhostCollisions();
      this._updatePopups(dt);

      // Board complete check (refill maze while keeping score-based level)
      if (this.pelletsLeft <= 0) {
        const cfg = this._getLevelConfig(this.level);
        this.state = 'levelup';
        this.stateTimer = 2.4;
        this.luciaTimer = 0;
        this.freezeTimer = 0;
        this.levelToastTimer = 0;
        this.luciaBannerEl.classList.add('hidden');
        this.freezeBannerEl.classList.add('hidden');
        this.levelToastEl.classList.add('hidden');
        this.levelBannerTitleEl.textContent = `BANA KLAR!`;
        this.levelBannerSubEl.textContent = `Fortsätter på nivå ${this.level}/${MAX_LEVEL} (${cfg.tierLabel}) med nya julgodsaker!`;
        this.levelBannerEl.classList.remove('hidden');
        this.audio.playBjallerklang(true);
      }
    }

    _updatePlayer(dt) {
      const p = this.player;
      const curCol = Math.floor(p.x / TILE);
      const curRow = Math.floor(p.y / TILE);
      const centerX = curCol * TILE + TILE / 2;
      const centerY = curRow * TILE + TILE / 2;
      const step = p.speed * dt;

      // Instant 180-degree reversal
      if (p.nextDir !== 'none' && p.nextDir === OPPOSITE[p.dir]) {
        p.dir = p.nextDir;
      }

      // Apply buffered turn as soon as the next available maze opening is reached
      const distToCenter = Math.hypot(p.x - centerX, p.y - centerY);
      const snapTol = Math.max(6, step * 1.5);
      let remainingStep = step;
      let turnedThisFrame = false;

      if (p.nextDir !== 'none' && p.nextDir !== p.dir) {
        const nd = DIRS[p.nextDir];
        const canTurnHere = this._isWalkableForPlayer(curCol + nd.x, curRow + nd.y);

        if (canTurnHere && distToCenter <= snapTol) {
          p.x = centerX;
          p.y = centerY;
          p.dir = p.nextDir;
          turnedThisFrame = true;
        } else if (canTurnHere) {
          const curD = DIRS[p.dir];
          const projX = p.x + curD.x * step;
          const projY = p.y + curD.y * step;
          const crossesCenter =
            (curD.x > 0 && p.x <= centerX && projX >= centerX) ||
            (curD.x < 0 && p.x >= centerX && projX <= centerX) ||
            (curD.y > 0 && p.y <= centerY && projY >= centerY) ||
            (curD.y < 0 && p.y >= centerY && projY <= centerY);

          if (crossesCenter) {
            remainingStep = Math.max(0, step - distToCenter);
            p.x = centerX;
            p.y = centerY;
            p.dir = p.nextDir;
            turnedThisFrame = true;
          }
        }
      }

      const d = DIRS[p.dir];
      let nextX = p.x + d.x * remainingStep;
      let nextY = p.y + d.y * remainingStep;

      // Keep aligned to corridor centerline on perpendicular axis
      if (d.x !== 0) nextY = centerY;
      if (d.y !== 0) nextX = centerX;

      // Check collision with wall ahead
      const aheadCol = curCol + d.x;
      const aheadRow = curRow + d.y;
      const movingPastCenter =
        (d.x > 0 && nextX > centerX) ||
        (d.x < 0 && nextX < centerX) ||
        (d.y > 0 && nextY > centerY) ||
        (d.y < 0 && nextY < centerY);

      if (movingPastCenter && !this._isWalkableForPlayer(aheadCol, aheadRow)) {
        p.x = centerX;
        p.y = centerY;
        p.moving = false;
      } else {
        p.x = nextX;
        p.y = nextY;
        p.moving = turnedThisFrame || remainingStep > 0;
      }

      // Horizontal tunnel wrap-around
      if (p.x < -TILE / 2) p.x = LOGICAL_W + TILE / 2;
      if (p.x > LOGICAL_W + TILE / 2) p.x = -TILE / 2;

      if (p.moving) {
        p.mouthPhase += dt * 15;
      }
    }

    _checkCollectibles() {
      const p = this.player;
      const col = Math.floor(p.x / TILE);
      const row = Math.floor(p.y / TILE);

      if (row >= 0 && row < ROWS && col >= 0 && col < COLS) {
        const ch = this.grid[row][col];
        const cx = col * TILE + TILE / 2;
        const cy = row * TILE + TILE / 2;

        if (Math.hypot(p.x - cx, p.y - cy) < TILE * 0.45) {
          if (ch === '.') {
            this.grid[row][col] = ' ';
            this.pelletsLeft--;
            this._addScore(SCORES.pepparkaka, cx, cy - 6, '#F4B183');
            this.audio.playWaka(false);
          } else if (ch === 'K') {
            this.grid[row][col] = ' ';
            this.pelletsLeft--;
            this._addScore(SCORES.kanelbulle, cx, cy - 6, '#FFD27D');
            this.audio.playWaka(true);
          } else if (ch === 'L') {
            this.grid[row][col] = ' ';
            this.pelletsLeft--;
            this._addScore(SCORES.lussebulle, cx, cy - 6, '#FFD700');
            this._activateLuciaMode();
            this.audio.playFestiveChime(false);
          }
        }
      }

      // Check Polkagris bonus collection
      if (this.bonus.active) {
        const bx = this.bonusSpawn.col * TILE + TILE / 2;
        const by = this.bonusSpawn.row * TILE + TILE / 2;
        if (Math.hypot(p.x - bx, p.y - by) < TILE * 0.55) {
          this.bonus.active = false;
          this.bonus.cooldown = BONUS_COOLDOWN_MIN + Math.random() * (BONUS_COOLDOWN_MAX - BONUS_COOLDOWN_MIN);
          this._addScore(SCORES.polkagris, bx, by - 8, '#FF5A79');
          this.audio.playFestiveChime(true);
        }
      }

      // Check Frysgodis (freezer candy) collection
      if (this.freezer.active) {
        const fx = this.freezer.col * TILE + TILE / 2;
        const fy = this.freezer.row * TILE + TILE / 2;
        if (Math.hypot(p.x - fx, p.y - fy) < TILE * 0.55) {
          this.freezer.active = false;
          this.freezer.cooldown = FREEZER_COOLDOWN_MIN + Math.random() * (FREEZER_COOLDOWN_MAX - FREEZER_COOLDOWN_MIN);
          this.freezeTimer = FREEZER_EFFECT_DURATION;
          this._addScore(SCORES.frysgodis, fx, fy - 8, '#5CEEFF');
          this.popups.push({
            text: '❄️ FRYS!',
            x: fx,
            y: fy - 22,
            color: '#B8F6FF',
            life: 1.15,
            maxLife: 1.15
          });
          this.audio.playFreezeChime();
        }
      }
    }

    _activateLuciaMode() {
      const cfg = this._getLevelConfig(this.level);
      this.luciaTimer = cfg.luciaDuration || LUCIA_DURATION;
      this.ghostCombo = 0;
      for (const g of this.ghosts) {
        if (g.mode === 'active') {
          g.mode = 'frightened';
          g.dir = OPPOSITE[g.dir] || g.dir;
          g.lastDecisionTile = null;
        }
      }
      this._updateHUD();
    }

    _updateGhosts(dt) {
      const doorX = 10 * TILE + TILE / 2;
      const exitY = 8 * TILE + TILE / 2;
      const houseY = 10 * TILE + TILE / 2;

      for (const g of this.ghosts) {
        if (g.mode === 'in_house') {
          g.releaseTimer -= dt;
          // Gentle bob inside Santa's Workshop
          g.y = houseY + Math.sin(this.time * 6 + g.x) * 3;
          if (g.releaseTimer <= 0) {
            g.mode = 'exiting';
            g.lastDecisionTile = null;
          }
          continue;
        }

        if (g.mode === 'exiting') {
          const freezeMult = this.freezeTimer > 0 ? FREEZER_SPEED_MULT : 1.0;
          const exitSpeed = 95 * freezeMult * dt;
          if (Math.abs(g.x - doorX) > 2) {
            g.x += Math.sign(doorX - g.x) * Math.min(exitSpeed, Math.abs(doorX - g.x));
          } else {
            g.x = doorX;
            g.y -= exitSpeed;
            if (g.y <= exitY) {
              g.y = exitY;
              g.dir = this.player && this.player.x < doorX ? 'left' : 'right';
              g.mode = this.luciaTimer > 0 ? 'frightened' : 'active';
              g.lastDecisionTile = null;
            }
          }
          continue;
        }

        const baseMult = g.mode === 'frightened' ? 0.62 : (g.mode === 'eaten' ? 1.85 : 1.0);
        const freezeMult = (this.freezeTimer > 0 && g.mode !== 'eaten') ? FREEZER_SPEED_MULT : 1.0;
        const speed = g.speed * baseMult * freezeMult;
        const step = speed * dt;

        // If eaten eyes reach the door above Santa's Workshop, drop back inside & respawn
        if (g.mode === 'eaten' && Math.hypot(g.x - doorX, g.y - exitY) < 8) {
          g.x = doorX;
          g.y = houseY;
          g.mode = 'in_house';
          g.releaseTimer = 1.6;
          g.lastDecisionTile = null;
          continue;
        }

        const curCol = Math.max(0, Math.min(COLS - 1, Math.floor(g.x / TILE)));
        const curRow = Math.max(0, Math.min(ROWS - 1, Math.floor(g.y / TILE)));
        const centerX = curCol * TILE + TILE / 2;
        const centerY = curRow * TILE + TILE / 2;
        const tileKey = `${curCol},${curRow}`;

        const d = DIRS[g.dir] || DIRS.left;
        let nextX = g.x + d.x * step;
        let nextY = g.y + d.y * step;

        const reachedCenter =
          (d.x > 0 && g.x <= centerX && nextX >= centerX) ||
          (d.x < 0 && g.x >= centerX && nextX <= centerX) ||
          (d.y > 0 && g.y <= centerY && nextY >= centerY) ||
          (d.y < 0 && g.y >= centerY && nextY <= centerY) ||
          (Math.abs(g.x - centerX) <= 0.5 && Math.abs(g.y - centerY) <= 0.5);

        if (reachedCenter && g.lastDecisionTile !== tileKey) {
          const distToCenter = Math.hypot(centerX - g.x, centerY - g.y);
          const leftover = Math.max(0, step - distToCenter);
          g.x = centerX;
          g.y = centerY;
          g.lastDecisionTile = tileKey;
          g.dir = this._chooseGhostDirection(g, curCol, curRow);
          const nd = DIRS[g.dir];
          g.x += nd.x * leftover;
          g.y += nd.y * leftover;
        } else {
          // Safety check: if somehow heading into a wall, snap to center and re-decide
          const aheadCol = curCol + d.x;
          const aheadRow = curRow + d.y;
          const movingPastCenter =
            (d.x > 0 && nextX > centerX) ||
            (d.x < 0 && nextX < centerX) ||
            (d.y > 0 && nextY > centerY) ||
            (d.y < 0 && nextY < centerY);

          if (movingPastCenter && !this._isWalkableForGhost(aheadCol, aheadRow, false)) {
            g.x = centerX;
            g.y = centerY;
            g.lastDecisionTile = tileKey;
            g.dir = this._chooseGhostDirection(g, curCol, curRow);
          } else {
            g.x = nextX;
            g.y = nextY;
            if (d.x !== 0) g.y = centerY;
            if (d.y !== 0) g.x = centerX;
          }
        }

        // Tunnel wrap
        if (g.x < -TILE / 2) {
          g.x = LOGICAL_W + TILE / 2;
          g.lastDecisionTile = null;
        }
        if (g.x > LOGICAL_W + TILE / 2) {
          g.x = -TILE / 2;
          g.lastDecisionTile = null;
        }
      }
    }

    _chooseGhostDirection(g, col, row) {
      const valid = [];
      for (const dirKey of DIR_LIST) {
        if (dirKey === OPPOSITE[g.dir]) continue;
        const d = DIRS[dirKey];
        if (this._isWalkableForGhost(col + d.x, row + d.y, false)) {
          valid.push(dirKey);
        }
      }

      // Dead-end fallback (allow reversing)
      if (valid.length === 0) {
        const opp = OPPOSITE[g.dir];
        const d = DIRS[opp];
        if (this._isWalkableForGhost(col + d.x, row + d.y, false)) {
          return opp;
        }
        return g.dir;
      }

      if (valid.length === 1) return valid[0];

      const pCol = Math.max(0, Math.min(COLS - 1, Math.floor(this.player.x / TILE)));
      const pRow = Math.max(0, Math.min(ROWS - 1, Math.floor(this.player.y / TILE)));

      // Frightened mode: flee away from Pac-Man
      if (g.mode === 'frightened') {
        if (Math.random() < 0.35) {
          return valid[Math.floor(Math.random() * valid.length)];
        }
        let bestDir = valid[0];
        let bestDist = -Infinity;
        for (const dirKey of valid) {
          const d = DIRS[dirKey];
          const dist = Math.hypot((col + d.x) - pCol, (row + d.y) - pRow);
          if (dist > bestDist) {
            bestDist = dist;
            bestDir = dirKey;
          }
        }
        return bestDir;
      }

      // Eaten eyes: BFS shortest path straight back to Santa's Workshop door (col 10, row 8)
      if (g.mode === 'eaten') {
        return this._bfsDirToward(col, row, valid, 10, 8);
      }

      // Active AI personalities — scale from forgiving (easy) to relentless (hard)
      const cfg = this._getLevelConfig(this.level);
      if (cfg.ghostWanderChance > 0 && Math.random() < cfg.ghostWanderChance) {
        return valid[Math.floor(Math.random() * valid.length)];
      }

      const pd = DIRS[this.player.dir] || DIRS.left;

      if (g.personality === 'chaser') {
        // Rudolf: relentless direct chaser
        return this._bfsDirToward(col, row, valid, pCol, pRow);
      }

      if (g.personality === 'ambusher') {
        // Nisse: intercepts 4 tiles ahead of Pac-Man (or direct when close)
        if (Math.hypot(col - pCol, row - pRow) <= 4) {
          return this._bfsDirToward(col, row, valid, pCol, pRow);
        }
        const target = this._nearestWalkable(pCol + pd.x * 4, pRow + pd.y * 4);
        return this._bfsDirToward(col, row, valid, target.col, target.row);
      }

      if (g.personality === 'patroller') {
        // Frosty: flanks Pac-Man using Rudolf's position to pincer him
        const rudolf = this.ghosts[0];
        const rCol = Math.floor(rudolf.x / TILE);
        const rRow = Math.floor(rudolf.y / TILE);
        const pivotCol = pCol + pd.x * 2;
        const pivotRow = pRow + pd.y * 2;
        const target = this._nearestWalkable(pivotCol + (pivotCol - rCol), pivotRow + (pivotRow - rRow));
        return this._bfsDirToward(col, row, valid, target.col, target.row);
      }

      // Tomten: chases Pac-Man most of the time with occasional playful detours
      if (Math.random() < 0.22) {
        return valid[Math.floor(Math.random() * valid.length)];
      }
      return this._bfsDirToward(col, row, valid, pCol, pRow);
    }

    _nearestWalkable(col, row) {
      const c0 = Math.max(0, Math.min(COLS - 1, Math.round(col)));
      const r0 = Math.max(0, Math.min(ROWS - 1, Math.round(row)));
      if (this._isWalkableForGhost(c0, r0, false)) return { col: c0, row: r0 };

      for (let rad = 1; rad <= 4; rad++) {
        for (let dr = -rad; dr <= rad; dr++) {
          for (let dc = -rad; dc <= rad; dc++) {
            const nr = r0 + dr;
            const nc = c0 + dc;
            if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS && this._isWalkableForGhost(nc, nr, false)) {
              return { col: nc, row: nr };
            }
          }
        }
      }
      return {
        col: Math.max(0, Math.min(COLS - 1, Math.floor(this.player.x / TILE))),
        row: Math.max(0, Math.min(ROWS - 1, Math.floor(this.player.y / TILE)))
      };
    }

    _bfsDirToward(startCol, startRow, validDirs, targetCol, targetRow) {
      if (startCol === targetCol && startRow === targetRow) {
        return validDirs[0];
      }

      const visited = Array.from({ length: ROWS }, () => new Uint8Array(COLS));
      visited[startRow][startCol] = 1;
      const queue = [];

      // Seed BFS with allowed non-reversing initial moves
      for (const dirKey of validDirs) {
        const d = DIRS[dirKey];
        const nc = ((startCol + d.x) % COLS + COLS) % COLS;
        const nr = startRow + d.y;
        if (nr < 0 || nr >= ROWS || visited[nr][nc]) continue;
        if (nc === targetCol && nr === targetRow) return dirKey;
        visited[nr][nc] = 1;
        queue.push({ col: nc, row: nr, firstDir: dirKey });
      }

      let head = 0;
      while (head < queue.length) {
        const cur = queue[head++];
        for (const dirKey of DIR_LIST) {
          const d = DIRS[dirKey];
          const nc = ((cur.col + d.x) % COLS + COLS) % COLS;
          const nr = cur.row + d.y;
          if (nr < 0 || nr >= ROWS || visited[nr][nc]) continue;
          if (!this._isWalkableForGhost(nc, nr, false)) continue;
          if (nc === targetCol && nr === targetRow) {
            return cur.firstDir;
          }
          visited[nr][nc] = 1;
          queue.push({ col: nc, row: nr, firstDir: cur.firstDir });
        }
      }

      // Fallback to Euclidean distance if target unreachable
      let bestDir = validDirs[0];
      let bestDist = Infinity;
      for (const dirKey of validDirs) {
        const d = DIRS[dirKey];
        const dist = Math.hypot((startCol + d.x) - targetCol, (startRow + d.y) - targetRow);
        if (dist < bestDist) {
          bestDist = dist;
          bestDir = dirKey;
        }
      }
      return bestDir;
    }

    _checkGhostCollisions() {
      const p = this.player;
      for (const g of this.ghosts) {
        if (g.mode === 'in_house' || g.mode === 'exiting' || g.mode === 'eaten') continue;

        const dist = Math.hypot(p.x - g.x, p.y - g.y);
        if (dist < TILE * 0.68) {
          if (g.mode === 'frightened') {
            g.mode = 'eaten';
            const pts = SCORES.ghostBase * Math.pow(2, Math.min(3, this.ghostCombo));
            this.ghostCombo++;
            this._addScore(pts, g.x, g.y - 10, '#00F0FF');
            this.audio.playGhostEaten();
          } else {
            // Player loses a life
            this.lives--;
            this.luciaTimer = 0;
            this.freezeTimer = 0;
            this.luciaBannerEl.classList.add('hidden');
            this.freezeBannerEl.classList.add('hidden');
            this.state = 'dying';
            this.stateTimer = 1.25;
            this._updateHUD();
            this.audio.playDeath();
            return;
          }
        }
      }
    }

    _triggerGameOver() {
      const cfg = this._getLevelConfig(this.level);
      this.state = 'gameover';
      this.levelToastTimer = 0;
      this.freezeTimer = 0;
      this.levelToastEl.classList.add('hidden');
      this.freezeBannerEl.classList.add('hidden');
      this.finalScoreEl.textContent = String(this.score);
      this.finalHighScoreEl.textContent = String(this.highScore);
      this.finalLevelEl.textContent = `${this.level}/${MAX_LEVEL} (${cfg.tierLabel})`;
      if (this.newRecordAchieved && this.score > 0) {
        this.newRecordBadge.classList.remove('hidden');
      } else {
        this.newRecordBadge.classList.add('hidden');
      }
      this.gameOverOverlay.classList.remove('hidden');
    }

    // =========================================================================
    // RENDERING
    // =========================================================================
    _render() {
      const ctx = this.ctx;

      // Midnight-blue background
      ctx.fillStyle = COLORS.bg;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // Gently falling background snowflakes
      this._renderSnowflakes(ctx);

      // Maze walls, neon Christmas lights, trees & candy-cane ghost house
      this._renderMaze(ctx);

      // Collectibles & Polkagris bonus
      this._renderCollectibles(ctx);

      // Ghosts
      for (const g of this.ghosts) {
        this._renderGhost(ctx, g);
      }

      // Jul-Pac-Man
      if (this.player) {
        this._renderPlayer(ctx);
      }

      // Floating score popups
      this._renderPopups(ctx);
    }

    _renderSnowflakes(ctx) {
      ctx.save();
      ctx.fillStyle = '#E0F2FE';
      for (const f of this.snowflakes) {
        ctx.globalAlpha = f.alpha;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    _renderMaze(ctx) {
      ctx.save();

      // 1. Draw standard maze wall blocks
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const ch = MAZE_TEMPLATE[r][c];
          if ((ch !== '#' && ch !== 'T') || this._isGhostHouseWall(r, c)) continue;

          const x = c * TILE;
          const y = r * TILE;

          ctx.fillStyle = COLORS.wallFill;
          ctx.strokeStyle = COLORS.wallStroke;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(x + 2, y + 2, TILE - 4, TILE - 4, 5);
          ctx.fill();
          ctx.stroke();

          // Subtle icy cyan inner highlight
          ctx.strokeStyle = 'rgba(0, 240, 255, 0.16)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(x + 4, y + 4, TILE - 8, TILE - 8, 3);
          ctx.stroke();
        }
      }

      // 2. Candy-cane striped Santa's Workshop (Ghost House: rows 9..11, cols 7..13)
      this._renderSantaWorkshop(ctx);

      // 3. Glowing neon Christmas lights along maze walls
      for (const b of this.wallLights) {
        const twinkle = 0.55 + Math.sin(this.time * 3.8 + b.phase) * 0.45;
        ctx.save();
        ctx.globalAlpha = 0.4 + twinkle * 0.6;
        ctx.shadowColor = b.color;
        ctx.shadowBlur = 7 + twinkle * 6;
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(b.x, b.y, 2.3 + twinkle * 0.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 4. Miniature neon Christmas trees on T tiles
      for (const t of this.treeTiles) {
        drawNeonTree(ctx, t.col * TILE + TILE / 2, t.row * TILE + TILE / 2, this.time);
      }

      ctx.restore();
    }

    _renderSantaWorkshop(ctx) {
      const x = 7 * TILE + 2;
      const y = 9 * TILE + 2;
      const w = 7 * TILE - 4;
      const h = 3 * TILE - 4;

      ctx.save();

      // Workshop interior
      ctx.fillStyle = 'rgba(14, 24, 54, 0.92)';
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 8);
      ctx.fill();

      // Candy-cane striped outer border
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#FFFFFF';
      ctx.shadowColor = 'rgba(255, 42, 85, 0.45)';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 8);
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#FF2A55';
      ctx.setLineDash([8, 8]);
      ctx.lineDashOffset = -(this.time * 14) % 16;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 8);
      ctx.stroke();
      ctx.setLineDash([]);

      // Glowing golden gate at top center (col 10, row 9)
      const gateX = 10 * TILE + 2;
      const gateY = 9 * TILE + 2;
      ctx.strokeStyle = COLORS.neonGold;
      ctx.shadowColor = COLORS.neonGold;
      ctx.shadowBlur = 10;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(gateX, gateY);
      ctx.lineTo(gateX + TILE - 4, gateY);
      ctx.stroke();

      // Tiny workshop label
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255, 215, 0, 0.48)';
      ctx.font = 'bold 8px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('TOMTEVERKSTAD', 10.5 * TILE, 11.7 * TILE);

      ctx.restore();
    }

    _renderCollectibles(ctx) {
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const ch = this.grid[r][c];
          if (ch !== '.' && ch !== 'K' && ch !== 'L') continue;
          const cx = c * TILE + TILE / 2;
          const cy = r * TILE + TILE / 2;

          if (ch === '.') {
            drawPepparkaka(ctx, cx, cy, (r + c) % 2 === 0, 0.92);
          } else if (ch === 'K') {
            drawKanelbulle(ctx, cx, cy, 1.0);
          } else if (ch === 'L') {
            drawLussebulle(ctx, cx, cy, this.time, 1.05);
          }
        }
      }

      // Polkagris bonus candy cane
      if (this.bonus.active) {
        const bx = this.bonusSpawn.col * TILE + TILE / 2;
        const by = this.bonusSpawn.row * TILE + TILE / 2;
        // Flash softly in final 2 seconds before despawning
        if (this.bonus.timer > 2 || Math.floor(this.time * 8) % 2 === 0) {
          drawPolkagris(ctx, bx, by, this.time, 1.15);
        }
      }

      // Random Frysgodis (freezer candy)
      if (this.freezer.active) {
        const fx = this.freezer.col * TILE + TILE / 2;
        const fy = this.freezer.row * TILE + TILE / 2;
        if (this.freezer.timer > 2 || Math.floor(this.time * 8) % 2 === 0) {
          drawFrysgodis(ctx, fx, fy, this.time, 1.12);
        }
      }
    }

    _renderPlayer(ctx) {
      const p = this.player;
      if (this.state === 'dying') {
        // Shrinking death animation
        const progress = Math.max(0, Math.min(1, 1 - this.stateTimer / 1.25));
        const mouth = 0.25 + progress * (Math.PI - 0.26);
        const radius = Math.max(0.5, 11.5 * (1 - progress * 0.45));
        drawSantaPacMan(ctx, p.x, p.y, radius, p.dir, mouth, this.time, false);
        return;
      }

      const mouthOpen = 0.08 + Math.abs(Math.sin(p.mouthPhase)) * 0.56;
      drawSantaPacMan(ctx, p.x, p.y, 11.2, p.dir, mouthOpen, this.time, this.luciaTimer > 0);
    }

    _renderGhost(ctx, g) {
      const cx = g.x;
      const cy = g.y;
      const r = 10.6;

      ctx.save();
      ctx.translate(cx, cy);

      if (g.mode === 'eaten') {
        // Only eyes racing back to Santa's Workshop
        this._drawGhostEyes(ctx, g.dir, false);
        ctx.restore();
        return;
      }

      const isFrightened = g.mode === 'frightened';
      const isFrozen = this.freezeTimer > 0;
      const isFlashing = isFrightened && this.luciaTimer < 2.2 && Math.floor(this.time * 10) % 2 === 0;
      const bodyColor = isFrightened
        ? (isFlashing ? '#E0F7FF' : '#2563EB')
        : g.color;

      // Ghost silhouette with wavy bottom
      ctx.shadowColor = (isFrightened || isFrozen) ? '#00F0FF' : g.color;
      ctx.shadowBlur = (isFrightened || isFrozen) ? 13 : 9;
      ctx.fillStyle = bodyColor;

      ctx.beginPath();
      ctx.arc(0, -1.5, r, Math.PI, 0, false);
      ctx.lineTo(r, r - 1);
      const wave = Math.sin(this.time * 12 + cx) * 1.4;
      const segW = (r * 2) / 3;
      ctx.quadraticCurveTo(r - segW * 0.5, r + 2.5 + wave, r - segW, r - 1);
      ctx.quadraticCurveTo(0, r + 2.5 - wave, -r + segW, r - 1);
      ctx.quadraticCurveTo(-r + segW * 0.5, r + 2.5 + wave, -r, r - 1);
      ctx.closePath();
      ctx.fill();

      // Icy frost overlay when slowed by Frysgodis
      if (isFrozen) {
        ctx.fillStyle = 'rgba(140, 240, 255, 0.34)';
        ctx.fill();
        ctx.strokeStyle = '#7CEEFF';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      ctx.shadowBlur = 0;

      // Face
      if (isFrightened) {
        // Frosty frightened face
        ctx.fillStyle = isFlashing ? '#1E3A8A' : '#E0F7FF';
        ctx.beginPath();
        ctx.arc(-3.6, -2.5, 1.8, 0, Math.PI * 2);
        ctx.arc(3.6, -2.5, 1.8, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = isFlashing ? '#1E3A8A' : '#E0F7FF';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-5, 3.2);
        ctx.lineTo(-2.5, 1.5);
        ctx.lineTo(0, 3.2);
        ctx.lineTo(2.5, 1.5);
        ctx.lineTo(5, 3.2);
        ctx.stroke();
      } else {
        this._drawGhostEyes(ctx, g.dir, false);
        this._drawGhostAccessory(ctx, g.accessory, r);
      }

      ctx.restore();
    }

    _drawGhostEyes(ctx, dirKey) {
      const d = DIRS[dirKey] || DIRS.left;
      const lookX = d.x * 1.8;
      const lookY = d.y * 1.8;

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(-3.8, -2.8, 3.1, 3.8, 0, 0, Math.PI * 2);
      ctx.ellipse(3.8, -2.8, 3.1, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#0B132B';
      ctx.beginPath();
      ctx.arc(-3.8 + lookX, -2.8 + lookY, 1.65, 0, Math.PI * 2);
      ctx.arc(3.8 + lookX, -2.8 + lookY, 1.65, 0, Math.PI * 2);
      ctx.fill();
    }

    _drawGhostAccessory(ctx, accessory, r) {
      if (accessory === 'antlers') {
        // Reindeer antlers + glowing red nose
        ctx.strokeStyle = '#C88A4B';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        // Left antler
        ctx.beginPath();
        ctx.moveTo(-4.5, -r + 1);
        ctx.lineTo(-8, -r - 6);
        ctx.moveTo(-6.5, -r - 2.5);
        ctx.lineTo(-3.5, -r - 5);
        // Right antler
        ctx.moveTo(4.5, -r + 1);
        ctx.lineTo(8, -r - 6);
        ctx.moveTo(6.5, -r - 2.5);
        ctx.lineTo(3.5, -r - 5);
        ctx.stroke();

        // Rudolf's glowing nose
        ctx.fillStyle = '#FF1E42';
        ctx.shadowColor = '#FF1E42';
        ctx.shadowBlur = 6;
        ctx.beginPath();
        ctx.arc(0, 1.8, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      } else if (accessory === 'elfhat') {
        // Green elf hat with gold bell
        ctx.fillStyle = '#00C86B';
        ctx.beginPath();
        ctx.moveTo(-8, -r + 1.5);
        ctx.lineTo(0, -r - 7.5);
        ctx.lineTo(8, -r + 1.5);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#FF2A55';
        ctx.fillRect(-8.2, -r + 0.2, 16.4, 2.6);

        ctx.fillStyle = '#FFD700';
        ctx.beginPath();
        ctx.arc(0, -r - 7.5, 2.1, 0, Math.PI * 2);
        ctx.fill();
      } else if (accessory === 'scarf') {
        // Striped red & white winter scarf
        ctx.fillStyle = '#FF2A55';
        ctx.beginPath();
        ctx.roundRect(-r + 0.5, 2.6, (r - 0.5) * 2, 3.8, 1.8);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(-4, 2.6, 2.4, 3.8);
        ctx.fillRect(2, 2.6, 2.4, 3.8);
        // Hanging scarf tail
        ctx.fillStyle = '#FF2A55';
        ctx.fillRect(4.5, 5.2, 3.2, 5.5);
      } else if (accessory === 'santahat') {
        // Classic Santa hat
        ctx.fillStyle = '#E61E43';
        ctx.beginPath();
        ctx.moveTo(-8, -r + 1.5);
        ctx.quadraticCurveTo(-1, -r - 8, 8.5, -r - 3.5);
        ctx.lineTo(7.5, -r + 1.5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.roundRect(-8.5, -r, 17, 3.2, 1.5);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(8.5, -r - 3.5, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _renderPopups(ctx) {
      ctx.save();
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      for (const p of this.popups) {
        const alpha = Math.max(0, p.life / p.maxLife);
        ctx.globalAlpha = alpha;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 8;
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y);
      }
      ctx.restore();
    }
  }

  // Boot game when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => new JulPacManGame());
  } else {
    new JulPacManGame();
  }
})();
