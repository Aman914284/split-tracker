/* ============================================================================
 * app.js — Split Tracker UI, state, persistence, events.
 * Depends on window.Splitter (splitter.js).
 * ========================================================================== */
(function () {
  "use strict";

  const S = window.Splitter;
  const STORAGE_KEY = "split-tracker:v1";

  /* ----------  Constants  ---------- */
  const CURRENCIES = {
    INR: { symbol: "₹", label: "₹ INR" },
    USD: { symbol: "$", label: "$ USD" },
    EUR: { symbol: "€", label: "€ EUR" },
    GBP: { symbol: "£", label: "£ GBP" },
    AED: { symbol: "د.إ", label: "AED" },
    JPY: { symbol: "¥", label: "¥ JPY" },
  };

  const CATEGORIES = [
    { name: "Food", emoji: "🍽️", color: "#ff8a4c" },
    { name: "Travel", emoji: "✈️", color: "#4cc4ff" },
    { name: "Stay", emoji: "🏨", color: "#7c86ff" },
    { name: "Utilities", emoji: "💡", color: "#ffd24c" },
    { name: "Entertainment", emoji: "🎉", color: "#ff6b9d" },
    { name: "Shopping", emoji: "🛍️", color: "#35d8a0" },
    { name: "Other", emoji: "📦", color: "#9aa0b0" },
  ];
  const CAT_MAP = {};
  CATEGORIES.forEach((c) => (CAT_MAP[c.name] = c));

  const AVATAR_COLORS = [
    "#7c86ff", "#35d8a0", "#ff8a4c", "#4cc4ff", "#ff6b9d",
    "#ffd24c", "#9d7cff", "#ff6b7d", "#4cd9c0", "#f39aff",
  ];
  const GROUP_EMOJIS = ["🏝️", "🏠", "🎉", "✈️", "🍕", "⛰️", "🎓", "💼", "🚗", "🏖️"];

  /* ----------  State  ---------- */
  let state = null; // { version, activeGroupId, groups:{} }
  let draftSplitMode = "equal";
  let draftSplits = {}; // memberId -> value / included
  let searchTerm = "";
  let filterCat = "";

  /* ----------  Utilities  ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const uid = (p = "id") => p + "_" + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  const esc = (s) =>
    String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function activeGroup() {
    return state.groups[state.activeGroupId];
  }
  function curSym() {
    const g = activeGroup();
    return (CURRENCIES[g && g.currency] || CURRENCIES.INR).symbol;
  }
  function money(n, withSign = false) {
    const sym = curSym();
    const v = S.round2(Math.abs(Number(n) || 0));
    const str = v.toLocaleString(undefined, { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
    const sign = withSign ? (n < 0 ? "−" : n > 0 ? "+" : "") : n < 0 ? "−" : "";
    return sign + sym + str;
  }
  function initials(name) {
    return String(name || "?")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase() || "?";
  }
  function memberById(id) {
    return (activeGroup().members || []).find((m) => m.id === id);
  }
  function memberName(id) {
    const m = memberById(id);
    return m ? m.name : "Unknown";
  }
  function fmtDate(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return iso;
    return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  }
  function todayISO() {
    const d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }

  /* ----------  Persistence  ---------- */
  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      toast("Could not save — storage full?");
    }
  }
  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return null;
  }

  /* ----------  Group / member factories  ---------- */
  function makeMember(name, color) {
    return { id: uid("m"), name: name.trim(), color: color || AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)] };
  }
  function makeGroup(name, emoji) {
    const you = makeMember("You", AVATAR_COLORS[0]);
    return {
      id: uid("g"),
      name: name || "New group",
      emoji: emoji || GROUP_EMOJIS[Math.floor(Math.random() * GROUP_EMOJIS.length)],
      currency: "INR",
      youId: you.id,
      members: [you],
      expenses: [],
      settlements: [],
    };
  }

  function sampleState() {
    const you = { id: uid("m"), name: "You", color: "#7c86ff" };
    const aditi = { id: uid("m"), name: "Aditi", color: "#35d8a0" };
    const rohan = { id: uid("m"), name: "Rohan", color: "#ff8a4c" };
    const meera = { id: uid("m"), name: "Meera", color: "#ff6b9d" };
    const members = [you, aditi, rohan, meera];
    const ids = members.map((m) => m.id);
    const eq = (payer, desc, amt, cat, day, who) => ({
      id: uid("e"),
      description: desc,
      amount: amt,
      payerId: payer.id,
      date: day,
      category: cat,
      splitMode: "equal",
      splits: Object.fromEntries((who || ids).map((i) => [i, 1])),
      createdAt: Date.now() - Math.random() * 1e7,
    });
    const g = {
      id: uid("g"),
      name: "Goa Trip",
      emoji: "🏝️",
      currency: "INR",
      youId: you.id,
      members,
      expenses: [
        eq(you, "Flights to Goa", 18400, "Travel", "2026-12-20"),
        eq(aditi, "Beach resort (2 nights)", 24000, "Stay", "2026-12-21"),
        eq(rohan, "Seafood dinner", 4200, "Food", "2026-12-21"),
        eq(meera, "Scooter rentals", 1600, "Travel", "2026-12-22"),
        eq(you, "Club night", 6800, "Entertainment", "2026-12-22", [you.id, rohan.id, meera.id]),
        eq(aditi, "Groceries & water", 1350, "Food", "2026-12-23"),
      ],
      settlements: [],
    };
    // One exact-split expense for flavour
    g.expenses.push({
      id: uid("e"),
      description: "Souvenir shopping",
      amount: 3000,
      payerId: meera.id,
      date: "2026-12-23",
      category: "Shopping",
      splitMode: "exact",
      splits: { [you.id]: 1200, [aditi.id]: 800, [meera.id]: 1000 },
      createdAt: Date.now() - 1e6,
    });
    const flat = makeGroup("Flatmates", "🏠");
    flat.members.push({ id: uid("m"), name: "Sam", color: "#4cc4ff" }, { id: uid("m"), name: "Priya", color: "#ffd24c" });
    return { version: 1, activeGroupId: g.id, groups: { [g.id]: g, [flat.id]: flat } };
  }

  /* ----------  Share via URL hash  ---------- */
  function encodeState(obj) {
    const json = JSON.stringify(obj);
    return btoa(unescape(encodeURIComponent(json)));
  }
  function decodeState(str) {
    return JSON.parse(decodeURIComponent(escape(atob(str))));
  }
  function tryLoadFromHash() {
    const h = location.hash;
    if (h && h.startsWith("#data=")) {
      try {
        const obj = decodeState(h.slice(6));
        if (obj && obj.groups) {
          history.replaceState(null, "", location.pathname + location.search);
          return obj;
        }
      } catch (e) {
        toast("Could not read shared link");
      }
    }
    return null;
  }

  /* ============================================================================
   * RENDERING
   * ========================================================================== */
  function render() {
    const g = activeGroup();
    if (!g) return;

    // Nav group label
    $("#groupEmoji").textContent = g.emoji;
    $("#groupName").textContent = g.name;

    const balances = S.computeBalances(g);
    const spend = S.totalSpend(g);
    const youBal = balances[g.youId] || 0;

    renderHero(youBal);
    renderCards(g, balances, spend);
    renderSettle(g, balances);
    renderMembers(g, balances);
    renderAnalytics(g, spend);
    renderActivity(g);
    renderFilterOptions();

    const totalItems = g.expenses.length + g.settlements.length;
    $("#footMeta").textContent = `${g.expenses.length} expense${g.expenses.length === 1 ? "" : "s"} · ${g.members.length} members · ${Object.keys(state.groups).length} group${Object.keys(state.groups).length === 1 ? "" : "s"}`;
    void totalItems;
  }

  function renderHero(youBal) {
    const el = $("#heroBalance");
    el.classList.remove("pos", "neg");
    if (Math.abs(youBal) < 0.005) {
      el.textContent = money(0);
      $("#heroEyebrow").textContent = "You're all settled up";
      $("#heroSub").textContent = "No outstanding balances in this group. Nice and tidy.";
    } else if (youBal > 0) {
      el.textContent = money(youBal);
      el.classList.add("pos");
      $("#heroEyebrow").textContent = "Overall, you are owed";
      $("#heroSub").textContent = "Others owe you money in this group. Check Settle up for who pays whom.";
    } else {
      el.textContent = money(youBal);
      el.classList.add("neg");
      $("#heroEyebrow").textContent = "Overall, you owe";
      $("#heroSub").textContent = "You owe money in this group. Use Settle up to clear it in the fewest payments.";
    }
  }

  function renderCards(g, balances, spend) {
    let owed = 0,
      owe = 0;
    const yb = balances[g.youId] || 0;
    if (yb > 0) owed = yb;
    else owe = -yb;
    $("#statSpend").textContent = money(spend);
    $("#statSpendMeta").textContent = `${g.expenses.length} expense${g.expenses.length === 1 ? "" : "s"}`;
    $("#statOwed").textContent = money(owed);
    $("#statOwe").textContent = money(owe);
    $("#statMembers").textContent = g.members.length;
  }

  function avatarHTML(m, cls = "") {
    return `<span class="avatar ${cls}" style="background:${esc(m.color)}">${esc(initials(m.name))}</span>`;
  }

  function renderSettle(g, balances) {
    const transfers = S.simplifyDebts(balances);
    const list = $("#settleList");
    $("#settleTag").textContent = `${transfers.length} transfer${transfers.length === 1 ? "" : "s"}`;
    if (transfers.length === 0) {
      list.innerHTML = `<div class="empty"><span class="emj">✅</span>Everyone's settled up. No payments needed.</div>`;
      return;
    }
    list.innerHTML = transfers
      .map((t) => {
        const from = memberById(t.fromId);
        const to = memberById(t.toId);
        if (!from || !to) return "";
        return `<div class="settle-row">
          <div class="settle-flow">
            ${avatarHTML(from, "sm")}
            <span class="sp-name">${esc(from.name)}</span>
            <span class="arrow">→</span>
            ${avatarHTML(to, "sm")}
            <span class="sp-name">${esc(to.name)}</span>
          </div>
          <span class="settle-amt">${money(t.amount)}</span>
          <button class="btn btn-primary" data-settle="${t.fromId}|${t.toId}|${t.amount}">Record</button>
        </div>`;
      })
      .join("");
  }

  function renderMembers(g, balances) {
    const list = $("#memberList");
    list.innerHTML = g.members
      .map((m) => {
        const bal = balances[m.id] || 0;
        let cls = "bal-zero",
          label = "settled up";
        if (bal > 0.005) {
          cls = "bal-pos";
          label = "is owed";
        } else if (bal < -0.005) {
          cls = "bal-neg";
          label = "owes";
        }
        const isYou = m.id === g.youId;
        return `<div class="member-row">
          ${avatarHTML(m)}
          <span class="member-name">${esc(m.name)}${isYou ? '<span class="you-badge">you</span>' : ""}</span>
          <span class="member-bal ${cls}">${money(bal)}<small>${label}</small></span>
        </div>`;
      })
      .join("");
  }

  function renderAnalytics(g, spend) {
    const totals = S.categoryTotals(g);
    const entries = Object.keys(totals)
      .map((name) => ({ name, value: totals[name], ...(CAT_MAP[name] || CAT_MAP.Other) }))
      .filter((e) => e.value > 0)
      .sort((a, b) => b.value - a.value);
    const svg = $("#donut");
    $("#donutTotal").textContent = money(spend);

    if (entries.length === 0) {
      svg.innerHTML = `<circle cx="60" cy="60" r="46" fill="none" stroke="var(--border)" stroke-width="16"/>`;
      $("#legend").innerHTML = `<li class="empty" style="padding:8px">No expenses yet.</li>`;
      return;
    }
    const R = 46,
      C = 2 * Math.PI * R;
    let offset = 0;
    const ring = entries
      .map((e) => {
        const frac = e.value / spend;
        const len = frac * C;
        const seg = `<circle cx="60" cy="60" r="${R}" fill="none" stroke="${e.color}" stroke-width="16"
          stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-offset}"
          transform="rotate(-90 60 60)" stroke-linecap="butt"><title>${esc(e.name)}: ${money(e.value)}</title></circle>`;
        offset += len;
        return seg;
      })
      .join("");
    svg.innerHTML = `<circle cx="60" cy="60" r="${R}" fill="none" stroke="var(--border)" stroke-width="16"/>${ring}`;

    $("#legend").innerHTML = entries
      .map((e) => {
        const pct = Math.round((e.value / spend) * 100);
        return `<li>
          <span class="dot" style="background:${e.color}"></span>
          <span class="lg-name">${e.emoji} ${esc(e.name)}</span>
          <span class="lg-val">${money(e.value)}</span>
          <span class="lg-pct">${pct}%</span>
        </li>`;
      })
      .join("");
  }

  function renderActivity(g) {
    const items = [];
    g.expenses.forEach((e) => items.push({ type: "expense", data: e, when: e.createdAt || new Date(e.date).getTime() }));
    g.settlements.forEach((s) => items.push({ type: "settle", data: s, when: s.createdAt || new Date(s.date).getTime() }));
    items.sort((a, b) => b.when - a.when);

    const term = searchTerm.trim().toLowerCase();
    const filtered = items.filter((it) => {
      if (it.type === "expense") {
        if (filterCat && it.data.category !== filterCat) return false;
        if (term && !it.data.description.toLowerCase().includes(term)) return false;
        return true;
      }
      // settlement
      if (filterCat) return false;
      if (term) {
        const txt = (memberName(it.data.fromId) + " " + memberName(it.data.toId) + " payment settlement").toLowerCase();
        if (!txt.includes(term)) return false;
      }
      return true;
    });

    $("#activityTag").textContent = `${filtered.length} item${filtered.length === 1 ? "" : "s"}`;
    const list = $("#activityList");
    if (filtered.length === 0) {
      list.innerHTML = `<div class="empty"><span class="emj">🧾</span>${
        items.length === 0 ? "No activity yet. Add your first expense." : "No items match your search."
      }${items.length === 0 ? '<div><button class="btn btn-ghost ebtn" id="emptyAddBtn">Add expense</button></div>' : ""}</div>`;
      const b = $("#emptyAddBtn");
      if (b) b.addEventListener("click", () => openExpenseDrawer());
      return;
    }

    list.innerHTML = filtered
      .map((it) => {
        if (it.type === "expense") {
          const e = it.data;
          const cat = CAT_MAP[e.category] || CAT_MAP.Other;
          const payer = memberById(e.payerId);
          const shares = S.computeExpenseShares(e);
          const n = Object.keys(shares).length;
          return `<div class="activity-row">
            <span class="act-icon" title="${esc(e.category)}">${cat.emoji}</span>
            <div class="act-main">
              <div class="act-title">${esc(e.description)}</div>
              <div class="act-sub">${payer ? esc(payer.name) : "?"} paid · ${fmtDate(e.date)} · split ${esc(e.splitMode)} · ${n} ${n === 1 ? "person" : "people"}</div>
            </div>
            <div class="act-right">
              <div class="act-amt">${money(e.amount)}</div>
              <div class="act-actions">
                <button class="mini-btn" data-edit="${e.id}">Edit</button>
                <button class="mini-btn del" data-del="${e.id}">Delete</button>
              </div>
            </div>
          </div>`;
        } else {
          const s = it.data;
          return `<div class="activity-row">
            <span class="act-icon" title="Settlement">🤝</span>
            <div class="act-main">
              <div class="act-title">${esc(memberName(s.fromId))} paid ${esc(memberName(s.toId))}</div>
              <div class="act-sub">Settlement · ${fmtDate(s.date)}${s.note ? " · " + esc(s.note) : ""}</div>
            </div>
            <div class="act-right">
              <div class="act-amt settle">${money(s.amount)}</div>
              <div class="act-actions">
                <button class="mini-btn del" data-delsettle="${s.id}">Delete</button>
              </div>
            </div>
          </div>`;
        }
      })
      .join("");
  }

  function renderFilterOptions() {
    const sel = $("#filterCategory");
    const cur = sel.value;
    sel.innerHTML = `<option value="">All categories</option>` + CATEGORIES.map((c) => `<option value="${c.name}">${c.emoji} ${c.name}</option>`).join("");
    sel.value = cur;
  }

  function renderGroupMenu() {
    const menu = $("#groupMenu");
    menu.innerHTML = Object.values(state.groups)
      .map((g) => {
        const count = g.expenses.length;
        return `<button data-group="${g.id}" class="${g.id === state.activeGroupId ? "active" : ""}">
          <span>${g.emoji}</span><span>${esc(g.name)}</span>
          <span class="gm-sub">${count} exp</span>
        </button>`;
      })
      .join("") + `<button data-group="__new__">➕ New group</button>`;
  }

  /* ============================================================================
   * EXPENSE DRAWER
   * ========================================================================== */
  function openExpenseDrawer(expenseId) {
    const g = activeGroup();
    if (g.members.length === 0) {
      toast("Add members first");
      return;
    }
    const editing = expenseId ? g.expenses.find((e) => e.id === expenseId) : null;

    $("#drawerTitle").textContent = editing ? "Edit expense" : "Add expense";
    $("#saveExpenseBtn").textContent = editing ? "Save changes" : "Save expense";
    $("#expenseId").value = editing ? editing.id : "";
    $("#deleteExpenseBtn").hidden = !editing;

    // Currency options
    $("#fCurrency").innerHTML = Object.keys(CURRENCIES).map((k) => `<option value="${k}">${CURRENCIES[k].symbol}</option>`).join("");
    $("#fCurrency").value = g.currency;

    // Payer + category options
    $("#fPayer").innerHTML = g.members.map((m) => `<option value="${m.id}">${esc(m.name)}</option>`).join("");
    $("#fCategory").innerHTML = CATEGORIES.map((c) => `<option value="${c.name}">${c.emoji} ${c.name}</option>`).join("");

    if (editing) {
      $("#fDesc").value = editing.description;
      $("#fAmount").value = editing.amount;
      $("#fDate").value = editing.date;
      $("#fPayer").value = editing.payerId;
      $("#fCategory").value = editing.category;
      draftSplitMode = editing.splitMode;
      draftSplits = {};
      g.members.forEach((m) => {
        draftSplits[m.id] = editing.splits[m.id] != null ? editing.splits[m.id] : draftSplitMode === "equal" ? 0 : "";
      });
    } else {
      $("#fDesc").value = "";
      $("#fAmount").value = "";
      $("#fDate").value = todayISO();
      $("#fPayer").value = g.youId;
      $("#fCategory").value = "Food";
      draftSplitMode = "equal";
      draftSplits = {};
      g.members.forEach((m) => (draftSplits[m.id] = 1));
    }

    setSplitMode(draftSplitMode, true);
    showDrawer();
    setTimeout(() => $("#fDesc").focus(), 50);
  }

  function setSplitMode(mode, keep) {
    draftSplitMode = mode;
    $$("#splitModes button").forEach((b) => b.classList.toggle("active", b.dataset.mode === mode));
    const hints = { equal: "equally", exact: "by exact amounts", percent: "by percentages", shares: "by shares" };
    $("#splitHint").textContent = hints[mode];

    const g = activeGroup();
    // When switching modes, seed reasonable defaults (unless keeping loaded values).
    if (!keep) {
      g.members.forEach((m) => {
        if (mode === "equal") draftSplits[m.id] = draftSplits[m.id] ? 1 : draftSplits[m.id] === 0 ? 0 : 1;
        else if (mode === "shares") draftSplits[m.id] = draftSplits[m.id] ? 1 : 1;
        else draftSplits[m.id] = "";
      });
      if (mode === "equal") g.members.forEach((m) => (draftSplits[m.id] = 1));
      if (mode === "shares") g.members.forEach((m) => (draftSplits[m.id] = 1));
    }
    renderSplitEditor();
  }

  function renderSplitEditor() {
    const g = activeGroup();
    const amount = Number($("#fAmount").value) || 0;
    const editor = $("#splitEditor");
    const mode = draftSplitMode;

    const shares = mode === "equal" ? S.computeExpenseShares({ amount, splitMode: "equal", splits: draftSplits }) : null;

    editor.innerHTML = g.members
      .map((m) => {
        const val = draftSplits[m.id];
        const included = mode === "equal" ? !!val : true;
        let control = "";
        if (mode === "equal") {
          const owe = shares[m.id] != null ? money(shares[m.id]) : money(0);
          control = `<span class="split-check" data-toggle="${m.id}">✓</span>
            <span class="sp-share">${val ? owe : "—"}</span>`;
          return `<div class="split-item ${val ? "" : "off"}">
            ${avatarHTML(m, "sm")}
            <span class="sp-name">${esc(m.name)}</span>
            <span class="sp-share">${val ? owe : "excluded"}</span>
            <span class="split-check" data-toggle="${m.id}">✓</span>
          </div>`;
        } else {
          const suffix = mode === "percent" ? "%" : mode === "shares" ? "×" : "";
          const step = mode === "shares" ? "1" : "0.01";
          control = `<input type="number" class="sp-input" data-split="${m.id}" value="${val === "" || val == null ? "" : val}" min="0" step="${step}" placeholder="0" />
            <span class="sp-suffix">${suffix}</span>`;
          // preview owed for percent/shares/exact
          let preview = "";
          if (mode !== "exact") {
            const sh = S.computeExpenseShares({ amount, splitMode: mode, splits: draftSplits });
            if (sh[m.id] != null) preview = `<span class="sp-share">${money(sh[m.id])}</span>`;
          }
          return `<div class="split-item">
            ${avatarHTML(m, "sm")}
            <span class="sp-name">${esc(m.name)}</span>
            ${preview}
            ${control}
          </div>`;
        }
      })
      .join("");

    // Wire controls
    $$("[data-toggle]", editor).forEach((el) =>
      el.addEventListener("click", () => {
        const id = el.dataset.toggle;
        draftSplits[id] = draftSplits[id] ? 0 : 1;
        renderSplitEditor();
        updateSplitStatus();
      })
    );
    $$("[data-split]", editor).forEach((el) => {
      el.addEventListener("input", () => {
        const id = el.dataset.split;
        draftSplits[id] = el.value === "" ? "" : Number(el.value);
        // live preview without full re-render stealing focus: update status + previews lazily
        updateSplitPreviews();
        updateSplitStatus();
      });
    });
    updateSplitStatus();
  }

  function updateSplitPreviews() {
    const g = activeGroup();
    const amount = Number($("#fAmount").value) || 0;
    const mode = draftSplitMode;
    if (mode === "exact" || mode === "equal") return;
    const sh = S.computeExpenseShares({ amount, splitMode: mode, splits: draftSplits });
    $$(".split-item", $("#splitEditor")).forEach((item, i) => {
      const m = g.members[i];
      const span = item.querySelector(".sp-share");
      if (span && sh[m.id] != null) span.textContent = money(sh[m.id]);
    });
  }

  function updateSplitStatus() {
    const amount = Number($("#fAmount").value) || 0;
    const res = S.validateSplit(draftSplitMode, amount, draftSplits);
    const el = $("#splitStatus");
    let msg = res.message;
    // Live "₹X / person" preview for an equal split as checkboxes are toggled.
    if (draftSplitMode === "equal") {
      const count = activeGroup().members.filter((m) => draftSplits[m.id]).length;
      if (count > 0 && amount > 0) {
        msg = `${money(S.round2(amount / count))} / person · split equally between ${count}`;
      }
    }
    el.textContent = msg;
    el.classList.toggle("ok", res.valid);
    el.classList.toggle("bad", !res.valid && draftSplitMode !== "equal");
    $("#saveExpenseBtn").disabled = !res.valid || amount <= 0 || !$("#fDesc").value.trim();
  }

  function saveExpense(e) {
    e.preventDefault();
    const g = activeGroup();
    const amount = S.round2(Number($("#fAmount").value));
    const res = S.validateSplit(draftSplitMode, amount, draftSplits);
    if (!res.valid || amount <= 0) {
      toast("Check the split — it doesn't add up");
      return;
    }

    // Normalize splits to store only relevant members
    const splits = {};
    g.members.forEach((m) => {
      const v = draftSplits[m.id];
      if (draftSplitMode === "equal") {
        if (v) splits[m.id] = 1;
      } else if (v !== "" && v != null && Number(v) > 0) {
        splits[m.id] = Number(v);
      } else if (draftSplitMode === "exact" && Number(v) === 0) {
        // allow explicit 0? skip to keep clean
      }
    });

    const id = $("#expenseId").value;
    const payload = {
      description: $("#fDesc").value.trim(),
      amount,
      payerId: $("#fPayer").value,
      date: $("#fDate").value || todayISO(),
      category: $("#fCategory").value,
      splitMode: draftSplitMode,
      splits,
    };

    if (id) {
      const idx = g.expenses.findIndex((x) => x.id === id);
      g.expenses[idx] = { ...g.expenses[idx], ...payload };
      toast("Expense updated");
    } else {
      g.expenses.push({ id: uid("e"), createdAt: Date.now(), ...payload });
      toast("Expense added");
    }
    // currency switch applies to whole group
    g.currency = $("#fCurrency").value;
    save();
    hideDrawer();
    render();
  }

  function deleteExpense(id) {
    const g = activeGroup();
    confirmDialog("Delete expense?", "This removes the expense and updates everyone's balances.", "Delete", () => {
      g.expenses = g.expenses.filter((e) => e.id !== id);
      save();
      render();
      toast("Expense deleted");
    });
  }

  function recordSettlement(fromId, toId, amount) {
    const g = activeGroup();
    g.settlements.push({ id: uid("s"), fromId, toId, amount: S.round2(amount), date: todayISO(), createdAt: Date.now(), note: "" });
    save();
    render();
    toast(`Recorded ${money(amount)}: ${memberName(fromId)} → ${memberName(toId)}`);
  }
  function deleteSettlement(id) {
    const g = activeGroup();
    g.settlements = g.settlements.filter((s) => s.id !== id);
    save();
    render();
    toast("Settlement removed");
  }

  /* ============================================================================
   * MODALS (members, group, confirm)
   * ========================================================================== */
  function showModal(title, bodyHTML, actions) {
    $("#modalTitle").textContent = title;
    $("#modalBody").innerHTML = bodyHTML;
    const actWrap = $("#modalActions");
    actWrap.innerHTML = "";
    (actions || []).forEach((a) => {
      const b = document.createElement("button");
      b.className = "btn " + (a.class || "btn-ghost");
      b.textContent = a.label;
      b.addEventListener("click", a.onClick);
      actWrap.appendChild(b);
    });
    $("#modalScrim").hidden = false;
  }
  function hideModal() {
    $("#modalScrim").hidden = true;
  }
  function confirmDialog(title, msg, confirmLabel, onConfirm) {
    showModal(title, `<p>${esc(msg)}</p>`, [
      { label: "Cancel", class: "btn-ghost", onClick: hideModal },
      {
        label: confirmLabel,
        class: "btn-primary",
        onClick: () => {
          hideModal();
          onConfirm();
        },
      },
    ]);
  }

  function openMembersModal() {
    const g = activeGroup();
    const rows = g.members
      .map(
        (m) => `<div class="m-edit-row" data-mid="${m.id}">
          ${avatarHTML(m, "sm")}
          <input type="text" class="m-name" value="${esc(m.name)}" maxlength="24" />
          ${m.id === g.youId ? '<span class="you-badge">you</span>' : `<button class="mini-btn set-you" title="Set as you">set as you</button>`}
          <button class="icon-btn m-del" title="Remove" ${g.members.length <= 1 ? "disabled" : ""}><svg viewBox="0 0 24 24" width="16" height="16"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
        </div>`
      )
      .join("");
    const body = `
      <div style="display:flex;flex-direction:column;gap:10px">${rows}</div>
      <div class="m-add-row" style="margin-top:6px">
        <input type="text" id="newMemberName" placeholder="Add a member…" maxlength="24" />
        <button class="btn btn-primary" id="addMemberBtn">Add</button>
      </div>`;
    showModal("Manage members", body, [{ label: "Done", class: "btn-primary", onClick: () => { saveMembers(); hideModal(); } }]);

    const addFn = () => {
      const inp = $("#newMemberName");
      const name = inp.value.trim();
      if (!name) return;
      saveMembers(); // persist any name edits first
      g.members.push(makeMember(name));
      save();
      openMembersModal();
    };
    $("#addMemberBtn").addEventListener("click", addFn);
    $("#newMemberName").addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); addFn(); }
    });
    $$(".m-del", $("#modalBody")).forEach((b) =>
      b.addEventListener("click", () => {
        const id = b.closest(".m-edit-row").dataset.mid;
        removeMember(id);
      })
    );
    $$(".set-you", $("#modalBody")).forEach((b) =>
      b.addEventListener("click", () => {
        const id = b.closest(".m-edit-row").dataset.mid;
        saveMembers();
        g.youId = id;
        save();
        openMembersModal();
      })
    );
  }

  function saveMembers() {
    const g = activeGroup();
    $$(".m-edit-row", $("#modalBody")).forEach((row) => {
      const id = row.dataset.mid;
      const name = row.querySelector(".m-name").value.trim();
      const m = g.members.find((x) => x.id === id);
      if (m && name) m.name = name;
    });
    save();
    render();
  }

  function removeMember(id) {
    const g = activeGroup();
    if (g.members.length <= 1) return;
    const used = g.expenses.some((e) => e.payerId === id || (e.splits && id in e.splits)) || g.settlements.some((s) => s.fromId === id || s.toId === id);
    const doRemove = () => {
      g.members = g.members.filter((m) => m.id !== id);
      if (g.youId === id) g.youId = g.members[0].id;
      // Clean references
      g.expenses.forEach((e) => {
        if (e.splits && id in e.splits) delete e.splits[id];
      });
      g.expenses = g.expenses.filter((e) => memberById(e.payerId) && Object.keys(e.splits).length > 0);
      g.settlements = g.settlements.filter((s) => memberById(s.fromId) && memberById(s.toId));
      save();
      openMembersModal();
    };
    if (used) {
      confirmDialog("Remove member?", `${memberName(id)} appears in expenses or settlements. Removing them also drops expenses that end up with no participants.`, "Remove", doRemove);
    } else {
      doRemove();
    }
  }

  function openGroupModal(editing) {
    const g = editing ? activeGroup() : null;
    const emojiBtns = GROUP_EMOJIS.map((e) => `<button type="button" data-emoji="${e}" class="${g && g.emoji === e ? "sel" : ""}">${e}</button>`).join("");
    let selEmoji = g ? g.emoji : GROUP_EMOJIS[0];
    const curOpts = Object.keys(CURRENCIES).map((k) => `<option value="${k}" ${g && g.currency === k ? "selected" : ""}>${CURRENCIES[k].label}</option>`).join("");
    const body = `
      <label class="field"><span>Group name</span><input type="text" id="grpName" value="${g ? esc(g.name) : ""}" placeholder="Weekend Outing" maxlength="40" /></label>
      <div class="field"><span>Icon</span><div class="emoji-pick" id="emojiPick">${emojiBtns}</div></div>
      <label class="field"><span>Currency</span><select id="grpCurrency">${curOpts}</select></label>`;
    showModal(editing ? "Rename group" : "New group", body, [
      { label: "Cancel", class: "btn-ghost", onClick: hideModal },
      {
        label: editing ? "Save" : "Create",
        class: "btn-primary",
        onClick: () => {
          const name = $("#grpName").value.trim();
          if (!name) { toast("Give the group a name"); return; }
          const currency = $("#grpCurrency").value;
          if (editing) {
            g.name = name;
            g.emoji = selEmoji;
            g.currency = currency;
          } else {
            const ng = makeGroup(name, selEmoji);
            ng.currency = currency;
            state.groups[ng.id] = ng;
            state.activeGroupId = ng.id;
          }
          save();
          hideModal();
          render();
          renderGroupMenu();
          if (!editing) openMembersModal();
        },
      },
    ]);
    $$("#emojiPick button").forEach((b) =>
      b.addEventListener("click", () => {
        selEmoji = b.dataset.emoji;
        $$("#emojiPick button").forEach((x) => x.classList.remove("sel"));
        b.classList.add("sel");
      })
    );
  }

  function deleteGroup() {
    const ids = Object.keys(state.groups);
    if (ids.length <= 1) {
      toast("Keep at least one group");
      return;
    }
    const g = activeGroup();
    confirmDialog("Delete group?", `“${g.name}” and all its expenses will be removed. This can't be undone.`, "Delete", () => {
      delete state.groups[state.activeGroupId];
      state.activeGroupId = Object.keys(state.groups)[0];
      save();
      render();
      renderGroupMenu();
      toast("Group deleted");
    });
  }

  /* ============================================================================
   * IMPORT / EXPORT / SHARE / SUMMARY
   * ========================================================================== */
  function exportJSON() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `split-tracker-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast("Exported JSON");
  }

  function importJSON(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const obj = JSON.parse(reader.result);
        if (!obj.groups || !obj.activeGroupId) throw new Error("bad");
        confirmDialog("Import data?", "This replaces your current groups and expenses with the imported file.", "Import", () => {
          state = obj;
          save();
          render();
          renderGroupMenu();
          toast("Data imported");
        });
      } catch (e) {
        toast("That file isn't a valid Split Tracker export");
      }
    };
    reader.readAsText(file);
  }

  async function copyText(text, okMsg) {
    try {
      await navigator.clipboard.writeText(text);
      toast(okMsg || "Copied");
    } catch (e) {
      // Fallback
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); toast(okMsg || "Copied"); } catch (_) { toast("Copy failed"); }
      document.body.removeChild(ta);
    }
  }

  function shareLink() {
    const payload = { version: 1, activeGroupId: state.activeGroupId, groups: { [state.activeGroupId]: activeGroup() } };
    const url = location.origin + location.pathname + "#data=" + encodeState(payload);
    copyText(url, "Share link copied — opens this group");
  }

  function copySummary() {
    const g = activeGroup();
    const balances = S.computeBalances(g);
    const transfers = S.simplifyDebts(balances);
    let out = `${g.emoji} *${g.name}* — Split Tracker\n`;
    out += `Total spend: ${money(S.totalSpend(g))}\n\n`;
    out += `*Balances*\n`;
    g.members.forEach((m) => {
      const b = balances[m.id] || 0;
      const tag = b > 0.005 ? `is owed ${money(b)}` : b < -0.005 ? `owes ${money(-b)}` : `settled up`;
      out += `• ${m.name}: ${tag}\n`;
    });
    out += `\n*Settle up (${transfers.length})*\n`;
    if (transfers.length === 0) out += `All settled! 🎉\n`;
    transfers.forEach((t) => (out += `• ${memberName(t.fromId)} → ${memberName(t.toId)}: ${money(t.amount)}\n`));
    copyText(out, "Summary copied — paste into WhatsApp");
  }

  function copyCSV() {
    const g = activeGroup();
    const rows = [["Date", "Description", "Category", "Paid by", "Amount", "Split mode", "Participants"]];
    g.expenses
      .slice()
      .sort((a, b) => new Date(a.date) - new Date(b.date))
      .forEach((e) => {
        const parts = Object.keys(e.splits).map((id) => memberName(id)).join("; ");
        rows.push([e.date, e.description, e.category, memberName(e.payerId), e.amount, e.splitMode, parts]);
      });
    g.settlements.forEach((s) => rows.push([s.date, `Settlement: ${memberName(s.fromId)} → ${memberName(s.toId)}`, "Settlement", memberName(s.fromId), s.amount, "settlement", memberName(s.toId)]));
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    copyText(csv, "CSV copied to clipboard");
  }

  /* ============================================================================
   * TOAST + DRAWER helpers
   * ========================================================================== */
  let toastTimer;
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.hidden = false;
    requestAnimationFrame(() => t.classList.add("show"));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      t.classList.remove("show");
      setTimeout(() => (t.hidden = true), 250);
    }, 2600);
  }

  function showDrawer() {
    $("#scrim").hidden = false;
    $("#expenseDrawer").hidden = false;
  }
  function hideDrawer() {
    $("#scrim").hidden = true;
    $("#expenseDrawer").hidden = true;
  }

  /* ============================================================================
   * THEME
   * ========================================================================== */
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    try { localStorage.setItem("split-tracker:theme", theme); } catch (e) {}
    $("#themeToggle").setAttribute("aria-pressed", theme === "light");
  }
  function initTheme() {
    let theme = "dark";
    try {
      theme = localStorage.getItem("split-tracker:theme") || "dark";
    } catch (e) {}
    applyTheme(theme);
  }

  /* ============================================================================
   * EVENT WIRING
   * ========================================================================== */
  function closeAllMenus() {
    $("#groupMenu").hidden = true;
    $("#moreMenu").hidden = true;
    $("#groupSwitcher").setAttribute("aria-expanded", "false");
  }

  function wire() {
    // Add expense
    $("#addExpenseBtn").addEventListener("click", () => openExpenseDrawer());
    $("#heroAddBtn").addEventListener("click", () => openExpenseDrawer());
    $("#fab").addEventListener("click", () => openExpenseDrawer());
    $("#heroSettleBtn").addEventListener("click", () => {
      document.querySelector(".col-left .panel").scrollIntoView({ behavior: "smooth", block: "start" });
    });

    // Drawer controls
    $("#drawerClose").addEventListener("click", hideDrawer);
    $("#cancelExpenseBtn").addEventListener("click", hideDrawer);
    $("#scrim").addEventListener("click", hideDrawer);
    $("#expenseForm").addEventListener("submit", saveExpense);
    $("#deleteExpenseBtn").addEventListener("click", () => {
      const id = $("#expenseId").value;
      hideDrawer();
      if (id) deleteExpense(id);
    });
    $("#fAmount").addEventListener("input", () => { updateSplitPreviews(); updateSplitStatus(); if (draftSplitMode === "equal") renderSplitEditor(); });
    $("#fDesc").addEventListener("input", updateSplitStatus);
    $("#fCurrency").addEventListener("change", () => { activeGroup().currency = $("#fCurrency").value; renderSplitEditor(); });
    $$("#splitModes button").forEach((b) => b.addEventListener("click", () => setSplitMode(b.dataset.mode, false)));

    // Group switcher
    $("#groupSwitcher").addEventListener("click", (e) => {
      e.stopPropagation();
      const menu = $("#groupMenu");
      const willOpen = menu.hidden;
      closeAllMenus();
      if (willOpen) {
        renderGroupMenu();
        menu.hidden = false;
        $("#groupSwitcher").setAttribute("aria-expanded", "true");
      }
    });
    $("#groupMenu").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-group]");
      if (!btn) return;
      const gid = btn.dataset.group;
      closeAllMenus();
      if (gid === "__new__") { openGroupModal(false); return; }
      state.activeGroupId = gid;
      searchTerm = ""; filterCat = ""; $("#searchInput").value = ""; $("#filterCategory").value = "";
      save();
      render();
    });

    // More menu
    $("#menuBtn").addEventListener("click", (e) => {
      e.stopPropagation();
      const menu = $("#moreMenu");
      const willOpen = menu.hidden;
      closeAllMenus();
      menu.hidden = !willOpen;
    });
    $("#moreMenu").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-action]");
      if (!btn) return;
      const act = btn.dataset.action;
      closeAllMenus();
      handleMenuAction(act);
    });

    document.addEventListener("click", closeAllMenus);

    // Theme
    $("#themeToggle").addEventListener("click", () => {
      const cur = document.documentElement.getAttribute("data-theme");
      applyTheme(cur === "dark" ? "light" : "dark");
    });

    // Members link
    $("#manageMembersLink").addEventListener("click", openMembersModal);

    // Modal close
    $("#modalClose").addEventListener("click", hideModal);
    $("#modalScrim").addEventListener("click", (e) => { if (e.target === $("#modalScrim")) hideModal(); });

    // Activity delegation
    $("#settleList").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-settle]");
      if (!btn) return;
      const [from, to, amt] = btn.dataset.settle.split("|");
      recordSettlement(from, to, Number(amt));
    });
    $("#activityList").addEventListener("click", (e) => {
      const edit = e.target.closest("[data-edit]");
      const del = e.target.closest("[data-del]");
      const dels = e.target.closest("[data-delsettle]");
      if (edit) openExpenseDrawer(edit.dataset.edit);
      else if (del) deleteExpense(del.dataset.del);
      else if (dels) deleteSettlement(dels.dataset.delsettle);
    });

    // Search / filter
    $("#searchInput").addEventListener("input", (e) => { searchTerm = e.target.value; renderActivity(activeGroup()); });
    $("#filterCategory").addEventListener("change", (e) => { filterCat = e.target.value; renderActivity(activeGroup()); });

    // Import file
    $("#importFile").addEventListener("change", (e) => {
      if (e.target.files[0]) importJSON(e.target.files[0]);
      e.target.value = "";
    });

    // Keyboard
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (!$("#expenseDrawer").hidden) hideDrawer();
        else if (!$("#modalScrim").hidden) hideModal();
        else closeAllMenus();
      }
      if (e.key === "n" && !e.metaKey && !e.ctrlKey && document.activeElement.tagName !== "INPUT" && document.activeElement.tagName !== "SELECT" && document.activeElement.tagName !== "TEXTAREA") {
        if ($("#expenseDrawer").hidden && $("#modalScrim").hidden) { e.preventDefault(); openExpenseDrawer(); }
      }
    });
  }

  function handleMenuAction(act) {
    switch (act) {
      case "members": openMembersModal(); break;
      case "new-group": openGroupModal(false); break;
      case "rename-group": openGroupModal(true); break;
      case "sample": loadSample(); break;
      case "share": shareLink(); break;
      case "summary": copySummary(); break;
      case "csv": copyCSV(); break;
      case "export": exportJSON(); break;
      case "import": $("#importFile").click(); break;
      case "delete-group": deleteGroup(); break;
      case "reset": resetAll(); break;
    }
  }

  function loadSample() {
    confirmDialog("Load sample trip?", "This adds a demo “Goa Trip” group with members and expenses so you can explore the app. Your existing groups stay.", "Load sample", () => {
      const sample = sampleState();
      Object.values(sample.groups).forEach((g) => {
        // avoid name clash noise; just add
        state.groups[g.id] = g;
        state.activeGroupId = sample.activeGroupId;
      });
      save();
      render();
      renderGroupMenu();
      toast("Sample trip loaded ✨");
    });
  }

  function resetAll() {
    confirmDialog("Reset everything?", "This deletes ALL groups, members and expenses from this browser. Export first if you want a backup.", "Reset all", () => {
      state = { version: 1, activeGroupId: null, groups: {} };
      const g = makeGroup("My Group", "👥");
      state.groups[g.id] = g;
      state.activeGroupId = g.id;
      save();
      render();
      renderGroupMenu();
      toast("Everything reset");
    });
  }

  /* ============================================================================
   * INIT
   * ========================================================================== */
  function init() {
    initTheme();

    const shared = tryLoadFromHash();
    if (shared) {
      state = shared;
    } else {
      state = load();
    }

    if (!state || !state.groups || Object.keys(state.groups).length === 0) {
      state = sampleState(); // first run → friendly demo
    }
    if (!state.activeGroupId || !state.groups[state.activeGroupId]) {
      state.activeGroupId = Object.keys(state.groups)[0];
    }
    // Backfill youId for older/imported data
    Object.values(state.groups).forEach((g) => {
      if (!g.youId || !g.members.find((m) => m.id === g.youId)) g.youId = (g.members[0] || {}).id;
      if (!g.currency) g.currency = "INR";
      g.settlements = g.settlements || [];
    });

    save();
    wire();
    render();
    renderGroupMenu();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
