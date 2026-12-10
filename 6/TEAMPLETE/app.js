const SUPABASE_URL = "https://citroocfaepvujntqged.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_swuE211u3_SaSArnOFrIjQ_MviAgoHZ";
const sb = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

const SETTINGS_KEY = 'hope_erp_settings_v2';
const PAGE_SIZE = 5;

// ---------- Shared helpers for the Admin / Superadmin registers ----------
function makeStamp(row, deleted) {
  if (!row || (!row.created_at && !row.updated_at)) return null;
  const edited = row.updated_at && row.created_at && row.updated_at !== row.created_at;
  const action = deleted ? 'DELETED' : edited ? 'EDITED' : 'CREATED';
  const by = (deleted || edited)
    ? (row.updated_by || row.changed_by || row.created_by || 'system')
    : (row.created_by || row.changed_by || 'system');
  return { action, by, time: formatStampTimestamp(row.updated_at || row.created_at) };
}

async function touchStamp(table, ids) {
  try {
    await sb.from(table).update({
      updated_by: db.userProfile?.display_name || db.currentRole,
      updated_at: new Date().toISOString()
    }).in('id', Array.isArray(ids) ? ids : [ids]);
  } catch (e) { /* stamp columns are optional */ }
}

function ensureRegStyle() {
  if (document.getElementById('hope-reg-style')) return;
  const st = document.createElement('style');
  st.id = 'hope-reg-style';
  st.textContent = `
    .reg-pills{display:inline-flex;gap:2px;padding:3px;border-radius:10px;background:var(--accent-beige,#eee7d7);border:1px solid var(--border-color,#e4decb);}
    .reg-pill{padding:5px 12px;font-size:12px;border-radius:8px;border:1px solid transparent;background:transparent;cursor:pointer;color:var(--text-secondary,#686459);font-weight:500;font-family:inherit;}
    .reg-pill.active{background:#fff;border-color:var(--border-color,#e4decb);color:var(--text-primary,#1f241f);font-weight:600;}
    .reg-badge{display:inline-block;padding:2px 9px;border-radius:999px;font-size:11px;font-weight:600;}
    .reg-badge.on{background:#e3efe3;color:#2b5434;}
    .reg-badge.off{background:#f8dcd8;color:#a32a20;}
    .reg-stamp{font-size:10px;color:var(--text-muted,#938e81);text-transform:uppercase;line-height:1.4;max-width:190px;}
    tr.reg-row-off td{background:#f7ece3;}
    .reg-link{color:inherit;text-decoration:none;font-weight:700;}
    .reg-link:hover{text-decoration:underline;}
  `;
  document.head.appendChild(st);
}

function statusBadge(state) {
  const on = state === 'Active';
  return `<span class="reg-badge ${on ? 'on' : 'off'}">${on ? 'Active' : 'Inactive'}</span>`;
}

function stampCell(st) {
  if (!st) return '<span style="color:var(--text-muted);">—</span>';
  return `<div class="reg-stamp">${esc(st.action)} ${esc(st.by)} ${esc(st.time)}</div>`;
}

function pillsHtml(items, activeKey, attr) {
  return `<div class="reg-pills">${items.map(i => `<button type="button" class="reg-pill ${activeKey === i.key ? 'active' : ''}" ${attr}="${esc(i.key)}">${esc(i.label)}</button>`).join('')}</div>`;
}

// One reusable register (table + Active/Inactive/All + search + add button + row actions)
function createRegister(cfg) {
  ensureRegStyle();
  const simple = !!cfg.simple;
  const st = { filter: cfg.initialFilter || 'Active', page: 1, q: '' };
  const norm = (item) => (cfg.status(item) === 'Active' ? 'Active' : 'Inactive');

  function render() {
    const root = cfg.root;
    const all = cfg.items();
    const act = all.filter(i => norm(i) === 'Active').length;
    const counts = { Active: act, Inactive: all.length - act, All: all.length };
    const q = st.q.trim().toLowerCase();
    const list = all.filter(i => (simple || st.filter === 'All' || norm(i) === st.filter) && (!q || cfg.searchText(i).toLowerCase().includes(q)));
    const pg = paginate(list, st.page);
    st.page = pg.currentPage;
    const hadFocus = document.activeElement && document.activeElement.id === 'reg-search';
    const caret = hadFocus ? document.activeElement.selectionStart : 0;
    const colSpan = cfg.columns.length + (simple ? 1 : 3);
    const top = typeof cfg.topHtml === 'function' ? cfg.topHtml() : (cfg.topHtml || '');

    root.innerHTML = `
      ${top}
      <div class="flex items-center justify-between mb-4 flex-wrap gap-3">
        <h1 class="page-title" style="margin:0; font-size:22px;">${esc(cfg.title)}</h1>
        <div class="flex items-center gap-2 flex-wrap">
          ${simple ? '' : pillsHtml(['Active', 'Inactive', 'All'].map(f => ({ key: f, label: `${f} (${counts[f]})` })), st.filter, 'data-filter')}
          <input type="text" id="reg-search" value="${esc(st.q)}" placeholder="${esc(cfg.searchPlaceholder || 'Search...')}" class="form-input" style="padding:6px 12px; width:210px; font-size:12px;" />
          ${cfg.canAdd === false ? '' : `<button type="button" id="reg-add" class="btn-primary">${esc(cfg.addLabel)}</button>`}
        </div>
      </div>
      <div class="erp-table-wrap">
        <div class="overflow-x-auto">
          <table class="erp-table">
            <thead><tr>${cfg.columns.map(c => `<th>${esc(c)}</th>`).join('')}${simple ? '' : '<th>STATUS</th><th>STAMP</th>'}<th>ACTIONS</th></tr></thead>
            <tbody>
              ${pg.slice.length === 0
                ? `<tr><td colspan="${colSpan}"><div class="empty-state-box"><div class="empty-icon-box">📥</div><div class="text-xs font-semibold">No records found.</div></div></td></tr>`
                : pg.slice.map(item => {
                    const state = norm(item);
                    const acts = cfg.actions(item, state);
                    return `<tr class="${state === 'Inactive' ? 'reg-row-off' : ''}">
                      ${cfg.cells(item).map(c => `<td>${c}</td>`).join('')}
                      ${simple ? '' : `<td>${statusBadge(state)}</td><td>${stampCell(cfg.stamp ? cfg.stamp(item) : null)}</td>`}
                      <td><div class="flex items-center gap-1.5 flex-wrap">${acts.map(a => `<button type="button" class="btn-secondary text-[11px] py-1 px-2.5" data-act="${a.act}" data-id="${esc(cfg.id(item))}">${esc(a.label)}</button>`).join('')}</div></td>
                    </tr>`;
                  }).join('')}
            </tbody>
          </table>
        </div>
        <div class="table-footer">
          <div>${list.length} records</div>
          <div class="flex items-center gap-2"><span>${list.length === 0 ? 'No pages' : `Page ${pg.currentPage} of ${pg.totalPages}`}</span><button type="button" id="reg-prev" class="page-nav-btn" ${pg.currentPage <= 1 ? 'disabled' : ''}>‹</button><button type="button" id="reg-next" class="page-nav-btn" ${pg.currentPage >= pg.totalPages ? 'disabled' : ''}>›</button></div>
        </div>
      </div>`;

    root.querySelectorAll('[data-filter]').forEach(b => b.onclick = () => { st.filter = b.dataset.filter; st.page = 1; render(); });
    const si = root.querySelector('#reg-search');
    si.oninput = () => { st.q = si.value; st.page = 1; render(); };
    if (hadFocus) { si.focus(); try { si.setSelectionRange(caret, caret); } catch (e) {} }
    const add = root.querySelector('#reg-add');
    if (add) add.onclick = () => cfg.onAdd();
    root.querySelectorAll('[data-act]').forEach(b => b.onclick = () => cfg.onAction(b.dataset.act, b.dataset.id));
    root.querySelector('#reg-prev').onclick = () => { st.page--; render(); };
    root.querySelector('#reg-next').onclick = () => { st.page++; render(); };
    if (cfg.bindTop) cfg.bindTop(root);
  }

  return { render, state: st };
}

// ---------- Rights helpers (module switch + per-action rights) ----------
function moduleOn(perms, groupKey) {
  const g = perms && perms[groupKey];
  if (!g || typeof g !== 'object') return null;
  if (typeof g._enabled === 'boolean') return g._enabled;
  return Object.entries(g).some(([k, v]) => k !== '_enabled' && v === true);
}

function userCan(groupKey, label) {
  const perms = db.userProfile?.permissions;
  const configured = perms && typeof perms === 'object' && Object.keys(perms).length > 0;
  if (!configured) return groupKey !== 'reports_mgmt'; // reports must be granted explicitly
  if (moduleOn(perms, groupKey) === false) return false;
  return Boolean(perms[groupKey]?.[label]);
}

// ---------- Minimal PDF writer (no libraries) for "Save as PDF" ----------
function buildReportPdf({ title, subtitle, columns, rows, weights }) {
  const clean = (v) => String(v ?? '')
    .replace(/₱/g, 'PHP ').replace(/[—–]/g, '-').replace(/[^\x20-\x7e]/g, '?')
    .replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const landscape = columns.length > 6;
  const W = landscape ? 792 : 612, H = landscape ? 612 : 792, M = 40;
  const usable = W - 2 * M;
  const wts = weights && weights.length === columns.length ? weights : columns.map(() => 1);
  const wsum = wts.reduce((a, b) => a + b, 0);
  const colW = wts.map(w => (w / wsum) * usable);
  const colX = colW.map((_, i) => M + colW.slice(0, i).reduce((a, b) => a + b, 0));
  const fit = (txt, width, size) => {
    const max = Math.max(3, Math.floor(width / (size * 0.52)) - 1);
    const t = String(txt ?? '');
    return t.length > max ? t.slice(0, max - 1) + '...' : t;
  };
  const rowH = 18, headerTop = 96, bottom = 50;
  const perPage = Math.max(1, Math.floor((H - headerTop - bottom) / rowH));
  const chunks = [];
  for (let i = 0; i < rows.length; i += perPage) chunks.push(rows.slice(i, i + perPage));
  if (!chunks.length) chunks.push([]);
  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');

  const pageStreams = chunks.map((chunk, pi) => {
    let c = '';
    c += `BT /F2 16 Tf ${M} ${H - 50} Td (${clean(title)}) Tj ET\n`;
    c += `BT /F1 9 Tf 0.4 0.4 0.4 rg ${M} ${H - 66} Td (${clean(subtitle)}) Tj ET\n0 0 0 rg\n`;
    c += `0.92 0.9 0.84 rg ${M} ${H - headerTop - 4} ${usable} ${rowH} re f\n0 0 0 rg\n`;
    columns.forEach((col, i) => { c += `BT /F2 8 Tf ${colX[i] + 4} ${H - headerTop} Td (${clean(fit(col, colW[i], 8))}) Tj ET\n`; });
    chunk.forEach((row, ri) => {
      const y = H - headerTop - (ri + 1) * rowH;
      c += `0.85 0.85 0.85 RG ${M} ${y - 4} m ${M + usable} ${y - 4} l S\n0 0 0 RG\n`;
      row.forEach((cell, i) => { c += `BT /F1 9 Tf ${colX[i] + 4} ${y} Td (${clean(fit(cell, colW[i], 9))}) Tj ET\n`; });
    });
    c += `BT /F1 8 Tf 0.4 0.4 0.4 rg ${M} 28 Td (Hope, Inc. ERP - generated ${stamp}) Tj ET\n`;
    c += `BT /F1 8 Tf ${W - M - 60} 28 Td (Page ${pi + 1} of ${chunks.length}) Tj ET\n`;
    return c;
  });

  const objs = [];
  objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  const kids = pageStreams.map((_, i) => `${6 + 2 * i} 0 R`).join(' ');
  objs[2] = `<< /Type /Pages /Kids [${kids}] /Count ${pageStreams.length} >>`;
  objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
  pageStreams.forEach((s, i) => {
    objs[5 + 2 * i] = `<< /Length ${s.length} >>\nstream\n${s}endstream`;
    objs[6 + 2 * i] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${5 + 2 * i} 0 R >>`;
  });
  let pdf = '%PDF-1.4\n';
  const offsets = [];
  for (let i = 1; i < objs.length; i++) {
    offsets[i] = pdf.length;
    pdf += `${i} 0 obj\n${objs[i]}\nendobj\n`;
  }
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length}\n0000000000 65535 f \n`;
  for (let i = 1; i < objs.length; i++) pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Blob([pdf], { type: 'application/pdf' });
}

// ---------- Confirmation dialog (replaces the browser's confirm box) ----------
function confirmDialog({ title = 'Are you sure?', message = '', confirmText = 'Delete', cancelText = 'Cancel', danger = true } = {}) {
  return new Promise((resolve) => {
    if (!document.getElementById('hope-confirm-style')) {
      const st = document.createElement('style');
      st.id = 'hope-confirm-style';
      st.textContent = `
        .hope-confirm-backdrop{position:fixed;inset:0;z-index:100000;background:rgba(20,30,22,.45);display:flex;align-items:center;justify-content:center;padding:16px;opacity:1;transition:opacity .15s ease;}
        .hope-confirm-backdrop.hide{opacity:0;}
        .hope-confirm{width:100%;max-width:380px;background:var(--bg-card,#fcfaf4);border:1px solid var(--border-color,#e4decb);border-radius:16px;padding:26px 24px 20px;text-align:center;box-shadow:0 20px 50px rgba(0,0,0,.25);animation:hope-pop .18s ease;}
        .hope-confirm-icon{width:52px;height:52px;border-radius:50%;margin:0 auto 14px;display:flex;align-items:center;justify-content:center;font-size:22px;background:#fdecea;}
        .hope-confirm-icon.safe{background:var(--accent-beige,#eee7d7);}
        .hope-confirm h3{margin:0 0 6px;font-size:17px;font-weight:700;color:var(--text-primary,#1f241f);}
        .hope-confirm p{margin:0 0 20px;font-size:13px;line-height:1.5;color:var(--text-secondary,#686459);}
        .hope-confirm-actions{display:flex;gap:10px;justify-content:center;}
        .hope-confirm-actions button{flex:1;padding:9px 14px;border-radius:9px;font-size:13px;font-weight:600;cursor:pointer;font-family:inherit;}
        .hope-confirm-cancel{background:#fff;border:1px solid var(--border-color,#e4decb);color:var(--text-primary,#1f241f);}
        .hope-confirm-cancel:hover{background:var(--accent-beige,#eee7d7);}
        .hope-confirm-ok{border:1px solid var(--accent-green,#284e36);background:var(--accent-green,#284e36);color:#fff;}
        .hope-confirm-ok.danger{background:#b42318;border-color:#b42318;}
        .hope-confirm-ok:hover{filter:brightness(.92);}
        @keyframes hope-pop{from{transform:scale(.94);opacity:0;}to{transform:scale(1);opacity:1;}}
      `;
      document.head.appendChild(st);
    }

    const overlay = document.createElement('div');
    overlay.className = 'hope-confirm-backdrop';
    overlay.innerHTML = `
      <div class="hope-confirm" role="alertdialog" aria-modal="true">
        <div class="hope-confirm-icon ${danger ? '' : 'safe'}">${danger ? '🗑️' : '❔'}</div>
        <h3>${esc(title)}</h3>
        <p>${esc(message)}</p>
        <div class="hope-confirm-actions">
          <button type="button" class="hope-confirm-cancel">${esc(cancelText)}</button>
          <button type="button" class="hope-confirm-ok ${danger ? 'danger' : ''}">${esc(confirmText)}</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    const finish = (value) => {
      document.removeEventListener('keydown', onKey, true);
      overlay.classList.add('hide');
      setTimeout(() => overlay.remove(), 150);
      resolve(value);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); finish(false); }
    };
    document.addEventListener('keydown', onKey, true);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) finish(false); });
    overlay.querySelector('.hope-confirm-cancel').onclick = () => finish(false);
    overlay.querySelector('.hope-confirm-ok').onclick = () => finish(true);
    overlay.querySelector('.hope-confirm-cancel').focus();
  });
}

// ---------- Formal page loading screen ----------
const PageLoader = (() => {
  let el = null, timer = null, shownAt = 0;
  const MIN_MS = 450;

  function ensureStyle() {
    if (document.getElementById('hope-loader-style')) return;
    const st = document.createElement('style');
    st.id = 'hope-loader-style';
    st.textContent = `
      .hope-loader{position:fixed;inset:0;z-index:99999;background:var(--bg-page,#f7f4ec);display:flex;align-items:center;justify-content:center;opacity:1;transition:opacity .3s ease;}
      .hope-loader.hide{opacity:0;pointer-events:none;}
      .hope-loader-box{display:flex;flex-direction:column;align-items:center;gap:10px;}
      .hope-loader-ring{position:relative;width:76px;height:76px;display:flex;align-items:center;justify-content:center;}
      .hope-loader-ring::before{content:'';position:absolute;inset:0;border-radius:50%;border:3px solid var(--border-color,#e4decb);border-top-color:var(--accent-green,#284e36);animation:hope-spin .9s linear infinite;}
      .hope-loader-mark{width:44px;height:44px;border-radius:12px;background:var(--accent-green,#284e36);color:#fff;font-weight:700;font-size:20px;display:flex;align-items:center;justify-content:center;}
      .hope-loader-title{font-weight:700;font-size:15px;color:var(--text-primary,#1f241f);margin-top:6px;}
      .hope-loader-text{font-size:12px;color:var(--text-secondary,#686459);}
      .hope-loader-bar{width:150px;height:3px;border-radius:3px;background:var(--border-color,#e4decb);overflow:hidden;margin-top:4px;}
      .hope-loader-bar span{display:block;height:100%;width:40%;border-radius:3px;background:var(--accent-green,#284e36);animation:hope-slide 1.1s ease-in-out infinite;}
      @keyframes hope-spin{to{transform:rotate(360deg);}}
      @keyframes hope-slide{0%{transform:translateX(-110%);}100%{transform:translateX(280%);}}
    `;
    document.head.appendChild(st);
  }

  function show(label) {
    ensureStyle();
    if (!el) {
      el = document.createElement('div');
      el.className = 'hope-loader';
      el.innerHTML = `<div class="hope-loader-box"><div class="hope-loader-ring"><div class="hope-loader-mark">H</div></div><div class="hope-loader-title">Hope, Inc. ERP</div><div class="hope-loader-text"></div><div class="hope-loader-bar"><span></span></div></div>`;
      document.body.appendChild(el);
      shownAt = Date.now();
    }
    el.querySelector('.hope-loader-text').textContent = label || 'Loading…';
    el.classList.remove('hide');
    clearTimeout(timer);
    timer = setTimeout(hide, 10000);
  }

  function hide() {
    if (!el) return;
    const node = el;
    const wait = Math.max(0, MIN_MS - (Date.now() - shownAt));
    clearTimeout(timer);
    el = null;
    setTimeout(() => {
      node.classList.add('hide');
      setTimeout(() => node.remove(), 350);
    }, wait);
  }

  window.addEventListener('pageshow', (e) => { if (e.persisted) hide(); });
  return { show, hide };
})();


const ICONS = {
  dashboard: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/></svg>`,
  customers: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  products: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>`,
  hr: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>`,
  sales: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`,
  reports: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>`,
  users: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
  deleted: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`,
  settings: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
  signout: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`,
  calendar: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`
};

const HopeCalendar = (() => {
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  let activeInput = null;
  let popover = null;
  let viewYear = new Date().getFullYear();
  let viewMonth = new Date().getMonth();

  function formatDisplay(isoStr) {
    if (!isoStr) return '';
    const parts = isoStr.split('-');
    if (parts.length !== 3) return isoStr;
    const d = parseInt(parts[2], 10);
    const m = parseInt(parts[1], 10) - 1;
    const y = parts[0];
    if (isNaN(d) || isNaN(m) || !SHORT_MONTHS[m]) return isoStr;
    return `${String(d).padStart(2, '0')} ${SHORT_MONTHS[m]} ${y}`;
  }

  function toISO(year, month, day) {
    return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  function parseISO(str) {
    if (!str) return null;
    const parts = str.split('-');
    if (parts.length !== 3) return null;
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10) - 1;
    const d = parseInt(parts[2], 10);
    if (isNaN(y) || isNaN(m) || isNaN(d)) return null;
    return { year: y, month: m, day: d };
  }

  function close() {
    if (popover) { popover.remove(); popover = null; }
    activeInput = null;
  }

  function positionPopover() {
    if (!popover || !activeInput) return;
    const rect = activeInput.getBoundingClientRect();
    const popW = 300, popH = 345;
    let left = rect.left;
    let top = rect.bottom + 6;
    if (left + popW > window.innerWidth - 12) left = window.innerWidth - popW - 12;
    if (left < 12) left = 12;
    if (top + popH > window.innerHeight - 12) top = Math.max(12, rect.top - popH - 6);
    popover.style.left = `${left}px`;
    popover.style.top = `${top}px`;
  }

  function setInputISO(input, isoStr, silent = false) {
    if (!input) return;
    input.dataset.isoValue = isoStr || '';
    input.value = isoStr ? formatDisplay(isoStr) : '';
    if (!silent) {
      input.dispatchEvent(new Event('change', { bubbles: true }));
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }

  function render() {
    if (!popover || !activeInput) return;
    const selected = parseISO(activeInput.dataset.isoValue || '');
    const now = new Date();
    const todayY = now.getFullYear(), todayM = now.getMonth(), todayD = now.getDate();

    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const startOffset = (firstDay + 6) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

    let yearOptions = '';
    for (let y = 1940; y <= 2050; y++) {
      yearOptions += `<option value="${y}" ${y === viewYear ? 'selected' : ''}>${y}</option>`;
    }

    const monthOptions = MONTHS.map((m, idx) =>
      `<option value="${idx}" ${idx === viewMonth ? 'selected' : ''}>${m}</option>`
    ).join('');

    const cells = [];
    for (let i = startOffset - 1; i >= 0; i--) {
      const d = daysInPrevMonth - i;
      const pm = viewMonth === 0 ? 11 : viewMonth - 1;
      const py = viewMonth === 0 ? viewYear - 1 : viewYear;
      cells.push({ day: d, month: pm, year: py, outside: true });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, month: viewMonth, year: viewYear, outside: false });
    }
    while (cells.length < 42) {
      const d = cells.length - (startOffset + daysInMonth) + 1;
      const nm = viewMonth === 11 ? 0 : viewMonth + 1;
      const ny = viewMonth === 11 ? viewYear + 1 : viewYear;
      cells.push({ day: d, month: nm, year: ny, outside: true });
    }

    popover.innerHTML = `
      <div class="hope-cal-header">
        <div class="hope-cal-selects">
          <select id="hope-cal-month" class="hope-cal-select">${monthOptions}</select>
          <select id="hope-cal-year" class="hope-cal-select">${yearOptions}</select>
        </div>
        <div class="flex items-center gap-1">
          <button type="button" id="hope-cal-prev" class="hope-cal-nav-btn">‹</button>
          <button type="button" id="hope-cal-next" class="hope-cal-nav-btn">›</button>
        </div>
      </div>
      <div class="hope-cal-weekdays"><div>Mo</div><div>Tu</div><div>We</div><div>Th</div><div>Fr</div><div>Sa</div><div>Su</div></div>
      <div class="hope-cal-days">
        ${cells.map(c => {
          const isToday = c.year === todayY && c.month === todayM && c.day === todayD;
          const isSel = selected && c.year === selected.year && c.month === selected.month && c.day === selected.day;
          const classes = ['hope-cal-day', c.outside ? 'outside' : '', isToday ? 'today' : '', isSel ? 'selected' : ''].filter(Boolean).join(' ');
          return `<button type="button" class="${classes}" data-iso="${toISO(c.year, c.month, c.day)}">${c.day}</button>`;
        }).join('')}
      </div>
      <div class="hope-cal-footer">
        <button type="button" id="hope-cal-clear" class="hope-cal-clear">Clear</button>
        <button type="button" id="hope-cal-today" class="hope-cal-today-btn">Today</button>
      </div>
    `;

    popover.querySelector('#hope-cal-month').onchange = (e) => { viewMonth = parseInt(e.target.value, 10); render(); };
    popover.querySelector('#hope-cal-year').onchange = (e) => { viewYear = parseInt(e.target.value, 10); render(); };
    popover.querySelector('#hope-cal-prev').onclick = () => { if (viewMonth === 0) { viewMonth = 11; viewYear--; } else { viewMonth--; } render(); };
    popover.querySelector('#hope-cal-next').onclick = () => { if (viewMonth === 11) { viewMonth = 0; viewYear++; } else { viewMonth++; } render(); };
    popover.querySelectorAll('.hope-cal-day').forEach(btn => {
      btn.onclick = () => { setInputISO(activeInput, btn.dataset.iso); close(); };
    });
    popover.querySelector('#hope-cal-clear').onclick = () => { setInputISO(activeInput, ''); close(); };
    popover.querySelector('#hope-cal-today').onclick = () => {
      const n = new Date();
      setInputISO(activeInput, toISO(n.getFullYear(), n.getMonth(), n.getDate()));
      close();
    };
  }

  function open(input) {
    if (activeInput === input && popover) return;
    close();
    activeInput = input;
    const parsed = parseISO(input.dataset.isoValue || '');
    const base = parsed || { year: new Date().getFullYear(), month: new Date().getMonth() };
    viewYear = base.year;
    viewMonth = base.month;

    popover = document.createElement('div');
    popover.className = 'hope-cal-popover';
    popover.addEventListener('click', (e) => e.stopPropagation());
    document.body.appendChild(popover);
    render();
    positionPopover();
  }

  function enhance(root = document) {
    const allowedPages = ['reports', 'products', 'product-details', 'price-history', 'sales', 'new-sale', 'record-payment', 'human-resources', 'employee-details', 'sales-details', 'reports'];
    const currentPage = document.body?.dataset?.page || '';
    if (!allowedPages.includes(currentPage)) return;

    root.querySelectorAll('input[type="date"]').forEach(input => {
      if (input.dataset.hopeCalAttached) return;
      input.dataset.hopeCalAttached = '1';

      const initialISO = input.value || '';
      input.type = 'text';
      input.readOnly = true;
      input.placeholder = 'Select date';
      input.classList.add('hope-date-input');
      input.dataset.isoValue = initialISO;
      if (initialISO) input.value = formatDisplay(initialISO);

      const wrap = document.createElement('div');
      wrap.className = 'hope-date-wrap';
      input.parentNode.insertBefore(wrap, input);
      wrap.appendChild(input);

      const iconSpan = document.createElement('span');
      iconSpan.className = 'hope-date-icon';
      iconSpan.innerHTML = ICONS.calendar;
      wrap.appendChild(iconSpan);

      input.addEventListener('click', (e) => { e.stopPropagation(); open(input); });
    });
  }

  function getISO(idOrEl) {
    const el = typeof idOrEl === 'string' ? document.getElementById(idOrEl) : idOrEl;
    if (!el) return '';
    return el.dataset.isoValue !== undefined ? el.dataset.isoValue : el.value;
  }

  function setISO(idOrEl, isoStr, silent = false) {
    const el = typeof idOrEl === 'string' ? document.getElementById(idOrEl) : idOrEl;
    setInputISO(el, isoStr, silent);
  }

  document.addEventListener('click', (e) => { if (popover && !popover.contains(e.target) && e.target !== activeInput) close(); });
  window.addEventListener('resize', positionPopover);
  window.addEventListener('scroll', positionPopover, true);

  return { enhance, getISO, setISO, formatDisplay };
})();

const SYSTEM_MODULES = [
  {
    id: 'customers', title: 'Customers', icon: ICONS.customers, href: 'customers.html',
    summary: 'Manage active client profiles, contact info, and restore deleted records.',
    subpages: [{ label: 'Customer Register', href: 'customers.html' }, { label: '+ Add Customer', href: 'customer-details.html' }]
  },
  {
    id: 'products', title: 'Products', icon: ICONS.products, href: 'products.html',
    summary: 'Catalog SKUs, units of measure, unit pricing, and historical price logs.',
    subpages: [{ label: 'Product Register', href: 'products.html' }, { label: '+ Add Product', href: 'product-details.html' }]
  },
  {
    id: 'hr', title: 'Human Resources', icon: ICONS.hr, href: 'human-resources.html',
    summary: 'Organize departments, job titles, and employee directory records.',
    subpages: [{ label: 'Employees', href: 'human-resources.html?tab=employees' }, { label: 'Jobs', href: 'human-resources.html?tab=jobs' }, { label: 'Departments', href: 'human-resources.html?tab=departments' }]
  },
  {
    id: 'sales', title: 'Sales', icon: ICONS.sales, href: 'sales.html',
    summary: 'View sales transactions, create new sales orders, and record payments.',
    subpages: [{ label: 'Sales Register', href: 'sales.html' }, { label: '+ New Sale', href: 'sales.html?new=1' }, { label: 'Record Payment', href: 'record-payment.html' }]
  },
  {
    id: 'reports', title: 'Reports', icon: ICONS.reports, href: 'reports.html',
    summary: 'Top customers, product list, top products, employee lists, job history, and top sales. Print or save as PDF.',
    subpages: [{ label: 'Open Reports', href: 'reports.html' }]
  },
  {
    id: 'users', title: 'User Management', icon: ICONS.users, href: 'roles-access.html',
    summary: 'Register accounts, assign Superadmin/Admin/User roles, and set permissions.',
    subpages: [{ label: 'User Accounts', href: 'roles-access.html' }, { label: 'Permissions Matrix', href: 'permissions.html' }]
  }
];

const USER_RIGHTS_GROUPS = [
  { id: 'customer_mgmt', title: 'Customer Management', items: ['Add Customer', 'Edit Customer', 'Delete Customer'] },
  { id: 'product_mgmt', title: 'Product Management', items: ['Add Product', 'Edit Product', 'Delete Product', 'Add Price', 'Edit Price', 'Delete Price'] },
  { id: 'hr_mgmt', title: 'Human Resources', items: ['Add Job', 'Edit Job', 'Delete Job', 'Add Department', 'Edit Department', 'Delete Department', 'Add Employee', 'Edit Employee', 'Delete Employee', 'View Job History', 'Add Job History', 'Edit Job History', 'Delete Job History'] },
  { id: 'sales_mgmt', title: 'Sales', items: ['Add Sale', 'Edit Sale', 'Delete Sale', 'View Sale Details', 'Add Sale Detail', 'Edit Sale Detail', 'Delete Sale Detail'] },
  { id: 'reports_mgmt', title: 'Reports', items: ['Top Customers', 'Product Master List', 'Top Products', 'Active Employees', 'All Employees', 'Employee Job History', 'Top Sales'] }
];

const ROLE_ALLOWED_PAGES = {
  Superadmin: ['superadmin-dashboard', 'admin-dashboard', 'user-dashboard', 'customers', 'customer-details', 'products', 'product-details', 'human-resources', 'employee-details', 'job-details', 'department-details', 'sales', 'reports', 'record-payment', 'roles-access', 'account-details', 'permissions'],
  Admin: ['admin-dashboard', 'customers', 'customer-details', 'products', 'product-details', 'human-resources', 'employee-details', 'job-details', 'department-details', 'sales', 'reports', 'record-payment', 'roles-access', 'account-details'],
  User: ['user-dashboard', 'customers', 'customer-details', 'products', 'product-details', 'sales', 'reports']
};

const db = {
  authUser: null, userProfile: null, currentRole: 'User',
  settings: { orgName: 'Hope, Inc.', sessionTimeout: '30 minutes', recordEntry: 'Manual entry only', defaultRole: 'User', showStatusStamp: true, retainDeleted: true },
  customers: [], products: [], priceHistory: [], employees: [], jobs: [], departments: [], sales: [], saleItems: [], payments: [], accounts: [], permissions: {}, activityLog: [],
  userGrantedModules: ['dashboard', 'customers', 'products', 'sales', 'reports']
};

function getDashboardForRole(role) {
  if (role === 'Superadmin') return 'superadmin-dashboard.html';
  if (role === 'Admin') return 'admin-dashboard.html';
  return 'user-dashboard.html';
}

function loadLocalSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY));
    if (saved) {
      if (saved.settings) db.settings = { ...db.settings, ...saved.settings };
      if (saved.activityLog) db.activityLog = saved.activityLog;
    }
  } catch (e) {}
}

function saveLocalSettings() {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({ settings: db.settings, activityLog: db.activityLog.slice(0, 20) }));
}

function addLog(action, detail) {
  db.activityLog.unshift({ time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), action, detail });
  saveLocalSettings();
}

function shortId(uuid, prefix) {
  if (!uuid) return '—';
  return `${prefix}-${String(uuid).slice(0, 6).toUpperCase()}`;
}

function formatStampTimestamp(isoStr) {
  if (!isoStr) return '2026-10-01 10:00 AM';
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return isoStr;
  const datePart = d.toISOString().slice(0, 10);
  const timePart = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
  return `${datePart} ${timePart}`;
}

function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function showToast(msg) {
  const existing = document.querySelector('.toast-banner');
  if (existing) existing.remove();
  const el = document.createElement('div');
  el.className = 'toast-banner';
  el.innerHTML = `<span>✓</span><span>${esc(msg)}</span>`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

function paginate(arr, page) {
  const totalPages = Math.max(1, Math.ceil(arr.length / PAGE_SIZE));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * PAGE_SIZE;
  return { slice: arr.slice(start, start + PAGE_SIZE), totalPages, currentPage: safePage, totalRecords: arr.length };
}

function publicHeader() {
  return `
    <header class="public-topbar">
      <a href="index.html" class="brand"><span class="brandmark">H</span> Hope, Inc. ERP</a>
      <div class="top-actions">
        <a href="login.html" class="btn-secondary">Sign In</a>
        <a href="register.html" class="btn-primary">Register</a>
      </div>
    </header>
  `;
}

function authAside() {
  return `
    <aside class="auth-aside">
      <a href="index.html" class="brand"><span class="brandmark">H</span> Hope, Inc.</a>
      <div class="aside-copy">
        <div class="eyebrow">ERP Management System</div>
        <h1>One workspace.<br>A clearer way<br>to manage.</h1>
        <p>Bring your records, people, and operations together. Built around the way your team works.</p>
      </div>
      <div class="aside-bottom">🔒 Private workspace · Role-based access control</div>
    </aside>
  `;
}

function renderLandingPage() {
  document.body.classList.add('public-page');
  const app = document.getElementById('app');
  if (!app) return;

  app.innerHTML = `
    ${publicHeader()}
    <section class="landing">
      <div class="hero">
        <div>
          <div class="eyebrow">ENTERPRISE RESOURCE PLANNING</div>
          <h1>Run your entire business <span>with confidence</span></h1>
          <p>Hope, Inc. ERP unifies Customer Management, Product Catalog, Human Resources, and Sales into one connected platform with dedicated workspaces for Users, Admins, and Superadmins.</p>
          <div class="hero-actions">
            <a href="login.html" class="btn-primary" style="padding:11px 20px; font-size:14px;">Sign In to Workspace →</a>
            <a href="register.html" class="btn-secondary" style="padding:11px 20px; font-size:14px;">Create an Account</a>
          </div>
        </div>
        <div class="mock-window">
          <div class="mock-head">● ● ● &nbsp; Hope, Inc. ERP Workspace</div>
          <div class="mock-grid">
            ${[['👥 Customers', 'Manage client records & history'], ['📦 Products', 'Catalog SKUs & unit pricing'], ['🪪 Human Resources', 'Employees, jobs & departments'], ['🧾 Sales & Reports', 'Line items, payments & balances']].map(x => `<div class="mock-tile"><b>${x[0]}</b><p class="small-muted">${x[1]}</p></div>`).join('')}
          </div>
        </div>
      </div>
      <section class="modules">
        <h2>Everything you need to grow</h2>
        <p>Core modules. Three role-specific workspaces. One unified database.</p>
        <div class="module-grid">
          ${[['👥', 'Customer Management', 'Track leads, accounts, contacts, and restore deleted records safely.'], ['📦', 'Product Management', 'Maintain product catalog, SKUs, unit pricing, and effective price logs.'], ['🪪', 'Human Resources', 'Employee directory, hiring status, job codes, and departments.'], ['🧾', 'Sales & Payments', 'Create line-item sales orders, record payments, and track balances.']].map(m => `<div class="module-card"><div class="module-icon">${m[0]}</div><b>${m[1]}</b><p class="text-xs" style="color:var(--text-secondary); margin-top:6px;">${m[2]}</p></div>`).join('')}
        </div>
      </section>
    </section>
    <footer class="public-footer">© 2026 Hope, Inc. ERP System · All rights reserved</footer>
  `;
}

function renderAuthPage(mode) {
  document.body.classList.add('public-page');
  const app = document.getElementById('app');
  if (!app) return;

  const urlParams = new URLSearchParams(window.location.search);
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const isRecoveryLink =
    mode === 'forgot' &&
    (hashParams.get('type') === 'recovery' ||
      urlParams.get('type') === 'recovery' ||
      urlParams.get('recovery') === '1' ||
      Boolean(urlParams.get('code')));

  function renderRecoveryForm(prefillEmail = '') {
    app.innerHTML = `
      <div class="auth-layout">
        ${authAside()}
        <section class="auth-main">
          <form class="auth-form" id="recoveryForm">
            <div class="eyebrow">ACCOUNT RECOVERY</div>
            <h2>Create new password</h2>
            <p>Enter your email and choose a new password for your account.</p>

            <div class="field">
              <label>Email address</label>
              <input name="email" id="recEmail" type="email" value="${esc(prefillEmail)}" placeholder="you@company.com" required />
            </div>

            <div class="field">
              <label>New password</label>
              <div class="password-wrapper">
                <input name="new_password" id="newPasswordInput" type="password" minlength="6" required />
                <button type="button" id="toggleNewPassword" class="toggle-eye" title="Show/Hide Password">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                </button>
              </div>
            </div>

            <div class="field">
              <label>Confirm new password ***</label>
              <div class="password-wrapper">
                <input name="confirm_password" id="confirmPasswordInput" type="password" minlength="6" required />
                <button type="button" id="toggleConfirmPassword" class="toggle-eye" title="Show/Hide Password">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                </button>
              </div>
            </div>

            <button class="wide" type="submit" id="updatePwdBtn">Update Password →</button>
            <div id="recoveryFeedback" class="form-error"></div>

            <div class="auth-links">
              <a href="login.html">← Back to sign in</a>
            </div>
            <div class="auth-note">🔒 Your password is securely managed with Supabase Auth.</div>
            <div class="auth-foot"><a href="index.html" style="color:inherit; text-decoration:none;">← Return to Hope, Inc. Home</a></div>
          </form>
        </section>
      </div>
    `;

    const toggleNew = document.getElementById('toggleNewPassword');
    const newInp = document.getElementById('newPasswordInput');
    if (toggleNew && newInp) {
      toggleNew.onclick = () => { newInp.type = newInp.type === 'password' ? 'text' : 'password'; };
    }

    const toggleConfirm = document.getElementById('toggleConfirmPassword');
    const confirmInp = document.getElementById('confirmPasswordInput');
    if (toggleConfirm && confirmInp) {
      toggleConfirm.onclick = () => { confirmInp.type = confirmInp.type === 'password' ? 'text' : 'password'; };
    }

    if (sb && !prefillEmail) {
      sb.auth.getUser().then(({ data }) => {
        if (data?.user?.email) {
          const emailField = document.getElementById('recEmail');
          if (emailField && !emailField.value) emailField.value = data.user.email;
        }
      });
    }

    document.getElementById('recoveryForm').onsubmit = async (e) => {
      e.preventDefault();
      const feedback = document.getElementById('recoveryFeedback');
      const btn = document.getElementById('updatePwdBtn');
      feedback.className = 'form-error';
      feedback.textContent = '';

      if (!sb) { feedback.textContent = 'Supabase client is not initialized.'; return; }

      const newPassword = newInp.value;
      const confirmPassword = confirmInp.value;

      if (newPassword.length < 6) {
        feedback.textContent = 'Password must be at least 6 characters.';
        return;
      }
      if (newPassword !== confirmPassword) {
        feedback.textContent = 'Passwords do not match.';
        return;
      }

      btn.disabled = true;
      try {
        const { error } = await sb.auth.updateUser({ password: newPassword });
        if (error) throw error;

        feedback.className = 'form-success';
        feedback.textContent = 'Password updated successfully! Redirecting to sign in…';
        await sb.auth.signOut();
        setTimeout(() => { window.location.href = 'login.html'; }, 1600);
      } catch (err) {
        feedback.textContent = err.message || 'Unable to update password. Please request a new reset link.';
      } finally {
        btn.disabled = false;
      }
    };
  }

  if (mode === 'forgot' && sb) {
    sb.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        renderRecoveryForm(session?.user?.email || '');
      }
    });
  }

  if (isRecoveryLink) {
    renderRecoveryForm();
    return;
  }

  const configs = {
    login: ['WELCOME TO HOPE', 'Sign in to your workspace', 'Enter your credentials to access your role dashboard.'],
    register: ['CREATE AN ACCOUNT', 'Create an account', 'Join Hope, Inc. ERP. Instant workspace access upon registration.'],
    forgot: ['ACCOUNT RECOVERY', 'Reset your password', 'Enter your account email and we will send you a password reset link.']
  };
  const c = configs[mode];

  app.innerHTML = `
    <div class="auth-layout">
      ${authAside()}
      <section class="auth-main">
        <form class="auth-form" id="authForm">
          <div class="eyebrow">${c[0]}</div>
          <h2>${c[1]}</h2>
          <p>${c[2]}</p>
          ${mode === 'register' ? `<div class="field"><label>First name *</label><input name="first_name" required /></div><div class="field"><label>Last name *</label><input name="last_name" required /></div>` : ''}
          <div class="field"><label>Email address *</label><input name="email" type="email" required /></div>
          ${mode !== 'forgot' ? `
            <div class="field">
              <label>Password *</label>
              <div class="password-wrapper">
                <input name="password" id="passwordInput" type="password" minlength="6" required />
                <button type="button" id="togglePassword" class="toggle-eye" title="Show/Hide Password">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                </button>
              </div>
            </div>
          ` : ''}
          ${mode === 'login' ? `
            <div style="display:flex; justify-content:space-between; align-items:center; font-size:12px; color:var(--text-secondary); margin-top:6px;">
              <label style="display:flex; align-items:center; gap:6px; cursor:pointer;"><input type="checkbox" /> Remember me</label>
              <a href="forgot-password.html" style="color:var(--accent-green); text-decoration:none; font-weight:600;">Forgot password?</a>
            </div>
          ` : ''}
          <button class="wide" type="submit" id="authSubmitBtn">${mode === 'login' ? 'Sign in →' : mode === 'register' ? 'Create Account →' : 'Send Reset Link →'}</button>
          <div id="authFeedback" class="form-error"></div>
          <div class="auth-links">
            ${mode === 'login' ? `Don't have an account? <a href="register.html">Register</a>` : mode === 'register' ? `Already have an account? <a href="login.html">Sign in</a>` : `<a href="login.html">← Back to sign in</a>`}
          </div>
          <div class="auth-note">🔒 Connected to Supabase Auth · Instant registration & role-based routing.</div>
          <div class="auth-foot"><a href="index.html" style="color:inherit; text-decoration:none;">← Return to Hope, Inc. Home</a></div>
        </form>
      </section>
    </div>
  `;

  const togglePassword = document.getElementById('togglePassword');
  const passwordInput = document.getElementById('passwordInput');
  if (togglePassword && passwordInput) {
    togglePassword.onclick = () => { passwordInput.type = passwordInput.type === 'password' ? 'text' : 'password'; };
  }

  document.getElementById('authForm').onsubmit = async (e) => {
    e.preventDefault();
    const feedback = document.getElementById('authFeedback');
    const btn = document.getElementById('authSubmitBtn');
    feedback.className = 'form-error';
    feedback.textContent = '';
    if (!sb) { feedback.textContent = 'Supabase client is not initialized.'; return; }

    const f = new FormData(e.target);
    const email = String(f.get('email') || '').trim();
    const password = String(f.get('password') || '');

    btn.disabled = true;
    try {
      if (mode === 'register') {
        const first = String(f.get('first_name') || '').trim();
        const last = String(f.get('last_name') || '').trim();
        const displayName = `${first} ${last}`.trim();
        const redirectDashboard = window.location.origin + window.location.pathname.replace('register.html', 'user-dashboard.html');

        const { data, error } = await sb.auth.signUp({
          email, password,
          options: { emailRedirectTo: redirectDashboard, data: { first_name: first, last_name: last, display_name: displayName } }
        });
        if (error) throw error;

        if (data?.user) {
          await sb.from('user_profiles').upsert({ id: data.user.id, email, display_name: displayName, role: 'User', status: 'Active' }, { onConflict: 'id' });
        }
        if (data?.session) { window.location.href = 'user-dashboard.html'; return; }

        const { data: loginData, error: loginErr } = await sb.auth.signInWithPassword({ email, password });
        if (!loginErr && loginData?.session) { window.location.href = 'user-dashboard.html'; return; }

        feedback.className = 'form-success';
        feedback.textContent = 'Registration successful! Please check your email inbox and click the confirmation link before signing in.';
        e.target.reset();
      } else if (mode === 'login') {
        const { data, error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;

        const user = data.user;
        let { data: prof } = await sb.from('user_profiles').select('*').eq('id', user.id).single();

        if (!prof) {
          const fallbackName = user.user_metadata?.display_name || email.split('@')[0];
          const { data: createdProf } = await sb.from('user_profiles').upsert({ id: user.id, email: user.email, display_name: fallbackName, role: 'User', status: 'Active' }, { onConflict: 'id' }).select().single();
          prof = createdProf || { role: 'User', status: 'Active' };
        }

        if (prof.status === 'Blocked' || prof.status === 'Deleted') {
          await sb.auth.signOut();
          throw new Error('Your account has been suspended or blocked. Contact Superadmin.');
        }
        window.location.href = getDashboardForRole(prof.role || 'User');
      } else {
        const redirectUrl = window.location.origin + window.location.pathname;
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: redirectUrl });
        if (error) throw error;
        feedback.className = 'form-success';
        feedback.textContent = `A password reset link has been sent to ${email}. Please check your email inbox and click the link to create a new password.`;
        showToast('Password reset email sent!');
        e.target.reset();
      }
    } catch (err) {
      feedback.textContent = err.message || 'Authentication failed.';
    } finally {
      btn.disabled = false;
    }
  };
}

async function authenticateWorkspace(page) {
  if (!sb) { window.location.href = 'login.html'; return false; }
  const { data: { session } } = await sb.auth.getSession();
  if (!session || !session.user) { window.location.href = 'login.html'; return false; }

  db.authUser = session.user;
  let { data: prof } = await sb.from('user_profiles').select('*').eq('id', session.user.id).single();

  if (!prof) {
    const fallbackName = session.user.user_metadata?.display_name || session.user.email.split('@')[0];
    const { data: inserted } = await sb.from('user_profiles').upsert({ id: session.user.id, email: session.user.email, display_name: fallbackName, role: 'User', status: 'Active' }, { onConflict: 'id' }).select().single();
    prof = inserted || { id: session.user.id, email: session.user.email, display_name: fallbackName, role: 'User', status: 'Active' };
  }

  if (prof.status === 'Blocked' || prof.status === 'Deleted') {
    await sb.auth.signOut();
    window.location.href = 'login.html';
    return false;
  }

  db.userProfile = prof;
  db.currentRole = prof.role || 'User';

  const allowedPages = ROLE_ALLOWED_PAGES[db.currentRole] || ROLE_ALLOWED_PAGES.User;
  if (!allowedPages.includes(page)) {
    window.location.href = getDashboardForRole(db.currentRole);
    return false;
  }

  if (db.currentRole === 'User') {
    const mods = new Set(['dashboard', 'customers', 'products', 'sales', 'reports']);
    const p = prof.permissions;
    const configured = p && typeof p === 'object' && Object.keys(p).length > 0;
    const visible = (g, dflt) => { if (!configured) return dflt; const m = moduleOn(p, g); return m === null ? dflt : m; };
    if (!visible('customer_mgmt', true)) mods.delete('customers');
    if (!visible('product_mgmt', true)) mods.delete('products');
    if (!visible('sales_mgmt', true)) mods.delete('sales');
    const reportsGroup = USER_RIGHTS_GROUPS.find(g => g.id === 'reports_mgmt');
    const anyReport = configured && reportsGroup.items.some(i => p.reports_mgmt?.[i] === true);
    if (!visible('reports_mgmt', false) || !anyReport) mods.delete('reports');
    db.userGrantedModules = Array.from(mods);
  }
  return true;
}

async function signOutUser() {
  if (sb) await sb.auth.signOut();
  window.location.href = 'index.html';
}

function hasRight(groupKey, rightLabel) {
  if (db.currentRole === 'Superadmin' || db.currentRole === 'Admin') return true;
  return userCan(groupKey, rightLabel);
}

async function syncFromSupabase() {
  if (!sb) return;
  try {
    const [
      { data: custs }, { data: prods }, { data: ph }, { data: depts },
      { data: jobs }, { data: emps }, { data: sales }, { data: items },
      { data: pays }, { data: profs }
    ] = await Promise.all([
      sb.from('customers').select('*').order('created_at', { ascending: false }),
      sb.from('products').select('*').order('created_at', { ascending: false }),
      sb.from('price_history').select('*').order('created_at', { ascending: false }),
      sb.from('departments').select('*').order('created_at', { ascending: true }),
      sb.from('jobs').select('*').order('created_at', { ascending: true }),
      sb.from('employees').select('*').order('created_at', { ascending: false }),
      sb.from('sales').select('*').order('created_at', { ascending: true }),
      sb.from('sale_items').select('*'),
      sb.from('payments').select('*').order('created_at', { ascending: false }),
      sb.from('user_profiles').select('*').order('created_at', { ascending: false })
    ]);

    const jhRes = await sb.from('job_history').select('*').order('effective_date', { ascending: false });
    db.jobHistory = (jhRes.data || []).map(h => ({
      id: h.id, employeeId: h.employee_id, jobId: h.job_id, departmentId: h.department_id, effectiveDate: h.effective_date,
      salary: Number(h.salary || 0), status: h.status === 'Inactive' ? 'Inactive' : 'Active', stampInfo: makeStamp(h, h.status === 'Inactive')
    }));

    db.customers = (custs || []).map((c, idx) => ({
      id: c.id, code: `C-${String(idx + 1).padStart(3, '0')}`, name: c.customer_name, company: c.company_name,
      email: c.email, phone: c.phone, street: c.street_address, city: c.city, state: c.province, postal: c.postal_code,
      notes: c.notes, status: c.is_deleted ? 'Deleted' : (c.status || 'Active'), deletedOn: c.is_deleted ? (c.created_at || '').slice(0, 10) : null,
      address: [c.street_address, c.city, c.province].filter(Boolean).join(', '), payTerms: c.pay_terms || c.payment_terms || c.terms || '',
      stampInfo: makeStamp(c, !!c.is_deleted)
    }));

    db.products = (prods || []).map(p => ({
      id: p.id, code: shortId(p.id, 'PROD'), name: p.product_name, sku: p.sku, category: p.category,
      unitMeasure: p.unit, status: p.status || 'Active', unitPrice: Number(p.unit_price || 0), effectiveDate: p.effective_date || (p.created_at || '').slice(0, 10), description: p.description,
      stampInfo: makeStamp(p, (p.status || 'Active') !== 'Active')
    }));

    db.priceHistory = (ph || []).map(h => {
      const diff = Number(h.new_price) - Number(h.previous_price || 0);
      const pct = h.previous_price > 0 ? ` (${diff >= 0 ? '+' : ''}${((diff / h.previous_price) * 100).toFixed(1)}%)` : '';
      return {
        id: h.id, productId: h.product_id, effectiveDate: h.effective_date, prevPrice: Number(h.previous_price || 0),
        newPrice: Number(h.new_price || 0), change: `${diff >= 0 ? '+' : ''}₱${Math.abs(diff).toFixed(2)}${pct}`, changedBy: h.changed_by || 'Admin',
        status: h.status === 'Inactive' ? 'Inactive' : 'Active', stampInfo: makeStamp(h, h.status === 'Inactive')
      };
    });

    db.departments = (depts || []).map((d, idx) => ({
      id: d.id, code: `DEP-${String(idx + 1).padStart(3, '0')}`, name: d.department_name, description: d.description || 'Organizational department', status: d.status || 'Active', stamp: (d.created_at || '').slice(0, 10), stampInfo: makeStamp(d, (d.status || 'Active') !== 'Active')
    }));

    db.jobs = (jobs || []).map((j, idx) => ({
      id: j.id, code: `JOB-${String(idx + 1).padStart(3, '0')}`, title: j.job_title, departmentId: j.department_id, description: j.description || j.job_title, status: j.status || 'Active', stamp: (j.created_at || '').slice(0, 10), stampInfo: makeStamp(j, (j.status || 'Active') !== 'Active')
    }));

    db.employees = (emps || []).map((e, idx) => ({
      id: e.id, code: `E-${String(idx + 1).padStart(3, '0')}`, firstName: e.first_name, lastName: e.last_name, email: e.email, phone: e.phone,
      gender: e.gender, birthDate: e.birth_date, hireDate: e.hire_date, sepDate: e.sep_date, departmentId: e.department_id, jobId: e.job_id, status: e.status || 'Active', stamp: (e.created_at || '').slice(0, 10), stampInfo: makeStamp(e, (e.status || 'Active') !== 'Active')
    }));

    db.saleItems = items || [];
    db.sales = (sales || []).map((s, idx) => {
      const sItems = db.saleItems.filter(i => i.sale_id === s.id).map(i => {
        const prod = db.products.find(p => p.id === i.product_id);
        const lineOff = i.status === 'Inactive';
        return { id: i.id, productId: i.product_id, productName: prod ? prod.name : 'Product', qty: Number(i.quantity), unitPrice: Number(i.unit_price), total: Number(i.line_total), status: lineOff ? 'Inactive' : 'Active', stampInfo: makeStamp(i, lineOff) };
      });
      const isInactive = s.status === 'Inactive' || s.is_deleted === true;
      return {
        id: s.id, code: `T-${String(idx + 1).padStart(3, '0')}`, customerId: s.customer_id, employeeId: s.employee_id || null,
        date: s.sale_date, items: sItems, total: Number(s.total_amount || 0), balance: Number(s.balance || 0),
        paymentStatus: s.payment_status, status: isInactive ? 'Inactive' : 'Active',
        stampAction: isInactive ? 'DELETED' : (s.updated_at && s.updated_at !== s.created_at ? 'EDITED' : 'CREATED'),
        stampBy: s.updated_by || s.created_by || 'system',
        stampTime: formatStampTimestamp(s.updated_at || s.created_at)
      };
    });

    db.payments = (pays || []).map(p => ({
      id: p.id, code: shortId(p.id, 'PAY'), saleId: p.sale_id, date: p.payment_date, method: p.method, reference: p.reference, amount: Number(p.amount || 0), notes: p.notes
    }));

    db.accounts = (profs || []).map(u => {
      const parts = (u.display_name || '').split(' ');
      if (u.permissions) db.permissions[u.id] = u.permissions;
      return {
        id: u.id, code: shortId(u.id, 'ACC'), firstName: parts[0] || u.display_name || 'User', lastName: parts.slice(1).join(' '),
        username: u.display_name || u.email, email: u.email, role: u.role || 'User', status: u.status || 'Active', stamp: (u.created_at || '').slice(0, 10)
      };
    });
  } catch (err) {
    console.error('Supabase sync error:', err);
    showToast('Error loading data from Supabase.');
  }
}

function getModuleCount(modId) {
  if (modId === 'customers') return db.customers.filter(c => c.status === 'Active').length;
  if (modId === 'products') return db.products.length;
  if (modId === 'hr') return db.employees.length + db.jobs.length + db.departments.length;
  if (modId === 'sales') return db.sales.filter(s => s.status === 'Active').length;
  if (modId === 'reports') return db.payments.length;
  if (modId === 'users') return db.accounts.filter(a => a.status !== 'Deleted').length;
  return 0;
}

function renderModuleDirectory(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;
  const role = db.currentRole;

  let visibleModules = SYSTEM_MODULES;
  if (role === 'User') visibleModules = SYSTEM_MODULES.filter(m => db.userGrantedModules.includes(m.id));
  else if (role === 'Admin') visibleModules = SYSTEM_MODULES;

  container.innerHTML = visibleModules.map(m => `
    <div class="module-card">
      <div>
        <div class="flex items-center justify-between mb-2">
          <a href="${m.href}" class="flex items-center gap-2 font-bold text-sm text-inherit no-underline hover:underline">
            <span>${m.icon}</span><span>${m.title}</span>
          </a>
          <span class="badge-count">${getModuleCount(m.id)} records</span>
        </div>
        <p class="text-xs mb-3 leading-relaxed" style="color:var(--text-secondary);">${m.summary}</p>
      </div>
      <div class="flex flex-wrap gap-1.5 pt-2 border-t" style="border-color:var(--border-color);">
        ${m.subpages.map(sp => `<a href="${sp.href}" class="btn-secondary text-[11px] py-1 px-2.5">${sp.label}</a>`).join('')}
      </div>
    </div>
  `).join('');
}

function initShell(activeNav, breadcrumbText) {
  const role = db.currentRole;
  const dashHref = getDashboardForRole(role);
  const userName = db.userProfile?.display_name || db.authUser?.email || role;

  document.querySelectorAll('.org-name-display').forEach(el => el.textContent = db.settings.orgName);
  const bc = document.getElementById('topbar-breadcrumb');
  if (bc) bc.textContent = breadcrumbText;

  document.querySelectorAll('a.btn-secondary').forEach(link => {
    if (link.textContent.trim().toLowerCase() === '← back to dashboard') link.href = dashHref;
  });

  const roleSelect = document.getElementById('role-switcher');
  if (roleSelect) {
    if (role === 'Superadmin') {
      roleSelect.value = 'Superadmin';
      roleSelect.onchange = (e) => { window.location.href = getDashboardForRole(e.target.value); };
    } else {
      const badge = document.createElement('span');
      badge.className = 'badge-count';
      badge.textContent = `${role} · ${userName}`;
      roleSelect.replaceWith(badge);
    }
  }

  const sidebar = document.querySelector('aside.sidebar');
  if (sidebar) {
    const workspaceItems = [
      { id: 'dashboard', label: 'Dashboard', icon: ICONS.dashboard, href: dashHref },
      { id: 'customers', label: 'Customers', icon: ICONS.customers, href: 'customers.html' },
      { id: 'products', label: 'Products', icon: ICONS.products, href: 'products.html' },
      { id: 'hr', label: 'Human Resources', icon: ICONS.hr, href: 'human-resources.html' },
      { id: 'sales', label: 'Sales', icon: ICONS.sales, href: 'sales.html' },
      { id: 'reports', label: 'Reports', icon: ICONS.reports, href: 'reports.html' }
    ];

    const adminItems = [
      { id: 'users', label: 'User Management', icon: ICONS.users, href: 'roles-access.html' },
      { id: 'settings', label: 'System Settings', icon: ICONS.settings, href: 'superadmin-dashboard.html#settings' }
    ];

    const isUser = role === 'User';
    const isAdmin = role === 'Admin';
    const USER_NAV = ['dashboard', 'customers', 'products', 'sales', 'reports'];
    const visibleWorkspace = isUser ? workspaceItems.filter(i => USER_NAV.includes(i.id) && db.userGrantedModules.includes(i.id)) : workspaceItems;

    sidebar.innerHTML = `
      <div>
        <div class="brand-box">
          <div class="brand-logo">H</div>
          <div>
            <div class="brand-title org-name-display">${esc(db.settings.orgName)}</div>
            <div class="brand-subtitle">${role.toUpperCase()} WORKSPACE</div>
          </div>
        </div>
        <div class="nav-section-label">WORKSPACE</div>
        <nav>
          ${visibleWorkspace.map(item => `<a href="${item.href}" class="nav-item ${activeNav === item.id ? 'active' : ''}"><span class="flex items-center gap-3">${item.icon}<span>${item.label}</span></span></a>`).join('')}
        </nav>
        ${!isUser ? `
          <div class="nav-section-label" style="margin-top: 22px;">ADMINISTRATION</div>
          <nav>
            ${adminItems.map(item => {
              if (isAdmin && item.id === 'settings') return '';
              return `<a href="${item.href}" class="nav-item ${activeNav === item.id ? 'active' : ''}"><span class="flex items-center gap-3">${item.icon}<span>${item.label}</span></span></a>`;
            }).join('')}
          </nav>
        ` : ''}
      </div>
      <div class="sidebar-footer">
        <div class="text-xs font-semibold text-white mb-0.5 truncate">${esc(userName)}</div>
        <div class="text-[11px] opacity-70 mb-3">Signed in as ${esc(role)}</div>
        <button type="button" id="btn-sidebar-signout" class="nav-item text-xs p-1.5" style="background:rgba(255,255,255,0.08);">
          <span class="flex items-center gap-2.5">${ICONS.signout}<span>Sign out</span></span>
        </button>
      </div>
    `;
    sidebar.querySelectorAll('a.nav-item').forEach(a => a.addEventListener('click', (ev) => {
      const href = a.getAttribute('href') || '';
      if (ev.defaultPrevented || ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.shiftKey || !href || href.includes('#')) return;
      PageLoader.show('Loading ' + a.textContent.trim() + '…');
    }));
    const signoutBtn = document.getElementById('btn-sidebar-signout');
    if (signoutBtn) signoutBtn.onclick = signOutUser;
  }
}

function openEditSaleModal(sale, onSavedCallback) {
  const canEdit = db.currentRole === 'Admin' || db.currentRole === 'Superadmin' || hasRight('sales_mgmt', 'Edit Sale');
  if (!canEdit) { showToast('Access denied: Customers cannot edit sales.'); return; }

  let modalItems = sale.items.map(i => ({ ...i }));
  const custOptions = db.customers.filter(c => c.status === 'Active' || c.id === sale.customerId).map(c => `<option value="${c.id}" ${c.id === sale.customerId ? 'selected' : ''}>${c.code} — ${esc(c.name)}</option>`).join('');
  const empOptions = `<option value="">Unassigned</option>` + db.employees.map(e => `<option value="${e.id}" ${e.id === sale.employeeId ? 'selected' : ''}>${e.code} — ${esc(e.firstName)} ${esc(e.lastName)}</option>`).join('');
  const prodOptions = `<option value="">Select product to add</option>` + db.products.map(p => `<option value="${p.id}" data-price="${p.unitPrice}">${esc(p.name)} (₱${Number(p.unitPrice).toFixed(2)})</option>`).join('');

  document.getElementById('modal-root').innerHTML = `
    <div class="modal-backdrop" onclick="this.remove()">
      <div class="modal-card" style="max-width:660px; width:95%;" onclick="event.stopPropagation()">
        <div class="flex justify-between items-start mb-4 pb-3 border-b" style="border-color:var(--border-color);">
          <div><h3 class="text-lg font-bold">Edit Sale — ${esc(sale.code)}</h3><p class="text-xs" style="color:var(--text-secondary);">Admin & Superadmin access only.</p></div>
          <button type="button" class="text-sm px-2 py-1" onclick="document.getElementById('modal-root').innerHTML=''">✕</button>
        </div>
        <form id="modal-edit-sale-form">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-4">
            <div><label class="form-label">Customer *</label><select id="m-sale-cust" required class="form-input">${custOptions}</select></div>
            <div><label class="form-label">Sales Date *</label><input type="date" id="m-sale-date" value="${sale.date}" required class="form-input" /></div>
            <div><label class="form-label">Employee</label><select id="m-sale-emp" class="form-input">${empOptions}</select></div>
            <div><label class="form-label">Status</label><select id="m-sale-status" class="form-input"><option value="Active" ${sale.status === 'Active' ? 'selected' : ''}>Active</option><option value="Inactive" ${sale.status === 'Inactive' ? 'selected' : ''}>Inactive</option></select></div>
          </div>
          <div class="mb-3">
            <label class="form-label">Line Items</label>
            <div class="border rounded-lg overflow-hidden mb-2" style="border-color:var(--border-color);">
              <table class="erp-table"><thead><tr><th>Product</th><th>Qty</th><th>Unit Price</th><th>Total</th><th>Action</th></tr></thead><tbody id="m-sale-items-tbody"></tbody></table>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
              <div class="sm:col-span-2"><select id="m-add-prod" class="form-input text-xs">${prodOptions}</select></div>
              <div><input type="number" id="m-add-qty" min="1" placeholder="Qty" class="form-input text-xs" /></div>
              <div><button type="button" id="m-btn-add-item" class="btn-secondary w-full justify-center text-xs">+ Add Item</button></div>
            </div>
          </div>
          <div class="flex justify-between items-center pt-3 border-t" style="border-color:var(--border-color);">
            <div class="text-sm font-bold">Updated Total: ₱<span id="m-sale-total">0.00</span></div>
            <div class="flex gap-2">
              <button type="button" class="btn-secondary text-xs" onclick="document.getElementById('modal-root').innerHTML=''">Cancel</button>
              <button type="submit" class="btn-primary text-xs">✓ Save Changes</button>
            </div>
          </div>
        </form>
      </div>
    </div>
  `;

  HopeCalendar.enhance(document.getElementById('modal-root'));

  function renderModalItems() {
    const tbody = document.getElementById('m-sale-items-tbody');
    tbody.innerHTML = modalItems.length === 0
      ? `<tr><td colspan="5" class="text-center text-xs py-4">No line items. Add at least one item.</td></tr>`
      : modalItems.map((it, idx) => `
        <tr>
          <td class="font-semibold">${esc(it.productName)}</td>
          <td><input type="number" min="1" value="${it.qty}" data-idx="${idx}" class="m-item-qty form-input py-1 px-2 text-xs" style="width:70px;" /></td>
          <td>₱${Number(it.unitPrice).toFixed(2)}</td>
          <td class="font-semibold">₱${Number(it.total).toFixed(2)}</td>
          <td><button type="button" data-idx="${idx}" class="m-item-del text-xs text-red-600 hover:underline">Remove</button></td>
        </tr>`).join('');

    const newTotal = modalItems.reduce((sum, x) => sum + Number(x.total), 0);
    document.getElementById('m-sale-total').textContent = newTotal.toFixed(2);

    tbody.querySelectorAll('.m-item-qty').forEach(inp => {
      inp.onchange = (e) => {
        const idx = parseInt(e.target.dataset.idx, 10);
        const q = Math.max(1, parseFloat(e.target.value) || 1);
        modalItems[idx].qty = q;
        modalItems[idx].total = q * modalItems[idx].unitPrice;
        renderModalItems();
      };
    });

    tbody.querySelectorAll('.m-item-del').forEach(btn => {
      btn.onclick = (e) => { modalItems.splice(parseInt(e.target.dataset.idx, 10), 1); renderModalItems(); };
    });
  }

  document.getElementById('m-btn-add-item').onclick = () => {
    const pSel = document.getElementById('m-add-prod');
    const pid = pSel.value;
    const qty = parseFloat(document.getElementById('m-add-qty').value) || 1;
    if (!pid) return showToast('Select a product first.');
    const prod = db.products.find(p => p.id === pid);
    if (!prod) return;
    modalItems.push({ productId: pid, productName: prod.name, qty, unitPrice: Number(prod.unitPrice), total: qty * Number(prod.unitPrice) });
    pSel.value = ''; document.getElementById('m-add-qty').value = '';
    renderModalItems();
  };

  document.getElementById('modal-edit-sale-form').onsubmit = async (e) => {
    e.preventDefault();
    if (modalItems.length === 0) return showToast('A sale must have at least one line item.');

    const updatedCustId = document.getElementById('m-sale-cust').value || null;
    const updatedEmpId = document.getElementById('m-sale-emp').value || null;
    const updatedDate = HopeCalendar.getISO('m-sale-date') || sale.date;
    const updatedStatusVal = document.getElementById('m-sale-status').value;
    const updatedTotal = modalItems.reduce((sum, x) => sum + Number(x.total), 0);
    const paidSoFar = db.payments.filter(p => p.saleId === sale.id).reduce((sum, p) => sum + Number(p.amount), 0);
    const updatedBalance = Math.max(0, updatedTotal - paidSoFar);
    const updatedPayStatus = updatedBalance === 0 ? 'Paid' : paidSoFar > 0 ? 'Partial' : 'Unpaid';
    const editorName = db.userProfile?.display_name || db.currentRole;

    const { error: saleErr } = await sb.from('sales').update({
      customer_id: updatedCustId, sale_date: updatedDate, total_amount: updatedTotal, balance: updatedBalance, payment_status: updatedPayStatus
    }).eq('id', sale.id);

    if (saleErr) return showToast('Error updating sale: ' + saleErr.message);

    await sb.from('sales').update({ employee_id: updatedEmpId, status: updatedStatusVal, updated_by: editorName, updated_at: new Date().toISOString() }).eq('id', sale.id);
    await sb.from('sale_items').delete().eq('sale_id', sale.id);
    await sb.from('sale_items').insert(modalItems.map(i => ({ sale_id: sale.id, product_id: i.productId, quantity: i.qty, unit_price: i.unitPrice, line_total: i.total })));

    addLog('Sale edited', `${sale.code} (₱${updatedTotal.toFixed(2)})`);
    document.getElementById('modal-root').innerHTML = '';
    await syncFromSupabase();
    if (typeof onSavedCallback === 'function') onSavedCallback();
    showToast('Sale updated successfully.');
  };

  renderModalItems();
}

// =========================================================
// MAIN APPLICATION BOOTSTRAP
// =========================================================
document.addEventListener('DOMContentLoaded', async () => {
  loadLocalSettings();
  const page = document.body.dataset.page || 'landing';

  if (page === 'landing') { renderLandingPage(); return; }
  if (['login', 'register', 'forgot'].includes(page)) { renderAuthPage(page); return; }

  PageLoader.show('Loading workspace…');
  const authorized = await authenticateWorkspace(page);
  if (!authorized) return;

  await syncFromSupabase();
  HopeCalendar.enhance(document);

  // =========================================================
  // USER DASHBOARD
  // =========================================================
  if (page === 'user-dashboard') {
    initShell('dashboard', 'Dashboard');
    const fullName = db.userProfile?.display_name || (db.authUser?.email || '').split('@')[0] || 'there';
    const firstName = String(fullName).trim().split(/\s+/)[0];
    document.getElementById('user-dash-heading').textContent = `Welcome back, ${firstName}!`;
    const activeSales = db.sales.filter(s => s.status === 'Active');
    document.getElementById('u-kpi-customers').textContent = db.customers.filter(c => c.status === 'Active').length;
    document.getElementById('u-kpi-products').textContent = db.products.filter(p => (p.status || 'Active') === 'Active').length;
    document.getElementById('u-kpi-orders').textContent = activeSales.filter(s => Number(s.balance) > 0).length;
    document.getElementById('u-kpi-revenue').textContent = '₱' + activeSales.reduce((sum, s) => sum + Number(s.total), 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  // =========================================================
  // ADMIN DASHBOARD
  // =========================================================
  if (page === 'admin-dashboard') {
    initShell('dashboard', 'Admin Dashboard');
    renderModuleDirectory('admin-modules-grid');
    document.getElementById('kpi-customers').textContent = db.customers.filter(c => c.status === 'Active').length;
    document.getElementById('kpi-products').textContent = db.products.length;
    document.getElementById('kpi-employees').textContent = db.employees.filter(e => e.status === 'Active').length;
    document.getElementById('kpi-sales').textContent = db.sales.filter(s => s.status === 'Active').length;

    if (db.sales.length > 0) {
      document.getElementById('sales-overview-body').innerHTML = db.sales.slice(0, 4).map(s => {
        const cust = db.customers.find(c => c.id === s.customerId);
        return `<div class="flex justify-between text-xs py-2 border-b text-left" style="border-color:var(--border-color);"><span><strong>${s.code}</strong> · ${cust ? esc(cust.name) : 'Customer'} (${HopeCalendar.formatDisplay(s.date)})</span><strong>₱${Number(s.total).toFixed(2)}</strong></div>`;
      }).join('');
    }
    if (db.products.length > 0) {
      document.getElementById('product-activity-body').innerHTML = db.products.slice(0, 4).map(p =>
        `<div class="flex justify-between text-xs py-2 border-b text-left" style="border-color:var(--border-color);"><span><strong>${esc(p.name)}</strong> (${esc(p.sku || p.code)})</span><strong>₱${Number(p.unitPrice).toFixed(2)}</strong></div>`
      ).join('');
    }
    document.getElementById('activity-count').textContent = `${db.activityLog.length} entries`;
    if (db.activityLog.length > 0) {
      document.getElementById('recent-activity-list').innerHTML = db.activityLog.slice(0, 5).map(a =>
        `<div class="flex justify-between text-xs py-2 border-b text-left" style="border-color:var(--border-color);"><span><strong>${esc(a.action)}:</strong> ${esc(a.detail)}</span><span style="color:var(--text-muted);">${a.time}</span></div>`
      ).join('');
    }

    document.getElementById('btn-add-new').onclick = () => {
      document.getElementById('modal-root').innerHTML = `
        <div class="modal-backdrop" onclick="this.remove()">
          <div class="modal-card" onclick="event.stopPropagation()">
            <div class="flex justify-between items-center mb-3"><h3 class="text-base font-bold">Add New Record</h3><button onclick="document.getElementById('modal-root').innerHTML=''">✕</button></div>
            <p class="text-xs mb-4" style="color:var(--text-secondary);">Choose a module to create a manual record:</p>
            <div class="grid gap-2">
              <a href="customer-details.html" class="btn-secondary justify-between"><span>Customer</span><span>→</span></a>
              <a href="product-details.html" class="btn-secondary justify-between"><span>Product</span><span>→</span></a>
              <a href="human-resources.html?tab=employees" class="btn-secondary justify-between"><span>Employee (HR)</span><span>→</span></a>
              <a href="sales.html?new=1" class="btn-secondary justify-between"><span>New Sale</span><span>→</span></a>
            </div>
          </div>
        </div>`;
    };
  }

  // =========================================================
  // SUPERADMIN DASHBOARD
  // =========================================================
  if (page === 'superadmin-dashboard') {
    initShell('dashboard', 'Superadmin Dashboard');
    renderModuleDirectory('sa-modules-grid');

    let activeTab = 'all', currentPage = 1, selectedIds = [];
    document.getElementById('set-org-name').value = db.settings.orgName;
    document.getElementById('set-record-entry').value = db.settings.recordEntry;
    document.getElementById('set-timeout').value = db.settings.sessionTimeout;
    document.getElementById('set-default-role').value = db.settings.defaultRole;
    document.getElementById('set-show-stamp').checked = db.settings.showStatusStamp;
    document.getElementById('set-retain-deleted').checked = db.settings.retainDeleted;

    function renderSA() {
      const admins = db.accounts.filter(a => a.role === 'Admin' && a.status !== 'Deleted');
      const users = db.accounts.filter(a => a.role === 'User' && a.status !== 'Deleted');
      const deletedAccs = db.accounts.filter(a => a.status === 'Deleted');
      const totalSys = db.customers.length + db.products.length + db.employees.length + db.sales.length;
      const totalDel = db.customers.filter(c => c.status === 'Deleted').length + deletedAccs.length;

      document.getElementById('sa-kpi-admins').textContent = admins.length;
      document.getElementById('sa-kpi-users').textContent = users.length;
      document.getElementById('sa-kpi-records').textContent = totalSys;
      document.getElementById('sa-kpi-deleted').textContent = totalDel;
      document.getElementById('sa-deleted-summary').textContent = `${totalDel} deleted records · All modules`;

      const tabs = document.querySelectorAll('#sa-account-tabs .tab-btn');
      tabs[0].textContent = `All accounts (${db.accounts.filter(a => a.status !== 'Deleted').length})`;
      tabs[1].textContent = `Admins (${admins.length})`;
      tabs[2].textContent = `Users (${users.length})`;
      tabs[3].textContent = `Deleted accounts (${deletedAccs.length})`;

      let list = db.accounts;
      if (activeTab === 'all') list = db.accounts.filter(a => a.status !== 'Deleted');
      else if (activeTab === 'Admin') list = admins;
      else if (activeTab === 'User') list = users;
      else if (activeTab === 'Deleted') list = deletedAccs;

      const q = document.getElementById('sa-acc-search').value.toLowerCase();
      list = list.filter(a => (a.username || '').toLowerCase().includes(q) || (a.email || '').toLowerCase().includes(q));
      document.getElementById('sa-acc-badge').textContent = `${list.length} records`;

      const pg = paginate(list, currentPage);
      document.querySelectorAll('.col-status-stamp').forEach(el => el.style.display = db.settings.showStatusStamp ? '' : 'none');

      const tbody = document.getElementById('sa-accounts-tbody');
      tbody.innerHTML = pg.slice.length === 0
        ? `<tr><td colspan="7"><div class="empty-state-box"><div class="empty-icon-box">👤</div><div class="text-xs font-semibold mb-1">No accounts in database yet.</div></div></td></tr>`
        : pg.slice.map(a => `
          <tr>
            <td><input type="checkbox" class="sa-row-cb" data-id="${a.id}" ${selectedIds.includes(a.id) ? 'checked' : ''} /></td>
            <td>${a.code}</td><td class="font-semibold">${esc(a.username)}</td><td>${esc(a.email || '—')}</td>
            <td><span class="badge-count">${esc(a.role)}</span></td>
            <td style="display:${db.settings.showStatusStamp ? '' : 'none'}">${esc(a.status)}</td>
            <td style="display:${db.settings.showStatusStamp ? '' : 'none'}">${esc(a.stamp)}</td>
          </tr>`).join('');

      document.getElementById('sa-page-label').textContent = list.length === 0 ? 'No pages' : `Page ${pg.currentPage} of ${pg.totalPages}`;
      document.getElementById('sa-prev-page').disabled = pg.currentPage <= 1;
      document.getElementById('sa-next-page').disabled = pg.currentPage >= pg.totalPages;
      document.getElementById('sa-btn-delete').disabled = selectedIds.length === 0;

      document.querySelectorAll('.sa-row-cb').forEach(cb => {
        cb.onchange = (e) => {
          selectedIds = e.target.checked ? [...selectedIds, e.target.dataset.id] : selectedIds.filter(x => x !== e.target.dataset.id);
          renderSA();
        };
      });
    }

    document.querySelectorAll('#sa-account-tabs .tab-btn').forEach(btn => {
      btn.onclick = () => {
        document.querySelectorAll('#sa-account-tabs .tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        activeTab = btn.dataset.tab; currentPage = 1; selectedIds = []; renderSA();
      };
    });
    document.getElementById('sa-acc-search').oninput = () => { currentPage = 1; renderSA(); };
    document.getElementById('sa-prev-page').onclick = () => { currentPage--; renderSA(); };
    document.getElementById('sa-next-page').onclick = () => { currentPage++; renderSA(); };
    document.getElementById('sa-btn-delete').onclick = async () => {
      await sb.from('user_profiles').update({ status: 'Deleted' }).in('id', selectedIds);
      selectedIds = []; await syncFromSupabase(); renderSA(); showToast('Selected accounts moved to deleted.');
    };
    document.getElementById('btn-save-settings').onclick = () => {
      db.settings.orgName = document.getElementById('set-org-name').value || 'Hope, Inc.';
      db.settings.recordEntry = document.getElementById('set-record-entry').value;
      db.settings.sessionTimeout = document.getElementById('set-timeout').value;
      db.settings.defaultRole = document.getElementById('set-default-role').value;
      db.settings.showStatusStamp = document.getElementById('set-show-stamp').checked;
      db.settings.retainDeleted = document.getElementById('set-retain-deleted').checked;
      saveLocalSettings();
      initShell('dashboard', 'Superadmin Dashboard');
      renderSA();
      showToast('System settings saved.');
    };
    renderSA();
  }

  // =========================================================
  // SALES MANAGEMENT (User view = plain; Admin / Superadmin = Status, Stamp, Restore)
  // =========================================================
  if (page === 'sales') {
    initShell('sales', 'Sales Management');
    const isUser = db.currentRole === 'User';
    const sr = (label) => !isUser || userCan('sales_mgmt', label);
    const canAdd = sr('Add Sale'), canView = sr('View Sale Details'), canEdit = sr('Edit Sale'), canDel = sr('Delete Sale');
    const canAddLine = sr('Add Sale Detail'), canEditLine = sr('Edit Sale Detail'), canDelLine = sr('Delete Sale Detail');
    const closeModal = () => { document.getElementById('modal-root').innerHTML = ''; };
    const money = (n) => '₱' + Number(n || 0).toFixed(2);
    const editor = () => db.userProfile?.display_name || db.currentRole;
    const custLabel = (id) => { const c = db.customers.find(x => x.id === id); return c ? `${c.code} — ${c.name}` : '—'; };
    const empLabel = (id) => { const e = db.employees.find(x => x.id === id); return e ? `${e.code} — ${e.firstName} ${e.lastName}` : '—'; };
    const prodLabel = (id, fallback) => { const p = db.products.find(x => x.id === id); return p ? `${p.code} — ${p.name}` : (fallback || 'Product'); };
    let reg;

    // ---------- New Sale (transaction header) ----------
    function openNewSale() {
      const nextCode = `T-${String(db.sales.length + 1).padStart(3, '0')}`;
      const today = new Date().toISOString().slice(0, 10);
      const custOptions = db.customers.filter(c => c.status === 'Active').map(c => `<option value="${c.id}">${esc(c.code)} — ${esc(c.name)}</option>`).join('');
      const empOptions = db.employees.filter(e => e.status === 'Active').map(e => `<option value="${e.id}">${esc(e.code)} — ${esc(e.firstName)} ${esc(e.lastName)}</option>`).join('');
      document.getElementById('modal-root').innerHTML = `
        <div class="modal-backdrop" onclick="this.remove()">
          <div class="modal-card" style="max-width:380px; width:95%;" onclick="event.stopPropagation()">
            <div class="flex justify-between items-start mb-4">
              <div><h3 class="text-lg font-bold">New Sale</h3><p class="text-xs" style="color:var(--text-secondary);">Transaction header</p></div>
              <button type="button" class="text-sm px-2 py-1" id="ns-close">✕</button>
            </div>
            <form id="ns-form">
              <div class="grid grid-cols-1 gap-3.5 mb-4">
                <div><label class="form-label">Transaction No.</label><input type="text" value="${nextCode}" disabled class="form-input" /></div>
                <div><label class="form-label">Sales Date *</label><input type="date" id="ns-date" value="${today}" required class="form-input" /></div>
                <div><label class="form-label">Customer *</label><select id="ns-cust" required class="form-input"><option value="">Select customer</option>${custOptions}</select></div>
                <div><label class="form-label">Employee (Salesperson)</label><select id="ns-emp" class="form-input"><option value="">Select employee</option>${empOptions}</select></div>
              </div>
              <button type="submit" class="btn-primary w-full mb-2" style="width:100%;">Save Sale</button>
              <button type="button" class="btn-secondary w-full" style="width:100%;" id="ns-cancel">Cancel</button>
            </form>
          </div>
        </div>`;
      HopeCalendar.enhance(document.getElementById('modal-root'));
      document.getElementById('ns-close').onclick = closeModal;
      document.getElementById('ns-cancel').onclick = closeModal;
      document.getElementById('ns-form').onsubmit = async (e) => {
        e.preventDefault();
        const custId = document.getElementById('ns-cust').value;
        const empId = document.getElementById('ns-emp').value;
        const date = HopeCalendar.getISO('ns-date') || today;
        if (!custId) return showToast('Select a customer.');
        const { data, error } = await sb.from('sales').insert({ customer_id: custId, sale_date: date, total_amount: 0, balance: 0, payment_status: 'Unpaid' }).select().single();
        if (error) return showToast('Error: ' + error.message);
        if (empId) await sb.from('sales').update({ employee_id: empId }).eq('id', data.id);
        await sb.from('sales').update({ created_by: editor() }).eq('id', data.id);
        addLog('Sale created', nextCode);
        await syncFromSupabase(); reg.render();
        showToast(`Sale ${nextCode} saved. Add its line items.`);
        openSaleDetails(data.id, 'Active');
      };
    }

    // ---------- Edit Sale (header) ----------
    function openEditSale(id) {
      const sale = db.sales.find(x => x.id === id);
      if (!sale) return;
      const custOptions = db.customers.filter(c => c.status === 'Active' || c.id === sale.customerId).map(c => `<option value="${c.id}" ${c.id === sale.customerId ? 'selected' : ''}>${esc(c.code)} — ${esc(c.name)}</option>`).join('');
      const empOptions = `<option value="">Unassigned</option>` + db.employees.map(e => `<option value="${e.id}" ${e.id === sale.employeeId ? 'selected' : ''}>${esc(e.code)} — ${esc(e.firstName)} ${esc(e.lastName)}</option>`).join('');
      document.getElementById('modal-root').innerHTML = `
        <div class="modal-backdrop" onclick="this.remove()">
          <div class="modal-card" style="max-width:420px; width:95%;" onclick="event.stopPropagation()">
            <div class="flex justify-between items-start mb-4">
              <h3 class="text-lg font-bold">Edit Sale — ${esc(sale.code)}</h3>
              <button type="button" class="text-sm px-2 py-1" id="es-close">✕</button>
            </div>
            <form id="es-form">
              <div class="grid grid-cols-1 gap-3.5 mb-4">
                <div><label class="form-label">Customer *</label><select id="es-cust" required class="form-input">${custOptions}</select></div>
                <div><label class="form-label">Sales Date *</label><input type="date" id="es-date" value="${esc(sale.date || '')}" required class="form-input" /></div>
                <div><label class="form-label">Employee</label><select id="es-emp" class="form-input">${empOptions}</select></div>
              </div>
              <div class="flex justify-end gap-2 pt-3 border-t" style="border-color:var(--border-color);">
                <button type="button" class="btn-secondary text-xs" id="es-cancel">Cancel</button>
                <button type="submit" class="btn-primary text-xs">Save Changes</button>
              </div>
            </form>
          </div>
        </div>`;
      HopeCalendar.enhance(document.getElementById('modal-root'));
      document.getElementById('es-close').onclick = closeModal;
      document.getElementById('es-cancel').onclick = closeModal;
      document.getElementById('es-form').onsubmit = async (e) => {
        e.preventDefault();
        const { error } = await sb.from('sales').update({
          customer_id: document.getElementById('es-cust').value || null,
          sale_date: HopeCalendar.getISO('es-date') || sale.date
        }).eq('id', sale.id);
        if (error) return showToast('Error: ' + error.message);
        await sb.from('sales').update({ employee_id: document.getElementById('es-emp').value || null }).eq('id', sale.id);
        await touchStamp('sales', sale.id);
        addLog('Sale edited', sale.code);
        closeModal(); await syncFromSupabase(); reg.render(); showToast('Sale updated.');
      };
    }

    // ---------- Sale Details (line items) ----------
    async function recalcSale(saleId) {
      await syncFromSupabase();
      const sale = db.sales.find(x => x.id === saleId);
      if (!sale) return;
      const total = sale.items.filter(i => i.status === 'Active').reduce((s, i) => s + Number(i.total), 0);
      const paid = db.payments.filter(p => p.saleId === saleId).reduce((s, p) => s + Number(p.amount), 0);
      const bal = Math.max(0, total - paid);
      const payStatus = (bal === 0 && total > 0) ? 'Paid' : paid > 0 ? 'Partial' : 'Unpaid';
      const { error } = await sb.from('sales').update({ total_amount: total, balance: bal, payment_status: payStatus }).eq('id', saleId);
      if (error) showToast('Error: ' + error.message);
      await touchStamp('sales', saleId);
      await syncFromSupabase();
      reg.render();
    }

    // Used only when the sale_items table has no id column to target a single row.
    async function rebuildLines(sale, items) {
      await sb.from('sale_items').delete().eq('sale_id', sale.id);
      if (!items.length) return null;
      const r = await sb.from('sale_items').insert(items.map(i => ({ sale_id: sale.id, product_id: i.productId, quantity: i.qty, unit_price: i.unitPrice, line_total: i.total })));
      return r.error || null;
    }

    function openSaleDetails(id, filter) {
      const sale = db.sales.find(x => x.id === id);
      if (!sale) return;
      filter = isUser ? 'Active' : (filter || 'Active');
      const indexed = sale.items.map((it, idx) => ({ it, idx }));
      const lines = indexed.filter(({ it }) => filter === 'All' || it.status === filter);
      const activeTotal = sale.items.filter(i => i.status === 'Active').reduce((s, i) => s + Number(i.total), 0);
      const cols = isUser ? 5 : 7;
      document.getElementById('modal-root').innerHTML = `
        <div class="modal-backdrop" onclick="this.remove()">
          <div class="modal-card" style="max-width:${isUser ? 640 : 780}px; width:95%;" onclick="event.stopPropagation()">
            <div class="flex justify-between items-start mb-3">
              <div>
                <h3 class="text-lg font-bold">Sale Details — ${esc(sale.code)}</h3>
                <p class="text-xs" style="color:var(--text-secondary);">${esc(sale.date || '—')} · ${esc(custLabel(sale.customerId))}</p>
              </div>
              <button type="button" class="text-sm px-2 py-1" id="sd-close">✕</button>
            </div>
            <div class="flex items-center justify-between mb-3 flex-wrap gap-2">
              ${isUser ? '<span></span>' : pillsHtml(['Active', 'Inactive', 'All'].map(f => ({ key: f, label: f })), filter, 'data-lf')}
              ${canAddLine ? `<button type="button" id="sd-add" class="btn-primary text-xs">+ Add Line</button>` : ''}
            </div>
            <div class="erp-table-wrap"><div class="overflow-x-auto"><table class="erp-table">
              <thead><tr><th>PRODUCT</th><th>QTY</th><th>UNIT PRICE</th><th>LINE TOTAL</th>${isUser ? '' : '<th>STATUS</th><th>STAMP</th>'}<th>ACTIONS</th></tr></thead>
              <tbody>
                ${lines.length === 0 ? `<tr><td colspan="${cols}" class="text-center text-xs py-4">No line items.</td></tr>` : lines.map(({ it, idx }) => `
                  <tr class="${it.status === 'Inactive' ? 'reg-row-off' : ''}">
                    <td class="font-semibold">${esc(prodLabel(it.productId, it.productName))}</td>
                    <td>${it.qty}</td>
                    <td>${money(it.unitPrice)}</td>
                    <td class="font-bold">${money(it.total)}</td>
                    ${isUser ? '' : `<td>${statusBadge(it.status)}</td><td>${stampCell(it.stampInfo)}</td>`}
                    <td><div class="flex items-center gap-1.5">
                      ${it.status === 'Active'
                        ? `${canEditLine ? `<button type="button" class="btn-secondary text-[11px] py-1 px-2.5" data-la="edit" data-idx="${idx}">Edit</button>` : ''}${canDelLine ? `<button type="button" class="btn-secondary text-[11px] py-1 px-2.5" data-la="delete" data-idx="${idx}">Delete</button>` : ''}`
                        : `${canDelLine ? `<button type="button" class="btn-secondary text-[11px] py-1 px-2.5" data-la="restore" data-idx="${idx}">Restore</button>` : ''}`}
                    </div></td>
                  </tr>`).join('')}
              </tbody>
            </table></div></div>
            <div class="text-right text-sm font-bold mt-3">Total: ${money(activeTotal)}</div>
          </div>
        </div>`;
      document.getElementById('sd-close').onclick = closeModal;
      const addBtn = document.getElementById('sd-add');
      if (addBtn) addBtn.onclick = () => openLineForm(id, null, filter);
      document.querySelectorAll('[data-lf]').forEach(b => b.onclick = () => openSaleDetails(id, b.dataset.lf));
      document.querySelectorAll('[data-la]').forEach(b => b.onclick = async () => {
        const idx = parseInt(b.dataset.idx, 10);
        const line = sale.items[idx];
        if (!line) return;
        if (b.dataset.la === 'edit') return openLineForm(id, idx, filter);
        if (b.dataset.la === 'delete') {
          if (!(await confirmDialog({ title: 'Delete this line?', message: 'This line item will be removed and the sale total will be recalculated.' }))) return;
          let error;
          if (line.id) {
            ({ error } = await sb.from('sale_items').update({ status: 'Inactive' }).eq('id', line.id));
            if (error) ({ error } = await sb.from('sale_items').delete().eq('id', line.id));
          } else {
            error = await rebuildLines(sale, sale.items.filter((_, i) => i !== idx));
          }
          if (error) return showToast('Error: ' + error.message);
        } else {
          const { error } = await sb.from('sale_items').update({ status: 'Active' }).eq('id', line.id);
          if (error) return showToast('Error: ' + error.message);
        }
        await recalcSale(id);
        openSaleDetails(id, filter);
      });
    }

    function openLineForm(saleId, idx, filter) {
      const sale = db.sales.find(x => x.id === saleId);
      if (!sale) return;
      const line = idx === null ? null : sale.items[idx];
      const prods = db.products.filter(p => p.status === 'Active' || (line && p.id === line.productId));
      document.getElementById('modal-root').innerHTML = `
        <div class="modal-backdrop" onclick="this.remove()">
          <div class="modal-card" style="max-width:440px; width:95%;" onclick="event.stopPropagation()">
            <div class="flex justify-between items-start mb-4">
              <h3 class="text-lg font-bold">${line ? 'Edit Line' : 'Add Line'} — ${esc(sale.code)}</h3>
              <button type="button" class="text-sm px-2 py-1" id="lf-close">✕</button>
            </div>
            <form id="lf-form">
              <div class="grid grid-cols-1 gap-3.5 mb-4">
                <div><label class="form-label">Product *</label>
                  <select id="lf-prod" required class="form-input"><option value="">Select product</option>
                    ${prods.map(p => `<option value="${p.id}" data-price="${p.unitPrice}" ${line && line.productId === p.id ? 'selected' : ''}>${esc(p.code)} — ${esc(p.name)}</option>`).join('')}
                  </select></div>
                <div class="grid grid-cols-2 gap-3.5">
                  <div><label class="form-label">Quantity *</label><input type="number" min="1" step="1" id="lf-qty" value="${line ? line.qty : ''}" required class="form-input" /></div>
                  <div><label class="form-label">Unit Price *</label><input type="number" min="0" step="0.01" id="lf-price" value="${line ? Number(line.unitPrice).toFixed(2) : ''}" required class="form-input" /></div>
                </div>
              </div>
              <div class="flex justify-end gap-2 pt-3 border-t" style="border-color:var(--border-color);">
                <button type="button" class="btn-secondary text-xs" id="lf-cancel">Cancel</button>
                <button type="submit" class="btn-primary text-xs">Save</button>
              </div>
            </form>
          </div>
        </div>`;
      document.getElementById('lf-close').onclick = () => openSaleDetails(saleId, filter);
      document.getElementById('lf-cancel').onclick = () => openSaleDetails(saleId, filter);
      document.getElementById('lf-prod').onchange = (e) => {
        const opt = e.target.options[e.target.selectedIndex];
        if (opt && opt.dataset.price) document.getElementById('lf-price').value = Number(opt.dataset.price).toFixed(2);
      };
      document.getElementById('lf-form').onsubmit = async (e) => {
        e.preventDefault();
        const pid = document.getElementById('lf-prod').value;
        const qty = parseFloat(document.getElementById('lf-qty').value);
        const price = parseFloat(document.getElementById('lf-price').value);
        if (!pid || !qty || isNaN(price)) return showToast('Select a product, quantity and unit price.');
        const payload = { product_id: pid, quantity: qty, unit_price: price, line_total: qty * price };
        let error;
        if (!line) {
          ({ error } = await sb.from('sale_items').insert({ sale_id: sale.id, ...payload }));
        } else if (line.id) {
          ({ error } = await sb.from('sale_items').update(payload).eq('id', line.id));
        } else {
          const prod = db.products.find(p => p.id === pid);
          const items = sale.items.map((it, i) => i === idx ? { productId: pid, productName: prod ? prod.name : 'Product', qty, unitPrice: price, total: qty * price } : it);
          error = await rebuildLines(sale, items);
        }
        if (error) return showToast('Error: ' + error.message);
        if (line && line.id) await touchStamp('sale_items', line.id);
        await recalcSale(saleId);
        openSaleDetails(saleId, filter);
        showToast('Line saved.');
      };
    }

    // ---------- Register ----------
    reg = createRegister({
      root: document.querySelector('main.content-area'),
      simple: isUser,
      title: 'Sales Management',
      addLabel: '+ New Sale',
      canAdd,
      searchPlaceholder: 'Search sales...',
      columns: ['TRANS NO', 'SALES DATE', 'CUSTOMER', 'EMPLOYEE', 'TOTAL'],
      items: () => isUser ? db.sales.filter(s => s.status === 'Active') : db.sales,
      status: (s) => s.status,
      id: (s) => s.id,
      searchText: (s) => `${s.code} ${s.date || ''} ${custLabel(s.customerId)} ${empLabel(s.employeeId)}`,
      cells: (s) => [`<span class="font-bold">${esc(s.code)}</span>`, esc(s.date || '—'), esc(custLabel(s.customerId)), esc(empLabel(s.employeeId)), `<span class="font-bold">${money(s.total)}</span>`],
      stamp: (s) => ({ action: s.stampAction, by: s.stampBy, time: s.stampTime }),
      actions: (s, state) => state === 'Active'
        ? [canView && { act: 'details', label: 'Details' }, canEdit && { act: 'edit', label: 'Edit' }, canDel && { act: 'delete', label: 'Delete' }].filter(Boolean)
        : [canView && { act: 'details', label: 'Details' }, canDel && { act: 'restore', label: 'Restore' }].filter(Boolean),
      onAdd: () => openNewSale(),
      onAction: async (act, id) => {
        const sale = db.sales.find(x => x.id === id);
        if (!sale) return;
        if (act === 'details') return openSaleDetails(id, 'Active');
        if (act === 'edit') return openEditSale(id);
        if (act === 'delete') {
          if (!(await confirmDialog({ title: 'Delete this sale?', message: `Sale ${sale.code} will be marked Inactive.` }))) return;
          const { error } = await sb.from('sales').update({ status: 'Inactive' }).eq('id', id);
          if (error) await sb.from('sales').update({ is_deleted: true }).eq('id', id);
          await touchStamp('sales', id);
          addLog('Sale deactivated', sale.code);
          await syncFromSupabase(); reg.render(); showToast(`Sale ${sale.code} deleted.`);
        }
        if (act === 'restore') {
          const { error } = await sb.from('sales').update({ status: 'Active' }).eq('id', id);
          if (error) await sb.from('sales').update({ is_deleted: false }).eq('id', id);
          await touchStamp('sales', id);
          addLog('Sale restored', sale.code);
          await syncFromSupabase(); reg.render(); showToast(`Sale ${sale.code} restored.`);
        }
      }
    });
    reg.render();
    if (canAdd && new URLSearchParams(window.location.search).get('new') === '1') openNewSale();
  }

  // =========================================================
  // CUSTOMER MANAGEMENT — ADMIN / SUPERADMIN
  // =========================================================
  if (page === 'customers' && db.currentRole !== 'User') {
    initShell('customers', 'Customers');
    const closeModal = () => { document.getElementById('modal-root').innerHTML = ''; };
    const tabParam = new URLSearchParams(window.location.search).get('tab');
    let reg;

    function openCustomerEdit(id) {
      const c = db.customers.find(x => x.id === id);
      if (!c) return;
      document.getElementById('modal-root').innerHTML = `
        <div class="modal-backdrop" onclick="this.remove()">
          <div class="modal-card" style="max-width:520px; width:95%;" onclick="event.stopPropagation()">
            <div class="flex justify-between items-start mb-4">
              <h3 class="text-lg font-bold">Edit Customer — ${esc(c.code)}</h3>
              <button type="button" class="text-sm px-2 py-1" id="cm-close">✕</button>
            </div>
            <form id="cm-form">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-4">
                <div class="sm:col-span-2"><label class="form-label">Customer name *</label><input type="text" id="cm-name" value="${esc(c.name)}" required class="form-input" /></div>
                <div><label class="form-label">Email</label><input type="email" id="cm-email" value="${esc(c.email || '')}" class="form-input" /></div>
                <div><label class="form-label">Phone</label><input type="text" id="cm-phone" value="${esc(c.phone || '')}" class="form-input" /></div>
                <div class="sm:col-span-2"><label class="form-label">Street address</label><input type="text" id="cm-street" value="${esc(c.street || '')}" class="form-input" /></div>
                <div><label class="form-label">City</label><input type="text" id="cm-city" value="${esc(c.city || '')}" class="form-input" /></div>
                <div><label class="form-label">Province</label><input type="text" id="cm-province" value="${esc(c.state || '')}" class="form-input" /></div>
              </div>
              <div class="flex justify-end gap-2 pt-3 border-t" style="border-color:var(--border-color);">
                <button type="button" class="btn-secondary text-xs" id="cm-cancel">Cancel</button>
                <button type="submit" class="btn-primary text-xs">Save Changes</button>
              </div>
            </form>
          </div>
        </div>`;
      document.getElementById('cm-close').onclick = closeModal;
      document.getElementById('cm-cancel').onclick = closeModal;
      document.getElementById('cm-form').onsubmit = async (e) => {
        e.preventDefault();
        const { error } = await sb.from('customers').update({
          customer_name: document.getElementById('cm-name').value.trim(),
          email: document.getElementById('cm-email').value.trim(),
          phone: document.getElementById('cm-phone').value.trim(),
          street_address: document.getElementById('cm-street').value.trim(),
          city: document.getElementById('cm-city').value.trim(),
          province: document.getElementById('cm-province').value.trim()
        }).eq('id', c.id);
        if (error) return showToast('Error: ' + error.message);
        await touchStamp('customers', c.id);
        addLog('Customer edited', c.code);
        closeModal(); await syncFromSupabase(); reg.render(); showToast('Customer updated.');
      };
    }

    reg = createRegister({
      root: document.querySelector('main.content-area'),
      title: 'Customer Management',
      addLabel: '+ Add Customer',
      searchPlaceholder: 'Search customers...',
      initialFilter: (tabParam === 'Deleted' || tabParam === 'Inactive') ? 'Inactive' : 'Active',
      columns: ['CUST NO', 'CUSTOMER NAME', 'ADDRESS', 'PAY TERMS'],
      items: () => db.customers,
      status: (c) => (c.status === 'Active' ? 'Active' : 'Inactive'),
      id: (c) => c.id,
      searchText: (c) => `${c.code} ${c.name} ${c.address || ''} ${c.payTerms || ''} ${c.email || ''}`,
      cells: (c) => [`<span class="font-bold">${esc(c.code)}</span>`, `<span class="font-semibold">${esc(c.name)}</span>`, esc(c.address || '—'), esc(c.payTerms || '—')],
      stamp: (c) => c.stampInfo,
      actions: (c, state) => state === 'Active' ? [{ act: 'edit', label: 'Edit' }, { act: 'delete', label: 'Delete' }] : [{ act: 'restore', label: 'Restore' }],
      onAdd: () => { window.location.href = 'customer-details.html'; },
      onAction: async (act, id) => {
        const c = db.customers.find(x => x.id === id);
        if (!c) return;
        if (act === 'edit') return openCustomerEdit(id);
        if (act === 'delete') {
          if (!(await confirmDialog({ title: 'Delete this customer?', message: `${c.name} will be marked Inactive. You can restore it later.` }))) return;
          const { error } = await sb.from('customers').update({ is_deleted: true }).eq('id', id);
          if (error) return showToast('Error: ' + error.message);
          await touchStamp('customers', id);
          addLog('Customer deleted', c.code);
          await syncFromSupabase(); reg.render(); showToast('Customer deleted.');
        }
        if (act === 'restore') {
          const { error } = await sb.from('customers').update({ is_deleted: false }).eq('id', id);
          if (error) return showToast('Error: ' + error.message);
          await touchStamp('customers', id);
          addLog('Customer restored', c.code);
          await syncFromSupabase(); reg.render(); showToast('Customer restored.');
        }
      }
    });
    reg.render();
  }

  // =========================================================
  // CUSTOMERS
  // =========================================================
  if (page === 'customers' && db.currentRole === 'User') {
    const urlParams = new URLSearchParams(window.location.search);
    const isUserView = db.currentRole === 'User';
    let tab = (!isUserView && urlParams.get('tab') === 'Deleted') ? 'Deleted' : 'Active';
    initShell(tab === 'Deleted' ? 'deleted' : 'customers', 'Customers');
    if (isUserView) {
      const tb = document.querySelector('.tab-bar');
      if (tb) tb.style.display = 'none';
      const lastCol = document.getElementById('cust-last-col');
      if (lastCol) lastCol.style.display = 'none';
    }
    let currentPage = 1, selectedIds = [];

    if (!hasRight('customer_mgmt', 'Add Customer')) {
      const addBtn = document.getElementById('btn-cust-add-new');
      if (addBtn) addBtn.style.display = 'none';
    }

    function openEditCustomerModal(cust) {
      document.getElementById('modal-root').innerHTML = `
        <div class="modal-backdrop" onclick="this.remove()">
          <div class="modal-card" style="max-width:560px; width:95%;" onclick="event.stopPropagation()">
            <div class="flex justify-between items-start mb-4 pb-3 border-b" style="border-color:var(--border-color);">
              <div>
                <h3 class="text-lg font-bold">Edit Customer — ${esc(cust.code)}</h3>
                <p class="text-xs" style="color:var(--text-secondary);">Update only the fields you want to change.</p>
              </div>
              <button type="button" class="text-sm px-2 py-1" onclick="document.getElementById('modal-root').innerHTML=''">✕</button>
            </div>
            <form id="modal-cust-edit-form">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-4">
                <div><label class="form-label">Customer Name *</label><input type="text" id="m-cust-name" value="${esc(cust.name || '')}" required class="form-input" /></div>
                <div><label class="form-label">Company Name</label><input type="text" id="m-cust-company" value="${esc(cust.company || '')}" class="form-input" /></div>
                <div><label class="form-label">Email</label><input type="email" id="m-cust-email" value="${esc(cust.email || '')}" class="form-input" /></div>
                <div><label class="form-label">Phone</label><input type="text" id="m-cust-phone" value="${esc(cust.phone || '')}" class="form-input" /></div>
                <div class="sm:col-span-2"><label class="form-label">Street Address</label><input type="text" id="m-cust-street" value="${esc(cust.street || '')}" class="form-input" /></div>
                <div><label class="form-label">City</label><input type="text" id="m-cust-city" value="${esc(cust.city || '')}" class="form-input" /></div>
                <div><label class="form-label">Province / State</label><input type="text" id="m-cust-state" value="${esc(cust.state || '')}" class="form-input" /></div>
                <div><label class="form-label">Postal Code</label><input type="text" id="m-cust-postal" value="${esc(cust.postal || '')}" class="form-input" /></div>
                <div><label class="form-label">Notes</label><input type="text" id="m-cust-notes" value="${esc(cust.notes || '')}" class="form-input" /></div>
              </div>
              <div class="flex justify-end gap-2 pt-3 border-t" style="border-color:var(--border-color);">
                <button type="button" class="btn-secondary text-xs" onclick="document.getElementById('modal-root').innerHTML=''">Cancel</button>
                <button type="submit" class="btn-primary text-xs">✓ Save Changes</button>
              </div>
            </form>
          </div>
        </div>
      `;

      document.getElementById('modal-cust-edit-form').onsubmit = async (e) => {
        e.preventDefault();
        const updatedName = document.getElementById('m-cust-name').value.trim();
        const { error } = await sb.from('customers').update({
          customer_name: updatedName,
          company_name: document.getElementById('m-cust-company').value.trim(),
          email: document.getElementById('m-cust-email').value.trim(),
          phone: document.getElementById('m-cust-phone').value.trim(),
          street_address: document.getElementById('m-cust-street').value.trim(),
          city: document.getElementById('m-cust-city').value.trim(),
          province: document.getElementById('m-cust-state').value.trim(),
          postal_code: document.getElementById('m-cust-postal').value.trim(),
          notes: document.getElementById('m-cust-notes').value.trim()
        }).eq('id', cust.id);

        if (error) return showToast('Error: ' + error.message);
        addLog('Customer updated', updatedName);
        selectedIds = [];
        document.getElementById('modal-root').innerHTML = '';
        await syncFromSupabase();
        renderCustomers();
        showToast('Customer updated.');
      };
    }

    function renderCustomers() {
      const activeList = db.customers.filter(c => c.status === 'Active');
      const deletedList = db.customers.filter(c => c.status === 'Deleted');
      if (!isUserView) {
        document.getElementById('tab-cust-active').textContent = `Active (${activeList.length})`;
        document.getElementById('tab-cust-deleted').textContent = `Deleted (${deletedList.length})`;
        document.getElementById('tab-cust-active').classList.toggle('active', tab === 'Active');
        document.getElementById('tab-cust-deleted').classList.toggle('active', tab === 'Deleted');
      }

      const q = document.getElementById('cust-search').value.toLowerCase();
      const base = tab === 'Active' ? activeList : deletedList;
      const filtered = base.filter(c => c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q) || (c.email || '').toLowerCase().includes(q));
      document.getElementById('cust-table-title').textContent = tab === 'Active' ? 'Active customers' : 'Deleted customers';
      document.getElementById('cust-count-badge').textContent = `${filtered.length} records`;
      document.getElementById('cust-last-col').textContent = tab === 'Active' ? 'Status' : 'Deleted on';

      document.getElementById('btn-cust-edit').style.display = (tab === 'Active' && hasRight('customer_mgmt', 'Edit Customer')) ? '' : 'none';
      document.getElementById('btn-cust-delete').style.display = (tab === 'Active' && hasRight('customer_mgmt', 'Delete Customer')) ? '' : 'none';
      document.getElementById('btn-cust-restore').style.display = (tab === 'Deleted' && hasRight('customer_mgmt', 'Restore Customer')) ? '' : 'none';
      document.getElementById('deleted-callout').style.display = tab === 'Deleted' ? 'flex' : 'none';

      const pg = paginate(filtered, currentPage);
      document.getElementById('cust-tbody').innerHTML = pg.slice.length === 0
        ? `<tr><td colspan="${isUserView ? 5 : 6}"><div class="empty-state-box"><div class="empty-icon-box">📥</div><div class="text-xs font-semibold mb-1">No records yet. Click Add New to get started.</div></div></td></tr>`
        : pg.slice.map(c => `
          <tr>
            <td><input type="checkbox" class="cust-cb" data-id="${c.id}" ${selectedIds.includes(c.id) ? 'checked' : ''} /></td>
            <td>${c.code}</td><td class="font-semibold">${esc(c.name)}</td><td>${esc(c.email || '—')}</td><td>${esc(c.phone || '—')}</td>
            ${isUserView ? '' : `<td>${tab === 'Active' ? 'Active' : (c.deletedOn || 'Deleted')}</td>`}
          </tr>`).join('');

      document.getElementById('cust-footer-count').textContent = `${filtered.length} records`;
      document.getElementById('cust-page-info').textContent = filtered.length === 0 ? 'No pages' : `Page ${pg.currentPage} of ${pg.totalPages}`;
      document.getElementById('cust-prev').disabled = pg.currentPage <= 1;
      document.getElementById('cust-next').disabled = pg.currentPage >= pg.totalPages;
      document.getElementById('btn-cust-edit').classList.toggle('disabled-btn', selectedIds.length !== 1);
      document.getElementById('btn-cust-delete').disabled = selectedIds.length === 0;
      document.getElementById('btn-cust-restore').disabled = selectedIds.length === 0;

      document.querySelectorAll('.cust-cb').forEach(cb => {
        cb.onchange = (e) => {
          selectedIds = e.target.checked ? [...selectedIds, e.target.dataset.id] : selectedIds.filter(x => x !== e.target.dataset.id);
          renderCustomers();
        };
      });
    }

    document.getElementById('btn-cust-edit').onclick = (e) => {
      e.preventDefault();
      if (selectedIds.length !== 1) return;
      const cust = db.customers.find(c => c.id === selectedIds[0]);
      if (cust) openEditCustomerModal(cust);
    };

    if (!isUserView) document.getElementById('tab-cust-active').onclick = () => { tab = 'Active'; selectedIds = []; currentPage = 1; initShell('customers', 'Customers'); renderCustomers(); };
    if (!isUserView) document.getElementById('tab-cust-deleted').onclick = () => { tab = 'Deleted'; selectedIds = []; currentPage = 1; initShell('deleted', 'Customers'); renderCustomers(); };
    document.getElementById('cust-search').oninput = () => { currentPage = 1; renderCustomers(); };
    document.getElementById('cust-prev').onclick = () => { currentPage--; renderCustomers(); };
    document.getElementById('cust-next').onclick = () => { currentPage++; renderCustomers(); };
    document.getElementById('btn-cust-delete').onclick = async () => {
      const n = selectedIds.length;
      if (!n) return;
      if (!(await confirmDialog({ title: n > 1 ? `Delete ${n} customers?` : 'Delete this customer?', message: n > 1 ? `${n} selected customers will be removed from the Active list.` : 'The selected customer will be removed from the Active list.' }))) return;
      const { error } = await sb.from('customers').update({ is_deleted: true }).in('id', selectedIds);
      if (error) return showToast(error.message);
      selectedIds = []; await syncFromSupabase(); renderCustomers(); showToast('Customer moved to Deleted.');
    };
    document.getElementById('btn-cust-restore').onclick = async () => {
      const { error } = await sb.from('customers').update({ is_deleted: false }).in('id', selectedIds);
      if (error) return showToast(error.message);
      selectedIds = []; await syncFromSupabase(); renderCustomers(); showToast('Customer restored.');
    };
    renderCustomers();
  }

  // =========================================================
  // CUSTOMER DETAILS FORM
  // =========================================================
  if (page === 'customer-details') {
    initShell('customers', 'Customers');
    if (db.currentRole === 'User') {
      document.getElementById('btn-form-active').style.display = 'none';
      document.getElementById('btn-form-deleted').style.display = 'none';
    } else {
      document.getElementById('btn-form-active').textContent = `Active (${db.customers.filter(c => c.status === 'Active').length})`;
      document.getElementById('btn-form-deleted').textContent = `Deleted (${db.customers.filter(c => c.status === 'Deleted').length})`;
    }
    document.getElementById('customer-form').onsubmit = async (e) => {
      e.preventDefault();
      const name = document.getElementById('cust-name').value.trim();
      const { error } = await sb.from('customers').insert({
        customer_name: name,
        company_name: document.getElementById('cust-company').value.trim(),
        email: document.getElementById('cust-email').value.trim(),
        phone: document.getElementById('cust-phone').value.trim(),
        street_address: document.getElementById('cust-street').value.trim(),
        city: document.getElementById('cust-city').value.trim(),
        province: document.getElementById('cust-state').value.trim(),
        postal_code: document.getElementById('cust-postal').value.trim(),
        notes: document.getElementById('cust-notes').value.trim(),
        status: 'Active',
        is_deleted: false
      });
      if (error) return showToast('Error: ' + error.message);
      addLog('Customer saved', name);
      window.location.href = 'customers.html';
    };
  }

  // =========================================================
  // PRODUCT MANAGEMENT — USER VIEW ONLY
  // =========================================================
  if (page === 'products' && db.currentRole === 'User') {
    initShell('products', 'Product Management');
    let currentPage = 1;
    const canAdd = hasRight('product_mgmt', 'Add Product');
    const canEdit = hasRight('product_mgmt', 'Edit Product');
    const canDel = hasRight('product_mgmt', 'Delete Product');
    const canAddPrice = hasRight('product_mgmt', 'Add Price');
    const canEditPrice = hasRight('product_mgmt', 'Edit Price');
    const canDelPrice = hasRight('product_mgmt', 'Delete Price');
    const closeModal = () => { document.getElementById('modal-root').innerHTML = ''; };

    document.querySelector('main.content-area').innerHTML = `
      <div class="flex items-center justify-between mb-5 flex-wrap gap-3">
        <h1 class="page-title" style="margin:0;">Product Management</h1>
        <div class="flex items-center gap-2">
          <input type="text" id="up-search" placeholder="Search products..." class="form-input" style="padding:6px 12px; width:210px; font-size:12px;" />
          ${canAdd ? `<a href="product-details.html" class="btn-primary">+ Add Product</a>` : ''}
        </div>
      </div>
      <div class="erp-table-wrap">
        <table class="erp-table">
          <thead><tr><th>PROD CODE</th><th>DESCRIPTION</th><th>UNIT</th><th>CURRENT PRICE</th><th>ACTIONS</th></tr></thead>
          <tbody id="up-tbody"></tbody>
        </table>
        <div class="table-footer">
          <div id="up-count">0 records</div>
          <div class="flex items-center gap-2"><span id="up-page-info">No pages</span><button id="up-prev" class="page-nav-btn" disabled>‹</button><button id="up-next" class="page-nav-btn" disabled>›</button></div>
        </div>
      </div>`;

    function activeProducts() { return db.products.filter(p => (p.status || 'Active') === 'Active'); }

    function renderUserProducts() {
      const q = document.getElementById('up-search').value.toLowerCase();
      const list = activeProducts().filter(p => `${p.code} ${p.name} ${p.sku || ''} ${p.unitMeasure || ''}`.toLowerCase().includes(q));
      const pg = paginate(list, currentPage);
      document.getElementById('up-tbody').innerHTML = pg.slice.length === 0
        ? `<tr><td colspan="5"><div class="empty-state-box"><div class="empty-icon-box">📦</div><div class="text-xs font-semibold">No products found.</div></div></td></tr>`
        : pg.slice.map(p => `
          <tr>
            <td class="font-bold">${esc(p.code)}</td>
            <td>${esc(p.name)}</td>
            <td>${esc(p.unitMeasure || '—')}</td>
            <td>₱${Number(p.unitPrice).toFixed(2)}</td>
            <td><div class="flex items-center gap-1.5">
              <button type="button" class="btn-secondary text-[11px] py-1 px-2.5 up-prices" data-id="${p.id}">Prices</button>
              ${canEdit ? `<button type="button" class="btn-secondary text-[11px] py-1 px-2.5 up-edit" data-id="${p.id}">Edit</button>` : ''}
              ${canDel ? `<button type="button" class="btn-secondary text-[11px] py-1 px-2.5 up-del" data-id="${p.id}">Delete</button>` : ''}
            </div></td>
          </tr>`).join('');
      document.getElementById('up-count').textContent = `${list.length} records`;
      document.getElementById('up-page-info').textContent = list.length === 0 ? 'No pages' : `Page ${pg.currentPage} of ${pg.totalPages}`;
      document.getElementById('up-prev').disabled = pg.currentPage <= 1;
      document.getElementById('up-next').disabled = pg.currentPage >= pg.totalPages;

      document.querySelectorAll('.up-prices').forEach(b => b.onclick = () => openPriceList(b.dataset.id));
      document.querySelectorAll('.up-edit').forEach(b => b.onclick = () => openEditProduct(b.dataset.id));
      document.querySelectorAll('.up-del').forEach(b => b.onclick = async () => {
        const p = db.products.find(x => x.id === b.dataset.id);
        if (!p) return;
        if (!(await confirmDialog({ title: 'Delete this product?', message: `${p.name} will be permanently removed from the product list.` }))) return;
        const { error } = await sb.from('products').delete().eq('id', p.id);
        if (error) return showToast(error.message);
        await syncFromSupabase(); renderUserProducts(); showToast('Product deleted.');
      });
    }

    function openEditProduct(id) {
      const p = db.products.find(x => x.id === id);
      if (!p) return;
      document.getElementById('modal-root').innerHTML = `
        <div class="modal-backdrop" onclick="this.remove()">
          <div class="modal-card" style="max-width:480px; width:95%;" onclick="event.stopPropagation()">
            <div class="flex justify-between items-start mb-4">
              <div><h3 class="text-lg font-bold">Edit Product — ${esc(p.code)}</h3></div>
              <button type="button" class="text-sm px-2 py-1" id="up-m-close">✕</button>
            </div>
            <form id="up-edit-form">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-4">
                <div class="sm:col-span-2"><label class="form-label">Description / Name *</label><input type="text" id="up-e-name" value="${esc(p.name)}" required class="form-input" /></div>
                <div><label class="form-label">SKU</label><input type="text" id="up-e-sku" value="${esc(p.sku || '')}" class="form-input" /></div>
                <div><label class="form-label">Unit</label><input type="text" id="up-e-unit" value="${esc(p.unitMeasure || '')}" class="form-input" /></div>
                <div class="sm:col-span-2"><label class="form-label">Category</label><input type="text" id="up-e-cat" value="${esc(p.category || '')}" class="form-input" /></div>
              </div>
              <div class="flex justify-end gap-2 pt-3 border-t" style="border-color:var(--border-color);">
                <button type="button" class="btn-secondary text-xs" id="up-e-cancel">Cancel</button>
                <button type="submit" class="btn-primary text-xs">Save Changes</button>
              </div>
            </form>
          </div>
        </div>`;
      document.getElementById('up-m-close').onclick = closeModal;
      document.getElementById('up-e-cancel').onclick = closeModal;
      document.getElementById('up-edit-form').onsubmit = async (e) => {
        e.preventDefault();
        const { error } = await sb.from('products').update({
          product_name: document.getElementById('up-e-name').value.trim(),
          sku: document.getElementById('up-e-sku').value.trim(),
          unit: document.getElementById('up-e-unit').value.trim(),
          category: document.getElementById('up-e-cat').value.trim()
        }).eq('id', p.id);
        if (error) return showToast(error.message);
        closeModal(); await syncFromSupabase(); renderUserProducts(); showToast('Product updated.');
      };
    }

    function priceRecords(pid) {
      return db.priceHistory.filter(h => h.productId === pid)
        .sort((a, b) => String(b.effectiveDate).localeCompare(String(a.effectiveDate)));
    }

    async function refreshAfterPriceChange(pid) {
      await syncFromSupabase();
      const latest = priceRecords(pid)[0];
      if (latest) {
        await sb.from('products').update({ unit_price: latest.newPrice, current_price: latest.newPrice, effective_date: latest.effectiveDate }).eq('id', pid);
        await syncFromSupabase();
      }
      renderUserProducts();
      openPriceList(pid);
    }

    function openPriceList(pid) {
      const p = db.products.find(x => x.id === pid);
      if (!p) return;
      const recs = priceRecords(pid);
      document.getElementById('modal-root').innerHTML = `
        <div class="modal-backdrop" onclick="this.remove()">
          <div class="modal-card" style="max-width:560px; width:95%;" onclick="event.stopPropagation()">
            <div class="flex justify-between items-start mb-3">
              <div>
                <h3 class="text-lg font-bold">Price History — ${esc(p.code)}</h3>
                <p class="text-xs" style="color:var(--text-secondary);">${esc(p.name)} · Unit: ${esc(p.unitMeasure || '—')}</p>
              </div>
              <button type="button" class="text-sm px-2 py-1" id="up-m-close">✕</button>
            </div>
            ${canAddPrice ? `<button type="button" id="up-add-price" class="btn-primary text-xs mb-3">+ Add Price</button>` : ''}
            <div class="erp-table-wrap">
              <table class="erp-table">
                <thead><tr><th>EFFECTIVE DATE</th><th>UNIT PRICE</th><th>ACTIONS</th></tr></thead>
                <tbody>
                  ${recs.length === 0 ? `<tr><td colspan="3" class="text-center text-xs py-4">No price records yet.</td></tr>` : recs.map(h => `
                    <tr>
                      <td>${esc(h.effectiveDate || '—')}</td>
                      <td class="font-bold">₱${Number(h.newPrice).toFixed(2)}</td>
                      <td><div class="flex items-center gap-1.5">
                        ${canEditPrice ? `<button type="button" class="btn-secondary text-[11px] py-1 px-2.5 up-ph-edit" data-id="${h.id}">Edit</button>` : ''}
                        ${canDelPrice ? `<button type="button" class="btn-secondary text-[11px] py-1 px-2.5 up-ph-del" data-id="${h.id}">Delete</button>` : ''}
                      </div></td>
                    </tr>`).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>`;
      document.getElementById('up-m-close').onclick = closeModal;
      const addBtn = document.getElementById('up-add-price');
      if (addBtn) addBtn.onclick = () => openPriceForm(pid, null);
      document.querySelectorAll('.up-ph-edit').forEach(b => b.onclick = () => openPriceForm(pid, recs.find(x => x.id === b.dataset.id)));
      document.querySelectorAll('.up-ph-del').forEach(b => b.onclick = async () => {
        if (!(await confirmDialog({ title: 'Delete this price?', message: 'This price record will be removed from the price history.' }))) return;
        const { error } = await sb.from('price_history').delete().eq('id', b.dataset.id);
        if (error) return showToast(error.message);
        await refreshAfterPriceChange(pid);
        showToast('Price record deleted.');
      });
    }

    function openPriceForm(pid, rec) {
      const p = db.products.find(x => x.id === pid);
      document.getElementById('modal-root').innerHTML = `
        <div class="modal-backdrop" onclick="this.remove()">
          <div class="modal-card" style="max-width:420px; width:95%;" onclick="event.stopPropagation()">
            <div class="flex justify-between items-start mb-4">
              <div><h3 class="text-lg font-bold">${rec ? 'Edit Price' : 'Add Price'} — ${esc(p.code)}</h3><p class="text-xs" style="color:var(--text-secondary);">${esc(p.name)}</p></div>
              <button type="button" class="text-sm px-2 py-1" id="up-m-close">✕</button>
            </div>
            <form id="up-price-form">
              <div class="grid grid-cols-1 gap-3.5 mb-4">
                <div><label class="form-label">Effective Date *</label><input type="date" id="up-p-date" value="${rec ? esc(rec.effectiveDate) : ''}" required class="form-input" /></div>
                <div><label class="form-label">Unit Price *</label><input type="number" step="0.01" min="0" id="up-p-price" value="${rec ? Number(rec.newPrice).toFixed(2) : ''}" required class="form-input" /></div>
              </div>
              <div class="flex justify-end gap-2 pt-3 border-t" style="border-color:var(--border-color);">
                <button type="button" class="btn-secondary text-xs" id="up-p-cancel">Cancel</button>
                <button type="submit" class="btn-primary text-xs">Save</button>
              </div>
            </form>
          </div>
        </div>`;
      HopeCalendar.enhance(document.getElementById('modal-root'));
      document.getElementById('up-m-close').onclick = () => openPriceList(pid);
      document.getElementById('up-p-cancel').onclick = () => openPriceList(pid);
      document.getElementById('up-price-form').onsubmit = async (e) => {
        e.preventDefault();
        const date = HopeCalendar.getISO('up-p-date');
        const price = parseFloat(document.getElementById('up-p-price').value);
        if (!date || isNaN(price)) return showToast('Enter an effective date and a unit price.');
        let error;
        if (rec) {
          ({ error } = await sb.from('price_history').update({ new_price: price, effective_date: date }).eq('id', rec.id));
        } else {
          const prev = priceRecords(pid)[0];
          ({ error } = await sb.from('price_history').insert({ product_id: pid, previous_price: prev ? prev.newPrice : 0, new_price: price, effective_date: date }));
        }
        if (error) return showToast(error.message);
        await refreshAfterPriceChange(pid);
        showToast('Price saved.');
      };
    }

    document.getElementById('up-search').oninput = () => { currentPage = 1; renderUserProducts(); };
    document.getElementById('up-prev').onclick = () => { currentPage--; renderUserProducts(); };
    document.getElementById('up-next').onclick = () => { currentPage++; renderUserProducts(); };
    renderUserProducts();
  }

  // =========================================================
  // PRODUCT MANAGEMENT — ADMIN / SUPERADMIN
  // =========================================================
  if (page === 'products' && db.currentRole !== 'User') {
    initShell('products', 'Products');
    const closeModal = () => { document.getElementById('modal-root').innerHTML = ''; };
    const editor = () => db.userProfile?.display_name || db.currentRole;
    let reg;

    const priceRecs = (pid) => db.priceHistory.filter(h => h.productId === pid)
      .sort((a, b) => String(b.effectiveDate).localeCompare(String(a.effectiveDate)));

    async function recalcCurrentPrice(pid) {
      await syncFromSupabase();
      const latest = priceRecs(pid).filter(h => h.status === 'Active')[0];
      if (latest) {
        await sb.from('products').update({ unit_price: latest.newPrice, current_price: latest.newPrice, effective_date: latest.effectiveDate }).eq('id', pid);
        await touchStamp('products', pid);
        await syncFromSupabase();
      }
      reg.render();
    }

    function openPriceHistory(pid, filter) {
      const p = db.products.find(x => x.id === pid);
      if (!p) return;
      filter = filter || 'Active';
      const all = priceRecs(pid);
      const recs = filter === 'All' ? all : all.filter(h => h.status === filter);
      document.getElementById('modal-root').innerHTML = `
        <div class="modal-backdrop" onclick="this.remove()">
          <div class="modal-card" style="max-width:700px; width:95%;" onclick="event.stopPropagation()">
            <div class="flex justify-between items-start mb-3">
              <div>
                <h3 class="text-lg font-bold">Price History — ${esc(p.code)}</h3>
                <p class="text-xs" style="color:var(--text-secondary);">${esc(p.name)} · Unit: ${esc(p.unitMeasure || '—')}</p>
              </div>
              <button type="button" class="text-sm px-2 py-1" id="ph-close">✕</button>
            </div>
            <div class="flex items-center justify-between mb-3 flex-wrap gap-2">
              ${pillsHtml(['Active', 'Inactive', 'All'].map(f => ({ key: f, label: f })), filter, 'data-pf')}
              <button type="button" id="ph-add" class="btn-primary text-xs">+ Add Price</button>
            </div>
            <div class="erp-table-wrap"><div class="overflow-x-auto"><table class="erp-table">
              <thead><tr><th>EFFECTIVE DATE</th><th>UNIT PRICE</th><th>STATUS</th><th>STAMP</th><th>ACTIONS</th></tr></thead>
              <tbody>
                ${recs.length === 0 ? `<tr><td colspan="5" class="text-center text-xs py-4">No price records.</td></tr>` : recs.map(h => `
                  <tr class="${h.status === 'Inactive' ? 'reg-row-off' : ''}">
                    <td>${esc(h.effectiveDate || '—')}</td>
                    <td class="font-bold">₱${Number(h.newPrice).toFixed(2)}</td>
                    <td>${statusBadge(h.status)}</td>
                    <td>${stampCell(h.stampInfo)}</td>
                    <td><div class="flex items-center gap-1.5">
                      ${h.status === 'Active'
                        ? `<button type="button" class="btn-secondary text-[11px] py-1 px-2.5" data-pa="edit" data-id="${h.id}">Edit</button><button type="button" class="btn-secondary text-[11px] py-1 px-2.5" data-pa="delete" data-id="${h.id}">Delete</button>`
                        : `<button type="button" class="btn-secondary text-[11px] py-1 px-2.5" data-pa="restore" data-id="${h.id}">Restore</button>`}
                    </div></td>
                  </tr>`).join('')}
              </tbody>
            </table></div></div>
          </div>
        </div>`;
      document.getElementById('ph-close').onclick = closeModal;
      document.getElementById('ph-add').onclick = () => openPriceForm(pid, null, filter);
      document.querySelectorAll('[data-pf]').forEach(b => b.onclick = () => openPriceHistory(pid, b.dataset.pf));
      document.querySelectorAll('[data-pa]').forEach(b => b.onclick = async () => {
        const rec = all.find(x => x.id === b.dataset.id);
        if (!rec) return;
        if (b.dataset.pa === 'edit') return openPriceForm(pid, rec, filter);
        if (b.dataset.pa === 'delete') {
          if (!(await confirmDialog({ title: 'Delete this price?', message: 'This price record will be marked Inactive.' }))) return;
          let { error } = await sb.from('price_history').update({ status: 'Inactive' }).eq('id', rec.id);
          if (error) ({ error } = await sb.from('price_history').delete().eq('id', rec.id));
          if (error) return showToast('Error: ' + error.message);
        } else {
          const { error } = await sb.from('price_history').update({ status: 'Active' }).eq('id', rec.id);
          if (error) return showToast('Error: ' + error.message);
        }
        await recalcCurrentPrice(pid);
        openPriceHistory(pid, filter);
      });
    }

    function openPriceForm(pid, rec, filter) {
      const p = db.products.find(x => x.id === pid);
      document.getElementById('modal-root').innerHTML = `
        <div class="modal-backdrop" onclick="this.remove()">
          <div class="modal-card" style="max-width:420px; width:95%;" onclick="event.stopPropagation()">
            <div class="flex justify-between items-start mb-4">
              <div><h3 class="text-lg font-bold">${rec ? 'Edit Price' : 'Add Price'} — ${esc(p.code)}</h3><p class="text-xs" style="color:var(--text-secondary);">${esc(p.name)}</p></div>
              <button type="button" class="text-sm px-2 py-1" id="pf-close">✕</button>
            </div>
            <form id="pf-form">
              <div class="grid grid-cols-1 gap-3.5 mb-4">
                <div><label class="form-label">Effective Date *</label><input type="date" id="pf-date" value="${rec ? esc(rec.effectiveDate) : ''}" required class="form-input" /></div>
                <div><label class="form-label">Unit Price *</label><input type="number" step="0.01" min="0" id="pf-price" value="${rec ? Number(rec.newPrice).toFixed(2) : ''}" required class="form-input" /></div>
              </div>
              <div class="flex justify-end gap-2 pt-3 border-t" style="border-color:var(--border-color);">
                <button type="button" class="btn-secondary text-xs" id="pf-cancel">Cancel</button>
                <button type="submit" class="btn-primary text-xs">Save</button>
              </div>
            </form>
          </div>
        </div>`;
      HopeCalendar.enhance(document.getElementById('modal-root'));
      document.getElementById('pf-close').onclick = () => openPriceHistory(pid, filter);
      document.getElementById('pf-cancel').onclick = () => openPriceHistory(pid, filter);
      document.getElementById('pf-form').onsubmit = async (e) => {
        e.preventDefault();
        const date = HopeCalendar.getISO('pf-date');
        const price = parseFloat(document.getElementById('pf-price').value);
        if (!date || isNaN(price)) return showToast('Enter an effective date and a unit price.');
        let error;
        if (rec) {
          ({ error } = await sb.from('price_history').update({ new_price: price, effective_date: date, changed_by: editor() }).eq('id', rec.id));
        } else {
          const prev = priceRecs(pid).filter(h => h.status === 'Active')[0];
          ({ error } = await sb.from('price_history').insert({ product_id: pid, previous_price: prev ? prev.newPrice : 0, new_price: price, effective_date: date, changed_by: editor() }));
        }
        if (error) return showToast('Error: ' + error.message);
        await recalcCurrentPrice(pid);
        openPriceHistory(pid, filter);
        showToast('Price saved.');
      };
    }

    reg = createRegister({
      root: document.querySelector('main.content-area'),
      title: 'Product Management',
      addLabel: '+ Add Product',
      searchPlaceholder: 'Search products...',
      columns: ['PROD CODE', 'DESCRIPTION', 'UNIT', 'CURRENT PRICE'],
      items: () => db.products,
      status: (p) => p.status,
      id: (p) => p.id,
      searchText: (p) => `${p.code} ${p.name} ${p.sku || ''} ${p.category || ''} ${p.unitMeasure || ''}`,
      cells: (p) => [
        `<a href="product-details.html?id=${p.id}" class="reg-link">${esc(p.code)}</a>`,
        `<a href="product-details.html?id=${p.id}" class="reg-link" style="font-weight:500;">${esc(p.name)}</a>`,
        esc(p.unitMeasure || '—'),
        `₱${Number(p.unitPrice).toFixed(2)}`
      ],
      stamp: (p) => p.stampInfo,
      actions: (p, state) => state === 'Active'
        ? [{ act: 'prices', label: 'Prices' }, { act: 'edit', label: 'Edit' }, { act: 'delete', label: 'Delete' }]
        : [{ act: 'restore', label: 'Restore' }],
      onAdd: () => { window.location.href = 'product-details.html'; },
      onAction: async (act, id) => {
        const p = db.products.find(x => x.id === id);
        if (!p) return;
        if (act === 'prices') return openPriceHistory(id, 'Active');
        if (act === 'edit') { window.location.href = `product-details.html?id=${id}`; return; }
        if (act === 'delete') {
          if (!(await confirmDialog({ title: 'Delete this product?', message: `${p.name} will be marked Inactive. You can restore it later.` }))) return;
        }
        const next = act === 'delete' ? 'Inactive' : 'Active';
        const { error } = await sb.from('products').update({ status: next }).eq('id', id);
        if (error) return showToast('Error: ' + error.message);
        await touchStamp('products', id);
        addLog(next === 'Inactive' ? 'Product deleted' : 'Product restored', p.code);
        await syncFromSupabase(); reg.render();
        showToast(next === 'Inactive' ? 'Product deleted.' : 'Product restored.');
      }
    });
    reg.render();
  }

  // =========================================================
  // PRODUCT DETAILS FORM (add a product, or view / update a selected one)
  // =========================================================
  if (page === 'product-details') {
    initShell('products', 'Products');
    const pid = new URLSearchParams(window.location.search).get('id');
    const editing = pid ? db.products.find(p => p.id === pid) : null;
    const f = (id) => document.getElementById(id);

    if (editing) {
      f('prod-name').value = editing.name || '';
      f('prod-sku').value = editing.sku || '';
      f('prod-cat').value = editing.category || '';
      f('prod-uom').value = editing.unitMeasure || '';
      f('prod-price').value = Number(editing.unitPrice).toFixed(2);
      f('prod-desc').value = editing.description || '';
      if (editing.effectiveDate) HopeCalendar.setISO('prod-date', editing.effectiveDate, true);
      const sub = document.querySelector('.page-subtitle');
      if (sub) sub.textContent = `${editing.code} — view and update this product's information.`;
      const note = document.querySelector('#product-form .text-xs[style*="text-muted"]');
      if (note) note.textContent = `* Required fields · Editing ${editing.code}`;
      const saveBtn = document.querySelector('#product-form button[type="submit"]');
      if (saveBtn) saveBtn.textContent = '✓ Save changes';
    }

    f('product-form').onsubmit = async (e) => {
      e.preventDefault();
      const editor = db.userProfile?.display_name || db.currentRole;
      const price = parseFloat(f('prod-price').value);
      const date = HopeCalendar.getISO('prod-date') || new Date().toISOString().slice(0, 10);
      const fields = {
        product_name: f('prod-name').value.trim(),
        sku: f('prod-sku').value.trim(),
        category: f('prod-cat').value.trim(),
        unit: f('prod-uom').value.trim(),
        description: f('prod-desc').value.trim()
      };
      if (!fields.product_name || !fields.sku || isNaN(price)) return showToast('Product name, SKU and unit price are required.');

      if (editing) {
        const priceChanged = Number(editing.unitPrice) !== price || (editing.effectiveDate || '') !== date;
        const upd = { ...fields };
        if (priceChanged) { upd.unit_price = price; upd.current_price = price; upd.effective_date = date; }
        const { error } = await sb.from('products').update(upd).eq('id', editing.id);
        if (error) return showToast('Error: ' + error.message);
        if (priceChanged) {
          await sb.from('price_history').insert({ product_id: editing.id, previous_price: editing.unitPrice, new_price: price, effective_date: date, changed_by: editor });
        }
        await touchStamp('products', editing.id);
        addLog('Product edited', editing.code);
        showToast('Product updated.');
      } else {
        const { data, error } = await sb.from('products').insert({ ...fields, unit_price: price, current_price: price, effective_date: date, status: 'Active' }).select().single();
        if (error) return showToast('Error: ' + error.message);
        await sb.from('price_history').insert({ product_id: data.id, previous_price: 0, new_price: price, effective_date: date, changed_by: editor });
        addLog('Product added', fields.product_name);
        showToast('Product saved.');
      }
      setTimeout(() => { window.location.href = 'products.html'; }, 700);
    };
  }

  // =========================================================
  // HUMAN RESOURCES
  // =========================================================
  if (page === 'human-resources') {
    initShell('hr', 'Human Resources');
    const urlParams = new URLSearchParams(window.location.search);
    let hrTab = urlParams.get('tab') || 'employees';
    let statusFilter = 'Active';
    let currentPage = 1;
    let selectedHrIds = [];

    function openEmployeeModal(editEmp = null) {
      let currentStatus = editEmp ? (editEmp.status || 'Active') : 'Active';
      document.getElementById('modal-root').innerHTML = `
        <div class="modal-backdrop" onclick="this.remove()">
          <div class="modal-card" style="max-width:520px; width:95%;" onclick="event.stopPropagation()">
            <div class="flex justify-between items-start mb-4 pb-3 border-b" style="border-color:var(--border-color);">
              <div>
                <h3 class="text-lg font-bold">${editEmp ? 'Edit Employee' : 'Add Employee'}</h3>
                <p class="text-xs" style="color:var(--text-secondary);">Update employee details, dates, and availability.</p>
              </div>
              <button type="button" class="text-sm px-2 py-1" onclick="document.getElementById('modal-root').innerHTML=''">✕</button>
            </div>
            <form id="modal-emp-form">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-4">
                <div><label class="form-label">Employee ID</label><input type="text" value="${editEmp ? editEmp.code : 'Auto-generated'}" readonly class="form-input" /></div>
                <div><label class="form-label">Gender</label><select id="m-emp-gender" class="form-input"><option value="M" ${editEmp?.gender === 'M' ? 'selected' : ''}>Male (M)</option><option value="F" ${editEmp?.gender === 'F' ? 'selected' : ''}>Female (F)</option></select></div>
                <div><label class="form-label">First Name *</label><input type="text" id="m-emp-first" value="${editEmp ? esc(editEmp.firstName) : ''}" required class="form-input" /></div>
                <div><label class="form-label">Last Name *</label><input type="text" id="m-emp-last" value="${editEmp ? esc(editEmp.lastName) : ''}" required class="form-input" /></div>
                <div><label class="form-label">Birth Date</label><input type="date" id="m-emp-birth" value="${editEmp?.birthDate || ''}" class="form-input" /></div>
                <div><label class="form-label">Hire Date</label><input type="date" id="m-emp-hire" value="${editEmp?.hireDate || ''}" class="form-input" /></div>
                <div><label class="form-label">Separation Date</label><input type="date" id="m-emp-sep" value="${editEmp?.sepDate || ''}" class="form-input" /></div>
                <div>
                  <label class="form-label">Status</label>
                  <div class="status-toggle-group">
                    <button type="button" class="status-toggle-btn ${currentStatus === 'Active' ? 'active-state' : ''}" data-val="Active">ACTIVE</button>
                    <button type="button" class="status-toggle-btn ${currentStatus === 'Inactive' ? 'active-state' : ''}" data-val="Inactive">INACTIVE</button>
                  </div>
                </div>
              </div>
              <div class="flex justify-end gap-2.5 pt-3 border-t" style="border-color:var(--border-color);">
                <button type="button" class="btn-secondary" onclick="document.getElementById('modal-root').innerHTML=''">Cancel</button>
                <button type="submit" class="btn-primary">Save changes</button>
              </div>
            </form>
          </div>
        </div>`;

      HopeCalendar.enhance(document.getElementById('modal-root'));

      document.querySelectorAll('#modal-emp-form .status-toggle-btn').forEach(btn => {
        btn.onclick = () => {
          currentStatus = btn.dataset.val;
          document.querySelectorAll('#modal-emp-form .status-toggle-btn').forEach(b => b.classList.remove('active-state'));
          btn.classList.add('active-state');
        };
      });

      document.getElementById('modal-emp-form').onsubmit = async (e) => {
        e.preventDefault();
        const payload = {
          first_name: document.getElementById('m-emp-first').value.trim(),
          last_name: document.getElementById('m-emp-last').value.trim(),
          gender: document.getElementById('m-emp-gender').value,
          birth_date: HopeCalendar.getISO('m-emp-birth') || null,
          hire_date: HopeCalendar.getISO('m-emp-hire') || null,
          sep_date: HopeCalendar.getISO('m-emp-sep') || null,
          status: currentStatus
        };
        const { error } = editEmp
          ? await sb.from('employees').update(payload).eq('id', editEmp.id)
          : await sb.from('employees').insert(payload);
        if (error) return showToast(error.message);
        addLog(editEmp ? 'Employee updated' : 'Employee added', `${payload.first_name} ${payload.last_name}`);
        selectedHrIds = [];
        document.getElementById('modal-root').innerHTML = '';
        if (editEmp) await touchStamp('employees', editEmp.id);
        await syncFromSupabase(); renderHR(); showToast('Employee saved.');
      };
    }

    function openJobModal(editJob = null) {
      let currentStatus = editJob ? (editJob.status || 'Active') : 'Active';
      const nextCode = editJob ? editJob.code : `JOB-${String(db.jobs.length + 1).padStart(3, '0')}`;
      const deptOptions = `<option value="">Select department</option>` + db.departments.map(d =>
        `<option value="${d.id}" ${editJob?.departmentId === d.id ? 'selected' : ''}>${esc(d.name)}</option>`
      ).join('');

      document.getElementById('modal-root').innerHTML = `
        <div class="modal-backdrop" onclick="this.remove()">
          <div class="modal-card" style="max-width:460px; width:95%;" onclick="event.stopPropagation()">
            <div class="flex justify-between items-start mb-4 pb-3 border-b" style="border-color:var(--border-color);">
              <div>
                <h3 class="text-lg font-bold">${editJob ? 'Edit Job' : 'Add Job'}</h3>
                <p class="text-xs" style="color:var(--text-secondary);">Update job details, department and availability.</p>
              </div>
              <button type="button" class="text-sm px-2 py-1" onclick="document.getElementById('modal-root').innerHTML=''">✕</button>
            </div>
            <form id="modal-job-form" class="space-y-3.5">
              <div><label class="form-label">Job ID</label><input type="text" value="${nextCode}" readonly class="form-input" style="background:#f5f2ea;" /></div>
              <div><label class="form-label">Job name *</label><input type="text" id="m-job-title" value="${editJob ? esc(editJob.title) : ''}" required class="form-input" /></div>
              <div><label class="form-label">Department</label><select id="m-job-dept" class="form-input">${deptOptions}</select></div>
              <div><label class="form-label">Description</label><textarea id="m-job-desc" rows="2" class="form-input">${editJob ? esc(editJob.description) : ''}</textarea></div>
              <div>
                <label class="form-label">Status</label>
                <div class="status-toggle-group">
                  <button type="button" class="status-toggle-btn ${currentStatus === 'Active' ? 'active-state' : ''}" data-val="Active">ACTIVE</button>
                  <button type="button" class="status-toggle-btn ${currentStatus === 'Inactive' ? 'active-state' : ''}" data-val="Inactive">INACTIVE</button>
                </div>
              </div>
              <div class="flex justify-end gap-2.5 pt-3 border-t" style="border-color:var(--border-color);">
                <button type="button" class="btn-secondary" onclick="document.getElementById('modal-root').innerHTML=''">Cancel</button>
                <button type="submit" class="btn-primary">Save changes</button>
              </div>
            </form>
          </div>
        </div>`;

      document.querySelectorAll('#modal-job-form .status-toggle-btn').forEach(btn => {
        btn.onclick = () => {
          currentStatus = btn.dataset.val;
          document.querySelectorAll('#modal-job-form .status-toggle-btn').forEach(b => b.classList.remove('active-state'));
          btn.classList.add('active-state');
        };
      });

      document.getElementById('modal-job-form').onsubmit = async (e) => {
        e.preventDefault();
        const title = document.getElementById('m-job-title').value.trim();
        const desc = document.getElementById('m-job-desc').value.trim() || title;
        const deptId = document.getElementById('m-job-dept').value || null;
        const payload = { job_title: title, description: desc, department_id: deptId, status: currentStatus };
        const { error } = editJob
          ? await sb.from('jobs').update(payload).eq('id', editJob.id)
          : await sb.from('jobs').insert(payload);
        if (error) return showToast(error.message);
        selectedHrIds = [];
        document.getElementById('modal-root').innerHTML = '';
        if (editJob) await touchStamp('jobs', editJob.id);
        await syncFromSupabase(); renderHR(); showToast('Job saved.');
      };
    }

    function openDepartmentModal(editDept = null) {
      let currentStatus = editDept ? (editDept.status || 'Active') : 'Active';
      const nextCode = editDept ? editDept.code : `DEP-${String(db.departments.length + 1).padStart(3, '0')}`;

      document.getElementById('modal-root').innerHTML = `
        <div class="modal-backdrop" onclick="this.remove()">
          <div class="modal-card" style="max-width:460px; width:95%;" onclick="event.stopPropagation()">
            <div class="flex justify-between items-start mb-4 pb-3 border-b" style="border-color:var(--border-color);">
              <div>
                <h3 class="text-lg font-bold">${editDept ? 'Edit Department' : 'Add Department'}</h3>
                <p class="text-xs" style="color:var(--text-secondary);">Update department details and availability.</p>
              </div>
              <button type="button" class="text-sm px-2 py-1" onclick="document.getElementById('modal-root').innerHTML=''">✕</button>
            </div>
            <form id="modal-dept-form" class="space-y-3.5">
              <div><label class="form-label">Department ID</label><input type="text" value="${nextCode}" readonly class="form-input" style="background:#f5f2ea;" /></div>
              <div><label class="form-label">Department name *</label><input type="text" id="m-dept-name" value="${editDept ? esc(editDept.name) : ''}" required class="form-input" /></div>
              <div><label class="form-label">Description</label><textarea id="m-dept-desc" rows="2" class="form-input">${editDept ? esc(editDept.description) : ''}</textarea></div>
              <div>
                <label class="form-label">Status</label>
                <div class="status-toggle-group">
                  <button type="button" class="status-toggle-btn ${currentStatus === 'Active' ? 'active-state' : ''}" data-val="Active">ACTIVE</button>
                  <button type="button" class="status-toggle-btn ${currentStatus === 'Inactive' ? 'active-state' : ''}" data-val="Inactive">INACTIVE</button>
                </div>
              </div>
              <div class="flex justify-end gap-2.5 pt-3 border-t" style="border-color:var(--border-color);">
                <button type="button" class="btn-secondary" onclick="document.getElementById('modal-root').innerHTML=''">Cancel</button>
                <button type="submit" class="btn-primary">Save changes</button>
              </div>
            </form>
          </div>
        </div>`;

      document.querySelectorAll('#modal-dept-form .status-toggle-btn').forEach(btn => {
        btn.onclick = () => {
          currentStatus = btn.dataset.val;
          document.querySelectorAll('#modal-dept-form .status-toggle-btn').forEach(b => b.classList.remove('active-state'));
          btn.classList.add('active-state');
        };
      });

      document.getElementById('modal-dept-form').onsubmit = async (e) => {
        e.preventDefault();
        const name = document.getElementById('m-dept-name').value.trim();
        const desc = document.getElementById('m-dept-desc').value.trim();
        const payload = { department_name: name, description: desc, status: currentStatus };
        const { error } = editDept
          ? await sb.from('departments').update(payload).eq('id', editDept.id)
          : await sb.from('departments').insert(payload);
        if (error) return showToast(error.message);
        selectedHrIds = [];
        document.getElementById('modal-root').innerHTML = '';
        if (editDept) await touchStamp('departments', editDept.id);
        await syncFromSupabase(); renderHR(); showToast('Department saved.');
      };
    }

    const hrRoot = document.querySelector('main.content-area');
    const closeHrModal = () => { document.getElementById('modal-root').innerHTML = ''; };
    const hrEditor = () => db.userProfile?.display_name || db.currentRole;
    const regs = {};

    function hrTopHtml() {
      return `<div class="mb-4">${pillsHtml([{ key: 'employees', label: 'Employees' }, { key: 'jobs', label: 'Jobs' }, { key: 'departments', label: 'Departments' }], hrTab, 'data-hrtab')}</div>`;
    }
    function hrBindTop(root) {
      root.querySelectorAll('[data-hrtab]').forEach(b => b.onclick = () => { hrTab = b.dataset.hrtab; renderHR(); });
    }
    function renderHR() { (regs[hrTab] || regs.employees).render(); }

    async function hrSetStatus(table, id, status, label) {
      const { error } = await sb.from(table).update({ status }).eq('id', id);
      if (error) return showToast('Error: ' + error.message);
      await touchStamp(table, id);
      addLog(status === 'Active' ? `${label} restored` : `${label} deleted`, id);
      await syncFromSupabase(); renderHR();
      showToast(status === 'Active' ? `${label} restored.` : `${label} deleted.`);
    }
    async function hrDelete(table, id, label, name) {
      if (!(await confirmDialog({ title: `Delete this ${label.toLowerCase()}?`, message: `${name} will be marked Inactive. You can restore it later.` }))) return;
      await hrSetStatus(table, id, 'Inactive', label);
    }

    // ---------- Employee Job History ----------
    const historyRecs = (eid) => db.jobHistory.filter(h => h.employeeId === eid)
      .sort((a, b) => String(b.effectiveDate).localeCompare(String(a.effectiveDate)));

    function openJobHistory(eid, filter) {
      const emp = db.employees.find(x => x.id === eid);
      if (!emp) return;
      filter = filter || 'Active';
      const all = historyRecs(eid);
      const recs = filter === 'All' ? all : all.filter(h => h.status === filter);
      const jobLabel = (id) => { const j = db.jobs.find(x => x.id === id); return j ? `${j.code} — ${j.title}` : '—'; };
      const deptLabel = (id) => { const d = db.departments.find(x => x.id === id); return d ? `${d.code} — ${d.name}` : '—'; };
      document.getElementById('modal-root').innerHTML = `
        <div class="modal-backdrop" onclick="this.remove()">
          <div class="modal-card" style="max-width:780px; width:95%;" onclick="event.stopPropagation()">
            <div class="flex justify-between items-start mb-3">
              <div>
                <h3 class="text-lg font-bold">Job History — ${esc(emp.code)}</h3>
                <p class="text-xs" style="color:var(--text-secondary);">${esc(emp.firstName)} ${esc(emp.lastName)}</p>
              </div>
              <button type="button" class="text-sm px-2 py-1" id="jh-close">✕</button>
            </div>
            <div class="flex items-center justify-between mb-3 flex-wrap gap-2">
              ${pillsHtml(['Active', 'Inactive', 'All'].map(f => ({ key: f, label: f })), filter, 'data-jf')}
              <button type="button" id="jh-add" class="btn-primary text-xs">+ Add History</button>
            </div>
            <div class="erp-table-wrap"><div class="overflow-x-auto"><table class="erp-table">
              <thead><tr><th>EFF DATE</th><th>JOB</th><th>DEPARTMENT</th><th>SALARY</th><th>STATUS</th><th>STAMP</th><th>ACTIONS</th></tr></thead>
              <tbody>
                ${recs.length === 0 ? `<tr><td colspan="7" class="text-center text-xs py-4">No job history records.</td></tr>` : recs.map(h => `
                  <tr class="${h.status === 'Inactive' ? 'reg-row-off' : ''}">
                    <td>${esc(h.effectiveDate || '—')}</td>
                    <td>${esc(jobLabel(h.jobId))}</td>
                    <td>${esc(deptLabel(h.departmentId))}</td>
                    <td class="font-bold">₱${Number(h.salary).toLocaleString('en-US')}</td>
                    <td>${statusBadge(h.status)}</td>
                    <td>${stampCell(h.stampInfo)}</td>
                    <td><div class="flex items-center gap-1.5">
                      ${h.status === 'Active'
                        ? `<button type="button" class="btn-secondary text-[11px] py-1 px-2.5" data-ja="edit" data-id="${h.id}">Edit</button><button type="button" class="btn-secondary text-[11px] py-1 px-2.5" data-ja="delete" data-id="${h.id}">Delete</button>`
                        : `<button type="button" class="btn-secondary text-[11px] py-1 px-2.5" data-ja="restore" data-id="${h.id}">Restore</button>`}
                    </div></td>
                  </tr>`).join('')}
              </tbody>
            </table></div></div>
          </div>
        </div>`;
      document.getElementById('jh-close').onclick = closeHrModal;
      document.getElementById('jh-add').onclick = () => openHistoryForm(eid, null, filter);
      document.querySelectorAll('[data-jf]').forEach(b => b.onclick = () => openJobHistory(eid, b.dataset.jf));
      document.querySelectorAll('[data-ja]').forEach(b => b.onclick = async () => {
        const rec = all.find(x => x.id === b.dataset.id);
        if (!rec) return;
        if (b.dataset.ja === 'edit') return openHistoryForm(eid, rec, filter);
        if (b.dataset.ja === 'delete') {
          if (!(await confirmDialog({ title: 'Delete this history record?', message: 'This job history record will be marked Inactive.' }))) return;
          let { error } = await sb.from('job_history').update({ status: 'Inactive' }).eq('id', rec.id);
          if (error) ({ error } = await sb.from('job_history').delete().eq('id', rec.id));
          if (error) return showToast('Error: ' + error.message);
        } else {
          const { error } = await sb.from('job_history').update({ status: 'Active' }).eq('id', rec.id);
          if (error) return showToast('Error: ' + error.message);
        }
        await syncFromSupabase();
        openJobHistory(eid, filter);
      });
    }

    function openHistoryForm(eid, rec, filter) {
      const emp = db.employees.find(x => x.id === eid);
      const jobOpts = db.jobs.filter(j => j.status === 'Active' || (rec && rec.jobId === j.id)).map(j => `<option value="${j.id}" ${rec && rec.jobId === j.id ? 'selected' : ''}>${esc(j.code)} — ${esc(j.title)}</option>`).join('');
      const deptOpts = db.departments.filter(d => d.status === 'Active' || (rec && rec.departmentId === d.id)).map(d => `<option value="${d.id}" ${rec && rec.departmentId === d.id ? 'selected' : ''}>${esc(d.code)} — ${esc(d.name)}</option>`).join('');
      document.getElementById('modal-root').innerHTML = `
        <div class="modal-backdrop" onclick="this.remove()">
          <div class="modal-card" style="max-width:440px; width:95%;" onclick="event.stopPropagation()">
            <div class="flex justify-between items-start mb-4">
              <div><h3 class="text-lg font-bold">${rec ? 'Edit History' : 'Add History'} — ${esc(emp.code)}</h3><p class="text-xs" style="color:var(--text-secondary);">${esc(emp.firstName)} ${esc(emp.lastName)}</p></div>
              <button type="button" class="text-sm px-2 py-1" id="hf-close">✕</button>
            </div>
            <form id="hf-form">
              <div class="grid grid-cols-1 gap-3.5 mb-4">
                <div><label class="form-label">Effective Date *</label><input type="date" id="hf-date" value="${rec ? esc(rec.effectiveDate) : ''}" required class="form-input" /></div>
                <div><label class="form-label">Job *</label><select id="hf-job" required class="form-input"><option value="">Select job</option>${jobOpts}</select></div>
                <div><label class="form-label">Department *</label><select id="hf-dept" required class="form-input"><option value="">Select department</option>${deptOpts}</select></div>
                <div><label class="form-label">Salary *</label><input type="number" min="0" step="0.01" id="hf-salary" value="${rec ? Number(rec.salary) : ''}" required class="form-input" /></div>
              </div>
              <div class="flex justify-end gap-2 pt-3 border-t" style="border-color:var(--border-color);">
                <button type="button" class="btn-secondary text-xs" id="hf-cancel">Cancel</button>
                <button type="submit" class="btn-primary text-xs">Save</button>
              </div>
            </form>
          </div>
        </div>`;
      HopeCalendar.enhance(document.getElementById('modal-root'));
      document.getElementById('hf-close').onclick = () => openJobHistory(eid, filter);
      document.getElementById('hf-cancel').onclick = () => openJobHistory(eid, filter);
      document.getElementById('hf-form').onsubmit = async (e) => {
        e.preventDefault();
        const payload = {
          employee_id: eid,
          effective_date: HopeCalendar.getISO('hf-date'),
          job_id: document.getElementById('hf-job').value,
          department_id: document.getElementById('hf-dept').value,
          salary: parseFloat(document.getElementById('hf-salary').value)
        };
        if (!payload.effective_date || !payload.job_id || !payload.department_id || isNaN(payload.salary)) return showToast('Fill in every field.');
        let error;
        if (rec) ({ error } = await sb.from('job_history').update(payload).eq('id', rec.id));
        else ({ error } = await sb.from('job_history').insert(payload));
        if (error) return showToast('Error: ' + error.message);
        if (rec) await touchStamp('job_history', rec.id);
        await syncFromSupabase();
        openJobHistory(eid, filter);
        showToast('Job history saved.');
      };
    }

    // ---------- Registers ----------
    regs.employees = createRegister({
      root: hrRoot, title: 'Employees', addLabel: '+ Add Employee', searchPlaceholder: 'Search employees...',
      topHtml: hrTopHtml, bindTop: hrBindTop,
      columns: ['EMP NO', 'LAST NAME', 'FIRST NAME', 'GENDER', 'BIRTH DATE', 'HIRE DATE', 'SEP DATE'],
      items: () => db.employees, status: (e) => e.status, id: (e) => e.id,
      searchText: (e) => `${e.code} ${e.firstName} ${e.lastName} ${e.gender || ''} ${e.email || ''}`,
      cells: (e) => [`<span class="font-bold">${esc(e.code)}</span>`, esc(e.lastName || '—'), esc(e.firstName || '—'), esc(e.gender || '—'), esc(e.birthDate || '—'), esc(e.hireDate || '—'), esc(e.sepDate || '—')],
      stamp: (e) => e.stampInfo,
      actions: (e, state) => state === 'Active' ? [{ act: 'history', label: 'History' }, { act: 'edit', label: 'Edit' }, { act: 'delete', label: 'Delete' }] : [{ act: 'restore', label: 'Restore' }],
      onAdd: () => openEmployeeModal(null),
      onAction: async (act, id) => {
        const e = db.employees.find(x => x.id === id);
        if (!e) return;
        if (act === 'history') return openJobHistory(id, 'Active');
        if (act === 'edit') return openEmployeeModal(e);
        if (act === 'delete') return hrDelete('employees', id, 'Employee', `${e.firstName} ${e.lastName}`);
        if (act === 'restore') return hrSetStatus('employees', id, 'Active', 'Employee');
      }
    });
    regs.jobs = createRegister({
      root: hrRoot, title: 'Jobs', addLabel: '+ Add Job', searchPlaceholder: 'Search jobs...',
      topHtml: hrTopHtml, bindTop: hrBindTop,
      columns: ['JOB CODE', 'DESCRIPTION'],
      items: () => db.jobs, status: (j) => j.status, id: (j) => j.id,
      searchText: (j) => `${j.code} ${j.title} ${j.description || ''}`,
      cells: (j) => [`<span class="font-bold">${esc(j.code)}</span>`, esc(j.title || '—')],
      stamp: (j) => j.stampInfo,
      actions: (j, state) => state === 'Active' ? [{ act: 'edit', label: 'Edit' }, { act: 'delete', label: 'Delete' }] : [{ act: 'restore', label: 'Restore' }],
      onAdd: () => openJobModal(null),
      onAction: async (act, id) => {
        const j = db.jobs.find(x => x.id === id);
        if (!j) return;
        if (act === 'edit') return openJobModal(j);
        if (act === 'delete') return hrDelete('jobs', id, 'Job', j.title);
        if (act === 'restore') return hrSetStatus('jobs', id, 'Active', 'Job');
      }
    });
    regs.departments = createRegister({
      root: hrRoot, title: 'Departments', addLabel: '+ Add Department', searchPlaceholder: 'Search departments...',
      topHtml: hrTopHtml, bindTop: hrBindTop,
      columns: ['DEPT CODE', 'DEPARTMENT NAME'],
      items: () => db.departments, status: (d) => d.status, id: (d) => d.id,
      searchText: (d) => `${d.code} ${d.name}`,
      cells: (d) => [`<span class="font-bold">${esc(d.code)}</span>`, esc(d.name || '—')],
      stamp: (d) => d.stampInfo,
      actions: (d, state) => state === 'Active' ? [{ act: 'edit', label: 'Edit' }, { act: 'delete', label: 'Delete' }] : [{ act: 'restore', label: 'Restore' }],
      onAdd: () => openDepartmentModal(null),
      onAction: async (act, id) => {
        const d = db.departments.find(x => x.id === id);
        if (!d) return;
        if (act === 'edit') return openDepartmentModal(d);
        if (act === 'delete') return hrDelete('departments', id, 'Department', d.name);
        if (act === 'restore') return hrSetStatus('departments', id, 'Active', 'Department');
      }
    });
    if (!regs[hrTab]) hrTab = 'employees';
    renderHR();
  }

  // =========================================================
  // STANDALONE HR FORMS
  // =========================================================
  if (page === 'employee-details') {
    initShell('hr', 'Human Resources');
    document.getElementById('emp-job').innerHTML = `<option value="">Select job</option>` + db.jobs.map(j => `<option value="${j.id}">${esc(j.title)}</option>`).join('');
    document.getElementById('emp-dept').innerHTML = `<option value="">Select department</option>` + db.departments.map(d => `<option value="${d.id}">${esc(d.name)}</option>`).join('');
    document.getElementById('employee-form').onsubmit = async (e) => {
      e.preventDefault();
      const { error } = await sb.from('employees').insert({
        first_name: document.getElementById('emp-first').value.trim(),
        last_name: document.getElementById('emp-last').value.trim(),
        email: document.getElementById('emp-email').value.trim(),
        phone: document.getElementById('emp-phone').value.trim(),
        job_id: document.getElementById('emp-job').value || null,
        department_id: document.getElementById('emp-dept').value || null,
        hire_date: HopeCalendar.getISO('emp-start') || null,
        status: document.getElementById('emp-status').value || 'Active'
      });
      if (error) return showToast(error.message);
      window.location.href = 'human-resources.html?tab=employees';
    };
  }

  if (page === 'job-details') {
    initShell('hr', 'Human Resources');
    document.getElementById('job-dept').innerHTML = `<option value="">Select department</option>` + db.departments.map(d => `<option value="${d.id}">${esc(d.name)}</option>`).join('');
    document.getElementById('job-form').onsubmit = async (e) => {
      e.preventDefault();
      const { error } = await sb.from('jobs').insert({
        job_title: document.getElementById('job-title').value.trim(),
        department_id: document.getElementById('job-dept').value || null,
        description: document.getElementById('job-desc').value.trim(),
        status: 'Active'
      });
      if (error) return showToast(error.message);
      window.location.href = 'human-resources.html?tab=jobs';
    };
  }

  if (page === 'department-details') {
    initShell('hr', 'Human Resources');
    document.getElementById('dept-form').onsubmit = async (e) => {
      e.preventDefault();
      const { error } = await sb.from('departments').insert({
        department_name: document.getElementById('dept-name').value.trim(),
        description: document.getElementById('dept-desc').value.trim(),
        status: 'Active'
      });
      if (error) return showToast(error.message);
      window.location.href = 'human-resources.html?tab=departments';
    };
  }

  // =========================================================
  // RECORD A PAYMENT FORM
  // =========================================================
  if (page === 'record-payment') {
    initShell('sales', 'Sales');
    const saleSel = document.getElementById('pay-sale');
    saleSel.innerHTML = `<option value="">Select sale</option>` + db.sales.map(s => `<option value="${s.id}">${s.code} (₱${Number(s.total).toFixed(2)})</option>`).join('');
    document.getElementById('payment-form').onsubmit = async (e) => {
      e.preventDefault();
      const saleId = saleSel.value;
      const amount = parseFloat(document.getElementById('pay-amount').value);
      const payDate = HopeCalendar.getISO('pay-date');
      if (!payDate) return showToast('Please select a payment date.');

      const { error } = await sb.from('payments').insert({
        sale_id: saleId, amount, payment_date: payDate,
        method: document.getElementById('pay-method').value,
        reference: document.getElementById('pay-ref').value.trim(),
        notes: document.getElementById('pay-notes').value.trim()
      });
      if (error) return showToast('Error: ' + error.message);

      const sale = db.sales.find(s => s.id === saleId);
      if (sale) {
        const prevPaid = db.payments.filter(p => p.saleId === saleId).reduce((sum, p) => sum + p.amount, 0);
        const newPaid = prevPaid + amount;
        const newBal = Math.max(0, sale.total - newPaid);
        await sb.from('sales').update({ balance: newBal, payment_status: newBal === 0 ? 'Paid' : 'Partial' }).eq('id', saleId);
      }
      addLog('Payment recorded', `₱${amount.toFixed(2)}`);
      window.location.href = 'sales.html';
    };
  }

  // =========================================================
  // USER MANAGEMENT (Admin: Users only · Superadmin: everyone)
  // =========================================================
  if (page === 'roles-access') {
    initShell('users', 'User Management');
    ensureRegStyle();
    const isSuper = db.currentRole === 'Superadmin';
    const me = db.userProfile?.id;
    const root = document.querySelector('main.content-area');
    const closeModal = () => { document.getElementById('modal-root').innerHTML = ''; };
    let currentPage = 1, q = '';

    const roleBadge = (r) => `<span class="reg-badge" style="background:${r === 'User' ? '#e3efe3;color:#2b5434' : '#e1e8f5;color:#2d4a8a'};text-transform:uppercase;">${esc(r)}</span>`;
    const stateBadge = (s) => `<span class="reg-badge ${s === 'Active' ? 'on' : 'off'}">${esc(s === 'Blocked' ? 'Blocked' : s)}</span>`;

    function visibleAccounts() {
      return db.accounts.filter(a => a.status !== 'Deleted' && (isSuper || a.role !== 'Superadmin'));
    }
    function actionsFor(a) {
      if (!isSuper && a.role !== 'User') return [];
      const list = [];
      if (a.id !== me) list.push(a.status === 'Blocked' ? { act: 'unblock', label: 'Unblock' } : { act: 'block', label: 'Block' });
      if (a.role === 'User') list.push({ act: 'rights', label: 'Rights' });
      list.push({ act: 'edit', label: 'Edit' });
      return list;
    }

    function openEdit(acc) {
      const roles = isSuper ? ['User', 'Admin', 'Superadmin'] : ['User'];
      document.getElementById('modal-root').innerHTML = `
        <div class="modal-backdrop" onclick="this.remove()">
          <div class="modal-card" style="max-width:460px; width:95%;" onclick="event.stopPropagation()">
            <div class="flex justify-between items-start mb-4">
              <div><h3 class="text-lg font-bold">Edit User</h3><p class="text-xs" style="color:var(--text-secondary);">${esc(acc.email)}</p></div>
              <button type="button" class="text-sm px-2 py-1" id="eu-close">✕</button>
            </div>
            <form id="eu-form">
              <div class="mb-3.5"><label class="form-label">Display Name *</label><input type="text" id="eu-name" value="${esc(acc.username)}" required class="form-input" /></div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-5">
                <div><label class="form-label">Role</label><select id="eu-role" class="form-input" ${(acc.id === me || !isSuper) ? 'disabled' : ''}>${roles.map(r => `<option value="${r}" ${acc.role === r ? 'selected' : ''}>${r}</option>`).join('')}</select></div>
                <div><label class="form-label">Status</label><select id="eu-status" class="form-input" ${acc.id === me ? 'disabled' : ''}><option value="Active" ${acc.status !== 'Blocked' ? 'selected' : ''}>Active</option><option value="Blocked" ${acc.status === 'Blocked' ? 'selected' : ''}>Blocked</option></select></div>
              </div>
              <div class="flex gap-2.5"><button type="submit" class="btn-primary flex-1 justify-center">Save Changes</button><button type="button" class="btn-secondary" id="eu-cancel">Cancel</button></div>
            </form>
          </div>
        </div>`;
      document.getElementById('eu-close').onclick = closeModal;
      document.getElementById('eu-cancel').onclick = closeModal;
      document.getElementById('eu-form').onsubmit = async (e) => {
        e.preventDefault();
        const upd = { display_name: document.getElementById('eu-name').value.trim() };
        if (acc.id !== me) upd.status = document.getElementById('eu-status').value;
        if (isSuper && acc.id !== me) upd.role = document.getElementById('eu-role').value;
        const { error } = await sb.from('user_profiles').update(upd).eq('id', acc.id);
        if (error) return showToast(error.message);
        addLog('Account edited', acc.username);
        closeModal(); await syncFromSupabase(); render(); showToast('User updated.');
      };
    }

    function openRights(acc) {
      const saved = db.permissions[acc.id] || {};
      const configured = Object.keys(saved).length > 0;
      const groupOn = (g) => {
        const m = moduleOn(saved, g.id);
        if (m !== null) return m;
        return configured ? false : g.id !== 'reports_mgmt'; // same defaults the app enforces
      };
      const itemOn = (g, item) => {
        if (!configured) return g.id !== 'reports_mgmt';
        return Boolean(saved[g.id]?.[item]);
      };
      document.getElementById('modal-root').innerHTML = `
        <div class="modal-backdrop" onclick="this.remove()">
          <div class="modal-card" style="max-width:620px; width:95%;" onclick="event.stopPropagation()">
            <div class="flex justify-between items-start mb-4">
              <div><h3 class="text-lg font-bold">Rights — ${esc(acc.username)}</h3><p class="text-xs" style="color:var(--text-secondary);">${esc(acc.email)}</p></div>
              <button type="button" class="text-sm px-2 py-1" id="rg-close">✕</button>
            </div>
            <div class="space-y-3.5 overflow-y-auto pr-1 mb-5" style="max-height:60vh;">
              ${USER_RIGHTS_GROUPS.map(g => {
                const on = groupOn(g);
                return `
                <div class="border rounded-lg p-3.5" style="border-color:var(--border-color); background:#fcfbf8;">
                  <div class="flex items-center justify-between mb-2">
                    <label class="flex items-center gap-2 font-bold text-xs"><input type="checkbox" class="rg-mod" data-g="${g.id}" ${on ? 'checked' : ''} /> ${esc(g.title)}</label>
                    <div class="flex gap-1.5"><button type="button" class="btn-secondary text-[10px] py-0.5 px-2 rg-all" data-g="${g.id}">All</button><button type="button" class="btn-secondary text-[10px] py-0.5 px-2 rg-none" data-g="${g.id}">None</button></div>
                  </div>
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    ${g.items.map(item => `<label class="flex items-center gap-2 text-xs rg-lbl" style="${on ? '' : 'opacity:.45;'}"><input type="checkbox" class="rights-item-cb" data-group="${g.id}" data-item="${esc(item)}" ${itemOn(g, item) ? 'checked' : ''} ${on ? '' : 'disabled'} /><span>${esc(item)}</span></label>`).join('')}
                  </div>
                </div>`;
              }).join('')}
            </div>
            <div class="flex gap-2.5"><button type="button" id="rg-save" class="btn-primary flex-1 justify-center">Save Rights</button><button type="button" class="btn-secondary" id="rg-cancel">Cancel</button></div>
          </div>
        </div>`;
      const items = (g) => document.querySelectorAll(`.rights-item-cb[data-group="${g}"]`);
      const setEnabled = (g, on) => items(g).forEach(cb => { cb.disabled = !on; cb.closest('.rg-lbl').style.opacity = on ? '' : '.45'; });
      document.querySelectorAll('.rg-mod').forEach(m => m.onchange = () => setEnabled(m.dataset.g, m.checked));
      document.querySelectorAll('.rg-all').forEach(b => b.onclick = () => {
        document.querySelector(`.rg-mod[data-g="${b.dataset.g}"]`).checked = true;
        setEnabled(b.dataset.g, true); items(b.dataset.g).forEach(cb => { cb.checked = true; });
      });
      document.querySelectorAll('.rg-none').forEach(b => b.onclick = () => items(b.dataset.g).forEach(cb => { cb.checked = false; }));
      document.getElementById('rg-close').onclick = closeModal;
      document.getElementById('rg-cancel').onclick = closeModal;
      document.getElementById('rg-save').onclick = async () => {
        const matrix = {};
        USER_RIGHTS_GROUPS.forEach(g => {
          const on = document.querySelector(`.rg-mod[data-g="${g.id}"]`).checked;
          matrix[g.id] = { _enabled: on };
          items(g.id).forEach(cb => { matrix[g.id][cb.dataset.item] = on && cb.checked; });
        });
        const { error } = await sb.from('user_profiles').update({ permissions: matrix }).eq('id', acc.id);
        if (error) return showToast(error.message);
        db.permissions[acc.id] = matrix;
        addLog('Rights updated', acc.username);
        closeModal(); showToast(`Saved rights for ${acc.username}.`);
      };
    }

    async function setStatus(acc, status) {
      const { error } = await sb.from('user_profiles').update({ status }).eq('id', acc.id);
      if (error) return showToast(error.message);
      addLog(status === 'Blocked' ? 'Account blocked' : 'Account unblocked', acc.username);
      await syncFromSupabase(); render();
      showToast(status === 'Blocked' ? `${acc.username} is blocked.` : `${acc.username} is unblocked.`);
    }

    function render() {
      const list = visibleAccounts().filter(a => `${a.username} ${a.email} ${a.role}`.toLowerCase().includes(q.toLowerCase()));
      const pg = paginate(list, currentPage);
      currentPage = pg.currentPage;
      const hadFocus = document.activeElement && document.activeElement.id === 'um-search';
      root.innerHTML = `
        <div class="flex items-center justify-between mb-2 flex-wrap gap-3">
          <h1 class="page-title" style="margin:0; font-size:22px;">User Management</h1>
          <div class="flex items-center gap-2">
            <input type="text" id="um-search" value="${esc(q)}" placeholder="Search name, email, or role..." class="form-input" style="padding:6px 12px; width:230px; font-size:12px;" />
            <button type="button" id="um-add" class="btn-primary">+ Add User</button>
          </div>
        </div>
        <p class="text-xs mb-4" style="color:var(--text-secondary);">${isSuper ? 'Superadmin: manage all accounts, assign the Admin role, and set rights for Users.' : 'Admin: manage Users only. Superadmin accounts are hidden and cannot be modified.'}</p>
        <div class="erp-table-wrap"><div class="overflow-x-auto"><table class="erp-table">
          <thead><tr><th>NAME</th><th>EMAIL</th><th>ROLE</th><th>STATUS</th><th>ACTIONS</th></tr></thead>
          <tbody>${pg.slice.length === 0 ? `<tr><td colspan="5"><div class="empty-state-box"><div class="empty-icon-box">👤</div><div class="text-xs font-semibold">No accounts found.</div></div></td></tr>` : pg.slice.map(a => {
            const acts = actionsFor(a);
            return `<tr>
              <td class="font-semibold">${esc(a.username)}</td><td>${esc(a.email || '—')}</td>
              <td>${roleBadge(a.role)}</td><td>${stateBadge(a.status)}</td>
              <td>${acts.length ? `<div class="flex gap-1.5">${acts.map(x => `<button type="button" class="btn-secondary text-[11px] py-1 px-2.5" data-act="${x.act}" data-id="${a.id}">${x.label}</button>`).join('')}</div>` : '<span style="color:var(--text-muted);">—</span>'}</td>
            </tr>`; }).join('')}</tbody>
        </table></div>
        <div class="table-footer"><div>${list.length} records</div><div class="flex items-center gap-2"><span>${list.length === 0 ? 'No pages' : `Page ${pg.currentPage} of ${pg.totalPages}`}</span><button type="button" id="um-prev" class="page-nav-btn" ${pg.currentPage <= 1 ? 'disabled' : ''}>‹</button><button type="button" id="um-next" class="page-nav-btn" ${pg.currentPage >= pg.totalPages ? 'disabled' : ''}>›</button></div></div></div>`;

      const si = document.getElementById('um-search');
      si.oninput = () => { q = si.value; currentPage = 1; render(); };
      if (hadFocus) { si.focus(); try { si.setSelectionRange(q.length, q.length); } catch (e) {} }
      document.getElementById('um-add').onclick = () => { window.location.href = 'account-details.html'; };
      document.getElementById('um-prev').onclick = () => { currentPage--; render(); };
      document.getElementById('um-next').onclick = () => { currentPage++; render(); };
      root.querySelectorAll('[data-act]').forEach(b => b.onclick = async () => {
        const acc = db.accounts.find(x => x.id === b.dataset.id);
        if (!acc) return;
        // Admins may only touch User accounts (UI check; enforce the same rule in Supabase policies).
        if (!isSuper && acc.role !== 'User') return;
        if (b.dataset.act === 'edit') return openEdit(acc);
        if (b.dataset.act === 'rights') return openRights(acc);
        if (b.dataset.act === 'block') {
          if (!(await confirmDialog({ title: 'Block this account?', message: `${acc.username} will no longer be able to sign in.`, confirmText: 'Block' }))) return;
          return setStatus(acc, 'Blocked');
        }
        if (b.dataset.act === 'unblock') return setStatus(acc, 'Active');
      });
    }
    render();
  }

  // =========================================================
  // REPORTS (read-only: Print + Save as PDF)
  // =========================================================
  if (page === 'reports') {
    initShell('reports', 'Reports');
    ensureRegStyle();
    if (!document.getElementById('hope-print-style')) {
      const st = document.createElement('style');
      st.id = 'hope-print-style';
      st.textContent = `@media print {
        aside.sidebar, header.topbar, footer.footer-bar, .no-print, .hope-loader { display: none !important; }
        .main-wrapper { margin: 0 !important; width: 100% !important; padding: 0 !important; }
        .content-area { padding: 0 !important; }
        body { background: #fff !important; }
        .erp-table-wrap { box-shadow: none !important; border: 1px solid #999 !important; }
        .erp-table th, .erp-table td { padding: 6px 10px !important; }
        tr { page-break-inside: avoid; }
      }`;
      document.head.appendChild(st);
    }
    const root = document.querySelector('main.content-area');
    const money = (n) => '₱' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const canSee = (label) => db.currentRole !== 'User' ? true : userCan('reports_mgmt', label);

    const REPORTS = [
      { key: 'top-customers', label: 'Top Customers', title: 'Top Customers by Sales', params: true },
      { key: 'product-list', label: 'Product Master List', title: 'Product Master List (Current Price)' },
      { key: 'top-products', label: 'Top Products', title: 'Top Products by Sales Amount', params: true },
      { key: 'active-employees', label: 'Active Employees', title: 'Active Employees (Not Separated)', note: 'Employees with no separation date.' },
      { key: 'all-employees', label: 'All Employees', title: 'All Employees (Including Separated)' },
      { key: 'job-history', label: 'Employee Job History', title: 'Employee Job History', employee: true },
      { key: 'top-sales', label: 'Top Sales', title: 'Top Sales', params: true }
    ].filter(r => canSee(r.label));

    if (!REPORTS.length) {
      root.innerHTML = `<div class="empty-state-box"><div class="empty-icon-box">📊</div><div class="text-xs font-semibold">No reports have been granted to this account yet.</div></div>`;
    } else {
      let current = REPORTS[0].key;
      const inputs = { from: '', to: '', topN: 10, empId: '' };
      const inRange = (d) => (!inputs.from || (d || '') >= inputs.from) && (!inputs.to || (d || '') <= inputs.to);
      const topN = () => Math.max(1, parseInt(inputs.topN, 10) || 10);
      const activeSalesInRange = () => db.sales.filter(s => s.status === 'Active' && inRange(s.date));
      const activeLines = (s) => s.items.filter(i => i.status === 'Active');

      function build(key) {
        if (key === 'top-customers') {
          const m = new Map();
          activeSalesInRange().forEach(s => activeLines(s).forEach(i => m.set(s.customerId, (m.get(s.customerId) || 0) + i.total)));
          const rows = [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, topN()).map(([cid, t], i) => {
            const c = db.customers.find(x => x.id === cid);
            return [String(i + 1), c ? c.code : '—', c ? c.name : '—', money(t)];
          });
          return { columns: ['RANK', 'CUST NO', 'CUSTOMER NAME', 'TOTAL SALES'], rows, weights: [1, 1.4, 4, 2], bold: [1] };
        }
        if (key === 'product-list') {
          const rows = db.products.filter(p => p.status === 'Active').sort((a, b) => a.code.localeCompare(b.code))
            .map(p => [p.code, p.name || '—', p.unitMeasure || '—', money(p.unitPrice)]);
          return { columns: ['PROD CODE', 'DESCRIPTION', 'UNIT', 'CURRENT PRICE'], rows, weights: [1.5, 4, 1.5, 2], bold: [0] };
        }
        if (key === 'top-products') {
          const m = new Map();
          activeSalesInRange().forEach(s => activeLines(s).forEach(i => {
            const cur = m.get(i.productId) || { qty: 0, amt: 0 };
            cur.qty += i.qty; cur.amt += i.total; m.set(i.productId, cur);
          }));
          const rows = [...m.entries()].sort((a, b) => b[1].amt - a[1].amt).slice(0, topN()).map(([pid, v], i) => {
            const p = db.products.find(x => x.id === pid);
            return [String(i + 1), p ? p.code : '—', p ? p.name : '—', String(v.qty), money(v.amt)];
          });
          return { columns: ['RANK', 'PROD CODE', 'DESCRIPTION', 'QTY SOLD', 'SALES AMOUNT'], rows, weights: [1, 1.6, 4, 1.4, 2], bold: [1] };
        }
        if (key === 'active-employees' || key === 'all-employees') {
          const all = key === 'all-employees';
          const list = db.employees.filter(e => all || (e.status === 'Active' && !e.sepDate)).sort((a, b) => a.code.localeCompare(b.code));
          const rows = list.map(e => {
            const base = [e.code, e.lastName || '—', e.firstName || '—', e.gender || '—', e.birthDate || '—', e.hireDate || '—'];
            return all ? [...base, e.sepDate || '—', e.status === 'Active' ? 'Active' : 'Inactive'] : base;
          });
          const columns = ['EMP NO', 'LAST NAME', 'FIRST NAME', 'GENDER', 'BIRTH DATE', 'HIRE DATE'];
          return { columns: all ? [...columns, 'SEP DATE', 'STATUS'] : columns, rows, bold: [0] };
        }
        if (key === 'job-history') {
          const rows = db.jobHistory.filter(h => h.employeeId === inputs.empId && h.status === 'Active')
            .sort((a, b) => String(b.effectiveDate).localeCompare(String(a.effectiveDate)))
            .map(h => {
              const j = db.jobs.find(x => x.id === h.jobId), d = db.departments.find(x => x.id === h.departmentId);
              return [h.effectiveDate || '—', j ? `${j.code} — ${j.title}` : '—', d ? `${d.code} — ${d.name}` : '—', '₱' + Number(h.salary).toLocaleString('en-US')];
            });
          return { columns: ['EFF DATE', 'JOB', 'DEPARTMENT', 'SALARY'], rows, weights: [1.4, 3, 3, 1.6], bold: [] };
        }
        // top-sales
        const rows = activeSalesInRange().sort((a, b) => b.total - a.total).slice(0, topN()).map((s, i) => {
          const c = db.customers.find(x => x.id === s.customerId), e = db.employees.find(x => x.id === s.employeeId);
          return [String(i + 1), s.code, s.date || '—', c ? c.name : '—', e ? `${e.firstName} ${e.lastName}` : '—', money(s.total)];
        });
        return { columns: ['RANK', 'TRANS NO', 'DATE', 'CUSTOMER', 'EMPLOYEE', 'TOTAL'], rows, weights: [1, 1.4, 1.6, 3.5, 3, 1.8], bold: [1] };
      }

      function subtitleFor(rep) {
        const parts = [];
        if (rep.params) {
          parts.push(`From: ${inputs.from || 'start'}  To: ${inputs.to || 'today'}  Top N: ${topN()}`);
        }
        if (rep.employee) {
          const e = db.employees.find(x => x.id === inputs.empId);
          parts.push(e ? `Employee: ${e.code} ${e.firstName} ${e.lastName}` : 'Employee: none selected');
        }
        parts.push(`Generated ${new Date().toLocaleString()}`);
        return parts.join('   |   ');
      }

      function renderTable() {
        const rep = REPORTS.find(r => r.key === current);
        const data = build(current);
        document.getElementById('rpt-table').innerHTML = `
          <div class="erp-table-wrap"><div class="overflow-x-auto"><table class="erp-table">
            <thead><tr>${data.columns.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead>
            <tbody>${data.rows.length === 0
              ? `<tr><td colspan="${data.columns.length}"><div class="empty-state-box"><div class="empty-icon-box">📊</div><div class="text-xs font-semibold">${rep.employee && !inputs.empId ? 'Choose an employee to see the history.' : 'No data for this report.'}</div></div></td></tr>`
              : data.rows.map(r => `<tr>${r.map((c, i) => `<td${(data.bold || []).includes(i) ? ' class="font-bold"' : ''}>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody>
          </table></div></div>`;
        return { rep, data };
      }

      function render() {
        const rep = REPORTS.find(r => r.key === current);
        root.innerHTML = `
          <div class="no-print mb-4">${pillsHtml(REPORTS.map(r => ({ key: r.key, label: r.label })), current, 'data-rt')}</div>
          <h2 class="text-lg font-bold mb-1">${esc(rep.title)}</h2>
          ${rep.note ? `<p class="text-xs mb-3" style="color:var(--text-secondary);">${esc(rep.note)}</p>` : '<div class="mb-2"></div>'}
          <div class="flex items-end justify-between gap-3 flex-wrap mb-4 no-print">
            <div class="flex items-end gap-3 flex-wrap">
              ${rep.params ? `
                <div><label class="form-label">From</label><input type="date" id="rpt-from" value="${esc(inputs.from)}" class="form-input" style="width:170px;" /></div>
                <div><label class="form-label">To</label><input type="date" id="rpt-to" value="${esc(inputs.to)}" class="form-input" style="width:170px;" /></div>
                <div><label class="form-label">Top N</label><input type="number" min="1" id="rpt-topn" value="${inputs.topN}" class="form-input" style="width:80px;" /></div>
                <button type="button" id="rpt-clear" class="btn-secondary text-xs">Clear dates</button>` : ''}
              ${rep.employee ? `
                <div><label class="form-label">Employee</label><select id="rpt-emp" class="form-input" style="min-width:260px;"><option value="">Select employee</option>
                  ${db.employees.slice().sort((a, b) => a.code.localeCompare(b.code)).map(e => `<option value="${e.id}" ${e.id === inputs.empId ? 'selected' : ''}>${esc(e.code)} — ${esc(e.firstName)} ${esc(e.lastName)}</option>`).join('')}
                </select></div>` : ''}
            </div>
            <div class="flex gap-2">
              <button type="button" id="rpt-print" class="btn-secondary text-xs">🖨 Print</button>
              <button type="button" id="rpt-pdf" class="btn-primary text-xs">Save as PDF</button>
            </div>
          </div>
          <div id="rpt-table"></div>`;
        HopeCalendar.enhance(root);
        root.querySelectorAll('[data-rt]').forEach(b => b.onclick = () => { current = b.dataset.rt; render(); });
        const bind = (id, key, fn) => { const el = document.getElementById(id); if (el) { const h = () => { inputs[key] = fn ? fn(el) : el.value; renderTable(); }; el.addEventListener('change', h); el.addEventListener('input', h); } };
        bind('rpt-from', 'from', () => HopeCalendar.getISO('rpt-from'));
        bind('rpt-to', 'to', () => HopeCalendar.getISO('rpt-to'));
        bind('rpt-topn', 'topN');
        bind('rpt-emp', 'empId');
        const clr = document.getElementById('rpt-clear');
        if (clr) clr.onclick = () => { inputs.from = ''; inputs.to = ''; render(); };
        document.getElementById('rpt-print').onclick = () => window.print();
        document.getElementById('rpt-pdf').onclick = () => {
          const { rep: r, data } = renderTable();
          const blob = buildReportPdf({ title: r.title, subtitle: subtitleFor(r), columns: data.columns, rows: data.rows, weights: data.weights });
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = `${r.key}-${new Date().toISOString().slice(0, 10)}.pdf`;
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(a.href), 2000);
          addLog('Report exported', r.title);
        };
        renderTable();
      }
      render();
    }
  }

  // =========================================================
  // ACCOUNT DETAILS (account-details.html)
  // =========================================================
  if (page === 'account-details') {
    initShell('users', 'User Management');
    if (db.currentRole === 'Admin') { const rs = document.getElementById('acc-role'); if (rs) rs.innerHTML = '<option value="User" selected>User</option>'; }
    document.getElementById('account-form').onsubmit = async (e) => {
      e.preventDefault();
      const pwd = document.getElementById('acc-pass').value;
      const confirmPwd = document.getElementById('acc-confirm').value;
      if (pwd !== confirmPwd) return showToast('Passwords do not match.');

      const username = document.getElementById('acc-username').value.trim();
      const email = document.getElementById('acc-email').value.trim();
      const role = document.getElementById('acc-role').value;
      const status = document.getElementById('acc-status').value;

      const { data, error } = await sb.auth.signUp({ email, password: pwd, options: { data: { display_name: username } } });
      if (error) return showToast(error.message);

      if (data?.user) {
        await sb.from('user_profiles').upsert({ id: data.user.id, email, display_name: username, role, status }, { onConflict: 'id' });
      }
      addLog('Account created', `${username} (${role})`);
      window.location.href = 'roles-access.html';
    };
  }

  // =========================================================
  // PERMISSIONS MATRIX (permissions.html)
  // =========================================================
  if (page === 'permissions') {
    initShell('users', 'User Management');
    const MODULES = ['Customers', 'Products', 'Human Resources', 'Sales', 'Reports', 'User Management'];
    const ACTIONS = ['View', 'Add', 'Edit', 'Delete', 'Restore', 'Print / PDF'];
    document.getElementById('tab-perm-accounts').textContent = `Accounts (${db.accounts.length})`;

    const accSel = document.getElementById('perm-account-select');
    const roleSel = document.getElementById('perm-role-select');
    accSel.innerHTML = `<option value="">Select account</option>` + db.accounts.map(a => `<option value="${a.id}">${esc(a.username)} (${esc(a.role)})</option>`).join('');

    function renderMatrix() {
      const acc = db.accounts.find(a => a.id === accSel.value);
      if (acc) roleSel.value = acc.role;
      document.getElementById('perm-selected-badge').textContent = acc ? acc.username : 'No account selected';
      document.getElementById('btn-save-perms').disabled = !acc;

      const saved = acc && db.permissions[acc.id] ? db.permissions[acc.id] : {};
      document.getElementById('perm-tbody').innerHTML = MODULES.map(mod => `
        <tr>
          <td class="font-medium">${mod}</td>
          ${ACTIONS.map(act => {
            const checked = saved[mod] && saved[mod][act] ? 'checked' : '';
            return `<td class="text-center"><input type="checkbox" class="perm-cb" data-mod="${mod}" data-act="${act}" ${checked} /></td>`;
          }).join('')}
        </tr>`).join('');
    }

    accSel.onchange = renderMatrix;
    document.getElementById('btn-clear-selection').onclick = () => { accSel.value = ''; roleSel.value = ''; renderMatrix(); };
    document.getElementById('btn-save-perms').onclick = async () => {
      const accId = accSel.value;
      if (!accId) return;
      const matrix = { ...(db.permissions[accId] || {}) };
      document.querySelectorAll('.perm-cb').forEach(cb => {
        if (!matrix[cb.dataset.mod]) matrix[cb.dataset.mod] = {};
        matrix[cb.dataset.mod][cb.dataset.act] = cb.checked;
      });
      const { error } = await sb.from('user_profiles').update({ role: roleSel.value || 'User', permissions: matrix }).eq('id', accId);
      if (error) return showToast(error.message);
      db.permissions[accId] = matrix;
      showToast('Module permissions saved to database.');
    };
    renderMatrix();
  }

  PageLoader.hide();
});
