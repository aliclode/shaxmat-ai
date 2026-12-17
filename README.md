# SHAXMAT AI

A browser-based autonomous chess match: Stockfish plays both White and Black.

## Run
```bash
npm install
npm start
```

The browser loads chess.js and the Stockfish 17.1 single-threaded WASM engine from jsDelivr. Both sides use Skill Level 20 and search depth 18. Actual playing strength and speed depend on the visitor's device and browser.
