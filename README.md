# AI Pet

A free desktop pet for Windows 11: a compact, hand-drawn-style cat, dog, bird, or bunny that roams your primary monitor, quietly tracks the apps and windows you work in (locally, no screenshots), writes a daily work digest, evaluates your network-engineering skills every week, drafts LinkedIn posts for you to review and post yourself, and chats with you about your work.

Built for a network engineer at a nationwide ISP in Bangladesh — the skills and role context are tailored to routing/switching, ISP/core operations, monitoring, Linux, automation, and incident response.

## What it does

- **Desktop pet** — compact, transparent, always-on-top, click-through illustrated pet (procedurally drawn on canvas) with four selectable styles: **cat, dog, bird, or bunny**. It wanders freely across the primary monitor's work area with idle, walk, sleep, think, and celebrate states, looks toward your cursor, and reacts to touch: pet its head for hearts, click an ear to make it nap while tracking continues in the background, tap its tail for a species-appropriate cry — mew, woof, chirp, or squeak — (which also wakes it from sleep), or drag it anywhere. **Double-click its legs** to start a chat right in the bubble. Click its body to open the dashboard; right-click for quick actions, including **Chat with Pet**. When an AI provider is configured, after five quiet minutes the pet may ask a short chat check-in when you return; it pauses while the question is waiting, and you can reply directly in the inline bubble conversation.
- **Local activity tracking** — records the active app, window title, start/end time, and a rough category every 5 seconds. No screenshots, no keystroke logging. Short sessions are cleaned up; the app skips its own windows.
- **Privacy by default** — window titles are sanitised (emails, IP/MAC addresses, ticket IDs, phone numbers, long hex strings removed). Password managers, banking, private browsing, and your own keywords are stored only as `[private]`. Raw titles are **not** sent to AI unless you explicitly enable "Send raw window titles to AI".
- **Daily digest** — at your chosen hour (default 21:00), the AI summarises the day from aggregated stats. You can also generate it from the Today tab.
- **Weekly skill evaluation** — 11 role-specific skills scored 1–5 with confidence, evidence, and change since the previous report, plus a radar chart, passion/engagement metrics, and next-week focus areas. Runs Friday evening (with weekend catch-up), or manually.
- **LinkedIn drafts (manual only)** — topic-based drafts appear when your daily digest finds a genuinely new work topic (14-day novelty window for automatic drafts, 7 days for manual). After your weekly report, a weekly roundup draft is created. Edit, copy, then post it yourself. **There is no LinkedIn login or API connection and the app cannot post.**
- **Chat** — open **Chat with Pet** from the pet or tray right-click menu (or the Chat tab) to talk about your day, focus plan, skills, or request a draft. You can also double-click the pet's legs to chat directly in its bubble. The bubble shows your messages and the pet's replies; **Send** or Enter submits, **×** or Esc closes. It only sees aggregated summaries, never raw screen content. With an AI provider configured and after 5 minutes of inactivity, the pet queues a short check-in and asks you in the bubble when you return (at most once per idle period and every 30 minutes).
- **System integration** — tray icon, start with Windows, hide dashboard to tray on close, 90-day retention by default.

## Requirements

- Windows 11 (x64)
- Node.js 22 LTS or newer (includes npm) for building/running from source
- A free AI API key, recommended: **Google Gemini** free tier from [Google AI Studio](https://aistudio.google.com/apikey). Any OpenAI-compatible endpoint (Groq, OpenRouter, Mistral, etc.) also works with its base URL.

The app and all libraries it uses are free/open source. AI usage relies on your provider's free tier and is subject to its rate limits.

## Run from source

Open PowerShell or Command Prompt in the project folder:

```powershell
npm install
npm run dev
```

`npm run dev` uses its own profile folder (`%APPDATA%\ai-pet-dev`), separate from the installed app's `%APPDATA%\ai-pet`, so you can run the development build alongside the installed app without cache-lock or database conflicts.

No Visual Studio C++ build tools are needed: `better-sqlite3` and `get-windows` ship prebuilt N-API binaries. `package.json` uses npm's `allowScripts` to skip the `better-sqlite3` install script while allowing the scripts needed by `get-windows`, `@swc/core`, and `electron-winstaller`; newer npm versions otherwise mis-detect `better-sqlite3`'s bundled prebuilt binding and try to compile it with `node-gyp`.

On first launch the setup wizard opens (also in tray-only mode via the pet or tray icon → Open Dashboard):

1. Choose **Google Gemini** (or OpenAI-compatible and enter the base URL).
2. Paste your API key. It is encrypted with Windows DPAPI and stored in the app's user-data folder, never in this repo or logs.
3. Pick a model from the list the app fetches from your key (a `flash` model is a good free-tier default), then test the connection.

> Tip: the list of Gemini models changes over time. Always pick from the fetched list — the app also excludes embedding/audio/image models.

## Build the Windows installer

```powershell
npm run dist
```

The installer is written to `dist/AI-Pet-1.0.0-Setup.exe` (NSIS, per-user, lets you choose the install folder). `npm run pack` creates an unpacked build in `dist/win-unpacked` if you want to test packaging quickly.

- Start with Windows is enabled by default after installation and launches the app hidden (`--hidden`) so only the pet and tray appear.
- The installer is not code-signed, so Windows SmartScreen may show a warning: choose **More info → Run anyway**.
- Closing the dashboard hides it to the tray; quit from the tray menu.
- Autostart is only applied in the packaged app; in `npm run dev` the toggle is stored but does not register a login item.

## Using the app

- **Pet**: lives anywhere on the primary monitor's work area and wanders across the whole screen on its own. Switch between **cat, dog, bird, and bunny** in **Settings → Pet style** and the pet updates live without a restart. Hover to make it look at your cursor; **pet its head** for hearts; **click an ear** to make it curl up and sleep while tracking and AI continue in the background; **tap its tail** for a species-appropriate cry (and wake it up if it was sleeping); **drag it from any part** to place it anywhere (its position is remembered); **double-click its legs** to open a chat bubble (a single click still opens the dashboard after a short double-click window). **Click its body** to open the dashboard; right-click for Open Dashboard / Chat with Pet / Pause / Generate digest / Draft LinkedIn / Settings / Quit. Message bubbles flip below the pet when there is not enough room above. After five quiet minutes, the pet may ask a chat check-in when you return; the bubble becomes an inline conversation where you can type and send replies (it pauses the pet while open, and closes after two minutes of inactivity or via **×** / Esc). Ordinary bubbles stay click-through.
- **Tray**: left-click opens the dashboard; right-click has the same menu, including **Chat with Pet**.
- **Today** tab: tracked minutes, focus block, top area, context switches, daily digest, time by area, 7-day chart, top apps, and today's session timeline.
- **Skills** tab: run the weekly evaluation any time; browse past reports.
- **LinkedIn** tab: generate from the latest topic or a weekly roundup; edit drafts, copy them, mark used/dismissed.
- **Chat** tab: quick prompts or free-form chat; history persists locally until cleared.
- **Settings** tab: provider/model/API key, rename pet, choose pet style (cat/dog/bird/bunny), autostart, pause tracking, digest schedule, LinkedIn drafting toggle and tone, privacy controls, retention, app info.

## Privacy and data

- Activity, digests, reports, drafts, chat history, and settings live in a local SQLite database (`ai-pet.db`) inside Electron's user-data folder. The exact path is shown in **Settings → About & data locations**.
- API keys are encrypted with Electron `safeStorage` (Windows DPAPI) in `secrets.json` in the same folder. Keys are never sent anywhere except to the selected AI provider as the `Authorization`/query key.
- Only aggregated data (category/app minutes, keyword counts, and — only if you opt in — sanitised titles) is sent to the AI provider for digests, reports, drafts, and chat. Screenshots are never taken.
- LinkedIn credentials are never requested. No network call is ever made to LinkedIn.
- Retention default is 90 days for raw activity events; prune runs daily. Digests/reports/drafts remain until you delete the app's data folder.

> If you ever pasted an API key into a chat, issue, or log, revoke/regenerate it and enter the new key only through the app's setup wizard or Settings.

## Project structure

```
src/
  main/        Electron main process
    ai/        Gemini/OpenAI-compatible client, prompts, digest, skills, LinkedIn, chat
    db/        SQLite schema and queries
    tracker/   Active-window polling, sanitisation, blocklist, categorisation, keywords
    insights/  Daily/weekly aggregation
    skills/    Role-specific skill taxonomy + keyword signals
    windows.ts Pet + dashboard windows, tray, IPC notifications
    scheduler.ts  Daily digest, weekly report, auto LinkedIn drafts, pruning
    ipc.ts     IPC handlers exposed through preload
  preload/     contextBridge API (window.api)
  renderer/
    pet/       Transparent canvas pet overlay
    dashboard/ React dashboard (Today, Skills, LinkedIn, Chat, Settings, setup wizard)
  shared/      Shared TypeScript types
resources/     Tray/app icons (generated with scripts/gen-icons.mjs)
build/         Windows .ico / installer icon
scripts/       Icon generator (no dependencies)
```

## Troubleshooting

- **`npm install` tries to compile `better-sqlite3` and asks for Visual Studio**: newer npm can mis-detect its bundled prebuilt N-API binary as needing `node-gyp rebuild`. Ensure the `allowScripts` block in `package.json` still disables the `better-sqlite3` install script (`"better-sqlite3": false`), delete `node_modules` (and `package-lock.json` if it came from an older install), then run `npm install` again. Do not run `npm rebuild better-sqlite3`; no compiler is required.
- **`Unable to move the cache: Access is denied` / `Unable to create cache` at startup**: another copy of the app is already using the same profile folder. The app allows only one instance per profile; quit the running copy from its tray menu (or Task Manager) before starting another with the same build. Do not run two instances of the installed app, and use `npm run dev` (which has its own `ai-pet-dev` profile) rather than launching the packaged exe and dev build against the same data. These cache errors are non-fatal when a duplicate launch is rejected.
- **`electron-vite` is not recognized / `Electron failed to install correctly`**: the initial `npm install` did not complete, or was run with `--ignore-scripts`. Delete `node_modules`, run plain `npm install` (without `--ignore-scripts`), then `npm run dev`.
- **Active-window tracking shows Idle**: the tracker uses the `get-windows` native addon. Make sure `npm install` ran without `--ignore-scripts` (otherwise its Windows native binding was not downloaded) and re-run `npm install` or `npm rebuild get-windows`. In the packaged build, check that antivirus did not quarantine the unpacked module under `resources/app.asar.unpacked/node_modules/get-windows`. Restart the app after fixing.
- **No models listed**: verify the key at the provider's console; for Gemini, a key from Google AI Studio with the Generative Language API enabled is usually all that is needed. Region/account restrictions can block free tier.
- **Rate-limit / 429 errors**: free tiers have per-minute and per-day quotas. The scheduler backs off and retries; pick a lighter `flash`/`lite` model from the fetched list if needed.
- **Autostart toggle does nothing in dev**: expected; it works only in the packaged installer build.
- **SmartScreen warning**: the installer is unsigned; use More info → Run anyway or build/sign it yourself.
- **Dashboard hidden**: click the tray icon or the pet's body; closing the dashboard only hides it.

## License

MIT
