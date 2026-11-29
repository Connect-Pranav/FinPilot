# FinPilot — Your Financial Life OS

Personal finance & life planner in the Pastel Rainbow Blackboard style, with a **Financial Brain**: an on-device assistant that reads your FinPilot data, runs deterministic calculations and answers with recommendation · calculation · data · risks · alternatives · next step. Also: Smart Purchase Planner (best month to buy), proactive daily/weekly/monthly insights, budgets, debt & EMIs, reports, upcoming bills, Indian ₹ K/L/Cr formatting.

**Live:** GitHub Pages · Cloudflare Pages (links in the repo About section)

## Privacy
All data lives in your browser's local storage on your device. No server, no tracking, no bank links, no paid AI API. Export a backup from Settings regularly. **Never commit personal import/backup files** (`.gitignore` blocks them).

## Structure
```
public/               ← everything that gets deployed
  index.html          app shell
  css/styles.css        design tokens + components
  js/format.js          central ₹ formatter (₹12.5L ↔ ₹12,50,000), IST timestamps
  js/calc.js            deterministic financial engine incl. purchase scheduler (paise integers)
  js/brain.js           data snapshot, upcoming events, insight engine, Financial Brain conversation
  js/pages.js           dashboard cards, Purchase Planner, Budgets, Reports, Insights, Upcoming
  js/brain-ui.js        Financial Brain chat UI, history, voice input, device notifications
  js/core.js            storage, Indian ₹ formatting, icons, charts, sheets
  js/screens.js         Home, Money, Planner, Purchases, Investments
  js/app.js             navigation, forms, onboarding, settings, import/export
  sw.js                 offline support (network-first)
  manifest.webmanifest  installable PWA (Add to Home Screen)
  _headers              Cloudflare security headers
tests/                node tests/*.test.js · python3 tests/ui_walkthrough.py 390 844 a
```

## Deploy
Every push to `main` deploys both sites automatically:
- **GitHub Pages** — `.github/workflows/deploy.yml` runs the tests, then publishes `public/` (Settings → Pages → Source: GitHub Actions).
- **Cloudflare Pages** — connected to this repo via Git integration: framework *None*, build command *empty*, output directory `public`. `public/_headers` adds security headers.

Informational only — not investment, tax or legal advice.
