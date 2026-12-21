// sUAS Ready: data model and currency engine. No DOM here, so it can be tested in Node.
(function (root) {
  const STATUS_ORDER = ['LAPSED', 'OVERDUE', 'DUE SOON', 'CURRENT', 'NOT STARTED', 'NOT REQUIRED'];

  const DEFAULT_SETTINGS = {
    unit: 'D Co (MPC) 3/278th CR',
    simDays: 60,
    liveDays: 90,
    lapseDays: 180,
    dueSoonDays: 14,
    platforms: ['RQ-28C', 'RQ-28B', 'C100'],
    sections: ['Assault PLT', 'Scout PLT', 'Mortar PLT', 'EW PLT', 'Maintenance/HQ PLT'],
  };

  const LISTS = {
    buq: ['Not Started', 'In Progress', 'Recycled', 'Qualified', 'Not Required'],
    lic: ['Not Started', 'In Progress', 'Recycled', 'Licensed', 'Not Required'],
    cert: ['Not Certified', 'In Training', 'Certified'],
    gun: ['Not Started', 'In Progress', 'Recycle', 'Complete', 'Not Required'],
    eventType: ['Simulator', 'Live Flight'],
    ranks: ['PV1', 'PV2', 'PFC', 'SPC', 'CPL', 'SGT', 'SSG', 'SFC', 'MSG', '1SG', 'SGM', 'CSM', 'WO1', 'CW2', 'CW3', 'CW4', 'CW5', '2LT', '1LT', 'CPT', 'MAJ'],
  };

  // Dates are stored as local calendar days, 'YYYY-MM-DD'.
  function dayNum(s) {
    if (!s) return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return null;
    return Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000);
  }
  function fromDayNum(n) {
    const d = new Date(n * 86400000);
    return d.toISOString().slice(0, 10);
  }
  function todayStr(now) {
    const d = now || new Date();
    const p = (x) => String(x).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function addDays(s, n) { return fromDayNum(dayNum(s) + n); }

  function blankOperator(id, roster) {
    return {
      id, roster: roster || '', nick: '', rank: '', section: '',
      buq: 'Not Started', ilt: 'Not Started', iltDate: '',
      mission: 'Not Started', missionDate: '', cid: '',
      certs: {}, gunnery: Array.from({ length: 6 }, () => ({ status: 'Not Started', date: '' })),
      notes: '',
    };
  }

  // Mirrors the spreadsheet's Platform Currency formulas.
  function platformCurrency(op, platform, log, settings, today) {
    const cert = (op.certs && op.certs[platform]) || { status: 'Not Certified', date: '' };
    const t = dayNum(today);
    const out = { platform, certStatus: cert.status, certDate: cert.date || '', lastSim: '', lastLive: '',
      simDue: '', liveDue: '', daysSim: null, daysLive: null, daysAny: null, status: '', next: '', daysToNext: null };
    for (const e of log) {
      if (e.opId !== op.id || e.platform !== platform || !e.counts) continue;
      // A future-dated event (usually a typo) never counts toward currency.
      if (dayNum(e.date) == null || dayNum(e.date) > t) continue;
      if (e.type === 'Simulator' && (!out.lastSim || e.date > out.lastSim)) out.lastSim = e.date;
      if (e.type === 'Live Flight' && (!out.lastLive || e.date > out.lastLive)) out.lastLive = e.date;
    }
    if (cert.status !== 'Certified') { out.status = 'NOT REQUIRED'; return out; }
    if (!cert.date) { out.status = 'NOT STARTED'; return out; }
    // Each clock starts from the later of the cert date and the last qualifying event, so an event
    // flown before certification can't make a newly certified operator overdue. (The tracker sheet
    // uses the last event even when it is older than the cert date.)
    const later = (a, b) => (a && a > b ? a : b);
    const simBase = later(out.lastSim, cert.date);
    const liveBase = later(out.lastLive, cert.date);
    out.simDue = addDays(simBase, settings.simDays);
    out.liveDue = addDays(liveBase, settings.liveDays);
    out.daysSim = t - dayNum(simBase);
    out.daysLive = t - dayNum(liveBase);
    out.daysAny = t - Math.max(dayNum(cert.date), dayNum(out.lastSim) ?? -Infinity, dayNum(out.lastLive) ?? -Infinity);
    if (out.daysAny > settings.lapseDays) out.status = 'LAPSED';
    else if (out.daysSim > settings.simDays || out.daysLive > settings.liveDays) out.status = 'OVERDUE';
    else if (out.daysSim >= settings.simDays - settings.dueSoonDays || out.daysLive >= settings.liveDays - settings.dueSoonDays) out.status = 'DUE SOON';
    else out.status = 'CURRENT';
    out.next = out.simDue < out.liveDue ? out.simDue : out.liveDue;
    out.nextKind = out.simDue < out.liveDue ? 'Simulator' : 'Live Flight';
    out.daysToNext = dayNum(out.next) - t;
    return out;
  }

  // Worst status across certified platforms, as in the Operator Tracker sheet.
  function operatorStatus(platRows) {
    for (const s of ['LAPSED', 'OVERDUE', 'DUE SOON', 'CURRENT']) if (platRows.some((r) => r.status === s)) return s;
    return 'NOT STARTED';
  }

  function gunnerySummary(op) {
    const g = op.gunnery || [];
    const req = g.filter((x) => x.status !== 'Not Required');
    const done = req.filter((x) => x.status === 'Complete').length;
    let status = 'Not Started';
    if (!req.length) status = 'Not Required';
    else if (done === req.length) status = 'Complete';
    else if (g.some((x) => x.status === 'Recycle')) status = 'Recycle';
    else if (done || g.some((x) => x.status === 'In Progress')) status = 'In Progress';
    const dates = g.map((x) => x.date).filter(Boolean).sort();
    return { done, required: req.length, pct: req.length ? done / req.length : null, status, last: dates[dates.length - 1] || '' };
  }

  function evaluate(state, today) {
    const s = state.settings;
    return state.operators.map((op) => {
      const plats = s.platforms.map((p) => platformCurrency(op, p, state.log, s, today));
      const status = operatorStatus(plats);
      return {
        op, plats, status, gunnery: gunnerySummary(op),
        // Mission cert as recorded, unless the 180-day rule has calculated a loss of mission cert.
        missionActive: op.mission === 'Licensed' && status !== 'LAPSED',
        certified: plats.filter((r) => r.certStatus === 'Certified').map((r) => r.platform),
      };
    });
  }

  function summarize(rows, settings) {
    const count = (f) => rows.filter(f).length;
    const byStatus = {};
    for (const st of STATUS_ORDER) byStatus[st] = count((r) => r.status === st);
    const sections = settings.sections.concat(['Unassigned']).map((name) => {
      const rs = rows.filter((r) => (r.op.section || 'Unassigned') === name);
      return {
        name, total: rs.length,
        buq: rs.filter((r) => r.op.buq === 'Qualified').length,
        ilt: rs.filter((r) => r.op.ilt === 'Licensed').length,
        mission: rs.filter((r) => r.missionActive).length,
        current: rs.filter((r) => r.status === 'CURRENT' || r.status === 'DUE SOON').length,
        gunnery: rs.filter((r) => r.gunnery.status === 'Complete').length,
      };
    }).filter((x) => x.total || x.name !== 'Unassigned');
    const platforms = settings.platforms.map((p) => {
      const ps = rows.map((r) => r.plats.find((x) => x.platform === p)).filter((x) => x && x.certStatus === 'Certified');
      return { platform: p, certified: ps.length, current: ps.filter((x) => x.status === 'CURRENT' || x.status === 'DUE SOON').length };
    });
    const certifiedOps = rows.filter((r) => r.certified.length);
    return {
      total: rows.length, byStatus, sections, platforms,
      certifiedOps: certifiedOps.length,
      flyable: certifiedOps.filter((r) => r.status === 'CURRENT' || r.status === 'DUE SOON').length,
      buq: count((r) => r.op.buq === 'Qualified'),
      ilt: count((r) => r.op.ilt === 'Licensed'),
      mission: count((r) => r.missionActive),
      missionLapsed: count((r) => r.op.mission === 'Licensed' && !r.missionActive),
      gunnery: count((r) => r.gunnery.status === 'Complete'),
    };
  }

  // Everything that needs action, soonest first.
  function actionList(rows, horizonDays) {
    const items = [];
    for (const r of rows) for (const p of r.plats) {
      if (!p.next) continue;
      if (p.status === 'LAPSED' || p.status === 'OVERDUE' || p.daysToNext <= horizonDays) items.push({ row: r, plat: p });
    }
    return items.sort((a, b) => a.plat.daysToNext - b.plat.daysToNext);
  }

  function migrate(data) {
    const st = data && typeof data === 'object' ? data : {};
    st.version = 1;
    st.settings = Object.assign({}, DEFAULT_SETTINGS, st.settings || {});
    st.operators = Array.isArray(st.operators) ? st.operators : [];
    st.log = Array.isArray(st.log) ? st.log : [];
    st.nextId = st.nextId || 1 + Math.max(0, ...st.operators.map((o) => o.id || 0), ...st.log.map((e) => e.id || 0));
    for (const o of st.operators) {
      const b = blankOperator(o.id, o.roster);
      for (const k of Object.keys(b)) if (o[k] === undefined) o[k] = b[k];
    }
    return st;
  }

  // Sample unit: roster numbers only, no names.
  function sampleState(today) {
    const st = migrate({});
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const pick = (a) => a[Math.floor(rnd() * a.length)];
    // Made-up sample name codes (first 3 letters of a last name).
    const NICKS = ['ABA', 'BEL', 'CAS', 'DUR', 'ELL', 'FOW', 'GAR', 'HAL', 'IVE', 'JAN', 'KEL', 'LOP', 'MAR', 'NOV', 'OKA', 'PRE', 'QUI', 'ROS', 'SAL', 'TUR', 'URI', 'VAN', 'WES', 'XAV', 'YOR', 'ZIM', 'ARN', 'BRO'];
    const ranks = ['SPC', 'SPC', 'SGT', 'SGT', 'PFC', 'SSG', 'CPL', 'SFC', '1LT'];
    for (let i = 0; i < 28; i++) {
      const op = blankOperator(st.nextId++, 'D-' + String(101 + i));
    op.nick = NICKS[i % NICKS.length];
      op.rank = pick(ranks);
      op.section = st.settings.sections[i % 5];
      const trained = i < 22;
      op.buq = trained ? 'Qualified' : pick(['Not Started', 'In Progress']);
      op.ilt = trained && rnd() < 0.35 ? 'Licensed' : 'Not Started';
      if (op.ilt === 'Licensed') op.iltDate = addDays(today, -Math.floor(200 + rnd() * 300));
      op.mission = trained ? (rnd() < 0.85 ? 'Licensed' : 'In Progress') : 'Not Started';
      if (op.mission === 'Licensed') { op.missionDate = addDays(today, -Math.floor(150 + rnd() * 300)); op.cid = String(80 + Math.floor(rnd() * 20)); }
      for (const p of st.settings.platforms) {
        const c = trained && (p === 'RQ-28C' || rnd() < 0.45);
        op.certs[p] = c ? { status: 'Certified', date: addDays(today, -Math.floor(120 + rnd() * 250)) } : { status: rnd() < 0.2 && trained ? 'In Training' : 'Not Certified', date: '' };
      }
      const g = trained ? Math.floor(rnd() * 7) : 0;
      op.gunnery = op.gunnery.map((x, k) => (k < g ? { status: 'Complete', date: addDays(today, -Math.floor(20 + rnd() * 200)) } : { status: k === g && g ? 'In Progress' : 'Not Started', date: '' }));
      st.operators.push(op);
    }
    // Flight log: activity spread so the dashboard shows every status.
    const evals = ['MT D-101', 'ILT D-104', 'ILT D-109'];
    st.operators.forEach((op, i) => {
      for (const p of st.settings.platforms) {
        if (op.certs[p].status !== 'Certified') continue;
        const profile = i % 7; // 0-2 current, 3 due soon, 4 overdue, 5 lapsed, 6 current
        const ages = [[12, 30], [25, 50], [5, 70], [50, 80], [75, 95], [190, 200], [20, 40]][profile];
        if (profile === 5) continue; // no activity since cert: lapsed if cert older than 180
        st.log.push({ id: st.nextId++, date: addDays(today, -ages[0]), opId: op.id, platform: p, type: 'Simulator', minutes: 45, evaluator: pick(evals), counts: true, notes: '' });
        st.log.push({ id: st.nextId++, date: addDays(today, -ages[1]), opId: op.id, platform: p, type: 'Live Flight', minutes: 60, evaluator: pick(evals), counts: true, notes: pick(['Range 4 ISR lane', 'Night recon lane', 'Route recon', '']) });
        if (rnd() < 0.3) st.log.push({ id: st.nextId++, date: addDays(today, -Math.floor(rnd() * 20)), opId: op.id, platform: p, type: 'Simulator', minutes: 20, evaluator: '', counts: false, notes: 'Familiarization, not evaluated' });
      }
    });
    st.log.sort((a, b) => (a.date < b.date ? 1 : -1));
    st.sample = true;
    return st;
  }

  function csvCell(v) {
    const s = v == null ? '' : String(v);
    // Guard against spreadsheet formula injection, then quote.
    const safe = /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
    return /[",\n]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe;
  }

  function statusCsv(rows, settings) {
    const head = ['Roster #', 'Name Code', 'Rank', 'Section', 'BUQ', 'ILT', 'ILT Date', 'Mission Cert', 'CID %', 'Mission Cert Date', 'Platforms Certified', 'Proficiency Status', 'Gunnery'];
    for (const p of settings.platforms) head.push(p + ' Status', p + ' Last Sim', p + ' Last Live', p + ' Next Due');
    const lines = [head];
    for (const r of rows) {
      const o = r.op;
      const line = [o.roster, o.nick, o.rank, o.section, o.buq, o.ilt, o.iltDate, o.mission, o.cid, o.missionDate, r.certified.join(', '),
        r.status === 'LAPSED' ? 'LAPSED - LOSS OF MISSION CERT' : r.status, r.gunnery.status];
      for (const p of r.plats) line.push(p.status, p.lastSim, p.lastLive, p.next);
      lines.push(line);
    }
    return lines.map((l) => l.map(csvCell).join(',')).join('\n');
  }

  function logCsv(state) {
    const byId = new Map(state.operators.map((o) => [o.id, o]));
    const lines = [['Event Date', 'Roster #', 'Name Code', 'Rank', 'Section', 'Platform', 'Event Type', 'Duration (min)', 'Evaluator / Trainer', 'Counts for Proficiency?', 'Notes']];
    for (const e of state.log) {
      const o = byId.get(e.opId) || {};
      lines.push([e.date, o.roster, o.nick, o.rank, o.section, e.platform, e.type, e.minutes, e.evaluator, e.counts ? 'Yes' : 'No', e.notes]);
    }
    return lines.map((l) => l.map(csvCell).join(',')).join('\n');
  }

  function parseCsv(text) {
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((r) => r.some((x) => x.trim()));
  }

  // Roster import: columns Roster #, Rank, Section, Name code (header row optional).
  function importRoster(state, text) {
    const rows = parseCsv(text);
    if (rows.length && /roster|rank|section|nick|code/i.test(rows[0].join(' '))) rows.shift();
    let added = 0, updated = 0;
    for (const r of rows) {
      const roster = (r[0] || '').trim(); if (!roster) continue;
      let op = state.operators.find((o) => o.roster.toLowerCase() === roster.toLowerCase());
      if (!op) { op = blankOperator(state.nextId++, roster); state.operators.push(op); added++; } else updated++;
      if (r[1] && r[1].trim()) op.rank = r[1].trim().toUpperCase();
      if (r[2] && r[2].trim()) op.section = r[2].trim();
      if (r[3] && r[3].trim()) op.nick = r[3].trim().toUpperCase().slice(0, 3);
    }
    return { added, updated };
  }

  /* ---------- Import from the D Co tracker workbook ---------- */
  // Full names are read only to build the 3-letter code and a matching key. They are never stored.
  const SUFFIX = /^(jr|sr|ii|iii|iv|v)$/i;
  function nameParts(full) {
    const s = String(full || '').trim();
    if (!s) return null;
    let last, words;
    if (s.includes(',')) { last = s.split(',')[0]; words = s.replace(',', ' ').split(/\s+/); }
    else {
      words = s.replace(/[.]/g, ' ').split(/\s+/).filter((w) => w && !SUFFIX.test(w));
      last = words[words.length - 1] || '';
    }
    const code = last.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 3);
    return { code, last: last.trim(), words: words.filter(Boolean) };
  }
  // Matching key for re-imports: a short hash of the normalized name, not the name itself.
  function nameKey(full) {
    const s = String(full || '').toLowerCase().replace(/[^a-z]/g, '');
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return s ? 'k' + h.toString(16).padStart(8, '0') : '';
  }
  function excelDate(v) {
    if (v == null || v === '') return '';
    if (typeof v === 'number') return v > 59 && v < 2958466 ? fromDayNum(Math.round(v) - 25569) : '';
    const s = String(v).trim();
    let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(s);
    if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`; }
    return '';
  }
  function pickList(list, v) {
    if (v == null) return null;
    const s = String(v).trim().toLowerCase();
    if (!s || s === '0') return null;
    return list.find((x) => x.toLowerCase() === s) || null;
  }
  function str(v) { return v == null || v === 0 ? '' : String(v).trim(); }
  function sheetTable(sheets, wanted) {
    const name = Object.keys(sheets).find((n) => n.toLowerCase().startsWith(wanted.toLowerCase()));
    if (!name) return null;
    const rows = sheets[name];
    const hi = rows.findIndex((r) => r && r.some((c) => typeof c === 'string' && /^operator name$/i.test(c.trim())));
    if (hi < 0) return null;
    const col = {};
    rows[hi].forEach((h, i) => { if (typeof h === 'string') col[h.trim().toLowerCase()] = i; });
    const get = (r, h) => (col[h.toLowerCase()] === undefined ? null : r[col[h.toLowerCase()]] ?? null);
    // Keep each row's sheet position: linked sheets fill names by formula, which some exports leave blank.
    const out = [];
    rows.forEach((r, i) => { if (i > hi && r && r.some((c) => c != null && c !== '' && c !== 0)) { r._row = i; out.push(r); } });
    return { rows: out, get };
  }

  // sheets: { sheetName: rows } from Xlsx.readXlsx. Updates state in place and returns a summary.
  function importTracker(state, sheets, opts) {
    const o = Object.assign({ prefix: 'D-', start: 101 }, opts);
    const tracker = sheetTable(sheets, 'Operator Tracker');
    if (!tracker) throw new Error('No "Operator Tracker" sheet with an "Operator Name" column was found.');
    if (state.sample) { state.operators = []; state.log = []; state.sample = false; }
    const st = state.settings;
    const res = { added: 0, updated: 0, events: 0, duplicates: 0, unmatched: 0, gunnery: 0, future: 0 };
    const todayS = o.today || todayStr();
    const byKey = new Map(state.operators.filter((x) => x.srcKey).map((x) => [x.srcKey, x]));
    const nameIndex = []; // { key, last, full, op } used only during this import to scrub free text
    const re = new RegExp('^' + o.prefix.replace(/[^\w]/g, '\\$&') + '(\\d+)$');
    let next = Math.max(o.start - 1, ...state.operators.map((x) => { const m = re.exec(x.roster); return m ? +m[1] : 0; })) + 1;

    const byRow = new Map();
    for (const r of tracker.rows) {
      const full = str(tracker.get(r, 'Operator Name'));
      const parts = nameParts(full); const key = nameKey(full);
      if (!parts || !key) continue;
      let op = byKey.get(key);
      if (!op) { op = blankOperator(state.nextId++, o.prefix + next++); op.srcKey = key; state.operators.push(op); byKey.set(key, op); res.added++; }
      else res.updated++;
      nameIndex.push({ full, last: parts.last, op });
      byRow.set(r._row, op);
      op.nick = parts.code;
      const rank = str(tracker.get(r, 'Rank')).toUpperCase(); if (rank) op.rank = rank;
      const sec = str(tracker.get(r, 'Section'));
      if (sec) { op.section = sec; if (!st.sections.includes(sec)) st.sections.push(sec); }
      const set = (field, list, h) => { const v = pickList(list, tracker.get(r, h)); if (v) op[field] = v; };
      set('buq', LISTS.buq, 'BUQ Qualification Status');
      set('ilt', LISTS.lic, 'ILT Status');
      set('mission', LISTS.lic, 'Mission Certification Status');
      const iltD = excelDate(tracker.get(r, 'ILT Complete Date')); if (iltD) op.iltDate = iltD;
      const misD = excelDate(tracker.get(r, 'Mission Cert Date')); if (misD) op.missionDate = misD;
      const cid = tracker.get(r, 'CID Test Grade %');
      if (typeof cid === 'number' && cid > 0) op.cid = String(Math.round(cid <= 1 ? cid * 100 : cid));
      else if (str(cid)) op.cid = str(cid).replace('%', '');
      for (const p of st.platforms) {
        const status = pickList(LISTS.cert, tracker.get(r, p + ' Cert Status'));
        const date = excelDate(tracker.get(r, p + ' Cert Date'));
        if (!status && !date) continue;
        const c = op.certs[p] = op.certs[p] || { status: 'Not Certified', date: '' };
        if (status) c.status = status;
        if (date) c.date = date;
      }
      // Overall "Not Required" for gunnery marks every table that has no progress yet.
      if (pickList(['Not Required'], tracker.get(r, 'Gunnery Qualification Status')))
        op.gunnery.forEach((g) => { if (g.status === 'Not Started' && !g.date) g.status = 'Not Required'; });
      op._notes = str(tracker.get(r, 'Notes'));
    }

    // Free text (notes, evaluator) may mention people by name: swap any roster name for its code.
    const scrub = (text) => {
      let s = String(text || '');
      for (const n of [...nameIndex].sort((a, b) => b.full.length - a.full.length)) {
        const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        s = s.replace(new RegExp('\\b' + esc(n.full) + '\\b', 'gi'), n.op.roster + ' (' + n.op.nick + ')');
        if (n.last.length >= 3) s = s.replace(new RegExp('\\b' + esc(n.last) + '\\b', 'gi'), n.op.nick);
      }
      return s;
    };
    const opByName = (full) => byKey.get(nameKey(full));
    for (const n of nameIndex) { if (n.op._notes) n.op.notes = scrub(n.op._notes); delete n.op._notes; }

    const gun = sheetTable(sheets, 'Gunnery');
    if (gun) for (const r of gun.rows) {
      const gn = gun.get(r, 'Operator Name');
      const op = typeof gn === 'string' && gn.trim() ? opByName(gn) : byRow.get(r._row);
      if (!op) continue;
      let touched = false;
      for (let i = 0; i < 6; i++) {
        const status = pickList(LISTS.gun, gun.get(r, `Table ${i + 1} Status`));
        const date = excelDate(gun.get(r, `Table ${i + 1} Date`));
        if (status) { op.gunnery[i].status = status; touched = true; }
        if (date) { op.gunnery[i].date = date; touched = true; }
      }
      if (touched) res.gunnery++;
    }

    const log = sheetTable(sheets, 'Proficiency Log');
    if (log) {
      const seen = new Set(state.log.map((e) => [e.opId, e.date, e.platform, e.type, e.minutes].join('|')));
      for (const r of log.rows) {
        const op = opByName(log.get(r, 'Operator Name'));
        const date = excelDate(log.get(r, 'Event Date'));
        if (!date) continue;
        if (!op) { res.unmatched++; continue; }
        const platform = str(log.get(r, 'Platform')) || st.platforms[0];
        if (!st.platforms.includes(platform)) st.platforms.push(platform);
        const type = /live/i.test(str(log.get(r, 'Event Type'))) ? 'Live Flight' : 'Simulator';
        const min = log.get(r, 'Duration (min)');
        const minutes = typeof min === 'number' ? min : (parseFloat(min) || '');
        const sig = [op.id, date, platform, type, minutes].join('|');
        if (seen.has(sig)) { res.duplicates++; continue; }
        seen.add(sig);
        const ev = str(log.get(r, 'Evaluator / Trainer'));
        const evOp = ev && opByName(ev.replace(new RegExp('^(' + LISTS.ranks.join('|') + ')\\s+', 'i'), ''));
        let evaluator = evOp ? `${evOp.rank ? evOp.rank + ' ' : ''}${evOp.roster} (${evOp.nick})` : scrub(ev);
        // An evaluator from outside the roster is cut down to rank + 3-letter code.
        if (!evOp && evaluator && /^[A-Za-z .,'-]+$/.test(evaluator) && evaluator.trim().split(/\s+/).length > 1) {
          const w = evaluator.trim().split(/\s+/);
          const rk = LISTS.ranks.includes(w[0].toUpperCase()) ? w.shift().toUpperCase() + ' ' : '';
          evaluator = rk + (nameParts(w.join(' ')) || {}).code;
        }
        state.log.push({ id: state.nextId++, opId: op.id, platform, date, type, minutes, evaluator,
          counts: /^y/i.test(str(log.get(r, 'Counts for Proficiency?'))), notes: scrub(str(log.get(r, 'Mission / Event Notes'))) });
        res.events++;
        if (date > todayS) res.future++;
      }
      state.log.sort((a, b) => (a.date < b.date ? 1 : -1));
    }
    return res;
  }

  const api = { STATUS_ORDER, DEFAULT_SETTINGS, LISTS, dayNum, todayStr, addDays, blankOperator, platformCurrency,
    operatorStatus, gunnerySummary, evaluate, summarize, actionList, migrate, sampleState, statusCsv, logCsv, parseCsv, importRoster, csvCell,
    importTracker, nameParts, nameKey, excelDate };
  if (typeof module !== 'undefined') module.exports = api; else root.Core = api;
})(this);
