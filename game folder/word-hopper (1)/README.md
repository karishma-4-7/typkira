# LexiLeap

**LexiLeap** is an offline-ready, desktop-installable (PWA) bilingual (**English & Hindi**) island-hopping typing adventure built to sharpen typing accuracy, speed, and real-world keyboard fluency.

## Key Features

- **10 Islands + Unlimited Round-by-Round Play**:
  - Explore 10 distinct islands: *Sunny Beach*, *Shark Bay*, *Windy Cliffs*, *Old Stone Ruins*, *Breaking Bridge*, *High Tide Path*, *Two-Way Island*, *Rainy Sea*, *Volcano Bridge*, and *Starry Peak*.
  - Every island supports **unlimited continuous rounds** (`Round 1 → Round 2 → Round 3 → ...`). After each round, difficulty adapts smoothly to your typing speed, accuracy, and mistakes, and you can choose **Start Next Round** or jump to the **Next Island**.
  - Choose between **Easy**, **Medium**, and **Hard** difficulty modes.
- **Core Island Gameplay**:
  - Type single words to hop across stepping stones and full sentences to build bridges over wide gaps.
  - Watch out for **Fading Bridges** (type quickly before they break) and the **Shark Wave** chasing behind you on timed islands.
  - Eat **Red Apples** (+1 Heart) and **Golden Apples** (+1 Heart + Shield) to recover hearts. Losing 3 mistakes on the same stone, hitting the round mistake limit, getting caught by the wave, or letting a fading bridge break costs 1 heart.
- **4 Special Modes**:
  - **Daily Island**: A fresh island generated every day to grow your daily streak.
  - **Weak Words**: Automatically tracks and drills the words you miss most often.
  - **Custom Island Studio**: Add your own words and bridge sentences (or mix with built-in hard words), pick any island map, set difficulty, and optionally enforce a **Minimum Speed Goal (WPM)**.
  - **Endless Mode**: Continuous back-to-back islands with steadily increasing pace.
- **Bilingual Typing (English & हिंदी)**:
  - Play any island or custom deck in **English** or **Hindi** with **4 built-in Hindi keyboard options**:
    1. **Phonetic (Hinglish)** — Type Hindi sounds on a standard English keyboard (`ch` → `च`, `k` → `क`, `a` → `ा`).
    2. **InScript (Standard)** — Official Govt/Windows Hindi layout built directly into the game.
    3. **Kruti Dev (Remington)** — Classic Indian typing-exam layout mapped to clean Unicode Hindi.
    4. **OS Keyboard / IME** — Works with native Windows, macOS, or mobile Hindi keyboards plus a quick Devanagari keypad.
- **Compact Side Key Guide**:
  - During gameplay, a small floating keyboard guide on the right side keeps all keys uniform and highlights only the next key to press (plus `Shift` in the same color whenever uppercase or shifted symbols are needed).
- **Offline Ready & Desktop Installable (PWA)**:
  - Works offline with local assets and Vite PWA precaching.
  - Click **Install Desktop App** (or use your browser's install button) to install LexiLeap as a standalone desktop or mobile app.

## Local Development

```bash
npm install
npm run dev
```

## Production Build

```bash
npm run build
```

## Deploy to GitHub Pages

1. Push this repository to GitHub:
   ```bash
   git init
   git add .
   git commit -m "Initial commit: LexiLeap"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git push -u origin main
   ```
2. On GitHub, open **Settings → Pages → Source** and choose **GitHub Actions**.
3. The included `.github/workflows/deploy.yml` workflow builds and deploys **LexiLeap** automatically.

## License

All Rights Reserved. See `LICENSE` for full proprietary copyright terms.
