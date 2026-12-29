# Tiki Buggy

**[Live Demo](https://ishank2301.github.io/Beach-Buggy/)**

Race around an island against computer-controlled buggies. Pick a buggy and press Enter to start. Steer and accelerate with WASD or the arrow keys, trigger a power-up with Space, pause with P, restart with R and mute with M. Touch controls are built in. Progress stays in local browser storage.

## Development

Use Node.js 24 and npm. The game uses React, TypeScript, Three.js, Tailwind CSS and Vite. A WebGL 2 browser is required. No API keys, account or backend are needed. Optionally set `DISABLE_HMR=true` during development.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. Run `npm test` for the simulator tests and `npm run lint` for type checks. Run `npm run build` and `npm run preview` to check the production bundle. Publish the contents of `dist/` at the root of the `gh-pages` branch for GitHub Pages.
