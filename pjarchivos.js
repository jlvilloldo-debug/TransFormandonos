/* =====================================================================
   📁 ARCHIVOS DEL PROYECTO · v5.34
   Planillas (Excel / CSV) y PDF de cada proyecto, con versiones.
   - Coordinación (PM, supervisor, coordinador, admin con permiso de edición) sube y versiona.
   - Técnicos: solo ven. Contratistas: solo si el documento está marcado "visible para contratistas".
   - La app lee el Excel SOLO como valores (sin fórmulas, macros, vínculos ni estilos) y guarda los
     datos en la base; todo texto se muestra con esc().
   - "🔗 Vincular con Sitios" (apagado por defecto): cruza la columna Nodo con los sitios del
     proyecto; muestra los datos en la ficha del sitio y las fechas en Gantt y Calendario. No modifica sitios.
   Servidor: 52_archivos_proyecto.sql (tabla proj_files, bucket privado proj-archivos, funciones pjf_*).
   ===================================================================== */
const PJF_MAX = 5 * 1024 * 1024, PJF_ROWS = 20000, PJF_COLS = 100, PJF_CELLS = 250000, PJF_SHEETS = 30;
const PJF_BUCKET = 'proj-archivos';
const PJF_MIME = { xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', csv: 'text/csv', pdf: 'application/pdf' };
const PJF_LIST_COLS = 'id,series_id,title,file_name,kind,version,is_current,size_bytes,storage_path,link_on,link_cfg,for_contr,by_name,at';
const PJF = { view: null };   // documento abierto en el visor {id, s (hoja), q (búsqueda), lim}

const pjfKB = b => b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
const pjfMissing = e => /proj_files|pjf_|PGRST20[25]|42P01|42883|schema cache/i.test(((e && (e.message || e.code)) || '') + (e?.code || ''));
const pjfMissingMsg = 'Falta habilitar Archivos en el servidor: cargá 52_archivos_proyecto.sql en Supabase (SQL Editor).';
const pjfNorm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/* ---------- fechas: celdas Date, AAAA-MM-DD, DD/MM/AAAA, DD-MM-AA y número de serie de Excel ---------- */
function pjfDate(v){
  if (v == null || v === '') return null;
  if (v instanceof Date && !isNaN(v)) return v.getFullYear() + '-' + String(v.getMonth() + 1).padStart(2, '0') + '-' + String(v.getDate()).padStart(2, '0');
  if (typeof v === 'number' && v > 30000 && v < 80000){ const d = new Date(Math.round((v - 25569) * 864e5)); return d.toISOString().slice(0, 10); }
  const s = String(v).trim(); let m;
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) return `${m[1]}-${m[2]}-${m[3]}`;
  if ((m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2}|\d{4})$/))){
    const y = m[3].length === 2 ? '20' + m[3] : m[3], mo = +m[2], d = +m[1];
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }
  return null;
}
/* valor de celda para guardar: texto (máx. 2000), número, fecha AAAA-MM-DD; nada de objetos */
function pjfCell(c){
  if (c == null) return '';
  if (c instanceof Date) return pjfDate(c) || '';
  if (typeof c === 'number') return Number.isFinite(c) ? c : '';
  if (typeof c === 'boolean') return c ? 'Sí' : 'No';
  return String(c).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').slice(0, 2000);
}
const pjfTxt = c => c === '' || c == null ? '' : typeof c === 'number' ? (Number.isInteger(c) ? String(c) : c.toLocaleString('es-AR', { maximumFractionDigits: 4 })) : /^\d{4}-\d{2}-\d{2}$/.test(c) ? fmtD(c) : String(c);

/* ---------- convierte el libro en hojas {name, pre, cols, rows}: encabezado detectado, sin hojas ocultas ---------- */
function pjfSheetsFromWb(wb){
  const out = [], warn = []; let cells = 0;
  const hidden = new Set((wb.Workbook?.Sheets || []).filter(s => s.Hidden).map(s => s.name));
  for (const name of wb.SheetNames){
    if (out.length >= PJF_SHEETS){ warn.push(`Solo se toman las primeras ${PJF_SHEETS} hojas.`); break; }
    if (hidden.has(name)){ warn.push(`Hoja oculta "${name}" no se muestra.`); continue; }
    const ws = wb.Sheets[name]; if (!ws) continue;
    let aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: true, blankrows: false });
    if (!aoa.length) continue;
    if (aoa.length > PJF_ROWS + 20){ warn.push(`"${name}": se toman las primeras ${PJF_ROWS} filas.`); aoa = aoa.slice(0, PJF_ROWS + 20); }
    aoa = aoa.map(r => r.slice(0, PJF_COLS).map(pjfCell));
    // encabezado: entre las primeras 15 filas, la que tiene más textos (mínimo 2)
    let h = 0, best = -1;
    aoa.slice(0, 15).forEach((r, i) => { const n = r.filter(c => typeof c === 'string' && c.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(c)).length; if (n >= 2 && n > best){ best = n; h = i; } });
    const pre = aoa.slice(0, h).map(r => r.filter(c => c !== '').map(pjfTxt).join(' · ')).filter(Boolean).slice(0, 6).map(t => t.slice(0, 300));
    let body = aoa.slice(h + 1);
    const width = Math.max(aoa[h].length, ...body.map(r => { let k = r.length; while (k && r[k - 1] === '') k--; return k; }), 1);
    const seen = new Map();
    const cols = Array.from({ length: width }, (_, i) => {
      let t = String(aoa[h][i] ?? '').replace(/\s+/g, ' ').trim().slice(0, 120) || `Columna ${i + 1}`;
      const k = t.toLowerCase(); if (seen.has(k)){ seen.set(k, seen.get(k) + 1); t += ` (${seen.get(k)})`; } else seen.set(k, 1);
      return t;
    });
    body = body.map(r => { const x = r.slice(0, width); while (x.length < width) x.push(''); return x; }).filter(r => r.some(c => c !== ''));
    if (body.length > PJF_ROWS) body = body.slice(0, PJF_ROWS);
    cells += body.length * width;
    if (cells > PJF_CELLS) throw new Error(`La planilla es demasiado grande para verla en la app (más de ${PJF_CELLS.toLocaleString('es-AR')} celdas).`);
    out.push({ name: String(name).slice(0, 60), pre, cols, rows: body });
  }
  if (!out.length) throw new Error('El archivo no tiene datos para mostrar.');
  return { sheets: out, warn };
}

/* ---------- lectura segura del archivo elegido ---------- */
async function pjfSha(buf){ const h = await crypto.subtle.digest('SHA-256', buf); return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join(''); }
async function pjfRead(file){
  if (!file) throw new Error('No se eligió archivo.');
  const ext = (String(file.name).match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase();
  if (!['xlsx', 'csv', 'pdf'].includes(ext)) throw new Error(ext === 'xlsm' ? 'No se aceptan Excel con macros (.xlsm). Guardalo como .xlsx.' : 'Solo se aceptan Excel (.xlsx), CSV o PDF.');
  if (file.size > PJF_MAX) throw new Error('El archivo supera 5 MB.');
  if (!file.size) throw new Error('El archivo está vacío.');
  const buf = await file.arrayBuffer(), u8 = new Uint8Array(buf.slice(0, 8));
  const sha = await pjfSha(buf);
  if (ext === 'pdf'){
    if (String.fromCharCode(...u8.slice(0, 5)) !== '%PDF-') throw new Error('El archivo no es un PDF válido.');
    return { ext, kind: 'pdf', sha, size: file.size, sheets: null, warn: [] };
  }
  await needLib('xlsx');
  let wb;
  if (ext === 'xlsx'){
    if (!(u8[0] === 0x50 && u8[1] === 0x4B)) throw new Error('El archivo no es un Excel .xlsx válido.');
    // macros o controles escondidos: los nombres de las partes del .xlsx están en texto plano dentro del archivo
    const raw = new TextDecoder('latin1').decode(new Uint8Array(buf));
    if (/vbaProject\.bin|vbaData\.xml|\/activeX\//i.test(raw)) throw new Error('El Excel trae macros o controles escondidos: no se acepta. Guardalo como .xlsx común (sin macros).');
    // solo valores: sin fórmulas, estilos ni HTML. bookVBA solo para DETECTAR macros escondidas (nunca se ejecutan).
    wb = XLSX.read(buf, { type: 'array', cellDates: true, cellFormula: false, cellHTML: false, cellStyles: false, bookVBA: true, sheetRows: PJF_ROWS + 50 });
    if (wb.vbaraw) throw new Error('El Excel trae macros escondidas: no se acepta. Guardalo como .xlsx sin macros.');
  } else {
    const txt = new TextDecoder('utf-8').decode(buf);
    if (txt.slice(0, 65536).includes('\u0000')) throw new Error('El CSV no es un archivo de texto válido.');
    // raw: todo como texto (así 05/12/2026 es 5 de diciembre y no 12 de mayo); las fechas las interpreta pjfDate
    wb = XLSX.read(txt.replace(/^\uFEFF/, ''), { type: 'string', raw: true, cellDates: false, cellFormula: false, cellHTML: false, sheetRows: PJF_ROWS + 50 });
  }
  const r = pjfSheetsFromWb(wb);
  if (JSON.stringify(r.sheets).length > 6e6) throw new Error('La planilla es demasiado grande para verla en la app.');
  return { ext, kind: 'tabla', sha, size: file.size, sheets: r.sheets, warn: r.warn };
}

/* ---------- qué cambió entre dos versiones ---------- */
function pjfKeyCol(sh){
  const n = sh.rows.length; if (!n) return -1;
  const uniq = i => { const v = sh.rows.map(r => pjfNorm(r[i])).filter(Boolean); return v.length >= n * 0.9 && new Set(v).size === v.length; };
  const pref = sh.cols.map((c, i) => [c, i]).filter(([c]) => /\b(nodo|sitio|site|codigo|c[oó]digo|id|serie|nombre)\b/i.test(pjfNorm(c))).map(([, i]) => i);
  for (const i of pref) if (uniq(i)) return i;
  for (let i = 0; i < Math.min(sh.cols.length, 4); i++) if (uniq(i)) return i;
  return -1;
}
function pjfDiff(oldS, newS){
  const res = { sheets: [], add: 0, del: 0, chg: 0 };
  const byName = new Map((oldS || []).map(s => [s.name, s]));
  for (const s of newS || []){
    const o = byName.get(s.name); byName.delete(s.name);
    if (!o){ res.sheets.push({ name: s.name, nueva: true, add: s.rows.length, del: 0, chg: 0, det: [] }); res.add += s.rows.length; continue; }
    const colsAdd = s.cols.filter(c => !o.cols.includes(c)), colsDel = o.cols.filter(c => !s.cols.includes(c));
    const kc = pjfKeyCol(s), kn = kc >= 0 ? s.cols[kc] : null, ko = kn ? o.cols.indexOf(kn) : -1;
    const key = (r, cols, i, k) => k >= 0 ? pjfNorm(r[k]) : '#' + i;
    const om = new Map(o.rows.map((r, i) => [key(r, o.cols, i, ko), r]));
    const det = []; let add = 0, del = 0, chg = 0;
    const lab = (r, cols, k) => k >= 0 ? String(pjfTxt(r[k])) : String(pjfTxt(r.find(c => c !== '') ?? '')).slice(0, 60);
    s.rows.forEach((r, i) => {
      const k = key(r, s.cols, i, kc), prev = om.get(k);
      if (!prev){ add++; if (det.length < 300) det.push({ t: 'add', k: lab(r, s.cols, kc) }); return; }
      om.delete(k);
      const cells = [];
      s.cols.forEach((c, j) => { const oj = o.cols.indexOf(c); if (oj < 0) return; const a = prev[oj] ?? '', b = r[j] ?? ''; if (String(a) !== String(b)) cells.push([c, a, b]); });
      if (cells.length){ chg++; if (det.length < 300) det.push({ t: 'chg', k: lab(r, s.cols, kc), cells: cells.slice(0, 12) }); }
    });
    for (const r of om.values()){ del++; if (det.length < 300) det.push({ t: 'del', k: lab(r, o.cols, ko) }); }
    res.sheets.push({ name: s.name, add, del, chg, colsAdd, colsDel, key: kn, det });
    res.add += add; res.del += del; res.chg += chg;
  }
  for (const o of byName.values()){ res.sheets.push({ name: o.name, quitada: true, add: 0, del: o.rows.length, chg: 0, det: [] }); res.del += o.rows.length; }
  return res;
}
const pjfDiffTxt = d => !d || d.add == null ? '' : (d.add || d.del || d.chg) ? [d.add ? `${d.add} fila${d.add === 1 ? '' : 's'} nueva${d.add === 1 ? '' : 's'}` : '', d.chg ? `${d.chg} modificada${d.chg === 1 ? '' : 's'}` : '', d.del ? `${d.del} quitada${d.del === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ') : 'sin cambios en los datos';
function pjfDiffHTML(d){
  if (!d?.sheets?.length) return '<p class="muted sm">Sin detalle de cambios.</p>';
  const v = c => esc(pjfTxt(c) || '(vacío)');
  return d.sheets.map(s => `<div style="margin-top:8px"><b>${esc(s.name)}</b> <span class="sm muted">${s.nueva ? 'hoja nueva' : s.quitada ? 'hoja quitada' : esc(pjfDiffTxt(s))}${s.key ? ` · comparado por "${esc(s.key)}"` : ''}</span>
    ${(s.colsAdd || []).length ? `<div class="sm">➕ Columnas nuevas: ${s.colsAdd.map(esc).join(', ')}</div>` : ''}${(s.colsDel || []).length ? `<div class="sm">➖ Columnas quitadas: ${s.colsDel.map(esc).join(', ')}</div>` : ''}
    ${(s.det || []).length ? `<div class="tblwrap" style="max-height:30vh;overflow:auto;margin-top:4px"><table class="tbl"><tbody>${s.det.map(x => `<tr><td style="white-space:nowrap">${x.t === 'add' ? '🟢 Nueva' : x.t === 'del' ? '🔴 Quitada' : '🟡 Cambió'}</td><td><b>${esc(x.k)}</b>${x.cells ? `<div class="sm">${x.cells.map(([c, a, b]) => `${esc(c)}: <s class="muted">${v(a)}</s> → <b>${v(b)}</b>`).join('<br>')}</div>` : ''}</td></tr>`).join('')}</tbody></table></div>` : ''}</div>`).join('');
}

/* ---------- vínculo con sitios ---------- */
const PJF_GUESS = { node: /^(nodo|sitio|site|epi|localidad)\b/, group: /^(traza|zona|grupo|base)\b/, prog: /programad|plan/, real: /realizad|ejecutad|real\b/, state: /^estado\b/ };
function pjfGuessCfg(sheets){
  for (const sh of sheets || []){
    const f = re => sh.cols.find(c => re.test(pjfNorm(c))) || '';
    const node = f(PJF_GUESS.node); if (!node) continue;
    return { sheet: sh.name, node, group: f(PJF_GUESS.group), prog: f(PJF_GUESS.prog), real: f(PJF_GUESS.real), state: f(PJF_GUESS.state) };
  }
  return null;
}
/* busca el sitio del proyecto que corresponde al nombre del nodo: igual, alias, o contenido sin ambigüedad */
function pjfSiteMatcher(sites){
  const strip = s => pjfNorm(s).replace(/^(epi|nodo|sitio|nd|n)\s+/, '').replace(/^\d+\s+/, '').trim();
  const ex = new Map(); const list = [];
  for (const s of sites){
    const names = [s.name, ...(Array.isArray(s.aliases) ? s.aliases : String(s.aliases || '').split(/[;,|]/))].map(strip).filter(Boolean);
    names.forEach(n => { if (!ex.has(n)) ex.set(n, s); else if (ex.get(n) !== s) ex.set(n, null); });
    list.push([s, names]);
  }
  return raw => {
    const k = strip(raw); if (!k) return null;
    if (ex.has(k)) return ex.get(k);
    if (k.length < 4) return null;
    const re = new RegExp('(^| )' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '( |$)');
    const hits = list.filter(([, ns]) => ns.some(n => re.test(n) || (n.length >= 4 && new RegExp('(^| )' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '( |$)').test(k))));
    return hits.length === 1 ? hits[0][0] : null;
  };
}
/* filas de la planilla vinculada, ya con sitio y fechas */
function pjfLinkRows(doc, sites){
  const cfg = doc.link_cfg || {}, sh = (doc.sheets || []).find(s => s.name === cfg.sheet) || (doc.sheets || [])[0];
  if (!sh) return { rows: [], miss: [] };
  const ix = n => n ? sh.cols.indexOf(n) : -1, iN = ix(cfg.node), iG = ix(cfg.group), iP = ix(cfg.prog), iR = ix(cfg.real), iS = ix(cfg.state);
  if (iN < 0) return { rows: [], miss: [], err: `La columna "${cfg.node || 'Nodo'}" ya no está en la hoja "${sh.name}".` };
  const match = pjfSiteMatcher(sites), rows = [], miss = [];
  sh.rows.forEach((r, i) => {
    const node = String(pjfTxt(r[iN])).trim(); if (!node) return;
    const site = match(node); if (!site) miss.push(node);
    rows.push({ i, node, site, group: iG >= 0 ? String(pjfTxt(r[iG])) : '', prog: iP >= 0 ? pjfDate(r[iP]) : null, real: iR >= 0 ? pjfDate(r[iR]) : null,
      state: iS >= 0 ? String(pjfTxt(r[iS])) : '', cells: sh.cols.map((c, j) => [c, r[j]]).filter(([, v]) => v !== '' && v != null) });
  });
  return { rows, miss, sheet: sh.name };
}

/* ---------- datos ---------- */
async function pjfList(pid){
  return cached('pjf:' + pid, () => sb.from('proj_files').select(PJF_LIST_COLS).eq('project_id', pid).eq('is_current', true).order('at', { ascending: false }));
}
async function pjfFull(id){
  return cached('pjfd:' + id, () => sb.from('proj_files').select(PJF_LIST_COLS + ',sheets,edits').eq('id', id).single());
}
async function pjfForget(pid, id){ try { await IDB.del('kv', CUR_UID + ':pjf:' + pid); if (id) await IDB.del('kv', CUR_UID + ':pjfd:' + id); await IDB.del('kv', CUR_UID + ':pjfL:' + pid); } catch {} }
/* lo que usan Gantt, Calendario y la ficha del sitio: planillas vinculadas del proyecto (null si no hay) */
async function pjfLinked(pid){
  let docs;
  try { docs = (await pjfList(pid)).filter(d => d.link_on && d.kind === 'tabla'); } catch { return null; }
  if (!docs.length) return null;
  const [sites, ps] = await Promise.all([loadSitesMap().catch(() => []), loadPS().catch(() => [])]);
  const mine = new Set(ps.filter(x => x.project_id === pid).map(x => x.site_id)), pSites = sites.filter(s => mine.has(s.id));
  const out = { docs: [], rows: [] };
  for (const d of docs){
    try { const full = await pjfFull(d.id); const r = pjfLinkRows(full, pSites); out.docs.push({ ...d, miss: r.miss, err: r.err }); r.rows.forEach(x => out.rows.push({ ...x, doc: d })); } catch {}
  }
  return out.docs.length ? out : null;
}

/* ===================== PESTAÑA 📁 ARCHIVOS ===================== */
async function pjfView(box, p){
  const manage = isManager() && canWrite() && !isContractor();
  box.innerHTML = '<div class="card muted">Cargando archivos…</div>';
  let docs;
  try { docs = await pjfList(p.id); }
  catch (e){ return void (box.innerHTML = `<div class="card"><b>${pjfMissing(e) ? '📁 Archivos todavía no está habilitado' : 'No se pudieron cargar los archivos'}</b><p class="muted">${esc(pjfMissing(e) ? (isManager() ? pjfMissingMsg : 'Avisale al administrador.') : e.message === 'OFFLINE_NODATA' ? 'Sin conexión y todavía no hay copia en este teléfono.' : errText(e))}</p></div>`); }
  box.innerHTML = `<div class="card"><div class="row between" style="gap:10px;flex-wrap:wrap"><div><h2 style="margin:0">📁 Archivos del proyecto</h2>
      <div class="sm muted">${docs.length ? `${docs.length} documento${docs.length === 1 ? '' : 's'} · se ve siempre la última versión` : 'Todavía no hay archivos en este proyecto.'}${manage ? '' : ' · solo lectura'}</div></div>
      ${manage && online() ? '<label class="btn" style="margin:0" title="Excel (.xlsx), CSV o PDF, hasta 5 MB">⬆ Subir archivo<input type="file" accept=".xlsx,.csv,.pdf" id="pjf-up" class="hidden"></label>' : ''}</div>
    ${docs.length ? `<div style="margin-top:10px">${docs.map(d => `<div class="row between" style="gap:8px;padding:10px 0;border-top:1px solid var(--line);flex-wrap:wrap">
        <div style="min-width:220px;flex:1"><b>${d.kind === 'pdf' ? '📄' : '📊'} ${esc(d.title)}</b> <span class="pill">v${d.version}</span>${d.link_on ? ' <span class="pill" title="Vinculado con Sitios, Gantt y Calendario">🔗 Vinculado</span>' : ''}${d.for_contr ? ' <span class="pill" title="Lo ven las contratistas del proyecto">👷 Contratistas</span>' : ''}
          <div class="sm muted">${esc(d.file_name)} · ${esc(pjfKB(d.size_bytes || 0))} · ${esc(fmtDT(d.at))}${d.by_name ? ' · ' + esc(d.by_name) : ''}</div></div>
        <div class="row" style="gap:6px;flex-wrap:wrap">
          ${d.kind === 'tabla' ? `<button class="btn small" data-pv="${d.id}">👁 Ver</button>` : `<button class="btn small" data-pdf="${d.id}">👁 Abrir PDF</button>`}
          ${d.storage_path && d.kind === 'tabla' ? `<button class="btn sec small" data-org="${d.id}" title="El archivo tal cual se subió (sin las correcciones hechas en la app)">⬇ Original</button>` : ''}
          ${d.kind === 'tabla' ? `<button class="btn sec small" data-xl="${d.id}" title="Los datos vigentes, con las correcciones hechas en la app">⬇ Excel</button>` : ''}
          <button class="btn sec small" data-hist="${d.series_id}">🕘 Versiones</button>
          ${manage && online() ? `<label class="btn sec small" style="margin:0">⬆ Nueva versión<input type="file" accept="${d.kind === 'pdf' ? '.pdf' : '.xlsx,.csv'}" data-nv="${d.id}" class="hidden"></label><button class="btn sec small" data-cfg="${d.id}" title="Vincular con Sitios · visible para contratistas">⚙</button>` : ''}
          ${manage && online() && can('proj', 3) ? `<button class="btn sec small" data-del="${d.series_id}" title="Borrar el documento y todas sus versiones" style="color:var(--red)">🗑</button>` : ''}
        </div></div>`).join('')}</div>` : `<p class="muted sm" style="margin:10px 0 0">${manage ? 'Subí una planilla (por ejemplo el listado de nodos con sus fechas de visita) o un PDF. Cuando cambie, subí la versión nueva: la app muestra qué cambió antes de publicarla.' : 'Cuando coordinación suba documentos, los vas a ver acá.'}</p>`}
  </div><div id="pjf-vw"></div>`;
  const byId = id => docs.find(d => d.id === id);
  $('#pjf-up')?.addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) pjfUpload(p, f, null, box); });
  box.querySelectorAll('[data-nv]').forEach(i => i.addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) pjfUpload(p, f, byId(i.dataset.nv), box); }));
  box.querySelectorAll('[data-pv]').forEach(b => b.onclick = () => { PJF.view = { id: b.dataset.pv, s: 0, q: '', lim: 300 }; pjfViewer($('#pjf-vw'), p, b.dataset.pv); });
  box.querySelectorAll('[data-pdf],[data-org]').forEach(b => b.onclick = () => pjfOriginal(byId(b.dataset.pdf || b.dataset.org)));
  box.querySelectorAll('[data-xl]').forEach(b => b.onclick = () => pjfExport(b.dataset.xl));
  box.querySelectorAll('[data-hist]').forEach(b => b.onclick = () => pjfHistory(p, b.dataset.hist));
  box.querySelectorAll('[data-cfg]').forEach(b => b.onclick = () => pjfLinkModal(p, byId(b.dataset.cfg), box));
  box.querySelectorAll('[data-del]').forEach(b => b.onclick = () => pjfDelete(p, b.dataset.del, box));
  if (PJF.view && byId(PJF.view.id)) pjfViewer($('#pjf-vw'), p, PJF.view.id);
}

/* ---------- visor (solo lectura; coordinación puede corregir una celda) ---------- */
async function pjfViewer(el, p, id, readOnlyVersion){
  if (!el) return;
  el.innerHTML = '<div class="card muted">Abriendo…</div>';
  let d;
  try { d = readOnlyVersion || await pjfFull(id); } catch (e){ return void (el.innerHTML = `<div class="card"><b>No se pudo abrir</b><p class="muted">${esc(e.message === 'OFFLINE_NODATA' ? 'Sin conexión: este documento todavía no se abrió en este teléfono.' : errText(e))}</p></div>`); }
  const st = PJF.view && PJF.view.id === id ? PJF.view : (PJF.view = { id, s: 0, q: '', lim: 300 });
  const sheets = d.sheets || [], si = Math.min(st.s, sheets.length - 1), sh = sheets[si];
  const edit = !readOnlyVersion && d.is_current && isManager() && canWrite() && online() && !isContractor();
  const q = pjfNorm(st.q), rows = sh.rows.map((r, i) => [r, i]).filter(([r]) => !q || pjfNorm(r.map(pjfTxt).join(' ')).includes(q));
  const edits = (d.edits || []).length;
  el.innerHTML = `<div class="card"><div class="row between" style="gap:8px;flex-wrap:wrap"><div><h2 style="margin:0">${esc(d.title)} <span class="pill">v${d.version}</span>${readOnlyVersion && !d.is_current ? ' <span class="pill">versión anterior</span>' : ''}</h2>
      <div class="sm muted">${esc(d.file_name)} · ${esc(fmtDT(d.at))}${edits ? ` · ✏ ${edits} corrección${edits === 1 ? '' : 'es'} hecha${edits === 1 ? '' : 's'} en la app` : ''}</div></div>
      <button class="btn sec small" id="pjf-close">Cerrar</button></div>
    ${sheets.length > 1 ? `<div class="seg" style="margin-top:10px;flex-wrap:wrap">${sheets.map((s, i) => `<button type="button" data-sh="${i}" class="${i === si ? 'on' : ''}" style="flex:0 0 auto">${esc(s.name)} <span class="sm muted">${s.rows.length}</span></button>`).join('')}</div>` : ''}
    ${sh.pre?.length ? `<div class="sm muted" style="margin-top:8px">${sh.pre.map(esc).join('<br>')}</div>` : ''}
    <div class="row" style="gap:8px;margin-top:8px;align-items:center"><input id="pjf-q" placeholder="🔎 Buscar en la hoja" value="${esc(st.q)}" maxlength="80" style="max-width:320px;margin:0"><span class="sm muted">${rows.length} de ${sh.rows.length} fila${sh.rows.length === 1 ? '' : 's'}${edit ? ' · tocá una celda para corregirla' : ''}</span></div>
    <div class="tblwrap" style="max-height:65vh;overflow:auto;margin-top:8px"><table class="tbl" style="font-size:13px"><thead><tr>${sh.cols.map(c => `<th style="position:sticky;top:0;background:var(--card,#fff);z-index:1">${esc(c)}</th>`).join('')}</tr></thead>
      <tbody>${rows.slice(0, st.lim).map(([r, i]) => `<tr>${r.map((c, j) => `<td${edit ? ` data-c="${i}:${j}" style="cursor:pointer"` : ''}${typeof c === 'number' ? ' class="num"' : ''}>${esc(pjfTxt(c))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    ${rows.length > st.lim ? `<div class="row" style="justify-content:center;margin-top:8px"><button class="btn sec small" id="pjf-more">Mostrar ${Math.min(500, rows.length - st.lim)} más</button></div>` : ''}
    ${edits && !readOnlyVersion ? `<details style="margin-top:8px"><summary class="sm">Ver correcciones hechas en la app</summary><div class="sm">${(d.edits || []).slice(-100).reverse().map(x => `${esc(fmtDT(x.at))} · ${esc(x.by || '')} · ${esc(sheets[x.s]?.name || '')} fila ${x.r + 1}, "${esc(sheets[x.s]?.cols[x.c] || '')}": <s class="muted">${esc(pjfTxt(x.old) || '(vacío)')}</s> → <b>${esc(pjfTxt(x.new) || '(vacío)')}</b>`).join('<br>')}</div></details>` : ''}
  </div>`;
  const again = () => pjfViewer(el, p, id, readOnlyVersion);
  $('#pjf-close').onclick = () => { PJF.view = null; el.innerHTML = ''; };
  el.querySelectorAll('[data-sh]').forEach(b => b.onclick = () => { st.s = +b.dataset.sh; st.q = ''; st.lim = 300; again(); });
  let tq; $('#pjf-q').oninput = e => { clearTimeout(tq); tq = setTimeout(() => { st.q = e.target.value; st.lim = 300; again().then(() => { const i = $('#pjf-q'); if (i){ i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }); }, 350); };
  $('#pjf-more')?.addEventListener('click', () => { st.lim += 500; again(); });
  el.querySelectorAll('[data-c]').forEach(td => td.onclick = () => { const [r, c] = td.dataset.c.split(':').map(Number); pjfEditCell(p, d, si, r, c, again); });
}
function pjfEditCell(p, d, si, r, c, done){
  const sh = d.sheets[si], cur = sh.rows[r][c];
  const m = modal(`<h2>Corregir celda</h2><p class="sm muted" style="margin-top:0">${esc(sh.name)} · fila ${r + 1} · <b>${esc(sh.cols[c])}</b></p>
    <input id="pjf-cv" maxlength="2000" value="${esc(typeof cur === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(cur) ? fmtD(cur) : pjfTxt(cur))}">
    <p class="sm muted">Queda registrado quién y cuándo. Al subir una versión nueva del archivo, la corrección se reemplaza por lo que traiga el archivo.</p>
    <div class="row" style="justify-content:flex-end;gap:6px"><button class="btn sec" data-close-modal>Cancelar</button><button class="btn" id="pjf-cok">Guardar</button></div>`);
  $('#pjf-cv').focus();
  $('#pjf-cok').onclick = async () => {
    if (!needOnline()) return;
    let v = $('#pjf-cv').value.trim(); const asD = pjfDate(v); if (asD && /\d/.test(v) && /[\/\-]/.test(v)) v = asD;
    $('#pjf-cok').disabled = true;
    const { error } = await sb.rpc('pjf_cell', { p_id: d.id, p_sheet: si, p_row: r, p_col: c, p_val: v });
    if (error){ $('#pjf-cok').disabled = false; return toast(pjfMissing(error) ? pjfMissingMsg : errText(error)); }
    m.close(); toast('Corregido'); await pjfForget(p.id, d.id); done();
  };
}

/* ---------- subir (nuevo documento o versión nueva) ---------- */
async function pjfUpload(p, file, prev, box){
  if (!needOnline()) return;
  let r;
  try { r = await pjfRead(file); } catch (e){ return toast(errText(e)); }
  if (prev && prev.kind !== r.kind) return toast(prev.kind === 'pdf' ? 'La versión nueva de un PDF tiene que ser PDF.' : 'La versión nueva de una planilla tiene que ser Excel o CSV.');
  let diff = null, prevFull = null;
  if (prev && r.kind === 'tabla'){ try { prevFull = await pjfFull(prev.id); diff = pjfDiff(prevFull.sheets, r.sheets); } catch {} }
  const guess = r.kind === 'tabla' ? pjfGuessCfg(r.sheets) : null;
  const sh0 = r.sheets?.[0];
  const lostEdits = prevFull?.edits?.length || 0;
  const m = modal(`<h2>${prev ? `⬆ Nueva versión de "${esc(prev.title)}"` : '⬆ Subir archivo al proyecto'}</h2>
    <p class="sm muted" style="margin-top:0">${esc(file.name)} · ${esc(pjfKB(file.size))}</p>
    ${prev ? '' : `<label>Nombre del documento</label><input id="pjf-t" maxlength="120" value="${esc(file.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' '))}">`}
    ${r.kind === 'tabla' ? `<div class="sm" style="margin-top:8px">${r.sheets.map(s => `📄 <b>${esc(s.name)}</b>: ${s.rows.length} fila${s.rows.length === 1 ? '' : 's'}, ${s.cols.length} columnas`).join('<br>')}</div>
      ${r.warn.length ? `<div class="sm" style="color:#B45309;margin-top:4px">${r.warn.map(esc).join('<br>')}</div>` : ''}
      <div class="sm muted" style="margin-top:8px">Vista previa · ${esc(sh0.name)}</div>
      <div class="tblwrap" style="max-height:28vh;overflow:auto"><table class="tbl" style="font-size:12px"><thead><tr>${sh0.cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${sh0.rows.slice(0, 6).map(x => `<tr>${x.map(c => `<td>${esc(pjfTxt(c))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
      : '<p class="sm">📄 PDF: se guarda y se abre desde la app (no se lee como tabla).</p>'}
    ${prev && r.kind === 'tabla' ? `<div class="banner ${diff && (diff.add || diff.del || diff.chg) ? 'warn' : 'trial'}" style="margin:12px 0 0"><span class="dot"></span><div style="flex:1"><b>Cambios respecto de la v${prev.version}:</b> ${esc(pjfDiffTxt(diff) || 'no se pudo comparar')}</div></div>
      <details style="margin-top:6px"><summary class="sm">Ver detalle de los cambios</summary>${pjfDiffHTML(diff)}</details>` : ''}
    ${lostEdits ? `<p class="sm" style="color:#B45309">⚠ La versión vigente tiene ${lostEdits} corrección${lostEdits === 1 ? '' : 'es'} hecha${lostEdits === 1 ? '' : 's'} en la app: con la versión nueva manda lo que traiga el archivo.</p>` : ''}
    ${!prev && guess ? `<p class="sm" style="margin-top:10px">🔗 Tiene la columna <b>${esc(guess.node)}</b>${guess.prog ? ` y <b>${esc(guess.prog)}</b>` : ''}: después de subirla podés vincularla con los Sitios, el Gantt y el Calendario desde ⚙ (queda apagado).</p>` : ''}
    <p class="sm muted">${prev ? 'La versión anterior queda en el historial (sus datos y los cambios); el archivo original que se guarda para descargar es solo el de la versión vigente.' : 'Lo ven todos los integrantes del proyecto (las contratistas no, salvo que lo habilites en ⚙).'}</p>
    <div class="row" style="justify-content:flex-end;gap:6px"><button class="btn sec" data-close-modal>Cancelar</button><button class="btn" id="pjf-go">Publicar</button></div>`, { wide: true });
  $('#pjf-go').onclick = async () => {
    if (!needOnline()) return;
    const title = prev ? prev.title : ($('#pjf-t').value.trim() || file.name);
    const btn = $('#pjf-go'); btn.disabled = true; btn.textContent = 'Subiendo…';
    const path = `${me.org_id}/${p.id}/${uid()}.${r.ext}`;
    try {
      const up = await sb.storage.from(PJF_BUCKET).upload(path, file, { contentType: PJF_MIME[r.ext], upsert: false, cacheControl: '3600' });
      if (up.error) throw up.error;
      const { data, error } = await sb.rpc('pjf_save', { p_project: p.id, p_series: prev ? prev.series_id : null, p_title: title, p_file: file.name, p_kind: r.kind,
        p_size: file.size, p_sha: r.sha, p_path: path, p_sheets: r.sheets, p_changes: diff ? { add: diff.add, del: diff.del, chg: diff.chg, sheets: diff.sheets } : {} });
      if (error){ await sb.storage.from(PJF_BUCKET).remove([path]).catch(() => {}); throw error; }
      const old = (data?.old_paths || []).filter(Boolean);
      if (old.length) await sb.storage.from(PJF_BUCKET).remove(old).catch(() => {});
      m.close(); toast(prev ? `Publicada la v${data.version}` : 'Archivo publicado');
      await pjfForget(p.id, prev?.id); PJF.view = r.kind === 'tabla' ? { id: data.id, s: 0, q: '', lim: 300 } : null;
      pjfView(box, p);
    } catch (e){
      btn.disabled = false; btn.textContent = 'Publicar';
      const t = errText(e);
      toast(pjfMissing(e) || /bucket not found|proj-archivos/i.test(t) ? pjfMissingMsg : /row-level|policy|403/i.test(t) ? 'No tenés permiso para subir archivos en este proyecto.' : /mime|not supported|invalid_mime/i.test(t) ? 'Tipo de archivo no aceptado.' : t);
    }
  };
}

/* ---------- original, exportar, historial, borrar ---------- */
async function pjfOriginal(d){
  if (!d) return;
  if (!d.storage_path) return toast('De esta versión no se guardó el archivo original.');
  if (!needOnline()) return;
  const ext = d.storage_path.split('.').pop(), nm = (d.title.replace(/[\\/:*?"<>|]/g, '').slice(0, 80) || 'archivo') + ` v${d.version}.` + ext;
  const { data, error } = await sb.storage.from(PJF_BUCKET).createSignedUrl(d.storage_path, 600, d.kind === 'pdf' ? undefined : { download: nm });
  if (error || !data?.signedUrl) return toast('No se pudo abrir: ' + errText(error || new Error('sin link')));
  const l = document.createElement('a'); l.href = data.signedUrl; l.rel = 'noopener noreferrer'; if (d.kind === 'pdf') l.target = '_blank';
  document.body.appendChild(l); l.click(); l.remove();
}
async function pjfExport(id){
  try {
    const d = await pjfFull(id); await needLib('xlsx');
    // xlSave neutraliza las celdas que empiezan con = + - @ (no pueden esconder fórmulas)
    xlSave(`${d.title} v${d.version}`, d.sheets.map(s => [s.name.slice(0, 31) || 'Hoja', [s.cols, ...s.rows], s.cols.map(c => Math.min(40, Math.max(10, c.length + 2)))]));
  } catch (e){ toast(errText(e)); }
}
async function pjfHistory(p, series){
  if (!needOnline()) return;
  const { data, error } = await sb.from('proj_files').select('id,version,is_current,file_name,by_name,at,size_bytes,changes,kind').eq('series_id', series).order('version', { ascending: false });
  if (error) return toast(pjfMissing(error) ? pjfMissingMsg : errText(error));
  const m = modal(`<h2>🕘 Versiones</h2>
    ${data.map(v => `<div style="padding:8px 0;border-top:1px solid var(--line)"><div class="row between" style="gap:6px;flex-wrap:wrap"><div><b>v${v.version}</b>${v.is_current ? ' <span class="pill">vigente</span>' : ''} · ${esc(fmtDT(v.at))}${v.by_name ? ' · ' + esc(v.by_name) : ''}
        <div class="sm muted">${esc(v.file_name)} · ${esc(pjfKB(v.size_bytes || 0))}${v.version > 1 && v.kind === 'tabla' ? ' · ' + esc(pjfDiffTxt(v.changes) || 'sin detalle') : v.version === 1 ? ' · primera versión' : ''}</div></div>
        ${v.kind === 'tabla' ? `<button class="btn sec small" data-vv="${v.id}">👁 Ver datos</button>` : ''}</div>
      ${v.version > 1 && v.changes?.sheets ? `<details><summary class="sm">Qué cambió</summary>${pjfDiffHTML(v.changes)}</details>` : ''}</div>`).join('')}
    <div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn" data-close-modal>Cerrar</button></div>`, { wide: true });
  document.querySelectorAll('#modal-root [data-vv]').forEach(b => b.onclick = async () => {
    const { data: v, error: e2 } = await sb.from('proj_files').select(PJF_LIST_COLS + ',sheets,edits').eq('id', b.dataset.vv).single();
    if (e2) return toast(errText(e2));
    m.close(); PJF.view = { id: v.id, s: 0, q: '', lim: 300 }; const el = $('#pjf-vw'); if (el){ pjfViewer(el, p, v.id, v); el.scrollIntoView({ behavior: 'smooth' }); }
  });
}
async function pjfDelete(p, series, box){
  if (!needOnline()) return;
  const ok = prompt('Se borra el documento con TODAS sus versiones y el archivo original. No se puede deshacer.\n\nEscribí BORRAR para confirmar.');
  if ((ok || '').trim().toUpperCase() !== 'BORRAR') return;
  const { data, error } = await sb.rpc('pjf_delete', { p_series: series });
  if (error) return toast(errText(error));
  const paths = (data || []).filter(Boolean); if (paths.length) await sb.storage.from(PJF_BUCKET).remove(paths).catch(() => {});
  toast('Documento borrado'); PJF.view = null; await pjfForget(p.id); pjfView(box, p);
}

/* ---------- ⚙ vincular con Sitios / visible para contratistas ---------- */
async function pjfLinkModal(p, d, box){
  if (!d || !needOnline()) return;
  let full = d, pSites = [];
  try {
    if (d.kind === 'tabla') full = await pjfFull(d.id);
    const [sites, ps] = await Promise.all([loadSitesMap(), loadPS()]); const mine = new Set(ps.filter(x => x.project_id === p.id).map(x => x.site_id)); pSites = sites.filter(s => mine.has(s.id));
  } catch (e){ return toast(errText(e)); }
  const cfg = { ...(pjfGuessCfg(full.sheets) || {}), ...(d.link_cfg || {}) };
  const opts = (cols, v, empty) => `${empty ? `<option value="">${empty}</option>` : ''}${cols.map(c => `<option value="${esc(c)}" ${c === v ? 'selected' : ''}>${esc(c)}</option>`).join('')}`;
  const m = modal(`<h2>⚙ ${esc(d.title)}</h2>
    <label style="display:flex;gap:8px;align-items:center;font-weight:400"><input type="checkbox" id="pjf-ct" style="width:auto" ${d.for_contr ? 'checked' : ''}> 👷 Visible para las contratistas del proyecto</label>
    ${d.kind === 'tabla' ? `<hr style="border:0;border-top:1px solid var(--line);margin:12px 0">
    <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="pjf-on" style="width:auto" ${d.link_on ? 'checked' : ''}> 🔗 Vincular con Sitios, Gantt y Calendario</label>
    <p class="sm muted" style="margin:4px 0 8px">Cruza la columna Nodo con los sitios del proyecto. En la ficha del sitio se ven los datos de la planilla y las fechas aparecen en Gantt y Calendario como "según planilla". <b>No modifica los sitios.</b> Apagalo y todo vuelve a ser solo consulta.</p>
    <div id="pjf-lk"><div class="row" style="gap:8px;flex-wrap:wrap"><div class="grow"><label>Hoja</label><select id="pjf-s">${opts(full.sheets.map(s => s.name), cfg.sheet)}</select></div><div class="grow"><label>Columna del nodo / sitio</label><select id="pjf-n"></select></div></div>
      <div class="row" style="gap:8px;flex-wrap:wrap"><div class="grow"><label>Agrupar por</label><select id="pjf-g"></select></div><div class="grow"><label>Estado</label><select id="pjf-e"></select></div></div>
      <div class="row" style="gap:8px;flex-wrap:wrap"><div class="grow"><label>Fecha programada</label><select id="pjf-p"></select></div><div class="grow"><label>Fecha realizada</label><select id="pjf-r"></select></div></div>
      <div id="pjf-mt" class="sm" style="margin-top:8px"></div></div>` : ''}
    <div class="row" style="justify-content:flex-end;gap:6px;margin-top:12px"><button class="btn sec" data-close-modal>Cancelar</button><button class="btn" id="pjf-sv">Guardar</button></div>`, { wide: true });
  const fill = () => {
    if (d.kind !== 'tabla') return;
    const sh = full.sheets.find(s => s.name === $('#pjf-s').value) || full.sheets[0], g = re => sh.cols.find(c => re.test(pjfNorm(c))) || '';
    const keep = (id, v, re, empty) => { const val = sh.cols.includes(v) ? v : g(re); $(id).innerHTML = opts(sh.cols, val, empty); };
    keep('#pjf-n', cfg.node, PJF_GUESS.node, null); keep('#pjf-g', cfg.group, PJF_GUESS.group, '— sin agrupar —'); keep('#pjf-e', cfg.state, PJF_GUESS.state, '— no usar —');
    keep('#pjf-p', cfg.prog, PJF_GUESS.prog, '— no usar —'); keep('#pjf-r', cfg.real, PJF_GUESS.real, '— no usar —'); check();
  };
  const read = () => ({ sheet: $('#pjf-s').value, node: $('#pjf-n').value, group: $('#pjf-g').value, prog: $('#pjf-p').value, real: $('#pjf-r').value, state: $('#pjf-e').value });
  const check = () => {
    const c = read(), r = pjfLinkRows({ ...full, link_cfg: c }, pSites), ok = r.rows.length - r.miss.length;
    const fechas = r.rows.filter(x => x.prog || x.real).length;
    $('#pjf-mt').innerHTML = r.err ? `<span style="color:var(--red)">${esc(r.err)}</span>` : `<b>${ok} de ${r.rows.length}</b> nodos coinciden con sitios del proyecto (${pSites.length} sitios).${c.prog || c.real ? ` ${fechas} con fecha.` : ''}
      ${r.miss.length ? `<details><summary>${r.miss.length} sin sitio (se ven en Gantt y Calendario, no en la ficha)</summary><div class="muted">${r.miss.slice(0, 200).map(esc).join(' · ')}</div></details>` : ''}`;
  };
  if (d.kind === 'tabla'){ fill(); $('#pjf-s').onchange = () => { Object.assign(cfg, { node: '', group: '', prog: '', real: '', state: '' }); fill(); }; ['#pjf-n', '#pjf-g', '#pjf-p', '#pjf-r', '#pjf-e'].forEach(i => $(i).onchange = check); }
  $('#pjf-sv').onclick = async () => {
    if (!needOnline()) return;
    const on = d.kind === 'tabla' && $('#pjf-on').checked, c = d.kind === 'tabla' ? read() : {};
    if (on && !c.node) return toast('Elegí la columna del nodo.');
    $('#pjf-sv').disabled = true;
    const { error } = await sb.rpc('pjf_link', { p_series: d.series_id, p_on: on, p_cfg: c, p_contr: $('#pjf-ct').checked });
    if (error){ $('#pjf-sv').disabled = false; return toast(pjfMissing(error) ? pjfMissingMsg : errText(error)); }
    m.close(); toast(on ? '🔗 Vinculado: mirá Gantt, Calendario y la ficha de cada sitio' : 'Guardado'); await pjfForget(p.id, d.id); pjfView(box, p);
  };
}

/* ===================== USOS FUERA DE LA PESTAÑA ===================== */
/* Ficha del sitio (proyecto): datos de la planilla vinculada para ese sitio */
async function pjfSiteBox(el, pid, siteId){
  if (!el) return;
  const L = await pjfLinked(pid).catch(() => null); if (!L || !el.isConnected) return;
  const mine = L.rows.filter(r => r.site && r.site.id === siteId); if (!mine.length) return;
  el.innerHTML = mine.map(r => `<div class="card" style="margin:12px 0 0;background:var(--bg,#F6F8FB)"><div class="sm"><b>📁 Según planilla "${esc(r.doc.title)}"</b> <span class="pill">v${r.doc.version}</span></div>
    <table class="tbl" style="font-size:13px;margin-top:4px"><tbody>${r.cells.map(([c, v]) => `<tr><td class="muted" style="width:45%">${esc(c)}</td><td>${esc(pjfTxt(v))}</td></tr>`).join('')}</tbody></table></div>`).join('');
}
/* Gantt: filas "según planilla" (una barra de un día por fecha, agrupadas por traza/grupo) */
function pjfGanttGroups(L){
  const t = todayStr(), by = new Map(); let sinFecha = 0;
  for (const r of L.rows){
    const d = r.prog || r.real; if (!d){ sinFecha++; continue; }
    const done = !!r.real || /realizad|hecho|ok|terminad/i.test(r.state);
    const late = !done && r.prog && r.prog < t ? Math.round((dOf(t) - dOf(r.prog)) / 864e5) : 0;
    const row = { id: 'pf:' + r.doc.id + ':' + r.i, label: r.node, sub: [r.site ? '' : 'sin sitio', r.state].filter(Boolean).join(' · '), start: d, end: d,
      rs: r.real || null, re: r.real || null, pct: done ? 100 : 0, c: done ? 'green' : late ? 'red' : 'blue', sn: 'según planilla' + (r.state ? ' · ' + r.state : ''), late, proposed: true };
    const k = r.group || r.doc.title; if (!by.has(k)) by.set(k, []); by.get(k).push(row);
  }
  const groups = [...by.entries()].sort((a, b) => a[0].localeCompare(b[0], 'es', { numeric: true })).map(([name, rows]) => ({ name, rows: rows.sort((a, b) => a.start.localeCompare(b.start)) }));
  return { groups, sinFecha, total: L.rows.length };
}
function pjfRowModal(L, gid){
  const [, docId, i] = gid.split(':'); const r = L.rows.find(x => x.doc.id === docId && String(x.i) === i); if (!r) return;
  modal(`<h2>${esc(r.node)}</h2><p class="sm muted" style="margin-top:0">📁 Según planilla "${esc(r.doc.title)}" v${r.doc.version}${r.site ? ` · sitio: ${esc(r.site.name)}` : ' · <span style="color:#B45309">sin sitio en el proyecto</span>'}</p>
    <table class="tbl" style="font-size:13px"><tbody>${r.cells.map(([c, v]) => `<tr><td class="muted" style="width:45%">${esc(c)}</td><td>${esc(pjfTxt(v))}</td></tr>`).join('')}</tbody></table>
    <p class="sm muted">Para cambiar estas fechas, subí la versión nueva de la planilla (o corregí la celda en 📁 Archivos).</p>
    <div class="row" style="justify-content:flex-end"><button class="btn" data-close-modal>Cerrar</button></div>`);
}
/* Calendario: visitas según planilla (atrasadas, esta semana y las próximas 6 semanas) */
async function pjfCalCard(box, p){
  const L = await pjfLinked(p.id).catch(() => null); if (!L || !box.isConnected) return;
  const t = todayStr(), lim = addDays(t, 42);
  const pend = L.rows.filter(r => r.prog && !r.real && !/realizad|hecho|terminad/i.test(r.state));
  const late = pend.filter(r => r.prog < t).sort((a, b) => a.prog.localeCompare(b.prog)), next = pend.filter(r => r.prog >= t && r.prog <= lim).sort((a, b) => a.prog.localeCompare(b.prog));
  const done = L.rows.filter(r => r.real).length, sinF = L.rows.filter(r => !r.prog && !r.real).length;
  const wk = d => { const x = dOf(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return dStr(x); };
  const weeks = new Map(); next.forEach(r => { const k = wk(r.prog); if (!weeks.has(k)) weeks.set(k, []); weeks.get(k).push(r); });
  const item = r => `<span class="pill" style="margin:2px" title="${esc(r.doc.title)}">${esc(fmtDM(r.prog))} · ${esc(r.node)}${r.group ? ` <span class="muted">${esc(r.group)}</span>` : ''}</span>`;
  const card = document.createElement('div'); card.className = 'card';
  card.innerHTML = `<div class="row between" style="gap:8px;flex-wrap:wrap"><h2 style="margin:0">📁 Visitas según planilla</h2><span class="sm muted">${L.docs.map(d => `${esc(d.title)} v${d.version}`).join(' · ')}</span></div>
    <div class="row" style="gap:16px;margin-top:8px;flex-wrap:wrap"><span class="sm">${semDot('red')}Atrasadas <b>${late.length}</b></span><span class="sm">${semDot('blue')}Próximas 6 semanas <b>${next.length}</b></span><span class="sm">${semDot('green')}Realizadas <b>${done}</b></span>${sinF ? `<span class="sm muted">${sinF} sin fecha cargada</span>` : ''}</div>
    ${late.length ? `<div style="margin-top:8px"><b class="sm" style="color:var(--red)">Atrasadas</b><div>${late.slice(0, 80).map(item).join('')}${late.length > 80 ? ` <span class="sm muted">y ${late.length - 80} más</span>` : ''}</div></div>` : ''}
    ${[...weeks.entries()].map(([k, rs]) => `<div style="margin-top:8px"><b class="sm">Semana del ${esc(fmtDM(k))}${k === wk(t) ? ' (esta semana)' : ''}</b><div>${rs.map(item).join('')}</div></div>`).join('')}
    ${!late.length && !next.length ? `<p class="muted sm" style="margin:8px 0 0">${L.rows.some(r => r.prog) ? 'No hay visitas pendientes en las próximas 6 semanas.' : 'La planilla vinculada todavía no tiene fechas programadas.'}</p>` : ''}`;
  box.appendChild(card);
}
