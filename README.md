# FinPilot — Your Financial Life OS

Personal finance & life planner in the Pastel Rainbow Blackboard style, with a **Financial Brain**: an on-device assistant that reads your FinPilot data, runs deterministic calculations and answers with recommendation · calculation · data · risks · alternatives · next step. Also: Smart Purchase Planner (best month to buy), proactive daily/weekly/monthly insights, budgets, debt & EMIs, reports, upcoming bills, Indian ₹ K/L/Cr formatting.

**Live:** https://connect-pranav.github.io/FinPilot/ · https://finpilot-9qm.pages.dev/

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
  js/statement.js       bank statement parser + merchant categoriser (CSV/PDF)
  js/stmt-ui.js         statement review sheet, encrypted backup
  js/app.js             navigation, forms, onboarding, settings, import/export
  sw.js                 offline support (network-first)
  manifest.webmanifest  installable PWA (Add to Home Screen)
  _headers              Cloudflare security headers
tests/                node tests/*.test.js · python3 tests/ui_walkthrough.py 390 844 a
```

## Bank statement import (v2.1)
Settings → **Import bank statement**, Money → Spend → **Import statement**, or Money → Activity.
- Reads **CSV** and **PDF** statements from net banking (HDFC, ICICI, SBI, Axis, Kotak layouts and most others), including password-protected PDFs. Parsed on the device with `js/statement.js`; nothing is uploaded.
- Finds the merchant behind UPI / POS / NEFT / ACH narrations and suggests a category; you confirm per merchant and choices are remembered.
- Credit-card bill payments, loan EMIs and self-transfers are unticked by default so nothing is counted twice. Re-importing the same statement skips duplicates.
- For months the statement fully covers, your monthly estimates step aside and the actual spends are used (`expense.skip`).

## Encrypted backup
Settings → **Encrypted backup** downloads a passphrase-locked file (PBKDF2-SHA256, 200k iterations → AES-256-GCM). Import it from Settings → Import; the passphrase is never stored.

## Deploy
Every push to `main` runs the tests, then publishes `public/` to the `gh-pages` branch:
- **GitHub Pages** serves `gh-pages` → https://connect-pranav.github.io/FinPilot/
- **Cloudflare Pages** (project `finpilot`) builds from `main` automatically: framework *None*, no build command, output directory `public` → https://finpilot-9qm.pages.dev/. `public/_headers` adds security headers.

Informational only — not investment, tax or legal advice.
