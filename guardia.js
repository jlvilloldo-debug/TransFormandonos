/* =====================================================================
   InspectApp · Transformándonos — v5.36 · Guardia
   Avisos a guardia con confirmación ("Lo vi" por WhatsApp), escalamiento, seguimiento del
   técnico en 5 pasos (👀 🚗 📍 🔧 ✅), chat técnico ↔ Mesa y estadísticas de respuesta.
   Sin servicios pagos: el aviso sale por WhatsApp (wa.me) desde la Mesa.
   Este archivo solo declara funciones: no ejecuta nada al cargarse.
   ===================================================================== */

const GD_STEPS = [['visto', '👀', 'Visto'], ['viaje', '🚗', 'En viaje'], ['llegue', '📍', 'Llegué'], ['trabajando', '🔧', 'Trabajando'], ['resuelto', '✅', 'Resuelto']];
const GD_LVL = ['Técnico de guardia', '2.º de guardia', 'Supervisor', 'Responsable'];
const GD_LVL_S = ['técnico', '2.º guardia', 'supervisor', 'responsable'];
// minutos desde el primer aviso: [reenviar, 2.º guardia, supervisor, responsable] (SLA SMT Zona Norte 1)
const GD_DEF = { crit: { 2: [10, 20, 30, 45], 3: [15, 30, 45, 60], 4: [15, 30, 60, 90] }, norm: [30, 60, 120, 240], warn: 50, alert: 75 };
const GD_CANT = ['Estoy en otro ticket', 'Sin vehículo', 'Estoy lejos', 'Sin acceso al sitio', 'Problema personal'];
const GD_QUICK = { tec: ['Voy en camino', 'Llegué, empiezo a revisar', 'Necesito apoyo', 'Sin acceso al sitio', 'Falta material', 'Demora por el camino'],
  mesa: ['¿Cómo venís?', '¿Hora estimada de llegada?', 'Recibido 👍', 'Llamame cuando puedas', 'Mandá foto en la planilla'] };
const GD = { cfg: new Map(), live: null, timer: null };

/* ---------- estilos ---------- */
function gdCss(){
  if (document.getElementById('gd-css')) return;
  const st = document.createElement('style'); st.id = 'gd-css';
  st.textContent = `.gd-strip{display:flex;flex-direction:column;gap:4px;margin-top:6px}
.gd-steps{display:flex;gap:3px;font-size:15px;line-height:1}.gd-steps span{filter:grayscale(1);opacity:.35}.gd-steps span.on{filter:none;opacity:1}
.gd-bar{position:relative;height:7px;border-radius:5px;background:#E2E8F0;overflow:visible}.gd-bar>i{position:absolute;left:0;top:0;bottom:0;border-radius:5px}
.gd-bar>b{position:absolute;top:-3px;width:3px;height:13px;border-radius:2px;background:#0F2A4A}.gd-bar>u{position:absolute;top:-3px;width:3px;height:13px;border-radius:2px;background:#16A34A;text-decoration:none}
.gd-sem{font-size:12px;font-weight:700;display:flex;gap:5px;align-items:flex-start}.gd-sem .d{width:10px;height:10px;border-radius:50%;flex:none;margin-top:2px}
.gd-v{color:#15803D}.gd-v .d{background:#16A34A}.gd-n{color:#B45309}.gd-n .d{background:#F59E0B}.gd-r{color:#B91C1C}.gd-r .d{background:#DC2626;animation:gdpulse 1s infinite}.gd-g{color:#475569}.gd-g .d{background:#94A3B8}
@keyframes gdpulse{50%{opacity:.35}}@media (prefers-reduced-motion:reduce){.gd-r .d{animation:none}}
.gd-chip{display:inline-block;background:#DBEAFE;color:#1E40AF;border-radius:10px;padding:1px 7px;font-size:11px;font-weight:800}
.gd-ban{border-radius:14px;padding:12px 14px;display:flex;gap:10px;align-items:flex-start;margin:10px 0}.gd-ban b{font-size:16px}
.gd-ban.gd-v{background:#F0FDF4;border:1px solid #86EFAC}.gd-ban.gd-n{background:#FFFBEB;border:1px solid #FCD34D}.gd-ban.gd-r{background:#FEF2F2;border:1px solid #FCA5A5}.gd-ban.gd-g{background:#F1F5F9;border:1px solid #CBD5E1}
.gd-tl{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px;margin:10px 0}.gd-tl>div{text-align:center;border-radius:12px;padding:8px 4px;background:#F1F5F9;font-size:12px}
.gd-tl>div.on{background:#DCFCE7}.gd-tl>div .i{font-size:22px;display:block}.gd-tl>div b{display:block;font-size:13px}
.gd-chain{display:flex;flex-direction:column;gap:6px}.gd-chain .it{display:flex;gap:10px;align-items:center;border:1px solid var(--line);border-radius:12px;padding:8px 12px}
.gd-chain .it.sug{border:2px solid #DC2626;background:#FEF2F2}.gd-chain .it .n{width:26px;height:26px;border-radius:50%;background:#E2E8F0;display:flex;align-items:center;justify-content:center;font-weight:800;flex:none}
.gd-wa{background:#16A34A;border-color:#16A34A;color:#fff}
.gd-prog{display:flex;justify-content:space-between;gap:4px;margin:4px 0}.gd-prog>div{flex:1;text-align:center;font-size:11px;color:var(--muted)}.gd-prog>div .i{display:block;font-size:24px;filter:grayscale(1);opacity:.35}
.gd-prog>div.on .i{filter:none;opacity:1}.gd-prog>div.on{color:#15803D;font-weight:700}.gd-prog>div.now .i{filter:none;opacity:1;transform:scale(1.15)}.gd-prog>div.now{color:var(--navy);font-weight:800}
.gd-eta{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:8px 0}.gd-eta button{border:1px solid var(--line);background:#fff;border-radius:12px;padding:14px 4px;font:inherit;font-size:16px;font-weight:800;cursor:pointer}
.gd-chat{display:flex;flex-direction:column;gap:6px;max-height:340px;overflow:auto;padding:6px;background:#F4F7F9;border-radius:12px;min-height:60px}
.gd-msg{max-width:82%;border-radius:12px;padding:7px 10px;font-size:14px;white-space:pre-wrap;overflow-wrap:anywhere;background:#fff;border:1px solid var(--line);align-self:flex-start}
.gd-msg.me{align-self:flex-end;background:#0F2A4A;color:#fff;border-color:#0F2A4A}.gd-msg small{display:block;font-size:11px;opacity:.75;margin-bottom:2px}.gd-msg.me a{color:#BFDBFE}
.gd-msg.pend{opacity:.6}.gd-qr{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}.gd-qr button{border:1px solid var(--line);background:#fff;border-radius:14px;padding:5px 10px;font:inherit;font-size:13px;cursor:pointer}
.gd-kpi{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}.gd-kpi>div{background:#fff;border:1px solid var(--line);border-radius:14px;padding:10px 12px}
.gd-kpi span{font-size:12px;color:var(--muted)}.gd-kpi b{display:block;font-size:24px;line-height:1.15}.gd-kpi small{font-size:12px;color:var(--muted)}
.gd-hb{display:grid;grid-template-columns:minmax(90px,160px) 1fr 54px;gap:8px;align-items:center;font-size:13px;margin:4px 0}.gd-hb .tr{height:14px;border-radius:7px;background:#E2E8F0;overflow:hidden;display:flex}.gd-hb .tr i{display:block;height:100%}
#gd-ack{position:fixed;inset:0;background:#0F2A4A;display:flex;align-items:center;justify-content:center;padding:20px;z-index:2000}
#gd-ack .card{max-width:420px;width:100%;text-align:center}`;
  document.head.appendChild(st);
}

/* ---------- utilidades ---------- */
const gdMin = ms => ms / 60000;
const gdHM = iso => iso ? fmtTime(iso) : '';
const gdDur = min => min == null || !isFinite(min) ? '—' : tkH(min / 60);
const gdHas = t => t && 'ack_at' in t;                 // la base ya tiene las columnas nuevas (SQL 52)
function gdCrit(t){ return t.afect !== 'parcial'; }    // sin servicio = crítico. Sin dato: se trata como crítico hasta que la Mesa lo marque
function gdNode(t){ const n = Number(t.node_type); return n === 3 || n === 4 ? n : 2; }   // sin dato: el más exigente
function gdMins(t, cfg){
  const tm = cfg?.times || {};
  if (gdCrit(t)){ const v = (tm.crit || {})[gdNode(t)] || GD_DEF.crit[gdNode(t)]; return v.map(Number); }
  return (tm.norm || GD_DEF.norm).map(Number);
}
function gdQuietUntil(cfg, d = new Date()){        // horario de silencio (no críticos): devuelve cuándo sale, o null
  const p = s => { const m = /^(\d{1,2}):(\d{2})/.exec(s || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
  const a = p(cfg?.quiet_from || '22:00'), b = p(cfg?.quiet_to || '07:30'); if (a == null || b == null) return null;
  const now = d.getHours() * 60 + d.getMinutes(), inQ = a > b ? (now >= a || now < b) : (now >= a && now < b);
  if (!inQ) return null;
  const out = new Date(d); out.setHours(Math.floor(b / 60), b % 60, 0, 0); if (out <= d) out.setDate(out.getDate() + 1); return out;
}
function gdAt(t){ return { visto: t.ack_at, viaje: t.travel_at, llegue: t.arrived_at, trabajando: t.work_at, resuelto: t.normalized_at }; }
function gdNext(t){ const a = gdAt(t); if (a.resuelto || ['informe', 'cerrado'].includes(t.status)) return null;
  // el paso que sigue al último marcado (si marcó "Llegué" sin "En viaje", sigue Trabajando)
  let last = -1; GD_STEPS.forEach(([k], i) => { if (a[k]) last = i; }); return GD_STEPS[Math.min(last + 1, 4)][0]; }
const gdDone = t => !!t.normalized_at || ['informe', 'cerrado', 'cancelado'].includes(t.status);
const gdWorking = t => !!(t.arrived_at || t.work_at || t.status === 'en_curso');

/* semáforo de la tarjeta: v verde · n naranja · r rojo · g gris (en espera) */
function gdState(t, cfg, now = Date.now()){
  if (t.status === 'cancelado') return { c: 'g', txt: 'Cancelado' };
  if (gdDone(t)) return { c: 'v', txt: 'Resuelto' + (t.normalized_at ? ' ' + gdHM(t.normalized_at) : '') };
  const mins = gdMins(t, cfg), crit = gdCrit(t), due = t.due_at ? new Date(t.due_at).getTime() : null, rep = t.reported_at ? new Date(t.reported_at).getTime() : null;
  const frac = due && rep && due > rep ? (now - rep) / (due - rep) : null;
  const warn = (cfg?.times?.warn || GD_DEF.warn) / 100, alert = (cfg?.times?.alert || GD_DEF.alert) / 100;
  if (t.cant_at && !t.arrived_at && (!t.travel_at || new Date(t.cant_at) > new Date(t.travel_at)))
    return { c: 'r', txt: `No puede ir: ${t.cant_reason || ''}`, lvl: Math.min((t.esc_level || 0) + 1, 3), act: 'escala' };
  if (!t.notified_at){
    const q = !crit && gdQuietUntil(cfg);
    if (q) return { c: 'g', txt: `🌙 No crítico: el aviso sale a las ${String(q.getHours()).padStart(2, '0')}:${String(q.getMinutes()).padStart(2, '0')}`, lvl: 0, act: 'aviso', quiet: q };
    const age = gdMin(now - new Date(t.created_at || t.reported_at || now).getTime());
    return { c: crit && age > mins[0] ? 'r' : 'n', txt: `Sin avisar a guardia${age >= 1 ? ' · entró hace ' + gdDur(age) : ''}`, lvl: 0, act: 'aviso' };
  }
  if (!t.ack_at){
    const el = gdMin(now - new Date(t.notified_at).getTime());
    if (el < mins[0]) return { c: 'n', txt: `Esperando que confirme · ${gdDur(el)} de ${gdDur(mins[0])}` };
    let lvl = 0; for (let i = 1; i < 4; i++) if (el >= mins[i]) lvl = i;
    const target = lvl === 0 ? 0 : lvl;
    const done = (t.esc_level || 0) >= target && target > 0;
    return { c: 'r', txt: `Nadie confirmó en ${gdDur(el)} → ${done ? 'ya se avisó a ' + GD_LVL_S[t.esc_level] + ', seguir esperando o pasar al siguiente' : target === 0 ? 'reenviar al técnico' : 'escalar a ' + GD_LVL_S[target]}`, lvl: done ? Math.min(target + 1, 3) : target, act: target === 0 ? 'reaviso' : 'escala' };
  }
  const eta = t.eta_at ? new Date(t.eta_at).getTime() : null, ok = `Confirmado ${gdHM(t.ack_at)}${t.ack_by ? ' · ' + t.ack_by : ''}`;
  if (due && now > due) return { c: 'r', txt: 'Fuera de SLA · ' + ok, lvl: 3, act: 'escala' };
  if (!t.arrived_at){
    if (eta && due && eta > due) return { c: 'r', txt: `La llegada estimada (${gdHM(t.eta_at)}) queda fuera del SLA`, lvl: 2, act: 'escala' };
    if (frac != null && frac >= alert && !gdWorking(t)) return { c: 'r', txt: `${Math.round(alert * 100)} % del SLA sin "En curso" → avisar a ${GD_LVL_S[3]}`, lvl: 3, act: 'escala' };
    if (eta && now > eta) return { c: 'n', txt: `Pasó la hora estimada (${gdHM(t.eta_at)}) sin "Llegué"` };
    if (frac != null && frac >= warn && !gdWorking(t)) return { c: 'n', txt: `${Math.round(warn * 100)} % del SLA sin "En curso" → avisar a ${GD_LVL_S[2]}`, lvl: 2, act: 'escala' };
  }
  if (frac != null && frac >= alert) return { c: 'n', txt: 'SLA por consumirse · ' + ok };
  return { c: 'v', txt: ok + (t.eta_at && !t.arrived_at ? ` · llega ${gdHM(t.eta_at)}` : t.arrived_at ? ` · en sitio ${gdHM(t.arrived_at)}` : '') };
}

/* barra del SLA: avance del reloj, marca de llegada estimada (azul) y de llegada real (verde) */
function gdBar(t){
  const rep = t.reported_at ? new Date(t.reported_at).getTime() : null, due = t.due_at ? new Date(t.due_at).getTime() : null;
  if (!rep || !due || due <= rep) return '';
  const pos = ms => Math.max(0, Math.min(100, (ms - rep) * 100 / (due - rep)));
  const end = t.normalized_at ? new Date(t.normalized_at).getTime() : Date.now(), f = pos(end);
  const col = end > due ? '#DC2626' : f > 75 ? '#F59E0B' : '#16A34A';
  return `<div class="gd-bar" title="Reloj del SLA (vence ${esc(fmtDT(t.due_at))})"><i style="width:${f.toFixed(1)}%;background:${col}"></i>${t.eta_at && !t.arrived_at ? `<b style="left:calc(${pos(new Date(t.eta_at).getTime()).toFixed(1)}% - 1px)" title="Llegada estimada ${esc(gdHM(t.eta_at))}"></b>` : ''}${t.arrived_at ? `<u style="left:calc(${pos(new Date(t.arrived_at).getTime()).toFixed(1)}% - 1px)" title="Llegó ${esc(gdHM(t.arrived_at))}"></u>` : ''}</div>`;
}
function gdStepsMini(t){ const a = gdAt(t); return `<span class="gd-steps">${GD_STEPS.map(([k, i, l]) => `<span class="${a[k] ? 'on' : ''}" title="${esc(l)}${a[k] ? ' ' + esc(gdHM(a[k])) : ''}">${i}</span>`).join('')}</span>`; }

/* tira que va dentro de cada tarjeta de la Mesa */
function gdCardStrip(t){
  if (!gdHas(t) || ['cerrado', 'cancelado'].includes(t.status)) return '';
  const s = gdState(t, GD.cfg.get(t.project_id));
  return `<span class="gd-strip" data-gds="${esc(t.id)}"><span class="row" style="gap:6px;align-items:center">${gdStepsMini(t)}<span class="gd-chip hidden" data-gdc="${esc(t.id)}"></span></span>${gdBar(t)}
    <span class="gd-sem gd-${s.c}"><span class="d"></span><span>${esc(s.txt)}</span></span></span>`;
}
const gdBorder = t => { if (!gdHas(t) || ['cerrado', 'cancelado'].includes(t.status)) return null; return { v: null, n: '#F59E0B', r: '#DC2626', g: '#94A3B8' }[gdState(t, GD.cfg.get(t.project_id)).c]; };

/* ---------- configuración por proyecto ---------- */
async function gdCfgLoad(ids){
  const need = [...new Set(ids)].filter(id => id && !GD.cfg.has(id)); if (!need.length || !online()) return;
  try { const { data } = await sb.from('guard_cfg').select('*').in('project_id', need); need.forEach(id => GD.cfg.set(id, null)); (data || []).forEach(c => GD.cfg.set(c.project_id, c)); } catch {}
}

/* ---------- cadena: quién recibe cada nivel ---------- */
async function gdChain(t){
  try { await hhLoadBase(); } catch {}
  const cfg = GD.cfg.get(t.project_id) || {}, ch = Array.isArray(cfg.chain) ? cfg.chain : [];
  const staff = (HHS.staff || []).filter(s => s.active !== false);
  const byId = id => staff.find(s => s.id === id);
  let team = null; try { team = await tkProjTeam(t.project_id); } catch {}
  let guard = []; try { guard = (await tkPeopleData()).guard.map(g => g.staff_id); } catch {}
  const inTeam = id => !team || team.staff.has(id);
  const P = s => s ? { staff_id: s.id, name: s.name, phone: s.phone || '' } : null;
  const assigned = (t.staff_ids || []).map(byId).filter(Boolean);
  const g0 = guard.map(byId).filter(s => s && inTeam(s.id));
  const l0 = assigned.length ? assigned.map(P) : g0.length ? [P(g0[0])] : [];
  const pick = (c, auto) => !c ? auto : c.mode === 'staff' ? P(byId(c.staff_id)) : c.mode === 'manual' && c.name ? { staff_id: null, name: c.name, phone: c.phone || '' } : auto;
  const autoSecond = g0.find(s => !l0.some(x => x.staff_id === s.id)) || guard.map(byId).find(s => s && !l0.some(x => x.staff_id === s.id));
  return [l0, [pick(ch[1], P(autoSecond))].filter(Boolean), [pick(ch[2], null)].filter(Boolean), [pick(ch[3], null)].filter(Boolean)];
}

/* ---------- textos del WhatsApp ---------- */
function gdLink(tok){ return `${location.origin}${location.pathname}#/ok/${tok}`; }
function gdWaText(t, lvl, name, tok, why){
  const crit = gdCrit(t), first = String(name || '').split(/[\s,]+/)[0] || '';
  return [lvl === 0 ? `🚨 Hola ${first}, ticket para la guardia` : `⚠️ ${first ? first + ', ' : ''}escalamiento (${GD_LVL_S[lvl]})${why ? ': ' + why : ''}`,
    `#${t.ext_no} · ${t.site_name}${t.site2_name ? ' – ' + t.site2_name : ''}`,
    `${crit ? 'SIN SERVICIO (crítico)' : 'En servicio'}${t.node_type ? ' · Nodo ' + t.node_type : ''}${t.ttr_h ? ' · SLA ' + tkH(Number(t.ttr_h)) : ''}${t.due_at ? ' · vence ' + fmtDT(t.due_at) : ''}`,
    [t.category, typeof tkProblem === 'function' ? tkProblem(t.problem, t.category) : t.problem].filter(Boolean).join(' · '),
    tok ? `👉 Tocá para confirmar que lo viste: ${gdLink(tok)}` : null,
    lvl <= 1 ? 'Después marcá en InspectApp: 🚗 En viaje (con hora de llegada) → 📍 Llegué → 🔧 Trabajando → ✅ Resuelto.' : null].filter(Boolean).join('\n');
}

/* ---------- 📲 avisar / reenviar / escalar ---------- */
async function gdSend(t, lvl, person, kind, why, after){
  if (!needOnline()) return;
  if (lvl <= 1 && person.staff_id && !(t.staff_ids || []).includes(person.staff_id)){      // el de guardia queda asignado (si no, no puede marcar los pasos)
    const st = [...(t.staff_ids || []), person.staff_id];
    const { error } = await sb.rpc('ticket_assign', { p_ticket: t.id, p_staff: st, p_contractor: t.contractor_id || null, p_note: null });
    if (error) return toast(errText(error));
    t.staff_ids = st; try { await IDB.del('kv', CUR_UID + ':tasks'); } catch {}
  }
  const { data: tok, error } = await sb.rpc('guard_link', { p_ticket: t.id, p_kind: kind, p_level: lvl, p_to: person.name || null });
  if (error) return toast(errText(error));
  const txt = gdWaText(t, lvl, person.name, tok, why), ph = waPhone(person.phone);
  const m = modal(`<h2>📲 ${esc(GD_LVL[lvl])}: ${esc(person.name || '')}</h2>
    <p class="sm muted" style="margin-top:-4px">Quedó registrado el aviso. El enlace "Lo vi" es personal, sirve una vez y vence en 72 h.</p>
    <textarea readonly rows="8" style="font-size:14px;background:#F0FDF4">${esc(txt)}</textarea>
    <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:10px">
      ${ph ? `<a class="btn gd-wa" id="gs-wa" href="https://wa.me/${esc(ph)}?text=${encodeURIComponent(txt)}" target="_blank" rel="noopener noreferrer" style="font-size:17px;padding:12px 18px">Abrir WhatsApp ▶</a>` : '<span class="sm" style="color:var(--red)">Sin celular cargado: copiá el texto y mandalo a mano.</span>'}
      <button class="btn sec" id="gs-cp">📋 Copiar texto</button><button class="btn sec" id="gs-x" style="margin-left:auto">Listo</button></div>`);
  $('#gs-cp').onclick = async () => { try { await navigator.clipboard.writeText(txt); toast('Texto copiado'); } catch { toast('Seleccioná el texto y copialo'); } };
  $('#gs-wa')?.addEventListener('click', () => setTimeout(() => { m.close(); after && after(); }, 400));
  $('#gs-x').onclick = () => { m.close(); after && after(); };
}

/* ---------- detalle del ticket (Mesa): semáforo, pasos, doble control, cadena, chat ---------- */
async function gdDetailInto(box, t, after, closeModal){
  if (!box || !gdHas(t)) return;
  gdCss(); await gdCfgLoad([t.project_id]);
  const cfg = GD.cfg.get(t.project_id), s = gdState(t, cfg), a = gdAt(t), open = !['cerrado', 'cancelado'].includes(t.status);
  const ev = online() ? ((await sb.from('ticket_events').select('at,kind,ch,level,by_name,to_name,eta_at,dist_m,reason,offline').eq('ticket_id', t.id).order('at').limit(300)).data || []) : [];
  const first = k => ev.find(e => e.kind === k);
  const wa = ev.find(e => e.kind === 'visto' && e.ch === 'wa'), app = ev.find(e => ['visto', 'viaje', 'llegue', 'trabajando'].includes(e.kind) && e.ch === 'app');
  let pres = 1000; try { pres = (await stxLoadCfg()).presence_m || 1000; } catch {}
  const chain = open ? await gdChain(t) : [[], [], [], []];
  const quiet = !t.notified_at && s.quiet;
  box.innerHTML = `<div class="gd-ban gd-${s.c}"><span class="gd-sem gd-${s.c}" style="margin-top:3px"><span class="d"></span></span><div><b>${esc(s.txt)}</b>
      <div class="sm">${gdCrit(t) ? '🔴 Sin servicio (crítico)' : '🟢 En servicio'} · Nodo ${t.node_type || '¿?'} · avisa ${gdCrit(t) ? 'las 24 h' : 'de 7:30 a 22:00'}${t.notified_at ? ' · primer aviso ' + esc(gdHM(t.notified_at)) : ''}${t.esc_level ? ' · escalado a ' + esc(GD_LVL_S[t.esc_level]) : ''}</div></div></div>
    ${open && (!t.afect || t.afect === 'na') ? `<div class="row" style="gap:8px;align-items:center;margin-bottom:8px"><b class="sm" style="color:#B45309">¿El NOC indica servicio?</b><div class="tk-seg"><button type="button" data-gaf="total">🔴 Sin servicio</button><button type="button" data-gaf="parcial">🟢 En servicio</button></div></div>` : ''}
    ${open && !t.node_type ? '<div class="sm" style="color:#B45309;margin-bottom:6px">Falta el tipo de nodo: cargalo en "Corregir datos" (mientras tanto se usan los tiempos del nodo 2).</div>' : ''}
    ${gdBar(t)}
    <div class="gd-tl">${GD_STEPS.map(([k, i, l]) => { const e = first(k); return `<div class="${a[k] ? 'on' : ''}"><span class="i">${i}</span>${esc(l)}<b>${a[k] ? esc(gdHM(a[k])) : '—'}</b>${k === 'viaje' && t.eta_at ? `<span class="sm">llega ${esc(gdHM(t.eta_at))}</span>` : ''}${k === 'llegue' && t.arrive_dist_m != null ? `<span class="sm" style="color:${t.arrive_dist_m > pres ? 'var(--red)' : 'inherit'}">${t.arrive_dist_m > pres ? '⚠ ' : ''}a ${esc(stxDistTxt(t.arrive_dist_m))}</span>` : ''}${e?.offline ? '<span class="sm">(sin señal)</span>' : ''}</div>`; }).join('')}</div>
    <div class="sm"><b>Doble control:</b> WhatsApp ${wa ? `<b style="color:#15803D">✔ visto ${esc(gdHM(wa.at))}</b>` : '<span class="muted">— sin confirmar</span>'} · App ${app ? `<b style="color:#15803D">✔ ${esc({ visto: 'visto', viaje: 'en viaje', llegue: 'llegó', trabajando: 'trabajando' }[app.kind])} ${esc(gdHM(app.at))}</b>` : '<span class="muted">— sin pasos</span>'}</div>
    ${t.cant_at ? `<div class="sm" style="color:var(--red);margin-top:4px">🚫 No puede (${esc(gdHM(t.cant_at))}): ${esc(t.cant_reason || '')}</div>` : ''}
    ${open ? `<h3 style="margin:14px 0 6px">📲 Avisar a guardia ${s.lvl != null ? '<span class="sm muted">(sugerido: ' + esc(GD_LVL_S[s.lvl]) + ')</span>' : ''}</h3>
    ${quiet ? `<div class="gd-ban gd-g" style="margin-top:0"><div><b>🌙 Horario de silencio</b><div class="sm">Ticket no crítico: el aviso queda en espera hasta las ${esc(s.txt.slice(-5))}. Si hace falta, podés avisar igual.</div><button class="btn sec small" id="gd-hold" style="margin-top:6px">Dejar en espera</button></div></div>` : ''}
    <div class="gd-chain">${[0, 1, 2, 3].map(l => { const ps = chain[l]; const sug = s.lvl === l && s.c === 'r';
      return `<div class="it ${sug ? 'sug' : ''}"><span class="n">${l + 1}</span><div style="flex:1;min-width:0"><b>${esc(GD_LVL[l])}</b><div class="sm muted">${ps.length ? ps.map(p => esc(p.name) + (waPhone(p.phone) ? '' : ' (sin celular)')).join(', ') : l === 0 ? 'Nadie de guardia hoy en este proyecto: asigná a alguien.' : 'Sin definir: cargalo en Contrato y SLA → Guardia y escalamiento.'}</div></div>
        ${ps.map((p, j) => `<button class="btn small ${sug || (l === 0 && !t.notified_at) ? 'gd-wa' : 'sec'}" data-gsend="${l}:${j}">${l === 0 ? (t.notified_at ? 'Reenviar' : 'Avisar') : 'Escalar'}</button>`).join('')}</div>`; }).join('')}</div>
    <p class="sm muted" style="margin:6px 0 0">Etapa 2 (preparada, sin activar): llamada automática para críticos sin servicio. Hoy el aviso lo manda la Mesa por WhatsApp.</p>
    ${isManager() && canWrite() ? '<details class="sm" style="margin-top:8px"><summary style="cursor:pointer">✏️ Corregir un paso (con motivo)</summary><div class="row" style="gap:6px;margin-top:6px;flex-wrap:wrap"><select id="gd-cs" style="width:auto">' + GD_STEPS.slice(0, 4).map(([k, i, l]) => `<option value="${k}">${i} ${esc(l)}</option>`).join('') + '</select><input id="gd-ce" type="number" min="5" max="2880" placeholder="llega en (min)" style="width:130px"><input id="gd-cr" maxlength="300" placeholder="Motivo (ej.: avisó por teléfono)" class="grow"><button class="btn small" id="gd-cok">Guardar</button></div></details>' : ''}` : ''}
    <h3 style="margin:16px 0 6px">💬 Chat con el técnico</h3><div id="gd-chat"></div>
    ${ev.length ? `<details class="sm" style="margin-top:8px"><summary style="cursor:pointer">Avisos y pasos (${ev.length})</summary>${ev.map(e => `<div style="padding:3px 0;border-bottom:1px solid var(--line)">${esc(fmtDT(e.at))} · ${esc(gdEvTxt(e))}</div>`).join('')}</details>` : ''}`;
  box.querySelectorAll('[data-gaf]').forEach(b => b.onclick = async () => { const { error } = await sb.from('tickets').update({ afect: b.dataset.gaf }).eq('id', t.id); if (error) return toast(errText(error)); toast('Guardado: se recalculó el SLA'); closeModal && closeModal(); after && after(); });
  box.querySelectorAll('[data-gsend]').forEach(b => b.onclick = () => { const [l, j] = b.dataset.gsend.split(':').map(Number); const p = chain[l][j];
    const kind = l === 0 ? (t.notified_at ? 'reaviso' : 'aviso') : 'escala'; const why = l > 0 ? s.txt : '';
    closeModal && closeModal(); gdSend(t, l, p, kind, why, after); });
  $('#gd-hold')?.addEventListener('click', async () => { const { error } = await sb.rpc('guard_link', { p_ticket: t.id, p_kind: 'espera', p_level: 0, p_to: null }); if (error) return toast(errText(error)); toast('Queda en espera hasta la mañana'); });
  $('#gd-cok')?.addEventListener('click', async () => { const st = $('#gd-cs').value, r = $('#gd-cr').value.trim(), eta = Number($('#gd-ce').value) || null;
    if (r.length < 5) return toast('Escribí el motivo'); if (st === 'viaje' && !eta) return toast('Para "En viaje" poné en cuántos minutos llega');
    const { error } = await sb.rpc('ticket_step', { p_ticket: t.id, p_step: st, p_eta_min: eta, p_reason: r }); if (error) return toast(errText(error));
    toast('Corregido (queda registrado)'); closeModal && closeModal(); after && after(); });
  gdChatInto($('#gd-chat'), t).catch(() => {});
}
function gdEvTxt(e){
  const ch = { wa: 'WhatsApp', app: 'app', mesa: 'Mesa', auto: 'automático' }[e.ch] || '';
  const L = { aviso: `📲 Aviso a ${e.to_name || GD_LVL_S[e.level || 0]}`, reaviso: `📲 Reenvío a ${e.to_name || 'técnico'}`, escala: `⚠️ Escalado a ${GD_LVL_S[e.level || 0]}${e.to_name ? ' (' + e.to_name + ')' : ''}`,
    espera: '🌙 En espera (horario de silencio)', asignado: `Asignado a ${e.to_name || ''}`, visto: `👀 Visto por ${e.by_name || ''}`, viaje: `🚗 En viaje (${e.by_name || ''})${e.eta_at ? ' · llega ' + gdHM(e.eta_at) : ''}`,
    llegue: `📍 Llegó${e.dist_m != null ? ' · a ' + stxDistTxt(e.dist_m) + ' del sitio' : ''}`, trabajando: '🔧 Trabajando', resuelto: '✅ Resuelto', no_puedo: `🚫 No puede: ${e.reason || ''}`, corrige: `✏️ Corrección de ${e.by_name || ''}: ${e.reason || ''}` }[e.kind] || e.kind;
  return L + (ch && !['asignado', 'corrige', 'resuelto'].includes(e.kind) ? ' · ' + ch : '') + (e.offline ? ' · marcado sin señal' : '');
}

/* ---------- Mesa: tiras de las tarjetas, sin leer y actualización en vivo ---------- */
async function gdMesa(v, list){
  if (!v || !list.length || !gdHas(list[0])) return;
  gdCss();
  await gdCfgLoad(list.map(t => t.project_id));
  gdRefreshStrips(v, list);
  gdUnread(v, list.filter(t => !['cerrado', 'cancelado'].includes(t.status)).map(t => t.id)).catch(() => {});
  clearInterval(GD.timer);
  GD.timer = setInterval(() => { if (!document.body.contains(v.querySelector('.tk-board'))){ gdStop(); return; } gdRefreshStrips(v, list); }, 60000);
  gdLive(v, list);
}
function gdRefreshStrips(v, list){
  for (const t of list){ const el = v.querySelector(`[data-gds="${CSS.escape(t.id)}"]`); if (!el) continue;
    const n = el.querySelector('[data-gdc]')?.textContent || ''; const tmp = document.createElement('div'); tmp.innerHTML = gdCardStrip(t); const nw = tmp.firstElementChild; if (!nw) continue;
    if (n){ const c = nw.querySelector('[data-gdc]'); c.textContent = n; c.classList.remove('hidden'); } el.replaceWith(nw);
    const card = v.querySelector(`[data-tk="${CSS.escape(t.id)}"]`), b = gdBorder(t); if (card && b) card.style.borderLeftColor = b; }
}
async function gdUnread(v, ids){
  if (!ids.length || !online()) return;
  const { data } = await sb.rpc('chat_unread', { p_tickets: ids.slice(0, 300) }); const m = new Map((data || []).map(r => [r.ticket_id, r.n]));
  v.querySelectorAll('[data-gdc]').forEach(c => { const n = m.get(c.dataset.gdc); c.textContent = n ? '💬 ' + n : ''; c.classList.toggle('hidden', !n); });
}
function gdStop(){ clearInterval(GD.timer); if (GD.live){ try { sb.removeChannel(GD.live); } catch {} GD.live = null; } }
function gdLive(v, list){
  if (GD.live){ try { sb.removeChannel(GD.live); } catch {} GD.live = null; }
  if (typeof sb.channel !== 'function' || !online()) return;
  const ids = new Set(list.map(t => t.id)); let tm = null;
  const bump = id => { if (!ids.has(id)) return; clearTimeout(tm); tm = setTimeout(async () => {
    if (!document.body.contains(v.querySelector('.tk-board'))){ gdStop(); return; }
    try { const { data } = await sb.from('tickets').select('*').in('id', [...ids].slice(0, 300)); (data || []).forEach(r => { const o = list.find(x => x.id === r.id); if (o) Object.assign(o, r); }); } catch {}
    gdRefreshStrips(v, list); gdUnread(v, [...ids]).catch(() => {}); }, 1500); };
  try {
    GD.live = sb.channel('gd-mesa-' + uid()).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'ticket_events' }, p => bump(p.new?.ticket_id))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'ticket_chat' }, p => bump(p.new?.ticket_id)).subscribe();
  } catch { GD.live = null; }
}

/* =====================================================================
   TÉCNICO: los 5 pasos (botones grandes, siempre el próximo) · funciona sin señal
   ===================================================================== */
const gdQKey = () => CUR_UID + ':gd-q';
async function gdQ(){ try { return (await IDB.get('kv', gdQKey())) || []; } catch { return []; } }
async function gdQPut(q){ try { await IDB.put('kv', q, gdQKey()); } catch {} }
function gdApplyQ(t, q){       // lo marcado sin señal se ve enseguida
  for (const s of q.filter(x => x.ticket === t.id)){
    if (s.step === 'visto') t.ack_at = t.ack_at || s.at;
    if (s.step === 'viaje'){ t.travel_at = t.travel_at || s.at; t.eta_at = new Date(new Date(s.at).getTime() + s.eta * 60000).toISOString(); t.ack_at = t.ack_at || s.at; }
    if (s.step === 'llegue'){ t.arrived_at = t.arrived_at || s.at; t.ack_at = t.ack_at || s.at; }
    if (s.step === 'trabajando'){ t.work_at = t.work_at || s.at; t.ack_at = t.ack_at || s.at; }
    if (s.step === 'no_puedo'){ t.cant_at = s.at; t.cant_reason = s.reason; }
    t._gdPend = true;
  }
  return t;
}
async function gdFlush(){
  if (!online() || GD._fl) return; GD._fl = true;
  try {
    let q = await gdQ(); const keep = [];
    for (const s of q){
      const { error } = await sb.rpc('ticket_step', { p_ticket: s.ticket, p_step: s.step, p_eta_min: s.eta || null, p_lat: s.lat ?? null, p_lng: s.lng ?? null, p_reason: s.reason || null, p_at: s.at });
      if (error && (isNetErr(error) || isJwtErr?.(error))) keep.push(s);      // sin señal o sesión vencida: queda para después
      else if (error) toast('No se pudo registrar un paso: ' + errText(error));
    }
    await gdQPut(keep);
    await gdChatFlush();
  } finally { GD._fl = false; }
}
async function gdStep(t, step, extra, done){
  const s = { id: uid(), ticket: t.id, step, at: new Date().toISOString(), ...extra };
  const q = await gdQ(); q.push(s); await gdQPut(q);
  if (online()) await gdFlush();
  const left = (await gdQ()).some(x => x.id === s.id);
  toast(left ? '📵 Sin señal: quedó guardado con la hora de ahora y se envía solo cuando vuelva la señal' : { visto: 'Registrado: lo viste', viaje: 'Registrado: vas en camino', llegue: 'Llegada registrada', trabajando: 'Registrado: trabajando', no_puedo: 'Le avisamos a la Mesa' }[step]);
  done && done();
}
if (typeof window !== 'undefined') window.addEventListener('online', () => setTimeout(() => { if (typeof me !== 'undefined' && me) gdFlush().catch(() => {}); }, 2500));

/* HTML de los pasos (reemplaza los "Tres pasos" de antes). s2: planilla completa */
function gdTechHtml(t, s2, ins){
  const a = gdAt(t), nx = gdNext(t), idx = GD_STEPS.findIndex(([k]) => k === nx);
  const late = t.due_at && t.eta_at && !t.arrived_at && new Date(t.eta_at) > new Date(t.due_at);
  const big = { visto: ['👀 Lo vi', 'Confirmá que recibiste el ticket'], viaje: ['🚗 Salgo para el sitio', 'Te pide en cuánto llegás'], llegue: ['📍 Llegué al sitio', 'Guarda la hora y tu ubicación (una sola vez)'], trabajando: ['🔧 Empecé a trabajar', 'Después completá la planilla'] }[nx];
  return `<div class="card" style="margin:0">
    <div class="gd-prog">${GD_STEPS.map(([k, i, l], j) => `<div class="${a[k] ? 'on' : j === idx ? 'now' : ''}"><span class="i">${i}</span>${esc(l)}${a[k] ? '<br>' + esc(gdHM(a[k])) : ''}</div>`).join('')}</div>
    ${gdBar(t)}
    ${t.eta_at && !t.arrived_at ? `<div class="sm" style="margin-top:6px;color:${late ? 'var(--red)' : 'inherit'}">Llegada estimada: <b>${esc(gdHM(t.eta_at))}</b>${late ? ' · ⚠ queda fuera del SLA' : ''}</div>` : ''}
    ${t._gdPend ? '<div class="sm" style="color:#B45309;margin-top:6px">📵 Hay pasos guardados sin señal: se envían solos.</div>' : ''}</div>
    ${big ? `<button class="tk-big" id="gd-go" style="${nx === 'visto' ? 'background:#0F2A4A' : nx === 'viaje' ? 'background:#2A78D6' : ''}">${big[0]}</button><div class="sm muted" style="text-align:center;margin-top:-6px">${big[1]}</div>` : ''}
    ${a.viaje && !a.llegue ? '<button class="btn sec" id="gd-reeta" style="align-self:center">⏱ Cambiar hora de llegada</button>' : ''}
    ${a.llegue || a.trabajando ? `<button class="tk-step ${s2 ? 'done' : 'now'}" id="st2"><span class="n">${s2 ? '✓' : '📄'}</span><div><b>${ins ? (s2 ? 'Planilla completa' : 'Seguir con la planilla') : 'Completar la planilla'}</b><div class="sm muted">Correctivo del proyecto, con los datos del ticket ya cargados. Las fotos van en la planilla.</div></div></button>
    <button class="tk-big" id="st3" ${s2 ? '' : 'disabled'}>✅ Realizado y normalizado</button>
    <div class="sm muted" style="text-align:center">${s2 ? 'Para el reloj del SLA y le pasa el informe a la oficina, firmado por vos.' : 'Se habilita cuando la planilla está completa.'}</div>` : ''}
    ${!a.llegue ? '<button class="btn sec small" id="gd-cant" style="align-self:center;color:var(--red)">🚫 No puedo ir</button>' : ''}
    <div class="card" style="margin:0"><h3 style="margin:0 0 6px">💬 Chat con la Mesa</h3><div id="gd-chat"></div></div>`;
}
function gdTechBind(v, t, reload){
  gdCss();
  $('#gd-go')?.addEventListener('click', async () => {
    const nx = gdNext(t);
    if (nx === 'visto' || nx === 'trabajando') return gdStep(t, nx, {}, reload);
    if (nx === 'viaje') return gdEtaModal(t, reload);
    if (nx === 'llegue'){
      const b = $('#gd-go'); b.disabled = true; b.textContent = 'Tomando la ubicación…';
      const pos = await getPos();
      if (t.site_id && online() && typeof stxPresenceCheck === 'function'){ try { if (!(await stxPresenceCheck(t.site_id, pos))){ b.disabled = false; b.textContent = '📍 Llegué al sitio'; return; } } catch {} }
      return gdStep(t, 'llegue', { lat: pos?.lat ?? null, lng: pos?.lng ?? null }, reload);
    }
  });
  $('#gd-reeta')?.addEventListener('click', () => gdEtaModal(t, reload));
  $('#gd-cant')?.addEventListener('click', () => {
    const m = modal(`<h2>🚫 No puedo ir</h2><p class="sm muted" style="margin-top:-4px">La Mesa lo pasa al siguiente de la guardia.</p>
      <div class="gd-qr">${GD_CANT.map(r => `<button type="button" data-cr="${esc(r)}">${esc(r)}</button>`).join('')}</div>
      <input id="gc-r" maxlength="300" placeholder="Motivo"><div class="row" style="justify-content:flex-end;gap:8px;margin-top:10px"><button class="btn sec" id="gc-x">Cancelar</button><button class="btn danger" id="gc-ok">Avisar a la Mesa</button></div>`);
    m.el.querySelectorAll('[data-cr]').forEach(b => b.onclick = () => { $('#gc-r').value = b.dataset.cr; });
    $('#gc-x').onclick = m.close;
    $('#gc-ok').onclick = () => { const r = $('#gc-r').value.trim(); if (r.length < 3) return toast('Contá el motivo'); m.close(); gdStep(t, 'no_puedo', { reason: r }, reload); };
  });
  gdChatInto($('#gd-chat'), t).catch(() => {});
}
function gdEtaModal(t, reload){
  const due = t.due_at ? new Date(t.due_at).getTime() : null;
  const m = modal(`<h2>🚗 ¿En cuánto llegás a ${esc(t.site_name)}?</h2>
    <div class="gd-eta">${[[30, '30 min'], [60, '1 h'], [120, '2 h'], [240, '4 h'], [480, '8 h']].map(([n, l]) => `<button type="button" data-eta="${n}">${l}</button>`).join('')}<button type="button" data-eta="x">Otro</button></div>
    <div id="ge-o" class="hidden"><label>Minutos</label><input id="ge-n" type="number" min="5" max="2880" inputmode="numeric"></div>
    <div class="err" id="ge-w"></div><div class="row" style="justify-content:flex-end;gap:8px;margin-top:8px"><button class="btn sec" id="ge-x">Cancelar</button><button class="btn hidden" id="ge-ok">Confirmar</button></div>`);
  let warned = null;      // minutos ya advertidos (la llegada queda fuera del SLA)
  const go = n => {
    if (!(n >= 5 && n <= 2880)){ $('#ge-w').textContent = 'Entre 5 y 2880 minutos'; return; }
    const eta = Date.now() + n * 60000;
    if (due && eta > due && warned !== n){
      warned = n; $('#ge-ok').classList.remove('hidden'); $('#ge-ok').textContent = 'Confirmar igual';
      $('#ge-w').textContent = `⚠ Llegarías ${fmtTime(new Date(eta).toISOString())} y el SLA vence ${fmtTime(t.due_at)}: la Mesa va a ver el ticket en rojo. ¿Confirmás igual?`; return;
    }
    m.close(); gdStep(t, 'viaje', { eta: n }, reload);
  };
  m.el.querySelectorAll('[data-eta]').forEach(b => b.onclick = () => {
    if (b.dataset.eta === 'x'){ warned = null; $('#ge-o').classList.remove('hidden'); $('#ge-ok').classList.remove('hidden'); $('#ge-ok').textContent = 'Confirmar'; $('#ge-n').focus(); return; }
    go(Number(b.dataset.eta)); });
  $('#ge-x').onclick = m.close;
  $('#ge-ok').onclick = () => go(warned != null && $('#ge-o').classList.contains('hidden') ? warned : Math.round(Number($('#ge-n').value)) || warned);
}

/* =====================================================================
   💬 CHAT técnico ↔ Mesa (texto y ubicación; sin fotos para no usar Storage)
   ===================================================================== */
const gdCQKey = () => CUR_UID + ':gd-cq';
async function gdChatFlush(){
  let q = []; try { q = (await IDB.get('kv', gdCQKey())) || []; } catch {}
  if (!q.length || !online()) return; const keep = [];
  for (const m of q){ const { error } = await sb.rpc('chat_send', { p_ticket: m.ticket, p_body: m.body, p_cid: m.cid, p_lat: m.lat ?? null, p_lng: m.lng ?? null });
    if (error && isNetErr(error)) keep.push(m); else if (error) toast('Mensaje no enviado: ' + errText(error)); }
  try { await IDB.put('kv', keep, gdCQKey()); } catch {}
}
function gdMsgHtml(m, mine){
  const loc = m.lat != null && m.lng != null ? `<a href="https://www.google.com/maps?q=${Number(m.lat).toFixed(6)},${Number(m.lng).toFixed(6)}" target="_blank" rel="noopener noreferrer">📍 Ver ubicación en el mapa</a>` : '';
  return `<div class="gd-msg ${mine ? 'me' : ''} ${m._pend ? 'pend' : ''}"><small>${esc(mine ? 'Vos' : (m.side === 'mesa' ? 'Mesa · ' : '') + (m.by_name || ''))} · ${m._pend ? '⏳ sin enviar' : esc(fmtDT(m.at))}</small>${esc(m.body || '')}${m.body && loc ? '<br>' : ''}${loc}</div>`;
}
async function gdChatInto(box, t){
  if (!box) return;
  gdCss();
  const side = isManager() && !(t.staff_ids || []).some(id => (HHS?.staff || []).find(s => s.id === id)?.user_id === me.id) ? 'mesa' : 'tec';
  const key = CUR_UID + ':gd-chat:' + t.id;
  let msgs = [];
  const load = async () => {
    if (online()){ const { data, error } = await sb.from('ticket_chat').select('id,cid,at,user_id,by_name,side,body,lat,lng').eq('ticket_id', t.id).order('at', { ascending: false }).limit(200);
      if (!error){ msgs = (data || []).reverse(); IDB.put('kv', msgs.slice(-60), key).catch(() => {}); return; } }
    msgs = (await IDB.get('kv', key).catch(() => null)) || [];
  };
  await load();
  const pend = async () => ((await IDB.get('kv', gdCQKey()).catch(() => null)) || []).filter(m => m.ticket === t.id).map(m => ({ ...m, _pend: true, user_id: me.id, at: m.at }));
  const draw = async () => {
    const all = [...msgs, ...(await pend()).filter(p => !msgs.some(x => x.cid === p.cid))];
    const list = box.querySelector('.gd-chat'); if (!list) return;
    list.innerHTML = all.map(m => gdMsgHtml(m, m.user_id === me.id)).join('') || `<div class="sm muted" style="text-align:center;padding:10px">Sin mensajes. ${side === 'tec' ? 'Escribile a la Mesa si necesitás algo.' : 'Escribile al técnico.'}</div>`;
    list.scrollTop = list.scrollHeight;
  };
  box.innerHTML = `<div class="gd-chat"></div>
    <div class="gd-qr">${GD_QUICK[side].map(q => `<button type="button" data-q="${esc(q)}">${esc(q)}</button>`).join('')}${side === 'tec' ? '<button type="button" data-loc="1">📍 Mandar mi ubicación</button>' : ''}</div>
    <div class="row" style="gap:6px;flex-wrap:nowrap"><textarea rows="2" maxlength="1000" placeholder="Escribí un mensaje…" class="grow" style="margin:0"></textarea><button class="btn" data-send="1" style="margin:0">Enviar</button></div>`;
  await draw();
  const ta = box.querySelector('textarea');
  const send = async (body, lat, lng) => {
    body = String(body || '').trim().slice(0, 1000); if (!body && lat == null) return;
    const m = { cid: uid(), ticket: t.id, body, lat: lat ?? null, lng: lng ?? null, at: new Date().toISOString() };
    let q = []; try { q = (await IDB.get('kv', gdCQKey())) || []; } catch {} q.push(m); try { await IDB.put('kv', q, gdCQKey()); } catch {}
    ta.value = ''; await draw();
    if (online()){ await gdChatFlush(); await load(); await draw(); }
    else toast('📵 Sin señal: el mensaje se envía solo cuando vuelva');
  };
  box.querySelector('[data-send]').onclick = () => send(ta.value);
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(pointer:fine)').matches){ e.preventDefault(); send(ta.value); } });
  box.querySelectorAll('[data-q]').forEach(b => b.onclick = () => send(b.dataset.q));
  box.querySelector('[data-loc]')?.addEventListener('click', async () => { const p = await getPos(); if (!p) return toast('No se pudo tomar la ubicación'); send('', p.lat, p.lng); });
  if (online()) sb.rpc('chat_seen', { p_ticket: t.id }).then(() => {}, () => {});
  // en vivo (y cada 20 s por si el tiempo real no conecta)
  let ch = null;
  const alive = () => document.body.contains(box);
  const pull = async () => { if (!alive()){ stop(); return; } if (!online()) return; const n = msgs.length; await load(); if (msgs.length !== n){ await draw(); sb.rpc('chat_seen', { p_ticket: t.id }).then(() => {}, () => {}); } };
  const iv = setInterval(pull, 20000);
  const stop = () => { clearInterval(iv); if (ch){ try { sb.removeChannel(ch); } catch {} ch = null; } };
  try { if (typeof sb.channel === 'function' && online()) ch = sb.channel('gd-chat-' + t.id + '-' + uid()).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'ticket_chat', filter: 'ticket_id=eq.' + t.id }, () => pull()).subscribe(); } catch {}
  // si se cierra la ventana o se cambia de pantalla, se corta
  const mo = new MutationObserver(() => { if (!alive()){ stop(); mo.disconnect(); } }); mo.observe(document.body, { childList: true, subtree: true });
}

/* =====================================================================
   ⚙ GUARDIA Y ESCALAMIENTO (en Contrato y SLA de cada proyecto)
   ===================================================================== */
async function gdCfgInto(box, p, manage){
  if (!box || !online()) return;
  gdCss();
  const { data: c0, error } = await sb.from('guard_cfg').select('*').eq('project_id', p.id).maybeSingle();
  if (error){ box.innerHTML = ''; return; }          // falta correr el SQL 52
  try { await hhLoadBase(); } catch {}
  const c = c0 || { chain: [], times: {}, quiet_from: '22:00', quiet_to: '07:30' };
  const ch = Array.isArray(c.chain) ? c.chain : [], tm = c.times || {};
  const staff = (HHS.staff || []).filter(s => s.active !== false && s.kind !== 'contratista').sort((a, b) => a.name.localeCompare(b.name, 'es'));
  const dis = manage ? '' : 'disabled';
  const lvlRow = l => { const x = ch[l] || { mode: l === 1 ? 'auto' : 'staff' };
    return `<div class="card" style="margin:0;padding:10px"><b>${l + 1}. ${esc(GD_LVL[l])}</b>
      <select data-gm="${l}" ${dis}>${l === 1 ? `<option value="auto" ${x.mode === 'auto' ? 'selected' : ''}>Automático: el otro de guardia del día</option>` : ''}<option value="staff" ${x.mode === 'staff' ? 'selected' : ''}>Una persona del personal</option><option value="manual" ${x.mode === 'manual' ? 'selected' : ''}>Nombre y celular a mano</option></select>
      <select data-gs="${l}" ${dis} class="${x.mode === 'staff' ? '' : 'hidden'}"><option value="">—</option>${staff.map(s => `<option value="${esc(s.id)}" ${s.id === x.staff_id ? 'selected' : ''}>${esc(s.name)}${s.phone ? '' : ' (sin celular)'}</option>`).join('')}</select>
      <div data-gw="${l}" class="row ${x.mode === 'manual' ? '' : 'hidden'}" style="gap:6px"><input data-gn="${l}" maxlength="120" placeholder="Nombre" value="${esc(x.name || '')}" ${dis} class="grow"><input data-gp="${l}" maxlength="30" placeholder="Celular (ej. 3424…)" value="${esc(x.phone || '')}" ${dis} class="grow"></div></div>`; };
  const crit = tm.crit || {}, norm = tm.norm || GD_DEF.norm;
  const cell = (k, i, v) => `<td><input type="number" min="1" max="1440" data-gt="${k}:${i}" value="${esc(v)}" ${dis} style="width:70px"></td>`;
  box.innerHTML = `<div class="card"><div class="row between"><h2 style="margin:0">📟 Guardia y escalamiento</h2><span class="sm muted">${c0?.updated_by ? 'Último cambio: ' + esc(c0.updated_by) : 'Valores del contrato SMT Zona Norte 1'}</span></div>
    <p class="sm muted">Nivel 1: el técnico asignado o, si no hay, el que está de guardia hoy (módulo de guardias) dentro del equipo del proyecto.</p>
    <div class="grid2" style="margin-bottom:8px">${[1, 2, 3].map(lvlRow).join('')}</div>
    <h3 style="margin:8px 0 4px">Tiempos sin confirmación (minutos desde el primer aviso)</h3>
    <div class="tblwrap"><table class="tbl"><thead><tr><th>Caso</th><th>Reenviar</th><th>2.º guardia</th><th>Supervisor</th><th>Responsable</th></tr></thead><tbody>
      ${[2, 3, 4].map(n => `<tr><td><b>Sin servicio · Nodo ${n}</b></td>${(crit[n] || GD_DEF.crit[n]).map((v, i) => cell('c' + n, i, v)).join('')}</tr>`).join('')}
      <tr><td><b>En servicio · todos</b></td>${norm.map((v, i) => cell('n', i, v)).join('')}</tr></tbody></table></div>
    <div class="row" style="gap:10px;flex-wrap:wrap;margin-top:8px"><div><label>No críticos: silencio desde</label><input type="time" id="gq-f" value="${esc(String(c.quiet_from).slice(0, 5))}" ${dis}></div><div><label>hasta</label><input type="time" id="gq-t" value="${esc(String(c.quiet_to).slice(0, 5))}" ${dis}></div>
      <div><label>Alerta supervisor al % del SLA sin "En curso"</label><input type="number" id="gq-w" min="10" max="95" value="${esc(tm.warn || GD_DEF.warn)}" ${dis} style="width:90px"></div><div><label>Alerta responsable al %</label><input type="number" id="gq-a" min="10" max="99" value="${esc(tm.alert || GD_DEF.alert)}" ${dis} style="width:90px"></div></div>
    ${manage ? '<button class="btn small" id="gq-save" style="margin-top:10px">Guardar</button>' : ''}
    <p class="sm muted" style="margin:8px 0 0">Los críticos (sin servicio) avisan las 24 h. Etapa 2 (llamada automática) queda preparada para cuando se contrate el servicio.</p></div>`;
  box.querySelectorAll('[data-gm]').forEach(s => s.onchange = () => { const l = s.dataset.gm; box.querySelector(`[data-gs="${l}"]`).classList.toggle('hidden', s.value !== 'staff'); box.querySelector(`[data-gw="${l}"]`).classList.toggle('hidden', s.value !== 'manual'); });
  $('#gq-save')?.addEventListener('click', async () => {
    const chain = [null, 1, 2, 3].map(l => { if (l == null) return { mode: 'asignado' }; const mode = box.querySelector(`[data-gm="${l}"]`).value;
      return mode === 'staff' ? { mode, staff_id: box.querySelector(`[data-gs="${l}"]`).value || null } : mode === 'manual' ? { mode, name: box.querySelector(`[data-gn="${l}"]`).value.trim().slice(0, 120), phone: box.querySelector(`[data-gp="${l}"]`).value.replace(/[^\d+]/g, '').slice(0, 20) } : { mode }; });
    const num = k => [0, 1, 2, 3].map(i => Math.max(1, Math.min(1440, Math.round(Number(box.querySelector(`[data-gt="${k}:${i}"]`).value) || 0))));
    const times = { crit: { 2: num('c2'), 3: num('c3'), 4: num('c4') }, norm: num('n'), warn: Math.max(10, Math.min(95, Number($('#gq-w').value) || 50)), alert: Math.max(10, Math.min(99, Number($('#gq-a').value) || 75)) };
    for (const v of [times.crit[2], times.crit[3], times.crit[4], times.norm]) if (v.some((x, i) => i && x < v[i - 1])) return toast('Cada nivel tiene que tener un tiempo igual o mayor al anterior');
    const { error } = await sb.from('guard_cfg').upsert({ project_id: p.id, org_id: me.org_id, chain, times, quiet_from: $('#gq-f').value || '22:00', quiet_to: $('#gq-t').value || '07:30' }, { onConflict: 'project_id' });
    if (error) return toast(errText(error)); GD.cfg.delete(p.id); toast('Guardado');
  });
}

/* =====================================================================
   👀 ENLACE "LO VI" (#/ok/<token>) — con y sin sesión
   ===================================================================== */
async function gdAckPublic(tok){
  gdCss();
  let box = document.getElementById('gd-ack'); if (!box){ box = document.createElement('div'); box.id = 'gd-ack'; document.body.appendChild(box); }
  box.innerHTML = '<div class="card"><h2>Confirmando…</h2></div>';
  let r = null; try { const { data, error } = await sb.rpc('guard_ack', { p_token: tok }); if (!error) r = data; } catch {}
  box.innerHTML = `<div class="card">${r?.ok ? `<div style="font-size:54px">✅</div><h2 style="margin:4px 0">¡Listo! Quedó registrado que lo viste${r.at ? ' a las ' + esc(r.at) : ''}.</h2>
      <p>Ahora entrá a InspectApp y marcá <b>🚗 En viaje</b> con tu hora de llegada.</p>` : r?.busy ? '<h2>Probá de nuevo en unos minutos</h2>' : '<div style="font-size:54px">⚠️</div><h2>El enlace no es válido o ya venció</h2><p>Avisale a la Mesa por WhatsApp o teléfono que lo viste.</p>'}
    <button class="btn" id="gd-ack-in" style="margin-top:10px;font-size:17px;padding:12px 20px">Ingresar a InspectApp</button></div>`;
  $('#gd-ack-in').onclick = () => { box.remove(); try { history.replaceState(null, '', location.pathname + '#/tickets'); } catch { location.hash = '#/tickets'; } if (typeof showLogin === 'function') showLogin(); };
}
async function gdAckRoute(v, tok){
  if (!/^[0-9a-f]{64}$/i.test(tok || '')){ location.hash = '#/home'; return; }
  if (!needOnline()){ v.innerHTML = '<div class="card">Para confirmar necesitás señal.</div>'; return; }
  const { data: r, error } = await sb.rpc('guard_ack', { p_token: tok.toLowerCase() });
  if (!error && r?.ok && r.ticket){ toast(`✅ Registrado: lo viste a las ${r.at}`); location.replace(location.pathname + '#/tickets/' + r.ticket); return; }
  v.innerHTML = `<div class="card" style="text-align:center">${!error && r?.ok ? `<div style="font-size:48px">✅</div><h2>Quedó registrado${r.at ? ' a las ' + esc(r.at) : ''}.</h2>` : '<div style="font-size:48px">⚠️</div><h2>El enlace no es válido o ya venció</h2>'}<a class="btn" href="#/home">Ir al inicio</a></div>`;
}

/* =====================================================================
   📊 ESTADÍSTICAS DE GUARDIA (pestaña Estadísticas del proyecto y Mesa)
   ===================================================================== */
async function gdStatsData(f){
  const from = new Date(Date.now() - Number(f.per) * 86400000).toISOString();
  let q = () => { let b = sb.from('tickets').select('id,ext_no,project_id,site_name,node_type,afect,reported_at,due_at,ttr_h,pause_h,status,staff_ids,contractor_id,notified_at,esc_level,ack_at,ack_ch,ack_by,travel_at,eta_at,arrived_at,arrive_dist_m,work_at,normalized_at,cant_at,cant_reason,inspection_id,created_at').gte('created_at', from).neq('status', 'cancelado');
    if (f.project) b = b.eq('project_id', f.project); return b.order('created_at').order('id'); };
  const r = await pageAll(q, 5000); if (r.error) throw r.error;
  const tks = r.data || [], ids = tks.map(t => t.id), ev = [];
  for (let i = 0; i < ids.length; i += 150){ const { data, error } = await sb.from('ticket_events').select('ticket_id,at,kind,ch,level,by_name,eta_at,reason,user_id').in('ticket_id', ids.slice(i, i + 150)).order('at').limit(5000); if (error) throw error; ev.push(...(data || [])); }
  return { tks, ev };
}
function gdCalc(tks, ev, f){
  const E = new Map(); ev.forEach(e => { if (!E.has(e.ticket_id)) E.set(e.ticket_id, []); E.get(e.ticket_id).push(e); });
  const staffName = id => (HHS.staff || []).find(s => s.id === id)?.name || '—';
  let rows = tks.map(t => {
    const es = E.get(t.id) || [], t0 = t.notified_at || t.reported_at || t.created_at, d = (a, b) => a && b ? gdMin(new Date(b) - new Date(a)) : null;
    const wa = es.find(e => e.kind === 'visto' && e.ch === 'wa'), app = es.find(e => ['visto', 'viaje', 'llegue', 'trabajando'].includes(e.kind) && e.ch === 'app');
    const used = t.normalized_at && t.reported_at ? (new Date(t.normalized_at) - new Date(t.reported_at)) / 3600000 - Number(t.pause_h || 0) : null;
    const cfg = GD.cfg.get(t.project_id), mins = gdMins(t, cfg);
    const conf = d(t.notified_at, t.ack_at);
    return { t, tec: (t.staff_ids || []).map(staffName).join(', ') || (t.contractor_id ? 'Contratista' : '—'), tec1: (t.staff_ids || [])[0] || null, node: t.node_type || null, crit: gdCrit(t),
      conf, confWa: wa && t.notified_at ? d(t.notified_at, wa.at) : null, confApp: app && t.notified_at ? d(t.notified_at, app.at) : null,
      confOk: conf != null ? conf <= mins[0] : null, resp: d(t0, t.arrived_at), resol: d(t0, t.normalized_at),
      sla: used != null && t.ttr_h ? used <= Number(t.ttr_h) : null, etaDiff: t.eta_at && t.arrived_at ? d(t.eta_at, t.arrived_at) : null,
      all: !!(t.ack_at && t.travel_at && t.arrived_at && t.work_at && t.normalized_at), esc: t.esc_level || 0, cant: es.filter(e => e.kind === 'no_puedo'),
      held: es.some(e => e.kind === 'espera'), notif: !!t.notified_at, closedNoRes: ['cerrado'].includes(t.status) && !t.normalized_at };
  });
  if (f.tec) rows = rows.filter(r => (r.t.staff_ids || []).includes(f.tec));
  if (f.node) rows = rows.filter(r => String(r.node || '') === f.node);
  return rows;
}
const gdAvg = a => { const v = a.filter(x => x != null && isFinite(x)); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
const gdMax = a => { const v = a.filter(x => x != null && isFinite(x)); return v.length ? Math.max(...v) : null; };
const gdPct = (a, b) => b ? Math.round(a * 100 / b) : null;
function gdSem(p, g = 90, y = 75){ return p == null ? '#94A3B8' : p >= g ? '#16A34A' : p >= y ? '#F59E0B' : '#DC2626'; }

async function gdStatsInto(box, opts = {}){
  if (!box || !isManager()) return;
  gdCss();
  try { await hhLoadBase(); } catch {}
  let saved = {}; try { saved = JSON.parse(localStorage.getItem('ia_gdstats') || '{}'); } catch {}
  const staff = (HHS.staff || []).filter(s => s.kind !== 'contratista').sort((a, b) => a.name.localeCompare(b.name, 'es'));
  const projects = typeof TK !== 'undefined' ? TK.projects : [];
  box.innerHTML = `<div class="card"><div class="row between" style="flex-wrap:wrap;gap:8px"><h2 style="margin:0">📟 Respuesta de guardia</h2>
      <div class="row" style="gap:6px;flex-wrap:wrap"><select data-f="per" style="width:auto"><option value="30">Últimos 30 días</option><option value="90">Últimos 3 meses</option><option value="180">Últimos 6 meses</option><option value="365">Últimos 12 meses</option></select>
        ${opts.project ? '' : `<select data-f="project" style="width:auto"><option value="">Todos los proyectos</option>${projects.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select>`}
        <select data-f="tec" style="width:auto"><option value="">Todos los técnicos</option>${staff.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}</select>
        <select data-f="node" style="width:auto"><option value="">Todos los nodos</option><option value="2">Nodo 2</option><option value="3">Nodo 3</option><option value="4">Nodo 4</option></select>
        <button class="btn sec small" data-x="1">⬇ Excel</button></div></div><div data-b="1" style="margin-top:12px" class="muted">Cargando…</div></div>`;
  const sel = k => box.querySelector(`[data-f="${k}"]`);
  sel('per').value = saved.per || '30'; if (sel('project') && saved.project) sel('project').value = saved.project;
  let rows = [];
  const draw = async () => {
    const f = { per: sel('per').value, project: opts.project || sel('project')?.value || '', tec: sel('tec').value, node: sel('node').value };
    try { localStorage.setItem('ia_gdstats', JSON.stringify({ per: f.per, project: opts.project ? saved.project : f.project })); } catch {}
    const b = box.querySelector('[data-b]'); b.innerHTML = '<span class="muted">Cargando…</span>';
    try { const { tks, ev } = await gdStatsData(f); await gdCfgLoad(tks.map(t => t.project_id)); rows = gdCalc(tks, ev, f); b.innerHTML = gdStatsHtml(rows); }
    catch (e){ b.innerHTML = `<span class="muted">${esc(/column|ticket_events|does not exist/i.test(errText(e)) ? 'Falta correr el SQL 52 en Supabase.' : errText(e))}</span>`; }
  };
  box.querySelectorAll('[data-f]').forEach(s => s.onchange = draw);
  box.querySelector('[data-x]').onclick = () => gdStatsExcel(rows);
  await draw();
}
function gdStatsHtml(rows){
  if (!rows.length) return '<p class="muted">No hay tickets en el período.</p>';
  const n = rows.length, notif = rows.filter(r => r.notif), confd = rows.filter(r => r.conf != null);
  const kpi = (lbl, val, sub, col) => `<div><span>${esc(lbl)}</span><b style="color:${col || 'inherit'}">${val}</b><small>${sub || ''}</small></div>`;
  const slaR = rows.filter(r => r.sla != null), slaIn = slaR.filter(r => r.sla).length, pSla = gdPct(slaIn, slaR.length);
  const pConf = gdPct(confd.filter(r => r.confOk).length, confd.length), pAll = gdPct(rows.filter(r => r.all).length, rows.filter(r => r.t.normalized_at).length);
  const etaR = rows.filter(r => r.etaDiff != null), pEta = gdPct(etaR.filter(r => r.etaDiff <= 10).length, etaR.length);
  const bar = (lbl, a, b, extra) => { const p = gdPct(a, b); return `<div class="gd-hb"><span>${esc(lbl)}</span><span class="tr"><i style="width:${p ?? 0}%;background:${gdSem(p)}"></i><i style="width:${p == null ? 0 : 100 - p}%;background:#FCA5A5"></i></span><b style="text-align:right">${p == null ? '—' : p + '%'}</b></div>${extra || ''}`; };
  const grp = (key, lab) => { const m = new Map(); slaR.forEach(r => { const k = key(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); });
    return [...m.entries()].sort((a, b) => String(a[0]).localeCompare(String(b[0]))).map(([k, l]) => bar(lab(k) + ` (${l.length})`, l.filter(r => r.sla).length, l.length)).join(''); };
  // ranking por técnico: 40 % dentro de SLA · 40 % respuesta (confirmó a tiempo y llegó cuando dijo) · 20 % informó todos los pasos
  const T = new Map(); rows.forEach(r => (r.t.staff_ids || []).forEach(id => { if (!T.has(id)) T.set(id, []); T.get(id).push(r); }));
  const rk = [...T.entries()].map(([id, l]) => { const s = l.filter(r => r.sla != null), c = l.filter(r => r.confOk != null), e = l.filter(r => r.etaDiff != null), d = l.filter(r => r.t.normalized_at);
    const pS = gdPct(s.filter(r => r.sla).length, s.length), pC = gdPct(c.filter(r => r.confOk).length + e.filter(r => r.etaDiff <= 10).length, c.length + e.length), pA = gdPct(d.filter(r => r.all).length, d.length);
    const sc = [[pS, .4], [pC, .4], [pA, .2]].filter(x => x[0] != null), w = sc.reduce((a, x) => a + x[1], 0);
    return { name: (HHS.staff || []).find(s => s.id === id)?.name || '—', n: l.length, pS, pC, pA, score: w ? Math.round(sc.reduce((a, x) => a + x[0] * x[1], 0) / w) : null, resp: gdAvg(l.map(r => r.resp)) }; })
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
  const cantL = rows.flatMap(r => r.cant.map(e => ({ r, e })));
  return `<div class="gd-kpi">
      ${kpi('Tickets', n, `${notif.length} avisados a guardia`)}
      ${kpi('Confirmó a tiempo', pConf == null ? '—' : pConf + '%', confd.length ? `prom. ${gdDur(gdAvg(confd.map(r => r.conf)))} · peor ${gdDur(gdMax(confd.map(r => r.conf)))}` : 'sin datos', gdSem(pConf))}
      ${kpi('Respuesta (aviso → llegué)', gdDur(gdAvg(rows.map(r => r.resp))), 'peor ' + gdDur(gdMax(rows.map(r => r.resp))))}
      ${kpi('Resolución (aviso → resuelto)', gdDur(gdAvg(rows.map(r => r.resol))), 'peor ' + gdDur(gdMax(rows.map(r => r.resol))))}
      ${kpi('Dentro del SLA', pSla == null ? '—' : pSla + '%', slaR.length ? `${slaIn} de ${slaR.length}` : '', gdSem(pSla))}
      ${kpi('Llegó cuando dijo', pEta == null ? '—' : pEta + '%', etaR.length ? `desvío prom. ${gdAvg(etaR.map(r => r.etaDiff)) > 0 ? '+' : ''}${Math.round(gdAvg(etaR.map(r => r.etaDiff)))} min` : 'sin datos', gdSem(pEta, 85, 65))}
      ${kpi('Informó todos los pasos', pAll == null ? '—' : pAll + '%', 'de los resueltos', gdSem(pAll))}</div>
    <div class="grid2" style="margin-top:14px">
      <div><h3 style="margin:0 0 6px">Cumplimiento de SLA</h3>${grp(r => r.crit ? 'Sin servicio' : 'En servicio', k => k)}${grp(r => r.node || 0, k => k ? 'Nodo ' + k : 'Sin nodo')}</div>
      <div><h3 style="margin:0 0 6px">Confirmación por canal</h3>
        <div class="gd-hb"><span>📲 WhatsApp (enlace)</span><span></span><b>${gdDur(gdAvg(rows.map(r => r.confWa)))}</b></div>
        <div class="gd-hb"><span>📱 App</span><span></span><b>${gdDur(gdAvg(rows.map(r => r.confApp)))}</b></div>
        <h3 style="margin:12px 0 6px">¿Informó?</h3>
        <div class="sm">Sin "Visto": <b>${rows.filter(r => r.notif && !r.t.ack_at).length}</b> · sin "Llegué": <b>${rows.filter(r => r.t.normalized_at && !r.t.arrived_at).length}</b> · cerrados sin informe de cierre: <b>${rows.filter(r => r.closedNoRes).length}</b></div>
        <h3 style="margin:12px 0 6px">Escalamientos</h3>
        <div class="sm">2.º guardia: <b>${rows.filter(r => r.esc === 1).length}</b> · supervisor: <b>${rows.filter(r => r.esc === 2).length}</b> · responsable: <b>${rows.filter(r => r.esc === 3).length}</b> · "No puedo": <b>${cantL.length}</b></div>
        ${cantL.length ? `<div class="sm muted" style="margin-top:4px">${cantL.slice(-6).map(x => `#${esc(x.r.t.ext_no)}: ${esc(x.e.reason || '')} (${esc(x.e.by_name || '')})`).join('<br>')}</div>` : ''}
        <h3 style="margin:12px 0 6px">Avisos en horario de silencio</h3>
        <div class="sm">En espera hasta la mañana: <b>${rows.filter(r => r.held).length}</b> · inmediatos: <b>${notif.length - rows.filter(r => r.held).length}</b></div></div></div>
    <h3 style="margin:16px 0 6px">Ranking por técnico</h3><p class="sm muted" style="margin:0 0 6px">40 % dentro de SLA · 40 % respuesta (confirmó a tiempo y llegó cuando dijo) · 20 % informó todos los pasos — mismos pesos que el ranking de contratistas.</p>
    <div class="tblwrap"><table class="tbl"><thead><tr><th>Técnico</th><th class="num">Tickets</th><th class="num">SLA</th><th class="num">Respuesta</th><th class="num">Informó</th><th class="num">Resp. prom.</th><th class="num">Puntaje</th></tr></thead><tbody>
      ${rk.map(x => `<tr><td><b>${esc(x.name)}</b></td><td class="num">${x.n}</td>${[x.pS, x.pC, x.pA].map(p => `<td class="num" style="color:${gdSem(p)};font-weight:700">${p == null ? '—' : p + '%'}</td>`).join('')}<td class="num">${gdDur(x.resp)}</td><td class="num"><span class="pill" style="background:${gdSem(x.score)};color:#fff">${x.score ?? '—'}</span></td></tr>`).join('') || '<tr><td colspan="7" class="muted">Sin técnicos asignados en el período.</td></tr>'}</tbody></table></div>`;
}
async function gdStatsExcel(rows){
  if (!rows.length) return toast('No hay datos para exportar');
  try { await needLib('xlsx'); } catch (e){ return toast(errText(e)); }
  const dt = iso => iso ? fmtDT(iso) : '', mn = v => v == null ? '' : Math.round(v);
  const pj = id => (typeof tkPName === 'function' ? tkPName(id) : '') || '';
  const a = rows.map(r => ({ Ticket: r.t.ext_no, Proyecto: pj(r.t.project_id), Sitio: r.t.site_name, Nodo: r.node || '', Servicio: r.crit ? 'Sin servicio' : 'En servicio', Técnico: r.tec,
    Reportado: dt(r.t.reported_at), 'Aviso a guardia': dt(r.t.notified_at), Visto: dt(r.t.ack_at), 'Canal visto': r.t.ack_ch === 'wa' ? 'WhatsApp' : r.t.ack_ch === 'app' ? 'App' : '',
    'En viaje': dt(r.t.travel_at), 'Llegada estimada': dt(r.t.eta_at), Llegó: dt(r.t.arrived_at), 'Distancia al sitio (m)': r.t.arrive_dist_m ?? '', Trabajando: dt(r.t.work_at), Resuelto: dt(r.t.normalized_at),
    'Confirmación (min)': mn(r.conf), 'Respuesta (min)': mn(r.resp), 'Resolución (min)': mn(r.resol), 'Llegada vs estimada (min)': mn(r.etaDiff),
    'Dentro del SLA': r.sla == null ? '' : r.sla ? 'Sí' : 'No', 'TTR (h)': r.t.ttr_h ?? '', 'Escalado a': ['', '2.º guardia', 'Supervisor', 'Responsable'][r.esc], 'No puedo': r.cant.map(e => e.reason).join(' | '), 'Todos los pasos': r.all ? 'Sí' : 'No' }));
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(a), 'Guardia');
  XLSX.writeFile(wb, `Guardia_${todayStr()}.xlsx`);
}
function gdStatsModal(){ const m = modal('<div id="gd-sm"></div><div class="row" style="justify-content:flex-end"><button class="btn sec" id="gd-smx">Cerrar</button></div>', { wide: true }); $('#gd-smx').onclick = m.close; gdStatsInto($('#gd-sm'), { project: typeof CUR_PROJ !== 'undefined' ? CUR_PROJ : null }).catch(() => {}); }
