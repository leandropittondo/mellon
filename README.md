# Pronto

AI teammates you own.

Desktop app built with Tauri 2, React 19 and Vite.

## Run

```sh
pnpm install
pnpm tauri dev
```

## Stack

- UI: Tailwind v4 (tokens in `src/index.css`), Base UI (menu, tabs), lucide-react
- Motion: `motion` for springs/layout, CSS keyframes for shimmer, dots, collapse; easings in `src/lib/motion.ts`
- Composer: TipTap 3
- Messages: react-markdown, remark-gfm, remark-math + KaTeX

## Status

- Replies come from `fakeStream` in `src/lib/bots.ts` until model selection is wired.

## License

Copyright (C) 2026 The Four Acres, LLC. Licensed under the [AGPL-3.0](LICENSE).

Contributions are accepted under a Contributor License Agreement; see [CONTRIBUTING.md](CONTRIBUTING.md).
