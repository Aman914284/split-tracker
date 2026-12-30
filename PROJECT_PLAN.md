# PROJECT_PLAN.md — Split Tracker

A live, offline-first group expense & bill-splitting web app ("Splitwise-style"), built as a
static site with zero backend. This plan is written from the attached UI/UX reference, whose
visual language is a **dark, premium "vault/secure" aesthetic**: deep navy-black backgrounds,
soft radial glow, glassy translucent cards, large bold typography, and pill-shaped buttons. That
design language is carried across every screen of the Split Tracker.

---

## 1. Tech Stack

| Layer | Choice | Why |
|---|---|---|
| Markup | Pure **HTML5** (single `index.html`) | Static, no build step |
| Styling | **CSS3** (one `styles.css`, CSS custom-property design tokens, dark **and** light themes) | Theme switching, zero framework weight |
| Logic | **Vanilla JavaScript (ES6+)**, split into two plain scripts attached to `window` | Works from `file://` and GitHub Pages with no bundler/module CORS issues |
| Persistence | **LocalStorage** (auto-save on every mutation) | Offline-first, zero cost |
| Portability | **JSON export/import** + **shareable URL state** (Base64-encoded state in the hash) | Backup & share without a server |
| Hosting | **GitHub Pages** (root of `main`) | Free static hosting |

No frameworks, no bundler, no external runtime dependencies. Charts are hand-drawn SVG.
Fonts: `Inter` from Google Fonts with a full `system-ui` fallback stack (app is fully usable offline).

---

## 2. Core Expense-Splitting Engine (`splitter.js`)

A pure, side-effect-free module (`window.Splitter`) that the UI layer consumes.

### 2.1 Groups & Trips Management
- Create / rename / delete / switch between multiple groups (e.g. *Goa Trip*, *Flatmates*, *Weekend Outing*), each with an emoji + name.
- Add / remove members, each with an auto-assigned avatar **color** and initials-based avatar.
- A per-group "**You**" member so the dashboard can frame balances as *You are owed* / *You owe*.

### 2.2 Flexible Split Modes
- **Equal** — divide across selected participants.
- **Exact amounts** — per-member currency amounts that must sum to the total.
- **Percentages (%)** — per-member percents that must sum to 100.
- **Shares** — integer weights; amount split proportionally.
- **Rounding-penny distribution:** every mode rounds to 2 decimals and distributes the leftover
  smallest unit deterministically so splits always sum **exactly** to the total.
- **Real-time validation:** live "remaining / over" indicators; the Save button disables on invalid input.

### 2.3 Smart Debt Simplification
- Compute each member's **net balance** from all expenses + recorded settlements.
- **Minimum-cash-flow solver:** greedily matches the largest creditor with the largest debtor,
  netting circular debts into the fewest `A → B : ₹X` transfers.
- Each suggested transfer renders a one-tap **Settle Up / Record Payment** action that logs a
  settlement transaction and instantly updates every balance.

### 2.4 Analytics & History
- **Category breakdown** donut chart (Food, Travel, Stay, Utilities, Entertainment, Shopping, Other).
- **Activity feed:** itemized expenses + settlements, newest first, with **search** (description) and **category filter**.
- **Share:** copy a WhatsApp-ready **summary** and export an expenses **CSV** to clipboard.

---

## 3. UI / UX & Component Breakdown (from the reference)

### Design tokens
- **Dark theme (default):** bg `#0a0c14` → `#0f1220` radial gradient; glass surface `rgba(255,255,255,.04)`;
  border `rgba(255,255,255,.08)`; text `#f5f6fa`; muted `#9aa0b0`.
- **Accent:** periwinkle indigo `#7c86ff`. **Positive** (owed to you) `#35d8a0`; **Negative** (you owe) `#ff6b7d`.
- **Light theme:** bg `#eef0f6`; white surfaces; text `#12141f`.
- **Radii:** cards `22px`, buttons/pills `999px`. **Shadows:** soft, low-opacity. **Motion:** 150–250ms ease.

### Components
- **Top nav bar** — logo mark + wordmark, group switcher pill, theme toggle, `+ Add expense` primary pill (mirrors the reference's nav + "Sign Up" pill).
- **Hero / dashboard header** — big bold balance headline + sub-stats, echoing the reference hero.
- **Summary cards** — Total Group Spend · You Are Owed · You Owe · Net (glassy cards).
- **Member balance list** — avatar chips with colored net amounts.
- **Settle-Up panel** — simplified transfer rows with Record-payment buttons.
- **Analytics panel** — donut + legend.
- **Activity feed** — search box, category filter, expense/settlement rows with edit/delete.
- **Add/Edit Expense drawer (modal)** — description, amount, currency switcher (`₹` default), payer, date, category, split-mode tabs, per-member split editor with live validation.
- **Member & Group modals**, **confirm dialog**, **toast** notifications.
- **Responsive:** desktop two-column grid → single-column stacked mobile; bottom-safe spacing; no unstyled elements.

---

## 4. File Structure

```
split-tracker/
├── index.html        # App shell & all markup / modal templates
├── styles.css        # Design tokens, themes, every component, responsive rules
├── splitter.js       # Pure engine: splitting, balances, debt simplification (window.Splitter)
├── app.js            # State, LocalStorage, rendering, events, modals, import/export, share
├── PROJECT_PLAN.md   # This document
├── README.md         # Overview, features, usage, deploy instructions
└── .gitignore        # OS/editor junk
```

---

## 5. Build & Deploy Workflow
1. **Phase 1** — write this `PROJECT_PLAN.md` (done).
2. **Phase 2** — build the full working app matching the reference; verify no console errors, no broken paths.
3. **Phase 3** — `git init` → commit on `main` → create public repo `split-tracker` under `Aman914284` via `gh` → push → enable GitHub Pages (root of `main`) → output repo + live URLs.
