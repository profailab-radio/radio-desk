/* مكتب التحرير: بطاقات الأخبار، المراجعة والاعتماد، شاشة المذيع، القوالب، الإدارة */
(() => {
const S = { me: null, boot: null, items: [], cards: [], clusters: [], sel: new Set(), tab: 'cards', lang: 'fusha', target: 5, f: { q: '', region: 'all', period: '0' }, open: {}, users: [], fetched: '', manual: false, busyMsg: '', breader: '', bwriter: '', btype: 'general', bweather: 'inline', bsports: 'inline', bul: null };
const css = document.createElement('style'); css.textContent = `
.dk-tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;align-items:center}
.dk-tabs button{all:unset;cursor:pointer;padding:9px 14px;border-radius:9px;background:var(--g1);border:1px solid var(--ln);color:var(--mu);font-weight:600;font-size:14px}
.dk-tabs button.on{background:var(--g3);color:var(--amber);border-color:var(--amber)}
.dk-tabs .sp{flex:1}.dk-who{font-size:13px;color:var(--mu)}
.dk-b{display:inline-block;min-width:18px;padding:0 6px;border-radius:9px;background:var(--amber);color:#1a1200;font-size:12px;font-weight:700;margin-inline-start:6px;text-align:center}
.dk-card{background:var(--g1);border:1px solid var(--ln);border-radius:12px;padding:14px;margin-top:10px}
.dk-card.sel{border-color:var(--amber);box-shadow:0 0 0 2px rgba(255,176,32,.15)}
.dk-card h4{margin:0 0 6px;font-size:16px;line-height:1.7}
.dk-meta{font-size:12.5px;color:var(--mu);display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.dk-src{display:flex;flex-direction:column;gap:3px;margin:8px 0;font-size:13px}
.dk-src a{color:var(--amber)}
.dk-tag{display:inline-block;padding:2px 9px;border-radius:99px;font-size:12px;font-weight:600;background:var(--g3);color:var(--tx);border:1px solid var(--ln)}
.dk-tag.ok{background:rgba(61,220,132,.15);color:var(--led);border-color:var(--led)}
.dk-tag.warn{background:rgba(255,176,32,.15);color:var(--amber);border-color:var(--amber)}
.dk-tag.bad{background:rgba(255,92,92,.15);color:var(--red);border-color:var(--red)}
.dk-warn{background:rgba(255,176,32,.12);border:1px solid var(--amber);border-radius:8px;padding:7px 10px;font-size:13px;margin:6px 0}
.dk-bar{position:sticky;bottom:0;background:var(--g1);border:1px solid var(--amber);border-radius:12px;padding:10px 14px;margin-top:12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;z-index:5}
.dk-g{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-top:10px}
.dk-cm{font-size:13px;border-inline-start:3px solid var(--amber);padding:4px 10px;margin:6px 0;background:var(--g0)}
.dk-log{font-size:12.5px;color:var(--mu);line-height:1.9;max-height:180px;overflow:auto;margin-top:6px}
.dk-pres{background:var(--g0);border:1px solid var(--ln);border-radius:12px;padding:18px;margin-top:12px}
.dk-pres .tx{font-size:22px;line-height:2.1;margin:8px 0;white-space:pre-wrap}
.dk-pres .at{color:var(--amber);font-size:16px}
table.dk-t{width:100%;border-collapse:collapse;font-size:14px}.dk-t th,.dk-t td{border-bottom:1px solid var(--ln);padding:8px 6px;text-align:start}.dk-t td.c,.dk-t th.c{text-align:center}
.dk-note{font-size:13px;color:var(--mu);margin:6px 0}
.dk-login{max-width:420px;margin:30px auto}
.dk-ref{background:rgba(255,176,32,.12);border:1px solid var(--amber);border-radius:8px;padding:8px 10px;font-size:13px;margin-bottom:8px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
@media(max-width:700px){.dk-pres .tx{font-size:19px}.dk-t{font-size:13px}}
`; document.head.appendChild(css);

const AR = s => String(s || '').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[إأآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).toLowerCase();
const STOP = new Set('في من على الى الي عن مع بعد قبل بين هذا هذه ذلك التي الذي كان كما ان ايضا لا ما قد حتى او ثم هو هي هم بعض عند خلال امام ضد قال قالت اعلن'.split(' '));
const toks = t => new Set(AR(t).split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2 && !STOP.has(w)));
const numsOf = t => new Set((AR(t).match(/\d+(?:[.,]\d+)?/g) || []).map(x => x.replace(',', '.')));
const cairo = iso => { const t = Date.parse(iso); return isNaN(t) ? 'غير متاح من المصدر' : new Date(t).toLocaleString('ar-EG', { timeZone: 'Africa/Cairo', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) + ' (القاهرة)'; };
const cairoMs = ms => new Date(ms).toLocaleString('ar-EG', { timeZone: 'Africa/Cairo', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });
const words = t => (String(t || '').trim().match(/\S+/g) || []).length;
const secs = (t, attr) => Math.round((words(t) + words(attr)) / 2.2);
const fsec = s => s < 60 ? s + ' ث' : Math.floor(s / 60) + ' د ' + (s % 60 ? (s % 60) + ' ث' : '');
const can = a => !!(S.me && S.me.can.includes(a));
const KIND = { press: 'تغطية صحفية', official: 'بيان رسمي', statement: 'تصريح' };
const VER = { unverified: 'غير متحقق', verified: 'متحقق', conflict: 'متعارض' };
const ST = { draft: 'مسودة', review: 'قيد المراجعة', approved: 'معتمد للهواء' };
const sugAttr = (kind, srcs) => { const n = [...new Set(srcs.map(s => s.source))].join(' و'); return kind === 'official' ? 'في بيان رسمي نقلته ' + n : kind === 'statement' ? 'وفي تصريح نقلته ' + n : 'بحسب ' + n; };
const tk = () => { try { return localStorage.getItem('dtok') || ''; } catch { return ''; } };

async function post(path, data) {
  const r = await fetch('/api/' + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-session': tk() }, body: JSON.stringify(data) });
  let j = {}; try { j = await r.json(); } catch {}
  if (r.status === 401 && S.me) { S.me = null; try { localStorage.removeItem('dtok'); } catch {} render(); }
  if (!r.ok) { const e = new Error(j.error || 'حصل خطأ، حاول تاني'); e.status = r.status; e.data = j; throw e; }
  return j;
}
const D = (op, data) => post('desk', { op, ...data });
const guard = async fn => { try { return await fn(); } catch (e) { toast(e.message, true); } };

// ---------- shell ----------
const sec_ = $('v-news'); const old = document.createElement('div'); old.id = 'oldnews'; old.style.display = 'none';
while (sec_.firstChild) old.appendChild(sec_.firstChild);
const root = document.createElement('div'); root.id = 'dk'; sec_.append(root, old);

function tabsHtml() {
  const rv = S.items.filter(i => i.status === 'review').length;
  const T = [['cards', 'بطاقات الأخبار'], ['items', 'التحرير والمراجعة' + (rv && can('approve') ? `<span class="dk-b">${rv}</span>` : '')], ['pres', 'شاشة المذيع']];
  if (S.me) T.push(['acct', can('users') ? 'لوحة التحكم' : 'حسابي']);
  T.push(['old', 'نشرة سريعة (بدون مراجعة)']);
  return `<div class="dk-tabs">${T.map(([k, l]) => `<button data-t="${k}" class="${S.tab === k ? 'on' : ''}">${l}</button>`).join('')}<span class="sp"></span>${S.me ? `<span class="dk-who">${esc(S.me.name)} · ${esc(S.me.roleLabel)}</span><button data-a="logout">خروج</button>` : ''}</div>`;
}
let authMode = 'login';
function loginHtml(why, ns) {
  const u = (ns || '') + 'u', w = (ns || '') + 'p';
  return `<form class="panel dk-login" data-mode="login" autocomplete="on"><h2 class="h">تسجيل الدخول</h2><p class="sub">${why || 'مكتب التحرير للفريق: الأخبار المشتركة، المراجعة والاعتماد.'}</p><label class="l" for="${u}">اسم المستخدم</label><input id="${u}" name="username" type="text" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" style="direction:ltr;text-align:left"><label class="l" style="margin-top:10px" for="${w}">كلمة المرور</label><input id="${w}" name="password" type="password" autocomplete="current-password" style="direction:ltr;text-align:left"><div class="row" style="margin-top:12px"><button class="btn" type="submit">دخول</button><button class="btn g s" type="button" data-a="tosignup">اشتراك جديد</button></div><p class="dk-note">معندكش حساب؟ اضغط "اشتراك جديد" واعمل واحد في دقيقة. الحساب الجديد بيبقى مذيع ويقدر يعمل قوالبه لوحده.</p></form>`;
}
function signupHtml(why, ns) {
  const a = (ns || '') + 'sn', b2 = (ns || '') + 'su', c = (ns || '') + 'sp';
  return `<form class="panel dk-login" data-mode="signup" autocomplete="on"><h2 class="h">اشتراك جديد</h2><p class="sub">${why || 'اعمل حسابك بنفسك، وبعدها تقدر تعمل قوالب برامجك وتستخدم ديسك الأخبار.'}</p><label class="l" for="${a}">اسمك</label><input id="${a}" name="name" type="text" autocomplete="name"><label class="l" style="margin-top:10px" for="${b2}">اسم المستخدم (إنجليزي، 3 أحرف على الأقل)</label><input id="${b2}" name="username" type="text" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" style="direction:ltr;text-align:left"><label class="l" style="margin-top:10px" for="${c}">كلمة المرور (8 أحرف أو أكثر)</label><input id="${c}" name="password" type="password" autocomplete="new-password" style="direction:ltr;text-align:left"><label class="l" style="margin-top:10px">تأكيد كلمة المرور</label><input name="password2" type="password" autocomplete="new-password" style="direction:ltr;text-align:left"><div class="row" style="margin-top:12px"><button class="btn" type="submit">اشترك وابدأ</button><button class="btn g s" type="button" data-a="tologin">عندي حساب</button></div><p class="dk-note">اسم المستخدم بحروف إنجليزي وأرقام، ومش متكرر. مدير النظام هو اللي يرقّي حد لمدير أو يوقف حساب.</p></form>`;
}

function render() {
  const paneOld = S.tab === 'old'; old.style.display = paneOld ? '' : 'none';
  if (!S.me) { root.innerHTML = tabsHtml() + (paneOld ? '' : (authMode === 'signup' ? signupHtml() : loginHtml())); bindTabs(); renderTpl(); renderAuth(); return; }
  if (S.tab === 'acct' && can('users') && !S.usersLoaded) { S.usersLoaded = 1; loadUsers(); }
  let h = tabsHtml();
  if (S.tab === 'cards') h += cardsHtml(); else if (S.tab === 'items') h += itemsHtml(); else if (S.tab === 'pres') h += presHtml(); else if (S.tab === 'acct') h += acctHtml();
  root.innerHTML = h; bindTabs(); if (S.tab === 'pres') markShown(); renderTpl(); renderAuth();
}
function bindTabs() {
  root.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { S.tab = b.dataset.t; if ((S.tab === 'items' || S.tab === 'pres') && S.me) refresh().then(render); if (S.tab === 'acct' && can('users')) loadUsers(); render(); });
}
root.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) act(b.dataset.a, b, e); });
root.addEventListener('change', e => { const f = e.target.closest('[data-c]'); if (f) chg(f.dataset.c, f, e); });
root.addEventListener('change', e => { const f = e.target; if (f && f.dataset && (f.dataset.bt !== undefined || f.dataset.bs)) { bulSync(f); if (f.dataset.bs) render(); } });
root.addEventListener('input', e => { if (e.target.id === 'cq') { S.f.q = e.target.value; } });
document.addEventListener('submit', e => { const f = e.target && e.target.closest && e.target.closest('form.dk-login'); if (!f) return; e.preventDefault(); act(f.dataset.mode === 'signup' ? 'signup' : 'login', f); }, true);

async function refresh() { try { const r = await D('items.list'); S.items = r.items; } catch (e) { if (e.status !== 401) toast(e.message, true); } }
async function boot() {
  if (!tk()) { render(); return; }
  try { const r = await D('boot'); S.me = r.user; S.boot = r; S.perms = r.perms; if (r.tplSel) tid = r.tplSel; await refresh(); S.tab = S.tab === 'old' ? 'old' : 'cards'; if (S.me.mustChange) { S.tab = 'acct'; toast('غيّر كلمة المرور المؤقتة من صفحة حسابي', false); } } catch { S.me = null; }
  render();
}
async function loadUsers() { try { S.users = (await D('users.list')).users; S.usersLoaded = 1; render(); } catch (e) { toast(e.message, true); } }

// ---------- cards ----------
function cluster(cards) {
  const T = cards.map(c => toks(c.title)); const par = cards.map((_, i) => i); const f = i => par[i] === i ? i : (par[i] = f(par[i]));
  for (let i = 0; i < cards.length; i++) for (let j = i + 1; j < cards.length; j++) {
    if (cards[i].source === cards[j].source) continue; let n = 0; T[i].forEach(w => { if (T[j].has(w)) n++; }); const u = T[i].size + T[j].size - n;
    if (n >= 3 && u && n / u >= 0.4) par[f(i)] = f(j);
  }
  const g = {}; cards.forEach((c, i) => (g[f(i)] ||= []).push(c));
  return Object.values(g).map(m => {
    m.sort((a, b) => (Date.parse(b.iso) || 0) - (Date.parse(a.iso) || 0));
    const ns = m.map(c => ({ s: c.source, n: numsOf(c.title + ' ' + c.summary) })).filter(x => x.n.size);
    let conf = '';
    if (ns.length > 1) { const all = new Set(); ns.forEach(x => x.n.forEach(v => all.add(v))); const common = [...all].filter(v => ns.every(x => x.n.has(v))); const diff = [...all].filter(v => !common.includes(v)); if (diff.length) conf = ns.map(x => x.s + ': ' + [...x.n].join('، ')).join(' | '); }
    return { id: m[0].source + '|' + m[0].title.slice(0, 40), members: m, conf };
  }).sort((a, b) => b.members.length - a.members.length || (Date.parse(b.members[0].iso) || 0) - (Date.parse(a.members[0].iso) || 0));
}
function shownClusters() {
  const { q, region, period } = S.f; const now = Date.now(); const qq = AR(q);
  return S.clusters.filter(c => c.members.some(m => (region === 'all' || m.region === region || m.manual) && (!+period || (Date.parse(m.iso) && now - Date.parse(m.iso) <= +period * 3600000)) && (!qq || AR(m.title + ' ' + m.summary).includes(qq))));
}
function cardsHtml() {
  const B = S.boot, list = shownClusters();
  let h = `<div class="panel"><h2 class="h">بطاقات الأخبار</h2><p class="sub">اجلب الأخبار، اختر ما يصلح، وأنشئ خبرا مسودة مرتبطا بمصدره. لا يُضاف أي رابط أو رقم أو تصريح من خارج المصدر.</p>
  <div class="dk-g"><div><label class="l">بحث بالموضوع</label><input id="cq" value="${esc(S.f.q)}" placeholder="كلمة في العنوان"></div>
  <div><label class="l">المنطقة</label><select data-c="region">${[['all', 'الكل'], ['eg', 'مصر'], ['ar', 'عربي'], ['world', 'عالمي']].map(([v, l]) => `<option value="${v}" ${S.f.region === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
  <div><label class="l">الفترة</label><select data-c="period">${[['0', 'كل ما جُلب'], ['6', 'آخر 6 ساعات'], ['24', 'آخر 24 ساعة'], ['72', 'آخر 3 أيام']].map(([v, l]) => `<option value="${v}" ${S.f.period === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
  <div><label class="l">لغة الصياغة</label><select data-c="lang">${[['fusha', 'فصحى (افتراضي للنشرات)'], ['simple', 'فصحى مبسطة'], ['egy', 'مصرية مبسطة']].map(([v, l]) => `<option value="${v}" ${S.lang === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>
  <p class="dk-note">المصادر المفعلة: ${esc((B.sources || []).join('، ') || 'لا شيء')} ${can('sources') ? '(يعدلها من صفحة الإدارة)' : ''}</p>
  <div class="row" style="margin-top:8px"><button class="btn" data-a="fetch">${S.busyMsg === 'fetch' ? 'جاري الجلب...' : 'جلب الأخبار'}</button><button class="btn g" data-a="manual">إدخال مصدر يدويا</button></div>
  ${S.fetched ? `<p class="dk-note">آخر جلب: ${cairoMs(Date.parse(S.fetched))} (القاهرة) · ${S.cards.length} مادة في ${S.clusters.length} حدث</p>` : ''}
  ${S.thin ? `<div class="dk-warn">${esc(S.thin)}</div>` : ''}
  ${S.manual ? `<div class="dk-card"><b>مصدر يدوي (بيان أو خبر منشور)</b><div class="dk-g"><div><label class="l">العنوان</label><input id="mn_t"></div><div><label class="l">الجهة الناشرة</label><input id="mn_s"></div><div><label class="l">رابط المادة الأصلية (إن وُجد)</label><input id="mn_l" style="direction:ltr;text-align:left"></div><div><label class="l">وقت النشر (بتوقيت جهازك)</label><input id="mn_d" type="datetime-local"></div></div><label class="l" style="margin-top:8px">نص المادة أو مقتطف منها</label><textarea id="mn_x" style="min-height:90px"></textarea><div class="row" style="margin-top:8px"><button class="btn s" data-a="manualadd">أضف البطاقة</button><button class="btn g s" data-a="manual">إلغاء</button></div></div>` : ''}</div>`;
  if (!S.cards.length) h += '<div class="empty" style="margin-top:12px">لم تُجلب أخبار بعد. اضغط جلب الأخبار أو أدخل مصدرا يدويا.</div>';
  list.forEach(c => {
    const m = c.members[0], on = S.sel.has(c.id);
    h += `<div class="dk-card ${on ? 'sel' : ''}"><label style="display:flex;gap:10px;align-items:flex-start;cursor:pointer"><input type="checkbox" data-c="pick" data-id="${esc(c.id)}" ${on ? 'checked' : ''} style="width:20px;height:20px;margin-top:6px"><div style="flex:1"><h4>${esc(m.title)}</h4>
    <div class="dk-meta"><span class="dk-tag warn">غير متحقق</span>${c.members.length > 1 ? `<span class="dk-tag">${c.members.length} تغطيات لنفس الواقعة</span>` : ''}${m.manual ? '<span class="dk-tag">مدخل يدويا</span>' : ''}</div>
    <div class="dk-src">${c.members.map(x => `<div>${x.link ? `<a href="${esc(x.link)}" target="_blank" rel="noopener">${esc(x.source)}</a>` : esc(x.source) + ' (بلا رابط)'} · نُشر: ${esc(cairo(x.iso))} · آخر تحديث: غير متاح من المصدر</div>`).join('')}</div>
    ${m.summary ? `<div class="sub" style="margin:4px 0">${esc(m.summary)}</div>` : ''}${c.conf ? `<div class="dk-warn">اختلاف محتمل في الأرقام بين التغطيات، راجع قبل الاعتماد. ${esc(c.conf)}</div>` : ''}</div></label></div>`;
  });
  if (S.sel.size) {
    const OPT = (k, arr) => arr.map(([v, l]) => `<option value="${v}" ${S[k] === v ? 'selected' : ''}>${l}</option>`).join('');
    h += `<div class="dk-card" style="margin-top:12px"><b>توليد نشرة كاملة</b><p class="sub">تُبنى على الأخبار المحددة بأسلوب الفترة الإخبارية: قائمة عناوين أولا، ثم تفصيل كل خبر تحت #، وأخبار محافظة ${esc((B.gov || ''))} في الآخر.</p>
    <div class="dk-g"><div><label class="l">نوع النشرة</label><select data-c="btype">${OPT('btype', [['general', 'عامة (تشمل المحافظات)'], ['local', 'محلية (المحافظة)'], ['national', 'قومية'], ['world', 'عالمية'], ['governorates', 'محافظات']])}</select></div>
    <div><label class="l">المذيع اللي يقرأ النشرة</label><input data-c="breader" value="${esc(S.breader || (S.me && S.me.name) || '')}" placeholder="اسم المذيع"></div>
    <div><label class="l">معد النشرة (يكتبها)</label><input data-c="bwriter" value="${esc(S.bwriter || (S.me && S.me.name) || '')}" placeholder="اسم المعد"></div>
    <div><label class="l">أخبار الطقس</label><select data-c="bweather">${OPT('bweather', [['inline', 'جوّه النشرة'], ['separate', 'نشرة طقس منفصلة'], ['none', 'بدون']])}</select></div>
    <div><label class="l">أخبار الرياضة</label><select data-c="bsports">${OPT('bsports', [['inline', 'جوّه النشرة'], ['separate', 'نشرة رياضة منفصلة'], ['none', 'بدون']])}</select></div>${(B.hasOpenAI || B.hasOpenRouter) ? `<div><label class="l">مزود التوليد</label><select data-c="bmodel">${[['auto', 'تلقائي (أقوى مزود متاح)']].concat(B.hasOpenRouter ? [['openrouter', 'OpenRouter']] : []).concat(B.hasOpenAI ? [['openai', 'OpenAI']] : []).concat([['gemini', 'Gemini فقط']]).map(([v, l]) => `<option value="${v}" ${(S.bmodel || 'auto') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>` : ''}</div>
    <div class="row" style="margin-top:10px"><button class="btn" data-a="bul">${S.busyMsg === 'bul' ? 'جاري التوليد...' : 'توليد النشرة'}</button><button class="btn g s" data-a="make">إنشاء أخبار مسودة (خبر خبر)</button><button class="btn g s" data-a="makeplain">إنشاء بنص المصدر</button><button class="btn g s" data-a="clear">مسح التحديد</button></div>
    <p class="dk-note">الطقس والرياضة بيتولّدوا من الأخبار المتاحة عنهم في المصادر. لو مفيش خبر طقس أو رياضة في المحدد، القسم مش بيتكتب ومش بيتخترع.</p></div>`;
  }
  if (S.bul) h += bulHtml();
  return h;
}
function bulDocText(d, gov) {
  const SEC = { 2: 'الرياضة', 3: 'أحوال الطقس', 4: 'أخبار محافظة ' + (gov || '') };
  let body = '', cur = 0;
  d.items.forEach(i => {
    const c = i.cat || 0;
    if (c !== cur && SEC[c]) { body += (body ? '\n\n' : '') + SEC[c] + '\n\n'; cur = c; }
    body += (body && !body.endsWith('\n\n') ? '\n\n' : '') + (i.text || i.line);
  });
  return (d.open || '') + '\n\n' + 'عناوين النشرة' + '\n\n' + 'في هذه النشرة:' + '\n\n' + d.items.map(i => i.line).join('\n\n') + '\n\n' + 'الأنباء بالتفصيل' + '\n\n' + body + '\n\n' + (d.close || '');
}
function bulHtml() {
  const b = S.bul; const docs = b.docs || [];
  const pending = b.total ? Math.max(0, b.total - b.done) : 0; const busy = pending > 0 && !b.err;
  const body = docs.map((dd, ix) => {
    if (dd.text === undefined || busy) dd.text = bulDocText({ open: dd.open, close: dd.close, items: dd.items.map(i => ({ line: i.line, text: i.text || '…', cat: i.cat })) }, b.gov);
    const stories = dd.items.map((i, j) => `<div class="dk-card"><div class="row" style="gap:8px"><b style="flex:1">${esc(i.line)}</b>${i.thin ? '<span class="dk-tag warn">محتاج تفاصيل</span>' : ''}<button class="btn g s" data-a="bstdel" data-d="${ix}" data-j="${j}">حذف الخبر</button></div><label class="l">العنوان</label><input data-bs="h" data-d="${ix}" data-j="${j}" value="${esc(i.line)}"><label class="l" style="margin-top:6px">تفصيل الخبر</label><textarea data-bs="t" data-d="${ix}" data-j="${j}" style="min-height:80px">${esc(i.text || '')}</textarea></div>`).join('');
    return `<h3 style="margin:16px 0 6px">${esc(dd.title)}</h3><label class="l">نص النشرة كامل (عدّل فيه مباشرة، وده اللي هيتعتمد)</label><textarea data-bt="${ix}" style="min-height:360px;line-height:2;font-size:15px" ${busy ? 'readonly' : ''}>${esc(dd.text)}</textarea><details style="margin-top:8px"><summary>أخبار النشرة: حذف أو تعديل خبر واحد</summary>${stories}</details>`;
  }).join('');
  return `<div class="panel" style="margin-top:12px"><h2 class="h">النشرة المولدة</h2>
  ${b.msg ? `<p class="dk-note">${esc(b.msg)}</p><div style="height:6px;background:#2a2a2a;border-radius:3px;overflow:hidden;margin-bottom:10px"><div style="height:100%;width:${b.total ? Math.round(b.done * 100 / b.total) : 5}%;background:#f0a500;transition:width .3s"></div></div>` : ''}
  ${b.err ? `<div class="dk-warn">تعذر توليد النشرة: ${esc(b.err)}</div>` : ''}${b.warn ? `<div class="dk-warn">${esc(b.warn)}</div>` : ''}
  ${b.plog && b.plog.length ? `<p class="dk-note" dir="ltr" style="text-align:left">سجل المزودين: ${esc(b.plog.join(' | '))}</p>` : ''}
  ${body}
  ${busy ? `<p class="dk-note">لسه بيتم كتابة ${pending} خبر…</p>` : ''}
  <div class="row" style="margin-top:10px">${!b.err && b.total > 0 && !busy ? `<button class="btn" data-a="bulappr">${S.busyMsg === 'bulappr' ? 'جاري الاعتماد...' : 'اعتماد النشرة'}</button>${can('rundown') ? '<button class="btn g s" data-a="bulapprrun">اعتماد وإضافة للرن شيت</button>' : ''}` : ''}<button class="btn g s" data-a="bul">${b.err ? 'أعد المحاولة' : 'توليد من جديد (هيستبدل النص)'}</button><button class="btn g s" data-a="buldrop">إلغاء</button></div>
  <p class="dk-note">بتراجع النشرة كلها مرة واحدة وتعتمدها بزر واحد، من غير إرسال للمراجعة خبر خبر.${b.model ? ' · الصياغة: ' + esc(b.model) : ''}${b.bodiesN !== undefined ? ' · نصوص المقالات اللي اتجابت: ' + b.bodiesN + ' من ' + b.cardsN : ''}</p></div>`;
}
function bulSync(el) {
  const b = S.bul; if (!b) return;
  if (el.dataset.bt !== undefined) { b.docs[+el.dataset.bt].text = el.value; return; }
  const dd = b.docs[+el.dataset.d], it = dd.items[+el.dataset.j], kind = el.dataset.bs;
  const old = kind === 'h' ? it.line : it.text, nv = el.value.trim();
  if (old && dd.text.indexOf(old) >= 0) dd.text = dd.text.split(old).join(nv); else toast('الجزء ده اتعدل في النص الكامل، عدّله هناك', true);
  if (kind === 'h') it.line = nv; else it.text = nv;
}
function bulDelStory(ix, j) {
  const dd = S.bul.docs[ix], it = dd.items[j]; let t = dd.text;
  [it.line, it.text].forEach(p => { if (p) { const k = t.indexOf(p); if (k >= 0) t = (t.slice(0, k).replace(/[ \t]*$/, '') + t.slice(k + p.length)).replace(/\n{3,}/g, '\n\n'); } });
  dd.text = t.trim(); dd.items.splice(j, 1); S.bul.total = Math.max(0, S.bul.total - 1); S.bul.done = Math.max(0, S.bul.done - 1); render();
}
async function approveBulletin(toRun) {
  const b = S.bul; if (!b) return; S.busyMsg = 'bulappr'; render();
  try {
    const srcs = b.cards.map(c => ({ source: c.source, title: c.title, iso: '', manual: false })); let last = null;
    for (let k = 0; k < b.docs.length; k++) { const dd = b.docs[k];
      const title = (dd.title === 'الفترة الإخبارية' ? 'نشرة أخبار' : dd.title) + ' — ' + (b.dateLine || '');
      const r = await D('bulletin.approve', { f: { title, text: dd.text, attr: sugAttr('press', srcs), sources: srcs } }); last = r.item; replaceItem(r); }
    S.bul = null; S.sel.clear(); await refresh(); toast('تم اعتماد النشرة كاملة');
    if (toRun && last) { S.busyMsg = ''; return addToRundown([S.items.find(x => x.id === last.id) || last]); }
    S.tab = 'items';
  } catch (e) { toast(e.message, true); }
  S.busyMsg = ''; render();
}
async function makeBulletin() {
  let cl = S.clusters.filter(c => S.sel.has(c.id)); if (!cl.length) return;
  const EGSRC = ['اليوم السابع', 'المصري اليوم'];
  const EGBAD = /أبراج|برجك|حظك|فنون|فنان|مشاهير|نجوم|لايف ستايل|موضة|وصفات|طبخ|ديكور|رياضة|كرة القدم|مباراة|تعليق|رأي|مقال|ساخر|طرائف/;
  const EGOK = /وزار|النيابة|محكم|البرلمان|مجلس النواب|الرئيس|الحكوم|المحافظ|اقتصاد|بنك|الدولار|أسعار|صحة|التعليم|مدرس|أمن|شرطة|جيش|قرار|قانون|إسكان|مياه|كهرباء|صرف|مستشفى|جامعة|نقابة|التموين|الضرائب/;
  let autoEg = 0, egNone = false;
  if (cl.length <= 6 && !cl.some(c => EGSRC.includes(c.members[0].source))) {
    const pool = S.clusters.filter(c => !S.sel.has(c.id) && EGSRC.includes(c.members[0].source));
    const tx = c => (c.members[0].title || '') + ' ' + (c.members[0].summary || '');
    const ok = pool.filter(c => !EGBAD.test(tx(c))).sort((a, b) => (EGOK.test(tx(b)) ? 0 : 1) - (EGOK.test(tx(a)) ? 0 : 1));
    const eg = ok.slice(0, 2);
    if (eg.length) { cl = cl.concat(eg); autoEg = eg.length; } else egNone = true;
  }
  if (cl.length > 8) { toast('الحد 8 أخبار في النشرة الواحدة', true); return; }
  S.busyMsg = 'bul'; S.bul = { docs: [], done: 0, total: 0, msg: 'جاري تجهيز العناوين...', err: '' }; render();
  const cards = cl.map((c, i) => ({ ref: i, source: c.members[0].source, title: c.members[0].title, summary: c.members.map(x => x.summary).filter(Boolean).slice(0, 2).join(' '), link: c.members[0].link || '' }));
  const base = { mode: 'bulletin', model: S.bmodel || 'auto', cards, name: S.bwriter || (S.me && S.me.name) || '', reader: S.breader || (S.me && S.me.name) || '', writer: S.bwriter || (S.me && S.me.name) || '', gov: S.boot.gov, type: S.btype, weather: S.bweather, sports: S.bsports };
  const once = (p) => post('news', p);
  const twice = async (p) => { try { return await once(p); } catch (e) { return await once(p); } };
  try {
    const a = await twice(Object.assign({ stage: 'headlines' }, base));
    const docs = (a.docs || []).map(d => ({ title: d.title, head: d.head, open: d.open, close: d.close, items: (d.headlines || []).map(h => ({ n: h.n, line: h.line, cat: h.cat || 0, text: '' })) }));
    if (!docs.length) throw new Error('لا توجد عناوين صالحة في الأخبار المختارة');
    S.bul = { docs, gov: a.gov || (S.boot && S.boot.gov) || '', dateLine: a.dateLine, cards, model: a.model || '', warn: (autoEg ? 'اتضاف ' + autoEg + ' خبر مصري تلقائيا لأن النشرة كانت من غير أخبار مصر. ' : '') + (egNone ? 'مفيش أخبار مصر مناسبة للإضافة التلقائية (اتستبعد الفن والأبراج واللايف ستايل). ' : '') + (a.warn || ''), bodiesN: a.bodies || 0, cardsN: a.cards || cards.length, plog: a.plog || [], done: 0, total: docs.reduce((s, d) => s + d.items.length, 0), msg: '', err: '' };
    render();
    const queue = [];
    for (const d of docs) for (const it of d.items) queue.push(it);
    const failed = [];
    const work = async (x) => {
      let r = null;
      try { r = await twice(Object.assign({ stage: 'expand', headlines: [{ n: x.n, line: x.line }] }, base)); } catch (e) { r = null; }
      if (r && r.model) S.bul.model = r.model;
      if (r && r.plog && r.plog.length) S.bul.plog = r.plog;
      if (r && r.issues && r.issues.length) S.bul.warn = (S.bul.warn ? S.bul.warn + ' ' : '') + 'فيه ' + r.issues.length + ' فقرة لسه فيها صياغة تحليلية (تتجه/بهدف/مستقبل…)، راجعها وعدّلها قبل الاعتماد.';
      const b = ((r && r.blocks) || [])[0];
      if (b && b.text) { x.text = b.text; x.thin = !!b.thin; } else { failed.push(x.line || ('خبر ' + (x.n + 1))); }
      S.bul.done += 1; render();
    };
    let qi = 0;
    const runner = async () => {
      while (qi < queue.length) {
        const x = queue[qi++];
        S.bul.msg = 'جاري كتابة الأخبار ' + Math.min(S.bul.done + 1, S.bul.total) + ' من ' + S.bul.total + '...';
        render();
        await work(x);
      }
    };
    await Promise.all([runner(), runner(), runner()]);
    S.bul.msg = '';
    if (failed.length) S.bul.warn = (S.bul.warn ? S.bul.warn + ' ' : '') + 'الأخبار دي ما اتكتبتش: ' + failed.join(' / ') + ' — جرّب تاني بعد شوية.';
    S.bul.docs.forEach(d => { d.items = d.items.filter(i => i.text); });
    S.bul.docs = S.bul.docs.filter(d => d.items.length);
    const left = S.bul.docs.reduce((s, d) => s + d.items.length, 0);
    const thinN = S.bul.docs.reduce((s, d) => s + d.items.filter(x => x.thin).length, 0);
    if (thinN) S.bul.warn = (S.bul.warn ? S.bul.warn + ' ' : '') + 'فيه ' + thinN + ' خبر اتكتب أقصر من ٣ جمل، محتاج مراجعة من المحرر.';
    S.bul.total = left; S.bul.done = left;
    if (!left) S.bul.err = 'الخدمة ما رجعتش أي نص. جرّب تاني بعد شوية.';
    else if (left < 5) S.bul.err = 'الأخبار اللي رجع ليها تفصيل ' + left + ' بس، والنشرة بتحتاج ٥ أخبار على الأقل. الأخبار اللي ما رجعش ليها نص اتشالت خالص. جرّب جلب أخبار تاني أو أضف بطاقات.';
  } catch (e) { S.bul.err = e.message || 'تعذر توليد النشرة'; }
  S.busyMsg = ''; if (S.bul) { S.bul.msg = ''; (S.bul.docs || []).forEach(x => { x.items = x.items.filter(i => i.text); x.text = undefined; }); S.bul.docs = S.bul.docs.filter(x => x.items.length); } render();
}
async function sendBulletin() {
  const b = S.bul; if (!b || !b.docs) return;
  S.busyMsg = 'bul'; render();
  try {
    const srcs = b.cards.map(c => ({ source: c.source, title: c.title, iso: '', manual: false }));
    for (const d of b.docs) {
      const txt = bulDocText({ open: d.open, close: d.close, items: d.items.map(i => ({ line: i.line, text: i.text || i.line, cat: i.cat })) }, b.gov);
      const title = (d.title === 'الفترة الإخبارية' ? 'نشرة أخبار' : d.title) + ' — ' + b.dateLine;
      await D('item.save', { f: { title, text: txt, attr: sugAttr('press', srcs), kind: 'press', verify: 'unverified', sensitive: false, headline: false, sources: srcs, warn: b.warn ? [b.warn] : [] } });
    }
    S.bul = null; S.sel.clear(); await refresh(); S.tab = 'items'; toast('تم إنشاء المسودة للمراجعة');
  } catch (e) { toast(e.message, true); }
  S.busyMsg = ''; render();
}

// ---------- items ----------
async function doFetch() {
  S.busyMsg = 'fetch'; render();
  try {
    const r = await post('news', { mode: 'cards', sources: S.boot.sources });
    const keep = S.cards.filter(c => c.manual); S.cards = keep.concat(r.cards); S.clusters = cluster(S.cards); S.fetched = r.fetchedAt; S.sel.clear();
    S.thin = r.thin ? (r.msg || '') : '';
    if (r.thin) toast(r.msg || 'الأخبار اللي عدّت الفلتر قليلة', true);
    else if (r.failed) toast('تعذر جلب ' + r.failed + ' من المصادر الآن، والباقي ظاهر. يمكنك إدخال مصدر يدويا', true);
  } catch (e) { toast(e.message, true); }
  S.busyMsg = ''; render();
}
async function makeItems(ai) {
  const cl = S.clusters.filter(c => S.sel.has(c.id)); if (!cl.length) return; if (cl.length > 15) { toast('الحد 15 خبرا في المرة الواحدة', true); return; }
  S.busyMsg = 'make'; render(); const tpl = activeTpl();
  try {
    let lines = [];
    if (ai) { const r = await post('news', { mode: 'compose', lang: S.lang, rules: tpl && tpl.approved ? tpl.rules : '', cards: cl.map((c, i) => ({ ref: i, source: c.members[0].source, title: c.members[0].title, summary: c.members.map(x => x.summary).filter(Boolean).slice(0, 2).join(' ') })) }); lines = r.lines; }
    for (let i = 0; i < cl.length; i++) {
      const c = cl[i], m = c.members[0], ln = ai ? lines.find(x => x.ref === i) : null;
      const srcs = c.members.map(x => ({ source: x.source, title: x.title, link: x.link, iso: x.iso, manual: !!x.manual }));
      const text = ln && ln.text ? ln.text : (m.summary || m.title); const warn = ln ? ln.warn : [];
      if (c.conf) warn.push('اختلاف محتمل في الأرقام بين التغطيات');
      await D('item.save', { f: { title: m.title, text, attr: sugAttr('press', srcs), kind: 'press', verify: 'unverified', sensitive: false, headline: false, sources: srcs, warn: ai && ln && ln.text ? warn : warn.concat(ai ? [] : ['نص المصدر كما ورد، لم تُجرَ صياغة'] ) } });
    }
    S.sel.clear(); await refresh(); S.tab = 'items'; toast('تم إنشاء ' + cl.length + ' مسودة');
  } catch (e) { toast(e.message, true); }
  S.busyMsg = ''; render();
}

// ---------- items ----------
function itemsHtml() {
  const its = S.items; const tot = its.reduce((a, i) => a + secs(i.text, i.attr), 0), ap = its.filter(i => i.status === 'approved').reduce((a, i) => a + secs(i.approved.text, i.approved.attr), 0);
  const over = tot > S.target * 60;
  const cD = its.filter(i => i.status === 'draft').length, cR = its.filter(i => i.status === 'review').length, cA = its.filter(i => i.status === 'approved').length;
  let h = `<div class="panel" style="margin-bottom:12px"><h2 class="h">إزاي تعتمد النشرة</h2><p class="sub">١. راجع العنوان والنص في كل خبر تحت. ٢. اضغط «إرسال للمراجعة». ٣. لو أنت المراجع اضغط «اعتماد للهواء». وبعدها «إضافة النشرة المعتمدة إلى الرن شيت» تنقلها لشاشة المذيع. الحقول التانية (نوع المادة وحالة التحقق والإسناد) اختيارية وليها قيمة جاهزة.</p><div class="dk-g"><div><label class="l">مسودات</label><div class="dk-tag warn" style="margin-top:8px">${cD}</div></div><div><label class="l">قيد المراجعة</label><div class="dk-tag warn" style="margin-top:8px">${cR}</div></div><div><label class="l">معتمد للهواء</label><div class="dk-tag ok" style="margin-top:8px">${cA}</div></div></div></div>`;
  h += `<div class="panel"><h2 class="h">التحرير والمراجعة</h2><div class="dk-g"><div><label class="l">مدة النشرة المستهدفة (دقيقة)</label><input type="number" min="1" max="60" value="${S.target}" data-c="target" style="direction:ltr"></div><div><label class="l">إجمالي قراءة كل الأخبار</label><div class="dk-tag ${over ? 'bad' : 'ok'}" style="margin-top:8px">${fsec(tot)} من ${S.target} د</div></div><div><label class="l">المعتمد فقط</label><div class="dk-tag" style="margin-top:8px">${fsec(ap)}</div></div></div>
  ${over ? `<div class="dk-warn">مجموع القراءة تجاوز المدة المستهدفة بمقدار ${fsec(tot - S.target * 60)}. اختصر أو احذف خبرا.</div>` : ''}
  <div class="row" style="margin-top:10px">${can('rundown') ? '<button class="btn" data-a="addall">إضافة النشرة المعتمدة إلى الرن شيت</button>' : ''}<button class="btn g s" data-a="reload">تحديث القائمة</button></div></div>`;
  if (!its.length) h += '<div class="empty" style="margin-top:12px">لا توجد أخبار بعد. أنشئها من بطاقات الأخبار.</div>';
  its.forEach((i, ix) => h += itemHtml(i, ix));
  return h;
}
function itemHtml(i, ix) {
  const ed = can('edit'), op = S.open[i.id];
  const warnings = []; if (!i.sources.length) warnings.push('خبر بلا مصدر'); (i.warn || []).forEach(w => warnings.push(w));
  if (secs(i.text, i.attr) > 45) warnings.push('الخبر أطول من 45 ثانية قراءة');
  const stCls = i.status === 'approved' ? 'ok' : i.status === 'review' ? 'warn' : '';
  const dis = ed ? '' : 'disabled';
  let h = `<div class="dk-card" data-id="${i.id}" data-rev="${i.rev}"><div class="dk-meta"><span class="dk-tag ${stCls}">${ST[i.status]} · نسخة ${i.ver}</span><span class="dk-tag ${i.verify === 'verified' ? 'ok' : i.verify === 'conflict' ? 'bad' : 'warn'}">${VER[i.verify]}</span>${i.sensitive ? '<span class="dk-tag bad">عاجل / حساس</span>' : ''}${i.headline ? '<span class="dk-tag">في موجز العناوين</span>' : ''}<span>قراءة ≈ ${fsec(secs(i.text, i.attr))}</span><span style="flex:1"></span>${ed ? `<button class="s" data-a="up" data-id="${i.id}">▲</button><button class="s" data-a="dn" data-id="${i.id}">▼</button>` : ''}</div>
  <label class="l">العنوان</label><input data-f="title" value="${esc(i.title)}" ${dis}>
  <label class="l" style="margin-top:8px">نص الخبر للقراءة</label><textarea data-f="text" style="min-height:120px" ${dis}>${esc(i.text)}</textarea>
  <div class="dk-g"><div><label class="l">نوع المادة</label><select data-f="kind" ${dis}>${Object.entries(KIND).map(([k, v]) => `<option value="${k}" ${i.kind === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div><div><label class="l">حالة التحقق</label><select data-f="verify" ${dis}>${Object.entries(VER).map(([k, v]) => `<option value="${k}" ${i.verify === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div><div><label class="l">صيغة الإسناد المقترحة للمذيع</label><input data-f="attr" value="${esc(i.attr)}" ${dis}></div></div>
  <div class="row" style="margin-top:8px;gap:16px"><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-f="sensitive" ${i.sensitive ? 'checked' : ''} ${dis} style="width:18px;height:18px">عاجل أو حساس (اعتماده من رئيس التحرير)</label><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-f="headline" ${i.headline ? 'checked' : ''} ${dis} style="width:18px;height:18px">ضمن موجز العناوين</label></div>
  <div class="dk-src">${i.sources.map(x => `<div>المصدر: ${x.link ? `<a href="${esc(x.link)}" target="_blank" rel="noopener">${esc(x.source)}</a>` : esc(x.source) + ' (بلا رابط)'} · ${esc(cairo(x.iso))}${x.manual ? ' · مدخل يدويا' : ''}</div>`).join('') || '<div class="dk-tag bad">لا يوجد مصدر</div>'}</div>
  ${warnings.map(w => `<div class="dk-warn">${esc(w)}</div>`).join('')}
  ${i.approved ? `<div class="dk-note">النسخة المعتمدة الحالية: ${i.approved.ver} · اعتمدها ${esc(i.approved.by)} · ${cairoMs(i.approved.at)}${i.status !== 'approved' ? ' · التحديث الجديد لم يُعتمد بعد، والمذيع يرى المعتمدة' : ''}</div>` : ''}
  <div class="dk-note">مقاييس: ${i.approved ? 'وقت الوصول لأول اعتماد ' + Math.max(1, Math.round((i.log.find(l => l.act.startsWith('اعتماد'))?.at - i.createdAt) / 60000)) + ' د · ' : ''}تعديلات تحريرية ${i.edits} · مرات الإرجاع ${i.returns}</div>
  ${(i.comments || []).map(c => `<div class="dk-cm"><b>${esc(c.who)}</b> (${esc(c.role)}) · ${cairoMs(c.at)}<br>${esc(c.text)}</div>`).join('')}
  <div class="row" style="margin-top:8px">`;
  if (i.status === 'draft' && can('submit')) h += `<button class="btn s" data-a="submit" data-id="${i.id}">إرسال للمراجعة</button>`;
  if (i.status === 'review' && !can('approve')) h += `<div class="dk-note">الخبر قيد المراجعة. اللي يعتمده لازم يكون عنده صلاحية الاعتماد (مراجع أو رئيس التحرير).</div>`;
  if (i.status === 'review' && can('approve')) h += `<div class="dk-note">تقدر تعتمده دلوقتي${(S.boot && S.boot.selfApp === 'all') || (S.me && S.me.role === 'admin') ? '، بما إنك ' + ((S.me && S.me.roleLabel) || 'مدير النظام') + ' ومسموح لك تعتمد اللي عدّلته' : ''}.</div>`;
  if (i.status === 'review' && can('approve')) h += `<button class="btn s" data-a="approve" data-id="${i.id}">اعتماد للهواء</button><input data-r="${i.id}" placeholder="سبب الإرجاع (إجباري)" style="flex:1;min-width:160px"><button class="btn g s" data-a="return" data-id="${i.id}">إرجاع للتعديل</button>`;
  if (i.approved && can('rundown')) h += `<button class="btn g s" data-a="torun" data-id="${i.id}">إضافة المعتمد إلى الرن شيت</button>`;
  h += `<button class="btn g s" data-a="log" data-id="${i.id}">${op ? 'إخفاء السجل' : 'السجل'}</button>`;
  if (ed) h += `<button class="btn g s" data-a="del" data-id="${i.id}">حذف</button>`;
  h += `</div>`;
  if (S.me && (can('edit') || can('approve'))) h += `<div class="row" style="margin-top:8px"><input data-m="${i.id}" placeholder="تعليق على الخبر" style="flex:1"><button class="btn g s" data-a="comment" data-id="${i.id}">أضف تعليقا</button></div>`;
  if (op) h += `<div class="dk-log">${i.log.slice().reverse().map(l => `${cairoMs(l.at)} · ${esc(l.who)} (${esc(l.role)}) · نسخة ${l.ver} · ${esc(l.act)}${l.note ? ': ' + esc(l.note) : ''}`).join('<br>')}</div>`;
  return h + '</div>';
}
function cardOf(el) { return el.closest('.dk-card'); }
async function saveCard(card) {
  const g = k => card.querySelector('[data-f="' + k + '"]'); const it = S.items.find(x => x.id === card.dataset.id); if (!it) return;
  const f = { title: g('title').value, text: g('text').value, attr: g('attr').value, kind: g('kind').value, verify: g('verify').value, sensitive: g('sensitive').checked, headline: g('headline').checked, sources: it.sources, warn: it.warn };
  try { const r = await D('item.save', { id: it.id, rev: +card.dataset.rev, f }); Object.assign(it, r.item); render(); }
  catch (e) { toast(e.message, true); if (e.data && e.data.item) { Object.assign(it, e.data.item); render(); } }
}
function replaceItem(r) { const i = S.items.findIndex(x => x.id === r.item.id); if (i >= 0) S.items[i] = r.item; else S.items.push(r.item); }

// ---------- presenter ----------
const shownSet = new Set();
function presHtml() {
  const its = S.items.filter(i => i.approved); const role = S.me.role;
  let h = `<div class="panel"><h2 class="h">شاشة المذيع</h2><p class="sub">تعرض النسخة المعتمدة للهواء فقط. إن وُجد تعديل جديد لم يُعتمد يظهر تنبيه، وتبقى المعتمدة هي المعروضة.</p><div class="row"><button class="btn s" data-a="dltxt">تنزيل نسخة المذيع</button><button class="btn g s" data-a="printp">طباعة</button><button class="btn g s" data-a="reload">تحديث</button></div></div>`;
  if (!its.length) return h + '<div class="empty" style="margin-top:12px">لا توجد أخبار معتمدة بعد.</div>';
  const hl = its.filter(i => i.headline); if (hl.length) h += `<div class="dk-pres"><b>موجز العناوين</b><div class="tx">${hl.map(i => '• ' + esc(i.approved.title)).join('<br>')}</div></div>`;
  its.forEach(i => { const a = i.approved; h += `<div class="dk-pres"><div class="dk-meta"><span class="dk-tag ok">معتمد للهواء · نسخة ${a.ver}</span>${i.status !== 'approved' ? '<span class="dk-tag warn">تحديث قيد المراجعة</span>' : ''}${a.sensitive ? '<span class="dk-tag bad">عاجل / حساس</span>' : ''}<span>اعتمده ${esc(a.by)} · ${cairoMs(a.at)}</span><span>قراءة ≈ ${fsec(secs(a.text, a.attr))}</span></div><b>${esc(a.title)}</b><div class="tx">${esc(a.text)}</div><div class="at">الإسناد: ${esc(a.attr)}</div></div>`; });
  return h;
}
function markShown() { if (!['anchor', 'director'].includes(S.me.role)) return; S.items.filter(i => i.approved).forEach(i => { const k = i.id + ':' + i.approved.ver; if (!shownSet.has(k)) { shownSet.add(k); D('item.shown', { id: i.id }).catch(() => {}); } }); }
function presText() {
  const its = S.items.filter(i => i.approved); let t = 'نسخة المذيع | الحالة: معتمدة للهواء\nطُبعت: ' + cairoMs(Date.now()) + ' (القاهرة)\n\n';
  const hl = its.filter(i => i.headline); if (hl.length) t += 'موجز العناوين:\n' + hl.map(i => '- ' + i.approved.title).join('\n') + '\n\n';
  its.forEach((i, n) => { const a = i.approved; t += (n + 1) + '. ' + a.title + '\n[معتمد للهواء · نسخة ' + a.ver + ' · ' + a.by + ' · ' + cairoMs(a.at) + (i.status !== 'approved' ? ' · يوجد تحديث غير معتمد' : '') + ']\n' + a.text + '\n(الإسناد: ' + a.attr + ')\n\n'; });
  return t;
}

// ---------- account / admin ----------
function acctHtml() {
  const B = S.boot; let h = `<div class="panel"><h2 class="h">${can('users') ? 'لوحة التحكم' : 'حسابي'}</h2><div class="dk-g"><div><label class="l">كلمة المرور الحالية</label><input id="pw_o" type="password" style="direction:ltr"></div><div><label class="l">الجديدة (8 أحرف أو أكثر)</label><input id="pw_n" type="password" style="direction:ltr"></div></div><div class="row" style="margin-top:10px"><button class="btn s" data-a="chpw">تغيير كلمة المرور</button></div></div>`;
  if (can('invite') && !can('users')) h += `<div class="panel" style="margin-top:12px"><h2 class="h">إضافة زميل</h2><p class="sub">تقدر تضيف زميل بنفسك بدور محرر. ترقية أي حد لأدمن بيد مدير النظام.</p><div class="dk-g"><div><label class="l">الاسم الظاهر</label><input id="iv_n"></div><div><label class="l">اسم المستخدم (إنجليزي)</label><input id="iv_u" style="direction:ltr"></div><div><label class="l">كلمة مرور مؤقتة (8+)</label><input id="iv_p" type="password" style="direction:ltr"></div></div><div class="row" style="margin-top:10px"><button class="btn s" data-a="uinvite">إضافة الزميل</button></div></div>`;
  if (can('sources')) h += `<div class="panel" style="margin-top:12px"><h2 class="h">محافظة النشرة المحلية</h2><p class="sub">أخبار المحافظة دي بتيجي في آخر النشرة. الافتراضي الوادي الجديد.</p><div class="dk-g"><div><label class="l">المحافظة</label><input id="govf" data-c="govf" value="${esc(B.gov || '')}"></div></div></div>`;
  if (can('sources')) {
    const TA = B.typeLabels || { national: 'قومي', world: 'عالمي', gov: 'محافظات', weather: 'طقس', sports: 'رياضة' };
    const fl = B.feedList || [];
    h += `<div class="panel" style="margin-top:12px"><h2 class="h">مصادر الأخبار</h2><p class="sub">ضيف مصادرك بنفسك: الاسم ورابط الـ RSS والنوع. بنجرب الجلب مرة ونعرض أول العناوين قبل الحفظ، والمصدر المفعّل بيدخل الجلب العادي على طول.</p>
    <div style="overflow:auto"><table class="dk-t"><tr><th>المصدر</th><th>الرابط</th><th>النوع</th><th class="c">مفعّل</th><th></th></tr>
    ${fl.map(f => `<tr><td>${esc(f.name)}</td><td dir="ltr" style="max-width:280px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><a href="${esc(f.url)}" target="_blank" rel="noopener" style="color:#8ab4f8">${esc(String(f.url).replace(/^https?:\/\//, ''))}</a></td><td>${esc(TA[f.type] || 'عالمي')}</td><td class="c"><input type="checkbox" data-c="srcon" data-id="${esc(f.id)}" ${f.on ? 'checked' : ''}></td><td><button class="btn g s" data-a="srcdel" data-id="${esc(f.id)}">حذف</button></td></tr>`).join('') || '<tr><td colspan="5">لا توجد مصادر</td></tr>'}</table></div>
    <h3 style="margin:16px 0 4px">إضافة مصدر</h3>
    <div class="dk-g"><div><label class="l">اسم المصدر</label><input id="sf_n" placeholder="مثلا: بوابة الشروق"></div><div><label class="l">رابط RSS / Atom</label><input id="sf_u" dir="ltr" placeholder="https://example.com/rss"></div><div><label class="l">النوع (اختياري)</label><select id="sf_t">${Object.entries(TA).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div></div>
    <div class="row" style="margin-top:10px"><button class="btn g s" data-a="srctest">${S.busyMsg === 'srctest' ? 'بجرب الجلب...' : 'اختبر الجلب'}</button><button class="btn" data-a="srcadd">${S.busyMsg === 'srcadd' ? 'بضيف...' : 'أضف المصدر'}</button></div>
    ${S.srcTest && S.srcTest.length ? `<div style="margin-top:10px;padding:10px 12px;background:#141414;border:1px solid #2a2a2a;border-radius:8px"><b>أول العناوين من الرابط:</b><ul style="margin:8px 0 0;padding-inline-start:20px">${S.srcTest.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''}
    </div>`;
  }
  if (can('users')) {
    h += `<div class="panel" style="margin-top:12px"><h2 class="h">مفاتيح الـ API</h2><p class="sub">المفاتيح بتتخزن على السيرفر ومش بتظهر كاملة تاني. التوليد بيجرب المفاتيح بالترتيب، ولو مفتاح خلص كريديت أو رجع 429 بينتقل للي بعده ويعلّمه مؤقتا. ${B.keyLast ? 'آخر مفتاح خدم التوليد: ' + esc(B.keyLast) : ''}</p><div style="overflow:auto"><table class="dk-t"><tr><th>الاسم</th><th>النوع</th><th>المفتاح</th><th>الموديل</th><th class="c">مفعّل</th><th></th></tr>${(B.keys || []).map(k => `<tr><td>${esc(k.label)}</td><td>${(k.eff || k.provider) === 'openai' ? 'OpenAI' : (k.eff || k.provider) === 'openrouter' ? 'OpenRouter' : 'Gemini'}</td><td dir="ltr">${esc(k.mask)}</td><td>${(k.eff || k.provider) === 'openrouter' ? '<input class="k_m" data-id="' + esc(k.id) + '" value="' + esc(k.model || '') + '" placeholder="google/gemini-3.8-flash" style="direction:ltr;text-align:left;min-width:180px"> <button class="btn g s" data-a="keymodel" data-id="' + esc(k.id) + '">حفظ الموديل</button>' : '<span class="sub">—</span>'}</td><td class="c"><input type="checkbox" data-c="keyon" data-id="${esc(k.id)}" ${k.on ? 'checked' : ''}></td><td><button class="btn g s" data-a="keydel" data-id="${esc(k.id)}">حذف</button></td></tr>`).join('') || '<tr><td colspan="6">لا توجد مفاتيح مضافة</td></tr>'}}</table></div><div class="dk-g"><div><label class="l">اسم المفتاح</label><input id="k_l" placeholder="مفتاح جوجل 2"></div><div><label class="l">النوع</label><select id="k_p"><option value="gemini">Gemini</option><option value="openai">OpenAI (بديل: يتجرب تلقائيا لو مفاتيح جوجل فشلت)</option><option value="openrouter">OpenRouter (موديلات كتير بمفتاح واحد)</option></select></div><div><label class="l">المفتاح</label><input id="k_v" style="direction:ltr;text-align:left" placeholder="AIza... أو sk-or-v1-..."></div><div><label class="l">الموديل (لمفاتيح OpenRouter)</label><input id="k_m2" style="direction:ltr;text-align:left" placeholder="google/gemini-3.8-flash"></div></div><div class="row" style="margin-top:10px"><button class="btn s" data-a="keyadd">أضف المفتاح</button></div></div>`;
    h += `<div class="panel" style="margin-top:12px"><h2 class="h">اعتماد الخبر بواسطة من عدّله</h2><p class="sub">مدير النظام يقدر يعتمد خبره في كل الأحوال. الاختيار ده بيسمح لباقي الأدوار تعتمد الخبر اللي عدّلته.</p><div class="dk-g"><div><label class="l">السماح</label><select data-c="selfapp"><option value="admin" ${B.selfApp !== 'all' ? 'selected' : ''}>مدير النظام فقط (افتراضي)</option><option value="all" ${B.selfApp === 'all' ? 'selected' : ''}>كل الأدوار</option></select></div></div></div>`;
    h += `<div class="panel" style="margin-top:12px"><h2 class="h">المستخدمون</h2><table class="dk-t"><tr><th>الاسم</th><th>المستخدم</th><th>الدور</th><th class="c">معطّل</th><th></th></tr>${S.users.map(u => `<tr><td>${esc(u.name)}</td><td dir="ltr">${esc(u.username)}</td><td><select data-c="urole" data-u="${esc(u.username)}">${Object.entries(B.roles).map(([k, v]) => `<option value="${k}" ${u.role === k ? 'selected' : ''}>${v}</option>`).join('')}</select></td><td class="c"><input type="checkbox" data-c="udis" data-u="${esc(u.username)}" ${u.disabled ? 'checked' : ''}></td><td><button class="btn g s" data-a="upw" data-u="${esc(u.username)}">كلمة مرور جديدة</button></td></tr>`).join('')}</table>
    <h3 style="margin:16px 0 4px">إضافة مستخدم</h3><div class="dk-g"><div><label class="l">الاسم الظاهر</label><input id="nu_n"></div><div><label class="l">اسم المستخدم (إنجليزي)</label><input id="nu_u" style="direction:ltr"></div><div><label class="l">الدور</label><select id="nu_r">${Object.entries(B.roles).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div><div><label class="l">كلمة مرور مؤقتة (8+)</label><input id="nu_p" type="password" style="direction:ltr"></div></div><div class="row" style="margin-top:10px"><button class="btn s" data-a="ucreate">إنشاء الحساب</button></div></div>`;
    h += `<div class="panel" style="margin-top:12px"><h2 class="h">الصلاحيات حسب الدور</h2><p class="sub">قابلة للتعديل. مدير النظام يملك كل الصلاحيات دائما.</p><div style="overflow:auto"><table class="dk-t"><tr><th>الدور</th>${Object.entries(B.acts).map(([k, v]) => `<th class="c">${v}</th>`).join('')}</tr>${Object.entries(B.roles).map(([r, rl]) => `<tr><td>${rl}</td>${Object.keys(B.acts).map(a => `<td class="c"><input type="checkbox" data-c="perm" data-r="${r}" data-a2="${a}" ${B.perms[r].includes(a) ? 'checked' : ''} ${r === 'admin' ? 'disabled' : ''}></td>`).join('')}</tr>`).join('')}</table></div></div>`;
  }
  return h;
}

// ---------- actions ----------
async function act(a, el) {
  const id = el && el.dataset.id;
  if (a === 'tosignup') { authMode = 'signup'; render(); renderTpl(); if (document.getElementById('dk-authov')) openAuth('signup'); return; }
  if (a === 'tologin') { authMode = 'login'; render(); renderTpl(); if (document.getElementById('dk-authov')) openAuth('login'); return; }
  if (a === 'signup') return guard(async () => {
    const form = (el && el.closest && el.closest('form.dk-login')) || root.querySelector('form.dk-login');
    if (!form) return;
    const v = n => { const x = form.querySelector('[name=' + n + ']'); return x ? x.value : ''; };
    const name = v('name').trim(), username = v('username').trim().toLowerCase(), password = v('password'), password2 = v('password2');
    if (!name) { toast('اكتب اسمك', true); return; }
    if (!/^[a-z0-9_.-]{3,30}$/.test(username)) { toast('اسم المستخدم 3 إلى 30 حرفا إنجليزيا أو أرقاما', true); return; }
    if (password.length < 8) { toast('كلمة المرور 8 أحرف على الأقل', true); return; }
    if (password !== password2) { toast('كلمتا المرور غير متطابقتين', true); return; }
    const r = await D('signup', { name, username, password });
    localStorage.setItem('dtok', r.token); authMode = 'login'; await boot(); closeAuth(); renderAuth();
    toast('أهلا بيك ' + name + '. حسابك جاهز، تقدر تعمل قالبك من صفحة القالب');
  });
  if (a === 'login') return guard(async () => {
    const form = (el && el.closest && el.closest('form.dk-login')) || (el && el.closest && el.closest('.dk-login')) || root.querySelector('form.dk-login');
    if (!form) return;
    const fu = form.querySelector('[name=username]'), fp = form.querySelector('[name=password]');
    const username = ((fu && fu.value) || '').trim(), password = (fp && fp.value) || '';
    if (!username || !password) { toast('اكتب اسم المستخدم وكلمة المرور', true); if (fu && !username) fu.focus(); else if (fp) fp.focus(); return; }
    const r = await D('login', { username, password }); localStorage.setItem('dtok', r.token); await boot(); closeAuth(); renderAuth();
  });
  if (a === 'logout') return guard(async () => { await D('logout', {}); localStorage.removeItem('dtok'); S.me = null; S.items = []; closeAuth(); render(); renderAuth(); });
  if (a === 'fetch') return doFetch();
  if (a === 'manual') { S.manual = !S.manual; return render(); }
  if (a === 'manualadd') { const t = $('mn_t').value.trim(), s = $('mn_s').value.trim(); if (!t || !s) return toast('اكتب العنوان والجهة الناشرة', true); const l = $('mn_l').value.trim(); if (l && !/^https?:\/\//i.test(l)) return toast('الرابط لازم يبدأ بـ http', true); const d = $('mn_d').value; const c = { source: s, region: 'eg', title: t, summary: $('mn_x').value.trim(), link: l, iso: d ? new Date(d).toISOString() : '', manual: true }; S.cards.unshift(c); S.clusters = cluster(S.cards); const cl = S.clusters.find(x => x.members.includes(c)); if (cl) S.sel.add(cl.id); S.manual = false; return render(); }
  if (a === 'make') return makeItems(true);
  if (a === 'bul') return makeBulletin();
  if (a === 'srctest') return guard(async () => {
    const u = ($('sf_u').value || '').trim();
    if (!/^https?:\/\//i.test(u)) return toast('اكتب رابط RSS يبدأ بـ http', true);
    S.busyMsg = 'srctest'; render();
    try { const r = await D('src.test', { url: u }); S.srcTest = r.titles; toast('الرابط شغال، دي أول العناوين'); }
    catch (e) { S.srcTest = null; toast(e.message, true); }
    S.busyMsg = ''; render();
  });
  if (a === 'srcadd') return guard(async () => {
    const name = ($('sf_n').value || '').trim(), url = ($('sf_u').value || '').trim(), type = $('sf_t').value;
    if (!name) return toast('اكتب اسم المصدر', true);
    if (!/^https?:\/\//i.test(url)) return toast('رابط الـ RSS لازم يبدأ بـ http', true);
    S.busyMsg = 'srcadd'; render();
    try {
      const r = await D('src.add', { name, url, type });
      S.boot.feedList = r.feeds; S.boot.sources = r.feeds.filter(f => f.on).map(f => f.name);
      S.srcTest = r.titles; toast('تمت إضافة المصدر ودخل الجلب');
    } catch (e) { toast(e.message, true); }
    S.busyMsg = ''; render();
  });
  if (a === 'srcdel') return guard(async () => {
    const r = await D('src.del', { id: el.dataset.id });
    S.boot.feedList = r.feeds; S.boot.sources = r.feeds.filter(f => f.on).map(f => f.name); toast('تم حذف المصدر'); render();
  });
  if (a === 'bulappr') return approveBulletin(false);
  if (a === 'bulapprrun') return approveBulletin(true);
  if (a === 'bstdel') return bulDelStory(+el.dataset.d, +el.dataset.j);
  if (a === 'buldrop') { S.bul = null; return render(); }
  if (a === 'makeplain') return makeItems(false);
  if (a === 'clear') { S.sel.clear(); return render(); }
  if (a === 'reload') { await refresh(); return render(); }
  if (a === 'keyadd') return guard(async () => { const v = $('k_v').value.trim(), l = $('k_l').value.trim(), p = $('k_p').value; if (v.length < 12) return toast('المفتاح قصير أو غير صالح', true); await D('key.add', { value: v, label: l, provider: p, model: p === 'openrouter' ? ($('k_m2').value || '').trim() : '' }); S.boot = await D('boot'); toast('تم حفظ المفتاح'); render(); });
  if (a === 'keymodel') return guard(async () => { const inp = root.querySelector('.k_m[data-id="' + id + '"]'); await D('key.model', { id, model: (inp ? inp.value : '').trim() }); S.boot = await D('boot'); toast('تم حفظ موديل المفتاح'); render(); });
  if (a === 'keydel') { if (!confirm('حذف المفتاح ده؟')) return; return guard(async () => { await D('key.del', { id }); S.boot = await D('boot'); toast('تم حذف المفتاح'); render(); }); }
  if (a === 'log') { S.open[id] = !S.open[id]; return render(); }
  if (a === 'up' || a === 'dn') { const i = S.items.findIndex(x => x.id === id), j = a === 'up' ? i - 1 : i + 1; if (j < 0 || j >= S.items.length) return; [S.items[i], S.items[j]] = [S.items[j], S.items[i]]; render(); return guard(() => D('items.order', { ids: S.items.map(x => x.id) })); }
  if (a === 'submit') return guard(async () => { replaceItem(await D('item.submit', { id })); render(); toast('أُرسل للمراجعة'); });
  if (a === 'approve') return guard(async () => { try { replaceItem(await D('item.approve', { id })); } catch (e) { if (e.data && e.data.needConfirm && confirm(e.message)) replaceItem(await D('item.approve', { id, confirmUnverified: true })); else throw e; } render(); toast('تم الاعتماد'); });
  if (a === 'return') return guard(async () => { const v = root.querySelector('[data-r="' + id + '"]').value; replaceItem(await D('item.return', { id, comment: v })); render(); toast('رُجع للتعديل'); });
  if (a === 'comment') return guard(async () => { const f = root.querySelector('[data-m="' + id + '"]'); replaceItem(await D('item.comment', { id, text: f.value })); render(); });
  if (a === 'del') { if (!confirm('حذف هذا الخبر؟')) return; return guard(async () => { await D('item.delete', { id }); S.items = S.items.filter(x => x.id !== id); render(); }); }
  if (a === 'torun') return guard(() => addToRundown([S.items.find(x => x.id === id)]));
  if (a === 'addall') return guard(() => addToRundown(S.items.filter(i => i.approved), true));
  if (a === 'dltxt') { const l = document.createElement('a'); l.href = URL.createObjectURL(new Blob([presText()], { type: 'text/plain;charset=utf-8' })); l.download = 'anchor-copy.txt'; l.click(); return; }
  if (a === 'printp') { const f = document.createElement('iframe'); f.style.display = 'none'; document.body.appendChild(f); f.contentDocument.write('<meta charset="utf-8"><body dir="rtl" style="font:18px/2 sans-serif;white-space:pre-wrap">' + esc(presText()) + '</body>'); f.contentDocument.close(); f.contentWindow.print(); setTimeout(() => f.remove(), 3000); return; }
  if (a === 'chpw') return guard(async () => { await D('changepw', { old: $('pw_o').value, password: $('pw_n').value }); S.me.mustChange = false; $('pw_o').value = $('pw_n').value = ''; toast('تم تغيير كلمة المرور'); });
  if (a === 'uinvite') return guard(async () => { await D('users.create', { name: $('iv_n').value, username: $('iv_u').value, role: 'editor', password: $('iv_p').value }); $('iv_n').value = $('iv_u').value = $('iv_p').value = ''; toast('تمت إضافة الزميل. سلّمه اسم المستخدم وكلمة المرور المؤقتة'); });
  if (a === 'ucreate') return guard(async () => { await D('users.create', { name: $('nu_n').value, username: $('nu_u').value, role: $('nu_r').value, password: $('nu_p').value }); await loadUsers(); toast('تم إنشاء الحساب'); });
  if (a === 'upw') { const p = prompt('كلمة المرور الجديدة المؤقتة (8 أحرف أو أكثر)'); if (!p) return; return guard(async () => { await D('users.update', { username: el.dataset.u, password: p }); toast('تم تغيير كلمة المرور'); }); }
}
async function chg(c, f) {
  if (f.dataset.f && c === undefined) return;
  if (c === 'region') S.f.region = f.value; else if (c === 'period') S.f.period = f.value; else if (c === 'lang') S.lang = f.value;
  else if (c === 'breader') S.breader = f.value; else if (c === 'bwriter') S.bwriter = f.value;
  else if (c === 'btype') S.btype = f.value; else if (c === 'bweather') S.bweather = f.value; else if (c === 'bsports') S.bsports = f.value;
  else if (c === 'keyon') return guard(async () => { await D('key.toggle', { id: f.dataset.id, on: f.checked }); toast('تم'); });
  else if (c === 'selfapp') return guard(async () => { const r = await D('selfapp.set', { selfApp: f.value }); S.boot.selfApp = r.selfApp; toast('تم حفظ إعداد الاعتماد'); });
  else if (c === 'govf') return guard(async () => { const r = await D('gov.set', { gov: f.value }); S.boot.gov = r.gov; toast('تم حفظ محافظة النشرة'); });
  else if (c === 'pick') { f.checked ? S.sel.add(f.dataset.id) : S.sel.delete(f.dataset.id); }
  else if (c === 'bmodel') { S.bmodel = f.value; }
  else if (c === 'target') { S.target = Math.max(1, +f.value || 5); }
  else if (c === 'srcon') return guard(async () => { const r = await D('src.toggle', { id: f.dataset.id, on: f.checked }); S.boot.feedList = r.feeds; S.boot.sources = r.feeds.filter(x => x.on).map(x => x.name); toast(f.checked ? 'تم تفعيل المصدر' : 'تم تعطيل المصدر'); render(); });
  else if (c === 'src') { const n = [...root.querySelectorAll('[data-c="src"]')].filter(x => x.checked).map(x => x.dataset.n); return guard(async () => { const r = await D('sources.set', { sources: n }); S.boot.sources = r.sources; toast('تم حفظ المصادر'); }); }
  else if (c === 'urole') return guard(async () => { await D('users.update', { username: f.dataset.u, role: f.value }); toast('تم تغيير الدور'); });
  else if (c === 'udis') return guard(async () => { await D('users.update', { username: f.dataset.u, disabled: f.checked }); toast('تم'); });
  else if (c === 'perm') { const o = {}; Object.keys(S.boot.roles).forEach(r => o[r] = [...root.querySelectorAll('[data-c="perm"][data-r="' + r + '"]')].filter(x => x.checked).map(x => x.dataset.a2)); return guard(async () => { const r = await D('perms.set', { perms: o }); S.boot.perms = r.perms; S.me.can = r.perms[S.me.role]; toast('تم حفظ الصلاحيات'); }); }
  render();
}
root.addEventListener('change', e => { const f = e.target.closest('[data-f]'); if (f && !e.target.closest('[data-c]')) saveCard(cardOf(f)); });

// ---------- rundown integration ----------
function buildScript(a) { return a.text + '\n[الإسناد: ' + a.attr + ']'; }
async function addToRundown(list, bulletin) {
  list = list.filter(i => i && i.approved); if (!list.length) return toast('لا توجد أخبار معتمدة', true);
  const open = $('studiobox').style.display === 'grid';
  if (!open) { const t = activeTpl(); ep = { id: null, brief: { show: (t && t.approved ? t.name : '') || 'نشرة', guest: '' }, start: $('airtime').value, segments: [] }; load(ep); }
  let seg;
  if (bulletin) {
    const hl = list.filter(i => i.headline); const sc = (hl.length ? 'موجز العناوين:\n' + hl.map(i => '- ' + i.approved.title).join('\n') + '\n\n' : '') + list.map(i => i.approved.title + '\n' + buildScript(i.approved)).join('\n\n');
    seg = { type: 'news', title: 'النشرة المعتمدة', min: Math.max(0.5, Math.round(list.reduce((a, i) => a + secs(i.approved.text, i.approved.attr), 0) / 30) / 2), script: sc, cue: 'موسيقى النشرة', mp: '', ref: { ids: list.map(i => ({ id: i.id, ver: i.approved.ver })) } };
  } else { const i = list[0]; seg = { type: 'news', title: i.approved.title, min: Math.max(0.5, Math.round(secs(i.approved.text, i.approved.attr) / 30) / 2), script: buildScript(i.approved), cue: '', mp: '', ref: { ids: [{ id: i.id, ver: i.approved.ver }] } }; }
  ep.segments.splice(Math.max(0, sel + 1), 0, seg); sel = ep.segments.indexOf(seg); draw();
  document.querySelector('.rail [data-v=studio]').click();
  for (const i of list) D('item.log', { id: i.id, act: 'أُضيفت نسخة ' + i.approved.ver + ' إلى الرن شيت' }).catch(() => {});
  toast('أُضيف إلى الرن شيت مرتبطا بالنسخة المعتمدة');
}
const _inspect = inspect;
inspect = function () {
  _inspect(); const s = ep.segments[sel]; if (!s || !s.ref) return; const P = $('insp');
  const ids = s.ref.ids || [];
  const paint = () => {
    let msg = '', upd = false;
    if (!S.me) msg = 'مرتبط بخبر معتمد. سجّل الدخول في ديسك الأخبار لفحص التحديثات.';
    else {
      const parts = ids.map(r => { const it = S.items.find(x => x.id === r.id); return it && it.approved ? { it, r } : null; });
      if (parts.some(p => !p)) msg = 'تعذر العثور على نسخة معتمدة لأحد الأخبار المرتبطة.';
      else if (parts.some(p => p.it.approved.ver > p.r.ver)) { upd = true; msg = 'يوجد تحديث معتمد لهذا الخبر.'; }
      else msg = 'مرتبط بالنسخة المعتمدة ' + parts.map(p => p.r.ver).join('، ') + (parts.some(p => p.it.status !== 'approved') ? ' · يوجد تحديث قيد المراجعة لم يُعتمد بعد.' : ' · محدّث.');
    }
    const d = document.createElement('div'); d.className = 'dk-ref'; d.innerHTML = '<span>' + esc(msg) + '</span>' + (upd ? '<button class="btn s">تحديث بالنسخة المعتمدة</button>' : '');
    P.prepend(d); const b = d.querySelector('button'); if (b) b.onclick = async () => {
      const its = ids.map(r => S.items.find(x => x.id === r.id)); const was = s.script;
      if (ids.length === 1) { s.script = buildScript(its[0].approved); s.title = its[0].approved.title; } else { const hl = its.filter(i => i.headline); s.script = (hl.length ? 'موجز العناوين:\n' + hl.map(i => '- ' + i.approved.title).join('\n') + '\n\n' : '') + its.map(i => i.approved.title + '\n' + buildScript(i.approved)).join('\n\n'); }
      s.ref.ids = its.map(i => ({ id: i.id, ver: i.approved.ver })); draw(); toast('وصل التحديث المعتمد إلى الرن شيت');
      its.forEach(i => D('item.log', { id: i.id, act: 'وصل التحديث (نسخة ' + i.approved.ver + ') إلى شاشة الرن شيت' }).catch(() => {}));
    };
  };
  paint();
  if (S.me) D('items.list').then(r => { S.items = r.items; if (ep.segments[sel] === s) { _inspect(); paint(); } }).catch(() => {});
};

// refresh approved news whenever the anchor/rundown screen is opened, so the linked segment sees new approvals
const _railStudio = document.querySelector('.rail [data-v=studio]');
if (_railStudio) _railStudio.addEventListener('click', () => {
  if (!S.me) return;
  refresh().then(() => { try { draw(); } catch {} }).catch(() => {});
});

// ---------- header login entry ----------
const hdrSlot = document.getElementById('authslot');
function renderAuth() {
  if (!hdrSlot) return;
  if (S.me) hdrSlot.innerHTML = '<span class="dk-hw">' + esc(S.me.name) + ' · ' + esc(S.me.roleLabel) + '</span><button class="dk-hb" data-a="hlogout">خروج</button>';
  else hdrSlot.innerHTML = '<button class="dk-hb" data-a="hlogin">تسجيل دخول</button><button class="dk-hb g" data-a="hsignup">اشتراك جديد</button>';
}
function closeAuth() { const o = document.getElementById('dk-authov'); if (o) o.remove(); }
function openAuth(mode) {
  closeAuth(); authMode = mode || 'login';
  const ov = document.createElement('div'); ov.id = 'dk-authov'; ov.className = 'aiov';
  ov.innerHTML = '<div class="aimod" style="max-width:470px;padding:14px">' + (authMode === 'signup' ? signupHtml() : loginHtml()) + '</div>';
  document.body.appendChild(ov);
  ov.addEventListener('click', e => { if (e.target === ov) { closeAuth(); return; } const b = e.target.closest('[data-a]'); if (b) { e.preventDefault(); act(b.dataset.a, b); } });
}
if (hdrSlot) hdrSlot.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a; if (a === 'hlogin') return openAuth('login'); if (a === 'hsignup') return openAuth('signup'); if (a === 'hlogout') return act('logout', b); });

// ---------- templates ----------
const tv = document.createElement('section'); tv.className = 'view'; tv.id = 'v-tpl'; sec_.parentNode.appendChild(tv);
const rb = document.createElement('button'); rb.dataset.v = 'tpl'; rb.innerHTML = '<span class="i-tpl"></span>القالب';
rb.querySelector('span').innerHTML = '<svg class="i" viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>';
document.querySelector('.rail [data-v=news]').after(rb);
const pnb = document.createElement('button'); pnb.innerHTML = '<span></span>لوحة التحكم';
pnb.querySelector('span').innerHTML = '<svg class="i" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.56V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.56 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.56-1H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.56-1.11 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9a1.7 1.7 0 0 0 1-1.56V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9a1.7 1.7 0 0 0 1.56 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1z"/></svg>';
document.querySelector('.rail [data-v=news]').after(pnb);
pnb.onclick = () => { document.querySelectorAll('.rail button').forEach(x => x.classList.toggle('on', x === pnb)); document.querySelectorAll('.view').forEach(v => v.classList.toggle('on', v.id === 'v-news')); if (!S.me) { render(); toast('سجّل الدخول الأول عشان تفتح لوحة التحكم', true); return; } S.tab = 'acct'; render(); };
document.querySelectorAll('.rail button').forEach(b => { if (b !== pnb) b.addEventListener('click', () => pnb.classList.remove('on')); });
rb.onclick = () => { document.querySelectorAll('.rail button').forEach(x => x.classList.toggle('on', x === rb)); document.querySelectorAll('.view').forEach(v => v.classList.toggle('on', v.id === 'v-tpl')); renderTpl(); };
document.querySelectorAll('.rail button').forEach(b => { if (b !== rb) b.addEventListener('click', () => rb.classList.remove('on')); });
let tid = '';
const usable = t => !!t && (t.approved || (S.me && t.owner === S.me.username));
const activeTpl = () => { const L = (S.boot && S.boot.tpls) || []; return L.find(t => t.id === tid && usable(t)) || L.find(t => usable(t)) || null; };
const TYPE = { open: 'فترة مفتوحة', talk: 'برنامج حواري', bulletin: 'نشرة', phone: 'مداخلة هاتفية' };
const LANG = { fusha: 'فصحى', simple: 'فصحى مبسطة', egy: 'مصرية' };
function renderTpl() {
  if (!tv.classList.contains('on')) return;
  if (!S.me) { tv.innerHTML = (authMode === 'signup' ? signupHtml('اعمل حسابك بنفسك عشان تحفظ قوالبك.', 'tpl_') : loginHtml('قوالب البرامج والمحطات محفوظة للفريق. سجّل الدخول.', 'tpl_')); tv.onclick = e => { const b = e.target.closest('[data-a]'); if (!b) return; e.preventDefault(); act(b.dataset.a, b); }; return; }
  const L = S.boot.tpls; if (!tid && S.boot.tplSel) tid = S.boot.tplSel; let t = L.find(x => x.id === tid) || L[0]; if (t) tid = t.id;
  const ed = can('templates'), ap = can('approve'); const dis = ed ? '' : 'disabled';
  const ex = (t && t.extra) || {};
  tv.innerHTML = `<div class="panel"><h2 class="h">قالب البرنامج أو المحطة</h2><p class="sub">اسم المحطة وعبارات التقديم الرسمية تأتي من القالب المعتمد فقط. بدون قالب معتمد تُستخدم افتتاحية محايدة.</p><p class="dk-note">كل مذيع بيحفظ قوالبه على حسابه، ويقدر يعمل أكتر من كارت للبرنامج ويختار بينهم في أي وقت.</p>
  <div class="row"><select id="t_pick" style="max-width:320px">${L.map(x => `<option value="${x.id}" ${x.id === tid ? 'selected' : ''}>${esc(x.name || 'بدون اسم')} · ${TYPE[x.type]}${x.owner && S.me && x.owner !== S.me.username ? ' · لـ ' + esc(x.owner) : ''}${x.approved ? ' · معتمد' : ' · غير معتمد'}</option>`).join('') || '<option>لا توجد قوالب</option>'}</select>${ed ? '<button class="btn g s" id="t_new">قالب جديد</button>' : ''}</div></div>
  ${t || ed ? tplForm(t || { type: 'talk', lang: 'fusha', extra: {} }, dis, ap, ex) : ''}`;
  const g = id => tv.querySelector('#' + id);
  g('t_pick') && (g('t_pick').onchange = e => { tid = e.target.value; D('tpl.select', { id: tid }).catch(() => {}); renderTpl(); });
  g('t_new') && (g('t_new').onclick = () => { const n = { id: '', name: '', station: '', type: 'talk', audience: '', lang: 'simple', tone: '', intro: '', outro: '', breaks: '', rules: '', extra: {}, approved: false }; S.boot.tpls.push(n); tid = ''; renderTpl(); });
  const ty = g('t_type'); if (ty) ty.onchange = () => { if (ty.value === 'bulletin') g('t_lang').value = 'fusha'; tv.querySelectorAll('[data-ty]').forEach(x => x.style.display = x.dataset.ty.split(',').includes(ty.value) ? '' : 'none'); };
  g('t_save') && (g('t_save').onclick = () => guard(async () => {
    const f = { id: tid, name: g('t_name').value, station: g('t_st').value, type: g('t_type').value, audience: g('t_aud').value, lang: g('t_lang').value, tone: g('t_tone').value, intro: g('t_in').value, outro: g('t_out').value, breaks: g('t_br').value, rules: g('t_rules').value, approved: g('t_ap') ? g('t_ap').checked : false, extra: { minutes: g('t_min').value, guests: g('t_gs').value, callMin: g('t_cm').value, screening: g('t_scr').value } };
    const r = await D('tpl.save', { tpl: f }); const L2 = S.boot.tpls.filter(x => x.id && x.id !== r.tpl.id); L2.push(r.tpl); S.boot.tpls = L2; tid = r.tpl.id; D('tpl.select', { id: tid }).catch(() => {}); toast(r.tpl.approved ? 'تم الحفظ والقالب معتمد' : 'تم الحفظ. القالب غير معتمد بعد'); renderTpl();
  }));
  g('t_del') && (g('t_del').onclick = () => { if (!tid || !confirm('حذف القالب؟')) return; guard(async () => { await D('tpl.delete', { id: tid }); S.boot.tpls = S.boot.tpls.filter(x => x.id !== tid); tid = ''; renderTpl(); }); });
  g('t_build') && (g('t_build').onclick = () => t && t.id && buildFromTpl(t));
  g('t_use') && (g('t_use').onclick = () => { if (!t || !t.id) return; $('show').value = t.approved ? t.name : ''; if (t.tone) { const o = [...$('tone').options].find(x => x.text.includes(t.tone) || x.value === t.tone); if (o) $('tone').value = o.value; } document.querySelector('.rail [data-v=studio]').click(); toast('تم نقل اسم البرنامج إلى شاشة الإعداد'); });
}
function tplForm(t, dis, ap, ex) {
  const ty = t.type; const sh = (k) => `data-ty="${k}" style="${k.split(',').includes(ty) ? '' : 'display:none'}"`;
  return `<div class="panel" style="margin-top:12px"><div class="dk-g"><div><label class="l">اسم البرنامج</label><input id="t_name" value="${esc(t.name)}" ${dis}></div><div><label class="l">اسم المحطة</label><input id="t_st" value="${esc(t.station)}" ${dis}></div><div><label class="l">نوع البرنامج</label><select id="t_type" ${dis}>${Object.entries(TYPE).map(([k, v]) => `<option value="${k}" ${ty === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div><div><label class="l">لغة التقديم</label><select id="t_lang" ${dis}>${Object.entries(LANG).map(([k, v]) => `<option value="${k}" ${t.lang === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div><div><label class="l">الجمهور</label><input id="t_aud" value="${esc(t.audience)}" ${dis}></div><div><label class="l">النبرة</label><input id="t_tone" value="${esc(t.tone)}" ${dis}></div></div>
  <div class="dk-g"><div ${sh('bulletin')}><label class="l">مدة النشرة (د)</label><input id="t_min" type="number" value="${ex.minutes || 5}" ${dis}></div><div ${sh('talk')}><label class="l">عدد الضيوف المعتاد</label><input id="t_gs" type="number" value="${ex.guests || 1}" ${dis}></div><div ${sh('phone')}><label class="l">أقصى مدة للمداخلة (د)</label><input id="t_cm" type="number" value="${ex.callMin || 4}" ${dis}></div><div ${sh('phone')}><label class="l">ملاحظات فرز المتصلين</label><input id="t_scr" value="${esc(ex.screening || '')}" ${dis}></div></div>
  <label class="l" style="margin-top:10px">الافتتاحية (يمكنك استخدام {المحطة} و{البرنامج})</label><textarea id="t_in" style="min-height:80px" ${dis}>${esc(t.intro)}</textarea>
  <label class="l" style="margin-top:10px">الخاتمة</label><textarea id="t_out" style="min-height:70px" ${dis}>${esc(t.outro)}</textarea>
  <label class="l" style="margin-top:10px">الفواصل الثابتة (كل سطر: الاسم | الدقائق | كيو)</label><textarea id="t_br" style="min-height:70px" ${dis}>${esc(t.breaks)}</textarea>
  <label class="l" style="margin-top:10px">قواعد كتابة الأسماء والأرقام</label><textarea id="t_rules" style="min-height:70px" ${dis}>${esc(t.rules)}</textarea>
  ${ap ? `<label style="display:flex;gap:8px;align-items:center;margin-top:10px"><input id="t_ap" type="checkbox" ${t.approved ? 'checked' : ''} style="width:18px;height:18px">قالب معتمد من الفريق</label>` : `<p class="dk-note">${t.approved ? 'حالة القالب: معتمد من الفريق.' : (t.owner && S.me && t.owner === S.me.username ? 'قالبك الشخصي، متاح لك فورا. لو عايز الفريق كله يستخدمه، خليه يعتمده المراجع.' : 'غير معتمد. يعتمده المراجع أو رئيس التحرير.')}</p>`}
  <div class="row" style="margin-top:12px">${dis ? '' : '<button class="btn" id="t_save">حفظ القالب</button><button class="btn g" id="t_del">حذف</button>'}<button class="btn s" id="t_build">ابنِ حلقة من القالب</button><button class="btn g s" id="t_use">استخدمه في إعداد الحلقة بالذكاء</button></div></div>`;
}
function buildFromTpl(t) {
  const ok = t.approved || (S.me && t.owner === S.me.username); const rep = s => String(s || '').replace(/\{المحطة\}/g, ok ? t.station : '').replace(/\{البرنامج\}/g, ok ? t.name : '');
  const intro = ok && t.intro.trim() ? rep(t.intro) : 'أهلا بكم.';
  const segs = [{ type: 'intro', title: 'الافتتاحية' + (ok ? '' : ' (محايدة، لا يوجد قالب معتمد)'), min: 1, script: intro, cue: '', mp: '' }];
  const brk = (t.breaks || '').split('\n').map(x => x.trim()).filter(Boolean).map(l => { const [n, m, c] = l.split('|').map(x => x.trim()); return { type: 'break', title: n || 'فاصل', min: +m || 1, script: '', cue: c || '', mp: '' }; });
  const ex = t.extra || {};
  if (t.type === 'bulletin') segs.push({ type: 'news', title: 'النشرة', min: +ex.minutes || 5, script: '', cue: 'تُضاف الأخبار المعتمدة من مكتب التحرير', mp: '' }, ...brk);
  else if (t.type === 'phone') segs.push({ type: 'qa', title: 'المداخلة الهاتفية', min: +ex.callMin || 4, script: ex.screening ? 'فرز المتصلين: ' + ex.screening : '', cue: '', mp: '' }, ...brk);
  else if (t.type === 'open') segs.push({ type: 'links', title: 'فقرة أولى', min: 5, script: '', cue: '', mp: '' }, ...(brk.length ? brk : [{ type: 'break', title: 'فاصل', min: 2, script: '', cue: '', mp: '' }]), { type: 'links', title: 'فقرة ثانية', min: 5, script: '', cue: '', mp: '' });
  else { const n = Math.max(1, +ex.guests || 1); for (let i = 1; i <= n; i++) segs.push({ type: 'qa', title: n > 1 ? 'محور الضيف ' + i : 'المحور الأول', min: 8, script: '', cue: '', mp: '' }); segs.push(...brk); }
  segs.push({ type: 'closing', title: 'الخاتمة', min: 1, script: ok && t.outro.trim() ? rep(t.outro) : 'شكرا لكم على المتابعة.', cue: '', mp: '' });
  ep = { id: null, brief: { show: ok ? t.name : '', guest: '', minutes: segs.reduce((a, s) => a + s.min, 0), kind: t.type === 'open' ? 'open' : 'talk', tpl: t.id }, start: $('airtime').value, segments: segs };
  load(ep); document.querySelector('.rail [data-v=studio]').click(); toast(ok ? 'بُنيت الحلقة من القالب المعتمد' : 'القالب غير معتمد، استُخدمت افتتاحية محايدة');
}

// ---------- start ----------
setInterval(() => { if (S.me && document.visibilityState === 'visible' && $('v-news').classList.contains('on') && (S.tab === 'items' || S.tab === 'pres') && !root.contains(document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName) ? document.activeElement : null)) refresh().then(render); }, 45000);
window.__desk = S;
boot();
})();
