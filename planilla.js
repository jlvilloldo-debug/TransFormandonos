/* =========================================================
   📐 PLANILLA DE EMPALME (Herramientas, y desde un cable de la troncal) · v5.39
   La app "Generador de planillas de empalme" corre tal cual (planilla.html), en una ventana AISLADA:
   sandbox sin allow-same-origin → no puede leer la sesión, el almacenamiento ni los datos de InspectApp.
   Se comunica solo por mensajes: InspectApp le pasa la habilitación y los datos del tramo, y le pide los
   archivos que el usuario ya generó para cargar la atenuación a la Red y los puntos a intervenir al mapa.
   Los .sor se procesan en el equipo del usuario: no se suben a ningún servidor.
   ========================================================= */
const PE = { ctx: null, hecho: null, wait: {}, frame: null, bound: false };
const peTx = (s, n = 120) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').trim().slice(0, n);
function viewPlanilla(v, netId){
  const ctx = window.PE_CTX && (!netId || String(window.PE_CTX.net.id) === String(netId)) ? window.PE_CTX : null;
  PE.ctx = ctx; PE.hecho = null; PE.wait = {};
  v.innerHTML = `<div class="card" style="display:grid;gap:8px"><div class="row between" style="gap:8px;flex-wrap:wrap"><div><h2 style="margin:0">📐 Planilla de empalme</h2>
      <p class="muted sm" style="margin:4px 0 0">Planilla final y planilla de reparaciones desde los .sor del OTDR. Los archivos se procesan en este equipo: no se suben a ningún servidor.</p></div>
      ${ctx ? `<a class="btn sec small" href="#/red/${esc(ctx.net.id)}">← Volver a la Red</a>` : '<a class="btn sec small" href="#/tools">← Herramientas</a>'}</div>
    ${ctx ? `<div class="row" style="gap:6px;flex-wrap:wrap"><span class="pill">🌐 ${esc(ctx.net.name)}</span><span class="pill">${esc(ctx.A.name)} → ${esc(ctx.B.name)}</span><span class="pill">${ctx.len ? (ctx.len / 1000).toFixed(3).replace('.', ',') + ' km por el mapa' : 'sin recorrido en el mapa'}</span><span class="pill">${ctx.fibers} pelos</span></div>
      <p class="muted sm" style="margin:0">Los datos del tramo y las botellas de la Red ya quedaron cargados en el paso 1 (las progresivas de las botellas son las del mapa, no las ópticas).</p>`
      : '<p class="muted sm" style="margin:0">Para cargar los resultados a la Red (atenuación en las botellas y puntos a intervenir en el mapa), abrí la planilla desde un cable de la troncal: tocá el cable → "📐 Planilla de empalme".</p>'}
    <div id="pe-act" class="row" style="gap:6px;flex-wrap:wrap"></div></div>
    <iframe id="pe-f" src="planilla.html?v=${encodeURIComponent(typeof APP_VERSION !== 'undefined' ? APP_VERSION : '')}" title="Generador de planillas de empalme" sandbox="allow-scripts allow-downloads" referrerpolicy="no-referrer"
      style="width:100%;height:calc(100vh - 230px);min-height:640px;border:1px solid var(--line);border-radius:12px;background:#fff"></iframe>
    ${online() ? '' : '<p class="muted sm">Sin señal: la planilla necesita conexión para abrirse la primera vez.</p>'}`;
  PE.frame = $('#pe-f');
  if (!PE.bound){ PE.bound = true; window.addEventListener('message', peMsg); }
}
function pePost(m){ try { PE.frame?.contentWindow?.postMessage(m, '*'); } catch {} }   // la ventana aislada no tiene origen propio ("null")
function peMsg(ev){
  if (!PE.frame || ev.source !== PE.frame.contentWindow || ev.origin !== 'null') return;
  const d = ev.data; if (!d || typeof d !== 'object') return;
  if (d.t === 'hola'){
    const c = PE.ctx, pre = c ? { tramo: `${c.A.name} / ${c.B.name}`, nodoA: c.A.name, nodoB: c.B.name, cable: `${c.fibers}FO`, pelos: c.fibers, porTubo: c.per_buffer, infra: c.infra, botellas: c.botellas } : {};
    pePost({ t: 'init', lic: { ok: canWrite(), n: org?.name || 'InspectApp' }, pre });
  }
  if (d.t === 'hecho'){ PE.hecho = { final: !!d.final, rep: !!d.rep, tramo: peTx(d.tramo), longitud: Math.max(0, Math.min(1e7, +d.longitud || 0)), empalmes: Math.max(0, Math.min(999, +d.empalmes || 0)) }; peActions(); }
  if (d.t === 'file' && (d.what === 'final' || d.what === 'rep') && PE.wait[d.what]){ const w = PE.wait[d.what]; delete PE.wait[d.what];
    if (d.error || !(d.buf instanceof ArrayBuffer) || d.buf.byteLength > 40 * 1024 * 1024) w.reject(new Error(peTx(d.error) || 'No llegó el archivo.'));
    else w.resolve(new File([d.buf], peTx(d.name, 150).replace(/[^\w.\- ]+/g, '_') || 'planilla.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); }
}
const peGet = what => new Promise((resolve, reject) => { PE.wait[what] = { resolve, reject }; pePost({ t: 'get', what }); setTimeout(() => { if (PE.wait[what]){ delete PE.wait[what]; reject(new Error('La planilla no respondió.')); } }, 30000); });
function peActions(){
  const box = $('#pe-act'); if (!box) return; const h = PE.hecho, c = PE.ctx;
  if (!h){ box.innerHTML = ''; return; }
  box.innerHTML = `<span class="sm"><b>Lista:</b> ${esc(h.tramo || 'tramo')} · ${h.empalmes} empalmes · ${(h.longitud / 1000).toFixed(3).replace('.', ',')} km ópticos</span>
    ${c && h.final ? '<button class="btn small" id="pe-red">🌐 Cargar la atenuación a la Red</button>' : ''}${c && h.rep ? '<button class="btn small" id="pe-pts">⚠ Puntos a intervenir al mapa</button>' : ''}
    ${!c ? '<span class="muted sm">Abrí la planilla desde un cable de la troncal para cargar los resultados a la Red.</span>' : ''}`;
  $('#pe-red')?.addEventListener('click', async () => { try { const f = await peGet('final'); await peEnRed(c.net.id, () => rdUploadFiles([f])); } catch (e){ toast(errText(e)); } });
  $('#pe-pts')?.addEventListener('click', async () => { try { const f = await peGet('rep'); const P = await peLeerPuntos(f); await peEnRed(c.net.id, () => pePuntos(P, c)); } catch (e){ toast(errText(e)); } });
}
async function peEnRed(net, fn){
  location.hash = '#/red/' + net;
  for (let i = 0; i < 100; i++){ await new Promise(r => setTimeout(r, 200)); if (typeof RD !== 'undefined' && RD.net && String(RD.net.id) === String(net) && RD.map) return fn(); }
  toast('No se pudo abrir la Red.');
}
// hoja DATOS de la planilla de reparaciones: una fila por pelo y punto a intervenir
async function peLeerPuntos(file){
  await needLib('xlsx'); const wb = XLSX.read(await file.arrayBuffer()), ws = wb.Sheets['DATOS']; if (!ws) throw new Error('La planilla de reparaciones no tiene la hoja DATOS.');
  const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: true }); let L = 0, hi = -1;
  aoa.forEach((r, i) => { const k = r.indexOf('longitud_m'); if (k >= 0) L = +r[k + 1] || L; if (r[0] === 'punto' && r[1] === 'prog_a') hi = i; });
  if (hi < 0 || !(L > 0)) throw new Error('No encuentro los datos de los puntos en la planilla de reparaciones.');
  const by = new Map();
  for (const r of aoa.slice(hi + 1)){ const n = parseInt(r[0]), pa = +r[1], pb = +r[2]; if (!(n > 0) || !Number.isFinite(pa)) continue;
    if (!by.has(n)) by.set(n, { n, pa, pb, pri: '', diag: peTx(r[11], 300), fuera: [], lim: [] }); const P = by.get(n), est = String(r[8] || '').toUpperCase(), pri = String(r[9] || '').toUpperCase();
    if (/CR[IÍ]T/.test(pri) || (/ALTA/.test(pri) && !/CR[IÍ]T/.test(P.pri)) || !P.pri) P.pri = pri;
    if (/FUERA/.test(est)) P.fuera.push(+r[3]); else if (/L[IÍ]MITE/.test(est)) P.lim.push(+r[3]); }
  return { L, pts: [...by.values()].sort((a, b) => a.pa - b.pa) };
}
function pePuntos(P, c){
  const A = rdEl(c.A.id), B = rdEl(c.B.id), rt = A && B ? rdRoute(A, B) : null;
  if (!rt) return toast('No encuentro el recorrido entre los dos nodos en el mapa: revisá que los cables estén unidos.');
  const k = rt.len / P.L, pri = p => /CR[IÍ]T/.test(p) ? 'crit' : /ALTA/.test(p) ? 'alto' : 'normal';
  const rows = P.pts.map(p => ({ ...p, ll: pointAt(rt.path, rt.cum, Math.min(rt.len, p.pa * k)) }));
  const m = modal(`<h2>⚠ Puntos a intervenir · ${esc(c.A.name)} → ${esc(c.B.name)}</h2>
    <p class="muted sm">Se ubican sobre el recorrido del mapa en proporción a la progresiva óptica (${(P.L / 1000).toFixed(3).replace('.', ',')} km ópticos ↔ ${(rt.len / 1000).toFixed(3).replace('.', ',')} km en el mapa). La posición es aproximada: el técnico la confirma en campo.</p>
    <div class="rm-list" style="max-height:50vh;overflow:auto;display:grid;gap:5px">${rows.map((p, i) => `<label class="rd-item" style="grid-template-columns:auto 1fr;align-items:start;gap:8px;font-weight:400"><input type="checkbox" data-i="${i}" style="width:auto;margin:3px 0 0" ${p.fuera.length ? 'checked' : ''}>
      <span><b>Punto ${p.n} · ${Math.round(p.pa).toLocaleString('es-AR')} m desde ${esc(c.A.name)}</b> · ${esc(p.pri || 'sin prioridad')}<br><span class="muted sm">${p.fuera.length ? 'Fuera: pelos ' + esc(p.fuera.join(', ')) : 'Sin pelos fuera'}${p.lim.length ? ' · al límite: ' + esc(p.lim.slice(0, 12).join(', ')) : ''}${p.diag ? ' · ' + esc(p.diag) : ''}</span></span></label>`).join('')}</div>
    <div class="row" style="justify-content:flex-end;gap:6px;margin-top:10px"><button class="btn sec" id="pp-x">Cancelar</button><button class="btn" id="pp-ok">Marcar en el mapa</button></div>`, { wide: true });
  $('#pp-x').onclick = m.close;
  $('#pp-ok').onclick = async () => { const sel = [...m.el.querySelectorAll('[data-i]:checked')].map(x => rows[+x.dataset.i]); if (!sel.length) return toast('Elegí al menos un punto.'); m.close();
    let n0 = RD.els.filter(e => e.props?.sub === 'prob').length, ok = 0;
    for (const p of sel){ const code = 'PRB-' + String(++n0).padStart(3, '0');
      const t = `Planilla de reparaciones ${c.A.name} / ${c.B.name} · punto ${p.n}: progresiva ${Math.round(p.pa)} m desde ${c.A.name} (${Math.round(p.pb)} m desde ${c.B.name}).${p.fuera.length ? ' Pelos fuera de tolerancia: ' + p.fuera.join(', ') + '.' : ''}${p.diag ? ' ' + p.diag : ''}`.slice(0, 300);
      const row = await rdApply('el', null, 'add', { kind: 'otro', code, name: `Punto ${p.n} · ${c.A.name} / ${c.B.name}`.slice(0, 160), lng: +p.ll[0].toFixed(6), lat: +p.ll[1].toFixed(6), pos: 'estimada', props: { sub: 'prob', prob: { t, pri: pri(p.pri), st: 'abierto', at: new Date().toISOString() } } }, `Punto a intervenir ${p.n} de la planilla de reparaciones ${c.A.name} / ${c.B.name}`);
      if (row) ok++; }
    toast(`${ok} punto${ok === 1 ? '' : 's'} marcado${ok === 1 ? '' : 's'} en el mapa como ⚠ Problema.`); };
}
// desde la Red (cable de la troncal): elegir los nodos del tramo y abrir la planilla con los datos cargados
function peDesdeRed(c){
  const nodos = RD.els.filter(e => e.kind === 'nodo' && e.lat != null).sort((a, b) => (a.name || a.code || '').localeCompare(b.name || b.code || '', 'es', { numeric: true }));
  if (nodos.length < 2) return toast('Hacen falta al menos dos nodos en la Red.');
  const a0 = c.a_id && rdEl(c.a_id)?.kind === 'nodo' ? c.a_id : nodos[0].id, b0 = c.b_id && rdEl(c.b_id)?.kind === 'nodo' ? c.b_id : nodos[1].id;
  const m = modal(`<h2>📐 Planilla de empalme</h2><p class="muted sm">Elegí las dos puntas del tramo medido (donde están los ODF: por ejemplo los cortes de tramo cada ~100 km). La planilla queda cargada con los nombres, los pelos y las botellas del recorrido.</p>
    <div class="grid2"><div><label>Nodo A (origen de la medición)</label><select id="pd-a">${nodos.map(n => `<option value="${esc(n.id)}" ${n.id === a0 ? 'selected' : ''}>${esc(n.name || n.code)}</option>`).join('')}</select></div>
    <div><label>Nodo B (destino)</label><select id="pd-b">${nodos.map(n => `<option value="${esc(n.id)}" ${n.id === b0 ? 'selected' : ''}>${esc(n.name || n.code)}</option>`).join('')}</select></div></div>
    <p class="sm" id="pd-i"></p><div class="row" style="justify-content:flex-end;gap:6px"><button class="btn sec" id="pd-x">Cancelar</button><button class="btn" id="pd-ok">Abrir la planilla</button></div>`);
  const info = () => { const A = rdEl($('#pd-a').value), B = rdEl($('#pd-b').value), rt = A && B && A !== B ? rdRoute(A, B) : null;
    $('#pd-i').innerHTML = rt ? `Recorrido en el mapa: <b>${(rt.len / 1000).toFixed(3).replace('.', ',')} km</b> · ${RD.els.filter(e => e.kind === 'botella' && e.lat != null && projectOn(rt.path, rt.cum, rdLL(e)).off < 60).length} botellas` : '<span style="color:var(--amber)">No encuentro el recorrido por los cables entre esos nodos: la planilla se abre igual, sin las botellas.</span>'; return rt; };
  $('#pd-a').onchange = info; $('#pd-b').onchange = info; info(); $('#pd-x').onclick = m.close;
  $('#pd-ok').onclick = () => { const A = rdEl($('#pd-a').value), B = rdEl($('#pd-b').value); if (!A || !B || A === B) return toast('Elegí dos nodos distintos.'); const rt = info();
    const on = rt ? RD.els.filter(e => (e.kind === 'botella' || e.kind === 'reserva') && e.lat != null).map(e => ({ e, p: projectOn(rt.path, rt.cum, rdLL(e)) })).filter(x => x.p.off < 60).sort((x, y) => x.p.chain - y.p.chain) : [];
    window.PE_CTX = { net: { id: RD.net.id, name: RD.net.name }, A: { id: A.id, name: peTx(A.name || A.code, 80) }, B: { id: B.id, name: peTx(B.name || B.code, 80) }, len: rt ? rt.len : 0, fibers: c.fibers, per_buffer: c.per_buffer,
      infra: on.map(x => `${x.e.kind === 'botella' ? 'botella' : 'reserva'}, ${Math.round(x.p.chain)}, ${peTx(x.e.code || x.e.name || '', 40).replace(/,/g, ' ')}`).join('\n'),
      botellas: on.filter(x => x.e.kind === 'botella').map(x => `${Math.round(x.p.chain)}, paso, ${peTx(x.e.code || '', 40).replace(/,/g, ' ')}`).join('\n') };
    m.close(); location.hash = '#/planilla/' + RD.net.id; };
}
