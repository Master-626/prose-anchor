# ProseAnchor

[![License: MIT](docs/mit-badge.svg)](LICENSE) · [简体中文](README.zh-CN.md)

ProseAnchor is an open-source static editor for polishing English and Chinese AI-written drafts. It highlights generic phrasing, lets you lock details you want to keep, and gives you a sentence-by-sentence review before you export the result.

## How it works

1. **Diagnose.** Paste a draft. Use the legend to identify stock phrases, mechanical transitions, repetitive endings, filler, punctuation habits, and generic intensifiers highlighted by local rules. The slop score is a rough, length-adjusted estimate. Lower is better. The zones are **Clean** (0–20), **Moderate** (21–45), and **Heavy** (46–100).
2. **Lock facts.** Review extracted amounts, dates, times, links, references, quotations, and likely names. Per-mille figures such as `2.5‰` are locked with their symbol, even with horizontal spacing before it. Toggle individual locks or add a custom term. A custom lock on `ID` requires it to stand apart from Latin letters, digits (0–9), and underscores. Neither `IDCode` nor `CaféID` counts.
3. **Polish.** Choose Keep tone, Concise, or Formal. The editing prompt includes the locked wording and asks the model to preserve the meaning.
4. **Check conservation.** Compare kept facts, likely replacements, dropped facts, and added facts. Compare diagnosis counts for the draft and polished text.
5. **Review sentences.** Inspect the inline diff and accept or reject edits individually or all at once. The app rechecks the final text after each decision. Select **View final diagnosis** below the export buttons to see the updated score, zone, and counts by category. Copy the text, download it as plain text or Markdown, or export a Markdown or standalone HTML report with the checks and decisions.

The editor has an English and Chinese interface, automatic or manual light/dark appearance, and a responsive layout.

## Demo mode

Without an API key, the editor opens with an English sample. You can also load a Chinese sample. Select **Polish sample** to review the clearly labeled canned rewrite without a network request.

## Providers

Open **Settings** and enter a model ID and your own API key.

- **OpenAI-compatible chat completions** accepts a custom base URL or full chat completions URL. If you enter `https://api.example.org`, the app sends requests to `https://api.example.org/chat/completions`. Presets cover OpenAI, DeepSeek, and OpenRouter. Choose a model available to your key. Custom endpoints require HTTPS or local HTTP.
- **Google Gemini** uses the generative language REST endpoint.
- **Anthropic** uses the Messages API with the `anthropic-dangerous-direct-browser-access` header.

Some providers and custom endpoints block direct browser requests through CORS. A working endpoint must allow the app’s origin and request headers. Requests support cancellation and time out after 45 seconds.

Not affiliated with any AI vendor.

## Privacy

Runs locally in your browser. Your text goes only to the AI API you choose; this project runs no server. The app includes no telemetry or external runtime assets. Demo mode sends no draft or key over the network.

The API key is stored for the current tab session by default. **Remember on this device** uses local storage, and **Forget key** clears both stores. Browser storage is readable by scripts on the same origin. Local history saves the original draft, polished text, and lock selections in this browser’s IndexedDB after a successful polish. Open, delete, or clear sessions in **Local history**. Sentence review decisions stay on the current page unless you export them. Your chosen API provider handles submitted text under its own policies.

## Limitations

AI output can change meaning — review before use. Local checks are heuristics. Name extraction is approximate and uses capitalization and common Chinese organization suffixes. Sentence alignment can present a split or merged rewrite as separate edits. A conservation pass only means the detected values and selected locks passed the text comparison. The companion project provides claim-level auditing. [ClaimAudit](https://github.com/Master-626/claimaudit)

## Run locally

CI runs on Node.js 20.19.0, 22.13.0, and 24.0.0.

```sh
npm ci
npm run dev
npm run lint
npm run typecheck
npm test
npm run build
npm run preview
```

Open the URL shown by Vite under `/prose-anchor/`.

## Deploy to GitHub Pages

In the repository’s **Settings → Pages**, select **GitHub Actions** as the source. The deploy workflow runs on pushes to `main` and can also be run manually. It checks the code, builds the static site, and publishes the `dist/` artifact. Vite uses `/prose-anchor/` as its base path.

## Screenshots

Screenshots will live in [docs/screenshots/](docs/screenshots/).

## License

[MIT](LICENSE) © 2026 Master-626.
