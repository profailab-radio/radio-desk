const $ = id => document.getElementById(id);
const toast = t => { const m = $('msg'); m.textContent = t; m.style.display = 'block'; setTimeout(() => m.style.display = 'none', 5000); };
document.querySelectorAll('nav button').forEach(b => b.onclick = () => {
  document.querySelectorAll('nav button').forEach(x => x.classList.toggle('on', x === b));
  document.querySelectorAll('section').forEach(s => s.classList.toggle('on', s.id === b.dataset.t));
});
async function api(path, data) {
  const code = localStorage.getItem('code') || '';
  let r = await fetch('/api/' + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-access-code': code }, body: JSON.stringify(data) });
  if (r.status === 401) { const c = prompt('اكتب كود الدخول'); if (!c) throw new Error('مطلوب كود الدخول'); localStorage.setItem('code', c); return api(path, data); }
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || 'خطأ');
  return j;
}
const brief = () => ({ kind: $('kind').value, count: +$('count').value, guest: $('guest').value.trim(), job: $('job').value.trim(), goal: $('goal').value.trim(), show: $('show').value.trim(), tone: $('tone').value, notes: $('notes').value.trim(), noNames: $('noNames').checked });
async function busy(btn, fn) { const t = btn.textContent; btn.disabled = true; btn.textContent = 'جاري الكتابة...'; try { await fn(); } catch (e) { toast(e.message); } btn.disabled = false; btn.textContent = t; }
$('make').onclick = e => busy(e.target, async () => {
  const r = await api('segment', brief());
  ['intro', 'questions', 'links', 'closing'].forEach(k => { if ($(k)) $(k).value = r[k] || ''; });
  $('linkscard').style.display = $('kind').value === 'talk' ? 'none' : 'block';
  $('out').style.display = 'block';
});
document.querySelectorAll('[data-re]').forEach(b => b.onclick = e => busy(b, async () => {
  const k = b.dataset.re; const d = { ...brief(), part: k };
  if (k === 'questions') d.previous = $('questions').value;
  const r = await api('segment', d); $(k).value = r[k] || '';
}));
document.querySelectorAll('[data-copy]').forEach(b => b.onclick = async () => { await navigator.clipboard.writeText($(b.dataset.copy).value); toast('تم النسخ'); });
$('copyall').onclick = async () => { await navigator.clipboard.writeText(['المقدمة', $('intro').value, '', 'الأسئلة', $('questions').value, '', ...($('kind').value === 'talk' ? [] : ['فقرات الربط', $('links').value, '']), 'الخاتمة', $('closing').value].join('\n')); toast('تم النسخ'); };
$('mknews').onclick = e => busy(e.target, async () => {
  const v = $('regions').value; const regions = v === 'all' ? undefined : v === 'eg' ? ['eg', 'ar'] : ['world', 'ar'];
  const r = await api('news', { minutes: +$('min').value, regions, notes: $('nnotes').value.trim() });
  $('bulletin').value = r.bulletin;
  $('srcs').innerHTML = r.items.map(i => `<div>${i.source}: <a href="${i.link}" target="_blank" rel="noopener">${i.title.replace(/</g, '&lt;')}</a></div>`).join('');
  $('nout').style.display = 'block';
});

$('sugg').onclick = e => busy(e.target, async () => {
  const d = brief(); const prev = $('goals').dataset.prev; if (prev) d.previous = prev;
  const r = await api('segment', { ...d, goal: '', part: 'goals' });
  $('goals').dataset.prev = r.goals; const box = $('goals'); box.style.display = 'block';
  box.innerHTML = '<div class="src">اضغط على الهدف اللي يعجبك، أو اضغط اقترح أهداف تاني لأهداف جديدة</div>';
  r.goals.split('\n').filter(x => x.trim()).forEach(l => { const t = l.replace(/^\s*[\d٠-٩]+[\).\-\s]+/, ''); const b = document.createElement('div'); b.className = 'card'; b.style.cursor = 'pointer'; b.style.padding = '10px'; b.textContent = t; b.onclick = () => { $('goal').value = t; toast('تم اختيار الهدف'); }; box.appendChild(b); });
});

let lastIdea = 'ideas';
const runIdeas = (btn, what) => busy(btn, async () => {
  lastIdea = what;
  const d = { what, topic: $('topic').value.trim(), notes: $('inotes').value.trim() };
  if (btn.id === 'ideaAgain') d.previous = $('ideasText').value;
  const r = await api('ideas', d); $('ideasText').value = r.ideas; $('ideaOut').style.display = 'block';
});
$('ideaBtn').onclick = e => runIdeas(e.target, 'ideas');
$('nameBtn').onclick = e => runIdeas(e.target, 'names');
$('ideaAgain').onclick = e => runIdeas(e.target, lastIdea);
