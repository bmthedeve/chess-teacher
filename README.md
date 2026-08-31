# ChessLab

A personal browser-based chess workspace with legal two-sided play, local Stockfish analysis, PGN import, and keyboard move review.

## Run locally

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173`.

## GitHub Pages

Push `main` to GitHub, then open **Settings → Pages** and select **GitHub Actions** as the source. The included workflow builds and publishes the static app automatically.

Stockfish runs entirely in the browser. No AI service or API key is used.
