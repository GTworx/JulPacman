Build a complete, playable, browser-based arcade game called **"Jul-Pac-Man"** using HTML5 Canvas, CSS, and vanilla JavaScript—structured for immediate, zero-error deployment on both **Netlify** (static hosting) and **Railway** (container/web service).

### 1. Project Structure & Deployment Compliance (Netlify + Railway)
Output all necessary files cleanly separated so the repository works out-of-the-box on both platforms without build-step errors:
- **`public/index.html`**, **`public/style.css`**, and **`public/game.js`**: Pure static frontend assets (no external image/audio files required; render all sprites and Web Audio API sound effects programmatically).
- **`netlify.toml`**: Configure `publish = "public"` with clean security/cache headers and a catch-all redirect (`/* -> /index.html`, status `200`).
- **`package.json` & `server.js` (for Railway)**: Lightweight Node.js Express (or zero-dependency built-in `http`) static server that serves `public/`, listens strictly on `process.env.PORT || 3000` bound to `0.0.0.0`, and exposes a `/health` endpoint returning `200 OK` for Railway health checks. Include a `"start": "node server.js"` script and `"engines": { "node": ">=20" }`.
- **`.gitignore`**: Ignore `node_modules/`, `.env`, and `.DS_Store`.

### 2. Visual Theme & Atmosphere
- **Aesthetic:** Dark midnight-blue background (`#070B19`) with glowing **neon Christmas lights** along the maze walls (alternating neon red `#FF2A55`, neon emerald green `#00FF88`, icy cyan `#00F0FF`, and warm gold `#FFD700` using Canvas `shadowBlur` glow effects).
- **Maze Decorations:** Integrate festive vector details into the maze corners and central ghost spawn box—glowing fairy lights, miniature neon Christmas trees, gently falling background snowflakes, and candy-cane striped borders around the ghost house.
- **Player Character (Jul-Pac-Man):** Classic yellow chomping Pac-Man wearing a red **Tomtemössa** (Santa hat) with white fur trim and a bouncing white pom-pom that tilts dynamically with movement direction.

### 3. Swedish Christmas Collectibles & Scoring System
Draw each collectible as a distinct, recognizable Canvas sprite with floating score popups (`+10`, `+50`, etc.) upon collection:
- **Pepparkakor (Gingerbread cookies — heart & star shapes):** Standard pellets filling the corridors — **10 points** each.
- **Kanelbullar (Cinnamon buns with white pearl sugar):** Medium treats placed at key intersections — **50 points** each.
- **Lussekatter / Luciabullar (Saffron S-shaped buns with two raisins):** Power pellets in the 4 maze corners — **100 points** each. Eating one triggers **"Lucia Light Mode"** (a golden aura around Pac-Man), turning ghosts icy-blue and vulnerable for 8 seconds.
- **Polkagrisar (Red-and-white striped peppermint candy canes):** Bonus items spawning periodically in the center of the maze for 10 seconds with a sparkling chime — **300 points** each.

### 4. Ghosts, AI & Game Loop
- **4 Festive Ghosts:** Classic ghost silhouettes customized with Christmas accessories (reindeer antlers, Santa/elf hats, winter scarves) and distinct AI personalities (Chaser, Ambusher, Patroller, Random).
- **Ghost Combos:** Eating vulnerable ghosts during *Lucia Light Mode* awards escalating points (**200 → 400 → 800 → 1600 points**) and sends their eyes back to the central Santa's Workshop box to respawn.
- **Progression:** Start with 3 lives (rendered as mini Santa-hat Pac-Man icons). Clearing all pepparkakor, kanelbullar, and lussekatter advances to the next level with increased speed and a level-up banner.

### 5. Retro Audio (Web Audio API)
Synthesize all audio natively in the browser (no `.mp3`/`.wav` assets needed, with a Mute/Unmute toggle button):
- Soft crunching *waka-waka* when eating pepparkakor and bullar.
- Festive ascending chime arpeggio when eating a Lussebulle or Polkagris.
- Classic descending retro tone on losing a life, and a short 8-bit jingle inspired by *"Bjällerklang"* (Jingle Bells) on game start and level clear.

### 6. Responsive UI & Controls
- **Responsive Canvas:** Scale cleanly on desktop and mobile screens while maintaining crisp pixel/vector proportions (`devicePixelRatio` aware).
- **Controls:** Grid-aligned movement with input buffering for smooth cornering, supporting **Arrow Keys / WASD** on desktop and **touch/swipe gestures** on mobile.
- **HUD & Screens:** Top bar displaying Score, High Score (`localStorage`), Level, Lives, and a compact treat-points legend. Include a Start screen (*"Starta Spelet"*), Pause (`P` / `Space`), and Game Over modal with instant restart.