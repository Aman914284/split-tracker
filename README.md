# 💸 Split Tracker

A **premium, offline-first group expense & bill-splitting app** — think Splitwise, rebuilt as a
single static site with a dark "vault/secure" aesthetic. No backend, no sign-up, no cost.
Everything lives in your browser's LocalStorage, and you can export, import, or share a group
with a single link.

> **Live demo:** _added after deployment_ · **Repo:** _added after deployment_

![Tech](https://img.shields.io/badge/stack-HTML%2BCSS%2BVanilla%20JS-7c86ff)
![Hosting](https://img.shields.io/badge/hosting-GitHub%20Pages-35d8a0)
![Backend](https://img.shields.io/badge/backend-none-ff6b7d)

---

## ✨ Features

- **Groups & trips** — create and switch between multiple groups (Goa Trip, Flatmates, …), each with its own emoji, currency and members.
- **Flexible split modes** — split **Equally**, by **Exact amounts**, by **Percentages**, or by **Shares**, with live validation and automatic rounding-penny distribution so splits always sum *exactly* to the total.
- **Smart debt simplification** — a minimum-cash-flow solver nets out circular debts into the fewest `A → B : ₹X` transfers, each with a one-tap **Record payment** button.
- **Dashboard** — headline balance plus cards for Total group spend, You are owed, You owe, and member count; per-member net balances.
- **Analytics** — category donut chart (Food, Travel, Stay, Utilities, Entertainment, Shopping, Other) and a searchable, filterable activity feed.
- **Add / edit / delete expenses** — description, amount, currency switcher (₹ default), payer, date, category and split editor, all in a slide-in drawer.
- **Persistence & portability** — auto-save to LocalStorage, **Load sample trip**, **Export / Import JSON**, **shareable URL** (state encoded in the link), **WhatsApp summary** copy and **CSV** copy.
- **Dark / light theme**, fully **responsive**, keyboard friendly (`n` to add, `Esc` to close), zero external runtime dependencies.

---

## 🚀 Run it

It's a static site — just open it.

```bash
# Option 1: double-click index.html

# Option 2: serve locally (recommended)
python -m http.server 8000
# → http://localhost:8000
```

No build step, no npm install.

---

## 🧱 Tech stack

| Layer | Choice |
|---|---|
| Markup | HTML5 (`index.html`) |
| Styling | CSS3 with design tokens + dark/light themes (`styles.css`) |
| Logic | Vanilla JS ES6+ — UI (`app.js`) + pure engine (`splitter.js`) |
| Charts | Hand-drawn SVG donut |
| State | LocalStorage + JSON export/import + Base64 URL state |
| Hosting | GitHub Pages (static) |

---

## 📁 Structure

```
split-tracker/
├── index.html        # App shell & markup
├── styles.css        # Design system, themes, responsive
├── splitter.js       # Pure engine: splitting, balances, debt simplification
├── app.js            # State, storage, rendering, events
├── PROJECT_PLAN.md   # Architecture & plan
├── README.md
└── .gitignore
```

---

## 🧮 How the engine works

- **Balances:** for each expense the payer is credited the full amount and each participant is debited their share; settlements move money from payer to receiver. A positive net balance means a member *is owed*; negative means they *owe*.
- **Rounding:** all math runs in integer "cents" and leftover smallest units are handed out by the largest-remainder method, so totals never drift.
- **Simplification:** creditors and debtors are matched largest-first (minimum cash flow), collapsing circular debts into the fewest transfers.

See `splitter.js` — it's pure and side-effect-free.

---

## 🔒 Privacy

All data stays in **your** browser. Nothing is ever sent to a server. Clearing site data or using
**Reset everything** wipes it. Use **Export JSON** for a backup.

---

## 📦 Deploy to GitHub Pages

```bash
git init && git add . && git commit -m "Split Tracker"
git branch -M main
gh repo create split-tracker --public --source=. --remote=origin --push
gh api -X POST repos/<user>/split-tracker/pages -f "source[branch]=main" -f "source[path]=/"
```

Pages will serve from the root of `main` within a minute.

---

Built as a zero-backend static app. Contributions and tweaks welcome.
