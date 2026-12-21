{
const C = window.Core;
const KEY = 'suasReady.v1';
const $ = (id) => document.getElementById(id);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cls = (s) => 's-' + String(s).replace(/\s+/g, '-');
const chip = (s, label) => `<span class="chip ${cls(s)}">${esc(label || s)}</span>`;
const today = () => C.todayStr();
const fmt = (d) => {
  if (!d) return '—';
  const [y, m, dd] = d.split('-');
  return `${+dd} ${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+m - 1]} ${y.slice(2)}`;
};
const COLORS = { CURRENT: 'var(--ok)', 'DUE SOON': 'var(--soon)', OVERDUE: 'var(--over)', LAPSED: 'var(--lap)', 'NOT STARTED': 'var(--na)' };
const LABEL = { CURRENT: 'Current', 'DUE SOON': 'Due soon', OVERDUE: 'Overdue', LAPSED: 'Lapsed', 'NOT STARTED': 'Not started', 'NOT REQUIRED': 'Not certified' };

let state;
let ui = { tab: 'dash', opId: null, q: '', sec: '', st: '', logOp: '', logType: 'Simulator', logPlat: '', logDate: '', logEval: '', logCounts: 'yes' };

function load() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { raw = null; }
  state = raw ? C.migrate(raw) : C.sampleState(today());
  try { const u = JSON.parse(localStorage.getItem(KEY + '.ui') || 'null'); if (u) ui = Object.assign(ui, u, { opId: null, logDate: '' }); } catch (e) {}
}
function save() {
  state.lastEdit = new Date().toISOString();
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { toast('Could not save on this device. Export a backup now.'); }
}
// Keep one safety copy before anything replaces or erases the data, so it can be undone.
function snapshot(label) {
  try { localStorage.setItem(KEY + '.prev', JSON.stringify({ label, at: today(), state })); } catch (e) {}
}
function prevCopy() { try { return JSON.parse(localStorage.getItem(KEY + '.prev') || 'null'); } catch (e) { return null; } }
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function saveUi() { try { localStorage.setItem(KEY + '.ui', JSON.stringify(ui)); } catch (e) {} }

function toast(msg) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}

function sheet(html, onReady) {
  const s = document.createElement('div'); s.className = 'sheet';
  s.innerHTML = `<div role="dialog" aria-modal="true">${html}</div>`;
  s.addEventListener('click', (e) => { if (e.target === s || e.target.closest('[data-close]')) s.remove(); });
  document.body.appendChild(s);
  onReady && onReady(s, () => s.remove());
  const f = s.querySelector('input,select,button'); f && f.focus({ preventScroll: true });
}
function confirmSheet(text, yes, onYes) {
  sheet(`<h3 style="margin-top:0">${esc(text)}</h3><div class="btns"><button class="btn" id="cfYes">${esc(yes)}</button><button class="btn ghost" data-close>Cancel</button></div>`,
    (s, close) => s.querySelector('#cfYes').onclick = () => { close(); onYes(); });
}

function opts(list, cur) { return list.map((v) => `<option${v === cur ? ' selected' : ''}>${esc(v)}</option>`).join(''); }
function rows() { return C.evaluate(state, today()); }
function opLabel(o) { return `${o.rank ? o.rank + ' ' : ''}${o.roster}${o.nick ? ' (' + o.nick + ')' : ''}`; }

/* ---------- Readiness dashboard ---------- */
function viewDash() {
  const rs = rows(), s = C.summarize(rs, state.settings), st = state.settings;
  const certified = rs.filter((r) => r.certified.length);
  const pct = s.certifiedOps ? Math.round((s.flyable / s.certifiedOps) * 100) : 0;
  const order = ['CURRENT', 'DUE SOON', 'OVERDUE', 'LAPSED', 'NOT STARTED'];
  const counts = order.map((k) => [k, certified.filter((r) => r.status === k).length]);
  const tot = certified.length || 1;
  const acts = C.actionList(rs, 30);
  const lastLog = state.log.reduce((m, e) => (e.date > m && e.date <= today() ? e.date : m), '');
  const backupAge = state.lastBackup ? C.dayNum(today()) - C.dayNum(state.lastBackup) : null;
  const needBackup = !state.sample && state.operators.length && (!state.lastBackup || (backupAge >= 7 && (state.lastEdit || '').slice(0, 10) > state.lastBackup));
  return `
  ${!standalone() && isIOS() ? `<p class="note noprint">On iPhone, add this app to your Home Screen (Share, then Add to Home Screen). Safari can erase data saved by a website that hasn't been opened in 7 days; the Home Screen app keeps it.</p>` : ''}
  ${needBackup ? `<p class="note noprint">${state.lastBackup ? `Last backup was ${backupAge} days ago and data has changed since.` : 'No backup saved yet.'} This phone holds the only copy. <button class="link" id="goBackup">Save a backup</button></p>` : ''}
  ${state.sample ? `<p class="note">You're looking at sample data (roster numbers D-101 to D-128, made-up name codes). Clear it under Rules &amp; data when you're ready to enter your own.</p>` : ''}
  <h2>${s.flyable} of ${s.certifiedOps} certified operators are current</h2>
  <p class="small mute" style="margin:-6px 0 12px">Proficiency currency only. It doesn't check aircraft, batteries, airspace or the commander's approval to fly.</p>
  <div class="hero">
    <div class="panel">
      <div class="big">${pct}%<span> current</span></div>
      <div class="bar">${counts.map(([k, n]) => n ? `<i style="width:${(n / tot) * 100}%;background:${COLORS[k]}" title="${LABEL[k]}"></i>` : '').join('')}</div>
      <div class="legend">${counts.map(([k, n]) => `<span><i class="dot" style="background:${COLORS[k]}"></i>${LABEL[k]} <b>${n}</b></span>`).join('')}</div>
      <p class="small mute" style="margin:10px 0 0">Current means every certified platform is inside ${st.simDays} days sim and ${st.liveDays} days live. Due soon still counts as current.</p>
    </div>
    <div class="panel">
      <h3 style="margin-top:0">Needs action in the next 30 days</h3>
      ${acts.length ? `<div class="list">${acts.slice(0, 8).map(({ row, plat }) => `
        <button class="item" data-op="${row.op.id}">
          <div class="who"><b>${esc(opLabel(row.op))}</b><div>${esc(plat.platform)} · ${plat.status === 'LAPSED' ? 'no qualifying event in ' + plat.daysAny + ' days' : esc(plat.nextKind) + ' due ' + fmt(plat.next)}</div></div>
          ${chip(plat.status, LABEL[plat.status])}</button>`).join('')}</div>
        ${acts.length > 8 ? `<button class="back" id="moreActs">See all ${acts.length} in the roster</button>` : ''}` : `<p class="empty">Nothing due in the next 30 days.</p>`}
    </div>
  </div>
  <div class="tiles">
    ${[['Operators', s.total], ['BUQ qualified', s.buq], ['ILT licensed', s.ilt], ['Mission licensed', s.mission, s.missionLapsed ? `${s.missionLapsed} more lapsed (180-day rule)` : ''], ['Unit gunnery complete', s.gunnery]]
      .map(([k, v, sub]) => `<div class="tile"><b>${v}</b><span>${k}</span>${sub ? `<span class="sub">${sub}</span>` : ''}</div>`).join('')}
  </div>
  <h3>By section</h3>
  <div class="panel scroll" style="padding:4px 10px"><table><thead><tr><th>Section</th><th class="n">Ops</th><th class="n">BUQ</th><th class="n">ILT</th><th class="n">Msn</th><th class="n">Cur</th><th class="n">Gun</th></tr></thead><tbody>
    ${s.sections.map((x) => `<tr><td data-l="Section"><b>${esc(x.name)}</b></td><td class="n" data-l="Operators">${x.total}</td><td class="n" data-l="BUQ">${x.buq}</td><td class="n" data-l="ILT">${x.ilt}</td><td class="n" data-l="Mission">${x.mission}</td><td class="n" data-l="Current">${x.current}</td><td class="n" data-l="Gunnery">${x.gunnery}</td></tr>`).join('')}
  </tbody></table></div>
  <h3>By platform</h3>
  <div class="panel">${s.platforms.map((p) => `
    <div style="margin:6px 0 12px"><div style="display:flex;justify-content:space-between"><b>${esc(p.platform)}</b><span class="mute small">${p.current} of ${p.certified} certified are current</span></div>
    <div class="meter"><i style="width:${p.certified ? (p.current / p.certified) * 100 : 0}%;background:var(--ok)"></i></div></div>`).join('')}
  </div>
  <p class="small mute">Rules in use: sim every ${st.simDays} days, live every ${st.liveDays} days, mission cert lapses at ${st.lapseDays} days with no qualifying event, warning ${st.dueSoonDays} days out. As of ${fmt(today())}. Latest flight logged: ${lastLog ? fmt(lastLog) : 'none'}. Last backup: ${state.lastBackup ? fmt(state.lastBackup) : 'none'}.</p>
  <div class="btns noprint"><button class="btn ghost" id="printDash">Print this page</button></div>`;
}

/* ---------- Roster ---------- */
function viewRoster() {
  const st = state.settings;
  let rs = rows();
  const q = ui.q.trim().toLowerCase();
  if (q) rs = rs.filter((r) => (r.op.roster + ' ' + (r.op.nick || '') + ' ' + r.op.rank + ' ' + r.op.notes).toLowerCase().includes(q));
  if (ui.sec) rs = rs.filter((r) => (r.op.section || 'Unassigned') === ui.sec);
  if (ui.st) rs = rs.filter((r) => r.status === ui.st);
  const rank = (r) => C.STATUS_ORDER.indexOf(r.status);
  rs.sort((a, b) => rank(a) - rank(b) || a.op.roster.localeCompare(b.op.roster, undefined, { numeric: true }));
  return `
  <h2>Roster</h2>
  <div class="filters">
    <input id="q" type="search" placeholder="Search # or code" value="${esc(ui.q)}" aria-label="Search roster number or name code">
    <select id="fSec" aria-label="Section"><option value="">All sections</option>${opts(st.sections.concat('Unassigned'), ui.sec)}</select>
    <select id="fSt" aria-label="Status"><option value="">All statuses</option>${C.STATUS_ORDER.filter((x) => x !== 'NOT REQUIRED').map((x) => `<option value="${x}"${x === ui.st ? ' selected' : ''}>${LABEL[x]}</option>`).join('')}</select>
  </div>
  <div class="panel" style="padding:4px 12px">
    ${rs.length ? `<div class="list">${rs.map((r) => {
      const nxt = r.plats.filter((p) => p.next).sort((a, b) => a.daysToNext - b.daysToNext)[0];
      return `<button class="item" data-op="${r.op.id}">
        <div class="who"><b>${esc(opLabel(r.op))}</b><div>${esc(r.op.section || 'Unassigned')} · ${r.certified.length ? esc(r.certified.join(', ')) : 'No platform certs'}</div></div>
        <div class="tag">${chip(r.status, LABEL[r.status])}${nxt ? `<div>${nxt.daysToNext < 0 ? Math.abs(nxt.daysToNext) + 'd over' : nxt.daysToNext + 'd left'}</div>` : ''}</div></button>`;
    }).join('')}</div>` : `<p class="empty">No operators match.</p>`}
  </div>
  <div class="btns"><button class="btn" id="addOp">Add operator</button></div>`;
}

/* ---------- Operator detail ---------- */
function viewOp() {
  const r = rows().find((x) => x.op.id === ui.opId);
  if (!r) { ui.opId = null; return viewRoster(); }
  const o = r.op, st = state.settings;
  const evs = state.log.filter((e) => e.opId === o.id).sort((a, b) => (a.date < b.date ? 1 : -1));
  const quals = [['BUQ', o.buq, ''], ['ILT', o.ilt, o.iltDate], ['Mission cert', o.mission, o.missionDate], ['CID test', o.cid ? o.cid + '%' : '—', '']];
  const misLapsed = o.mission === 'Licensed' && !r.missionActive;
  return `
  <button class="back" id="backRoster">‹ Roster</button>
  <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><h2 style="margin:0;flex:1">${esc(opLabel(o))}</h2>${chip(r.status, r.status === 'LAPSED' ? 'Lapsed: loss of mission cert' : LABEL[r.status])}</div>
  <p class="mute" style="margin:4px 0 12px">${esc(o.section || 'Unassigned')}${o.notes ? ' · ' + esc(o.notes) : ''}</p>
  <div class="panel">
    <div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">Qualifications</h3><button class="btn ghost" id="editOp">Edit</button></div>
    <table><tbody>${quals.map(([k, v, d]) => `<tr><td>${k}</td><td>${/—|%/.test(v) ? esc(v) : k === 'Mission cert' && misLapsed ? chip('LAPSED', 'Licensed, lapsed by 180-day rule') : chip(v)}</td><td class="n mute">${d ? fmt(d) : ''}</td></tr>`).join('')}</tbody></table>
  </div>
  <div class="panel"><h3 style="margin:0">Platform currency</h3>
  ${r.plats.map((p) => {
    const cert = o.certs[p.platform] || { status: 'Not Certified', date: '' };
    const meter = (days, lim) => `<div class="meter"><i style="width:${Math.min(100, (days / lim) * 100)}%;background:${days > lim ? 'var(--lap)' : days >= lim - st.dueSoonDays ? 'var(--soon)' : 'var(--ok)'}"></i></div>`;
    return `<div class="plat"><div class="top"><b>${esc(p.platform)}</b>${chip(p.status, LABEL[p.status])}</div>
      <div class="grid2"><div><label for="cs${esc(p.platform)}">Cert status</label><select data-cert="${esc(p.platform)}" id="cs${esc(p.platform)}">${opts(C.LISTS.cert, cert.status)}</select></div>
      <div><label for="cd${esc(p.platform)}">Cert date</label><input type="date" data-certdate="${esc(p.platform)}" id="cd${esc(p.platform)}" value="${esc(cert.date)}"></div></div>
      ${p.simDue ? `<div class="clock">
        <div><span>Sim · last ${fmt(p.lastSim)}</span><b>Due ${fmt(p.simDue)}</b><span>${p.daysSim} of ${st.simDays} days</span>${meter(p.daysSim, st.simDays)}</div>
        <div><span>Live · last ${fmt(p.lastLive)}</span><b>Due ${fmt(p.liveDue)}</b><span>${p.daysLive} of ${st.liveDays} days</span>${meter(p.daysLive, st.liveDays)}</div></div>` : ''}
    </div>`;
  }).join('')}</div>
  <div class="panel"><h3 style="margin:0 0 8px">Unit gunnery tables I–VI ${chip(r.gunnery.status)}</h3>
    <div class="gun">${o.gunnery.map((g, i) => `<button data-gun="${i}" class="${cls(g.status)}">Table ${['I','II','III','IV','V','VI'][i]}<small>${esc(g.status)}</small><small>${g.date ? fmt(g.date) : ''}</small></button>`).join('')}</div>
    <p class="small mute" style="margin:8px 0 0">${r.gunnery.done} of ${r.gunnery.required} required tables complete. Tap a table to update it. These are the unit's tables from the tracker, not a published Army sUAS gunnery standard.</p>
  </div>
  <div class="panel"><div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">Flight log</h3><button class="btn" id="logThis">Log event</button></div>
    ${evs.length ? `<div class="list">${evs.map((e) => `<div class="item" style="cursor:default"><div class="who"><b>${fmt(e.date)} · ${esc(e.platform)} ${esc(e.type)}</b><div>${e.minutes ? esc(e.minutes) + ' min · ' : ''}${esc(e.evaluator || 'No evaluator')}${e.notes ? ' · ' + esc(e.notes) : ''}</div></div><span class="chip ${e.counts ? 's-CURRENT' : 's-NOT-REQUIRED'}">${e.counts ? 'Counts' : 'Does not count'}</span></div>`).join('')}</div>` : `<p class="empty">No events logged yet.</p>`}
  </div>
  <div class="btns"><button class="btn ghost" id="delOp">Remove operator</button></div>`;
}

function editOpSheet(o) {
  const isNew = !o;
  o = o || C.blankOperator(0, '');
  const st = state.settings;
  sheet(`<form id="opForm"><h3 style="margin-top:0">${isNew ? 'Add operator' : 'Edit ' + esc(opLabel(o))}</h3>
    <p class="small mute" style="margin:0">Use the roster number plus the first 3 letters of the last name. Don't enter full names, SSNs or DoD IDs.</p>
    <div class="grid2"><div><label for="fRoster">Roster #</label><input id="fRoster" required value="${esc(o.roster)}" autocomplete="off"></div>
    <div><label for="fNick">Name code (first 3 of last name)</label><input id="fNick" value="${esc(o.nick)}" autocomplete="off" autocapitalize="characters" maxlength="3" pattern="[A-Za-z]{3}" title="3 letters" style="text-transform:uppercase"></div></div>
    <div class="grid2">
    <div><label for="fRank">Rank</label><select id="fRank"><option value=""></option>${opts(o.rank && !C.LISTS.ranks.includes(o.rank) ? [o.rank].concat(C.LISTS.ranks) : C.LISTS.ranks, o.rank)}</select></div>
    <div><label for="fSection">Section</label><select id="fSection"><option value="">Unassigned</option>${opts(st.sections, o.section)}</select></div></div>
    <div class="grid2"><div><label for="fBuq">BUQ</label><select id="fBuq">${opts(C.LISTS.buq, o.buq)}</select></div><div><label for="fCid">CID test %</label><input id="fCid" inputmode="numeric" value="${esc(o.cid)}"></div></div>
    <div class="grid2"><div><label for="fIlt">ILT</label><select id="fIlt">${opts(C.LISTS.lic, o.ilt)}</select></div><div><label for="fIltDate">ILT date</label><input id="fIltDate" type="date" value="${esc(o.iltDate)}"></div></div>
    <div class="grid2"><div><label for="fMis">Mission cert</label><select id="fMis">${opts(C.LISTS.lic, o.mission)}</select></div><div><label for="fMisDate">Mission cert date</label><input id="fMisDate" type="date" value="${esc(o.missionDate)}"></div></div>
    <label for="fNotes">Notes</label><textarea id="fNotes">${esc(o.notes)}</textarea>
    <div class="btns"><button class="btn" type="submit">Save</button><button class="btn ghost" type="button" data-close>Cancel</button></div></form>`,
  (s, close) => s.querySelector('#opForm').onsubmit = (e) => {
    e.preventDefault();
    const roster = s.querySelector('#fRoster').value.trim();
    if (state.operators.some((x) => x.id !== o.id && x.roster.toLowerCase() === roster.toLowerCase())) { toast('That roster # is already in use.'); return; }
    if (isNew) { o.id = state.nextId++; state.operators.push(o); }
    Object.assign(o, { roster, nick: s.querySelector('#fNick').value.trim().toUpperCase().slice(0, 3), rank: s.querySelector('#fRank').value, section: s.querySelector('#fSection').value, buq: s.querySelector('#fBuq').value,
      cid: s.querySelector('#fCid').value.trim(), ilt: s.querySelector('#fIlt').value, iltDate: s.querySelector('#fIltDate').value,
      mission: s.querySelector('#fMis').value, missionDate: s.querySelector('#fMisDate').value, notes: s.querySelector('#fNotes').value.trim() });
    save(); close(); ui.tab = 'roster'; ui.opId = o.id; render(); toast('Saved');
  });
}

function gunSheet(o, i) {
  const g = o.gunnery[i];
  sheet(`<form id="gForm"><h3 style="margin-top:0">${esc(opLabel(o))} · Gunnery Table ${['I','II','III','IV','V','VI'][i]}</h3>
    <label for="gS">Status</label><select id="gS">${opts(C.LISTS.gun, g.status)}</select>
    <label for="gD">Date</label><input id="gD" type="date" value="${esc(g.date || today())}">
    <div class="btns"><button class="btn" type="submit">Save</button><button class="btn ghost" type="button" data-close>Cancel</button></div></form>`,
  (s, close) => s.querySelector('#gForm').onsubmit = (e) => {
    e.preventDefault();
    g.status = s.querySelector('#gS').value;
    g.date = /Not Started|Not Required/.test(g.status) ? '' : s.querySelector('#gD').value;
    save(); close(); render();
  });
}

/* ---------- Log flight ---------- */
function viewLog() {
  const st = state.settings;
  const ops = state.operators.slice().sort((a, b) => a.roster.localeCompare(b.roster, undefined, { numeric: true }));
  const recent = state.log.slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id)).slice(0, 25);
  const byId = new Map(state.operators.map((o) => [o.id, o]));
  const sel = byId.get(+ui.logOp);
  const certP = sel ? st.platforms.filter((p) => sel.certs[p] && sel.certs[p].status === 'Certified') : [];
  const plat = st.platforms.includes(ui.logPlat) ? ui.logPlat : certP[0] || st.platforms[0];
  const evals = state.operators.filter((o) => o.ilt === 'Licensed').map(opLabel).sort();
  return `
  <h2>Log a flight</h2>
  <form class="panel" id="logForm">
    <label for="lOp">Operator</label>
    <select id="lOp" required><option value="">Choose operator</option>${ops.map((o) => `<option value="${o.id}"${String(o.id) === String(ui.logOp) ? ' selected' : ''}>${esc(opLabel(o))}</option>`).join('')}</select>
    <div class="grid2"><div><label for="lPlat">Platform</label><select id="lPlat">${opts(st.platforms, plat)}</select></div>
    <div><label for="lDate">Date</label><input id="lDate" type="date" required value="${esc(ui.logDate || today())}" max="${today()}"></div></div>
    <label>Event type</label>
    <div class="seg" role="group" aria-label="Event type">${C.LISTS.eventType.map((t) => `<button type="button" data-type="${t}" aria-pressed="${ui.logType === t}">${t}</button>`).join('')}</div>
    <div class="grid2"><div><label for="lMin">Duration (min)</label><input id="lMin" type="number" inputmode="numeric" min="0" step="5"></div>
    <div><label for="lEval">Evaluator / trainer</label><input id="lEval" placeholder="e.g. ILT D-104" autocomplete="off" list="evalList" value="${esc(ui.logEval)}"><datalist id="evalList">${evals.map((x) => `<option value="${esc(x)}">`).join('')}</datalist></div></div>
    <label for="lCounts">Counts for proficiency?</label>
    <select id="lCounts"><option value="yes"${ui.logCounts === 'yes' ? ' selected' : ''}>Yes, resets the currency clock</option><option value="no"${ui.logCounts === 'no' ? ' selected' : ''}>No, practice only</option></select>
    <label for="lNotes">Mission / event notes</label><input id="lNotes" autocomplete="off">
    ${sel && !certP.includes(plat) ? `<p class="small" style="color:var(--lap)">${esc(opLabel(sel))} isn't certified on ${esc(plat)}${certP.length ? ` (certified: ${esc(certP.join(', '))})` : ''}. The event is saved but won't change currency until a ${esc(plat)} cert is entered.</p>` : ''}
    <div class="btns"><button class="btn" type="submit">Save event</button></div>
    <p class="small mute" style="margin:6px 0 0">After saving, the date, platform, type and evaluator stay filled in so you can log the next operator from the same range day.</p>
  </form>
  <h3>Recent events</h3>
  <div class="panel" style="padding:4px 12px">${recent.length ? `<div class="list">${recent.map((e) => {
    const o = byId.get(e.opId);
    return `<div class="item" style="cursor:default"><div class="who"><b>${esc(o ? opLabel(o) : 'Removed')} · ${esc(e.platform)} ${esc(e.type)}</b><div>${fmt(e.date)}${e.evaluator ? ' · ' + esc(e.evaluator) : ''}${e.counts ? '' : ' · does not count'}</div></div><button class="btn ghost" data-dellog="${e.id}" aria-label="Delete event">Delete</button></div>`;
  }).join('')}</div>` : `<p class="empty">No events yet.</p>`}</div>`;
}

/* ---------- Rules & data ---------- */
function viewRules() {
  const st = state.settings;
  return `
  <h2>Rules &amp; data</h2>
  <form class="panel" id="rulesForm">
    <h3 style="margin-top:0">Currency rules</h3>
    <p class="small mute" style="margin:0">Defaults match the D Co tracker. Only events marked "counts for proficiency" reset the clocks. Each certified platform has its own clock.</p>
    <div class="grid2">
      <div><label for="rSim">Simulator every (days)</label><input id="rSim" type="number" min="1" value="${st.simDays}"></div>
      <div><label for="rLive">Live flight every (days)</label><input id="rLive" type="number" min="1" value="${st.liveDays}"></div>
      <div><label for="rLapse">Mission cert lapses after (days)</label><input id="rLapse" type="number" min="1" value="${st.lapseDays}"></div>
      <div><label for="rDue">Due-soon warning (days)</label><input id="rDue" type="number" min="0" value="${st.dueSoonDays}"></div>
    </div>
    <p class="small mute">TC 3-04.62 (2013) reportedly sets 30- and 150-day flight requirements, which differ from these unit rules. Confirm which your commander wants and set them here.</p>
    <label for="rUnit">Unit</label><input id="rUnit" value="${esc(st.unit)}">
    <label for="rSecs">Sections (one per line)</label><textarea id="rSecs" rows="5">${esc(st.sections.join('\n'))}</textarea>
    <label for="rPlats">Platforms (one per line)</label><textarea id="rPlats" rows="3">${esc(st.platforms.join('\n'))}</textarea>
    <div class="btns"><button class="btn" type="submit">Save rules</button><button class="btn ghost" type="button" id="resetRules">Use D Co defaults</button></div>
  </form>
  <div class="panel">
    <h3 style="margin-top:0">Backup and sharing</h3>
    <p class="small mute" style="margin:0">Data is stored only on this phone. Nothing is sent anywhere. Save a backup after each training event, and restore it on another phone to hand the tracker over.${state.lastBackup ? ` Last backup: ${fmt(state.lastBackup)}.` : ' No backup saved yet.'}</p>
    <p class="small mute">Backups and CSVs show unit readiness. Handle and send them the way your unit's OPSEC officer directs, not over open chat or personal email.</p>
    <div class="btns"><button class="btn dark" id="exJson">Save backup file</button><button class="btn ghost" id="imJson">Restore backup</button></div>
    <div class="btns"><button class="btn ghost" id="exCsv">Export status CSV</button><button class="btn ghost" id="exLog">Export flight log CSV</button></div>
    <input type="file" id="fileIn" accept=".json,.csv,.xlsx,application/json,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden>
  </div>
  <div class="panel">
    <h3 style="margin-top:0">Import the D Co tracker</h3>
    <p class="small mute" style="margin:0">Choose the tracker spreadsheet (.xlsx). Brings in every operator with their BUQ, ILT, mission cert, platform certs, gunnery tables and proficiency log. Full names stay in the spreadsheet: the app keeps only rank, a roster number (D-101 and up) and the first 3 letters of the last name, and swaps any roster names in notes for those codes. Importing again updates the same people and skips log entries already here. Filled-in spreadsheet cells overwrite what's in the app; blank cells don't.</p>
    <div class="btns"><button class="btn" id="imTracker">Choose tracker .xlsx</button></div>
  </div>
  <div class="panel">
    <h3 style="margin-top:0">Import roster</h3>
    <p class="small mute" style="margin:0">A CSV with columns Roster #, Rank, Section, Name code (first 3 letters of last name). Existing roster numbers are updated, new ones added. Don't include full names.</p>
    <div class="btns"><button class="btn ghost" id="imRoster">Choose roster CSV</button></div>
  </div>
  <div class="panel">
    <h3 style="margin-top:0">Start fresh</h3>
    ${(() => { const p = prevCopy(); return p ? `<p class="small mute" style="margin:0">A safety copy from before the last ${esc(p.label)} (${fmt(p.at)}) is kept on this phone.</p><div class="btns"><button class="btn ghost" id="undoLast">Undo last ${esc(p.label)}</button></div>` : ''; })()}
    <div class="btns"><button class="btn" id="clearAll">${state.sample ? 'Clear sample data' : 'Erase all data'}</button><button class="btn ghost" id="loadSample">Load sample data</button></div>
  </div>
  <p class="small mute">This app is a tracking aid. Official training and qualification records stay in the unit's system of record. References: AR 95-23, TC 3-04.62, unit SOP (see the Pubs tab).</p>`;
}

function download(name, text, type) {
  try {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  } catch (e) {
    navigator.clipboard?.writeText(text).then(() => toast('Copied to clipboard instead'), () => toast('Export failed'));
  }
}
let fileMode = 'backup';

async function importTrackerFile(file) {
  if (typeof DecompressionStream === 'undefined') return toast('This browser is too old to read .xlsx files. Update iOS/Chrome and try again.');
  let sheets;
  try { sheets = await Xlsx.readXlsx(new Uint8Array(await file.arrayBuffer())); } catch (err) { return toast('Could not read that file. Choose the tracker .xlsx.'); }
  const preview = C.migrate(JSON.parse(JSON.stringify(state)));
  let r;
  try { r = C.importTracker(preview, sheets); } catch (err) { return toast(err.message); }
  const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
  const lines = [`${n(r.added, 'new operator', 'new operators')}, ${r.updated} updated`,
    `${n(r.events, 'proficiency log entry', 'proficiency log entries')}${r.duplicates ? ` (${r.duplicates} already here, skipped)` : ''}`,
    `${n(r.gunnery, 'operator', 'operators')} with gunnery progress`];
  if (r.future) lines.push(`${n(r.future, 'log entry is', 'log entries are')} dated in the future and won't count until that date. Check the spreadsheet for typos`);
  if (r.unmatched) lines.push(`${n(r.unmatched, 'log row', 'log rows')} skipped: name not on the Operator Tracker sheet`);
  const msg = (state.sample ? 'This replaces the sample data. ' : '') + 'Import from the tracker? ' + lines.join('. ') + '.';
  confirmSheet(msg, 'Import', () => { snapshot('import'); state = preview; save(); go('roster'); toast(`Imported ${r.added + r.updated} operators`); });
}

/* ---------- Render & events ---------- */
function render() {
  $('unitName').textContent = state.settings.unit;
  const v = $('view');
  v.innerHTML = ui.tab === 'dash' ? viewDash() : ui.tab === 'roster' ? (ui.opId ? viewOp() : viewRoster()) : ui.tab === 'log' ? viewLog() : ui.tab === 'refs' && window.viewRefs ? window.viewRefs(esc) : viewRules();
  document.querySelectorAll('nav.tabs button').forEach((b) => b.setAttribute('aria-current', b.dataset.tab === ui.tab ? 'page' : 'false'));
  saveUi();
}
function go(tab, opId) { ui.tab = tab; ui.opId = opId || null; render(); scrollTo(0, 0); }

document.querySelector('nav.tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) go(b.dataset.tab); });

const view = $('view');
view.addEventListener('click', (e) => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.op) return go('roster', +t.dataset.op);
  if (t.id === 'printDash') return window.print();
  if (t.id === 'goBackup') return go('rules');
  if (t.id === 'undoLast') { const p = prevCopy(); if (!p) return; return confirmSheet(`Put back the data from before the last ${p.label}? What's on the phone now will be lost.`, 'Undo', () => { state = C.migrate(p.state); localStorage.removeItem(KEY + '.prev'); save(); go('dash'); toast('Restored the safety copy'); }); }
  if (t.id === 'moreActs') { ui.st = ''; return go('roster'); }
  if (t.id === 'backRoster') return go('roster');
  if (t.id === 'addOp') return editOpSheet(null);
  const op = state.operators.find((o) => o.id === ui.opId);
  if (t.id === 'editOp') return editOpSheet(op);
  if (t.dataset.gun) return gunSheet(op, +t.dataset.gun);
  if (t.id === 'logThis') { ui.logOp = String(op.id); return go('log'); }
  if (t.id === 'delOp') return confirmSheet(`Remove ${opLabel(op)} and their ${state.log.filter((x) => x.opId === op.id).length} log entries?`, 'Remove', () => {
    state.operators = state.operators.filter((o) => o.id !== op.id); state.log = state.log.filter((x) => x.opId !== op.id); save(); go('roster'); toast('Removed');
  });
  if (t.dataset.type) { ui.logType = t.dataset.type; view.querySelectorAll('[data-type]').forEach((b) => b.setAttribute('aria-pressed', b === t)); return; }
  if (t.dataset.dellog) return confirmSheet('Delete this log entry?', 'Delete', () => { state.log = state.log.filter((x) => x.id !== +t.dataset.dellog); save(); render(); });
  if (t.id === 'resetRules') { Object.assign(state.settings, { simDays: 60, liveDays: 90, lapseDays: 180, dueSoonDays: 14 }); save(); render(); return toast('D Co defaults restored'); }
  if (t.id === 'exJson') { state.lastBackup = today(); save(); render(); }
  if (t.id === 'exJson') return download(`suas-ready-backup-${today()}.json`, JSON.stringify(state, null, 1), 'application/json');
  if (t.id === 'exCsv') return download(`suas-status-${today()}.csv`, C.statusCsv(rows(), state.settings), 'text/csv');
  if (t.id === 'exLog') return download(`suas-flight-log-${today()}.csv`, C.logCsv(state), 'text/csv');
  if (t.id === 'imJson' || t.id === 'imRoster' || t.id === 'imTracker') {
    fileMode = { imJson: 'backup', imRoster: 'roster', imTracker: 'tracker' }[t.id]; $('fileIn').value = ''; return $('fileIn').click();
  }
  if (t.id === 'clearAll') return confirmSheet(state.sample ? 'Clear the sample data and start with an empty roster?' : 'Erase every operator and log entry on this phone? Save a backup first if you need one.', 'Erase', () => {
    snapshot(state.sample ? 'clear' : 'erase'); state = C.migrate({ settings: state.settings }); save(); go('roster'); toast('Cleared');
  });
  if (t.id === 'loadSample') return confirmSheet('Replace everything on this phone with sample data?', 'Load sample', () => { snapshot('sample load'); state = C.sampleState(today()); save(); go('dash'); });
});

view.addEventListener('input', (e) => {
  if (e.target.id === 'q') { ui.q = e.target.value; const pos = e.target.selectionStart; render(); const q = $('q'); q.focus(); q.setSelectionRange(pos, pos); }
});
view.addEventListener('change', (e) => {
  const t = e.target;
  if (t.id === 'fSec') { ui.sec = t.value; return render(); }
  if (t.id === 'fSt') { ui.st = t.value; return render(); }
  if (t.id === 'lOp') { ui.logOp = t.value; return render(); }
  if (t.id === 'lPlat') { ui.logPlat = t.value; return render(); }
  if (t.id === 'lDate') { ui.logDate = t.value; return; }
  if (t.id === 'lCounts') { ui.logCounts = t.value; return; }
  const op = state.operators.find((o) => o.id === ui.opId);
  if (t.dataset.cert || t.dataset.certdate) {
    const p = t.dataset.cert || t.dataset.certdate;
    const c = op.certs[p] = op.certs[p] || { status: 'Not Certified', date: '' };
    if (t.dataset.cert) { c.status = t.value; if (c.status === 'Certified' && !c.date) c.date = today(); } else c.date = t.value;
    save(); render(); return;
  }
  if (t.id === 'fileIn' && t.files[0] && fileMode === 'tracker') return importTrackerFile(t.files[0]);
  if (t.id === 'fileIn' && t.files[0]) {
    t.files[0].text().then((text) => {
      if (fileMode === 'roster') { const r = C.importRoster(state, text); state.sample = false; save(); go('roster'); toast(`${r.added} added, ${r.updated} updated`); return; }
      let data; try { data = JSON.parse(text); } catch (err) { return toast('That file is not a sUAS Ready backup'); }
      if (!data || !Array.isArray(data.operators)) return toast('That file is not a sUAS Ready backup');
      confirmSheet(`Replace this phone's data with the backup (${data.operators.length} operators, ${(data.log || []).length} log entries)?`, 'Restore', () => { snapshot('restore'); state = C.migrate(data); save(); go('dash'); toast('Backup restored'); });
    });
  }
});
view.addEventListener('submit', (e) => {
  e.preventDefault();
  if (e.target.id === 'logForm') {
    const opId = +$('lOp').value; if (!opId) return toast('Choose an operator');
    state.log.push({ id: state.nextId++, opId, platform: $('lPlat').value, date: $('lDate').value, type: ui.logType,
      minutes: $('lMin').value ? +$('lMin').value : '', evaluator: $('lEval').value.trim(), counts: $('lCounts').value === 'yes', notes: $('lNotes').value.trim() });
    save();
    const o = state.operators.find((x) => x.id === opId);
    const p = C.platformCurrency(o, $('lPlat').value, state.log, state.settings, today());
    // Keep the range-day details for the next operator; clear only the operator and per-flight fields.
    Object.assign(ui, { logOp: '', logPlat: $('lPlat').value, logDate: $('lDate').value, logEval: $('lEval').value.trim(), logCounts: $('lCounts').value });
    render(); toast(`Saved. ${opLabel(o)} ${p.platform}: ${LABEL[p.status]}${p.next ? ', next due ' + fmt(p.next) : ''}`);
  }
  if (e.target.id === 'rulesForm') {
    const n = (id, min) => Math.max(min, parseInt($(id).value, 10) || 0);
    const lines = (id) => $(id).value.split('\n').map((x) => x.trim()).filter(Boolean);
    const plats = lines('rPlats'), secs = lines('rSecs');
    if (!plats.length) return toast('Add at least one platform');
    Object.assign(state.settings, { simDays: n('rSim', 1), liveDays: n('rLive', 1), lapseDays: n('rLapse', 1), dueSoonDays: n('rDue', 0),
      unit: $('rUnit').value.trim(), platforms: plats, sections: secs });
    save(); render(); toast('Rules saved. Currency recalculated.');
  }
});

load(); render();
// Recalculate when the app comes back to the foreground on a new day.
let lastDay = today();
document.addEventListener('visibilitychange', () => { if (!document.hidden && today() !== lastDay) { lastDay = today(); render(); } });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}
