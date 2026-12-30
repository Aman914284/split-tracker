/* ============================================================================
 * splitter.js — Pure expense-splitting engine (no DOM, no storage).
 * Exposes window.Splitter. Safe to unit-test in isolation.
 * ========================================================================== */
(function () {
  "use strict";

  /** Round to 2 decimals, avoiding binary float drift. */
  function round2(n) {
    return Math.round((n + Number.EPSILON) * 100) / 100;
  }

  /** Convert a rupees/dollars amount to integer "cents" (smallest unit). */
  function toCents(n) {
    return Math.round((Number(n) || 0) * 100);
  }
  function fromCents(c) {
    return c / 100;
  }

  /**
   * Distribute an integer total (in cents) across weights so the parts sum
   * EXACTLY to the total. Leftover smallest units go to the largest remainders
   * first (deterministic, Hamilton / largest-remainder method).
   * @param {number} totalCents
   * @param {number[]} weights  non-negative numbers
   * @returns {number[]} integer cents, same length as weights, summing to totalCents
   */
  function distribute(totalCents, weights) {
    const n = weights.length;
    if (n === 0) return [];
    const weightSum = weights.reduce((a, b) => a + b, 0);
    if (weightSum <= 0) {
      // Nothing to weight by: spread as evenly as possible.
      const base = Math.floor(totalCents / n);
      const out = new Array(n).fill(base);
      let rem = totalCents - base * n;
      for (let i = 0; rem > 0; i = (i + 1) % n, rem--) out[i] += 1;
      return out;
    }
    const exact = weights.map((w) => (totalCents * w) / weightSum);
    const floors = exact.map((x) => Math.floor(x));
    let allocated = floors.reduce((a, b) => a + b, 0);
    let leftover = totalCents - allocated; // >= 0
    // Order indices by largest fractional remainder, ties by index for stability.
    const order = exact
      .map((x, i) => ({ i, frac: x - Math.floor(x) }))
      .sort((a, b) => b.frac - a.frac || a.i - b.i);
    const out = floors.slice();
    for (let k = 0; k < leftover; k++) out[order[k % n].i] += 1;
    return out;
  }

  /**
   * Compute how much each participating member OWES for a single expense.
   * @param {object} expense  { amount, splitMode, splits:{memberId:value} }
   *   - equal:   splits[id] truthy => participant
   *   - exact:   splits[id] = currency amount
   *   - percent: splits[id] = percent (0..100)
   *   - shares:  splits[id] = integer share weight
   * @returns {Object<string, number>} memberId -> owed amount (sums to expense.amount)
   */
  function computeExpenseShares(expense) {
    const amountCents = toCents(expense.amount);
    const splits = expense.splits || {};
    const ids = Object.keys(splits).filter((id) => {
      const v = splits[id];
      if (expense.splitMode === "equal") return !!v;
      return Number(v) > 0 || (expense.splitMode === "exact" && Number(v) >= 0);
    });
    // Fallback: if nobody selected, nobody owes.
    if (ids.length === 0) return {};

    let centsArr;
    switch (expense.splitMode) {
      case "exact": {
        // Use the exact cents as given; if they don't sum to total, reconcile
        // the rounding drift onto the largest entries.
        const raw = ids.map((id) => toCents(splits[id]));
        const sum = raw.reduce((a, b) => a + b, 0);
        centsArr = raw.slice();
        let drift = amountCents - sum;
        if (drift !== 0) {
          const order = ids
            .map((_, i) => i)
            .sort((a, b) => raw[b] - raw[a]);
          const step = drift > 0 ? 1 : -1;
          for (let k = 0; k < Math.abs(drift); k++) {
            centsArr[order[k % order.length]] += step;
          }
        }
        break;
      }
      case "percent": {
        const weights = ids.map((id) => Number(splits[id]) || 0);
        centsArr = distribute(amountCents, weights);
        break;
      }
      case "shares": {
        const weights = ids.map((id) => Number(splits[id]) || 0);
        centsArr = distribute(amountCents, weights);
        break;
      }
      case "equal":
      default: {
        const weights = ids.map(() => 1);
        centsArr = distribute(amountCents, weights);
        break;
      }
    }

    const out = {};
    ids.forEach((id, i) => {
      out[id] = fromCents(centsArr[i]);
    });
    return out;
  }

  /**
   * Net balance per member across all expenses + settlements.
   * Positive => member is OWED money (creditor). Negative => member OWES.
   * @param {object} group { members:[{id}], expenses:[], settlements:[] }
   * @returns {Object<string, number>} memberId -> net balance
   */
  function computeBalances(group) {
    const net = {};
    (group.members || []).forEach((m) => (net[m.id] = 0));

    (group.expenses || []).forEach((exp) => {
      const payer = exp.payerId;
      if (payer in net) net[payer] = round2(net[payer] + Number(exp.amount || 0));
      const shares = computeExpenseShares(exp);
      Object.keys(shares).forEach((id) => {
        if (id in net) net[id] = round2(net[id] - shares[id]);
      });
    });

    (group.settlements || []).forEach((s) => {
      // `from` pays `to`: from's debt shrinks (balance up), to is owed less (balance down).
      if (s.fromId in net) net[s.fromId] = round2(net[s.fromId] + Number(s.amount || 0));
      if (s.toId in net) net[s.toId] = round2(net[s.toId] - Number(s.amount || 0));
    });

    // Clean -0 and sub-cent dust.
    Object.keys(net).forEach((id) => {
      net[id] = round2(net[id]);
      if (Object.is(net[id], -0)) net[id] = 0;
    });
    return net;
  }

  /**
   * Minimum-cash-flow debt simplification.
   * @param {Object<string, number>} balances memberId -> net balance
   * @returns {Array<{fromId:string, toId:string, amount:number}>}
   */
  function simplifyDebts(balances) {
    // Work in integer cents to avoid drift.
    const creditors = [];
    const debtors = [];
    Object.keys(balances).forEach((id) => {
      const c = toCents(balances[id]);
      if (c > 0) creditors.push({ id, amt: c });
      else if (c < 0) debtors.push({ id, amt: -c });
    });
    // Deterministic order: largest first.
    creditors.sort((a, b) => b.amt - a.amt || (a.id < b.id ? -1 : 1));
    debtors.sort((a, b) => b.amt - a.amt || (a.id < b.id ? -1 : 1));

    const transfers = [];
    let ci = 0;
    let di = 0;
    while (ci < creditors.length && di < debtors.length) {
      const cr = creditors[ci];
      const db = debtors[di];
      const pay = Math.min(cr.amt, db.amt);
      if (pay > 0) {
        transfers.push({ fromId: db.id, toId: cr.id, amount: fromCents(pay) });
      }
      cr.amt -= pay;
      db.amt -= pay;
      if (cr.amt === 0) ci++;
      if (db.amt === 0) di++;
    }
    return transfers;
  }

  /** Total spend (sum of expense amounts) for a group. */
  function totalSpend(group) {
    return round2((group.expenses || []).reduce((a, e) => a + Number(e.amount || 0), 0));
  }

  /** Spend per category for the donut chart. */
  function categoryTotals(group) {
    const out = {};
    (group.expenses || []).forEach((e) => {
      const c = e.category || "Other";
      out[c] = round2((out[c] || 0) + Number(e.amount || 0));
    });
    return out;
  }

  /**
   * Validation helper for the split editor.
   * @returns {{valid:boolean, message:string, remaining:number}}
   */
  function validateSplit(mode, amount, splits) {
    const ids = Object.keys(splits).filter((id) => {
      const v = splits[id];
      if (mode === "equal") return !!v;
      return v !== "" && v !== null && v !== undefined && !Number.isNaN(Number(v));
    });
    if (ids.length === 0) {
      return { valid: false, message: "Select at least one member", remaining: 0 };
    }
    if (mode === "equal") {
      return { valid: true, message: `Split equally between ${ids.length}`, remaining: 0 };
    }
    if (mode === "exact") {
      const sum = ids.reduce((a, id) => a + (Number(splits[id]) || 0), 0);
      const remaining = round2(Number(amount || 0) - sum);
      return {
        valid: Math.abs(remaining) < 0.005,
        message:
          remaining === 0
            ? "Amounts add up"
            : remaining > 0
            ? `${round2(remaining)} left to assign`
            : `${round2(-remaining)} over`,
        remaining,
      };
    }
    if (mode === "percent") {
      const sum = ids.reduce((a, id) => a + (Number(splits[id]) || 0), 0);
      const remaining = round2(100 - sum);
      return {
        valid: Math.abs(remaining) < 0.005,
        message:
          remaining === 0 ? "100% assigned" : remaining > 0 ? `${remaining}% left` : `${-remaining}% over`,
        remaining,
      };
    }
    if (mode === "shares") {
      const sum = ids.reduce((a, id) => a + (Number(splits[id]) || 0), 0);
      return {
        valid: sum > 0,
        message: sum > 0 ? `${sum} share${sum === 1 ? "" : "s"} total` : "Add some shares",
        remaining: 0,
      };
    }
    return { valid: false, message: "", remaining: 0 };
  }

  window.Splitter = {
    round2,
    distribute,
    computeExpenseShares,
    computeBalances,
    simplifyDebts,
    totalSpend,
    categoryTotals,
    validateSplit,
  };
})();
