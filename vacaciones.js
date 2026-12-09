/* =====================================================================
   InspectApp · Transformándonos — v5.40
   🏖 VACACIONES: panel "Ausentes" en la Agenda (calendario general) y en el 📆 Calendario de cada proyecto.
   · Tramos por persona (desde / hasta), confirmados o tentativos (rayados).
   · Alerta cuando hay N o más personas de vacaciones el mismo día (N se ajusta; por defecto 3).
   · Importa la planilla de vacaciones (.xlsx): celda con "V" = confirmada, celda amarilla = tentativa.
   · Ven todos los usuarios propios (no contratistas); cargan, editan e importan PM, supervisor, coordinador y admin.
     Las mismas reglas están en la base (53_vacaciones.sql): la pantalla no es la única barrera.
   · Las vacaciones confirmadas de personas vinculadas cuentan como "Vacaciones" en la Agenda (avisa al asignar).
     No modifica las guardias (hh_guard) ni el informe para RRHH.
   · Todo texto que viene de la base o del Excel pasa por esc(). El Excel se lee sin fórmulas ni macros.
   Este archivo solo declara funciones: no ejecuta nada al cargarse.
   ===================================================================== */

const VAC_ST = { confirmada: 'Confirmada', tentativa: 'Tentativa' };
const VAC_MAX_FILE = 15 * 1024 * 1024;
const VAC_MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const VAC = { rows: null, key: null, cfg: null, staff: null, noSql: false };

function vacCss(){
  if (document.getElementById('vac-css')) return;
  const s = document.createElement('style'); s.id = 'vac-css';
  s.textContent = `
.vac-card{background:#fff;border:1px solid var(--line);border-radius:14px;padding:12px 14px;margin-bottom:12px}
.vac-card h2{margin:0;font-size:16px}
.vac-line{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:8px}
.vac-line>b{min-width:92px;font-size:13px}
.vac-chip{display:inline-flex;gap:4px;align-items:center;border-radius:20px;padding:3px 10px;font-size:12.5px;background:#DBEAFE;color:#1E3A8A;border:1px solid #93C5FD;white-space:nowrap}
.vac-chip.t{background:repeating-linear-gradient(135deg,#FEF9C3 0 6px,#FDE68A 6px 12px);color:#78350F;border:1px dashed #D97706}
.vac-chip small{opacity:.8}
.vac-alert{border-radius:10px;padding:7px 10px;font-size:13px;margin-top:8px}
.vac-alert.r{background:#FEE2E2;color:#7F1D1D;border:1px solid #FCA5A5}
.vac-alert.a{background:#FEF3C7;color:#78350F;border:1px solid #FCD34D}
.vac-days{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;margin-top:8px}
.vac-day{border:1px solid var(--line);border-radius:8px;padding:4px 6px;font-size:12px;text-align:center;line-height:1.25}
.vac-day b{display:block;font-size:16px}
.vac-day.r{background:#FEE2E2;border-color:#F87171}.vac-day.a{background:#FEF3C7;border-color:#FBBF24}.vac-day.h{outline:2px solid #059669;outline-offset:-2px}
.vac-tbl td,.vac-tbl th{padding:5px 6px;font-size:13px;border-bottom:1px solid var(--line);text-align:left;vertical-align:middle}
.vac-legend{display:flex;gap:10px;flex-wrap:wrap;font-size:12px;color:var(--muted);margin-top:8px}`;
  document.head.appendChild(s);
}

/* ---------- utilidades ---------- */
const vacFmt = s => { const d = dOf(s); return `${d.getDate()}/${d.getMonth() + 1}`; };
const vacFmtR = r => r.d_from === r.d_to ? vacFmt(r.d_from) : `${vacFmt(r.d_from)} al ${vacFmt(r.d_to)}`;
const vacKey = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/).filter(Boolean).sort().join(' ');
const vacPretty = n => typeof hhPretty === 'function' ? hhPretty(n) : String(n || '');
const vacCan = () => isManager() && canWrite();
const vacSeen = () => !!me && !isContractor();
const vacOn = (r, day) => r.d_from <= day && r.d_to >= day;
const vacMissing = e => /hh_vac|vac_alert|relation|does not exist|schema cache|PGRST20[45]|42P01|42703/i.test(String((e && (e.message || e.code)) || e));

/* Datos de una ventana de fechas (cacheados en memoria hasta que se edita algo) */
async function vacLoad(from, to){
  if (!vacSeen()) return [];
  const key = from + '|' + to;
  if (VAC.rows && VAC.key && VAC.key.split('|')[0] <= from && VAC.key.split('|')[1] >= to) return VAC.rows.filter(r => r.d_to >= from && r.d_from <= to);
  const { data, error } = await sb.from('hh_vac').select('id,staff_id,name,d_from,d_to,status,note,src').lte('d_from', to).gte('d_to', from).order('d_from').limit(3000);
  if (error){ if (vacMissing(error)){ VAC.noSql = true; return []; } throw error; }
  VAC.noSql = false; VAC.rows = data || []; VAC.key = key; return VAC.rows;
}
async function vacCfg(){
  if (VAC.cfg) return VAC.cfg;
  let n = 3; try { const { data, error } = await sb.from('hh_settings').select('vac_alert').maybeSingle(); if (!error && data && Number(data.vac_alert) > 0) n = Number(data.vac_alert); } catch {}
  return (VAC.cfg = { alert: n });
}
async function vacStaff(){
  if (VAC.staff) return VAC.staff;
  const { data, error } = await sb.from('hh_staff').select('id,name,grid_name,active,kind').order('name').limit(1000);
  if (error) throw error; return (VAC.staff = data || []);
}
function vacForget(){ VAC.rows = null; VAC.key = null; }

/* Para la Agenda: días confirmados de personas vinculadas → código VAC (si ese día no tiene otro código) */
function vacIntoAv(av, rows){
  for (const r of rows || []){ if (r.status !== 'confirmada' || !r.staff_id) continue;
    for (let d = r.d_from, i = 0; d <= r.d_to && i < 400; d = addDays(d, 1), i++){ const k = 's:' + r.staff_id + '|' + d; if (!av[k]) av[k] = 'VAC'; } }
}

/* Cuántos hay de vacaciones por día (confirmadas / tentativas), solo de las personas pedidas */
function vacCount(rows, day){
  const c = new Set(), t = new Set();
  for (const r of rows) if (vacOn(r, day)) (r.status === 'confirmada' ? c : t).add(r.staff_id || 'n:' + vacKey(r.name));
  for (const k of c) t.delete(k);
  return { c: c.size, t: t.size };
}
/* Días seguidos con alerta (confirmadas ≥ N = roja; con tentativas ≥ N = amarilla) */
function vacAlerts(rows, from, days, n){
  const out = []; let cur = null;
  for (let i = 0; i < days; i++){ const d = addDays(from, i), k = vacCount(rows, d), lv = k.c >= n ? 'r' : k.c + k.t >= n ? 'a' : null;
    if (lv && cur && cur.lv === lv && cur.to === addDays(d, -1)){ cur.to = d; cur.max = Math.max(cur.max, k.c + (lv === 'a' ? k.t : 0)); }
    else { if (cur) out.push(cur); cur = lv ? { lv, from: d, to: d, max: k.c + (lv === 'a' ? k.t : 0) } : null; } }
  if (cur) out.push(cur); return out;
}

/* ---------- panel "Ausentes" ----------
   opt: { week: lunes de la semana a mostrar (Agenda) | null, ids: Set de staff_id (proyecto) | null, title } */
async function vacPanel(box, opt = {}){
  if (!box || !vacSeen()) return;
  vacCss();
  const today = todayStr(), wk = opt.week || addDays(today, -((dOf(today).getDay() + 6) % 7));
  const from = wk < today ? wk : today, to = addDays(today, 120) > addDays(wk, 6) ? addDays(today, 120) : addDays(wk, 6);
  vacForget();   // siempre datos frescos al abrir la pantalla
  let rows; try { rows = await vacLoad(from, to); } catch (e){ box.innerHTML = `<div class="vac-card muted sm">🏖 No se pudieron leer las vacaciones: ${esc(errText(e))}</div>`; return; }
  if (VAC.noSql){ box.innerHTML = isManager() ? `<div class="vac-card sm">🏖 Para ver las vacaciones falta correr <b>53_vacaciones.sql</b> en Supabase (SQL Editor).</div>` : ''; return; }
  if (opt.ids) rows = rows.filter(r => r.staff_id && opt.ids.has(r.staff_id));
  const cfg = await vacCfg(), n = cfg.alert, mgr = vacCan();
  const week = [...Array(7)].map((_, i) => addDays(wk, i));
  const by = day => rows.filter(r => vacOn(r, day)).sort((a, b) => (a.status === b.status ? 0 : a.status === 'confirmada' ? -1 : 1) || a.name.localeCompare(b.name, 'es'));
  const chip = r => `<span class="vac-chip ${r.status === 'tentativa' ? 't' : ''}" title="${esc(VAC_ST[r.status])}${r.note ? ' · ' + esc(r.note) : ''}">${esc(vacPretty(r.name))} <small>hasta ${esc(vacFmt(r.d_to))}${r.status === 'tentativa' ? ' · tentativa' : ''}</small></span>`;
  const inWeek = [...new Map(week.flatMap(by).map(r => [r.id, r])).values()];
  const hoy = by(today);
  const al = vacAlerts(rows, today, 120, n);
  const wkLbl = wk === addDays(today, -((dOf(today).getDay() + 6) % 7)) ? 'Esta semana' : `Semana ${vacFmt(wk)}`;
  box.innerHTML = `<div class="vac-card">
    <div class="row between" style="gap:8px;flex-wrap:wrap"><h2>🏖 ${esc(opt.title || 'Ausentes por vacaciones')}</h2>
      ${mgr ? `<div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn small" data-vac="add">＋ Cargar</button><label class="btn sec small" style="margin:0;cursor:pointer">⬆ Importar Excel<input type="file" data-vac="imp" accept=".xlsx" class="hidden"></label><button class="btn sec small" data-vac="list">☰ Todas</button><button class="btn sec small" data-vac="cfg" title="Cantidad de personas a partir de la cual avisa">⚠ Alerta: ${n}+</button></div>` : `<button class="btn sec small" data-vac="list">☰ Ver todas</button>`}</div>
    <div class="vac-line"><b>Hoy</b>${hoy.length ? hoy.map(chip).join('') : '<span class="muted sm">nadie de vacaciones</span>'}</div>
    <div class="vac-line"><b>${esc(wkLbl)}</b>${inWeek.length ? inWeek.map(r => chip(r)).join('') : '<span class="muted sm">nadie de vacaciones</span>'}</div>
    <div class="vac-days">${week.map(d => { const k = vacCount(rows, d), lv = k.c >= n ? 'r' : k.c + k.t >= n ? 'a' : '';
      return `<div class="vac-day ${lv} ${d === today ? 'h' : ''}" title="${k.c} confirmada${k.c === 1 ? '' : 's'}${k.t ? ` + ${k.t} tentativa${k.t === 1 ? '' : 's'}` : ''}">${esc(typeof agDow === 'function' ? agDow(d) : '')} ${esc(vacFmt(d))}<b>${k.c}${k.t ? `<small style="font-size:11px;color:#B45309"> +${k.t}</small>` : ''}</b></div>`; }).join('')}</div>
    ${al.length ? al.slice(0, 6).map(a => `<div class="vac-alert ${a.lv}">${a.lv === 'r' ? '⚠' : '⚠ Posible:'} <b>${esc(a.from === a.to ? vacFmt(a.from) : vacFmt(a.from) + ' al ' + vacFmt(a.to))}</b> · hasta ${a.max} persona${a.max === 1 ? '' : 's'} de vacaciones ${a.lv === 'a' ? '(contando tentativas)' : ''} — alerta desde ${n}.</div>`).join('') + (al.length > 6 ? `<div class="muted sm" style="margin-top:4px">y ${al.length - 6} período${al.length - 6 === 1 ? '' : 's'} más en los próximos 4 meses.</div>` : '') : `<div class="muted sm" style="margin-top:8px">Sin días con ${n} o más personas de vacaciones en los próximos 4 meses.</div>`}
    <div class="vac-legend"><span><span class="vac-chip">Confirmada</span></span><span><span class="vac-chip t">Tentativa</span></span><span>Números: personas de vacaciones ese día (+ tentativas)</span></div></div>`;
  const redraw = () => { vacForget(); VAC.cfg = null; if (typeof opt.after === 'function') opt.after(); else vacPanel(box, opt); };
  box.querySelector('[data-vac="add"]')?.addEventListener('click', () => vacEdit(null, redraw));
  box.querySelector('[data-vac="list"]')?.addEventListener('click', () => vacList(opt.ids, redraw));
  box.querySelector('[data-vac="cfg"]')?.addEventListener('click', () => vacCfgSheet(redraw));
  const fi = box.querySelector('[data-vac="imp"]'); if (fi) fi.onchange = () => { const f = fi.files[0]; fi.value = ''; if (f) vacImport(f, redraw); };
}

/* ---------- lista completa ---------- */
async function vacList(ids, after){
  const today = todayStr(); let rows;
  try { vacForget(); rows = await vacLoad(addDays(today, -60), addDays(today, 400)); } catch (e){ return toast(errText(e)); }
  if (ids) rows = rows.filter(r => r.staff_id && ids.has(r.staff_id));
  const mgr = vacCan();
  const m = modal(`<h2>🏖 Vacaciones</h2><p class="muted sm">Desde 2 meses atrás · ${rows.length} tramo${rows.length === 1 ? '' : 's'}</p>
    <input type="search" id="vl-q" placeholder="Buscar persona" style="margin-bottom:6px">
    <div style="max-height:56vh;overflow:auto"><table class="vac-tbl" style="width:100%;border-collapse:collapse"><thead><tr><th>Persona</th><th>Desde – hasta</th><th>Días</th><th>Estado</th>${mgr ? '<th></th>' : ''}</tr></thead><tbody>
    ${rows.map(r => `<tr data-n="${esc(vacKey(r.name))}" style="${r.d_to < today ? 'opacity:.55' : ''}"><td>${esc(vacPretty(r.name))}${r.staff_id ? '' : ' <span class="muted sm" title="No está vinculada a una persona de Horas y guardias">· sin vincular</span>'}${r.note ? `<div class="muted sm">${esc(r.note)}</div>` : ''}</td>
      <td>${esc(vacFmtR(r))}</td><td>${Math.round((dOf(r.d_to) - dOf(r.d_from)) / 86400000) + 1}</td><td><span class="vac-chip ${r.status === 'tentativa' ? 't' : ''}">${esc(VAC_ST[r.status] || r.status)}</span></td>
      ${mgr ? `<td style="white-space:nowrap"><button class="iconbtn" data-ve="${esc(r.id)}" title="Editar">✏️</button></td>` : ''}</tr>`).join('') || `<tr><td colspan="5" class="muted">No hay vacaciones cargadas.</td></tr>`}</tbody></table></div>
    <div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn sec" id="vl-x">Cerrar</button></div>`, { wide: true });
  $('#vl-x').onclick = m.close;
  $('#vl-q').oninput = () => { const q = vacKey($('#vl-q').value); m.el.querySelectorAll('tr[data-n]').forEach(tr => tr.style.display = !q || q.split(' ').every(w => tr.dataset.n.includes(w)) ? '' : 'none'); };
  m.el.querySelectorAll('[data-ve]').forEach(b => b.onclick = () => { const r = rows.find(x => x.id === b.dataset.ve); m.close(); vacEdit(r, after); });
}

/* ---------- cargar / editar un tramo ---------- */
async function vacEdit(r, after){
  if (!vacCan() || !needOnline()) return;
  let staff; try { staff = (await vacStaff()).filter(s => s.active || (r && s.id === r.staff_id)); } catch (e){ return toast(errText(e)); }
  const x = r || { staff_id: '', name: '', d_from: todayStr(), d_to: todayStr(), status: 'confirmada', note: '' };
  const m = modal(`<h2>${r ? 'Editar vacaciones' : 'Cargar vacaciones'}</h2>
    <label>Persona</label><select id="ve-s"><option value="">— Otra persona (escribir nombre) —</option>${staff.map(s => `<option value="${esc(s.id)}" ${s.id === x.staff_id ? 'selected' : ''}>${esc(vacPretty(s.name))}</option>`).join('')}</select>
    <div id="ve-nw"><label>Nombre</label><input id="ve-n" maxlength="120" value="${esc(x.staff_id ? '' : x.name)}" placeholder="Apellido, Nombre"></div>
    <div class="row"><div class="grow"><label>Desde</label><input type="date" id="ve-f" value="${esc(x.d_from)}"></div><div class="grow"><label>Hasta (inclusive)</label><input type="date" id="ve-t" value="${esc(x.d_to)}"></div></div>
    <label>Estado</label><select id="ve-st">${Object.entries(VAC_ST).map(([k, l]) => `<option value="${k}" ${k === x.status ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <label>Nota (opcional)</label><input id="ve-no" maxlength="300" value="${esc(x.note || '')}">
    <div class="err" id="ve-e"></div>
    <div class="row between" style="margin-top:10px">${r ? '<button class="btn sec" id="ve-d" style="color:#B91C1C">🗑 Borrar</button>' : '<span></span>'}<div class="row" style="gap:6px"><button class="btn sec" id="ve-x">Cancelar</button><button class="btn" id="ve-ok">Guardar</button></div></div>`);
  const nw = () => { $('#ve-nw').style.display = $('#ve-s').value ? 'none' : ''; }; nw(); $('#ve-s').onchange = nw;
  $('#ve-x').onclick = m.close;
  $('#ve-ok').onclick = async () => {
    const sid = $('#ve-s').value || null, st = staff.find(s => s.id === sid);
    const row = { staff_id: sid, name: (st ? st.name : $('#ve-n').value).trim().slice(0, 120), d_from: $('#ve-f').value, d_to: $('#ve-t').value, status: $('#ve-st').value, note: $('#ve-no').value.trim().slice(0, 300) || null };
    if (!row.name) return void ($('#ve-e').textContent = 'Elegí la persona o escribí el nombre.');
    if (!row.d_from || !row.d_to || row.d_to < row.d_from) return void ($('#ve-e').textContent = 'Revisá las fechas: "hasta" no puede ser anterior a "desde".');
    if ((dOf(row.d_to) - dOf(row.d_from)) / 86400000 > 366) return void ($('#ve-e').textContent = 'El tramo no puede superar un año.');
    $('#ve-ok').disabled = true;
    const { error } = r ? await sb.from('hh_vac').update(row).eq('id', r.id) : await sb.from('hh_vac').insert({ ...row, src: 'manual' });
    if (error){ $('#ve-ok').disabled = false; return void ($('#ve-e').textContent = errText(error)); }
    m.close(); toast('Vacaciones guardadas'); vacForget(); after && after();
  };
  $('#ve-d')?.addEventListener('click', async () => {
    if (!confirm(`¿Borrar las vacaciones de ${vacPretty(x.name)} (${vacFmtR(x)})?`)) return;
    const { error } = await sb.from('hh_vac').delete().eq('id', r.id); if (error) return void ($('#ve-e').textContent = errText(error));
    m.close(); toast('Borrado'); vacForget(); after && after();
  });
}

/* ---------- umbral de alerta ---------- */
function vacCfgSheet(after){
  if (!vacCan()) return;
  const n = VAC.cfg ? VAC.cfg.alert : 3;
  const m = modal(`<h2>⚠ Alerta de vacaciones</h2><p class="sm">Marca en rojo los días en que hay esta cantidad de personas (o más) de vacaciones al mismo tiempo. En amarillo, si se llega contando las tentativas.</p>
    <label>Personas</label><input type="number" id="vc-n" min="1" max="50" value="${n}" style="width:120px"><div class="err" id="vc-e"></div>
    <div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn sec" id="vc-x">Cancelar</button><button class="btn" id="vc-ok">Guardar</button></div>`);
  $('#vc-x').onclick = m.close;
  $('#vc-ok').onclick = async () => { const v = Math.round(Number($('#vc-n').value)); if (!(v >= 1 && v <= 50)) return void ($('#vc-e').textContent = 'Entre 1 y 50.');
    const { error } = await sb.from('hh_settings').upsert({ vac_alert: v }, { onConflict: 'org_id' }); if (error) return void ($('#vc-e').textContent = errText(error));
    VAC.cfg = { alert: v }; m.close(); toast('Alerta actualizada'); after && after(); };
}

/* ---------- importar la planilla de vacaciones ----------
   Formato: una fila con "Nombre" en la primera columna y los días (1…31) a la derecha;
   arriba, el mes y el año ("DICIEMBRE 2026"). Celda con "V" = vacaciones confirmadas; celda amarilla = tentativa. */
const vacArgb = c => { const a = c && c.fill && c.fill.type === 'pattern' && c.fill.pattern !== 'none' && c.fill.fgColor && c.fill.fgColor.argb; return typeof a === 'string' && /^[0-9A-F]{8}$/i.test(a) ? a.toUpperCase() : null; };
const vacYellow = a => { if (!a) return false; const r = parseInt(a.slice(2, 4), 16), g = parseInt(a.slice(4, 6), 16), b = parseInt(a.slice(6, 8), 16); return r >= 220 && g >= 200 && b <= 140; };
const vacTxt = v => { if (v == null) return ''; if (typeof v === 'object'){ if (v.richText) return v.richText.map(t => t.text).join(''); if ('result' in v) return vacTxt(v.result); if (v.text) return String(v.text); return ''; } return String(v); };

async function vacParse(file){
  if (!file) throw new Error('No se eligió archivo.');
  if (file.size > VAC_MAX_FILE) throw new Error('El archivo supera 15 MB.');
  if (!/\.xlsx$/i.test(file.name)) throw new Error('La planilla tiene que ser Excel .xlsx (si es .xls, abrila y guardala como .xlsx).');
  await hhLoadExcelJS();
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await file.arrayBuffer());
  for (const ws of wb.worksheets){
    if (ws.state && ws.state !== 'visible') continue;
    const maxR = Math.min(ws.rowCount || 0, 400), maxC = Math.min(ws.columnCount || 0, 450);
    // fila de encabezado: "Nombre" en alguna de las primeras columnas y al menos 20 números de día a la derecha
    let hr = 0, nc = 0;
    for (let r = 1; r <= Math.min(maxR, 30) && !hr; r++) for (let c = 1; c <= Math.min(maxC, 6); c++) if (/^nombres?$|^apellido/i.test(normTxt(vacTxt(ws.getCell(r, c).value)))){ hr = r; nc = c; break; }
    if (!hr) continue;
    const dayCols = []; for (let c = nc + 1; c <= maxC; c++){ const v = ws.getCell(hr, c).value; const n = typeof v === 'number' ? v : /^\d{1,2}$/.test(vacTxt(v).trim()) ? Number(vacTxt(v)) : NaN; if (Number.isInteger(n) && n >= 1 && n <= 31) dayCols.push({ c, d: n }); }
    if (dayCols.length < 20) continue;
    // mes y año de cada columna: el título del mes está arriba (celdas combinadas devuelven el valor de la principal)
    const monthOf = c => { for (let r = hr - 1; r >= Math.max(1, hr - 4); r--){ const t = normTxt(vacTxt(ws.getCell(r, c).value)); const mi = VAC_MONTHS.findIndex(mn => t.includes(mn)); const y = /(20\d{2})/.exec(t); if (mi >= 0 && y) return { m: mi, y: Number(y[1]) }; } return null; };
    let cur = null, prev = 0; const cols = [];
    for (const dc of dayCols){ const mo = monthOf(dc.c);
      if (mo) cur = { ...mo }; else if (cur && dc.d < prev){ cur = cur.m === 11 ? { m: 0, y: cur.y + 1 } : { m: cur.m + 1, y: cur.y }; }
      prev = dc.d; if (!cur) continue;
      const last = new Date(cur.y, cur.m + 1, 0).getDate(); if (dc.d > last) continue;
      cols.push({ c: dc.c, day: `${cur.y}-${String(cur.m + 1).padStart(2, '0')}-${String(dc.d).padStart(2, '0')}` }); }
    if (cols.length < 20) throw new Error('No encontré el mes y el año arriba de los días (ej.: "DICIEMBRE 2026").');
    // umbral de alerta, si la planilla lo trae
    let umbral = null;
    // personas
    const people = []; let blank = 0;
    for (let r = hr + 1; r <= maxR && people.length < 300; r++){
      const name = vacTxt(ws.getCell(r, nc).value).replace(/\s+/g, ' ').trim();
      const ln = normTxt(name);
      if (/umbral/.test(ln)){ const v = Number(vacTxt(ws.getCell(r, nc + 1).value)); if (v >= 1 && v <= 50) umbral = Math.round(v); continue; }
      if (!name){ if (++blank > 15) break; continue; }
      blank = 0;
      if (/vacaciones \(|personas\/dia|confirmad|tentativ|^total/.test(ln) || name.length > 120) continue;
      const days = [];
      for (const col of cols){ const cell = ws.getCell(r, col.c), t = vacTxt(cell.value).trim(), y = vacYellow(vacArgb(cell));
        if (y) days.push({ day: col.day, st: 'tentativa' }); else if (/^v/i.test(t)) days.push({ day: col.day, st: 'confirmada' }); }
      // días seguidos con el mismo estado → un tramo
      const ranges = []; for (const d of days){ const lr = ranges[ranges.length - 1]; if (lr && lr.status === d.st && addDays(lr.d_to, 1) === d.day) lr.d_to = d.day; else ranges.push({ d_from: d.day, d_to: d.day, status: d.st }); }
      people.push({ name, ranges });
    }
    return { sheet: ws.name, from: cols[0].day, to: cols[cols.length - 1].day, people, umbral };
  }
  throw new Error('No encontré una solapa con la columna "Nombre" y los días del mes a la derecha.');
}

function vacMatch(name, staff){
  const k = vacKey(name); if (!k) return null;
  const ex = staff.filter(s => vacKey(s.name) === k || (s.grid_name && vacKey(s.grid_name) === k)); if (ex.length === 1) return ex[0];
  const w = k.split(' '); const sub = staff.filter(s => { const sw = vacKey(s.name).split(' '); return w.every(x => sw.includes(x)); });
  return sub.length === 1 ? sub[0] : null;
}

async function vacImport(file, after){
  if (!vacCan() || !needOnline()) return;
  let P, staff; try { [P, staff] = await Promise.all([vacParse(file), vacStaff()]); } catch (e){ return toast('Excel: ' + errText(e)); }
  const act = staff.filter(s => s.active);
  const L = P.people.map(p => ({ ...p, st: vacMatch(p.name, act) }));
  const nC = L.reduce((a, p) => a + p.ranges.filter(r => r.status === 'confirmada').length, 0), nT = L.reduce((a, p) => a + p.ranges.filter(r => r.status === 'tentativa').length, 0);
  const opts = sel => `<option value="">— sin vincular —</option>` + act.map(s => `<option value="${esc(s.id)}" ${sel === s.id ? 'selected' : ''}>${esc(vacPretty(s.name))}</option>`).join('');
  const m = modal(`<h2>⬆ Importar vacaciones</h2>
    <p class="muted sm">Solapa "${esc(P.sheet)}" · del ${esc(vacFmt(P.from))} al ${esc(vacFmt(P.to))} · ${L.length} personas · <b>${nC}</b> tramos confirmados y <b>${nT}</b> tentativos</p>
    <p class="sm">Vinculá cada nombre con la persona de <i>Horas y guardias</i> para que la Agenda la muestre de vacaciones y avise si le asignan una tarea. Las que quedan sin vincular se ven igual en el panel, pero no en el calendario de los proyectos.</p>
    <div style="max-height:46vh;overflow:auto"><table class="vac-tbl" style="width:100%;border-collapse:collapse"><thead><tr><th>En la planilla</th><th>Persona en la app</th><th>Vacaciones</th></tr></thead><tbody>
    ${L.map((p, i) => `<tr><td>${esc(p.name)}</td><td><select data-vi="${i}" style="margin:0;padding:4px;width:auto;max-width:220px">${opts(p.st && p.st.id)}</select></td>
      <td>${p.ranges.length ? p.ranges.map(r => `<span class="vac-chip ${r.status === 'tentativa' ? 't' : ''}" style="margin:2px">${esc(vacFmtR(r))}</span>`).join('') : '<span class="muted sm">—</span>'}</td></tr>`).join('')}</tbody></table></div>
    <label style="display:flex;gap:8px;align-items:center;font-weight:400;margin-top:8px"><input type="checkbox" id="vi-rep" checked style="width:auto"> Reemplazar lo importado antes entre el ${esc(vacFmt(P.from))} y el ${esc(vacFmt(P.to))} (lo cargado a mano no se toca)</label>
    ${P.umbral ? `<label style="display:flex;gap:8px;align-items:center;font-weight:400"><input type="checkbox" id="vi-um" checked style="width:auto"> Usar el umbral de la planilla: alerta desde ${P.umbral} personas</label>` : ''}
    <div class="err" id="vi-e"></div>
    <div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn sec" id="vi-x">Cancelar</button><button class="btn" id="vi-ok" ${nC + nT ? '' : 'disabled'}>Importar ${nC + nT} tramos</button></div>`, { wide: true });
  $('#vi-x').onclick = m.close;
  $('#vi-ok').onclick = async () => {
    const btn = $('#vi-ok'); btn.disabled = true;
    try {
      m.el.querySelectorAll('[data-vi]').forEach(s => { L[Number(s.dataset.vi)].sid = s.value || null; });
      const rows = []; for (const p of L){ const st = act.find(s => s.id === p.sid);
        for (const r of p.ranges) rows.push({ staff_id: st ? st.id : null, name: (st ? st.name : p.name).slice(0, 120), d_from: r.d_from, d_to: r.d_to, status: r.status, src: 'excel', note: null }); }
      if ($('#vi-rep').checked){ btn.textContent = 'Reemplazando…'; const { error } = await sb.from('hh_vac').delete().eq('src', 'excel').lte('d_from', P.to).gte('d_to', P.from); if (error) throw error; }
      for (let i = 0; i < rows.length; i += 200){ btn.textContent = `Guardando ${Math.min(i + 200, rows.length)} de ${rows.length}…`; const { error } = await sb.from('hh_vac').insert(rows.slice(i, i + 200)); if (error) throw error; }
      if (P.umbral && $('#vi-um')?.checked){ const { error } = await sb.from('hh_settings').upsert({ vac_alert: P.umbral }, { onConflict: 'org_id' }); if (!error) VAC.cfg = { alert: P.umbral }; }
      m.close(); vacForget(); VAC.staff = null; toast(`Importado: ${rows.length} tramos de ${L.filter(p => p.ranges.length).length} personas`); after && after();
    } catch (x){ btn.disabled = false; btn.textContent = 'Reintentar'; $('#vi-e').textContent = vacMissing(x) ? 'Falta correr 53_vacaciones.sql en Supabase.' : errText(x); }
  };
}
