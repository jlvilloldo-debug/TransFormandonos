/* =====================================================================
   🗑 PAPELERA DE INSPECCIONES · v5.33
   Lo borrado va a la papelera 30 días: se puede recuperar con fotos y todo.
   Supervisor / coordinador / PM / administrador ven y recuperan todo lo de la empresa;
   cada técnico ve lo que borró él. Vacían (borrado definitivo) el administrador, el supervisor y el PM (v5.41).
   Todo pasa por funciones del servidor (51_papelera_y_reabrir.sql).
   ===================================================================== */
const TR_DAYS = 30;
const trCanPurge = () => !!me && ['admin', 'supervisor', 'pm'].includes(me.role) && canWrite();   // el servidor valida lo mismo (54_papelera_pm_supervisor.sql)
const trLeft = t => Math.max(0, TR_DAYS - Math.floor((Date.now() - Date.parse(t.deleted_at)) / 864e5));

async function trPurge(rows){
  // borrado definitivo: primero la fila (el servidor devuelve las rutas), después las fotos
  let n = 0;
  for (const t of rows){
    const { data, error } = await sb.rpc('insp_trash_purge', { p_trash: t.id });
    if (error){ toast(errText(error)); break; }
    const paths = (data || []).filter(p => typeof p === 'string' && p.startsWith(me.org_id + '/'));
    for (let i = 0; i < paths.length; i += 100) await sb.storage.from('fotos').remove(paths.slice(i, i + 100)).catch(() => {});
    n++;
  }
  return n;
}

async function viewTrash(v){
  if (!needOnline()) { v.innerHTML = '<div class="card">La papelera necesita conexión.</div>'; return; }
  v.innerHTML = '<div class="card muted">Cargando la papelera…</div>';
  const { data, error } = await sb.from('insp_trash').select('id,insp_id,site_name,template_name,status,started_at,inspector_name,deleted_by_name,deleted_at,reason').order('deleted_at', { ascending: false }).limit(500);
  if (error){
    v.innerHTML = `<div class="card"><h2>🗑 Papelera</h2><p>${/insp_trash|relation|does not exist|schema cache/i.test(error.message || '') ? 'Falta habilitar la papelera en el servidor: cargá <b>51_papelera_y_reabrir.sql</b> en Supabase.' : esc(errText(error))}</p><a class="btn sec" href="#/insp">← Volver</a></div>`;
    return;
  }
  let rows = data || [];
  // vencidas (más de 30 días): el administrador las vacía al entrar
  const old = rows.filter(t => trLeft(t) === 0);
  if (old.length && trCanPurge()){ const n = await trPurge(old); if (n) rows = rows.filter(t => !old.slice(0, n).includes(t)); }
  v.innerHTML = `<div class="card"><div class="row between"><h2 style="margin:0">🗑 Papelera</h2><a class="btn sec" href="#/insp">← Inspecciones</a></div>
    <p class="muted sm" style="margin:6px 0 0">Lo borrado queda acá <b>${TR_DAYS} días</b> con sus fotos y se puede recuperar. Después se borra solo.${isManager() ? '' : ' Ves solo lo que borraste vos: para recuperar, pedíselo a tu supervisor.'}</p></div>
    <div class="card">${rows.length ? `<div class="tblwrap"><table class="tbl"><thead><tr><th>Sitio</th><th class="hide-sm">Plantilla</th><th>Fecha</th><th class="hide-sm">Técnico</th><th>Borrada</th><th>Quedan</th><th></th></tr></thead><tbody>
      ${rows.map(t => `<tr><td><b>${esc(t.site_name || '—')}</b><div class="muted sm">${t.status === 'completada' ? 'Completada' : 'Borrador'}</div></td><td class="hide-sm">${esc(t.template_name || '')}</td><td>${fmtDate(t.started_at)}</td>
        <td class="hide-sm">${esc(t.inspector_name || '')}</td><td class="sm">${esc(fmtDT(t.deleted_at))}<div class="muted">${esc(t.deleted_by_name || '')}</div>${t.reason ? `<div class="muted">${esc(t.reason)}</div>` : ''}</td>
        <td>${trLeft(t)} días</td><td style="white-space:nowrap">${isManager() ? `<button class="btn small" data-trr="${esc(t.id)}">↩ Recuperar</button>` : ''}${trCanPurge() ? ` <button class="iconbtn" data-trx="${esc(t.id)}" title="Borrar definitivamente" aria-label="Borrar definitivamente">✖</button>` : ''}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="muted">La papelera está vacía.</p>'}</div>`;
  v.querySelectorAll('[data-trr]').forEach(b => b.onclick = async () => {
    b.disabled = true; b.textContent = 'Recuperando…';
    const { data: id, error: e } = await sb.rpc('insp_trash_restore', { p_trash: b.dataset.trr });
    if (e){ b.disabled = false; b.textContent = '↩ Recuperar'; return toast(errText(e)); }
    toast('Inspección recuperada con sus fotos.'); location.hash = '#/informe/' + id;
  });
  v.querySelectorAll('[data-trx]').forEach(b => b.onclick = async () => {
    const t = rows.find(x => x.id === b.dataset.trx); if (!t) return;
    const ok = prompt(`Se borra DEFINITIVAMENTE "${t.site_name}" del ${fmtDate(t.started_at)} con sus fotos. No se puede recuperar.\n\nEscribí BORRAR para confirmar.`);
    if ((ok || '').trim().toUpperCase() !== 'BORRAR') return;
    if (await trPurge([t])){ toast('Borrada definitivamente.'); viewTrash(v); }
  });
}
