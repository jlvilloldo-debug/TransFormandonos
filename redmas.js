/* =========================================================
   🌐 RED DE FIBRA · herramientas de campo y administración · v5.37
   Se carga junto con red.js (y usa el gabinete de gabinete.js cuando hace falta).
   · Potencia esperada en cada caja / AP: OLT (puerto PON y su TX) → ODF → recorrido real por los cables →
     fusiones → splitter de derivación en la botella → splitters de la caja.
   · Troncal (R3): seguir un pelo de punta a punta usando los empalmes de cada botella (derivaciones,
     cortes y atenuación de la planilla) y los ODF / cordones / equipos del gabinete de cada nodo.
   · ¿Qué afecta un corte?, factibilidad (salidas libres cerca), mediciones de potencia en campo.
   · Mapa: buscar, ir a una coordenada, medir distancia y área, mi ubicación, capas, navegar, QR.
   · Sin señal: los cambios quedan guardados en el teléfono y se envían solos al volver la conexión.
   · Administración: estado de la red, cómputo de materiales, Excel ampliado y KMZ.
   Todo se guarda en los mismos datos de la red (net_apply): no hace falta cambiar la base.
   Todo texto que viene guardado se muestra escapado (esc) y los números se validan antes de usarlos.
   ========================================================= */
const RM = { q: [], busy: false, meas: null, ovl: null, gps: null, gpsW: null, hide: null, pick: null, last: null, follow: false };
// pérdidas típicas (peor caso). Se pueden ajustar por OLT (props.olt.km).
const RM_L = { km: 0.35, km1550: 0.22, fus: 0.1, con: 0.3, odfCon: 0.5, warn: -25, bad: -27, over: -8 };
const RM_SPL = { '1x2': 3.7, '1x4': 7.3, '1x8': 10.5, '1x16': 13.7, '1x32': 17.1, '1x64': 20.5 };
// splitters desbalanceados: [pérdida de la rama chica, pérdida de la rama grande]
const RM_UNB = { '5/95': [14.2, 0.5], '10/90': [10.8, 0.7], '20/80': [7.6, 1.2], '30/70': [5.8, 1.8], '40/60': [4.6, 2.5] };
const RM_APT = { ap: 'AP', ont: 'Cliente / ONT', cctv: 'Cámara de seguridad', eq: 'Otro equipo' };
const RM_CT = { nap: 'NAP / CDO', mdu: 'Terminal MDU (edificio)', dist: 'Caja de distribución' };
const RM_SUB = { prob: 'Problema', cam: 'Cámara / registro', cruce: 'Cruce de calle / río', otro: 'Otro' };
const RM_PRI = { crit: ['Crítico', 24, '#B91C1C'], alto: ['Alto', 72, '#C2410C'], normal: ['Normal', 120, '#B45309'] };
const RM_OWN = { propio: 'Propio', ajeno: 'De terceros (apoyo)', epe: 'Empresa de energía', tel: 'Telefónica / otro operador' };

/* ---------- utilidades ---------- */
const rmN = (v, d = null) => { if (v == null || String(v).trim() === '') return d; const x = Number(String(v).trim().replace('−', '-').replace(',', '.')); return Number.isFinite(x) ? x : d; };
const rmF = (x, n = 1) => (x < 0 ? '−' : '') + Math.abs(x).toFixed(n).replace('.', ',');
const rmT = (s, n = 120) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const rmSub = e => e?.kind === 'otro' ? (RM_SUB[e.props?.sub] ? e.props.sub : 'otro') : null;
const rmApT = e => RM_APT[e?.props?.t] ? e.props.t : 'ap';
function rmKindTxt(e){
  if (!e) return '';
  if (e.kind === 'otro') return RM_SUB[rmSub(e)] || 'Otro';
  if (e.kind === 'ap') return RM_APT[rmApT(e)];
  if (e.kind === 'caja' && RM_CT[e.props?.ct]) return RM_CT[e.props.ct];
  return RD_KIND[e.kind] || e.kind;
}
const rmT1 = () => RD.net?.kind === 'troncal';
const rmSem = v => v == null ? '' : v > RM_L.over ? 'bad' : v >= RM_L.warn ? 'ok' : v >= RM_L.bad ? 'warn' : 'bad';
const rmSemTxt = v => v == null ? '' : v > RM_L.over ? 'Demasiada potencia (saturación): poné un atenuador' : v >= RM_L.warn ? 'Bien' : v >= RM_L.bad ? 'Justo: revisá conectores y empalmes' : 'Bajo: el equipo puede no enganchar';
const rmGmaps = e => e && e.lat != null ? `https://www.google.com/maps/dir/?api=1&destination=${(+e.lat).toFixed(6)},${(+e.lng).toFixed(6)}` : '';
const rmCablesAt = n => RD.cbs.filter(c => c.a_id === n.id || c.b_id === n.id);
const rmOther = (c, n) => !n || !c ? null : c.a_id === n.id ? rdEl(c.b_id) : c.b_id === n.id ? rdEl(c.a_id) : null;
// nombre de cable como en UpperX: "ST <destino>" = cable que va en sentido a ese elemento
const rmST = (c, from) => { const o = from && rmOther(c, from); return o ? 'ST ' + rdName(o) : (c.name || 'cable'); };
function rmCss(){
  if (document.getElementById('rm-css')) return;
  const s = document.createElement('style'); s.id = 'rm-css';
  s.textContent = `
.rm-tools{display:inline-flex;border:1px solid var(--line);border-radius:10px;overflow:hidden;flex-wrap:wrap;background:var(--card)}
.rm-tools button{border:0;border-right:1px solid var(--line);background:transparent;padding:6px 9px;font:inherit;font-size:13px;cursor:pointer;color:inherit;white-space:nowrap}
.rm-tools button:last-child{border-right:0}.rm-tools button.on{background:#0B7A75;color:#fff;font-weight:600}
.rm-q{border-radius:10px;padding:7px 10px;font-size:13px;background:#E0F2FE;color:#075985;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.rm-card{border:1px solid var(--line);border-radius:12px;padding:10px;display:grid;gap:8px;background:var(--card)}
.rm-kpi{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:6px}
.rm-kpi > *{border:1px solid var(--line);border-radius:10px;padding:7px 8px;font-size:12px;color:var(--muted);background:var(--card);text-align:left;font-family:inherit;cursor:default}
.rm-kpi b{display:block;font-size:18px;color:var(--ink,#12222E)}.rm-kpi button{cursor:pointer}
.rm-bar{height:7px;border-radius:4px;background:#E5EAF0;overflow:hidden}.rm-bar i{display:block;height:100%;background:var(--green)}
.rm-bar i.warn{background:var(--amber)}.rm-bar i.bad{background:var(--red)}
.rm-sem{display:inline-block;border-radius:8px;padding:2px 8px;font-weight:700;font-variant-numeric:tabular-nums}
.rm-sem.n{background:#E0F2FE;color:#075985}.rm-sem.ok{background:var(--ok-bg);color:var(--green-d)}.rm-sem.warn{background:var(--amber-bg);color:var(--amber)}.rm-sem.bad{background:#FDE8E8;color:var(--red)}
.rm-tl{display:grid;gap:0;font-size:13px}.rm-tl > div{display:grid;grid-template-columns:18px minmax(0,1fr);gap:8px;position:relative;padding:0 0 9px}
.rm-tl > div::before{content:'';position:absolute;left:8px;top:14px;bottom:0;width:2px;background:var(--line)}.rm-tl > div:last-child::before{display:none}
.rm-tl i{width:14px;height:14px;border-radius:50%;margin-top:2px;background:#fff;border:3px solid #1D4ED8;box-sizing:border-box;z-index:1}
.rm-tl i.bot{border-radius:3px;border-color:#15803D}.rm-tl i.cut{border-color:var(--red);background:var(--red)}.rm-tl i.end{border-color:#0F2A4A;background:#0F2A4A}
.rm-tl i.der{border-color:#2563EB;background:#BFDBFE}.rm-tl i.cab{border:0;background:transparent}.rm-tl i.cab::after{content:'';display:block;width:2px;height:100%;margin:0 auto}
.rm-ports{display:grid;grid-template-columns:repeat(auto-fill,minmax(52px,1fr));gap:4px}
.rm-ports button{border:1px solid var(--line);background:var(--card);border-radius:7px;padding:4px 2px;font:inherit;font-size:11px;cursor:pointer;color:inherit;line-height:1.2;font-variant-numeric:tabular-nums}
.rm-ports button.u{background:#DCFCE7;border-color:#86EFAC}.rm-ports button.r{background:#DBEAFE;border-color:#93C5FD}.rm-ports button.sel{outline:2px solid #2563EB}
.rm-ports button small{display:block;color:var(--muted);font-size:9.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rm-list{display:grid;gap:5px;max-height:52vh;overflow:auto}
.rm-pin{background:#0B7A75;color:#fff;border-radius:50%;width:16px;height:16px;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4);box-sizing:border-box}
.rm-me{background:#2563EB;border-radius:50%;width:16px;height:16px;border:3px solid #fff;box-shadow:0 0 0 2px #2563EB55,0 1px 4px rgba(0,0,0,.4);box-sizing:border-box}
.rm-lbls{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:10px}.rm-lbl{border:1px dashed #999;border-radius:8px;padding:8px;text-align:center;background:#fff;break-inside:avoid;color:#000}
.rm-lbl svg{width:120px;height:120px}.rm-lbl b{display:block;font-size:13px}.rm-lbl small{font-size:11px;color:#444}
#rm-print{display:none}@media print{body.rm-printing > *:not(#rm-print){display:none!important}#rm-print{display:block!important}}
.rm-copy{white-space:pre-wrap;font-family:ui-monospace,monospace;font-size:12px;background:#F1F5F9;border-radius:8px;padding:8px;max-height:30vh;overflow:auto}`;
  document.head.appendChild(s);
}

/* =========================================================
   FTTH · de qué OLT y puerto PON cuelga cada elemento, y cuánta luz le llega
   ========================================================= */
const rmOltCfg = o => { const x = o?.props?.olt || {}; const slots = Math.min(32, Math.max(1, Math.round(rmN(x.slots, 1)))), ppp = Math.min(64, Math.max(1, Math.round(rmN(x.ppp, 16)))), s0 = Math.min(31, Math.max(0, Math.round(rmN(x.s0, 1))));
  return { fab: rmT(x.fab, 40), mod: rmT(x.mod, 40), slots, ppp, s0, tx: rmN(x.tx, 3), km: rmN(x.km, RM_L.km), pon: (x.pon && typeof x.pon === 'object') ? x.pon : {}, at: x.at && typeof x.at === 'object' ? x.at : null }; };
const rmPonList = o => { const c = rmOltCfg(o), l = []; for (let s = 0; s < c.slots; s++) for (let p = 0; p < c.ppp; p++) l.push(`0/${c.s0 + s}/${p}`); return l; };
const rmPonOk = (o, sp) => /^\d{1,2}\/\d{1,2}\/\d{1,2}$/.test(sp || '') && rmPonList(o).includes(sp);
function rmOltOf(e){
  let x = e, n = 0; while (x && n++ < 12){ if (x.kind === 'olt') return x; x = x.parent_id ? rdEl(x.parent_id) : null; }
  const olts = RD.els.filter(y => y.kind === 'olt'); if (olts.length <= 1) return olts[0] || null;
  const k = rdNorm((e?.code || '').split('-')[1] || ''); if (k) { const m = olts.find(o => rdNorm(o.code || o.name || '').includes(k)); if (m) return m; }
  return e && e.lat != null ? rdNear(rdLL(e), olts.filter(o => o.lat != null))?.e || olts[0] : olts[0];
}
// caja (o botella) → puerto PON: el elegido a mano, o el que tiene la "rama" del código CDO-OLT-rama-botella-caja
function rmPonOf(e){
  if (!e) return null; const o = rmOltOf(e); if (!o) return null;
  for (let x = e, n = 0; x && n++ < 6; x = x.parent_id ? rdEl(x.parent_id) : null){ if (x.props?.pon && rmPonOk(o, x.props.pon)) return { o, sp: x.props.pon, by: 'manual' }; if (x.kind === 'olt') break; }
  const cs = String((e.kind === 'ap' ? (e.parent_id && rdEl(e.parent_id))?.code || e.code : e.code) || '').split('-'), rama = cs.length >= 3 ? rdNorm(cs[2]) : '';
  if (rama){ const pon = rmOltCfg(o).pon, sp = Object.keys(pon).find(k => rdNorm(String(pon[k]?.rama ?? '')) === rama); if (sp && rmPonOk(o, sp)) return { o, sp, by: 'rama ' + cs[2] }; }
  return { o, sp: null, by: '' };
}
const rmBotSpl = b => (Array.isArray(b?.props?.spl) ? b.props.spl : []).filter(s => s && /^S\d{1,2}$/.test(s.id) && (RM_SPL[s.n] || RM_UNB[s.n]));
const rmSplLoss = (s, o) => RM_SPL[s.n] ?? (RM_UNB[s.n] ? RM_UNB[s.n][+o === 1 ? 0 : 1] : 0);
const rmSplOuts = s => RM_SPL[s.n] ? +s.n.split('x')[1] : 2;
// potencia esperada en la salida de una caja (o en el AP / cliente). Devuelve el detalle para mostrarlo.
function rmPowerAt(e){
  if (!e) return null; const caja = e.kind === 'ap' ? (e.parent_id && rdEl(e.parent_id)) : e.kind === 'caja' ? e : null; if (!caja) return null;
  const P = rmPonOf(caja), o = P?.o; if (!o) return null;
  const cfg = rmOltCfg(o), pon = P.sp ? cfg.pon[P.sp] || {} : {}, rows = []; let v = rmN(pon.tx, cfg.tx), approx = !P.sp;
  rows.push([`Salida de la OLT ${rdName(o)}${P.sp ? ' · PON ' + P.sp : ''}`, v, true]);
  const odf = typeof pon.odf === 'string' && pon.odf ? pon.odf : '';
  const nCon = (odf ? 2 : 1) + 1 + (e.kind === 'ap' ? 1 : 0); rows.push([`${nCon} conectores${odf ? ' (OLT → ODF ' + odf + ', caja' + (e.kind === 'ap' ? ', equipo' : '') + ')' : ''}`, -nCon * RM_L.con]);
  const rt = typeof rdRoute === 'function' && caja.lat != null && o.lat != null ? rdRoute(o, caja) : null;
  const km = rt ? rt.len / 1000 : (caja.lat != null && o.lat != null ? havm(rdLL(o), rdLL(caja)) * 1.25 / 1000 : 0); if (!rt) approx = true;
  rows.push([`${km.toFixed(2).replace('.', ',')} km de fibra${rt ? ' por el cable' : ' (en línea + 25 %: sin cable dibujado)'}`, -km * cfg.km]);
  const bots = rt ? RD.els.filter(b => b.kind === 'botella' && b.lat != null && projectOn(rt.path, rt.cum, rdLL(b)).off < 60).length : 1, nf = bots + 2;
  rows.push([`${nf} fusiones (${bots} botella${bots === 1 ? '' : 's'} + pigtails)`, -nf * RM_L.fus]);
  const bot = caja.parent_id && rdEl(caja.parent_id), inn = caja.props?.in, s = bot && inn?.s && rmBotSpl(bot).find(x => x.id === inn.s);
  if (s) rows.push([`Splitter ${s.n} de la botella ${rdName(bot)} (${s.id}, salida ${inn.o || '?'})`, -rmSplLoss(s, inn.o)]);
  const n1 = caja.props?.n1 ?? '1x2', n2 = caja.props?.n2 || '1x8';
  if (n1) rows.push([`Splitter ${n1} de la caja`, -(RM_SPL[n1] || 0)]); rows.push([`Splitter ${n2} de la caja`, -(RM_SPL[n2] || 0)]);
  if (e.kind === 'ap' && e.lat != null && caja.lat != null){ const d = havm(rdLL(caja), rdLL(e)) / 1000; if (d > 0.01) rows.push([`Drop ${Math.round(d * 1000)} m`, -d * cfg.km]); }
  const out = rows.reduce((t, r) => t + r[1], 0);
  return { o, sp: P.sp, by: P.by, pon, odf, rows, out, approx, caja, bot, spl: s, km };
}
const rmMed = e => (Array.isArray(e?.props?.med) ? e.props.med : []).filter(m => m && Number.isFinite(+m.v)).slice(-6);
const rmLastMed = e => { const m = rmMed(e); return m.length ? m[m.length - 1] : null; };
function rmPowerHTML(e){
  const P = rmPowerAt(e); if (!P) return `<h3>Potencia</h3><p class="muted sm">${RD.els.some(x => x.kind === 'olt') ? 'No encuentro de qué OLT cuelga.' : 'Cargá la OLT en el mapa (＋ OLT) para calcular la potencia.'}</p>`;
  const m = rmLastMed(e), dif = m ? +m.v - P.out : null;
  return `<h3>Potencia esperada ${e.kind === 'ap' ? 'en el equipo' : 'en las salidas'}</h3>
    <div class="rd-row"><span class="rm-sem ${rmSem(P.out)}">${rmF(P.out)} dBm</span><span class="muted sm">${esc(rmSemTxt(P.out))}${P.approx ? ' · aproximada' : ''}</span></div>
    <details><summary class="sm muted" style="cursor:pointer">Cómo se calcula</summary><dl class="rd-kv" style="margin-top:6px">${P.rows.map(r => `<dt>${esc(r[0])}</dt><dd>${r[2] ? (r[1] >= 0 ? '+' : '') + rmF(r[1]) + ' dBm' : rmF(r[1], 2) + ' dB'}</dd>`).join('')}</dl>
    <p class="muted sm" style="margin-top:6px">Valores típicos de peor caso (fibra ${rmF(rmOltCfg(P.o).km, 2)} dB/km, fusión ${rmF(RM_L.fus, 2)} dB, conector ${rmF(RM_L.con, 2)} dB). Sensibilidad GPON B+: ${RM_L.bad} dBm.${!P.sp ? ' Falta el puerto PON: configurá la OLT o elegilo en la caja.' : ''}</p></details>
    ${m ? `<div class="sm">Última medición: <span class="rm-sem ${rmSem(+m.v)}">${rmF(+m.v)} dBm</span> <span class="muted">${esc(rdD(m.d))} · ${esc(m.by || '')}</span>${Math.abs(dif) > 3 ? `<div class="rd-alert ${dif < 0 ? 'bad' : ''}" style="margin-top:4px">La medición está ${rmF(Math.abs(dif))} dB ${dif < 0 ? 'por debajo' : 'por encima'} de lo esperado: ${dif < 0 ? 'revisá conectores sucios, curvas o empalmes en el camino.' : 'revisá si el splitter cargado es el real.'}</div>` : ''}</div>` : ''}
    ${rdEdit() ? `<div class="rd-row"><button class="btn sec small" data-rm="med" data-id="${esc(e.id)}">📶 Cargar medición del power meter</button>${rmMed(e).length ? `<button class="btn sec small" data-rm="medlist" data-id="${esc(e.id)}">Ver mediciones (${rmMed(e).length})</button>` : ''}</div>` : ''}`;
}

/* =========================================================
   TRONCAL (R3) · seguir un pelo de punta a punta
   cable → botellas (empalme directo, derivación o corte, con la atenuación de la planilla) → nodo:
   si el buffer baja, termina en el ODF del gabinete (o sigue por un cordón ODF ⇄ ODF hacia el otro lado);
   si no baja, pasa de largo (expreso) por el cable del otro lado.
   ========================================================= */
const rmGab = n => (n && n.props?.gab && typeof gbClean === 'function') ? gbClean(n.props.gab) : null;
const rmNearEnd = (c, n) => { const p = c.path || []; if (p.length < 2 || !n || n.lat == null) return 0; return havm(p[0], rdLL(n)) <= havm(p[p.length - 1], rdLL(n)) ? 0 : 1; };
function rmCablesNear(n){ if (!n) return []; return RD.cbs.filter(c => c.kind !== 'drop' && c.path?.length > 1 && (c.a_id === n.id || c.b_id === n.id || (n.lat != null && Math.min(havm(c.path[0], rdLL(n)), havm(c.path[c.path.length - 1], rdLL(n))) < 80))); }
// hacia qué lado sale el cable desde el nodo: sur (hacia latitudes menores) o norte (igual que el gabinete)
function rmSideOf(n, c){
  if (!n || n.lat == null || !c?.path || c.path.length < 2) return null;
  const far = rmOther(c, n), p = c.path, lat = far && far.lat != null ? +far.lat : (rmNearEnd(c, n) === 0 ? p[p.length - 1][1] : p[0][1]);
  return lat < +n.lat ? 'sur' : 'norte';
}
function rmFarEnd(c, n){
  const o = rmOther(c, n); if (o) return o;
  const p = c.path, end = rmNearEnd(c, n) === 0 ? p[p.length - 1] : p[0];
  const r = rdNear(end, RD.els.filter(e => e.lat != null && e.id !== n?.id && ['nodo', 'olt', 'botella', 'caja'].includes(e.kind) && e.cable_id !== c.id));
  return r && r.d < 300 ? r.e : null;
}
function rmOdfAt(g, side, buf, fib){
  if (!g) return null;
  for (const o of g.odfs) for (const r of o.ranges) if (r.side === side && r.buf === buf && fib < 12){ const p = r.from + fib;
    const eq = g.eq.find(x => x.odf === o.id && x.port === p), u = eq && g.rack.find(x => x.id === eq.eq), cd = g.cords.find(x => (x.a[0] === o.id && x.a[1] === p) || (x.b[0] === o.id && x.b[1] === p));
    return { o: o.id, name: o.name, p, eq: eq ? { n: u?.n || 'equipo', ep: eq.ep, fx: eq.fx, why: eq.why, plan: eq.st === 'plan' } : null, cord: cd ? (cd.a[0] === o.id && cd.a[1] === p ? cd.b : cd.a) : null, cwhy: cd?.why || '' }; }
  return null;
}
const rmPortInfo = (g, o, p) => { const od = g?.odfs.find(x => x.id === o), r = od && od.ranges.find(r => p >= r.from && p <= r.to); return r ? { side: r.side, buf: r.buf, fib: p - r.from, name: od.name } : null; };
function rmTrace(n0, c0, f0){
  const R = { steps: [], km: 0, meas: 0, nMeas: 0, nEst: 0, cut: null, end: null, odfs: 0 };
  let n = n0, c = c0, f = f0, hops = 0; const seen = new Set();
  const g0 = n0?.kind === 'nodo' ? rmGab(n0) : null, s0 = rmSideOf(n0, c0), pb0 = c0.per_buffer || 12, a0 = g0 && s0 ? rmOdfAt(g0, s0, Math.floor(f0 / pb0), f0 % pb0) : null;
  if (a0) R.odfs++;
  R.steps.push({ t: 'start', e: n0, port: a0, f: f0, c: c0 });
  while (c && hops++ < 40){
    if (seen.has(c.id)){ R.end = { t: 'loop' }; break; } seen.add(c.id);
    const pb = c.per_buffer || 12, fromStart = n ? rmNearEnd(c, n) === 0 : true, L = rdLen(c), far = rmFarEnd(c, n);
    R.steps.push({ t: 'cable', c, f, km: L / 1000, to: far }); R.km += L / 1000;
    const bots = RD.els.filter(b => b.kind === 'botella' && b.cable_id === c.id).sort((x, y) => fromStart ? (x.chain_m || 0) - (y.chain_m || 0) : (y.chain_m || 0) - (x.chain_m || 0));
    for (const b of bots){
      const sp = rdSp(b); let out = f, der = false;
      if (fromStart){ if (sp.map[f] != null && +sp.map[f] !== f){ out = +sp.map[f]; der = true; } }
      else { const k = Object.keys(sp.map).find(k => +sp.map[k] === f && +k !== f); if (k != null){ out = +k; der = true; } }
      const ls = sp.loss[f] != null ? +sp.loss[f] : sp.loss[out] != null ? +sp.loss[out] : null;
      if (ls != null && Number.isFinite(ls)){ R.meas += ls; R.nMeas++; } else R.nEst++;
      const cut = !der && sp.out[f] === 'cort';
      R.steps.push({ t: 'bot', b, c, fin: f, fout: out, der, ls, cut });
      if (cut){ R.cut = b; R.end = { t: 'cut', e: b }; return R; }
      f = out;
    }
    if (!far){ R.end = { t: 'free', c }; break; }
    if (far.kind !== 'nodo'){ R.end = { t: 'el', e: far, f }; break; }
    const buf = Math.floor(f / pb), side = rmSideOf(far, c), drops = rdDropOf(far).includes(buf);
    if (drops){
      const g = rmGab(far), at = g && side ? rmOdfAt(g, side, buf, f % pb) : null;
      if (at) R.odfs++;
      if (at?.cord){ const pi = rmPortInfo(g, at.cord[0], at.cord[1]), nc = pi && rmCablesNear(far).find(x => x.id !== c.id && rmSideOf(far, x) === pi.side);
        R.steps.push({ t: 'cord', e: far, port: at, to: at.cord, pi });
        if (pi && nc){ R.odfs++; n = far; c = nc; f = pi.buf * (nc.per_buffer || 12) + pi.fib; continue; }
        R.end = { t: 'odf', e: far, port: at, note: pi ? 'el cable de ese lado no está dibujado' : 'el puerto de destino no tiene pelo asignado' }; break; }
      R.end = { t: 'odf', e: far, port: at, f, buf, side, noGab: !g }; break;
    }
    const other = side === 'sur' ? 'norte' : side === 'norte' ? 'sur' : null, nc = rmCablesNear(far).filter(x => x.id !== c.id && !seen.has(x.id)).find(x => !other || rmSideOf(far, x) === other);
    R.steps.push({ t: 'pass', e: far, f, buf });
    if (!nc){ R.end = { t: 'pass-end', e: far }; break; }
    n = far; c = nc;
  }
  return R;
}
const rmBudget = (R, a) => R.km * a + R.meas + R.nEst * RM_L.fus + R.odfs * RM_L.odfCon;
function rmPortTxt(at){ if (!at) return ''; return `${esc(at.name)} · puerto ${at.p}${at.eq ? ` → <b>${esc(at.eq.n)}</b> puerto ${esc(at.eq.ep)} ${esc(at.eq.fx)}${at.eq.why ? ' — ' + esc(at.eq.why) : ''}${at.eq.plan ? ' (proyectado)' : ''}` : ''}`; }
function rmTraceHTML(R){
  const it = [], F = (c, f) => `${rdDot(c, f)} ${rdFName(c, f)}`;
  for (const s of R.steps){
    if (s.t === 'start') it.push(['end', `<b>${esc(s.e ? rdName(s.e) : 'Inicio del cable')}</b>${s.port ? '<br>' + rmPortTxt(s.port) : s.e?.kind === 'nodo' ? '<br><span class="muted sm">Sin ODF cargado para este pelo (abrí el gabinete del nodo).</span>' : ''}`]);
    else if (s.t === 'cable') it.push(['cab', `Cable <b>${esc(s.c.name || 'sin nombre')}</b> · ${rdKm(s.km * 1000)} · pelo ${F(s.c, s.f)}${s.to ? ' · hacia ' + esc(rdName(s.to)) : ''}`]);
    else if (s.t === 'bot') it.push([s.cut ? 'cut' : s.der ? 'der' : 'bot', `Botella <a href="#" data-rm="go" data-id="${esc(s.b.id)}">${esc(rdName(s.b))}</a>${s.b.chain_m != null ? ' · ' + rdKm(+s.b.chain_m) : ''} · ${s.cut ? '<b style="color:var(--red)">PELO CORTADO ACÁ</b>' : s.der ? `<b style="color:#2563EB">derivado</b> de ${F(s.c, s.fin)} a ${F(s.c, s.fout)}` : 'empalme directo'}${s.ls != null ? ` · <span style="${s.ls > 0.2 ? 'color:var(--red);font-weight:700' : ''}">${rmF(s.ls, 2)} dB</span>` : ' · <span class="muted">sin medición</span>'}`]);
    else if (s.t === 'pass') it.push(['bot', `Nodo <a href="#" data-rm="go" data-id="${esc(s.e.id)}">${esc(rdName(s.e))}</a> · el buffer B${s.buf + 1} pasa de largo (expreso)`]);
    else if (s.t === 'cord') it.push(['der', `Nodo <b>${esc(rdName(s.e))}</b>: ${rmPortTxt(s.port)} → cordón a ${esc(s.pi?.name || s.to[0])} puerto ${s.to[1]}${s.port.cwhy ? ' — ' + esc(s.port.cwhy) : ''}${s.pi ? ` · sale por el ${s.pi.side === 'sur' ? 'cable sur' : 'cable norte'} B${s.pi.buf + 1} pelo ${s.pi.fib + 1}` : ''}`]);
  }
  const e = R.end;
  if (e?.t === 'odf') it.push(['end', `<b>${esc(rdName(e.e))}</b>: ${e.port ? 'termina en ' + rmPortTxt(e.port) : e.noGab ? 'baja al ODF (el gabinete del nodo todavía no está armado)' : 'baja al ODF, pero no encuentro el puerto de ese buffer en el gabinete'}${e.note ? ' · ' + esc(e.note) : ''}`]);
  else if (e?.t === 'cut') it.push(['cut', '<b>El recorrido se corta en esta botella.</b> Para restablecer: derivá a un pelo libre y sano (abajo están los más sanos del cable).']);
  else if (e?.t === 'free') it.push(['end', 'Fin del cable sin nodo cargado en el extremo.']);
  else if (e?.t === 'el') it.push(['end', `Llega a ${esc(rmKindTxt(e.e).toLowerCase())} <b>${esc(rdName(e.e))}</b>.`]);
  else if (e?.t === 'pass-end') it.push(['end', `Pasa de largo por ${esc(rdName(e.e))}, pero no encuentro el cable del otro lado.`]);
  else if (e?.t === 'loop') it.push(['end', 'El recorrido vuelve sobre un cable ya recorrido (anillo): se detiene acá.']);
  const b13 = rmBudget(R, RM_L.km), b15 = rmBudget(R, RM_L.km1550);
  return `<div class="rm-tl">${it.map(([k, h]) => `<div><i class="${k}"></i><span>${h}</span></div>`).join('')}</div>
    <div class="rm-card"><b>Presupuesto óptico del recorrido</b><dl class="rd-kv"><dt>Fibra</dt><dd>${rdKm(R.km * 1000)}</dd><dt>Empalmes medidos</dt><dd>${R.nMeas} · ${rmF(R.meas, 2)} dB</dd><dt>Empalmes sin medición</dt><dd>${R.nEst} × ${rmF(RM_L.fus, 2)} dB</dd><dt>Conectores de ODF</dt><dd>${R.odfs} × ${rmF(RM_L.odfCon, 2)} dB</dd>
      <dt><b>Pérdida esperada</b></dt><dd><b>${rmF(b13, 2)} dB a 1310 nm · ${rmF(b15, 2)} dB a 1550 nm</b></dd></dl><p class="muted sm" style="margin:0">Compará con la medición del OTDR o del power meter: si da bastante más, hay un evento nuevo en el camino.</p></div>`;
}
// pelos libres más sanos de un cable: menor atenuación sumada en sus botellas
function rmHealthy(c, n = 6){
  const bots = RD.els.filter(b => b.kind === 'botella' && b.cable_id === c.id), out = [];
  for (let f = 0; f < c.fibers; f++){ if (rdUse(c, f) !== 'libre') continue; let s = 0, k = 0, bad = false;
    for (const b of bots){ const sp = rdSp(b); if (sp.out[f] === 'cort') bad = true; if (sp.loss[f] != null){ s += +sp.loss[f]; k++; } if (Object.values(sp.map).some(x => +x === f)) bad = true; }
    if (!bad) out.push({ f, s, k }); }
  return out.sort((a, b) => (b.k ? 1 : 0) - (a.k ? 1 : 0) || a.s - b.s).slice(0, n);
}
async function rmTraceModal(o){
  try { await needLib('gab'); } catch {}
  const c0 = o.c || rdCb(o.cid); if (!c0) return toast('Elegí un cable.');
  const ends = [c0.a_id && rdEl(c0.a_id), c0.b_id && rdEl(c0.b_id)];
  if (!ends[0] && !ends[1]){ const s = rmFarEnd(c0, null); if (s) ends[1] = s; }
  let start = o.n || ends.find(Boolean) || null, f = o.f ?? 0;
  const m = modal(`<div class="row between"><h2 style="margin:0">🔦 Seguir un pelo</h2><button class="btn sec small" id="tr-x">Cerrar</button></div>
    <div class="rd-row" style="margin:8px 0"><span class="sm muted">Cable</span><b class="sm">${esc(c0.name || 'sin nombre')}</b><span class="sm muted">desde</span><select id="tr-s" style="width:auto;margin:0">${[...new Set([start, ...ends].filter(Boolean))].map(e => `<option value="${esc(e.id)}" ${e.id === start?.id ? 'selected' : ''}>${esc(rdName(e))}</option>`).join('')}${!start ? '<option value="">inicio del cable</option>' : ''}</select>
    <span class="sm muted">pelo</span><select id="tr-f" style="width:auto;margin:0">${[...Array(c0.fibers).keys()].map(i => `<option value="${i}" ${i === f ? 'selected' : ''}>${esc(rdFName(c0, i))} · ${esc(RD_FIB[Math.floor(i / c0.per_buffer) % 12][0])}/${esc(RD_FIB[i % c0.per_buffer % 12][0])}${rdUse(c0, i) !== 'libre' ? ' · ' + RD_ST[rdUse(c0, i)] : ''}</option>`).join('')}</select></div>
    <div id="tr-out"></div><h3 style="margin:12px 0 4px">Pelos libres más sanos de este cable</h3><div class="rd-pick" id="tr-h"></div>
    <div class="row" style="justify-content:flex-end;gap:6px;margin-top:10px"><button class="btn sec" id="tr-cp">Copiar el recorrido</button></div>`, { wide: true });
  const run = () => { start = rdEl($('#tr-s').value) || null; f = +$('#tr-f').value; const R = rmTrace(start, c0, f); $('#tr-out').innerHTML = rmTraceHTML(R); m.el._R = R; };
  $('#tr-x').onclick = m.close; $('#tr-s').onchange = run; $('#tr-f').onchange = run; run();
  $('#tr-h').innerHTML = rmHealthy(c0).map(h => `<button data-hf="${h.f}" title="${h.k ? h.k + ' empalmes medidos' : 'sin mediciones'}">${rdDot(c0, h.f)}${esc(rdFName(c0, h.f))}<small style="margin-left:3px">${h.k ? rmF(h.s, 2) : '—'}</small></button>`).join('') || '<span class="muted sm">No hay pelos libres sin cortes.</span>';
  m.el.querySelectorAll('[data-hf]').forEach(b => b.onclick = () => { $('#tr-f').value = b.dataset.hf; run(); });
  m.el.addEventListener('click', ev => { const a = ev.target.closest('[data-rm="go"]'); if (!a) return; ev.preventDefault(); m.close(); rmGo(a.dataset.id); });
  $('#tr-cp').onclick = () => rmCopy(m.el.querySelector('#tr-out')?.innerText || '');
}
// desde el gabinete: puerto de ODF → cable del lado que corresponde → pelo
async function rmTraceFromOdf(nid, o, p){
  const n = rdEl(nid), g = rmGab(n), pi = rmPortInfo(g, o, p); if (!pi) return toast('Ese puerto no tiene pelo asignado.');
  const c = rmCablesNear(n).find(x => rmSideOf(n, x) === pi.side); if (!c) return toast(`No encuentro el cable del lado ${pi.side} de ${rdName(n)} en el mapa.`);
  rmTraceModal({ n, c, f: pi.buf * (c.per_buffer || 12) + pi.fib });
}

/* =========================================================
   ¿QUÉ AFECTA UN CORTE? (para el ticket y para avisar al cliente)
   ========================================================= */
function rmDesc(ids){ const out = new Set(), q = [...ids]; while (q.length){ const id = q.shift(); for (const e of RD.els) if (e.parent_id === id && !out.has(e.id)){ out.add(e.id); q.push(e.id); } } return [...out].map(rdEl).filter(Boolean); }
function rmImpact(t, ll){
  const T = rmT1(), L = [], seen = new Set(); let title = '';
  if (T){
    const cables = t.kind === 'nodo' ? rmCablesNear(t) : t.kind === 'botella' ? [rdCableOf(t)].filter(c => c.id) : t.path ? [t] : [];
    title = t.path ? `Corte en el cable ${t.name || ''}` : `${rmKindTxt(t)} ${rdName(t)}`;
    for (const c of cables){ const use = c.props?.use || {};
      for (const f of Object.keys(use).map(Number).filter(f => use[f]?.s === 'serv').sort((a, b) => a - b)){ const k = c.id + '|' + f; if (seen.has(k)) continue; seen.add(k);
        const A = c.a_id && rdEl(c.a_id), B = c.b_id && rdEl(c.b_id);
        const ra = rmTrace(A || null, c, f), rb = B ? rmTrace(B, c, f) : null, endTxt = r => r?.end?.t === 'cut' ? 'cortado en ' + rdName(r.end.e) : r?.end?.t === 'odf' && r.end.port ? `${rdName(r.end.e)} ${r.end.port.name} p${r.end.port.p}${r.end.port.eq ? ' → ' + r.end.port.eq.n + ' ' + r.end.port.eq.ep : ''}` : r?.end?.e ? rdName(r.end.e) : '';
        L.push({ k: 'pelo', txt: `${c.name || 'cable'} · ${rdFName(c, f)}${use[f].t ? ' · ' + use[f].t : ''}`, sub: [...new Set([endTxt(rb), endTxt(ra)].filter(Boolean))].join('  ⇄  ') }); } }
    if (!L.length) L.push({ k: 'nada', txt: 'No hay pelos marcados "en servicio" en este cable. Marcá el uso de los pelos tocando el cable.' });
  } else {
    let base = [];
    if (t.kind === 'olt') base = RD.els.filter(e => e.id !== t.id && (e.kind === 'caja' || e.kind === 'ap') && rmOltOf(e)?.id === t.id);
    else if (t.path){ const olt = RD.els.find(e => e.kind === 'olt'), cum = cumOf(t.path), at = ll ? projectOn(t.path, cum, ll).chain : null, oAtStart = olt && olt.lat != null ? havm(t.path[0], rdLL(olt)) <= havm(t.path[t.path.length - 1], rdLL(olt)) : true;
      const bots = RD.els.filter(b => b.kind === 'botella' && (b.cable_id === t.id || (!b.cable_id && b.lat != null && projectOn(t.path, cum, rdLL(b)).off < 40)));
      base = bots.filter(b => at == null || (oAtStart ? (b.chain_m ?? projectOn(t.path, cum, rdLL(b)).chain) >= at : (b.chain_m ?? projectOn(t.path, cum, rdLL(b)).chain) <= at));
      title = `Corte en el cable ${t.name || ''}${at != null ? ' a ' + rdKm(at) + ' de su inicio' : ''}`; base = [...base, ...rmDesc(base.map(b => b.id))]; }
    else { base = rmDesc([t.id]); if (t.kind === 'botella') base = [...base, ...RD.els.filter(e => e.kind === 'caja' && e.props?.in && e.parent_id === t.id)]; }
    if (!title) title = `${rmKindTxt(t)} ${rdName(t)}`;
    const aps = [...new Map(base.filter(e => e.kind === 'ap').map(e => [e.id, e])).values()], cajas = [...new Map(base.filter(e => e.kind === 'caja').map(e => [e.id, e])).values()];
    aps.sort((a, b) => (a.code || '').localeCompare(b.code || '', 'es', { numeric: true })).forEach(a => L.push({ k: 'ap', e: a, txt: `${rmKindTxt(a)} ${rdName(a)}`, sub: a.name || '' }));
    cajas.forEach(c => Object.entries(rdOuts(c)).forEach(([p, tx]) => L.push({ k: 'out', e: c, txt: `${rdName(c)} salida ${p}: ${tx}` })));
    if (!L.length) L.push({ k: 'nada', txt: 'No encuentro equipos que dependan de esto.' });
    L.unshift({ k: 'res', txt: `${aps.length} equipos (AP / clientes) y ${cajas.length} cajas afectadas` });
  }
  return { title, L };
}
function rmImpactModal(t, ll){
  const I = rmImpact(t, ll), txt = `${RD.net.name} — ${I.title}\n` + I.L.map(x => '· ' + x.txt + (x.sub ? ` (${x.sub})` : '')).join('\n');
  const m = modal(`<div class="row between"><h2 style="margin:0">⚡ ¿Qué afecta?</h2><button class="btn sec small" id="ri-x">Cerrar</button></div><p class="sm" style="margin:6px 0"><b>${esc(I.title)}</b></p>
    <div class="rm-list">${I.L.map(x => x.e ? `<button class="rd-item" data-rm="go" data-id="${esc(x.e.id)}"><b>${esc(x.txt)}</b>${x.sub ? `<span class="muted sm">${esc(x.sub)}</span>` : ''}</button>` : `<div class="rd-item ${x.k === 'res' ? 'pend' : ''}"><b>${esc(x.txt)}</b>${x.sub ? `<span class="muted sm">${esc(x.sub)}</span>` : ''}</div>`).join('')}</div>
    <p class="muted sm">${rmT1() ? 'Para cada pelo en servicio se muestra dónde termina en cada punta (ODF y equipo del gabinete).' : 'Incluye todo lo que cuelga aguas abajo.'}</p>
    <div class="row" style="justify-content:flex-end;gap:6px"><button class="btn" id="ri-cp">📋 Copiar para el ticket</button></div>`, { wide: true });
  $('#ri-x').onclick = m.close; $('#ri-cp').onclick = () => rmCopy(txt);
  m.el.querySelectorAll('[data-rm="go"]').forEach(b => b.onclick = () => { m.close(); rmGo(b.dataset.id); });
}
async function rmCopy(t){ try { await navigator.clipboard.writeText(t); toast('Copiado.'); } catch { const m = modal(`<h2>Copiar</h2><div class="rm-copy">${esc(t)}</div><div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn sec" id="cp-x">Cerrar</button></div>`); $('#cp-x').onclick = m.close; } }
function rmGo(id){ const t = rdEl(id) || rdCb(id); if (!t) return toast('Ese elemento ya no está en la red.'); RD.sel = t.id; RD.open = RD.pick = null; RD.tool = 'sel';
  if (RD.map){ if (t.lat != null) RD.map.setView([t.lat, t.lng], Math.max(RD.map.getZoom(), 16)); else if (t.path?.length) RD.map.fitBounds(L.latLngBounds(t.path.map(p => [p[1], p[0]])).pad(0.1)); }
  rdBar(); rdDraw(); rdSide(); }

/* =========================================================
   OLT · puertos PON, sala con ODF (puerto ⇄ pelo del cable, en secuencia) y vínculo con la troncal
   ========================================================= */
const rmSave = (e, patch, descr) => rdApply('el', e.id, 'upd', { props: { ...(e.props || {}), ...patch } }, String(descr).slice(0, 380));
function rmSalaClean(x){
  const odfs = (Array.isArray(x?.odfs) ? x.odfs : []).slice(0, 12).map(o => { if (!/^O\d{1,2}$/.test(o?.id || '')) return null; const hilos = [12, 24, 48, 72, 96, 144].includes(+o.hilos) ? +o.hilos : 48, m = {};
    for (const [p, v] of Object.entries(o.m || {})){ const pi = Math.round(+p); if (pi >= 1 && pi <= hilos && Array.isArray(v) && typeof v[0] === 'string' && v[0].length < 60 && Number.isInteger(+v[1]) && +v[1] >= 0 && +v[1] < 576) m[pi] = [v[0], +v[1]]; }
    return { id: o.id, name: rmT(o.name, 50) || 'ODF', hilos, m }; }).filter(Boolean);
  return { odfs };
}
const rmPonUse = (o, sp) => RD.els.filter(e => e.kind === 'caja' && (() => { const P = rmPonOf(e); return P?.o?.id === o.id && P.sp === sp; })());
function rmOltHTML(o){
  const c = rmOltCfg(o), sala = rmSalaClean(o.props?.sala), ed = rdEdit(), list = rmPonList(o);
  const useN = {}; RD.els.filter(e => e.kind === 'caja').forEach(e => { const P = rmPonOf(e); if (P?.o?.id === o.id && P.sp) useN[P.sp] = (useN[P.sp] || 0) + 1; });
  const used = Object.keys(useN).length, conf = Object.keys(c.pon).filter(k => list.includes(k)).length;
  let grid = ''; for (let s = 0; s < c.slots; s++){ const ps = list.filter(k => k.split('/')[1] == c.s0 + s);
    grid += `<div class="sm muted" style="margin:4px 0 2px">Placa ${c.s0 + s}</div><div class="rm-ports">${ps.map(k => { const x = c.pon[k] || {}, n = useN[k] || 0;
      return `<button data-rm="pon" data-id="${esc(o.id)}" data-sp="${esc(k)}" class="${n ? 'u' : x.rama != null || x.odf ? 'r' : ''}" title="${esc(x.srv || '')}">${esc(k.split('/')[2])}<small>${n ? n + ' caja' + (n > 1 ? 's' : '') : x.rama != null && x.rama !== '' ? 'rama ' + esc(x.rama) : x.srv ? esc(x.srv) : 'libre'}</small></button>`; }).join('')}</div>`; }
  return `<h3>OLT</h3><dl class="rd-kv"><dt>Equipo</dt><dd>${esc([c.fab, c.mod].filter(Boolean).join(' ') || 'sin cargar')}</dd><dt>Puertos PON</dt><dd>${c.slots} placa${c.slots > 1 ? 's' : ''} × ${c.ppp} = ${list.length} · ${used} con cajas · ${conf} configurados</dd><dt>Salida (TX)</dt><dd>+${rmF(c.tx)} dBm por defecto</dd><dt>Sala</dt><dd>${sala.odfs.length ? sala.odfs.map(x => esc(x.name) + ' (' + Object.keys(x.m).length + '/' + x.hilos + ')').join(', ') : 'sin ODF cargado'}</dd>${c.at ? `<dt>En la troncal</dt><dd><a href="#/red/${esc(c.at.net)}/${esc(c.at.el)}">${esc(c.at.name || 'ver nodo')}</a></dd>` : ''}</dl>
    <div class="rd-row">${ed ? `<button class="btn sec small" data-rm="oltcfg" data-id="${esc(o.id)}">⚙ Configurar OLT</button>` : ''}<button class="btn sec small" data-rm="sala" data-id="${esc(o.id)}">🗄 Sala / ODF</button>${ed ? `<button class="btn sec small" data-rm="oltat" data-id="${esc(o.id)}">🔗 Nodo de la troncal</button>` : ''}</div>
    <p class="muted sm" style="margin:0">Verde: tiene cajas · azul: configurado (rama u ODF) · tocá un puerto para cargar su TX, servicio, rama y puerto del ODF.</p>${grid}`;
}
function rmOltCfgModal(o){
  const c = rmOltCfg(o), F = ['Huawei', 'ZTE', 'Nokia', 'FiberHome', 'Furukawa', 'Parks', 'V-Sol', 'Otra'];
  const m = modal(`<h2>⚙ OLT ${esc(rdName(o))}</h2><div class="grid2"><div><label>Fabricante</label><select id="oc-f">${F.map(x => `<option ${x === c.fab ? 'selected' : ''}>${x}</option>`).join('')}${c.fab && !F.includes(c.fab) ? `<option selected>${esc(c.fab)}</option>` : ''}</select></div><div><label>Modelo</label><input id="oc-m" maxlength="40" value="${esc(c.mod)}" placeholder="Ej.: MA5800-X7, C320"></div></div>
    <div class="grid2"><div><label>Primera placa (slot)</label><input id="oc-s0" type="number" min="0" max="31" value="${c.s0}"></div><div><label>Placas GPON</label><input id="oc-s" type="number" min="1" max="32" value="${c.slots}"></div></div>
    <div class="grid2"><div><label>Puertos por placa</label><select id="oc-p">${[4, 8, 16, 32, 48, 64].map(x => `<option ${x === c.ppp ? 'selected' : ''}>${x}</option>`).join('')}</select></div><div><label>TX por defecto (dBm)</label><input id="oc-t" inputmode="decimal" value="${esc(String(c.tx).replace('.', ','))}"></div></div>
    <label>Atenuación de la fibra para el cálculo (dB/km)</label><input id="oc-k" inputmode="decimal" value="${esc(String(c.km).replace('.', ','))}"><p class="muted sm">0,35 es el peor caso (1310 nm). Para bajada a 1490 nm se puede usar 0,25.</p>
    <div class="err" id="oc-e"></div><div class="row" style="justify-content:flex-end;gap:6px"><button class="btn sec" id="oc-x">Cancelar</button><button class="btn" id="oc-ok">Guardar</button></div>`);
  $('#oc-x').onclick = m.close;
  $('#oc-ok').onclick = async () => { const tx = rmN($('#oc-t').value), km = rmN($('#oc-k').value);
    if (tx == null || tx < -10 || tx > 12) return void ($('#oc-e').textContent = 'TX fuera de rango (−10 a +12 dBm).'); if (km == null || km < 0.1 || km > 1) return void ($('#oc-e').textContent = 'Atenuación fuera de rango (0,1 a 1 dB/km).');
    const x = { ...(o.props?.olt || {}), fab: rmT($('#oc-f').value, 40), mod: rmT($('#oc-m').value, 40), s0: Math.round(rmN($('#oc-s0').value, 1)), slots: Math.round(rmN($('#oc-s').value, 1)), ppp: +$('#oc-p').value, tx, km };
    m.close(); await rmSave(o, { olt: x }, `${rdName(o)}: datos de la OLT (${x.fab} ${x.mod}, ${x.slots}×${x.ppp} PON)`); };
}
function rmPonModal(o, sp){
  const c = rmOltCfg(o), x = c.pon[sp] || {}, sala = rmSalaClean(o.props?.sala), cajas = rmPonUse(o, sp), aps = cajas.flatMap(k => rdKids(k.id).filter(e => e.kind === 'ap')), ed = rdEdit();
  const odfOpts = sala.odfs.flatMap(od => [...Array(od.hilos).keys()].map(i => `${od.id}/${i + 1}`)), lbl = v => { const [i, p] = v.split('/'), od = sala.odfs.find(q => q.id === i), mm = od?.m[p]; return `${od?.name || i} · puerto ${p}${mm ? ' · ' + (rdCb(mm[0])?.name || 'cable') + ' ' + rdFName(rdCb(mm[0]) || rdCableOf({}), mm[1]) : ''}`; };
  const m = modal(`<h2>PON ${esc(sp)} · ${esc(rdName(o))}</h2><p class="muted sm">${cajas.length ? `${cajas.length} cajas y ${aps.length} equipos cuelgan de este puerto.` : 'Ninguna caja cuelga de este puerto todavía.'}</p>
    <div class="grid2"><div><label>TX del puerto (dBm)</label><input id="pp-t" inputmode="decimal" value="${x.tx != null ? esc(String(x.tx).replace('.', ',')) : ''}" placeholder="${esc(String(c.tx).replace('.', ','))} (por defecto)" ${ed ? '' : 'disabled'}></div><div><label>Rama (del código de las cajas)</label><input id="pp-r" maxlength="10" value="${esc(x.rama ?? '')}" placeholder="Ej.: 3" ${ed ? '' : 'disabled'}></div></div>
    <label>Servicio</label><input id="pp-s" maxlength="60" value="${esc(x.srv || '')}" placeholder="Ej.: Barrio Candioti · AP escuelas" ${ed ? '' : 'disabled'}>
    <label>Puerto del ODF</label><select id="pp-o" ${ed ? '' : 'disabled'}><option value="">— sin ODF —</option>${odfOpts.map(v => `<option value="${v}" ${v === x.odf ? 'selected' : ''}>${esc(lbl(v))}</option>`).join('')}</select>${!sala.odfs.length ? '<p class="muted sm">Cargá los ODF desde "🗄 Sala / ODF".</p>' : ''}
    ${cajas.length ? `<details><summary class="sm muted" style="cursor:pointer">Ver las cajas</summary><div class="rm-list" style="margin-top:6px">${cajas.map(k => `<button class="rd-item" data-go="${esc(k.id)}"><b>${esc(rdName(k))}</b><span class="muted sm">${rdKids(k.id).filter(e => e.kind === 'ap').length} equipos</span></button>`).join('')}</div></details>` : ''}
    ${ed ? `<details><summary class="sm muted" style="cursor:pointer">Cargar varios puertos en secuencia</summary><div class="grid2" style="margin-top:6px"><div><label>Desde este puerto, cantidad</label><input id="pp-n" type="number" min="1" max="64" value="${c.ppp}"></div><div><label>Ramas desde (vacío: no cambia)</label><input id="pp-r0" type="number" min="0" max="999" placeholder="Ej.: 1"></div></div>
      <label>ODF desde el puerto (vacío: no cambia)</label><select id="pp-o0"><option value="">—</option>${odfOpts.map(v => `<option value="${v}">${esc(v)}</option>`).join('')}</select><div class="row" style="justify-content:flex-end;margin-top:6px"><button class="btn sec small" id="pp-seq">Aplicar en secuencia</button></div></details>` : ''}
    <div class="err" id="pp-e"></div><div class="row" style="justify-content:space-between;gap:6px;margin-top:8px"><button class="btn sec" id="pp-imp">⚡ ¿Qué afecta?</button><span class="row" style="gap:6px"><button class="btn sec" id="pp-x">Cerrar</button>${ed ? '<button class="btn" id="pp-ok">Guardar</button>' : ''}</span></div>`);
  $('#pp-x').onclick = m.close;
  m.el.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { m.close(); rmGo(b.dataset.go); });
  $('#pp-imp').onclick = () => { m.close(); rmImpactPon(o, sp); };
  $('#pp-ok')?.addEventListener('click', async () => { const tx = $('#pp-t').value.trim() === '' ? null : rmN($('#pp-t').value); if (tx != null && (tx < -10 || tx > 12)) return void ($('#pp-e').textContent = 'TX fuera de rango.');
    const nx = { ...x, srv: rmT($('#pp-s').value, 60), rama: rmT($('#pp-r').value, 10), odf: $('#pp-o').value || '' }; if (tx == null) delete nx.tx; else nx.tx = tx;
    const dup = nx.odf && Object.entries(c.pon).find(([k, v]) => k !== sp && v?.odf === nx.odf); if (dup) return void ($('#pp-e').textContent = `Ese puerto del ODF ya lo usa el PON ${dup[0]}.`);
    m.close(); await rmSave(o, { olt: { ...(o.props?.olt || {}), pon: { ...c.pon, [sp]: nx } } }, `${rdName(o)}: PON ${sp}${nx.rama ? ' rama ' + nx.rama : ''}${nx.odf ? ' → ODF ' + nx.odf : ''}${nx.srv ? ' · ' + nx.srv : ''}`); });
  $('#pp-seq')?.addEventListener('click', async () => { const n = Math.max(1, Math.min(64, +$('#pp-n').value || 1)), r0 = $('#pp-r0').value.trim(), o0 = $('#pp-o0').value, list = rmPonList(o), i0 = list.indexOf(sp), pon = { ...c.pon };
    if (r0 === '' && !o0) return void ($('#pp-e').textContent = 'Elegí desde qué rama o desde qué puerto del ODF.');
    const [oid, p0] = o0 ? o0.split('/') : [null, 0], od = oid && sala.odfs.find(q => q.id === oid);
    for (let k = 0; k < n && i0 + k < list.length; k++){ const key = list[i0 + k], v = { ...(pon[key] || {}) }; if (r0 !== '') v.rama = String(+r0 + k); if (od){ const p = +p0 + k; if (p > od.hilos) break; v.odf = `${oid}/${p}`; } pon[key] = v; }
    if (od){ const seen = new Map(); for (const [k, v] of Object.entries(pon)) if (v?.odf){ if (seen.has(v.odf) && !list.slice(i0, i0 + n).includes(k)) delete pon[k].odf; seen.set(v.odf, k); } }
    m.close(); await rmSave(o, { olt: { ...(o.props?.olt || {}), pon } }, `${rdName(o)}: ${n} puertos PON desde ${sp} cargados en secuencia`); });
}
function rmImpactPon(o, sp){
  const cajas = rmPonUse(o, sp), aps = cajas.flatMap(k => rdKids(k.id).filter(e => e.kind === 'ap'));
  const txt = `${RD.net.name} — PON ${sp} de ${rdName(o)}\n· ${aps.length} equipos y ${cajas.length} cajas\n` + aps.map(a => '· ' + rmKindTxt(a) + ' ' + rdName(a) + (a.name ? ' (' + a.name + ')' : '')).join('\n');
  const m = modal(`<div class="row between"><h2 style="margin:0">⚡ PON ${esc(sp)}</h2><button class="btn sec small" id="ix-x">Cerrar</button></div><p class="sm">${aps.length} equipos y ${cajas.length} cajas dependen de este puerto.</p><div class="rm-copy">${esc(txt)}</div><div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn" id="ix-cp">📋 Copiar</button></div>`, { wide: true });
  $('#ix-x').onclick = m.close; $('#ix-cp').onclick = () => rmCopy(txt);
}
function rmSalaModal(o, sel){
  o = rdEl(o.id) || o; const sala = rmSalaClean(o.props?.sala), ed = rdEdit(), cfg = rmOltCfg(o);
  let cur = sala.odfs.find(x => x.id === sel?.o) || sala.odfs[0]; const port = sel?.p || null;
  const cabs = (rmCablesNear(o).length ? rmCablesNear(o) : RD.cbs.filter(c => c.kind !== 'drop')).slice(0, 40);
  const ponOf = (oid, p) => Object.keys(cfg.pon).find(k => cfg.pon[k]?.odf === `${oid}/${p}`);
  const grid = cur ? `<div class="rm-ports">${[...Array(cur.hilos).keys()].map(i => { const p = i + 1, mm = cur.m[p], pn = ponOf(cur.id, p), cb = mm && rdCb(mm[0]);
    return `<button data-sp="${p}" class="${pn ? 'u' : mm ? 'r' : ''} ${port === p ? 'sel' : ''}">${p}<small>${mm ? esc(cb ? rdFName(cb, mm[1]) : '?') : 'libre'}</small>${pn ? `<small>PON ${esc(pn)}</small>` : ''}</button>`; }).join('')}</div>` : '';
  const mm = cur && port ? cur.m[port] : null;
  const m = modal(`<div class="row between"><h2 style="margin:0">🗄 Sala · ${esc(rdName(o))}</h2><button class="btn sec small" id="sl-x">Cerrar</button></div>
    <p class="muted sm">Cada puerto del ODF se conecta a un pelo del cable que sale de la sala, y cada puerto PON de la OLT a un puerto del ODF. Con eso la app sabe qué pelo tiene luz y con cuánta.</p>
    <div class="rd-row">${sala.odfs.map(x => `<button class="btn ${x.id === cur?.id ? '' : 'sec'} small" data-od="${x.id}">${esc(x.name)}</button>`).join('')}${ed ? `<span class="rd-row" style="gap:4px"><select id="sl-h" style="width:auto;margin:0">${[12, 24, 48, 72, 96, 144].map(x => `<option value="${x}" ${x === 48 ? 'selected' : ''}>${x} puertos</option>`).join('')}</select><button class="btn sec small" id="sl-add">＋ ODF</button></span>` : ''}${ed && cur ? '<button class="btn sec small" id="sl-del" style="color:var(--red)">Quitar este ODF</button>' : ''}</div>
    ${cur ? `<p class="sm muted" style="margin:6px 0">Verde: conectado a un PON · azul: tiene pelo asignado · tocá un puerto.</p>${grid}` : '<p class="muted">Todavía no hay ODF en esta sala.</p>'}
    ${cur && port && ed ? `<div class="rm-card" style="margin-top:8px"><b>${esc(cur.name)} · puerto ${port}</b>${ponOf(cur.id, port) ? `<span class="sm">Conectado al PON ${esc(ponOf(cur.id, port))}</span>` : ''}
      <div class="grid2"><div><label>Cable</label><select id="sl-c">${cabs.map(c => `<option value="${esc(c.id)}" ${mm?.[0] === c.id ? 'selected' : ''}>${esc(rmST(c, o))} · ${c.fibers} pelos</option>`).join('')}</select></div><div><label>Pelo</label><select id="sl-f"></select></div></div>
      <div class="rd-row"><button class="btn small" id="sl-ok">Guardar</button>${mm ? '<button class="btn sec small" id="sl-clr" style="color:var(--red)">Desconectar</button>' : ''}</div></div>` : ''}
    ${cur && ed ? `<details style="margin-top:8px"><summary class="sm" style="cursor:pointer"><b>Conectar en secuencia</b> (puerto 1 → pelo 1, puerto 2 → pelo 2…)</summary><div class="grid2" style="margin-top:6px"><div><label>Desde el puerto</label><input id="sq-p" type="number" min="1" max="${cur.hilos}" value="${port || 1}"></div><div><label>Cantidad</label><input id="sq-n" type="number" min="1" max="${cur.hilos}" value="12"></div></div>
      <div class="grid2"><div><label>Cable</label><select id="sq-c">${cabs.map(c => `<option value="${esc(c.id)}">${esc(rmST(c, o))} · ${c.fibers} pelos</option>`).join('')}</select></div><div><label>Desde el pelo (1 = B1·1)</label><input id="sq-f" type="number" min="1" max="576" value="1"></div></div>
      <div class="row" style="justify-content:flex-end;margin-top:6px"><button class="btn sec small" id="sq-ok">Conectar en secuencia</button></div></details>` : ''}`, { wide: true });
  const reopen = s => setTimeout(() => rmSalaModal(o, s), 0), save = async (odfs, descr, s) => { m.close(); const row = await rmSave(o, { sala: rmSalaClean({ odfs }) }, `${rdName(o)} · sala: ${descr}`); if (row) reopen(s); };
  $('#sl-x').onclick = m.close;
  m.el.querySelectorAll('[data-od]').forEach(b => b.onclick = () => { m.close(); reopen({ o: b.dataset.od }); });
  m.el.querySelectorAll('[data-sp]').forEach(b => b.onclick = () => { m.close(); reopen({ o: cur.id, p: +b.dataset.sp }); });
  const fillF = () => { const c = rdCb($('#sl-c')?.value); if (!c || !$('#sl-f')) return; $('#sl-f').innerHTML = [...Array(c.fibers).keys()].map(i => `<option value="${i}" ${mm && mm[0] === c.id && mm[1] === i ? 'selected' : ''}>${esc(rdFName(c, i))}</option>`).join(''); };
  $('#sl-c')?.addEventListener('change', fillF); fillF();
  $('#sl-add')?.addEventListener('click', () => { const n = sala.odfs.length + 1; if (n > 12) return toast('Máximo 12 ODF por sala.'); const id = 'O' + (Math.max(0, ...sala.odfs.map(x => +x.id.slice(1))) + 1);
    const h = +$('#sl-h').value; if (![12, 24, 48, 72, 96, 144].includes(h)) return toast('Cantidad de puertos no válida.');
    save([...sala.odfs, { id, name: 'ODF ' + n, hilos: h, m: {} }], `se agrega el ODF ${n} de ${h} puertos`, { o: id }); });
  $('#sl-del')?.addEventListener('click', ev => { const b = ev.currentTarget; if (Object.keys(cur.m).length && !b.dataset.sure){ b.dataset.sure = '1'; b.textContent = `Tiene ${Object.keys(cur.m).length} puertos conectados: tocá de nuevo para quitarlo`; return; } save(sala.odfs.filter(x => x.id !== cur.id), `se quita ${cur.name}`); });
  $('#sl-ok')?.addEventListener('click', () => { const cid = $('#sl-c').value, f = +$('#sl-f').value, dup = Object.entries(cur.m).find(([p, v]) => +p !== port && v[0] === cid && v[1] === f);
    if (dup) return toast(`Ese pelo ya está en el puerto ${dup[0]}.`); save(sala.odfs.map(x => x.id === cur.id ? { ...x, m: { ...x.m, [port]: [cid, f] } } : x), `${cur.name} puerto ${port} → ${rdCb(cid)?.name || 'cable'} ${rdFName(rdCb(cid), f)}`, { o: cur.id, p: port }); });
  $('#sl-clr')?.addEventListener('click', () => { const nm = { ...cur.m }; delete nm[port]; save(sala.odfs.map(x => x.id === cur.id ? { ...x, m: nm } : x), `${cur.name} puerto ${port} desconectado`, { o: cur.id, p: port }); });
  $('#sq-ok')?.addEventListener('click', () => { const p0 = +$('#sq-p').value, n = +$('#sq-n').value, c = rdCb($('#sq-c').value), f0 = +$('#sq-f').value - 1; if (!c || !(p0 >= 1) || !(n >= 1) || !(f0 >= 0)) return toast('Revisá los datos.');
    const nm = { ...cur.m }; let k = 0; for (; k < n && p0 + k <= cur.hilos && f0 + k < c.fibers; k++) nm[p0 + k] = [c.id, f0 + k];
    for (const [p, v] of Object.entries(nm)) if ((+p < p0 || +p >= p0 + k) && v[0] === c.id && v[1] >= f0 && v[1] < f0 + k) delete nm[p];
    save(sala.odfs.map(x => x.id === cur.id ? { ...x, m: nm } : x), `${cur.name} puertos ${p0} a ${p0 + k - 1} → ${c.name || 'cable'} pelos ${f0 + 1} a ${f0 + k} (en secuencia)`, { o: cur.id, p: p0 }); });
}
async function rmOltAtModal(o){
  if (!needOnline()) return; let nets = [];
  try { const { data, error } = await sb.from('net_networks').select('id,name,kind,project_id').eq('kind', 'troncal').order('name'); if (error) throw error; nets = data || []; } catch (e){ return toast(errText(e)); }
  if (!nets.length) return toast('No hay redes troncales cargadas (o no tenés acceso).');
  const c = rmOltCfg(o);
  const m = modal(`<h2>🔗 ¿En qué nodo de la troncal está la OLT?</h2><p class="muted sm">Así desde Barrios (FTTH) se llega al gabinete del nodo de la troncal, y al revés.</p>
    <label>Red troncal</label><select id="oa-n"><option value="">—</option>${nets.map(n => `<option value="${esc(n.id)}" ${c.at?.net === n.id ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}</select><label>Nodo</label><select id="oa-e"><option value="">Elegí la red</option></select>
    <div class="row" style="justify-content:space-between;gap:6px;margin-top:10px">${c.at ? '<button class="btn sec" id="oa-clr" style="color:var(--red)">Quitar vínculo</button>' : '<span></span>'}<span class="row" style="gap:6px"><button class="btn sec" id="oa-x">Cancelar</button><button class="btn" id="oa-ok">Guardar</button></span></div>`);
  const load = async () => { const id = $('#oa-n').value; if (!id) return; $('#oa-e').innerHTML = '<option>Cargando…</option>';
    const { data } = await sb.from('net_elements').select('id,name,code').eq('network_id', id).eq('kind', 'nodo').eq('active', true).order('name').limit(2000);
    $('#oa-e').innerHTML = (data || []).map(e => `<option value="${esc(e.id)}" ${c.at?.el === e.id ? 'selected' : ''}>${esc(e.name || e.code)}</option>`).join('') || '<option value="">Sin nodos</option>'; };
  $('#oa-n').onchange = load; if (c.at?.net) load();
  $('#oa-x').onclick = m.close;
  $('#oa-clr')?.addEventListener('click', async () => { m.close(); const x = { ...(o.props?.olt || {}) }; delete x.at; await rmSave(o, { olt: x }, `${rdName(o)}: se quita el vínculo con la troncal`); });
  $('#oa-ok').onclick = async () => { const net = $('#oa-n').value, el = $('#oa-e').value; if (!net || !el) return toast('Elegí la red y el nodo.'); const name = $('#oa-e').selectedOptions[0]?.textContent || '';
    m.close(); await rmSave(o, { olt: { ...(o.props?.olt || {}), at: { net, el, name: rmT(name, 80) } } }, `${rdName(o)}: está en el nodo ${name} de la troncal`); };
}

/* =========================================================
   BOTELLA FTTH · splitters de derivación / atención ("tocá la salida y después la caja")
   ========================================================= */
function rmBotLight(b){
  const c = rdCb(b.cable_id); if (!c) return [];
  const out = []; for (const o of RD.els.filter(e => e.kind === 'olt')){ const cfg = rmOltCfg(o), sala = rmSalaClean(o.props?.sala);
    for (const od of sala.odfs) for (const [p, v] of Object.entries(od.m)){ if (v[0] !== c.id) continue;
      const pon = Object.keys(cfg.pon).find(k => cfg.pon[k]?.odf === `${od.id}/${p}`), tx = pon ? rmN(cfg.pon[pon].tx, cfg.tx) : null;
      const st = o.lat != null && c.path.length > 1 ? havm(c.path[0], rdLL(o)) <= havm(c.path[c.path.length - 1], rdLL(o)) : true, ch = +b.chain_m || 0, km = (st ? ch : Math.max(0, rdLen(c) - ch)) / 1000;
      const nb = RD.els.filter(x => x.kind === 'botella' && x.cable_id === c.id && (st ? (x.chain_m || 0) < ch : (x.chain_m || 0) > ch)).length;
      out.push({ f: v[1], pon, od: od.name, p, v: tx == null ? null : tx - 2 * RM_L.con - km * cfg.km - (nb + 1) * RM_L.fus }); } }
  return out.sort((a, b) => a.f - b.f);
}
function rmBotHTML(b){
  const spl = rmBotSpl(b), ed = rdEdit(), c = rdCb(b.cable_id), light = rmBotLight(b), cajas = RD.els.filter(e => e.kind === 'caja' && e.parent_id === b.id);
  const usedBy = (s, o) => cajas.find(k => k.props?.in?.s === s.id && +k.props.in.o === o);
  let h = `<h3>Splitters en la botella</h3>${spl.map(s => `<div class="rm-card"><div class="rd-row"><b>${esc(s.id)} · ${esc(s.n)}</b><span class="rd-chip">${s.fn === 'ate' ? 'de atención' : 'de derivación'}</span>${s.nm ? `<span class="sm muted">${esc(s.nm)}</span>` : ''}${ed ? `<button class="btn sec small" data-rm="spldel" data-id="${esc(b.id)}" data-s="${esc(s.id)}" style="margin-left:auto;color:var(--red)">Quitar</button>` : ''}</div>
      <div class="sm">Entra por: ${s.in != null && c ? `${rdDot(c, +s.in)} ${esc(rdFName(c, +s.in))}` : '<span class="muted">pelo sin indicar</span>'}</div>
      <div class="rm-ports">${[...Array(rmSplOuts(s)).keys()].map(i => { const o = i + 1, k = usedBy(s, o), pk = RM.pick && RM.pick.b === b.id && RM.pick.s === s.id && RM.pick.o === o;
        return `<button class="${k ? 'u' : ''} ${pk ? 'sel' : ''}" ${ed ? `data-rm="splout" data-id="${esc(b.id)}" data-s="${esc(s.id)}" data-o="${o}"` : k ? `data-rm="go" data-id="${esc(k.id)}"` : ''}>${o}${RM_UNB[s.n] ? (o === 1 ? ' chica' : ' grande') : ''}<small>${k ? esc(rdName(k)) : 'libre'}</small></button>`; }).join('')}</div></div>`).join('') || '<p class="muted sm">Sin splitters cargados. Las cajas toman el pelo directo.</p>'}
    ${ed ? `<div class="rd-row"><button class="btn sec small" data-rm="spladd" data-id="${esc(b.id)}">＋ Splitter</button></div>` : ''}`;
  if (RM.pick && RM.pick.b === b.id){ const cand = RD.els.filter(e => e.kind === 'caja' && e.lat != null && b.lat != null).map(e => ({ e, d: havm(rdLL(b), rdLL(e)) })).filter(x => x.d < 3000).sort((x, y) => (y.e.parent_id === b.id) - (x.e.parent_id === b.id) || x.d - y.d).slice(0, 14);
    const k = usedBy(rmBotSpl(b).find(s => s.id === RM.pick.s) || {}, RM.pick.o);
    h += `<div class="rm-card" style="border-color:#2563EB"><b>Salida ${RM.pick.o} de ${esc(RM.pick.s)}: tocá la caja que alimenta</b><div class="rm-list">${cand.map(x => `<button class="rd-item" data-rm="splto" data-id="${esc(x.e.id)}"><b>${esc(rdName(x.e))}</b><span class="muted sm">a ${Math.round(x.d)} m${x.e.props?.in?.s ? ' · hoy en ' + esc(rdName(rdEl(x.e.parent_id) || {}) + ' ' + x.e.props.in.s + '/' + x.e.props.in.o) : ''}</span></button>`).join('') || '<span class="muted sm">No hay cajas a menos de 3 km.</span>'}</div>
      <div class="rd-row">${k ? `<button class="btn sec small" data-rm="splfree" data-id="${esc(k.id)}" style="color:var(--red)">Liberar la salida</button>` : ''}<button class="btn sec small" data-rm="splcancel">Cancelar</button></div></div>`; }
  if (light.length) h += `<h3>Luz por pelo (desde la sala de la OLT)</h3><div class="rm-list">${light.map(l => `<div class="rd-item" style="grid-template-columns:auto 1fr auto;align-items:center;gap:8px">${rdDot(c, l.f)}<span>${esc(rdFName(c, l.f))} · ${esc(l.od)} p${l.p}${l.pon ? ' · PON ' + esc(l.pon) : ' · <span class="muted">sin PON</span>'}</span>${l.v != null ? `<span class="rm-sem n" title="Potencia que viaja por el pelo antes de los splitters">${rmF(l.v)} dBm</span>` : ''}</div>`).join('')}</div>`;
  else if (c) h += '<p class="muted sm">Para ver qué pelo tiene luz y con cuánta: en la OLT → 🗄 Sala / ODF, conectá los puertos del ODF a este cable.</p>';
  return h;
}
function rmSplAddModal(b){
  const c = rdCb(b.cable_id), spl = rmBotSpl(b), id = 'S' + (Math.max(0, ...spl.map(s => +s.id.slice(1))) + 1);
  const m = modal(`<h2>＋ Splitter en ${esc(rdName(b))}</h2><div class="grid2"><div><label>Tipo</label><select id="sa-n">${[...Object.keys(RM_SPL), ...Object.keys(RM_UNB)].map(k => `<option ${k === '1x8' ? 'selected' : ''}>${k}</option>`).join('')}</select></div><div><label>Función</label><select id="sa-f"><option value="der">Derivación (reparte la señal)</option><option value="ate">Atención (al cliente)</option></select></div></div>
    <label>Nombre (opcional)</label><input id="sa-nm" maxlength="40" placeholder="Ej.: Derivación Av. Freyre">
    <label>Pelo de entrada</label><select id="sa-i"><option value="">— sin indicar —</option>${c ? [...Array(c.fibers).keys()].map(i => `<option value="${i}">${esc(rdFName(c, i))}</option>`).join('') : ''}</select>${!c ? '<p class="muted sm">La botella no está sobre un cable dibujado.</p>' : ''}
    <p class="muted sm">Desbalanceado (ej. 10/90): la salida 1 es la rama chica (10 %) y la 2 la grande.</p><div class="row" style="justify-content:flex-end;gap:6px"><button class="btn sec" id="sa-x">Cancelar</button><button class="btn" id="sa-ok">Agregar</button></div>`);
  $('#sa-x').onclick = m.close;
  $('#sa-ok').onclick = async () => { const s = { id, n: $('#sa-n').value, fn: $('#sa-f').value === 'ate' ? 'ate' : 'der', nm: rmT($('#sa-nm').value, 40), in: $('#sa-i').value === '' ? null : +$('#sa-i').value };
    if (spl.length >= 16) return toast('Máximo 16 splitters por botella.'); m.close(); await rmSave(b, { spl: [...spl, s] }, `${rdName(b)}: se agrega el splitter ${id} ${s.n}${s.in != null && c ? ' en ' + rdFName(c, s.in) : ''}`); };
}
function rmCajaInHTML(k){
  const bot = k.parent_id && rdEl(k.parent_id), inn = k.props?.in, s = bot && inn?.s && rmBotSpl(bot).find(x => x.id === inn.s), c = bot && rdCb(bot.cable_id);
  return `<dt>Entrada</dt><dd>${bot ? `<a href="#" data-rm="go" data-id="${esc(bot.id)}">${esc(rdName(bot))}</a>` : 'sin botella'}${s ? ` · splitter ${esc(s.id)} ${esc(s.n)} salida ${+inn.o}` : inn?.f != null && c ? ` · pelo ${esc(rdFName(c, +inn.f))}` : ''}</dd>`;
}
// ficha como la de UpperX: todo lo que alimenta a la caja / equipo en un vistazo
function rmFichaHTML(e){
  const caja = e.kind === 'ap' ? e.parent_id && rdEl(e.parent_id) : e, P = rmPowerAt(e); if (!caja) return '';
  const np = rdPorts(caja), occ = np - rdFree(caja).length, bot = caja.parent_id && rdEl(caja.parent_id), s = P?.spl, c = bot && rdCb(bot.cable_id), sIn = s && s.in != null && c ? rdFName(c, +s.in) : caja.props?.in?.f != null && c ? rdFName(c, +caja.props.in.f) : '';
  return `<h3>Ficha</h3><dl class="rd-kv"><dt>Servicio</dt><dd>${esc(P?.pon?.srv || '—')}</dd><dt>Equipo</dt><dd>${P?.o ? esc(rdName(P.o)) + (P.sp ? ' · PON ' + esc(P.sp) : ' · <span class="muted">PON sin definir</span>') : '—'}</dd>
    <dt>ODF</dt><dd>${esc(P?.odf || '—')}</dd>${rmCajaInHTML(caja)}<dt>Pelo de entrada</dt><dd>${esc(sIn || '—')}</dd><dt>Caja</dt><dd>${esc(rdName(caja))} · ${occ}/${np} salidas usadas</dd>${e.kind === 'ap' ? `<dt>Salida</dt><dd>${e.port || '—'}</dd>` : ''}</dl>`;
}

/* =========================================================
   PANEL LATERAL · lo que se suma debajo de cada elemento
   ========================================================= */
const rmBtn = (a, id, t, extra = '') => `<button class="btn sec small" data-rm="${a}" data-id="${esc(id)}" ${extra}>${t}</button>`;
function rmHistHTML(id){
  const l = RD.ch.filter(h => h.target_id === id).slice(0, 12); if (!l.length) return '';
  return `<details><summary class="sm muted" style="cursor:pointer">🕓 Historial (${l.length}${l.length === 12 ? '+' : ''})</summary><div style="display:grid;gap:4px;margin-top:6px">${l.map(h => `<div class="rd-item ${h.status === 'pendiente' ? 'pend' : h.status === 'confirmado' ? 'ok' : h.status === 'sin enviar' ? 'pend' : 'rej'}"><span class="sm">${esc(h.descr)}</span><span class="muted sm">${esc(fmtDT(h.created_at))} · ${esc(h.created_name || '')} · ${esc(h.status)}</span></div>`).join('')}</div></details>`;
}
function rmPosteHTML(e){
  const p = e.props || {}, on = RD.els.filter(x => x.props?.poste === e.id), near = RD.els.filter(x => x.id !== e.id && x.kind !== 'poste' && x.props?.poste !== e.id && x.lat != null && e.lat != null && havm(rdLL(e), rdLL(x)) < 6);
  return `<h3>Poste</h3><dl class="rd-kv"><dt>Propiedad</dt><dd>${esc(RM_OWN[p.own] || 'sin dato')}</dd><dt>Material</dt><dd>${esc(p.mat || 'sin dato')}</dd><dt>Altura</dt><dd>${p.h ? esc(String(p.h).replace('.', ',')) + ' m' : 'sin dato'}</dd></dl>
    ${rdEdit() ? `<div>${rmBtn('posteed', e.id, 'Editar datos del poste')}</div>` : ''}
    ${on.length || near.length ? `<h3>Montado en este poste${on.length + near.length > 1 ? ' (tótem)' : ''}</h3>${[...on, ...near].map(x => `<button class="rd-item" data-rm="go" data-id="${esc(x.id)}"><b>${esc(rdName(x))}</b><span class="muted sm">${esc(rmKindTxt(x))}${on.includes(x) ? '' : ' · a menos de 6 m'}</span></button>`).join('')}` : ''}`;
}
function rmProbHTML(e){
  const p = e.props?.prob || {}, pr = RM_PRI[p.pri] || RM_PRI.normal, open = p.st !== 'resuelto', age = p.at ? (Date.now() - new Date(p.at)) / 3600000 : null, late = open && age != null && age > pr[1];
  return `<div class="rm-card" style="border-left:5px solid ${pr[2]}"><div class="rd-row"><b style="color:${pr[2]}">⚠ ${esc(pr[0])}</b><span class="rd-chip ${open ? (late ? 'bad' : 'warn') : 'ok'}">${open ? (late ? 'Vencido' : 'Abierto') : 'Resuelto'}</span>${age != null ? `<span class="muted sm">hace ${age < 48 ? Math.round(age) + ' h' : Math.round(age / 24) + ' días'} · plazo ${pr[1]} h</span>` : ''}</div>
    <div class="sm" style="white-space:pre-wrap">${esc(p.t || 'Sin descripción')}</div>${p.tk ? `<div class="sm">Ticket: <b>${esc(p.tk)}</b> ${rmBtn('probtk', e.id, 'Abrir ticket')}</div>` : ''}${p.res ? `<div class="muted sm">Resuelto ${esc(rdD(p.res))}${p.by ? ' por ' + esc(p.by) : ''}</div>` : ''}
    ${rdEdit() ? `<div class="rd-row">${rmBtn('probst', e.id, open ? '✅ Marcar resuelto' : 'Reabrir')}${rmBtn('probed', e.id, 'Editar')}</div>` : ''}</div>`;
}
function rmElExtra(e){
  const T = rmT1(), ed = rdEdit(); let h = '';
  if (rmSub(e) === 'prob') h += rmProbHTML(e);
  if (e.kind === 'olt') h += rmOltHTML(e);
  if (e.kind === 'botella' && !T) h += rmBotHTML(e);
  if (e.kind === 'caja'){ const P = rmPonOf(e), o = P?.o;
    h += `<dl class="rd-kv"><dt>Tipo</dt><dd>${ed ? `<select data-rmc="ct" data-id="${esc(e.id)}" style="width:auto;margin:0">${Object.entries(RM_CT).map(([k, v]) => `<option value="${k}" ${(e.props?.ct || 'nap') === k ? 'selected' : ''}>${v}</option>`).join('')}</select>` : esc(rmKindTxt(e))}</dd>
      ${o ? `<dt>Puerto PON</dt><dd>${ed ? `<select data-rmc="pon" data-id="${esc(e.id)}" style="width:auto;margin:0"><option value="">${P.sp && P.by !== 'manual' ? 'Automático (' + esc(P.sp) + ', ' + esc(P.by) + ')' : 'Automático'}</option>${rmPonList(o).map(k => `<option value="${k}" ${e.props?.pon === k ? 'selected' : ''}>${k}${rmOltCfg(o).pon[k]?.rama ? ' · rama ' + esc(rmOltCfg(o).pon[k].rama) : ''}</option>`).join('')}</select>` : esc(P.sp || 'sin definir')}</dd>` : ''}</dl>
      ${ed && !T ? `<div>${rmBtn('cajain', e.id, '🔌 Entrada: botella, splitter o pelo')}</div>` : ''}${T ? '' : rmFichaHTML(e) + rmPowerHTML(e)}`; }
  if (e.kind === 'ap') h += `<dl class="rd-kv"><dt>Tipo</dt><dd>${ed ? `<select data-rmc="apt" data-id="${esc(e.id)}" style="width:auto;margin:0">${Object.entries(RM_APT).map(([k, v]) => `<option value="${k}" ${rmApT(e) === k ? 'selected' : ''}>${v}</option>`).join('')}</select>` : esc(rmKindTxt(e))}</dd></dl>${T ? '' : rmFichaHTML(e) + rmPowerHTML(e)}`;
  if (e.kind === 'poste') h += rmPosteHTML(e);
  if (e.kind === 'reserva') h += `<dl class="rd-kv"><dt>Reserva</dt><dd>${e.props?.m ? esc(String(e.props.m)) + ' m de cable' : 'metros sin cargar'} ${ed ? rmBtn('resm', e.id, 'Cargar metros') : ''}</dd></dl>`;
  if (e.kind === 'nodo'){ const cs = rmCablesNear(e); if (cs.length) h += `<h3>Seguir un pelo desde este nodo</h3><div class="rd-row">${cs.map(c => `<button class="btn sec small" data-rm="trace" data-c="${esc(c.id)}" data-id="${esc(e.id)}">🔦 cable ${esc(rmSideOf(e, c) || '')} · ${esc(rmST(c, e))}</button>`).join('')}</div>`; }
  if (e.kind === 'botella' && T && RD.pick != null){ const c = rdCableOf(e); if (c.id) h += `<div><button class="btn small" data-rm="trace" data-c="${esc(c.id)}" data-f="${RD.pick}">🔦 Seguir el pelo ${esc(rdFName(c, RD.pick))} de punta a punta</button></div>`; }
  if (e.props?.poste && e.kind !== 'poste'){ const p = rdEl(e.props.poste); if (p) h += `<div class="sm">📍 Montado en el poste <a href="#" data-rm="go" data-id="${esc(p.id)}">${esc(rdName(p))}</a>${RD.els.filter(x => x.id !== e.id && x.props?.poste === p.id).length ? ' (tótem: ' + RD.els.filter(x => x.id !== e.id && x.props?.poste === p.id).map(x => esc(rdName(x))).join(', ') + ')' : ''}</div>`; }
  if (['ap', 'caja'].includes(e.kind) || (e.kind === 'otro' && rmSub(e) !== 'prob')) h += `<div>${rmBtn('gab', e.id, e.props?.gab ? '🗄 Abrir gabinete' : '🗄 Armar gabinete chico (alimentación, splitter, patchera)')}</div>`;
  const imp = ['nodo', 'botella', 'olt', 'caja'].includes(e.kind) || rmSub(e) === 'prob';
  h += `<div class="rd-row">${imp ? rmBtn('impact', e.id, '⚡ ¿Qué afecta?') : ''}${e.lat != null ? `<a class="btn sec small" href="${rmGmaps(e)}" target="_blank" rel="noopener noreferrer">🧭 Cómo llegar</a>` : ''}${['nodo', 'botella', 'caja', 'olt', 'poste', 'reserva', 'ap'].includes(e.kind) || rmSub(e) === 'cam' ? rmBtn('qr', e.id, '🏷 Etiqueta QR') : ''}${ed ? rmBtn('kind', e.id, '🔁 Cambiar tipo') : ''}</div>`;
  return h + rmHistHTML(e.id);
}
function rmCableExtra(c){
  const T = rmT1(), A = c.a_id && rdEl(c.a_id), B = c.b_id && rdEl(c.b_id);
  let h = `<div class="sm muted">${A && B ? `Desde ${esc(rdName(A))}: <b>${esc(rmST(c, A))}</b> · desde ${esc(rdName(B))}: <b>${esc(rmST(c, B))}</b>` : 'Cable sin elementos en las puntas: unilo a un nodo / OLT para poder seguir sus pelos.'}</div>`;
  h += `<div class="rd-row">${T ? `<button class="btn small" data-rm="trace" data-c="${esc(c.id)}">🔦 Seguir un pelo</button><button class="btn sec small" data-rm="pe" data-c="${esc(c.id)}">📐 Planilla de empalme</button>` : ''}<button class="btn sec small" data-rm="impact" data-id="${esc(c.id)}">⚡ ¿Qué afecta un corte${RM.last && RM.last.c === c.id ? ' en el punto tocado' : ''}?</button></div>`;
  if (T){ const hs = rmHealthy(c, 8); if (hs.length) h += `<h3>Pelos libres más sanos</h3><p class="muted sm">Sin cortes ni derivaciones, ordenados por la atenuación sumada en sus botellas (planilla de empalmes). Sirven para derivar.</p><div class="rd-pick">${hs.map(x => `<button data-rm="trace" data-c="${esc(c.id)}" data-f="${x.f}">${rdDot(c, x.f)}${esc(rdFName(c, x.f))}<small style="margin-left:3px">${x.k ? rmF(x.s, 2) : '—'}</small></button>`).join('')}</div>`; }
  return h + rmHistHTML(c.id);
}
function rmSideExtra(){
  const s = $('#rd-side'); if (!s || !RD.net) return;
  const e = RD.sel && rdEl(RD.sel), c = RD.sel && rdCb(RD.sel);
  const h = c ? rmCableExtra(c) : e ? rmElExtra(e) : rmStatusHTML();
  if (h) s.insertAdjacentHTML('beforeend', `<div style="display:grid;gap:10px">${h}</div>`);
  if (RM.q.length) s.insertAdjacentHTML('afterbegin', `<div class="rm-q">📴 <b>${RM.q.length} cambio${RM.q.length > 1 ? 's' : ''} guardado${RM.q.length > 1 ? 's' : ''} en el teléfono</b><span>${online() ? 'Hay señal:' : 'Se envían solos cuando vuelva la señal.'}</span>${online() ? '<button class="btn small" data-rm="qsend">Enviar ahora</button>' : ''}<button class="btn sec small" data-rm="qsee">Ver</button></div>`);
}

/* ---------- acciones del panel (un solo escucha para todo) ---------- */
async function rmClick(ev){
  const b = ev.target.closest('[data-rm]'); if (!b || !b.closest('#rd-side')) return;
  const a = b.dataset.rm, id = b.dataset.id, e = id && rdEl(id), ed = rdEdit();
  if (b.tagName === 'A') ev.preventDefault();
  switch (a){
    case 'go': return rmGo(id);
    case 'med': return e && rmMedModal(e);
    case 'medlist': return e && rmMedList(e);
    case 'oltcfg': return e && ed && rmOltCfgModal(e);
    case 'sala': return e && rmSalaModal(e);
    case 'oltat': return e && ed && rmOltAtModal(e);
    case 'pon': return e && rmPonModal(e, b.dataset.sp);
    case 'spladd': return e && ed && rmSplAddModal(e);
    case 'spldel': { if (!e || !ed) return; const s = b.dataset.s, us = RD.els.filter(k => k.kind === 'caja' && k.parent_id === e.id && k.props?.in?.s === s);
      if (us.length) return toast(`El splitter alimenta ${us.length} caja${us.length > 1 ? 's' : ''}: primero liberá sus salidas.`);
      return rmSave(e, { spl: rmBotSpl(e).filter(x => x.id !== s) }, `${rdName(e)}: se quita el splitter ${s}`); }
    case 'splout': RM.pick = RM.pick && RM.pick.b === id && RM.pick.s === b.dataset.s && RM.pick.o === +b.dataset.o ? null : { b: id, s: b.dataset.s, o: +b.dataset.o }; return rdSide();
    case 'splcancel': RM.pick = null; return rdSide();
    case 'splto': { const P = RM.pick, bot = P && rdEl(P.b); if (!e || !bot) return; RM.pick = null;
      const prev = RD.els.find(k => k.kind === 'caja' && k.id !== e.id && k.parent_id === bot.id && k.props?.in?.s === P.s && +k.props.in.o === P.o);
      if (prev){ const pp = { ...(prev.props || {}) }; delete pp.in; if (!(await rdApply('el', prev.id, 'upd', { props: pp }, `${rdName(prev)} deja la salida ${P.o} de ${P.s} en ${rdName(bot)}`))) return; }
      await rdApply('el', e.id, 'upd', { parent_id: bot.id, props: { ...(rdEl(e.id).props || {}), in: { s: P.s, o: P.o } } }, `${rdName(e)} se alimenta de ${rdName(bot)} · splitter ${P.s} salida ${P.o}`); RD.sel = bot.id; return rdSide(); }
    case 'splfree': { if (!e) return; const pp = { ...(e.props || {}) }; delete pp.in; RM.pick = null; return rdApply('el', e.id, 'upd', { props: pp }, `${rdName(e)} deja la salida del splitter`); }
    case 'cajain': return e && ed && rmCajaInModal(e);
    case 'impact': { const t = e || rdCb(id); if (!t) return; return rmImpactModal(t, RM.last && RM.last.c === id ? RM.last.ll : null); }
    case 'trace': { const c = rdCb(b.dataset.c); if (!c) return; return rmTraceModal({ c, n: e || null, f: b.dataset.f != null ? +b.dataset.f : undefined }); }
    case 'qr': return e && rmLabels([e]);
    case 'pe': { const c = rdCb(b.dataset.c); if (!c) return; try { await needLib('pe'); } catch (er){ return toast(errText(er)); } return peDesdeRed(c); }
    case 'kind': return e && ed && rmKindModal(e);
    case 'gab': { if (!e) return; try { await needLib('gab'); } catch (er){ return toast(errText(er)); } return gabOpen(e.id); }
    case 'probst': { if (!e || !ed) return; const p = { ...(e.props?.prob || {}) }, open = p.st !== 'resuelto'; if (open){ p.st = 'resuelto'; p.res = new Date().toISOString(); p.by = me?.full_name || ''; } else { p.st = 'abierto'; delete p.res; delete p.by; }
      return rmSave(e, { prob: p }, `${rdName(e)}: problema ${open ? 'resuelto' : 'reabierto'}`); }
    case 'probed': return e && ed && rmProbModal(e);
    case 'probtk': return e && rmTicketOpen(e.props?.prob?.tk);
    case 'posteed': return e && ed && rmPosteModal(e);
    case 'resm': { if (!e || !ed) return; const m = modal(`<h2>Reserva ${esc(rdName(e))}</h2><label>Metros de cable en la reserva</label><input id="rs-m" type="number" min="0" max="2000" value="${esc(e.props?.m || '')}"><div class="row" style="justify-content:flex-end;gap:6px;margin-top:10px"><button class="btn sec" id="rs-x">Cancelar</button><button class="btn" id="rs-ok">Guardar</button></div>`);
      $('#rs-x').onclick = m.close; $('#rs-ok').onclick = async () => { const v = Math.round(rmN($('#rs-m').value, 0)); if (v < 0 || v > 2000) return toast('Entre 0 y 2000 m.'); m.close(); await rmSave(e, { m: v }, `${rdName(e)}: reserva de ${v} m`); }; return; }
    case 'qsend': return rmFlush(false);
    case 'qsee': return rdTray();
    case 'stat': return rmStatList(b.dataset.k);
    case 'bom': return rmBom();
    case 'kmz': return rmKmz();
    case 'lbls': return rmLabelsPick();
    case 'probs': return rmStatList('prob');
  }
}
async function rmChange(ev){
  const s = ev.target.closest('[data-rmc]'); if (!s || !s.closest('#rd-side')) return; const e = rdEl(s.dataset.id); if (!e || !rdEdit()) return;
  const k = s.dataset.rmc, v = s.value;
  if (k === 'ct') return rmSave(e, { ct: RM_CT[v] ? v : 'nap' }, `${rdName(e)}: tipo ${RM_CT[v] || v}`);
  if (k === 'apt') return rmSave(e, { t: RM_APT[v] ? v : 'ap' }, `${rdName(e)}: pasa a ${RM_APT[v] || v}`);
  if (k === 'pon'){ const pp = { ...(e.props || {}) }; if (v && rmPonOk(rmOltOf(e), v)) pp.pon = v; else delete pp.pon; return rdApply('el', e.id, 'upd', { props: pp }, `${rdName(e)}: puerto PON ${v || 'automático'}`); }
}

/* ---------- formularios ---------- */
function rmMedModal(e){
  const P = rmPowerAt(e);
  const m = modal(`<h2>📶 Medición en ${esc(rdName(e))}</h2><p class="muted sm">Medí con el power meter en ${e.kind === 'ap' ? 'el conector del equipo' : 'una salida de la caja'}.${P ? ` Lo esperado es <b>${rmF(P.out)} dBm</b>.` : ''}</p>
    <div class="grid2"><div><label>Potencia (dBm)</label><input id="md-v" inputmode="decimal" placeholder="Ej.: -21,4"></div><div><label>Longitud de onda</label><select id="md-l"><option>1490</option><option>1550</option><option>1310</option></select></div></div>
    <label>Nota (opcional)</label><input id="md-n" maxlength="80" placeholder="Ej.: salida 3, después de limpiar el conector"><div class="err" id="md-e"></div>
    <div class="row" style="justify-content:flex-end;gap:6px"><button class="btn sec" id="md-x">Cancelar</button><button class="btn" id="md-ok">Guardar</button></div>`);
  $('#md-x').onclick = m.close;
  $('#md-ok').onclick = async () => { const v = rmN($('#md-v').value.replace('−', '-')); if (v == null || v < -50 || v > 15) return void ($('#md-e').textContent = 'Poné un valor entre −50 y +15 dBm.');
    const med = [...rmMed(e), { d: new Date().toISOString(), v: Math.round(v * 100) / 100, l: +$('#md-l').value, by: rmT(me?.full_name, 60), n: rmT($('#md-n').value, 80) }].slice(-6);
    m.close(); await rmSave(e, { med }, `${rdName(e)}: medición ${rmF(v)} dBm a ${$('#md-l').value} nm${P ? ' (esperado ' + rmF(P.out) + ')' : ''}`); };
}
function rmMedList(e){ const l = rmMed(e).slice().reverse(), m = modal(`<h2>Mediciones · ${esc(rdName(e))}</h2><div class="rm-list">${l.map(x => `<div class="rd-item"><span><span class="rm-sem ${rmSem(+x.v)}">${rmF(+x.v)} dBm</span> a ${esc(x.l || '')} nm</span><span class="muted sm">${esc(fmtDT(x.d))} · ${esc(x.by || '')}${x.n ? ' · ' + esc(x.n) : ''}</span></div>`).join('')}</div><div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn sec" id="ml-x">Cerrar</button></div>`); $('#ml-x').onclick = m.close; }
function rmCajaInModal(k){
  const bots = RD.els.filter(b => b.kind === 'botella' && b.lat != null && k.lat != null).map(b => ({ b, d: havm(rdLL(k), rdLL(b)) })).sort((x, y) => x.d - y.d).slice(0, 20);
  let bid = k.parent_id && rdEl(k.parent_id)?.kind === 'botella' ? k.parent_id : bots[0]?.b.id || '';
  const m = modal(`<h2>🔌 Entrada de ${esc(rdName(k))}</h2><label>Botella</label><select id="ci-b">${bots.map(x => `<option value="${esc(x.b.id)}" ${x.b.id === bid ? 'selected' : ''}>${esc(rdName(x.b))} · a ${Math.round(x.d)} m</option>`).join('')}</select><label>Se alimenta de</label><select id="ci-s"></select>
    <p class="muted sm">Si es una salida de splitter, la potencia descuenta ese splitter. Si es un pelo directo, solo la fusión.</p><div class="row" style="justify-content:flex-end;gap:6px"><button class="btn sec" id="ci-x">Cancelar</button><button class="btn" id="ci-ok">Guardar</button></div>`);
  const fill = () => { bid = $('#ci-b').value; const b = rdEl(bid), c = b && rdCb(b.cable_id), spl = b ? rmBotSpl(b) : [], cur = k.props?.in || {};
    const busy = (s, o) => RD.els.find(x => x.kind === 'caja' && x.id !== k.id && x.parent_id === bid && x.props?.in?.s === s && +x.props.in.o === o);
    $('#ci-s').innerHTML = `<option value="">Sin indicar (solo cuelga de la botella)</option>${spl.flatMap(s => [...Array(rmSplOuts(s)).keys()].map(i => { const o = i + 1, u = busy(s.id, o); return `<option value="s:${s.id}:${o}" ${u ? 'disabled' : ''} ${cur.s === s.id && +cur.o === o && k.parent_id === bid ? 'selected' : ''}>Splitter ${esc(s.id)} ${esc(s.n)} · salida ${o}${u ? ' (ocupada: ' + esc(rdName(u)) + ')' : ''}</option>`; })).join('')}${c ? [...Array(c.fibers).keys()].map(i => `<option value="f:${i}" ${cur.f === i && k.parent_id === bid ? 'selected' : ''}>Pelo directo ${esc(rdFName(c, i))}</option>`).join('') : ''}`; };
  $('#ci-b').onchange = fill; fill(); $('#ci-x').onclick = m.close;
  $('#ci-ok').onclick = async () => { const v = $('#ci-s').value, pp = { ...(k.props || {}) }; delete pp.in;
    if (v.startsWith('s:')){ const [, s, o] = v.split(':'); pp.in = { s, o: +o }; } else if (v.startsWith('f:')) pp.in = { f: +v.slice(2) };
    m.close(); await rdApply('el', k.id, 'upd', { parent_id: bid || null, props: pp }, `${rdName(k)}: entrada desde ${rdName(rdEl(bid) || {})}${pp.in?.s ? ' splitter ' + pp.in.s + ' salida ' + pp.in.o : pp.in?.f != null ? ' pelo directo' : ''}`); };
}
function rmProbFields(p = {}){ return `<label>¿Qué pasa?</label><textarea id="pb-t" maxlength="300" rows="3" placeholder="Ej.: cable caído por poda, poste quebrado, caja abierta">${esc(p.t || '')}</textarea>
  <div class="grid2"><div><label>Prioridad</label><select id="pb-p">${Object.entries(RM_PRI).map(([k, v]) => `<option value="${k}" ${(p.pri || 'normal') === k ? 'selected' : ''}>${v[0]} (${v[1]} h)</option>`).join('')}</select></div><div><label>N° de ticket (opcional)</label><input id="pb-k" maxlength="30" value="${esc(p.tk || '')}"></div></div>`; }
const rmProbRead = (p = {}) => ({ ...p, t: rmT($('#pb-t').value, 300), pri: RM_PRI[$('#pb-p').value] ? $('#pb-p').value : 'normal', tk: rmT($('#pb-k').value, 30).replace(/[^\w\-\/. ]/g, ''), st: p.st || 'abierto', at: p.at || new Date().toISOString() });
function rmProbModal(e){ const m = modal(`<h2>⚠ Problema ${esc(rdName(e))}</h2>${rmProbFields(e.props?.prob)}<div class="row" style="justify-content:flex-end;gap:6px;margin-top:10px"><button class="btn sec" id="pe-x">Cancelar</button><button class="btn" id="pe-ok">Guardar</button></div>`);
  $('#pe-x').onclick = m.close; $('#pe-ok').onclick = async () => { const p = rmProbRead(e.props?.prob || {}); if (!p.t) return toast('Describí el problema.'); m.close(); await rmSave(e, { prob: p }, `${rdName(e)}: problema actualizado (${RM_PRI[p.pri][0]})`); }; }
function rmPosteFields(p = {}){ return `<div class="grid2"><div><label>Propiedad</label><select id="po-o">${Object.entries(RM_OWN).map(([k, v]) => `<option value="${k}" ${(p.own || 'propio') === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div><div><label>Material</label><select id="po-m">${['', 'Hormigón', 'Madera', 'Metálico', 'Columna de alumbrado'].map(x => `<option ${x === (p.mat || '') ? 'selected' : ''} value="${x}">${x || '—'}</option>`).join('')}</select></div></div>
  <label>Altura (m)</label><input id="po-h" inputmode="decimal" value="${p.h ? esc(String(p.h).replace('.', ',')) : ''}" placeholder="Ej.: 9">`; }
const rmPosteRead = () => { const h = rmN($('#po-h').value); return { own: RM_OWN[$('#po-o').value] ? $('#po-o').value : 'propio', mat: rmT($('#po-m').value, 30), h: h != null && h > 0 && h < 40 ? h : null }; };
function rmPosteModal(e){ const m = modal(`<h2>Poste ${esc(rdName(e))}</h2>${rmPosteFields(e.props)}<div class="row" style="justify-content:flex-end;gap:6px;margin-top:10px"><button class="btn sec" id="ps-x">Cancelar</button><button class="btn" id="ps-ok">Guardar</button></div>`);
  $('#ps-x').onclick = m.close; $('#ps-ok').onclick = async () => { const p = rmPosteRead(); m.close(); await rmSave(e, p, `${rdName(e)}: datos del poste`); }; }
async function rmTicketOpen(tk){
  if (!tk) return; if (!needOnline()) return;
  const { data, error } = await sb.from('tickets').select('id,ext_no,status,site_name').eq('ext_no', String(tk)).limit(5); if (error) return toast(errText(error));
  if (!data?.length) return toast(`No encuentro el ticket ${tk} en la ticketera de la app.`);
  if (data.length === 1){ location.hash = '#/tickets/' + data[0].id; return; }
  const m = modal(`<h2>Ticket ${esc(tk)}</h2><div class="rm-list">${data.map(t => `<a class="rd-item" href="#/tickets/${esc(t.id)}"><b>${esc(t.site_name || '')}</b><span class="muted sm">${esc(t.status)}</span></a>`).join('')}</div><div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn sec" id="tq-x">Cerrar</button></div>`); $('#tq-x').onclick = m.close;
}
// campos extra al agregar un elemento (se llaman desde rdAdd en red.js)
function rmAddFields(kind, ll){
  let h = '';
  if (kind === 'ap') h += `<label>Tipo de equipo</label><select id="rx-apt">${Object.entries(RM_APT).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>`;
  if (kind === 'caja') h += `<label>Tipo de caja</label><select id="rx-ct">${Object.entries(RM_CT).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>`;
  if (kind === 'poste') h += rmPosteFields();
  if (kind === 'prob') h += rmProbFields();
  if (kind === 'reserva') h += '<label>Metros de cable en la reserva</label><input id="rx-m" type="number" min="0" max="2000" placeholder="Ej.: 30">';
  if (['botella', 'caja', 'reserva'].includes(kind)){ const ps = RD.els.filter(e => e.kind === 'poste' && e.lat != null).map(e => ({ e, d: havm(ll, rdLL(e)) })).filter(x => x.d < 30).sort((a, b) => a.d - b.d);
    if (ps.length) h += `<label>Montado en el poste</label><select id="rx-po"><option value="">— no —</option>${ps.map((x, i) => `<option value="${esc(x.e.id)}" ${i === 0 && x.d < 10 ? 'selected' : ''}>${esc(rdName(x.e))} · a ${Math.round(x.d)} m</option>`).join('')}</select>`; }
  return h;
}
function rmAddRead(kind, d){
  if (kind === 'ap') d.props.t = RM_APT[$('#rx-apt')?.value] ? $('#rx-apt').value : 'ap';
  if (kind === 'caja') d.props.ct = RM_CT[$('#rx-ct')?.value] ? $('#rx-ct').value : 'nap';
  if (kind === 'poste') Object.assign(d.props, rmPosteRead());
  if (kind === 'prob'){ d.props.prob = rmProbRead(); if (!d.props.prob.t) return 'Describí el problema.'; }
  if (kind === 'reserva'){ const v = rmN($('#rx-m')?.value); if (v != null && v >= 0 && v <= 2000) d.props.m = Math.round(v); }
  const po = $('#rx-po')?.value, p = po && rdEl(po); if (p){ d.props.poste = p.id; if (!d.cable_id){ d.lat = +p.lat; d.lng = +p.lng; } }
  return '';
}

/* =========================================================
   MAPA · dibujo con capas, tótems y potencia; herramientas de campo
   ========================================================= */
function rmLayers(){ if (!RM.hide){ try { RM.hide = new Set(JSON.parse(localStorage.getItem('ia_rmlay') || '[]')); } catch { RM.hide = new Set(); } } return RM.hide; }
const rmLayOf = e => e.kind === 'otro' ? (rmSub(e) === 'prob' ? 'prob' : 'otro') : e.kind;
const RM_LAYS = [['ap', 'AP / clientes'], ['caja', 'Cajas'], ['botella', 'Botellas'], ['poste', 'Postes'], ['reserva', 'Reservas'], ['prob', 'Problemas'], ['otro', 'Cámaras y otros'], ['drop', 'Drops / acometidas'], ['lbl', 'Nombres en el mapa'], ['pw', 'Colorear equipos por potencia (calcula)']];
const rmShow = k => k === 'pw' ? rmLayers().has('pw+') : !rmLayers().has(k);
function rmIcon(e, dx){
  let ic;
  if (rmSub(e) === 'prob'){ const p = e.props?.prob || {}, col = p.st === 'resuelto' ? '#15803D' : (RM_PRI[p.pri] || RM_PRI.normal)[2];
    ic = L.divIcon({ className: '', iconSize: [20, 18], iconAnchor: [10, 9], html: `<div class="rd-mk${RD.sel === e.id ? ' sel' : ''}" style="width:20px;height:18px;background:${col};clip-path:polygon(50% 0,100% 100%,0 100%);box-shadow:none;font-size:11px;padding-top:4px">!</div>` }); }
  else if (rmSub(e) === 'cam') ic = L.divIcon({ className: '', iconSize: [14, 14], iconAnchor: [7, 7], html: `<div class="rd-mk${RD.sel === e.id ? ' sel' : ''}" style="width:14px;height:14px;background:#475569;border-radius:2px;font-size:9px">C</div>` });
  else if (e.kind === 'poste') ic = L.divIcon({ className: '', iconSize: [9, 9], iconAnchor: [4.5, 4.5], html: `<div class="rd-mk${RD.sel === e.id ? ' sel' : ''}" style="width:9px;height:9px;background:${e.props?.own && e.props.own !== 'propio' ? '#fff' : '#5C6F7C'};border:2px solid #5C6F7C;border-radius:50%"></div>` });
  else if (e.kind === 'ap' && (rmApT(e) !== 'ap' || rmShow('pw'))){ const z = RD.map.getZoom(), w = z < 14 ? 9 : 13, pw = rmShow('pw') ? rmPowCached(e) : null, m = rmLastMed(e), v = m ? +m.v : pw;
    const col = rmShow('pw') && v != null ? { ok: '#15803D', warn: '#D97706', bad: '#DC2626' }[rmSem(v)] : { ont: '#2563EB', cctv: '#7C3AED', eq: '#5C6F7C' }[rmApT(e)] || '#0B7A75';
    ic = L.divIcon({ className: '', iconSize: [w, w], iconAnchor: [w / 2, w / 2], html: `<div class="rd-mk${RD.sel === e.id ? ' sel' : ''}${rdPend(e.id) ? ' pend' : ''}" style="width:${w}px;height:${w}px;background:${col};border-radius:${rmApT(e) === 'ont' ? '3px' : '50%'}"></div>` }); }
  else ic = rdIcon(e);
  if (dx){ const a = ic.options.iconAnchor || [0, 0]; ic.options.iconAnchor = [a[0] - dx, a[1]]; }
  return ic;
}
// potencia esperada (con caché: recalcular todo el recorrido por cable es costoso)
function rmPowCached(e){
  const sig = (RD.ch[0]?.id || '') + ':' + RD.els.length + ':' + RD.cbs.length + ':' + RM.q.length;
  if (RM.pwSig !== sig){ RM.pwSig = sig; RM.pw = new Map(); }
  const k = e.kind === 'ap' ? e.parent_id : e.id; if (!k) return null;
  if (!RM.pw.has(k)){ const P = rmPowerAt(rdEl(k)); RM.pw.set(k, P ? P.out : null); }
  const v = RM.pw.get(k); if (v == null) return null;
  return e.kind === 'ap' ? v - RM_L.con : v;
}
function rdDraw(){
  if (!RD.map) return; RD.lay.clearLayers(); const z = RD.map.getZoom(), T = RD.net.kind === 'troncal';
  for (const c of RD.cbs){ if (c.path.length < 2 || (c.kind === 'drop' && !rmShow('drop'))) continue; const ll = c.path.map(p => [p[1], p[0]]), sel = RD.sel === c.id;
    const col = c.kind === 'drop' ? '#5C6F7C' : c.fibers >= 48 ? '#1D4ED8' : '#EA7A0C';
    L.polyline(ll, { color: '#fff', weight: sel ? 10 : 7, opacity: .9, interactive: false }).addTo(RD.lay);
    L.polyline(ll, { color: sel ? '#2563EB' : col, weight: c.kind === 'drop' ? 2 : 4, dashArray: c.kind === 'subterraneo' ? '8 6' : null, interactive: false }).addTo(RD.lay);
    L.polyline(ll, { color: '#000', weight: 18, opacity: 0 }).on('click', ev => { L.DomEvent.stopPropagation(ev); rdCableClick(c, ev.latlng); }).addTo(RD.lay); }
  if (!T) for (const e of RD.els){ const p = e.parent_id && rdEl(e.parent_id); if (!p || p.kind === 'olt' || e.lat == null || p.lat == null || !rmShow(rmLayOf(e))) continue;
    L.polyline([[p.lat, p.lng], [e.lat, e.lng]], { color: e.kind === 'ap' ? '#93A6B2' : '#EA7A0C', weight: e.kind === 'ap' ? 1.2 : 2, interactive: false }).addTo(RD.lay); }
  if (RD.light){ const pl = rdPathUp(rdEl(RD.light)); if (pl.length > 1){ L.polyline(pl, { color: '#FACC15', weight: 9, opacity: .85, interactive: false }).addTo(RD.lay); L.polyline(pl, { color: '#12222E', weight: 1.5, dashArray: '5 5', interactive: false }).addTo(RD.lay); } }
  const order = { reserva: 0, poste: 0, otro: 1, ap: 1, caja: 2, botella: 3, olt: 4, nodo: 4 };
  // tótem: varios elementos en el mismo poste o en el mismo punto se abren en abanico al acercarse
  const grp = new Map(); if (z >= 16) for (const e of RD.els){ if (e.lat == null || e.kind === 'poste') continue; const k = e.props?.poste && rdEl(e.props.poste) ? 'p' + e.props.poste : (+e.lat).toFixed(5) + ',' + (+e.lng).toFixed(5); if (!grp.has(k)) grp.set(k, []); grp.get(k).push(e.id); }
  const off = id => { for (const l of grp.values()) if (l.length > 1){ const i = l.indexOf(id); if (i >= 0) return (i - (l.length - 1) / 2) * 18; } return 0; };
  const lab = rmShow('lbl');
  for (const e of [...RD.els].sort((a, b) => (order[a.kind] ?? 0) - (order[b.kind] ?? 0))){ if (e.lat == null || (!rmShow(rmLayOf(e)) && RD.sel !== e.id)) continue;
    const mv = RD.tool === 'move';
    const m = L.marker([e.lat, e.lng], { icon: rmIcon(e, off(e.id)), draggable: mv, zIndexOffset: (order[e.kind] ?? 0) * 100 + (rmSub(e) === 'prob' ? 900 : 0), keyboard: false }).addTo(RD.lay);
    m.on('click', ev => { L.DomEvent.stopPropagation(ev); if (RD.tool.startsWith('m:')) return rmMapTool({ latlng: L.latLng(e.lat, e.lng) }); if (RD.tool === 'del') return rdDel('el', e); if (RD.tool === 'cable') return rdMapClick({ latlng: L.latLng(e.lat, e.lng) }); RD.sel = e.id; RM.pick = RM.pick && RM.pick.b === e.id ? RM.pick : null; if (RD.light && RD.light !== e.id) RD.light = null; rdDraw(); rdSide(); });
    if (mv) m.on('dragend', () => rdMoved(e, m.getLatLng()));
    const lb = lab && (e.kind === 'nodo' || e.kind === 'olt' ? z >= 9 : e.kind === 'botella' ? z >= 14 : e.kind === 'caja' ? z >= 15 : e.kind === 'ap' ? z >= 17 : rmSub(e) === 'prob' ? z >= 13 : false);
    if (lb) m.bindTooltip(esc(e.kind === 'nodo' ? (e.name || e.code || '') : rdName(e)), { permanent: true, direction: 'top', offset: [off(e.id), -9], className: 'rd-lab' });
    else m.bindTooltip(esc(rdName(e)) + (e.kind !== 'nodo' ? ' · ' + esc(rmKindTxt(e)) : ''), { direction: 'top', offset: [off(e.id), -9], className: 'rd-lab' }); }
  if (RD.draw && RD.draw.length){ L.polyline(RD.draw.map(p => [p[1], p[0]]), { color: '#2563EB', weight: 4, dashArray: '6 6', interactive: false }).addTo(RD.lay); RD.draw.forEach(p => L.circleMarker([p[1], p[0]], { radius: 4, color: '#2563EB', fillOpacity: 1, interactive: false }).addTo(RD.lay)); }
  rmDrawOvl();
}
function rmDrawOvl(){
  if (!RD.map) return; if (!RM.ovl || !RD.map.hasLayer(RM.ovl)) RM.ovl = L.layerGroup().addTo(RD.map); RM.ovl.clearLayers();
  const M = RM.meas; if (M && M.pts.length){ const ll = M.pts.map(p => [p[1], p[0]]);
    if (M.mode === 'area' && ll.length > 2) L.polygon(ll, { color: '#0B7A75', weight: 3, fillOpacity: .15, interactive: false }).addTo(RM.ovl); else L.polyline(ll, { color: '#0B7A75', weight: 3, dashArray: '6 5', interactive: false }).addTo(RM.ovl);
    ll.forEach(p => L.circleMarker(p, { radius: 4, color: '#0B7A75', fillColor: '#fff', fillOpacity: 1, weight: 2, interactive: false }).addTo(RM.ovl)); }
  if (RM.pin){ L.marker([RM.pin[1], RM.pin[0]], { icon: L.divIcon({ className: '', iconSize: [16, 16], iconAnchor: [8, 8], html: '<div class="rm-pin"></div>' }), interactive: false }).addTo(RM.ovl);
    (RM.pinTo || []).forEach(t => L.polyline([[RM.pin[1], RM.pin[0]], [t.lat, t.lng]], { color: '#0B7A75', weight: 2, dashArray: '4 5', interactive: false }).addTo(RM.ovl)); }
}
function rmArea(pts){ if (pts.length < 3) return 0; const R = 6371008.8, r = Math.PI / 180; let s = 0;
  for (let i = 0; i < pts.length; i++){ const a = pts[i], b = pts[(i + 1) % pts.length]; s += (b[0] - a[0]) * r * (2 + Math.sin(a[1] * r) + Math.sin(b[1] * r)); }
  return Math.abs(s * R * R / 2); }
function rmMeasTxt(){ const M = RM.meas; if (!M) return ''; const per = M.pts.length > 1 ? cumOf(M.mode === 'area' && M.pts.length > 2 ? [...M.pts, M.pts[0]] : M.pts).pop() : 0;
  if (M.mode === 'area'){ const a = rmArea(M.pts); return `Área: ${a >= 10000 ? rmF(a / 10000, 2) + ' ha' : Math.round(a).toLocaleString('es-AR') + ' m²'} · perímetro ${per >= 1000 ? rmF(per / 1000, 3) + ' km' : Math.round(per) + ' m'}`; }
  return `Distancia: ${per >= 1000 ? rmF(per / 1000, 3) + ' km' : Math.round(per) + ' m'} (${M.pts.length} puntos)`; }
function rmMapTool(ev){
  const ll = [+ev.latlng.lng.toFixed(6), +ev.latlng.lat.toFixed(6)];
  if (RD.tool === 'm:dist' || RD.tool === 'm:area'){ (RM.meas ||= { mode: RD.tool === 'm:area' ? 'area' : 'dist', pts: [] }).pts.push(ll); rdBar(); rmDrawOvl(); return; }
  if (RD.tool === 'm:fact'){ RD.tool = 'sel'; rdBar(); return rmFactAt(ll); }
}
const _rdMapClick = rdMapClick;
rdMapClick = function(ev){ if (RD.tool && RD.tool.startsWith('m:')) return rmMapTool(ev); return _rdMapClick(ev); };
const _rdCableClick = rdCableClick;
rdCableClick = function(c, latlng){ RM.last = { c: c.id, ll: [latlng.lng, latlng.lat] }; if (RD.tool && RD.tool.startsWith('m:')) return rmMapTool({ latlng }); return _rdCableClick(c, latlng); };
const _rdBar = rdBar;
rdBar = function(){
  _rdBar();
  let box = $('#rm-tools'); const row = $('#rd-tools')?.parentElement; if (!row) return;
  if (!box){ box = document.createElement('div'); box.id = 'rm-tools'; box.className = 'rm-tools'; row.insertBefore(box, $('#rd-cnt')); }
  const tl = [['find', '🔎 Buscar'], ['coord', '📍 Coordenada'], ['m:dist', '📏 Distancia'], ['m:area', '⬛ Área'], ['gps', RM.gpsW != null ? '🛰 GPS ✓' : '🛰 Mi ubicación'], ['m:fact', rmT1() ? '🧵 Pelos libres cerca' : '🏠 Factibilidad'], ['lay', '🗂 Capas'], ['scan', '📷 QR']];
  box.innerHTML = tl.map(([k, t]) => `<button data-mt="${k}" class="${RD.tool === k || (k === 'gps' && RM.gpsW != null) ? 'on' : ''}">${t}</button>`).join('');
  box.querySelectorAll('[data-mt]').forEach(b => b.onclick = () => rmTool(b.dataset.mt));
  const h = $('#rd-hint'); if (!h) return;
  if (RD.tool === 'm:dist' || RD.tool === 'm:area'){ h.classList.remove('hidden'); h.innerHTML = `<span>${RM.meas?.pts.length ? esc(rmMeasTxt()) : RD.tool === 'm:area' ? 'Tocá los vértices del área' : 'Tocá los puntos a medir'}</span><button id="rm-mz">Deshacer</button><button id="rm-mc">Copiar</button><button id="rm-mx">Terminar</button>`;
    $('#rm-mz').onclick = () => { RM.meas?.pts.pop(); rdBar(); rmDrawOvl(); }; $('#rm-mc').onclick = () => rmCopy(rmMeasTxt()); $('#rm-mx').onclick = () => { RM.meas = null; RD.tool = 'sel'; rdBar(); rmDrawOvl(); }; }
  else if (RD.tool === 'm:fact'){ h.classList.remove('hidden'); h.innerHTML = `<span>Tocá en el mapa dónde hace falta el servicio</span><button id="rm-fx">Cancelar</button>`; $('#rm-fx').onclick = () => { RD.tool = 'sel'; rdBar(); }; }
};
function rmTool(k){
  if (k.startsWith('m:')){ const same = RD.tool === k; RM.meas = null; RD.tool = same ? 'sel' : k; RD.draw = null; rdBar(); rmDrawOvl(); return; }
  if (k === 'find') return rmFind(); if (k === 'coord') return rmCoordModal(); if (k === 'gps') return RM.gpsW != null ? rmGpsOff() : rmGpsOn();
  if (k === 'lay') return rmLayModal(); if (k === 'scan') return rmScan();
}
function rmFind(){
  const m = modal(`<h2>🔎 Buscar en la red</h2><input id="fd-q" maxlength="60" placeholder="Código, nombre, dirección o cable" autocomplete="off"><div class="rm-list" id="fd-r" style="margin-top:8px"></div><div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn sec" id="fd-x">Cerrar</button></div>`);
  const run = () => { const q = rdNorm($('#fd-q').value); if (q.length < 2){ $('#fd-r').innerHTML = '<span class="muted sm">Escribí al menos 2 letras.</span>'; return; }
    const hit = [...RD.els.filter(e => rdNorm(e.code).includes(q) || rdNorm(e.name).includes(q)), ...RD.cbs.filter(c => rdNorm(c.name).includes(q))].slice(0, 40);
    $('#fd-r').innerHTML = hit.map(x => `<button class="rd-item" data-f="${esc(x.id)}"><b>${esc(x.path ? x.name || 'cable' : rdName(x))}</b><span class="muted sm">${esc(x.path ? 'Cable · ' + x.fibers + ' pelos' : rmKindTxt(x) + (x.name && x.code ? ' · ' + x.name : ''))}</span></button>`).join('') || '<span class="muted sm">Sin resultados.</span>';
    $('#fd-r').querySelectorAll('[data-f]').forEach(b => b.onclick = () => { m.close(); rmGo(b.dataset.f); }); };
  $('#fd-q').oninput = run; $('#fd-x').onclick = m.close; setTimeout(() => $('#fd-q')?.focus(), 50);
}
// "-31.6345, -60.7123" · "-31,6345 -60,7123" · enlace de Google Maps · 31°38'12.3"S 60°42'05.1"W
function rmParseCoord(s){
  s = String(s || '').trim().slice(0, 400); if (!s) return null; let la, lo, m;
  if ((m = /@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/.exec(s)) || (m = /[?&](?:q|query|destination|ll|center)=(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/.exec(s)) || (m = /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/.exec(s))){ la = +m[1]; lo = +m[2]; }
  else if (/[°º'′"″]/.test(s)){ const re = /(\d{1,3})\s*[°º]\s*(?:(\d{1,2}(?:[.,]\d+)?)\s*['′]\s*)?(?:(\d{1,2}(?:[.,]\d+)?)\s*(?:"|″|''))?\s*([NSEWO])?/gi, v = []; let x;
    while ((x = re.exec(s)) && v.length < 2){ let d = +x[1] + (+(x[2] || '0').replace(',', '.')) / 60 + (+(x[3] || '0').replace(',', '.')) / 3600; if (/[SWO]/i.test(x[4] || '')) d = -d; v.push({ d, h: (x[4] || '').toUpperCase() }); }
    if (v.length === 2){ if (/[EWO]/.test(v[0].h)){ lo = v[0].d; la = v[1].d; } else { la = v[0].d; lo = v[1].d; } } }
  else { const t = s.replace(/(-?\d+),(\d+)(?=\s|;|$)/g, '$1.$2').replace(/;/g, ' '), n = t.match(/-?\d+(?:\.\d+)?/g); if (n && n.length === 2){ la = +n[0]; lo = +n[1]; } }
  if (!Number.isFinite(la) || !Number.isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180) return null;
  return [+lo.toFixed(6), +la.toFixed(6)];
}
function rmCoordModal(){
  const m = modal(`<h2>📍 Ir a una coordenada</h2><input id="co-v" maxlength="400" placeholder="-31.6345, -60.7123  ·  enlace de Google Maps  ·  31°38'12&quot;S 60°42'05&quot;W"><div class="err" id="co-e"></div>
    <p class="muted sm">También sirve pegar el enlace que te mandan por WhatsApp desde Google Maps.</p><div class="row" style="justify-content:flex-end;gap:6px"><button class="btn sec" id="co-x">Cerrar</button><button class="btn" id="co-ok">Ir</button></div>`);
  $('#co-x').onclick = m.close; setTimeout(() => $('#co-v')?.focus(), 50);
  $('#co-ok').onclick = () => { const ll = rmParseCoord($('#co-v').value); if (!ll) return void ($('#co-e').textContent = 'No entiendo esa coordenada.'); m.close(); rmPinAt(ll); };
}
function rmPinAt(ll){
  RM.pin = ll; RM.pinTo = []; if (RD.map) RD.map.setView([ll[1], ll[0]], Math.max(RD.map.getZoom(), 17)); rmDrawOvl();
  const near = RD.els.filter(e => e.lat != null && e.kind !== 'poste').map(e => ({ e, d: havm(ll, rdLL(e)) })).sort((a, b) => a.d - b.d).slice(0, 6), ed = rdEdit();
  const adds = rmT1() ? [['nodo', 'Nodo'], ['botella', 'Botella'], ['poste', 'Poste'], ['cam', 'Cámara'], ['prob', 'Problema']] : [['caja', 'Caja'], ['ap', 'AP / cliente'], ['botella', 'Botella'], ['poste', 'Poste'], ['prob', 'Problema']];
  const m = modal(`<h2>📍 ${ll[1].toFixed(6)}, ${ll[0].toFixed(6)}</h2><h3 style="margin:6px 0">Lo más cercano</h3><div class="rm-list">${near.map(x => `<button class="rd-item" data-g="${esc(x.e.id)}"><b>${esc(rdName(x.e))}</b><span class="muted sm">${esc(rmKindTxt(x.e))} · a ${x.d < 1000 ? Math.round(x.d) + ' m' : rmF(x.d / 1000, 2) + ' km'}</span></button>`).join('') || '<span class="muted sm">La red está vacía.</span>'}</div>
    ${ed ? `<h3 style="margin:10px 0 4px">Agregar acá</h3><div class="rd-row">${adds.map(([k, t]) => `<button class="btn sec small" data-ad="${k}">＋ ${t}</button>`).join('')}</div>` : ''}
    <div class="row" style="justify-content:space-between;gap:6px;margin-top:10px"><button class="btn sec" id="pn-f">${rmT1() ? '🧵 Pelos libres cerca' : '🏠 Factibilidad acá'}</button><span class="row" style="gap:6px"><a class="btn sec" href="https://www.google.com/maps/dir/?api=1&destination=${ll[1].toFixed(6)},${ll[0].toFixed(6)}" target="_blank" rel="noopener noreferrer">🧭 Cómo llegar</a><button class="btn sec" id="pn-x">Cerrar</button></span></div>`);
  $('#pn-x').onclick = () => { m.close(); };
  $('#pn-f').onclick = () => { m.close(); rmFactAt(ll); };
  m.el.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { m.close(); rmGo(b.dataset.g); });
  m.el.querySelectorAll('[data-ad]').forEach(b => b.onclick = () => { m.close(); rdAdd(b.dataset.ad, ll); });
}
function rmFactAt(ll){
  RM.pin = ll; let rows = [];
  if (rmT1()){ const bs = RD.els.filter(e => (e.kind === 'botella' || e.kind === 'nodo') && e.lat != null).map(e => ({ e, d: havm(ll, rdLL(e)) })).sort((a, b) => a.d - b.d).slice(0, 8);
    rows = bs.map(x => { const c = x.e.kind === 'botella' ? rdCableOf(x.e) : rmCablesNear(x.e)[0], fr = c?.id ? rmHealthy(c, 99).length : 0; return { ...x, t: `${fr} pelos libres sanos${c?.name ? ' · ' + c.name : ''}`, sem: fr > 4 ? 'ok' : fr ? 'warn' : 'bad' }; }); }
  else { const cs = RD.els.filter(e => e.kind === 'caja' && e.lat != null).map(e => ({ e, d: havm(ll, rdLL(e)), fr: rdFree(e).length })).filter(x => x.fr && x.d < 3000).sort((a, b) => a.d - b.d).slice(0, 8);
    rows = cs.map(x => { const P = rmPowerAt(x.e); return { ...x, t: `${x.fr} salidas libres${P ? ' · llega ' + rmF(P.out) + ' dBm' : ''}`, sem: P ? rmSem(P.out - RM_L.con - x.d / 1000 * RM_L.km) : 'ok' }; }); }
  RM.pinTo = rows.slice(0, 3).map(r => r.e); rmDrawOvl(); if (RD.map) RD.map.setView([ll[1], ll[0]], Math.max(RD.map.getZoom(), 16));
  const m = modal(`<h2>${rmT1() ? '🧵 Pelos libres cerca' : '🏠 Factibilidad'}</h2><p class="muted sm">${rmT1() ? 'Botellas y nodos más cercanos con pelos libres y sin cortes en su cable.' : 'Cajas más cercanas con salidas libres (hasta 3 km, distancia en línea). El color estima la potencia que llegaría con el drop.'}</p>
    <div class="rm-list">${rows.map(r => `<div class="rd-item" style="grid-template-columns:minmax(0,1fr) auto;align-items:center"><span><b>${esc(rdName(r.e))}</b> <span class="rm-sem ${r.sem}" style="font-weight:600">${Math.round(r.d)} m</span><br><span class="muted sm">${esc(r.t)}</span></span><span class="rd-row"><button class="btn sec small" data-g="${esc(r.e.id)}">Ver</button><a class="btn sec small" href="${rmGmaps(r.e)}" target="_blank" rel="noopener noreferrer">🧭</a></span></div>`).join('') || '<div class="rd-alert">No hay nada disponible cerca. Hace falta extender la red.</div>'}</div>
    <div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn sec" id="fa-x">Cerrar</button></div>`, { wide: true });
  $('#fa-x').onclick = m.close; m.el.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { m.close(); rmGo(b.dataset.g); });
}
/* --- mi ubicación (GPS) --- */
function rmGpsOn(){
  if (!navigator.geolocation) return toast('Este dispositivo no tiene GPS disponible.');
  let first = true; RM.gpsLay = RM.gpsLay || L.layerGroup().addTo(RD.map);
  try { RM.gpsW = navigator.geolocation.watchPosition(p => { RM.gps = { lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy) }; rmGpsDraw(); if (first && RD.map){ first = false; RD.map.setView([RM.gps.lat, RM.gps.lng], Math.max(RD.map.getZoom(), 17)); } },
    () => { toast('No se pudo obtener la ubicación. Revisá el permiso de ubicación del navegador.'); rmGpsOff(); }, { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 }); } catch { return; }
  rdBar(); rmGpsBar();
}
function rmGpsOff(){ if (RM.gpsW != null){ try { navigator.geolocation.clearWatch(RM.gpsW); } catch {} } RM.gpsW = null; RM.gps = null; RM.gpsLay?.clearLayers(); $('#rm-gps')?.remove(); if ($('#rd-tools')) rdBar(); }
function rmGpsDraw(){ if (!RD.map || !RM.gps) return; if (!RM.gpsLay || !RD.map.hasLayer(RM.gpsLay)) RM.gpsLay = L.layerGroup().addTo(RD.map); RM.gpsLay.clearLayers(); const g = RM.gps;
  L.circle([g.lat, g.lng], { radius: Math.min(g.acc, 500), color: '#2563EB', weight: 1, fillOpacity: .08, interactive: false }).addTo(RM.gpsLay);
  L.marker([g.lat, g.lng], { icon: L.divIcon({ className: '', iconSize: [16, 16], iconAnchor: [8, 8], html: '<div class="rm-me"></div>' }), interactive: false, zIndexOffset: 2000 }).addTo(RM.gpsLay); rmGpsBar(); }
function rmGpsBar(){ const w = document.querySelector('.rd-mapw'); if (!w) return; let b = $('#rm-gps'); if (!b){ b = document.createElement('div'); b.id = 'rm-gps'; b.className = 'rd-hint'; b.style.cssText = 'top:auto;bottom:10px;background:#2563EB'; w.appendChild(b); }
  b.innerHTML = `<span>${RM.gps ? '📍 ±' + RM.gps.acc + ' m' : 'Buscando GPS…'}</span>${RM.gps ? '<button id="gp-c">Centrar</button><button id="gp-n">Cerca de mí</button>' : ''}<button id="gp-x">Apagar</button>`;
  $('#gp-x').onclick = rmGpsOff; $('#gp-c')?.addEventListener('click', () => RD.map.setView([RM.gps.lat, RM.gps.lng], Math.max(RD.map.getZoom(), 17)));
  $('#gp-n')?.addEventListener('click', () => rmPinAt([+RM.gps.lng.toFixed(6), +RM.gps.lat.toFixed(6)])); }
window.addEventListener('hashchange', () => { if (!location.hash.startsWith('#/red/')) rmGpsOff(); });
function rmLayModal(){
  const H = rmLayers(), m = modal(`<h2>🗂 Capas</h2><div style="display:grid;gap:6px">${RM_LAYS.map(([k, t]) => `<label style="display:flex;gap:8px;align-items:center;font-weight:400;margin:0"><input type="checkbox" data-l="${k}" style="width:auto;margin:0" ${rmShow(k) ? 'checked' : ''}> ${t}</label>`).join('')}</div>
    <p class="muted sm">Se recuerda en este dispositivo. Con "colorear por potencia": verde bien, ámbar justo, rojo bajo (usa la última medición si la hay).</p><div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn" id="ly-ok">Listo</button></div>`);
  $('#ly-ok').onclick = () => { const s = new Set(); m.el.querySelectorAll('[data-l]').forEach(c => { const k = c.dataset.l; if (k === 'pw'){ if (c.checked) s.add('pw+'); } else if (!c.checked) s.add(k); }); RM.hide = s; try { localStorage.setItem('ia_rmlay', JSON.stringify([...s])); } catch {} m.close(); rdDraw(); };
}
/* --- QR: etiquetas y escaneo --- */
const rmLink = e => `${location.origin}${location.pathname}#/red/${RD.net.id}/${e.id}`;
async function rmLabels(list){
  if (!list.length) return; try { await needLib('qr'); } catch (e){ return toast(errText(e)); }
  const svg = t => { const q = qrcode(0, 'M'); q.addData(t); q.make(); const n = q.getModuleCount(); let p = ''; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) p += `M${c + 2} ${r + 2}h1v1h-1z`;
    return `<svg viewBox="0 0 ${n + 4} ${n + 4}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges"><rect width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${p}" fill="#000"/></svg>`; };
  const html = list.slice(0, 300).map(e => `<div class="rm-lbl">${svg(rmLink(e))}<b>${esc(rdName(e))}</b><small>${esc([rmKindTxt(e), e.name && e.code ? e.name : '', RD.net.name].filter(Boolean).join(' · ').slice(0, 70))}</small></div>`).join('');
  const m = modal(`<div class="row between"><h2 style="margin:0">🏷 Etiquetas QR (${Math.min(list.length, 300)})</h2><div class="row" style="gap:6px"><button class="btn" id="lq-p">🖨 Imprimir</button><button class="btn sec" id="lq-x">Cerrar</button></div></div>
    <p class="muted sm">Pegala en la caja, botella o gabinete. Al escanearla con la app (📷 QR) se abre su ficha en el mapa.</p><div class="rm-lbls">${html}</div>`, { wide: true });
  $('#lq-x').onclick = m.close;
  $('#lq-p').onclick = () => { let pr = document.getElementById('rm-print'); if (!pr){ pr = document.createElement('div'); pr.id = 'rm-print'; document.body.appendChild(pr); } pr.innerHTML = `<div class="rm-lbls">${html}</div>`; document.body.classList.add('rm-printing'); setTimeout(() => { window.print(); document.body.classList.remove('rm-printing'); }, 100); };
}
function rmLabelsPick(){
  const K = [['nodo', 'Nodos'], ['olt', 'OLT'], ['botella', 'Botellas'], ['caja', 'Cajas'], ['poste', 'Postes'], ['reserva', 'Reservas']].map(([k, t]) => [k, t, RD.els.filter(e => e.kind === k).length]).filter(x => x[2]);
  const m = modal(`<h2>🏷 Etiquetas QR</h2><div style="display:grid;gap:6px">${K.map(([k, t, n]) => `<label style="display:flex;gap:8px;align-items:center;font-weight:400;margin:0"><input type="checkbox" data-k="${k}" style="width:auto;margin:0" ${['botella', 'caja', 'nodo'].includes(k) ? 'checked' : ''}> ${t} (${n})</label>`).join('')}</div><p class="muted sm">Hasta 300 por vez.</p><div class="row" style="justify-content:flex-end;gap:6px"><button class="btn sec" id="lp-x">Cancelar</button><button class="btn" id="lp-ok">Armar</button></div>`);
  $('#lp-x').onclick = m.close; $('#lp-ok').onclick = () => { const ks = [...m.el.querySelectorAll('[data-k]:checked')].map(c => c.dataset.k); m.close(); rmLabels(RD.els.filter(e => ks.includes(e.kind)).sort((a, b) => (a.code || '').localeCompare(b.code || '', 'es', { numeric: true }))); };
}
const RM_QR = /#\/red\/([0-9A-Za-z-]{1,40})\/([0-9A-Za-z-]{1,40})/;
async function rmScan(){
  try { await needLib('stock'); } catch (e){ return toast(errText(e)); }
  stkScan(txt => { const m = RM_QR.exec(txt);
    if (m){ if (RD.net && m[1] === String(RD.net.id)) return rmGo(m[2]); location.hash = '#/red/' + m[1] + '/' + m[2]; return; }
    const q = rdNorm(txt), e = RD.els.find(x => rdNorm(x.code) === q) || RD.els.find(x => q.length > 2 && rdNorm(x.code).includes(q)); if (e) return rmGo(e.id); toast('Ese código no es de esta red.'); });
}

/* =========================================================
   ADMINISTRACIÓN · estado de la red, listas, cómputo, Excel, KMZ
   ========================================================= */
function rmStats(){
  const E = RD.els, by = k => E.filter(e => e.kind === k), S = { n: E.length };
  S.pos = E.filter(e => e.lat != null && e.kind !== 'poste').length; S.posOk = E.filter(e => e.pos === 'confirmada' && e.kind !== 'poste').length;
  const cj = by('caja'); S.cajas = cj.length; S.outs = cj.reduce((t, c) => t + rdPorts(c), 0); S.outsU = cj.reduce((t, c) => t + rdPorts(c) - rdFree(c).length, 0); S.full = cj.filter(c => !rdFree(c).length).length;
  const ol = by('olt'); S.pon = ol.reduce((t, o) => t + rmPonList(o).length, 0); S.ponU = new Set(cj.map(c => { const P = rmPonOf(c); return P?.sp ? P.o.id + P.sp : null; }).filter(Boolean)).size;
  const tr = RD.cbs.filter(c => c.kind !== 'drop'); S.km = tr.reduce((t, c) => t + rdLen(c), 0) / 1000; S.fib = tr.reduce((t, c) => t + c.fibers, 0);
  S.serv = tr.reduce((t, c) => t + Object.values(c.props?.use || {}).filter(u => u.s === 'serv').length, 0); S.res = tr.reduce((t, c) => t + Object.values(c.props?.use || {}).filter(u => u.s === 'res').length, 0);
  S.probs = E.filter(e => rmSub(e) === 'prob' && e.props?.prob?.st !== 'resuelto'); S.late = S.probs.filter(e => { const p = e.props.prob; return p.at && (Date.now() - new Date(p.at)) / 3600000 > (RM_PRI[p.pri] || RM_PRI.normal)[1]; }).length;
  S.medBad = E.filter(e => { const m = rmLastMed(e); return m && rmSem(+m.v) !== 'ok'; }).length; S.pend = RD.ch.filter(h => h.status === 'pendiente').length;
  S.aps = by('ap').length; S.bots = by('botella').length; S.nodos = by('nodo').length;
  return S;
}
const rmPct = (a, b) => b ? Math.round(a * 100 / b) : 0;
const rmBarH = (a, b, inv) => { const p = rmPct(a, b); return `<div class="rm-bar"><i class="${inv ? (p > 85 ? 'bad' : p > 70 ? 'warn' : '') : (p < 50 ? 'bad' : p < 80 ? 'warn' : '')}" style="width:${p}%"></i></div>`; };
function rmStatusHTML(){
  if (!RD.els.length && !RD.cbs.length) return '';
  const S = rmStats(), T = rmT1();
  return `<h3>Estado de la red</h3><div class="rm-kpi">
    ${T ? `<div><b>${S.nodos}</b>nodos</div><div><b>${rmF(S.km, 1)}</b>km de cable</div><div><b>${S.bots}</b>botellas</div><div><b>${rmPct(S.serv + S.res, S.fib)} %</b>pelos usados ${rmBarH(S.serv + S.res, S.fib, true)}</div>`
      : `<div><b>${S.aps}</b>AP / clientes</div><div><b>${S.cajas}</b>cajas</div><button data-rm="stat" data-k="full"><b>${rmPct(S.outsU, S.outs)} %</b>salidas usadas${S.full ? ' · ' + S.full + ' llenas' : ''} ${rmBarH(S.outsU, S.outs, true)}</button>${S.pon ? `<div><b>${S.ponU}/${S.pon}</b>puertos PON en uso</div>` : ''}`}
    <button data-rm="stat" data-k="pos"><b>${rmPct(S.posOk, S.pos)} %</b>posiciones confirmadas ${rmBarH(S.posOk, S.pos)}</button>
    <button data-rm="stat" data-k="prob" style="${S.probs.length ? 'border-color:var(--red)' : ''}"><b style="${S.late ? 'color:var(--red)' : ''}">${S.probs.length}</b>problemas abiertos${S.late ? ' · ' + S.late + ' vencidos' : ''}</button>
    <button data-rm="stat" data-k="med"><b style="${S.medBad ? 'color:var(--amber)' : ''}">${S.medBad}</b>mediciones fuera de rango</button>
    ${!T ? '<button data-rm="stat" data-k="pw"><b>📶</b>revisar potencia de todas las cajas</button>' : ''}
    ${S.pend ? `<button data-rm="qsee"><b>${S.pend}</b>cambios a confirmar</button>` : ''}</div>
    <div class="rd-row"><button class="btn sec small" data-rm="bom">📦 Cómputo de materiales</button><button class="btn sec small" data-rm="kmz">🌍 Bajar KMZ</button><button class="btn sec small" data-rm="lbls">🏷 Etiquetas QR</button></div>`;
}
function rmStatList(k){
  let l = [], title = '', note = '';
  if (k === 'full'){ title = 'Cajas sin salidas libres'; l = RD.els.filter(e => e.kind === 'caja' && !rdFree(e).length).map(e => ({ e, t: rdPorts(e) + ' salidas' })); }
  if (k === 'pos'){ title = 'Posición sin confirmar en campo'; l = RD.els.filter(e => e.pos !== 'confirmada' && e.kind !== 'poste' && e.lat != null).map(e => ({ e, t: rmKindTxt(e) + ' · ' + (e.pos === 'archivo' ? 'del archivo' : 'estimada') })); note = 'Al pasar por el lugar: tocá el elemento → "Confirmar posición (estoy en el lugar)".'; }
  if (k === 'prob' || k === 'probs'){ title = 'Problemas abiertos'; l = rmStats().probs.map(e => { const p = e.props.prob, pr = RM_PRI[p.pri] || RM_PRI.normal, h = p.at ? (Date.now() - new Date(p.at)) / 3600000 : 0; return { e, t: `${pr[0]} · ${h > pr[1] ? 'VENCIDO · ' : ''}${(p.t || '').slice(0, 60)}${p.tk ? ' · ticket ' + p.tk : ''}`, o: (h > pr[1] ? 0 : 1) * 10 + Object.keys(RM_PRI).indexOf(p.pri) }; }).sort((a, b) => a.o - b.o); }
  if (k === 'med'){ title = 'Mediciones fuera de rango'; l = RD.els.filter(e => { const m = rmLastMed(e); return m && rmSem(+m.v) !== 'ok'; }).map(e => ({ e, t: rmF(+rmLastMed(e).v) + ' dBm · ' + rdD(rmLastMed(e).d) })); }
  if (k === 'pw'){ title = 'Potencia esperada por caja (de menor a mayor)'; note = 'Calculada con el recorrido real por los cables. Las rojas no llegan con margen: revisá splitters o la rama.';
    l = RD.els.filter(e => e.kind === 'caja').map(e => ({ e, v: rmPowCached(e) })).filter(x => x.v != null).sort((a, b) => a.v - b.v).map(x => ({ e: x.e, t: rmF(x.v) + ' dBm', sem: rmSem(x.v) })); }
  const m = modal(`<div class="row between"><h2 style="margin:0">${esc(title)} (${l.length})</h2><button class="btn sec small" id="sx-x">Cerrar</button></div>${note ? `<p class="muted sm">${esc(note)}</p>` : ''}
    <div class="rm-list">${l.slice(0, 400).map(x => `<button class="rd-item" data-g="${esc(x.e.id)}"><b>${esc(rdName(x.e))}</b><span class="sm ${x.sem ? 'rm-sem ' + x.sem : 'muted'}" style="justify-self:start">${esc(x.t)}</span></button>`).join('') || '<p class="muted">Nada para mostrar. 👍</p>'}</div>`, { wide: true });
  $('#sx-x').onclick = m.close; m.el.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { m.close(); rmGo(b.dataset.g); });
}
function rmBomRows(){
  const R = [], add = (a, b, n, u) => { if (n) R.push([a, b, n, u]); }, cnt = (l, f) => { const m = new Map(); l.forEach(x => { const k = f(x); m.set(k, (m.get(k) || 0) + 1); }); return [...m.entries()].sort((a, b) => String(a[0]).localeCompare(String(b[0]), 'es', { numeric: true })); };
  const TK = { aereo: 'aéreo', subterraneo: 'subterráneo', mixto: 'mixto', drop: 'drop' }, cg = new Map();
  RD.cbs.forEach(c => { const k = `${c.fibers} pelos · ${TK[c.kind] || c.kind}`; cg.set(k, (cg.get(k) || 0) + rdLen(c)); });
  [...cg.entries()].sort().forEach(([k, m]) => add('Cable', k, +(m / 1000).toFixed(3), 'km'));
  const by = k => RD.els.filter(e => e.kind === k);
  add('Reserva técnica', 'reservas', by('reserva').length, 'u'); add('Reserva técnica', 'metros de cable en reservas', by('reserva').reduce((t, e) => t + (+e.props?.m || 0), 0), 'm');
  add('Botella de empalme', 'botellas', by('botella').length, 'u');
  cnt(by('botella').flatMap(rmBotSpl), s => s.n).forEach(([k, n]) => add('Splitter en botella', k, n, 'u'));
  cnt(by('caja'), e => rmKindTxt(e)).forEach(([k, n]) => add('Caja', k, n, 'u'));
  cnt(by('caja').filter(e => (e.props?.n1 ?? '1x2')), e => e.props?.n1 ?? '1x2').forEach(([k, n]) => add('Splitter de caja (nivel 1)', k, n, 'u'));
  cnt(by('caja'), e => e.props?.n2 || '1x8').forEach(([k, n]) => add('Splitter de caja (nivel 2)', k, n, 'u'));
  cnt(by('ap'), e => rmKindTxt(e)).forEach(([k, n]) => add('Equipo', k, n, 'u'));
  cnt(by('poste'), e => RM_OWN[e.props?.own] || 'sin dato').forEach(([k, n]) => add('Poste', k, n, 'u'));
  cnt(by('nodo'), e => RD_TIPOS[e.props?.tipo]?.n || 'Nodo sin tipo').forEach(([k, n]) => add('Nodo', k, n, 'u'));
  by('olt').forEach(o => { const c = rmOltCfg(o), s = rmSalaClean(o.props?.sala); add('OLT', `${rdName(o)} · ${[c.fab, c.mod].filter(Boolean).join(' ') || 'sin modelo'}`, 1, 'u'); add('Puertos PON', rdName(o), rmPonList(o).length, 'u'); s.odfs.forEach(od => add('ODF (sala de OLT)', `${od.name} · ${od.hilos} puertos`, 1, 'u')); });
  const gab = by('nodo').map(n => typeof gbClean === 'function' ? gbClean(n.props?.gab) : null).filter(Boolean);
  cnt(gab.flatMap(g => g.odfs), o => o.hilos + ' hilos').forEach(([k, n]) => add('ODF (gabinetes de nodo)', k, n, 'u'));
  add('Problema abierto', 'en la red', RD.els.filter(e => rmSub(e) === 'prob' && e.props?.prob?.st !== 'resuelto').length, 'u');
  add('Cámara / registro', 'subterráneas', RD.els.filter(e => rmSub(e) === 'cam').length, 'u');
  return R;
}
async function rmBom(){
  try { await needLib('gab'); } catch {}
  const R = rmBomRows();
  const m = modal(`<div class="row between"><h2 style="margin:0">📦 Cómputo de materiales · ${esc(RD.net.name)}</h2><button class="btn sec small" id="bm-x">Cerrar</button></div><p class="muted sm">Sale del mapa tal como está hoy. Los km son por el recorrido dibujado (o el largo real cargado en el cable).</p>
    <div class="tblwrap" style="max-height:60vh;overflow:auto"><table class="tbl"><thead><tr><th>Rubro</th><th>Detalle</th><th style="text-align:right">Cantidad</th><th>Unidad</th></tr></thead><tbody>${R.map(r => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td style="text-align:right;font-variant-numeric:tabular-nums">${esc(String(r[2]).replace('.', ','))}</td><td>${esc(r[3])}</td></tr>`).join('')}</tbody></table></div>
    <div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn" id="bm-xl">⬇ Excel</button></div>`, { wide: true });
  $('#bm-x').onclick = m.close; $('#bm-xl').onclick = () => rdExport();
}
// Excel: las dos primeras hojas mantienen el formato que se puede volver a subir; se suman columnas al final y hojas nuevas
async function rdExport(){
  try { await needLib('xlsx'); } catch (e){ return toast(errText(e)); } try { await needLib('gab'); } catch {}
  const rows = RD.els.map(e => [RD_KIND[e.kind], e.code || '', e.name || '', e.lat, e.lng, e.parent_id ? rdEl(e.parent_id)?.code || '' : '', e.port || '', e.cable_id ? rdCb(e.cable_id)?.name || '' : '', e.chain_m ?? '', e.kind === 'nodo' ? e.props?.tipo || '' : e.kind === 'caja' ? `${e.props?.n1 ?? '1x2'} + ${e.props?.n2 || '1x8'}` : '', e.pos,
    rmKindTxt(e), e.kind === 'caja' || e.kind === 'ap' ? rmPonOf(e)?.sp || '' : '', rmLastMed(e) ? +rmLastMed(e).v : '', e.props?.poste ? rdName(rdEl(e.props.poste) || {}) : '', rmSub(e) === 'prob' ? `${(RM_PRI[e.props?.prob?.pri] || RM_PRI.normal)[0]} · ${e.props?.prob?.st || 'abierto'} · ${e.props?.prob?.t || ''}` : '']);
  const wb = XLSX.utils.book_new(), ws = XLSX.utils.aoa_to_sheet([['Tipo', 'Código', 'Nombre', 'Latitud', 'Longitud', 'Depende de', 'Salida', 'Cable', 'Progresiva (m)', 'Tipo de nodo / splitters', 'Posición', 'Detalle', 'PON', 'Última medición (dBm)', 'Poste', 'Problema'], ...rows]);
  ws['!cols'] = [16, 22, 28, 12, 12, 20, 8, 26, 14, 20, 12, 20, 10, 12, 16, 40].map(w => ({ wch: w })); XLSX.utils.book_append_sheet(wb, ws, 'Elementos');
  const w2 = XLSX.utils.aoa_to_sheet([['Cable', 'Desde', 'Hasta', 'Pelos', 'Pelos por buffer', 'Tendido', 'Largo (m)', 'Botellas', 'En servicio', 'Reserva', 'Libres'], ...RD.cbs.map(c => { const u = Object.values(c.props?.use || {}), s = u.filter(x => x.s === 'serv').length, r = u.filter(x => x.s === 'res').length;
    return [c.name || '', c.a_id ? rdEl(c.a_id)?.code || rdEl(c.a_id)?.name || '' : '', c.b_id ? rdEl(c.b_id)?.code || rdEl(c.b_id)?.name || '' : '', c.fibers, c.per_buffer, c.kind, Math.round(rdLen(c)), RD.els.filter(e => e.cable_id === c.id && e.kind === 'botella').length, s, r, c.fibers - s - r]; })]);
  w2['!cols'] = [30, 20, 20, 8, 14, 12, 12, 10, 10, 10, 10].map(w => ({ wch: w })); XLSX.utils.book_append_sheet(wb, w2, 'Cables');
  const w3 = XLSX.utils.aoa_to_sheet([['Rubro', 'Detalle', 'Cantidad', 'Unidad'], ...rmBomRows()]); w3['!cols'] = [26, 40, 12, 8].map(w => ({ wch: w })); XLSX.utils.book_append_sheet(wb, w3, 'Cómputo');
  if (!rmT1()){ const cj = RD.els.filter(e => e.kind === 'caja'), w4 = XLSX.utils.aoa_to_sheet([['Caja', 'Dirección', 'Tipo', 'Botella', 'PON', 'Salidas', 'Usadas', 'Libres', 'Potencia esperada (dBm)', 'Última medición (dBm)'], ...cj.map(c => { const P = rmPowerAt(c); return [rdName(c), c.name || '', rmKindTxt(c), c.parent_id ? rdName(rdEl(c.parent_id) || {}) : '', P?.sp || '', rdPorts(c), rdPorts(c) - rdFree(c).length, rdFree(c).length, P ? +P.out.toFixed(1) : '', rmLastMed(c) ? +rmLastMed(c).v : '']; })]);
    w4['!cols'] = [22, 28, 18, 16, 10, 8, 8, 8, 14, 14].map(w => ({ wch: w })); XLSX.utils.book_append_sheet(wb, w4, 'Ocupación y potencia'); }
  const pr = RD.els.filter(e => rmSub(e) === 'prob'); if (pr.length){ const w5 = XLSX.utils.aoa_to_sheet([['Código', 'Prioridad', 'Estado', 'Descripción', 'Ticket', 'Abierto', 'Resuelto', 'Latitud', 'Longitud'], ...pr.map(e => { const p = e.props?.prob || {}; return [rdName(e), (RM_PRI[p.pri] || RM_PRI.normal)[0], p.st || 'abierto', p.t || '', p.tk || '', p.at ? rdD(p.at) : '', p.res ? rdD(p.res) : '', e.lat, e.lng]; })]);
    w5['!cols'] = [16, 10, 10, 50, 12, 12, 12, 12, 12].map(w => ({ wch: w })); XLSX.utils.book_append_sheet(wb, w5, 'Problemas'); }
  const md = RD.els.flatMap(e => rmMed(e).map(m => [rdName(e), rmKindTxt(e), rdD(m.d), +m.v, m.l || '', m.by || '', m.n || ''])); if (md.length){ const w6 = XLSX.utils.aoa_to_sheet([['Elemento', 'Tipo', 'Fecha', 'dBm', 'nm', 'Quién', 'Nota'], ...md]); XLSX.utils.book_append_sheet(wb, w6, 'Mediciones'); }
  XLSX.writeFile(wb, `Red_${RD.net.name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_')}_${todayStr()}.xlsx`);
}
const rmX = s => String(s ?? '').replace(/[<>&'"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
async function rmKmz(){
  try { await needLib('jszip'); } catch (e){ return toast(errText(e)); }
  const col = { nodo: 'ff4a2a0f', olt: 'ff4a2a0f', botella: 'ff3d8015', caja: 'ff0c7aea', ap: 'ff757a0b', poste: 'ff7c6f5c', reserva: 'ff7c6f5c', otro: 'ff2d26c0' };
  const style = Object.entries(col).map(([k, c]) => `<Style id="${k}"><IconStyle><color>${c}</color><scale>${k === 'poste' || k === 'ap' ? 0.6 : 0.9}</scale><Icon><href>http://maps.google.com/mapfiles/kml/shapes/placemark_circle.png</href></Icon></IconStyle><LabelStyle><scale>0.7</scale></LabelStyle></Style>`).join('')
    + `<Style id="cab"><LineStyle><color>ffd84e1d</color><width>3</width></LineStyle></Style><Style id="cab2"><LineStyle><color>ff0c7aea</color><width>2.5</width></LineStyle></Style><Style id="drop"><LineStyle><color>ff7c6f5c</color><width>1.5</width></LineStyle></Style>`;
  const kinds = [...new Set(RD.els.map(e => e.kind))];
  const pm = e => `<Placemark><name>${rmX(rdName(e))}</name><description>${rmX([rmKindTxt(e), e.name, e.parent_id ? 'Depende de ' + rdName(rdEl(e.parent_id) || {}) : '', e.port ? 'Salida ' + e.port : '', e.pos === 'confirmada' ? 'Posición confirmada' : ''].filter(Boolean).join(' · '))}</description><styleUrl>#${col[e.kind] ? e.kind : 'otro'}</styleUrl><Point><coordinates>${(+e.lng).toFixed(6)},${(+e.lat).toFixed(6)},0</coordinates></Point></Placemark>`;
  const fold = (n, b) => `<Folder><name>${rmX(n)}</name>${b}</Folder>`;
  const kml = `<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${rmX(RD.net.name)}</name><description>Exportado de InspectApp ${rmX(todayStr())}</description>${style}`
    + fold('Cables', RD.cbs.filter(c => c.path.length > 1).map(c => `<Placemark><name>${rmX(c.name || 'cable')}</name><description>${rmX(`${c.fibers} pelos · ${c.kind} · ${Math.round(rdLen(c))} m`)}</description><styleUrl>#${c.kind === 'drop' ? 'drop' : c.fibers >= 48 ? 'cab' : 'cab2'}</styleUrl><LineString><tessellate>1</tessellate><coordinates>${c.path.map(p => (+p[0]).toFixed(6) + ',' + (+p[1]).toFixed(6) + ',0').join(' ')}</coordinates></LineString></Placemark>`).join(''))
    + kinds.map(k => fold(RD_KIND[k] || k, RD.els.filter(e => e.kind === k && e.lat != null).map(pm).join(''))).join('') + '</Document></kml>';
  const z = new JSZip(); z.file('doc.kml', kml); const blob = await z.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `Red_${RD.net.name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_')}_${todayStr()}.kmz`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}

/* =========================================================
   SIN SEÑAL · los cambios se guardan en el teléfono y se envían en orden al volver la conexión
   (los elementos nuevos llevan un número provisorio "tmp-…" hasta que el servidor les da el suyo)
   ========================================================= */
const rmQKey = id => CUR_UID + ':netq:' + id;
async function rmQLoad(id){
  let q = []; try { q = (await IDB.get('kv', rmQKey(id))) || []; } catch {}
  return (Array.isArray(q) ? q : []).filter(x => x && ['el', 'cb'].includes(x.tk) && ['add', 'upd', 'del'].includes(x.op) && x.data && typeof x.data === 'object' && typeof x.descr === 'string' && String(x.net) === String(id)).slice(0, 2000);
}
async function rmQSave(){ if (!RM.qNet) return; try { if (RM.q.length) await IDB.put('kv', RM.q, rmQKey(RM.qNet)); else await IDB.del('kv', rmQKey(RM.qNet)); } catch (e){ toast(errText(e)); } }
function rmQApply(d, q){
  const arr = q.tk === 'el' ? d.els : d.cbs;
  if (q.op === 'add') arr.push({ ...q.data, id: q.tmp, active: true, updated_by: me?.full_name || '', updated_at: q.at, props: q.data.props || {}, ...(q.tk === 'cb' ? { path: q.data.path || [] } : {}) });
  else { const i = arr.findIndex(x => x.id === q.id); if (i >= 0){ if (q.op === 'del') arr.splice(i, 1); else arr[i] = { ...arr[i], ...q.data, updated_by: me?.full_name || '', updated_at: q.at }; } }
  d.ch.unshift({ id: 'q' + q.k, target_kind: q.tk, target_id: q.op === 'add' ? q.tmp : q.id, op: q.op, descr: q.descr, status: 'sin enviar', created_name: me?.full_name || '', created_at: q.at });
  const row = q.op === 'del' ? null : arr.find(x => x.id === (q.op === 'add' ? q.tmp : q.id));
  return row || { id: q.id, active: false };
}
async function rmQAdd(tk, id, op, data, descr){
  const k = Date.now().toString(36) + Math.random().toString(36).slice(2, 6), q = { k, net: RD.net.id, tk, id, op, data: JSON.parse(JSON.stringify(data || {})), descr: String(descr || '').slice(0, 380), at: new Date().toISOString(), tmp: op === 'add' ? 'tmp-' + k : null };
  if (op === 'del' && typeof id === 'string' && id.startsWith('tmp-')){ RM.q = RM.q.filter(x => x.tmp !== id && x.id !== id); const arr = tk === 'el' ? RD.els : RD.cbs, i = arr.findIndex(x => x.id === id); if (i >= 0) arr.splice(i, 1); if (RD.sel === id) RD.sel = null; await rmQSave(); rdBar(); rdDraw(); rdSide(); return { id, active: false }; }
  RM.qNet = RD.net.id; RM.q.push(q); const row = rmQApply(RD, q); if (row.active === false && RD.sel === id) RD.sel = null;
  await rmQSave(); toast(online() ? 'Hay cambios anteriores sin enviar: este quedó guardado en el teléfono, detrás de ellos.' : 'Sin señal: el cambio quedó guardado en el teléfono. Se envía solo cuando vuelva la conexión.');
  rdBar(); rdDraw(); rdSide(); return row;
}
// reemplaza a rdApply de red.js: con señal va directo al servidor; sin señal (o si se cae a mitad) queda en la cola
rdApply = async function(tk, id, op, data, descr){
  if (online() && RM.q.length && !RM.busy) await rmFlush(true);
  if (online() && !RM.q.length && !(typeof id === 'string' && id.startsWith('tmp-'))){
    try {
      const { data: r, error } = await sb.rpc('net_apply', { p_net: RD.net.id, p_tk: tk, p_id: id, p_op: op, p_data: data, p_descr: descr });
      if (error) throw error;
      const row = r.row, arr = tk === 'el' ? RD.els : RD.cbs, i = arr.findIndex(x => x.id === row.id);
      if (row.active === false){ if (i >= 0) arr.splice(i, 1); if (RD.sel === row.id) RD.sel = null; } else if (i >= 0) arr[i] = row; else arr.push(row);
      RD.ch.unshift({ id: r.change, target_kind: tk, target_id: row.id, op, descr, status: r.status, created_name: me.full_name, created_at: new Date().toISOString() });
      for (const k of ['e', 'c', 'h']) IDB.del('kv', CUR_UID + ':net-' + k + '-' + RD.net.id).catch(() => {});
      toast(r.status === 'pendiente' ? 'Cambio registrado. La red ya quedó actualizada; falta que lo confirme un supervisor.' : 'Cambio registrado.');
      rdBar(); rdDraw(); rdSide(); return row;
    } catch (err){ if (!isNetErr(err)){ toast(errText(err)); return null; } }
  }
  return rmQAdd(tk, id, op, data, descr);
};
async function rmFlush(quiet){
  if (RM.busy || !RM.q.length || !online() || !RD.net || String(RM.qNet) !== String(RD.net.id)) return; RM.busy = true;
  const map = {}, fix = v => typeof v === 'string' && map[v] ? map[v] : v, fixQ = q => { q.id = fix(q.id); for (const k of ['parent_id', 'cable_id', 'a_id', 'b_id']) if (k in q.data) q.data[k] = fix(q.data[k]); if (q.data.props?.poste) q.data.props.poste = fix(q.data.props.poste); };
  let sent = 0, fail = null;
  try {
    while (RM.q.length){
      const q = RM.q[0]; fixQ(q);
      if (q.op !== 'add' && typeof q.id === 'string' && q.id.startsWith('tmp-')){ RM.q.shift(); continue; }   // el elemento nuevo no se pudo crear: lo que dependía de él se descarta
      const { data: r, error } = await sb.rpc('net_apply', { p_net: q.net, p_tk: q.tk, p_id: q.op === 'add' ? null : q.id, p_op: q.op, p_data: q.data, p_descr: (q.descr + ' · cargado sin señal ' + fmtDT(q.at)).slice(0, 400) });
      if (error){ if (!isNetErr(error)) fail = { q, error }; break; }
      if (q.op === 'add' && r?.row?.id){ map[q.tmp] = r.row.id; if (RD.sel === q.tmp) RD.sel = r.row.id; }
      RM.q.shift(); sent++; RM.q.forEach(fixQ); await rmQSave();
    }
  } catch (e){ if (!isNetErr(e)) fail = { q: RM.q[0], error: e }; }
  RM.busy = false; RM.q.forEach(fixQ); await rmQSave();
  if (sent){ await rdReload(); toast(`Se enviaron ${sent} cambio${sent > 1 ? 's' : ''} guardado${sent > 1 ? 's' : ''} sin señal.`); }
  if (fail && fail.q){ const m = modal(`<h2>Un cambio guardado sin señal no se pudo aplicar</h2><p class="sm"><b>${esc(fail.q.descr)}</b></p><p class="muted sm">${esc(errText(fail.error))}</p><p class="muted sm">Puede ser que otra persona ya lo haya cambiado o borrado. Los cambios que siguen esperan.</p>
      <div class="row" style="justify-content:flex-end;gap:6px"><button class="btn sec" id="qf-l">Dejar para después</button><button class="btn danger" id="qf-d">Descartar este cambio</button></div>`);
    $('#qf-l').onclick = m.close; $('#qf-d').onclick = async () => { m.close(); RM.q = RM.q.filter(x => x.k !== fail.q.k); await rmQSave(); await rdReload(); if (RM.q.length) rmFlush(false); }; }
  else if (!quiet && !sent && RM.q.length) toast('Todavía no hay señal suficiente para enviar.');
}
window.addEventListener('online', () => { if (RD.net && RM.q.length && location.hash.startsWith('#/red/')) setTimeout(() => rmFlush(false), 1500); });

/* =========================================================
   ENGANCHE CON red.js (se reemplazan o envuelven sus funciones globales)
   ========================================================= */
const _rdFetch = rdFetch;
rdFetch = async function(id){ const d = await _rdFetch(id); d.els = [...d.els]; d.cbs = [...d.cbs]; d.ch = [...d.ch]; RM.q = await rmQLoad(id); RM.qNet = id; for (const q of RM.q) rmQApply(d, q); return d; };
const _rdOpen = rdOpen;
rdOpen = async function(v, id, sel){
  rmCss(); RM.meas = null; RM.pick = null; RM.pin = null; RM.last = null; rmGpsOff(); RM.ovl = null; RM.gpsLay = null;
  await _rdOpen(v, id); if (!RD.net || RD.net.id != id) return;
  const side = $('#rd-side'); if (side){ side.addEventListener('click', rmClick); side.addEventListener('change', rmChange); }
  rdBar(); rmDrawOvl(); rdSide();
  if (sel && (rdEl(sel) || rdCb(sel))) rmGo(sel);
  if (RM.q.length && online()) rmFlush(true);
};
const _rdSide = rdSide;
rdSide = function(){ _rdSide(); try { rmSideExtra(); } catch (e){ console.error('Red · panel', e); } };
const _rdMoved = rdMoved;
rdMoved = async function(e, latlng){
  const on = e.kind === 'poste' ? RD.els.filter(x => x.props?.poste === e.id && !x.cable_id) : [];
  await _rdMoved(e, latlng); if (!on.length) return;
  const p = rdEl(e.id); if (!p || p.lat == null) return;
  for (const x of on) if (havm(rdLL(x), rdLL(p)) >= 1) await rdApply('el', x.id, 'upd', { lng: +p.lng, lat: +p.lat }, `${rdName(x)} se mueve con su poste ${rdName(p)}`);
};
const _rdReload = rdReload;
rdReload = async function(){ RM.pw = null; return _rdReload(); };
// desde el gabinete (gabinete.js): "🔦 Seguir por la traza" en el panel del puerto del ODF
document.addEventListener('click', ev => { const b = ev.target.closest('[data-rmtrace]'); if (!b) return; ev.preventDefault(); rmTraceFromOdf(b.dataset.n, b.dataset.o, +b.dataset.p); });

/* =========================================================
   CAMBIAR EL TIPO DE UN ELEMENTO (p. ej. un punto del KMZ que entró como nodo y es una botella o el gabinete de un AP)
   Primero intenta cambiarlo en el lugar; si el servidor no cambia el tipo, crea el elemento nuevo con los mismos datos,
   le pasa los cables y lo que cuelga de él, y da de baja el viejo. Todo queda en Cambios.
   ========================================================= */
const RM_KINDS = () => rmT1() ? [['nodo', 'Nodo (con gabinete de nodo)'], ['botella', 'Botella de empalme'], ['ap', 'AP (con gabinete chico)'], ['caja', 'Caja / gabinete de derivación'], ['reserva', 'Reserva'], ['poste', 'Poste'], ['cam', 'Cámara / registro'], ['otro', 'Otro']]
  : [['olt', 'OLT'], ['botella', 'Botella de empalme'], ['caja', 'Caja (NAP / CDO)'], ['ap', 'AP / cliente'], ['reserva', 'Reserva'], ['poste', 'Poste'], ['cam', 'Cámara / registro'], ['otro', 'Otro']];
function rmKindModal(e){
  const cur = e.kind === 'otro' && rmSub(e) === 'cam' ? 'cam' : e.kind, L0 = RM_KINDS().filter(([k]) => k !== cur);
  const nk = rmCablesNear(e).length, nh = RD.els.filter(x => x.parent_id === e.id).length;
  const m = modal(`<h2>🔁 Cambiar tipo · ${esc(rdName(e))}</h2><p class="muted sm">Hoy es <b>${esc(rmKindTxt(e))}</b>. Se mantienen el código, el nombre, la posición, el historial de lo que se pueda y ${nk ? nk + ' cable' + (nk > 1 ? 's' : '') + ' unido' + (nk > 1 ? 's' : '') : 'los cables'}${nh ? ' y ' + nh + ' elemento' + (nh > 1 ? 's' : '') + ' que cuelgan de acá' : ''}.</p>
    <label>Pasa a ser</label><select id="ck-k">${L0.map(([k, t]) => `<option value="${k}">${esc(t)}</option>`).join('')}</select>
    <p class="muted sm" id="ck-n"></p><div class="err" id="ck-e"></div><div class="row" style="justify-content:flex-end;gap:6px"><button class="btn sec" id="ck-x">Cancelar</button><button class="btn" id="ck-ok">Cambiar</button></div>`);
  const note = () => { const k = $('#ck-k').value; $('#ck-n').textContent = k === 'botella' && rmT1() ? 'La botella queda intercalada en el cable más cercano (tiene que estar a menos de 60 m).' : k === 'ap' || k === 'caja' ? 'Después podés armarle el gabinete chico: alimentación, splitter y mini patchera.' : e.props?.gab && !['nodo', 'ap', 'caja', 'otro', 'cam'].includes(k) ? 'Ojo: el gabinete cargado en este punto se pierde con este tipo.' : ''; };
  $('#ck-k').onchange = note; note(); $('#ck-x').onclick = m.close;
  $('#ck-ok').onclick = async () => { const k = $('#ck-k').value, er = rmKindCheck(e, k); if (er) return void ($('#ck-e').textContent = er); m.close(); await rmChangeKind(e, k); };
}
function rmKindCheck(e, k){ if (k === 'botella' && rmT1()){ if (!RD.cbs.length) return 'No hay cables en la red.'; const sn = rdSnap(rdLL(e), RD.cbs.filter(c => c.kind !== 'drop')); if (!sn || sn.off > 60) return 'La botella tiene que quedar sobre un cable y este punto está lejos de todos (más de 60 m).'; } if (e.lat == null) return 'El elemento no tiene posición.'; return ''; }
async function rmChangeKind(e, k0){
  if (!needOnline()) return;
  const kind = k0 === 'cam' ? 'otro' : k0, label = (RM_KINDS().find(x => x[0] === k0) || [k0, k0])[1], descr = `${rdName(e)}: cambia de ${rmKindTxt(e).toLowerCase()} a ${label.toLowerCase()}`;
  const P = { ...(e.props || {}) };
  if (kind !== 'nodo'){ delete P.tipo; delete P.drop; }
  if (!['nodo', 'ap', 'caja', 'otro'].includes(kind)) delete P.gab;
  if (kind !== 'botella'){ delete P.sp; delete P.spl; }
  if (kind !== 'olt'){ delete P.olt; delete P.sala; }
  if (kind !== 'caja'){ delete P.n1; delete P.n2; delete P.in; delete P.ct; delete P.outs; }
  if (kind !== 'ap') delete P.t;
  if (kind === 'otro') P.sub = k0 === 'cam' ? 'cam' : 'otro'; else { delete P.sub; delete P.prob; }
  const geo = {}; if (kind === 'botella' && rmT1()){ const sn = rdSnap(rdLL(e), RD.cbs.filter(c => c.kind !== 'drop')); geo.cable_id = sn.c.id; geo.chain_m = Math.round(sn.chain); geo.lng = +sn.q[0].toFixed(6); geo.lat = +sn.q[1].toFixed(6); }
  else if (e.kind === 'botella'){ geo.cable_id = null; geo.chain_m = null; }
  // 1) en el lugar
  try { const { data: r, error } = await sb.rpc('net_apply', { p_net: RD.net.id, p_tk: 'el', p_id: e.id, p_op: 'upd', p_data: { kind, props: P, ...geo }, p_descr: descr });
    if (!error && r?.row?.kind === kind){ const i = RD.els.findIndex(x => x.id === e.id); if (i >= 0) RD.els[i] = r.row; RD.ch.unshift({ id: r.change, target_kind: 'el', target_id: e.id, op: 'upd', descr, status: r.status, created_name: me.full_name, created_at: new Date().toISOString() });
      rmClearCache(); toast('Tipo cambiado.'); RD.sel = e.id; rdBar(); rdDraw(); rdSide(); return; } } catch (er){ if (isNetErr(er)) return toast(errText(er)); }
  // 2) el servidor no cambia el tipo: elemento nuevo con los mismos datos, se le pasan cables e hijos y se da de baja el viejo
  const d = { kind, code: e.code || null, name: e.name || null, lng: +e.lng, lat: +e.lat, pos: e.pos === 'confirmada' ? 'confirmada' : 'estimada', props: P, ...geo };
  if (e.parent_id) d.parent_id = e.parent_id; if (e.port && kind === 'ap') d.port = e.port;
  const row = await rdApply('el', null, 'add', d, descr + ' (alta con el tipo nuevo)'); if (!row?.id) return;
  let bad = 0;
  for (const c of RD.cbs.filter(c => c.a_id === e.id || c.b_id === e.id)){ const upd = c.a_id === e.id ? { a_id: row.id } : { b_id: row.id }; const r = await rdApply('cb', c.id, 'upd', upd, `${c.name || 'Cable'}: ahora llega a ${rdName(row)}`); if (!r || (upd.a_id && r.a_id !== row.id) || (upd.b_id && r.b_id !== row.id)) bad++; }
  for (const x of RD.els.filter(x => x.parent_id === e.id)) await rdApply('el', x.id, 'upd', { parent_id: row.id }, `${rdName(x)}: ahora cuelga de ${rdName(row)}`);
  for (const x of RD.els.filter(x => x.props?.poste === e.id)) await rdApply('el', x.id, 'upd', { props: { ...x.props, poste: row.id } }, `${rdName(x)}: montado en ${rdName(row)}`);
  await rdApply('el', e.id, 'del', {}, descr + ' (baja del anterior)');
  RD.sel = row.id; rdBar(); rdDraw(); rdSide();
  toast(bad ? `Tipo cambiado. ${bad} cable${bad > 1 ? 's' : ''} no se pudo reconectar: tocá el cable y unilo de nuevo.` : 'Tipo cambiado.');
}
const rmClearCache = () => { for (const k of ['e', 'c', 'h']) IDB.del('kv', CUR_UID + ':net-' + k + '-' + RD.net.id).catch(() => {}); };
