<p align="center">
  <img src=".github/assets/icon.png" width="128" height="128" alt="Mellon">
</p>

<h1 align="center">Mellon</h1>

<p align="center">AI teammates you own. Tell them what to do, and it's done.</p>

Mellon is a desktop app for your Mac. You chat with Bots that remember you and your work, and they use your apps for you: they click, type, open sites and read your screen, with your approval. You can also talk to them from any app: hold <kbd>⌃</kbd> <kbd>Space</kbd>, say what you need, let go.

You bring the AI. Mellon works with your own OpenRouter key, your Claude plan or your Anthropic API key, and keeps your chats on your Mac.

<p align="center">
  <img src=".github/assets/home.png" width="800" alt="Mellon with its starter Bots">
</p>

## What it does

- **Talk from any app.** Hold <kbd>⌃</kbd> <kbd>Space</kbd> anywhere, say "reply to this email saying I'll be late", and watch the Bot do it on screen. Simple commands such as "undo" or "scroll down" run at once, without the AI. Press <kbd>Esc</kbd> to stop it.
- **Use your Mac's apps.** A Bot sees the app it works in and controls it. It asks before acting, following the review mode you choose, and it never touches passwords or System Settings.
- **Write down meetings.** Press <kbd>⌥</kbd> <kbd>M</kbd> in any app, and again to stop. You and the others are transcribed on your Mac, no audio is kept, and your sound devices stay as they are. A Bot can read the transcripts when you ask. Needs macOS 26.
- **Chat with Bots that remember.** Each Bot has its own chats, memory and skills you teach it. Several Bots can reply at once.
- **Connect your apps.** Gmail, Notion, Linear, GitHub and other services connect through MCP, signed in from your browser.
- **Routines.** Bots work at set times, for example a morning summary, and stay quiet when there is nothing new.
- **A browser per Bot.** Each Bot browses on its own, and you can watch or take over.
- **Files and charts.** Attach PDFs, Office files and images. Files the Bots make are kept in a library, and charts show in the chat.
- **Summon.** Ask a Bot about anything on screen, or point at a part of it.

## Get started

Mellon runs on macOS. Talking from any app and using other apps work only on a Mac for now. There is no signed download yet, so you build it from source.

You need [Node.js](https://nodejs.org) 20 or later, [pnpm](https://pnpm.io) and [Rust](https://rustup.rs). Recording meetings also needs Xcode 26 or later when you build.

```sh
git clone https://github.com/leandropittondo/mellon.git
cd mellon
pnpm install
pnpm tauri dev
```

To build the app itself, run `pnpm tauri build`. It ends up in `src-tauri/target/release/bundle/macos/`.

The first time Mellon opens, a short guide helps you choose the AI and explains each macOS permission before macOS asks for it.

<p align="center">
  <img src=".github/assets/welcome.png" width="400" alt="The welcome guide">
  <img src=".github/assets/permissions.png" width="400" alt="Each macOS permission, explained before macOS asks">
</p>

## Choose the AI

| Option | What you need | Model |
| --- | --- | --- |
| OpenRouter (default) | A key from [openrouter.ai/keys](https://openrouter.ai/keys) | DeepSeek V4.1 Flash, paid with your OpenRouter credits |
| Your Claude plan | [Claude Code](https://claude.com/claude-code) signed in with `claude auth login` | Claude, counted toward your Pro or Max plan |
| Anthropic API key | A key from [console.anthropic.com](https://console.anthropic.com/settings/keys) | Claude, paid per use |

Keys are kept in the macOS Keychain. Mellon never sees your Claude sign-in: it runs your own Claude Code.

You can switch at any time in **Settings > Bot**.

## Permissions

Each one is optional. Without it, only the feature that needs it is off.

| Permission | What it is for |
| --- | --- |
| Notifications | To tell you when a Bot finishes or needs an answer |
| Microphone and speech recognition | To talk to a Bot, and to write down your side of a meeting |
| System audio recording | To write down what the others say in a meeting |
| Accessibility | To click and type in other apps |
| Screen recording | To see the app a Bot works in |

You can review them later in **Settings > Permissions**.

## Privacy

- Chats, memory and files stay on your Mac.
- What a Bot needs to reply goes to the AI you chose: your messages and, when it uses an app, pictures of that app.
- Speech is turned into text on your Mac when macOS supports your language. Otherwise macOS sends it to Apple.
- Meetings are always transcribed on your Mac. A transcript goes to the AI you chose only when a Bot reads it.
- Mellon has no analytics or tracking.

## Hosted version

A hosted version, with the AI included and no keys to set up, is on the way.

## Contributing

Bug reports, ideas and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md). Contributions are accepted under a Contributor License Agreement, which you sign once by commenting on your first pull request.

To report a security problem, see [SECURITY.md](SECURITY.md).

## Built with

Tauri 2 and Rust on the desktop side, React 19, Vite, Tailwind CSS 4 and Base UI for the interface.

Talking from any app is based on [Freefall](https://github.com/walidboulanouar/freefall) by Walid Boulanouar, under the MIT license. See [THIRD_PARTY.md](THIRD_PARTY.md).

## License

Copyright (C) 2026 The Four Acres, LLC. Licensed under the [AGPL-3.0](LICENSE).
