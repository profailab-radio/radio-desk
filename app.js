const $ = id => document.getElementById(id);
const toast = (t, err) => { const m = $('msg'); m.textContent = t; m.className = err ? 'err' : ''; m.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => m.style.display = 'none', 4500); };
const ICONS = {
 mic:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6"/>',
 rows:'<path d="M3 5h18M3 12h18M3 19h18"/><circle cx="7" cy="5" r="0.6"/><circle cx="7" cy="12" r="0.6"/><circle cx="7" cy="19" r="0.6"/>',
 file:'<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
 wave:'<path d="M3 12h2M7 7v10M11 4v16M15 8v8M19 10v4M21 12h0"/>',
 news:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h6M7 13h10M7 16h10"/>',
 bulb:'<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.3 1 2.1h5c0-.8.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
 note:'<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
 box:'<path d="M3 8l9-5 9 5v8l-9 5-9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
 play:'<path d="M7 4l13 8-13 8z"/>',plus:'<path d="M12 5v14M5 12h14"/>',
 spark:'<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>',
 print:'<path d="M6 9V3h12v6M6 18H4v-8h16v8h-2M8 14h8v7H8z"/>',
 up:'<path d="M6 15l6-6 6 6"/>',down:'<path d="M6 9l6 6 6-6"/>',x:'<path d="M6 6l12 12M18 6L6 18"/>',redo:'<path d="M20 11a8 8 0 1 0-2 6M20 4v7h-7"/>'
};
const ico = n => `<svg class="i" viewBox="0 0 24 24">${ICONS[n]}</svg>`;
document.querySelectorAll('[data-i]').forEach(e => e.innerHTML = ico(e.dataset.i));
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pad = n => String(Math.floor(n)).padStart(2, '0');
const mmss = s => { s = Math.round(s); const a = Math.abs(s); return (s < 0 ? '-' : '') + pad(a / 60) + ':' + pad(a % 60); };
const hms = d => pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
setInterval(() => { $('clock').textContent = hms(new Date()); }, 500); $('clock').textContent = hms(new Date());

document.querySelectorAll('.rail button').forEach(b => b.onclick = () => {
  document.querySelectorAll('.rail button').forEach(x => x.classList.toggle('on', x === b));
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('on', v.id === 'v-' + b.dataset.v));
  if (b.dataset.v === 'arch') renderArch(); if (b.dataset.v === 'brief') renderSheet(); if (b.dataset.v === 'cue') renderCue();
});
const PH = 'فلان';
async function api(path, data) {
  const g = (data && data.guest) || ''; if (g.length > 1 && /^[\u0600-\u06FF\sA-Za-z.]+$/.test(g)) { const r = await api0(path, JSON.parse(JSON.stringify(data).split(g).join(PH))); return JSON.parse(JSON.stringify(r).split(PH).join(g)); }
  return api0(path, data);
}
async function api0(path, data) {
  const code = localStorage.getItem('code') || '';
  const r = await fetch('/api/' + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-access-code': code }, body: JSON.stringify(data) });
  if (r.status === 401) { const c = prompt('اكتب كود الدخول'); if (!c) throw new Error('مطلوب كود الدخول'); localStorage.setItem('code', c); return api0(path, data); }
  let j = {}; try { j = await r.json(); } catch {}
  if (!r.ok) throw new Error(j.error || 'حصل خطأ، حاول تاني');
  return j;
}
async function busy(btn, fn) { const t = btn.innerHTML; btn.disabled = true; btn.textContent = 'جاري الكتابة...'; try { await fn(); } catch (e) { toast(e.message, true); } btn.disabled = false; btn.innerHTML = t; }

// ---------- state ----------
const TYPES = { title: ['تتر', 'TITLE', '#a78bfa'], intro: ['مقدمة', 'INTRO', '#ffb020'], qa: ['محور حوار', 'Q&A', '#4fd1ff'], links: ['ربط', 'LINK', '#3ddc84'], break: ['فاصل', 'BREAK', '#8b93a7'], news: ['أخبار', 'NEWS', '#f472b6'], closing: ['خاتمة', 'CLOSE', '#ffb020'] };
const tinfo = t => TYPES[t] || TYPES.qa;
let kind = 'open', ep = { id: null, brief: {}, segments: [], bio: '', promo: '', social: '', soundbites: '' }, sel = -1;
document.querySelectorAll('#kindseg button').forEach(b => b.onclick = () => { kind = b.dataset.k; document.querySelectorAll('#kindseg button').forEach(x => x.classList.toggle('on', x === b)); });
const brief = () => ({ kind, count: +$('count').value, minutes: +$('minutes').value, guest: $('guest').value.trim(), job: $('job').value.trim(), goal: $('goal').value.trim(), show: $('show').value.trim(), tone: $('tone').value, notes: $('notes').value.trim(), noNames: $('noNames').checked });
// goals
$('sugg').onclick = e => busy(e.target, async () => {
  const d = brief(); if (!d.guest) throw new Error('اكتب اسم الضيف الأول'); const box = $('goals'); const prev = box.dataset.prev; if (prev) d.previous = prev;
  const r = await api('segment', { ...d, goal: '', part: 'goals' }); box.dataset.prev = r.goals; box.innerHTML = '<p class="sub" style="margin:10px 0 0">اضغط على الهدف المناسب، أو اضغط اقترح أهداف تاني لأهداف جديدة</p>';
  r.goals.split('\n').filter(x => x.trim()).forEach(l => { const t = l.replace(/^\s*[\d٠-٩]+[\).\-\s]+/, ''); const o = document.createElement('div'); o.className = 'goalopt'; o.textContent = t; o.onclick = () => { $('goal').value = t; toast('تم اختيار الهدف'); }; box.appendChild(o); });
});

// ---------- build rundown ----------
const DEMO = { segments: [
 { type: 'title', title: 'تتر البرنامج', min: 1, script: '', cue: 'موسيقى التتر تعلو ثم تنزل تحت صوت المذيع', mp: '' },
 { type: 'intro', title: 'مقدمة الحلقة', min: 3, script: 'أهلا بكم في حلقة جديدة. ضيفنا اليوم صاحب تجربة تستحق أن نسمعها، ومعاه هنتكلم عن أسئلة بتشغل ناس كتير.', cue: 'خلفية هادئة تحت الصوت', mp: '' },
 { type: 'qa', title: 'المحور الأول: البداية', min: 8, script: '1. حدثنا عن بدايتك.\n2. إيه أكتر موقف غيّر طريقك؟', cue: 'خلفية دافئة خفيفة', mp: '' },
 { type: 'break', title: 'فاصل', min: 2, script: '', cue: 'فاصل موسيقي ثم دخول الجزء الثاني', mp: '' },
 { type: 'closing', title: 'الخاتمة', min: 2, script: 'شكرا لضيفنا الكريم، وشكرا لكم على المتابعة. إلى لقاء قريب.', cue: 'موسيقى الختام', mp: '' }], bio: '', promo: '', social: '', soundbites: '' };
function load(o) { ep = { ...ep, ...o }; ep.segments = ep.segments || []; sel = ep.segments.length ? 0 : -1; $('setup').style.display = 'none'; $('studiobox').style.display = 'grid'; $('start').value = ep.start || $('airtime').value || '20:00'; draw(); }
$('make').onclick = e => busy(e.target, async () => {
  const b = brief(); if (!b.guest) throw new Error('اكتب اسم الضيف الأول'); if (!b.goal) throw new Error('اكتب هدف الحوار، أو اضغط اقترح أهداف');
  const r = await api('segment', { ...b, part: 'rundown' }); ep = { id: null, brief: b, start: $('airtime').value, ...r }; load(ep);
});
$('demo').onclick = () => { ep = { id: null, brief: { ...brief(), guest: $('guest').value || 'ضيف تجريبي', minutes: 16, kind }, start: $('airtime').value, ...JSON.parse(JSON.stringify(DEMO)) }; load(ep); };
const total = () => ep.segments.reduce((a, s) => a + (+s.min || 0), 0);
const startMs = () => { const [h, m] = ($('start').value || '20:00').split(':').map(Number); const d = new Date(); d.setHours(h, m, 0, 0); return d; };
const hm = d => pad(d.getHours()) + ':' + pad(d.getMinutes());
function draw() {
  const L = $('list'); L.innerHTML = ''; let t = startMs().getTime();
  $('eptitle').innerHTML = '<b>' + esc(ep.brief.show || 'حلقة') + '</b> · ' + esc(ep.brief.guest || '');
  ep.segments.forEach((s, i) => {
    const [lab, code, col] = tinfo(s.type); const r = document.createElement('div');
    r.className = 'seg-row' + (i === sel ? ' sel' : '') + (live.on && i === live.i ? ' cur' : '') + (live.on && i < live.i ? ' done' : ''); r.style.setProperty('--c', col);
    r.innerHTML = `<div class="tc">${hm(new Date(t))}<small>${mmss(s.min * 60)}</small></div><div class="stripe"></div><div class="sb"><div class="t"><span class="k">${code}</span>${esc(s.title)}</div><div class="cu">${esc(s.cue || (s.script || '').slice(0, 80))}</div></div><div class="act no-print"><button data-a="up">${ico('up')}</button><button data-a="dn">${ico('down')}</button></div>`;
    r.onclick = ev => { const a = ev.target.closest('[data-a]'); if (a) { const j = a.dataset.a === 'up' ? i - 1 : i + 1; if (j >= 0 && j < ep.segments.length) { [ep.segments[i], ep.segments[j]] = [ep.segments[j], ep.segments[i]]; sel = j; draw(); } return; } sel = i; draw(); };
    L.appendChild(r); t += s.min * 60000;
  });
  const tg = (ep.brief.minutes || total()) * 60, rt = total() * 60, d = rt - tg;
  $('tgt').textContent = mmss(tg); $('rt').textContent = mmss(rt); $('ou').textContent = (d > 0 ? '+' : d < 0 ? '-' : '±') + mmss(Math.abs(d)); $('ou').style.color = d > 30 ? 'var(--red)' : Math.abs(d) > 0 ? 'var(--amber)' : 'var(--led)';
  const m = $('meter'); m.className = 'meter' + (rt > tg + 30 ? ' over' : rt > tg ? ' near' : ''); m.firstElementChild.style.width = Math.min(100, rt / tg * 100) + '%';
  inspect();
}
$('start').onchange = () => { ep.start = $('start').value; draw(); };
function inspect() {
  const P = $('insp'); const s = ep.segments[sel]; if (!s) { P.innerHTML = '<div class="empty">اختر عنصرا من الرن شيت</div>'; return; }
  const opts = Object.entries(TYPES).map(([k, v]) => `<option value="${k}" ${k === s.type ? 'selected' : ''}>${v[0]}</option>`).join('');
  P.innerHTML = `<div class="g2"><div><label class="l">العنوان</label><input id="i_t" value="${esc(s.title)}"></div><div><label class="l">النوع</label><select id="i_k">${opts}</select></div></div>
  <div class="g2"><div><label class="l">المدة (دقيقة)</label><input id="i_m" type="number" min="0.5" step="0.5" value="${s.min}" style="direction:ltr"></div><div><label class="l">كيو الموسيقى / المخرج</label><input id="i_c" value="${esc(s.cue)}"></div></div>
  <div style="flex:1;display:flex;flex-direction:column"><label class="l">النص</label><textarea id="i_s">${esc(s.script)}</textarea></div>
  <div class="row no-print"><button class="btn s" id="i_re">${ico('redo')}إعادة كتابة</button><button class="btn g s" id="i_cp">نسخ</button><button class="btn g s" id="i_del">${ico('x')}حذف</button></div>`;
  const bind = (id, k, num) => $(id).oninput = $(id).onchange = () => { s[k] = num ? (+$(id).value || 1) : $(id).value; if (k !== 'script') draw(); };
  bind('i_t', 'title'); bind('i_k', 'type'); bind('i_m', 'min', true); bind('i_c', 'cue'); bind('i_s', 'script');
  $('i_cp').onclick = () => { navigator.clipboard.writeText(s.script); toast('تم النسخ'); };
  $('i_del').onclick = () => { ep.segments.splice(sel, 1); sel = Math.min(sel, ep.segments.length - 1); draw(); };
  $('i_re').onclick = e => busy(e.target, async () => { const r = await api('segment', { ...ep.brief, part: 'segscript', segment: s }); s.script = r.script; inspect(); });
}
$('addseg').onclick = () => { ep.segments.splice(sel + 1, 0, { type: 'qa', title: 'عنصر جديد', min: 2, script: '', cue: '', mp: '' }); sel = sel + 1; draw(); };
$('newEp').onclick = () => { if (!confirm('تبدأ حلقة جديدة؟ احفظ الحالية الأول.')) return; stopLive(); ep = { id: null, brief: {}, segments: [] }; $('setup').style.display = 'grid'; $('studiobox').style.display = 'none'; $('eptitle').textContent = 'لا توجد حلقة مفتوحة'; };
function plain() { let t = (ep.brief.show || 'حلقة') + ' | ' + (ep.brief.guest || '') + '\n\n'; let c = startMs().getTime(); ep.segments.forEach(s => { t += hm(new Date(c)) + '  [' + tinfo(s.type)[0] + '] ' + s.title + ' (' + mmss(s.min * 60) + ')\n' + (s.cue ? 'كيو: ' + s.cue + '\n' : '') + (s.script ? s.script + '\n' : '') + '\n'; c += s.min * 60000; }); return t; }
$('dl').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([plain()], { type: 'text/plain;charset=utf-8' })); a.download = 'episode.txt'; a.click(); };

// ---------- live mode ----------
const live = { on: false, i: 0, t0: 0, plannedAt: 0, tick: null };
function startLive() { if (!ep.segments.length) return; live.on = true; live.i = 0; live.t0 = Date.now(); live.t00 = Date.now(); $('live').classList.add('on'); $('lamp').classList.add('on'); $('vu').classList.remove('off'); $('golive').style.display = 'none'; sel = 0; liveTick(); live.tick = setInterval(liveTick, 250); draw(); }
function stopLive() { live.on = false; clearInterval(live.tick); $('live').classList.remove('on'); $('lamp').classList.remove('on'); $('vu').classList.add('off'); $('golive').style.display = ''; draw(); }
function goto(i) { if (i < 0 || i >= ep.segments.length) { if (i >= ep.segments.length) stopLive(); return; } live.i = i; live.t0 = Date.now(); sel = i; draw(); }
function liveTick() {
  const s = ep.segments[live.i]; if (!s) return; const left = s.min * 60 - (Date.now() - live.t0) / 1000; const e = $('lcd');
  e.textContent = mmss(left); e.className = 'cd' + (left < 0 ? ' e' : left < 30 ? ' w' : '');
  $('lvt').textContent = s.title; $('lvl').textContent = 'ON AIR · ' + tinfo(s.type)[1] + ' · ' + (live.i + 1) + '/' + ep.segments.length;
  const planned = ep.segments.slice(0, live.i).reduce((a, x) => a + x.min * 60, 0), actual = (Date.now() - live.t00) / 1000, d = actual - planned - (Date.now() - live.t0) / 1000 + (Date.now() - live.t0) / 1000 - 0;
  const drift = (live.t0 - live.t00) / 1000 - planned; $('drift').textContent = 'DRIFT ' + (drift > 0 ? '+' : '') + mmss(drift) + (drift > 5 ? ' متأخر' : drift < -5 ? ' متقدم' : ' على الوقت');
  $('drift').style.color = drift > 20 ? 'var(--red)' : drift < -20 ? 'var(--amber)' : 'var(--led)';
}
$('golive').onclick = startLive; $('lnext').onclick = () => goto(live.i + 1); $('lprev').onclick = () => goto(live.i - 1); $('lend').onclick = stopLive;
document.addEventListener('keydown', e => { if (!live.on || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if (e.code === 'Space' || e.key === 'ArrowLeft') { e.preventDefault(); goto(live.i + 1); } if (e.key === 'ArrowRight') goto(live.i - 1); });

// ---------- briefing sheet & cue sheet ----------
function renderSheet() {
  const b = ep.brief || {}; const S = $('sheet'); if (!ep.segments.length) { S.innerHTML = '<div class="empty" style="color:#6b6450">ابنِ حلقة الأول من الرن شيت</div>'; return; }
  let c = startMs().getTime(); const rows = ep.segments.map(s => { const r = `<tr><td>${hm(new Date(c))}</td><td>${esc(s.title)}</td><td>${mmss(s.min * 60)}</td></tr>`; c += s.min * 60000; return r; }).join('');
  const qs = ep.segments.filter(s => s.type === 'qa').map(s => `<h4>${esc(s.title)}</h4><p>${esc(s.script)}</p>`).join('');
  S.innerHTML = `<div class="m">GUEST BRIEFING SHEET</div><h2>${esc(b.guest)}</h2><div class="m">${esc(b.job)} · ${esc(b.show || '')} · ${mmss((b.minutes || total()) * 60)}</div>
  <h4>هدف الحوار</h4><p>${esc(b.goal)}</p>${ep.bio ? '<h4>نبذة عن الضيف</h4><p>' + esc(ep.bio) + '</p>' : ''}
  <h4>الجدول</h4><table class="t" style="color:#16130a"><tr><th>الوقت</th><th>الفقرة</th><th>المدة</th></tr>${rows}</table>
  <h4>محاور الأسئلة</h4>${qs}${ep.soundbites ? '<h4>جمل لافتة</h4><p>' + esc(ep.soundbites) + '</p>' : ''}${ep.promo ? '<h4>برومو</h4><p>' + esc(ep.promo) + '</p>' : ''}${ep.social ? '<h4>بوست</h4><p>' + esc(ep.social) + '</p>' : ''}`;
}
function renderCue() {
  const B = $('cuebox'); if (!ep.segments.length) { B.innerHTML = '<div class="empty">ابنِ حلقة الأول</div>'; return; }
  let c = startMs().getTime(); B.innerHTML = '<table class="t"><tr><th>#</th><th>الوقت</th><th>النوع</th><th>الفقرة</th><th>كيو</th><th>وصف موسيقى للتوليد</th></tr>' + ep.segments.map((s, i) => { const r = `<tr><td style="font-family:var(--mono)">${i + 1}</td><td style="font-family:var(--mono);color:var(--amber)">${hm(new Date(c))}</td><td style="color:${tinfo(s.type)[2]}">${tinfo(s.type)[1]}</td><td>${esc(s.title)}</td><td>${esc(s.cue)}</td><td style="direction:ltr;text-align:left;color:var(--mu)">${esc(s.mp)}</td></tr>`; c += s.min * 60000; return r; }).join('') + '</table>';
}

// ---------- archive ----------
const getArch = () => { try { return JSON.parse(localStorage.getItem('eps') || '[]'); } catch { return []; } };
$('saveEp').onclick = () => { const a = getArch(); ep.start = $('start').value; if (!ep.id) ep.id = Date.now(); const i = a.findIndex(x => x.id === ep.id); const c = JSON.parse(JSON.stringify(ep)); c.saved = Date.now(); if (i >= 0) a[i] = c; else a.unshift(c); localStorage.setItem('eps', JSON.stringify(a.slice(0, 50))); toast('تم حفظ الحلقة'); };
function renderArch() {
  const a = getArch(), B = $('archlist'); B.innerHTML = a.length ? '' : '<div class="empty">لا توجد حلقات محفوظة</div>';
  a.forEach(x => { const d = document.createElement('div'); d.className = 'hist'; d.innerHTML = `<div><b>${esc(x.brief.show || 'حلقة')} · ${esc(x.brief.guest || '')}</b><small>${new Date(x.saved).toLocaleString('ar-EG')} · ${x.segments.length} عناصر</small></div><div class="row"><button class="btn s">فتح</button><button class="btn g s">حذف</button></div>`;
    d.querySelectorAll('button')[0].onclick = () => { document.querySelector('.rail [data-v=studio]').click(); load(JSON.parse(JSON.stringify(x))); };
    d.querySelectorAll('button')[1].onclick = () => { localStorage.setItem('eps', JSON.stringify(getArch().filter(y => y.id !== x.id))); renderArch(); }; B.appendChild(d); });
}

// ---------- news ----------
document.querySelectorAll('[data-copy]').forEach(b => b.onclick = async () => { await navigator.clipboard.writeText($(b.dataset.copy).value); toast('تم النسخ'); });
$('mknews').onclick = e => busy(e.target, async () => {
  const v = $('regions').value; const regions = v === 'all' ? undefined : v === 'eg' ? ['eg', 'ar'] : ['world', 'ar'];
  const r = await api('news', { count: +$('ncount').value, minutes: +$('min').value, regions, notes: $('nnotes').value.trim() });
  $('bulletin').value = r.bulletin; $('srcs').innerHTML = '';
  r.items.forEach(i => { const d = document.createElement('div'); d.append(i.source + (i.date ? ' (' + i.date + ')' : '') + ': '); const a = document.createElement('a'); a.href = /^https?:/.test(i.link) ? i.link : '#'; a.target = '_blank'; a.rel = 'noopener'; a.textContent = i.title; d.append(a); $('srcs').append(d); });
  $('srcs').prepend('جُمعت في ' + new Date(r.fetchedAt || Date.now()).toLocaleString('ar-EG') + ' | المصدر والتاريخ مذكوران لكل خبر');
  $('nout').style.display = 'block';
});
// ---------- ideas ----------
let lastIdea = 'ideas';
const runIdeas = (btn, what) => busy(btn, async () => { lastIdea = what; const d = { what, topic: $('topic').value.trim(), notes: $('inotes').value.trim() }; if (btn.id === 'ideaAgain') d.previous = $('ideasText').value; const r = await api('ideas', d); $('ideasText').value = r.ideas; $('ideaOut').style.display = 'block'; });
$('ideaBtn').onclick = e => runIdeas(e.target, 'ideas'); $('nameBtn').onclick = e => runIdeas(e.target, 'names'); $('ideaAgain').onclick = e => runIdeas(e.target, lastIdea);
// ---------- music beds (Web Audio, free, no files) ----------
const MOODS = { calm: { n: [0, 4, 7, 11], r: 110, o: 'sine', f: 800 }, warm: { n: [0, 3, 7, 10], r: 98, o: 'triangle', f: 1000 }, news: { n: [0, 7, 12, 7], r: 130.8, o: 'sawtooth', f: 700, pulse: 0.5 }, drama: { n: [0, 3, 6, 10], r: 87.3, o: 'sawtooth', f: 500 }, upbeat: { n: [0, 4, 7, 12], r: 146.8, o: 'square', f: 1400, pulse: 0.25 } };
let actx = null, bed = null;
function stopBed() { if (!bed) return; const { g, nodes, t } = bed; const now = actx.currentTime; g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(g.gain.value, now); g.gain.linearRampToValueAtTime(0.0001, now + 1.5); setTimeout(() => nodes.forEach(n => { try { n.stop(); } catch {} }), 1700); clearInterval(t); bed = null; }
function startBed(k) {
  stopBed(); actx = actx || new (window.AudioContext || window.webkitAudioContext)(); actx.resume(); const m = MOODS[k]; if (!m) return;
  const g = actx.createGain(); g.gain.value = 0.0001; const filt = actx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = m.f; g.connect(filt); filt.connect(actx.destination);
  const nodes = []; m.n.forEach((st, i) => { const o = actx.createOscillator(); o.type = m.o; o.frequency.value = m.r * Math.pow(2, st / 12); o.detune.value = (i - 1.5) * 6; const og = actx.createGain(); og.gain.value = 0.18; o.connect(og); og.connect(g); o.start(); nodes.push(o); });
  const lfo = actx.createOscillator(); lfo.frequency.value = m.pulse || 0.12; const lg = actx.createGain(); lg.gain.value = 250; lfo.connect(lg); lg.connect(filt.frequency); lfo.start(); nodes.push(lfo);
  g.gain.linearRampToValueAtTime((+$('mvol').value / 100) * 0.5, actx.currentTime + 2);
  bed = { g, nodes, t: setInterval(() => { if (bed) g.gain.setTargetAtTime((+$('mvol').value / 100) * 0.5, actx.currentTime, 0.2); }, 300) };
}
document.querySelectorAll('[data-mood]').forEach(b => b.onclick = () => { document.querySelectorAll('[data-mood]').forEach(x => x.classList.toggle('on', x === b)); startBed(b.dataset.mood); });
$('mstop').onclick = () => { stopBed(); document.querySelectorAll('[data-mood]').forEach(x => x.classList.remove('on')); };

let lastQ = '';
const ans = () => ({ purpose: $('m_purpose').value, mood: $('m_mood').value, instruments: $('m_instruments').value, tempo: $('m_tempo').value, length: $('m_length').value, vocals: $('m_vocals').value, extra: $('m_extra').value.trim() });
function showMusic(r) { $('mres').style.display = 'block'; $('m_final').value = r.prompt || ''; $('m_ar').textContent = r.arabic || ''; lastQ = r.question || ''; $('m_q').style.display = lastQ ? 'block' : 'none'; $('m_q').textContent = lastQ; $('m_reply').style.display = lastQ ? 'block' : 'none'; $('mrefine').style.display = lastQ ? 'inline-flex' : 'none'; $('m_reply').value = ''; $('m_tips').textContent = [r.tips, r.search ? 'كلمات بحث للمكتبات المجانية: ' + r.search : ''].filter(Boolean).join(' | '); }
$('mprompt').onclick = e => busy(e.target, async () => showMusic(await api('music', { answers: ans() })));
$('mrefine').onclick = e => busy(e.target, async () => { if (!$('m_reply').value.trim()) throw new Error('اكتب إجابتك الأول'); showMusic(await api('music', { answers: ans(), step: 'refine', question: lastQ, reply: $('m_reply').value.trim() })); });

document.querySelectorAll('img.ph').forEach(i => i.src = $('phmain').src);
// ---------- themes ----------
function setTheme(t) { document.documentElement.dataset.theme = t === 'dark' ? '' : t; try { localStorage.setItem('theme', t); } catch {} document.querySelectorAll('#themes button').forEach(b => b.classList.toggle('on', b.dataset.t === t)); }
document.querySelectorAll('#themes button').forEach(b => b.onclick = () => setTheme(b.dataset.t));
setTheme((() => { try { return localStorage.getItem('theme') || 'dark'; } catch { return 'dark'; } })());

// ---------- audio: transcribe + analyze ----------
const SR = 16000, CHUNK = 75, MAXS = 600;
function wavB64(f32) {
  const n = f32.length, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf); const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, SR, true); v.setUint32(28, SR * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) { const s = Math.max(-1, Math.min(1, f32[i])); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
  const u = new Uint8Array(buf); let bin = ''; for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(bin);
}
async function toMono16k(file) {
  const ab = await file.arrayBuffer(); const ac = new (window.AudioContext || window.webkitAudioContext)(); let d;
  try { d = await ac.decodeAudioData(ab); } catch { throw new Error('المتصفح لم يقدر يقرأ الملف ده، جرب mp3 أو wav أو m4a'); } finally { ac.close && ac.close(); }
  if (d.duration > MAXS + 5) throw new Error('الملف أطول من 10 دقائق. قص جزء منه وارفعه تاني.');
  const off = new OfflineAudioContext(1, Math.ceil(d.duration * SR), SR); const src = off.createBufferSource(); src.buffer = d; src.connect(off.destination); src.start();
  return (await off.startRendering()).getChannelData(0);
}
function aiConsent() {
  return new Promise(res => {
    try { if (sessionStorage.getItem('aiAudioAck') === '1') return res(true); } catch {}
    const ov = document.createElement('div'); ov.className = 'aiov';
    ov.innerHTML = '<div class="aimod" role="dialog" aria-modal="true">'
      + '<h3>تحذير قبل إرسال الصوت للذكاء الاصطناعي</h3>'
      + '<p>الملف اللي هترفعه بيتبعت لخدمة <b>Gemini المجانية</b> عشان يتفرغ ويتحلل. في النسخ المجانية المحتوى ممكن تُراجعه فرق بشرية عند جوجل، ومش مضمون إنه يتحفظ سرا.</p>'
      + '<ul><li>متحملش تسجيل حقيقي لمقابلة مع ضيف.</li><li>متحملش ملاحظات خاصة ولا صوت داخلي للفريق.</li><li>ارفع صوتا من إنتاجك أنت، أو صوتا متاحا للعامة، أو صوتا صناعيا للتجربة.</li></ul>'
      + '<label class="aick"><input type="checkbox" id="aickb"><span>فاهم، والصوت اللي هرفعه مش سري ومفيهوش بيانات حد.</span></label>'
      + '<div class="row" style="margin-top:14px;justify-content:flex-end"><button class="btn g s" id="ainc">إلغاء</button><button class="btn" id="aiok" disabled>أرسل للتحليل</button></div>'
      + '</div>';
    document.body.appendChild(ov);
    const done = v => { ov.remove(); res(v); };
    const ok = ov.querySelector('#aiok');
    ov.querySelector('#aickb').onchange = e => { ok.disabled = !e.target.checked; };
    ov.querySelector('#ainc').onclick = () => done(false);
    ok.onclick = () => { try { sessionStorage.setItem('aiAudioAck', '1'); } catch {} done(true); };
    ov.onclick = e => { if (e.target === ov) done(false); };
  });
}
$('agoBtn').onclick = e => busy(e.target, async () => {
  if (!(await aiConsent())) { $('astat').textContent = 'لم يتم الإرسال. لازم توافق على التحذير الأول.'; return; }
  const f = $('afile').files[0]; if (!f) throw new Error('اختار ملف صوتي الأول');
  const st = $('astat'); st.textContent = 'جاري قراءة الملف...'; $('aout').style.display = 'none';
  const pcm = await toMono16k(f); const per = CHUNK * SR, n = Math.ceil(pcm.length / per); const parts = [];
  for (let i = 0; i < n; i++) {
    st.textContent = `تفريغ الجزء ${i + 1} من ${n}...`;
    const r = await api('audio', { part: 'transcribe', mime: 'audio/wav', audio: wavB64(pcm.subarray(i * per, (i + 1) * per)) });
    if (r.text && !/^\[لا يوجد كلام\]$/.test(r.text.trim())) parts.push(r.text.trim());
  }
  const text = parts.join('\n\n'); if (!text) throw new Error('لم أجد كلام واضح في الملف');
  $('atext').value = text; st.textContent = 'جاري التلخيص واستخراج الأخبار...';
  const a = await api('audio', { part: 'analyze', text });
  $('asum').textContent = a.summary || ''; $('atop').textContent = a.topics && a.topics.length ? 'المواضيع: ' + a.topics.join(' | ') : '';
  const box = $('anews'); box.innerHTML = ''; if (!a.news.length) box.textContent = 'لا توجد أخبار واضحة في المقطع.';
  a.news.forEach((x, i) => { const d = document.createElement('div'); d.className = 'hist'; const l = document.createElement('div'); const b = document.createElement('b'); b.textContent = (i + 1) + '. ' + x.headline + (x.importance ? ' (' + x.importance + ')' : ''); const s = document.createElement('small'); s.textContent = x.detail; l.append(b, s); d.append(l); box.append(d); });
  $('aout').style.display = 'block'; st.textContent = 'تم. ' + n + ' جزء.';
});

if (/[?&]demo/.test(location.search)) { $('guest').value = 'د. أحمد سالم'; $('job').value = 'استشاري تنمية بشرية'; $('show').value = 'حكاية ضيف'; $('demo').click(); if (/live/.test(location.search)) startLive(); if (/sheet/.test(location.search)) document.querySelector('.rail [data-v=brief]').click(); }
