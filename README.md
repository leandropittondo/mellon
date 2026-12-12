# Semibot

Desktop chat app. Tauri 2 + React 19 + Vite.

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

[AGPL-3.0](LICENSE).
