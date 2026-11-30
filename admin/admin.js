// These two values are public by design. The lock on the tables is what protects the data.
const SUPABASE_URL = "https://fmyxdqeugbljspkschyz.supabase.co";
const SUPABASE_KEY = "sb_publishable_XC9hkoeaUyQ-e5R5yPWhxQ_2Ltonyz7";

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// ---------- page elements ----------
const loginView = document.getElementById("loginView");
const appView = document.getElementById("appView");
const loginForm = document.getElementById("loginForm");
const loginError = document.getElementById("loginError");
const userEmail = document.getElementById("userEmail");

const memberForm = document.getElementById("memberForm");
const memberError = document.getElementById("memberError");
const memberRows = document.getElementById("memberRows");

const eventForm = document.getElementById("eventForm");
const eventError = document.getElementById("eventError");
const eventIncome = document.getElementById("eventIncome");
const eventMemberRows = document.getElementById("eventMemberRows");
const eventUsed = document.getElementById("eventUsed");
const eventRemaining = document.getElementById("eventRemaining");
const eventSave = document.getElementById("eventSave");
const eventRows = document.getElementById("eventRows");
const eventsError = document.getElementById("eventsError");

const entryRows = document.getElementById("entryRows");
const entriesError = document.getElementById("entriesError");
const resetError = document.getElementById("resetError");

const loanForm = document.getElementById("loanForm");
const loanError = document.getElementById("loanError");
const loanMember = document.getElementById("loanMember");

// What the page currently knows. Reloaded from the database after every change.
const state = {
  members: [],   // active members
  owed: {},      // member id -> loan still owed
  eventRows: [], // the rows of the "Add event" table
  entries: [],   // plain copy of the "All entries" table, used for the CSV download
};

// ---------- small helpers ----------
function money(n) { return Number(n).toLocaleString("en-PK"); }

function today() {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); // use the local date, not UTC
  return d.toISOString().slice(0, 10);
}

function showError(element, message) {
  element.textContent = message;
  element.hidden = false;
}

function cell(text) {
  const td = document.createElement("td");
  td.textContent = text;
  return td;
}

function textButton(label, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "link-btn";
  button.textContent = label;
  button.addEventListener("click", onClick);
  return button;
}

// ---------- sign in and out ----------
async function showCorrectView() {
  const { data } = await db.auth.getSession();
  const session = data.session;
  loginView.hidden = !!session;
  appView.hidden = !session;
  if (session) {
    userEmail.textContent = session.user.email;
    eventForm.elements["date"].value = eventForm.elements["date"].value || today();
    loanForm.elements["date"].value = loanForm.elements["date"].value || today();
    refresh();
  }
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginError.hidden = true;
  const form = new FormData(loginForm);
  const { error } = await db.auth.signInWithPassword({
    email: form.get("email"),
    password: form.get("password"),
  });
  if (error) {
    showError(loginError, "Could not sign in. Check your email and password.");
    return;
  }
  loginForm.reset();
  showCorrectView();
});

document.getElementById("logoutBtn").addEventListener("click", async () => {
  await db.auth.signOut();
  showCorrectView();
});

// ---------- loading everything ----------
async function refresh() {
  await loadMembers();
  await loadEvents();
  await loadEntries();
}

// Loan balance per member = all loans taken minus all repayments.
async function fetchOwed() {
  const { data, error } = await db
    .from("ledger").select("member_id, kind, amount").in("kind", ["loan", "repayment"]);
  if (error) return null;
  const owed = {};
  for (const move of data) {
    const sign = move.kind === "loan" ? 1 : -1;
    owed[move.member_id] = (owed[move.member_id] || 0) + sign * Number(move.amount);
  }
  return owed;
}

// ---------- members ----------
async function loadMembers() {
  memberError.hidden = true;

  const { data: members, error } = await db
    .from("members").select("*").eq("active", true).order("created_at");
  if (error) { showError(memberError, "Could not load members: " + error.message); return; }

  const owed = await fetchOwed();
  if (owed === null) { showError(memberError, "Could not load loans."); return; }

  state.members = members;
  state.owed = owed;

  memberRows.replaceChildren();

  if (members.length === 0) {
    const tr = document.createElement("tr");
    const td = cell("No members yet. Add the first one above.");
    td.colSpan = 4;
    tr.append(td);
    memberRows.append(tr);
  }

  for (const member of members) {
    const tr = document.createElement("tr");
    const actions = document.createElement("td");
    const box = document.createElement("div");
    box.className = "row-actions";
    box.append(
      textButton("Change amount", () => changeAmount(member)),
      textButton("Remove", () => removeMember(member))
    );
    actions.append(box);
    tr.append(cell(member.name), cell(money(member.default_share)), cell(money(owed[member.id] || 0)), actions);
    memberRows.append(tr);
  }

  renderLoanMembers();
  renderEventMemberRows();
}

memberForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  memberError.hidden = true;
  const form = new FormData(memberForm);
  const { error } = await db.from("members").insert({
    name: form.get("name").trim(),
    default_share: Number(form.get("share")),
  });
  if (error) { showError(memberError, "Could not add member: " + error.message); return; }
  memberForm.reset();
  refresh();
});

async function changeAmount(member) {
  const value = prompt("New default amount for " + member.name, member.default_share);
  if (value === null) return;
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) { alert("Enter a number, 0 or more."); return; }
  const { error } = await db.from("members").update({ default_share: amount }).eq("id", member.id);
  if (error) { alert("Could not save: " + error.message); return; }
  refresh();
}

async function removeMember(member) {
  if (!confirm("Remove " + member.name + " from the list? Their past records are kept.")) return;
  const { error } = await db.from("members").update({ active: false }).eq("id", member.id);
  if (error) { alert("Could not remove: " + error.message); return; }
  refresh();
}

// ---------- add event ----------
function renderEventMemberRows() {
  eventMemberRows.replaceChildren();
  state.eventRows = [];

  if (state.members.length === 0) {
    const tr = document.createElement("tr");
    const td = cell("Add members first (see Members, below).");
    td.colSpan = 5;
    tr.append(td);
    eventMemberRows.append(tr);
    updateEventTotals();
    return;
  }

  for (const member of state.members) {
    const input = document.createElement("input");
    input.type = "number";
    input.min = "0";
    input.step = "1";
    input.className = "amount-input";
    input.value = member.default_share;   // starts at the member's default, can be changed
    input.setAttribute("aria-label", "Amount for " + member.name);
    input.addEventListener("input", updateEventTotals);

    const amountCell = document.createElement("td");
    amountCell.append(input);
    const deductCell = cell("0");
    const cashCell = cell("0");

    const tr = document.createElement("tr");
    tr.append(cell(member.name), amountCell, cell(money(Math.max(state.owed[member.id] || 0, 0))), deductCell, cashCell);
    eventMemberRows.append(tr);
    state.eventRows.push({ member, input, deductCell, cashCell });
  }
  updateEventTotals();
}

// The loan deducted is the smaller of: the amount, and what the member still owes.
function deduction(amount, owed) {
  return Math.min(amount, Math.max(owed, 0));
}

function updateEventTotals() {
  let used = 0;
  for (const row of state.eventRows) {
    const amount = Math.max(0, Number(row.input.value) || 0);
    const deducted = deduction(amount, state.owed[row.member.id] || 0);
    row.deductCell.textContent = money(deducted);
    row.cashCell.textContent = money(amount - deducted);
    used += amount;
  }
  const remaining = (Number(eventIncome.value) || 0) - used;
  eventUsed.textContent = money(used);
  eventRemaining.textContent = money(remaining);
  eventRemaining.classList.toggle("negative", remaining < 0);
}

eventIncome.addEventListener("input", updateEventTotals);

eventForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  eventError.hidden = true;

  const form = new FormData(eventForm);
  const income = Number(form.get("income"));
  const date = form.get("date");
  const title = form.get("title").trim();

  const payouts = state.eventRows
    .map((row) => ({ member: row.member, amount: Math.max(0, Number(row.input.value) || 0) }))
    .filter((p) => p.amount > 0);

  if (payouts.length === 0) { showError(eventError, "Enter an amount for at least one member."); return; }

  const used = payouts.reduce((sum, p) => sum + p.amount, 0);
  if (used > income) {
    showError(eventError, "The amounts add up to " + money(used) + ", which is more than the budget of " + money(income) + ".");
    return;
  }

  eventSave.disabled = true;

  // Use fresh loan balances, in case something changed since the page loaded.
  const owed = await fetchOwed();
  if (owed === null) { showError(eventError, "Could not check loans. Try again."); eventSave.disabled = false; return; }

  const entries = [];
  for (const p of payouts) {
    entries.push({ member_id: p.member.id, kind: "share", amount: p.amount, entry_date: date });
    const deducted = deduction(p.amount, owed[p.member.id] || 0);
    if (deducted > 0) {
      entries.push({ member_id: p.member.id, kind: "repayment", amount: deducted, entry_date: date, note: "Loan deducted from event" });
    }
  }

  const { data: saved, error } = await db
    .from("events").insert({ event_date: date, title: title || null, income }).select().single();
  if (error) { showError(eventError, "Could not save the event: " + error.message); eventSave.disabled = false; return; }

  const { error: ledgerError } = await db
    .from("ledger").insert(entries.map((entry) => ({ ...entry, event_id: saved.id })));
  if (ledgerError) {
    await db.from("events").delete().eq("id", saved.id); // undo, so nothing is half-saved
    showError(eventError, "Could not save the payouts: " + ledgerError.message);
    eventSave.disabled = false;
    return;
  }

  eventForm.elements["title"].value = "";
  eventForm.elements["income"].value = "";
  eventSave.disabled = false;
  refresh();
});

// ---------- events table and totals ----------
async function loadEvents() {
  eventsError.hidden = true;

  const { data: events, error } = await db
    .from("events").select("*")
    .order("event_date", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) { showError(eventsError, "Could not load events: " + error.message); return; }

  const { data: rows, error: rowsError } = await db
    .from("ledger").select("event_id, kind, amount").not("event_id", "is", null);
  if (rowsError) { showError(eventsError, "Could not load payouts: " + rowsError.message); return; }

  const byEvent = {};
  for (const row of rows) {
    const t = byEvent[row.event_id] || (byEvent[row.event_id] = { used: 0, recovered: 0 });
    if (row.kind === "share") t.used += Number(row.amount);
    if (row.kind === "repayment") t.recovered += Number(row.amount);
  }

  eventRows.replaceChildren();
  let totalBudget = 0;
  let totalUsed = 0;

  if (events.length === 0) {
    const tr = document.createElement("tr");
    const td = cell("No events yet.");
    td.colSpan = 8;
    tr.append(td);
    eventRows.append(tr);
  }

  for (const ev of events) {
    const t = byEvent[ev.id] || { used: 0, recovered: 0 };
    const budget = Number(ev.income);
    const remaining = budget - t.used;
    totalBudget += budget;
    totalUsed += t.used;

    const remainingCell = cell(money(remaining));
    if (remaining < 0) remainingCell.classList.add("negative");

    const actions = document.createElement("td");
    const box = document.createElement("div");
    box.className = "row-actions";
    box.append(textButton("Delete", () => deleteEvent(ev)));
    actions.append(box);

    const tr = document.createElement("tr");
    tr.append(
      cell(ev.event_date), cell(ev.title || "-"), cell(money(budget)), cell(money(t.used)),
      cell(money(t.recovered)), cell(money(t.used - t.recovered)), remainingCell, actions
    );
    eventRows.append(tr);
  }

  const loansOwed = Object.values(state.owed).reduce((sum, v) => sum + Math.max(v, 0), 0);
  document.getElementById("sumBudget").textContent = money(totalBudget);
  document.getElementById("sumUsed").textContent = money(totalUsed);
  document.getElementById("sumLeft").textContent = money(totalBudget - totalUsed);
  document.getElementById("sumLoans").textContent = money(loansOwed);
}

async function deleteEvent(ev) {
  const label = ev.title ? ev.title + " (" + ev.event_date + ")" : ev.event_date;
  if (!confirm("Delete " + label + "? Its payouts are removed, and any loan that was deducted at this event becomes owed again.")) return;
  const { error } = await db.from("events").delete().eq("id", ev.id);
  if (error) { alert("Could not delete: " + error.message); return; }
  refresh();
}

// ---------- loans ----------
function renderLoanMembers() {
  loanMember.replaceChildren();
  const first = document.createElement("option");
  first.value = "";
  first.textContent = "Choose member";
  loanMember.append(first);
  for (const member of state.members) {
    const option = document.createElement("option");
    option.value = member.id;
    option.textContent = member.name;
    loanMember.append(option);
  }
}

loanForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loanError.hidden = true;
  const form = new FormData(loanForm);
  const { error } = await db.from("ledger").insert({
    member_id: form.get("member"),
    kind: "loan",
    amount: Number(form.get("amount")),
    entry_date: form.get("date"),
    note: form.get("note").trim() || null,
  });
  if (error) { showError(loanError, "Could not save the loan: " + error.message); return; }
  loanForm.elements["amount"].value = "";
  loanForm.elements["note"].value = "";
  refresh();
});


// ---------- all entries ----------
async function loadEntries() {
  entriesError.hidden = true;

  const { data: members, error: membersError } = await db.from("members").select("id, name");
  const { data: events, error: eventsLoadError } = await db.from("events").select("id, title, event_date");
  const { data: entries, error } = await db
    .from("ledger").select("*")
    .order("entry_date", { ascending: false })
    .order("created_at", { ascending: false });
  if (membersError || eventsLoadError || error) {
    showError(entriesError, "Could not load entries: " + ((membersError || eventsLoadError || error).message));
    return;
  }

  const names = Object.fromEntries(members.map((m) => [m.id, m.name]));
  const eventLabels = Object.fromEntries(events.map((e) => [e.id, e.title || e.event_date]));
  const typeLabels = { share: "Amount", loan: "Loan", repayment: "Loan deducted" };

  state.entries = [];
  entryRows.replaceChildren();

  if (entries.length === 0) {
    const tr = document.createElement("tr");
    const td = cell("No entries yet.");
    td.colSpan = 7;
    tr.append(td);
    entryRows.append(tr);
  }

  for (const entry of entries) {
    const plain = {
      date: entry.entry_date,
      member: names[entry.member_id] || "Unknown",
      type: typeLabels[entry.kind] || entry.kind,
      event: entry.event_id ? (eventLabels[entry.event_id] || "") : "",
      amount: Number(entry.amount),
      note: entry.note || "",
    };
    state.entries.push(plain);

    const actions = document.createElement("td");
    const box = document.createElement("div");
    box.className = "row-actions";
    if (entry.kind === "loan") {
      // Loans are typed in by hand, so they can be edited or deleted here.
      box.append(textButton("Edit", () => editLoan(entry, plain.member)), textButton("Delete", () => deleteLoan(entry, plain.member)));
    } else {
      const hint = document.createElement("span");
      hint.className = "muted";
      hint.textContent = "Part of an event";
      box.append(hint);
    }
    actions.append(box);

    const tr = document.createElement("tr");
    tr.append(cell(plain.date), cell(plain.member), cell(plain.type), cell(plain.event || "-"),
      cell(money(plain.amount)), cell(plain.note || "-"), actions);
    entryRows.append(tr);
  }
}

async function editLoan(entry, memberName) {
  const value = prompt("New loan amount for " + memberName, entry.amount);
  if (value === null) return;
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) { alert("Enter a number above 0."); return; }
  const left = (state.owed[entry.member_id] || 0) - Number(entry.amount) + amount;
  if (left < 0) { alert("Part of this loan was already repaid from an event, so it cannot go that low. Delete that event first."); return; }
  const { error } = await db.from("ledger").update({ amount }).eq("id", entry.id);
  if (error) { alert("Could not save: " + error.message); return; }
  refresh();
}

async function deleteLoan(entry, memberName) {
  if ((state.owed[entry.member_id] || 0) - Number(entry.amount) < 0) {
    alert("Part of this loan was already repaid from an event. Delete that event first, then delete the loan.");
    return;
  }
  if (!confirm("Delete this loan of " + money(entry.amount) + " for " + memberName + "?")) return;
  const { error } = await db.from("ledger").delete().eq("id", entry.id);
  if (error) { alert("Could not delete: " + error.message); return; }
  refresh();
}

// ---------- CSV backup ----------
function csvCell(value) {
  let text = String(value);
  if (/^[=+\-@]/.test(text)) text = "'" + text;   // stops spreadsheets running text as a formula
  return /[",\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

document.getElementById("exportBtn").addEventListener("click", () => {
  const rows = [["Date", "Member", "Type", "Event", "Amount", "Note"]];
  for (const e of state.entries) rows.push([e.date, e.member, e.type, e.event, e.amount, e.note]);
  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\n");
  const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "ledger-" + today() + ".csv";
  link.click();
  URL.revokeObjectURL(link.href);
});

// ---------- reset ----------
document.getElementById("resetBtn").addEventListener("click", async () => {
  resetError.hidden = true;
  const typed = prompt("This deletes ALL members, events and entries and cannot be undone.\nType RESET to confirm.");
  if (typed !== "RESET") return;
  const nothing = "00000000-0000-0000-0000-000000000000";
  for (const table of ["ledger", "events", "members"]) {
    const { error } = await db.from(table).delete().neq("id", nothing);
    if (error) { showError(resetError, "Could not reset " + table + ": " + error.message); return; }
  }
  refresh();
});

showCorrectView();
