# FinPilot — Your Financial Life OS

Personal finance & life planner in the Pastel Rainbow Blackboard style: net worth, budgets, cash flow, debts, purchase planner with affordability checks, investments & SIPs, goals, leave/long-weekend planner, and an on-device money assistant.

**Live:** GitHub Pages · Cloudflare Pages (links in the repo About section)

## Privacy
All data lives in your browser's local storage on your device. No server, no tracking, no bank links, no paid AI API. Export a backup from Settings regularly. **Never commit personal import/backup files** (`.gitignore` blocks them).

## Structure
```
public/               ← everything that gets deployed
  index.html          app shell
  css/styles.css        design tokens + components
  js/calc.js            deterministic financial engine (paise integers, tested)
  js/core.js            storage, Indian ₹ formatting, icons, charts, sheets
  js/screens.js         Home, Money, Planner, Purchases, Investments
  js/assistant.js       on-device assistant (numbers come only from calc.js)
  js/app.js             navigation, forms, onboarding, settings, import/export
  sw.js                 offline support (network-first)
  manifest.webmanifest  installable PWA (Add to Home Screen)
  _headers              Cloudflare security headers
tests/                node tests/calc.test.js
```

## Deploy
Every push to `main` deploys both sites automatically:
- **GitHub Pages** — `.github/workflows/deploy.yml` runs the tests, then publishes `public/` (Settings → Pages → Source: GitHub Actions).
- **Cloudflare Pages** — connected to this repo via Git integration: framework *None*, build command *empty*, output directory `public`. `public/_headers` adds security headers.

Informational only — not investment, tax or legal advice.
