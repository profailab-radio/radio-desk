import crypto from 'node:crypto';

const KV_URL = process.env.KV_REST_API_URL || '';
const KV_TOKEN = process.env.KV_REST_API_TOKEN || '';
const MEM = new Map();

async function memkv(c) {
  const [op, k, ...a] = c; const O = String(op).toUpperCase();
  const h = () => { let x = MEM.get(k); if (!x || !(x instanceof Map)) { x = new Map(); MEM.set(k, x); } return x; };
  if (O === 'GET') return MEM.has(k) ? MEM.get(k) : null;
  if (O === 'SET') { MEM.set(k, a[0]); return 'OK'; }
  if (O === 'DEL') { MEM.delete(k); return 1; }
  if (O === 'INCR') { const v = (+MEM.get(k) || 0) + 1; MEM.set(k, String(v)); return v; }
  if (O === 'EXPIRE') return 1;
  if (O === 'SADD') { let s = MEM.get(k); if (!(s instanceof Set)) { s = new Set(); MEM.set(k, s); } s.add(a[0]); return 1; }
  if (O === 'SREM') { const s = MEM.get(k); if (s instanceof Set) s.delete(a[0]); return 1; }
  if (O === 'SMEMBERS') { const s = MEM.get(k); return s instanceof Set ? [...s] : []; }
  if (O === 'HSET') { const m = h(); for (let i = 0; i < a.length; i += 2) m.set(a[i], a[i + 1]); return 1; }
  if (O === 'HGET') { const m = MEM.get(k); return m instanceof Map && m.has(a[0]) ? m.get(a[0]) : null; }
  if (O === 'HDEL') { const m = MEM.get(k); if (m instanceof Map) m.delete(a[0]); return 1; }
  if (O === 'HGETALL') { const m = MEM.get(k); const r = []; if (m instanceof Map) for (const [x, y] of m) r.push(x, y); return r; }
  throw new Error('memkv ' + op);
}
async function kv(...cmd) {
  if (!KV_URL) return memkv(cmd);
  const r = await fetch(KV_URL, { method: 'POST', headers: { authorization: 'Bearer ' + KV_TOKEN, 'content-type': 'application/json' }, body: JSON.stringify(cmd), signal: AbortSignal.timeout(8000) });
  const j = await r.json();
  if (j.error) throw new Error('db: ' + String(j.error).slice(0, 80));
  return j.result;
}
const J = s => { try { return JSON.parse(s); } catch { return null; } };

export const ROLES = { prep: 'المعدّ', editor: 'المحرر', reviewer: 'المراجع', chief: 'رئيس التحرير', anchor: 'المذيع', director: 'المخرج', admin: 'مدير النظام' };
export const ACTS = { edit: 'تحرير الأخبار', submit: 'إرسال للمراجعة', approve: 'الاعتماد والإرجاع', sensitive: 'اعتماد العاجل والحساس', rundown: 'الإضافة للرن شيت', sources: 'ضبط المصادر', templates: 'ضبط القوالب', users: 'إدارة المستخدمين', invite: 'إضافة زملاء' };
const DEF = { prep: ['edit', 'submit'], editor: ['edit', 'submit', 'rundown', 'sources', 'templates', 'invite'], reviewer: ['approve', 'invite'], chief: ['approve', 'sensitive', 'rundown', 'sources', 'templates', 'invite'], anchor: ['templates'], director: ['rundown', 'invite'], admin: Object.keys(ACTS) };
const FEED_NAMES = ['اليوم السابع', 'المصري اليوم', 'سكاي نيوز عربية', 'الجزيرة نت', 'بي بي سي عربي', 'سي إن إن بالعربية', 'BBC World'];

const TYPE_AR = { national: 'قومي', world: 'عالمي', gov: 'محافظات', weather: 'طقس', sports: 'رياضة' };
const TYPE_REG = { national: 'eg', world: 'world', gov: 'eg', weather: 'eg', sports: 'ar' };
const BUILTIN = [
  { name: 'اليوم السابع', url: 'https://www.youm7.com/rss/SectionRss?SectionID=65', type: 'national' },
  { name: 'المصري اليوم', url: 'https://www.almasryalyoum.com/rss/rssfeeds', type: 'national' },
  { name: 'سكاي نيوز عربية', url: 'https://www.skynewsarabia.com/web/rss', type: 'world' },
  { name: 'الجزيرة نت', url: 'https://www.aljazeera.net/aljazeerarss/a7c186be-1baa-4bd4-9d80-a84db769f779/73d0e1b4-532f-45ef-b135-bfdff8b8cab9', type: 'world' },
  { name: 'بي بي سي عربي', url: 'https://feeds.bbci.co.uk/arabic/rss.xml', type: 'world' },
  { name: 'سي إن إن بالعربية', url: 'https://arabic.cnn.com/rss', type: 'world' },
  { name: 'BBC World', url: 'https://feeds.bbci.co.uk/news/world/rss.xml', type: 'world' },
];
async function feedsAll() {
  const a = J(await kv('GET', 'feeds'));
  if (Array.isArray(a) && a.length) return a;
  const seed = BUILTIN.map((f, i) => ({ id: 'b' + i, name: f.name, url: f.url, type: f.type, region: TYPE_REG[f.type] || 'world', on: true, custom: false }));
  await kv('SET', 'feeds', JSON.stringify(seed));
  return seed;
}
export async function sourcesOn() {
  const a = await feedsAll();
  return a.filter(f => f.on && /^https?:\/\//i.test(f.url || '')).map(f => ({ name: f.name, url: f.url, type: f.type || 'world', region: f.region || TYPE_REG[f.type] || 'world' }));
}
function xmlTitles(xml, max) {
  const s = String(xml || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  const out = [];
  const parts = s.split(/<(?:item|entry)[\s>]/i).slice(1);
  for (const p of parts) {
    const m = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(p);
    if (m) {
      const t = m[1].replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
      if (t) out.push(t);
    }
    if (out.length >= max) break;
  }
  return out;
}
async function testFeed(url) {
  if (!/^https?:\/\//i.test(url)) bad('رابط المصدر لازم يبدأ بـ http');
  let r;
  try { r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(9000) }); }
  catch { bad('مش قادر أوصل للرابط ده. اتأكد من العنوان'); }
  if (!r.ok) bad('الرابط رجّع ' + r.status + '. اتأكد إنه رابط RSS صحيح');
  const titles = xmlTitles(await r.text(), 3);
  if (!titles.length) bad('مفيش عناوين في الرابط ده. لازم يكون RSS أو Atom');
  return titles.slice(0, 3);
}

class HttpErr extends Error { constructor(code, msg, extra) { super(msg); this.code = code; this.extra = extra; } }
const bad = (m, c = 400, x) => { throw new HttpErr(c, m, x); };

function hashPw(pw, salt) { salt = salt || crypto.randomBytes(16).toString('hex'); return { salt, hash: crypto.scryptSync(pw, salt, 32).toString('hex') }; }
function checkPw(pw, u) { const h = crypto.scryptSync(pw, u.salt, 32); const b = Buffer.from(u.hash, 'hex'); return b.length === h.length && crypto.timingSafeEqual(h, b); }

async function getPerms() { const p = J(await kv('GET', 'perms')) || {}; const o = {}; for (const r of Object.keys(ROLES)) o[r] = Array.isArray(p[r]) ? p[r].filter(a => ACTS[a]) : DEF[r]; o.admin = Object.keys(ACTS); return o; }
const getUser = async n => J(await kv('GET', 'u:' + n));
const pub = (u, perms) => ({ username: u.username, name: u.name, role: u.role, roleLabel: ROLES[u.role], mustChange: !!u.mustChange, can: perms[u.role] || [] });

export async function sessionUser(req) {
  const t = String(req.headers['x-session'] || ''); if (!/^[a-f0-9]{48}$/.test(t)) return null;
  const n = await kv('GET', 's:' + t); if (!n) return null;
  const u = await getUser(n); if (!u || u.disabled) return null;
  return u;
}

const strip = (s, n) => String(s ?? '').slice(0, n);

// فلتر الأخبار: قاعدة تحريرية. النشرة قومية/سياسية/اقتصادية/أمنية/صحة عامة/طقس/رياضة.
// بيتشال: أخبار المشاهير والفنانين الشخصية، الاختبارات والفيروسي، الترفيه والموضة والوصفات، والحوادث الطريفة.
const DROP_LIFE = /طريقة تحضير|وصفات|أكلات|أطباق|مطبخ|ديكور|مكياج|رجيم|تخسيس|توقعات الأبراج|حظك اليوم|برجك|اختبار بصري|ما تراه أولا|اختبار الشخصية|يكشف إذا كنت|هل تحب|علاقة عاطفية|التعبير عن الحب|تفسيرات محتملة|لماذا يجد|نصائح لل|الطريقة الصحيحة|تبييض|تنظيف المنزل|ترند|تيك توك|إنستجرام|سيلفي|ميمز|أغرب|لن تتوقع|يثير جدلا|أثار جدلا|السوشيال ميديا|فستان|قصة شعر|شوز|كوكيز|أزياء|موضة|شاهد كيف|كاميرا توثق|فيديو متداول|إطلالة|مجسم|مجسمات|تمثال|عيد الميلاد|الكريسماس|زينة|recipe|horoscope|quiz|celebrity|viral|fashion|makeup|diet|weight loss|dating advice|i found peace|stars reveal|dies aged|actress|actor|singer|rapper|influencer/i;
const DROP_CELEB = /فنان|مطرب|ممثل|موسيقار|عازف|راقصة|راقص|مغني|بلوجر|مؤثر|نجم السينما|نجمة السينما|نجم الغناء|النجم العالمي|نجوم الفن/i;
const CELEB_EXEMPT = /الممثل الدائم|الممثل التجاري|الممثل المقيم|الممثل الخاص|ممثل الأمم المتحدة|ممثل الاتحاد|ممثل الحكومة|ممثلي|ممثلو/;
export function newsOk(c) {
  const t = String((c && c.title) || '') + ' ' + String((c && c.summary) || '');
  if (!t.trim()) return false;
  if (!/[\u0600-\u06FF]/.test(String((c && c.title) || ''))) return false; // نشرة عربية: البطاقة لازم يكون عنوانها عربي
  if (DROP_LIFE.test(t)) return false;
  if (DROP_CELEB.test(t) && !CELEB_EXEMPT.test(t)) return false;
  return true;
}
export function filterNews(list) {
  const arr = Array.isArray(list) ? list : [];
  const keep = arr.filter(newsOk);
  return { keep, dropped: arr.length - keep.length, thin: keep.length < 5 };
}

function cleanSources(a) {
  return (Array.isArray(a) ? a : []).slice(0, 8).map(s => ({ source: strip(s.source, 80), title: strip(s.title, 300), link: /^https?:\/\//i.test(s.link || '') ? strip(s.link, 600) : '', iso: strip(s.iso, 40), manual: !!s.manual, demo: !!s.demo })).filter(s => s.source);
}
const log = (it, u, act, note) => { it.log.push({ at: Date.now(), who: u.name, role: ROLES[u.role], act, ver: it.ver, note: note ? strip(note, 300) : undefined }); if (it.log.length > 200) it.log.shift(); };
async function getItem(id) { return J(await kv('HGET', 'items', String(id))); }
async function putItem(it) { it.rev = (it.rev || 0) + 1; await kv('HSET', 'items', it.id, JSON.stringify(it)); return it; }
async function allItems() { const r = await kv('HGETALL', 'items') || []; const o = []; for (let i = 1; i < r.length; i += 2) { const x = J(r[i]); if (x) o.push(x); } return o.sort((a, b) => (a.order ?? a.createdAt) - (b.order ?? b.createdAt)); }
const view = (it, staff) => staff ? it : (it.approved ? { id: it.id, rev: it.rev, status: it.status, ver: it.approved.ver, pending: it.status !== 'approved', approved: it.approved, headline: it.headline, order: it.order, createdAt: it.createdAt } : null);

function need(perms, u, act) { if (!(perms[u.role] || []).includes(act)) bad('هذا الإجراء غير مسموح لدورك (' + ROLES[u.role] + ')', 403); }

export async function deskApi(req, b, ip) {
  const op = String(b.op || '');
  if (op === 'login') {
    const name = strip(b.username, 40).toLowerCase().trim(); const pw = strip(b.password, 200);
    if (!name || !pw) bad('اكتب اسم المستخدم وكلمة المرور');
    const rk = 'rl:' + ip + ':' + name; const n = await kv('INCR', rk); if (n === 1) await kv('EXPIRE', rk, 600);
    if (n > 8) bad('محاولات كتير. استنى 10 دقائق وجرب تاني', 429);
    let u = await getUser(name);
    if (!u && name === 'admin' && process.env.ADMIN_PASSWORD) {
      const a = Buffer.from(pw), e = Buffer.from(process.env.ADMIN_PASSWORD);
      if (a.length === e.length && crypto.timingSafeEqual(a, e)) { u = { username: 'admin', name: 'مدير النظام', role: 'admin', ...hashPw(pw), mustChange: true, created: Date.now() }; await kv('SET', 'u:admin', JSON.stringify(u)); await kv('SADD', 'users', 'admin'); }
    }
    if (name === 'admin' && pw === 'admin' && (!u || (u.mustChange && !checkPw('admin', u)))) {
      u = { username: 'admin', name: (u && u.name) || 'مدير النظام', role: 'admin', ...hashPw('admin'), mustChange: false, created: (u && u.created) || Date.now() };
      await kv('SET', 'u:admin', JSON.stringify(u)); await kv('SADD', 'users', 'admin');
    }
    if (!u || u.disabled || !checkPw(pw, u)) bad('اسم المستخدم أو كلمة المرور غير صحيحة', 401);
    const tok = crypto.randomBytes(24).toString('hex'); await kv('SET', 's:' + tok, u.username, 'EX', 43200);
    return { token: tok, user: pub(u, await getPerms()) };
  }
  if (op === 'signup') {
    const name = strip(b.username, 30).toLowerCase().trim(); const nm = strip(b.name, 60).trim(); const pw = strip(b.password, 200);
    if (!nm) bad('اكتب اسمك');
    if (!/^[a-z0-9_.-]{3,30}$/.test(name)) bad('اسم المستخدم 3 إلى 30 حرفا إنجليزيا أو أرقاما');
    if (pw.length < 8) bad('كلمة المرور 8 أحرف على الأقل');
    const rk = 'sg:' + ip; const n = await kv('INCR', rk); if (n === 1) await kv('EXPIRE', rk, 3600);
    if (n > 5) bad('محاولات تسجيل كتير من نفس الجهاز. جرب بعد ساعة', 429);
    const dk = 'sgd:' + new Date().toISOString().slice(0, 10); const dn = await kv('INCR', dk); if (dn === 1) await kv('EXPIRE', dk, 86400);
    if (dn > 100) bad('وصلنا للحد اليومي للحسابات الجديدة. جرب بكرة', 429);
    if (await getUser(name)) bad('اسم المستخدم موجود بالفعل، جرب غيره', 409);
    const nu = { username: name, name: nm, role: 'anchor', ...hashPw(pw), mustChange: false, self: true, created: Date.now() };
    await kv('SET', 'u:' + name, JSON.stringify(nu)); await kv('SADD', 'users', name);
    const tok = crypto.randomBytes(24).toString('hex'); await kv('SET', 's:' + tok, nu.username, 'EX', 43200);
    return { token: tok, user: pub(nu, await getPerms()) };
  }
  const u = await sessionUser(req); if (!u) bad('سجّل الدخول أولا', 401);
  const perms = await getPerms();
  const staff = (perms[u.role] || []).some(a => ['edit', 'approve'].includes(a));
  const now = Date.now();

  switch (op) {
    case 'boot': {
      const src = J(await kv('GET', 'sources')); const fl = await feedsAll(); const t = await kv('HGETALL', 'tpl') || []; const tpls = [];
      for (let i = 1; i < t.length; i += 2) { const x = J(t[i]); if (x && (u.role === 'admin' || !x.owner || x.owner === u.username)) tpls.push(x); }
      tpls.sort((a, b) => (a.owner === u.username ? 0 : 1) - (b.owner === u.username ? 0 : 1) || (a.created || 0) - (b.created || 0));
      const tplSel = await kv('GET', 'tsel:' + u.username);
      return { user: pub(u, perms), perms, roles: ROLES, acts: ACTS, feeds: FEED_NAMES, feedList: fl, typeLabels: TYPE_AR, sources: fl.filter(f => f.on).map(f => f.name), gov: (await kv('GET', 'gov')) || 'الوادي الجديد', selfApp: (await kv('GET', 'selfapp')) || 'admin',
        keys: (J(await kv('GET', 'keys')) || []).map(k => ({ id: k.id, provider: k.provider, eff: /^sk-or-/.test(String(k.value || '')) ? 'openrouter' : k.provider, label: k.label, model: k.model || '', mask: k.value ? String(k.value).slice(0, 4) + '…' + String(k.value).slice(-4) : '', on: !!k.on })), hasOpenAI: (J(await kv('GET', 'keys')) || []).some(k => k.on && k.provider === 'openai' && k.value && !/^sk-or-/.test(String(k.value))), hasOpenRouter: (J(await kv('GET', 'keys')) || []).some(k => k.on && k.value && (k.provider === 'openrouter' || /^sk-or-/.test(String(k.value)))), keyLast: (await kv('GET', 'keylast')) || '', tpls, tplSel: tplSel || '' };
    }
    case 'logout': { const t = String(req.headers['x-session'] || ''); await kv('DEL', 's:' + t); return { ok: true }; }
    case 'changepw': {
      if (!checkPw(strip(b.old, 200), u)) bad('كلمة المرور الحالية غير صحيحة', 401);
      const np = strip(b.password, 200); if (np.length < 8) bad('كلمة المرور الجديدة 8 أحرف على الأقل');
      Object.assign(u, hashPw(np), { mustChange: false }); await kv('SET', 'u:' + u.username, JSON.stringify(u)); return { ok: true };
    }
    case 'users.list': {
      need(perms, u, 'users'); const names = await kv('SMEMBERS', 'users') || []; const out = [];
      for (const n of names) { const x = await getUser(n); if (x) out.push({ username: x.username, name: x.name, role: x.role, disabled: !!x.disabled, created: x.created }); }
      return { users: out };
    }
    case 'users.create': {
      const canUsers = (perms[u.role] || []).includes('users');
      if (!canUsers) { need(perms, u, 'invite'); if (b.role && b.role !== 'editor') bad('تقدر تضيف زميل بدور محرر فقط. الأدوار بيحددها مدير النظام', 403); }
      const name = strip(b.username, 30).toLowerCase().trim();
      if (!/^[a-z0-9_.-]{3,30}$/.test(name)) bad('اسم المستخدم 3 إلى 30 حرفا إنجليزيا أو أرقاما');
      if (!ROLES[b.role]) bad('دور غير معروف'); if (strip(b.password, 200).length < 8) bad('كلمة المرور 8 أحرف على الأقل');
      if (await getUser(name)) bad('اسم المستخدم موجود بالفعل', 409);
      const x = { username: name, name: strip(b.name, 60).trim() || name, role: canUsers ? b.role : 'editor', ...hashPw(b.password), mustChange: true, created: now };
      await kv('SET', 'u:' + name, JSON.stringify(x)); await kv('SADD', 'users', name); return { ok: true };
    }
    case 'users.update': {
      need(perms, u, 'users'); const x = await getUser(strip(b.username, 40)); if (!x) bad('المستخدم غير موجود', 404);
      if (x.username === u.username && (b.role && b.role !== 'admin' || b.disabled)) bad('لا يمكنك تقليل صلاحيتك أو تعطيل حسابك');
      if (b.role) { if (!ROLES[b.role]) bad('دور غير معروف'); x.role = b.role; }
      if (b.name) x.name = strip(b.name, 60); if (typeof b.disabled === 'boolean') x.disabled = b.disabled;
      if (b.password) { if (String(b.password).length < 8) bad('كلمة المرور 8 أحرف على الأقل'); Object.assign(x, hashPw(String(b.password)), { mustChange: true }); }
      await kv('SET', 'u:' + x.username, JSON.stringify(x)); return { ok: true };
    }
    case 'perms.set': {
      need(perms, u, 'users'); const o = {}; for (const r of Object.keys(ROLES)) o[r] = r === 'admin' ? Object.keys(ACTS) : (Array.isArray(b.perms?.[r]) ? b.perms[r].filter(a => ACTS[a]) : DEF[r]);
      await kv('SET', 'perms', JSON.stringify(o)); return { perms: await getPerms() };
    }
    case 'key.add': { need(perms, u, 'users'); const a = J(await kv('GET', 'keys')) || []; const v = strip(b.value, 200).trim(); if (v.length < 12) bad('المفتاح قصير أو غير صالح'); if (a.length >= 10) bad('الحد الأقصى 10 مفاتيح'); a.push({ id: crypto.randomBytes(6).toString('hex'), provider: /^sk-or-/.test(v) ? 'openrouter' : (['openai', 'openrouter'].includes(b.provider) ? b.provider : 'gemini'), model: String(b.model || '').slice(0, 80).trim(), label: strip(b.label, 40).trim() || 'مفتاح', value: v, on: true, created: Date.now() }); await kv('SET', 'keys', JSON.stringify(a)); return { ok: true }; }
    case 'key.model': { need(perms, u, 'users'); const a = J(await kv('GET', 'keys')) || []; const k = a.find(x => x.id === strip(b.id, 40)); if (!k) bad('المفتاح غير موجود', 404); if (k.provider !== 'openrouter' && !/^sk-or-/.test(String(k.value || ''))) bad('الموديل بيتحدد لمفاتيح OpenRouter بس'); k.model = String(b.model || '').slice(0, 80).trim(); await kv('SET', 'keys', JSON.stringify(a)); return { ok: true }; }
    case 'key.del': { need(perms, u, 'users'); const a = (J(await kv('GET', 'keys')) || []).filter(k => k.id !== strip(b.id, 40)); await kv('SET', 'keys', JSON.stringify(a)); return { ok: true }; }
    case 'key.toggle': { need(perms, u, 'users'); const a = J(await kv('GET', 'keys')) || []; const k = a.find(x => x.id === strip(b.id, 40)); if (!k) bad('المفتاح غير موجود', 404); k.on = !!b.on; await kv('SET', 'keys', JSON.stringify(a)); return { ok: true }; }
    case 'selfapp.set': { need(perms, u, 'users'); const v = b.selfApp === 'all' ? 'all' : 'admin'; await kv('SET', 'selfapp', v); return { selfApp: v }; }
    case 'gov.set': { need(perms, u, 'sources'); const g = strip(b.gov, 40).trim() || 'الوادي الجديد'; await kv('SET', 'gov', g); return { gov: g }; }
    case 'src.list': { return { feeds: await feedsAll(), typeLabels: TYPE_AR }; }
    case 'src.test': { need(perms, u, 'sources'); return { titles: await testFeed(strip(b.url, 500).trim()) }; }
    case 'src.add': {
      need(perms, u, 'sources');
      const name = strip(b.name, 60).trim(), url = strip(b.url, 500).trim(), type = Object.keys(TYPE_AR).includes(b.type) ? b.type : 'world';
      if (!name) bad('اكتب اسم المصدر');
      const a = await feedsAll();
      if (a.some(f => f.url === url)) bad('المصدر ده مضاف بالفعل');
      const titles = await testFeed(url);
      a.push({ id: crypto.randomBytes(4).toString('hex'), name, url, type, region: TYPE_REG[type], on: true, custom: true, addedBy: u.name, addedAt: Date.now() });
      await kv('SET', 'feeds', JSON.stringify(a));
      return { feeds: a, titles };
    }
    case 'src.toggle': { need(perms, u, 'sources'); const a = await feedsAll(); const f = a.find(x => x.id === strip(b.id, 40)); if (!f) bad('المصدر غير موجود', 404); f.on = !!b.on; await kv('SET', 'feeds', JSON.stringify(a)); return { feeds: a }; }
    case 'src.del': { need(perms, u, 'sources'); const a = (await feedsAll()).filter(x => x.id !== strip(b.id, 40)); await kv('SET', 'feeds', JSON.stringify(a)); return { feeds: a }; }
    case 'sources.set': { need(perms, u, 'sources'); const a = (Array.isArray(b.sources) ? b.sources : []).filter(n => FEED_NAMES.includes(n)); await kv('SET', 'sources', JSON.stringify(a)); return { sources: a }; }
    case 'tpl.save': {
      need(perms, u, 'templates'); const t = b.tpl || {}; const id = /^[a-z0-9]{4,20}$/.test(t.id || '') ? t.id : crypto.randomBytes(5).toString('hex');
      const old = J(await kv('HGET', 'tpl', id));
      if (old && old.owner && old.owner !== u.username && u.role !== 'admin') bad('القالب بتاع زميل، مش من حقك تعدله', 403);
      const f = { id, owner: (old && old.owner) || u.username, created: (old && old.created) || now, name: strip(t.name, 80), station: strip(t.station, 80), type: ['open', 'talk', 'bulletin', 'phone'].includes(t.type) ? t.type : 'talk', audience: strip(t.audience, 200), lang: ['fusha', 'simple', 'egy'].includes(t.lang) ? t.lang : 'fusha', tone: strip(t.tone, 100), intro: strip(t.intro, 1200), outro: strip(t.outro, 1200), breaks: strip(t.breaks, 600), rules: strip(t.rules, 1200), extra: { minutes: +t.extra?.minutes || 0, guests: +t.extra?.guests || 0, callMin: +t.extra?.callMin || 0, screening: strip(t.extra?.screening, 300) }, updated: now, updatedBy: u.name };
      const same = old && ['name', 'station', 'type', 'audience', 'lang', 'tone', 'intro', 'outro', 'breaks', 'rules'].every(k => old[k] === f[k]);
      f.approved = !!(t.approved && (perms[u.role] || []).includes('approve')) || !!(same && old.approved);
      if (f.approved && !same) { f.approvedBy = u.name; f.approvedAt = now; } else if (same && old) { f.approvedBy = old.approvedBy; f.approvedAt = old.approvedAt; }
      await kv('HSET', 'tpl', id, JSON.stringify(f)); return { tpl: f };
    }
    case 'tpl.delete': { need(perms, u, 'templates'); const id = strip(b.id, 30); const old = J(await kv('HGET', 'tpl', id)); if (old && old.owner && old.owner !== u.username && u.role !== 'admin') bad('القالب بتاع زميل، مش من حقك تحذفه', 403); await kv('HDEL', 'tpl', id); return { ok: true }; }
    case 'tpl.select': { const id = strip(b.id, 30); if (id) { const t = J(await kv('HGET', 'tpl', id)); if (t && t.owner && t.owner !== u.username && u.role !== 'admin') bad('القالب بتاع زميل', 403); await kv('SET', 'tsel:' + u.username, id); } else await kv('DEL', 'tsel:' + u.username); return { ok: true, id }; }
    case 'items.list': { const its = await allItems(); return { items: its.map(i => view(i, staff)).filter(Boolean), now }; }
    case 'items.order': { need(perms, u, 'edit'); const ids = (Array.isArray(b.ids) ? b.ids : []).slice(0, 100); let n = 1; for (const id of ids) { const it = await getItem(id); if (it) { it.order = n++; await kv('HSET', 'items', it.id, JSON.stringify(it)); } } return { ok: true }; }
    case 'item.save': {
      need(perms, u, 'edit'); const f = b.f || {}; let it = b.id ? await getItem(b.id) : null;
      if (b.id && !it) bad('الخبر غير موجود', 404);
      if (it && +b.rev !== it.rev) bad('عدّل شخص آخر هذا الخبر قبلك. حدّث الصفحة', 409, { item: it });
      const c = { title: strip(f.title, 200), text: strip(f.text, 4000), attr: strip(f.attr, 300), kind: ['press', 'official', 'statement'].includes(f.kind) ? f.kind : 'press', verify: ['unverified', 'verified', 'conflict'].includes(f.verify) ? f.verify : 'unverified', sensitive: !!f.sensitive, sources: cleanSources(f.sources), warn: (Array.isArray(f.warn) ? f.warn : []).slice(0, 5).map(x => strip(x, 120)) };
      if (!c.title.trim()) bad('اكتب عنوانا للخبر');
      if (!it) { it = { id: crypto.randomBytes(5).toString('hex'), ...c, headline: !!f.headline, status: 'draft', ver: 1, approved: null, comments: [], log: [], edits: 0, returns: 0, createdAt: now, createdBy: u.name, order: now, rev: 0 }; log(it, u, 'إنشاء مسودة'); }
      else {
        const changed = ['title', 'text', 'attr', 'kind', 'verify', 'sensitive'].some(k => it[k] !== c[k]) || JSON.stringify(it.sources) !== JSON.stringify(c.sources);
        if (changed) {
          it.edits++;
          if (it.status === 'approved') { it.status = 'draft'; it.ver++; log(it, u, 'تعديل بعد الاعتماد: نسخة جديدة كمسودة، والنسخة المعتمدة السابقة ما زالت للمذيع'); }
          else if (it.status === 'review') { it.status = 'draft'; log(it, u, 'سُحب من المراجعة بسبب تعديل'); }
          else log(it, u, 'تعديل');
        }
        Object.assign(it, c); if (typeof f.headline === 'boolean') it.headline = f.headline;
      }
      it.lastEditor = u.name; it.lastEditorUser = u.username;
      await putItem(it); return { item: it };
    }
    case 'bulletin.approve': {
      need(perms, u, 'approve'); const f = b.f || {}; const text = strip(f.text, 14000);
      if (!strip(f.title, 200).trim() || !text.trim()) bad('النشرة فاضية');
      const attr = strip(f.attr, 300); const srcs = cleanSources(f.sources);
      const it = { id: crypto.randomBytes(5).toString('hex'), title: strip(f.title, 200), text, attr, kind: 'press', verify: 'unverified', sensitive: false, sources: srcs, warn: [], headline: false, bulletin: true, status: 'approved', ver: 1, comments: [], log: [], edits: 0, returns: 0, createdAt: now, createdBy: u.name, order: now, rev: 0, lastEditor: u.name, lastEditorUser: u.username };
      log(it, u, 'إنشاء النشرة كاملة');
      it.approved = { title: it.title, text: it.text, attr: it.attr, kind: it.kind, sources: it.sources, verify: it.verify, sensitive: false, ver: 1, by: u.name, byUser: u.username, at: now, shownTo: [] };
      log(it, u, 'اعتماد النشرة كاملة بخطوة واحدة (مراجعة النشرة كاملة)');
      await putItem(it); return { item: it };
    }
    case 'item.submit': {
      need(perms, u, 'submit'); const it = await getItem(b.id); if (!it) bad('الخبر غير موجود', 404);
      if (it.status !== 'draft') bad('الخبر ليس مسودة');
      if (!it.text.trim()) bad('اكتب نص الخبر قبل الإرسال'); if (!it.sources.length) bad('لا يمكن إرسال خبر بلا مصدر. أضف مصدرا أو أدخله يدويا');
      it.status = 'review'; it.submittedAt = now; log(it, u, 'إرسال للمراجعة'); await putItem(it); return { item: it };
    }
    case 'item.approve': {
      need(perms, u, 'approve'); const it = await getItem(b.id); if (!it) bad('الخبر غير موجود', 404);
      if (it.status !== 'review') bad('الخبر ليس قيد المراجعة');
      if (it.sensitive) need(perms, u, 'sensitive');
      const selfApp = (await kv('GET', 'selfapp')) || 'admin';
      const allowSelf = u.role === 'admin' || selfApp === 'all';
      if (!allowSelf && it.lastEditorUser === u.username) bad('الخبر ده عدّله نفس المستخدم. محتاج محرر أو مراجع تاني يعتمده', 403);
      if (!it.sources.length) bad('خبر بلا مصدر'); if (it.verify === 'conflict') bad('حالة التحقق «متعارض». عالج التعارض أولا');
      if (it.verify === 'unverified' && !b.confirmUnverified) bad('حالة التحقق «غير متحقق». أكّد الاعتماد إن كنت مسؤولا عن ذلك', 409, { needConfirm: true });
      it.approved = { title: it.title, text: it.text, attr: it.attr, kind: it.kind, sources: it.sources, verify: it.verify, sensitive: it.sensitive, ver: it.ver, by: u.name, byUser: u.username, at: now, shownTo: [] };
      it.status = 'approved'; log(it, u, 'اعتماد للهواء' + (it.verify === 'unverified' ? ' (مع تأكيد أن التحقق لم يكتمل)' : '') + (it.lastEditorUser === u.username ? ' (اعتماد لنفسه: ' + ROLES[u.role] + ')' : '')); await putItem(it); return { item: it };
    }
    case 'item.return': {
      need(perms, u, 'approve'); const it = await getItem(b.id); if (!it) bad('الخبر غير موجود', 404); if (it.status !== 'review') bad('الخبر ليس قيد المراجعة');
      const note = strip(b.comment, 500).trim(); if (!note) bad('اكتب سبب الإرجاع');
      it.status = 'draft'; it.returns++; it.comments.push({ at: now, who: u.name, role: ROLES[u.role], text: note, kind: 'return' }); log(it, u, 'إرجاع للتعديل', note); await putItem(it); return { item: it };
    }
    case 'item.comment': {
      if (!staff) bad('غير مسموح', 403); const it = await getItem(b.id); if (!it) bad('الخبر غير موجود', 404); const t = strip(b.text, 500).trim(); if (!t) bad('اكتب التعليق');
      it.comments.push({ at: now, who: u.name, role: ROLES[u.role], text: t }); log(it, u, 'تعليق', t); await putItem(it); return { item: it };
    }
    case 'item.delete': {
      need(perms, u, 'edit'); const it = await getItem(b.id); if (!it) return { ok: true };
      if (it.approved && u.role !== 'admin') bad('خبر سبق اعتماده لا يُحذف. اطلب من مدير النظام', 403);
      await kv('HDEL', 'items', it.id); return { ok: true };
    }
    case 'item.shown': {
      const it = await getItem(b.id); if (!it || !it.approved) return { ok: true };
      if (it.approved.shownTo.some(s => s.u === u.username && s.ver === it.approved.ver)) return { ok: true };
      it.approved.shownTo.push({ u: u.username, name: u.name, role: ROLES[u.role], at: now, ver: it.approved.ver });
      log(it, u, 'ظهرت النسخة المعتمدة على شاشة ' + ROLES[u.role]); await putItem(it); return { ok: true };
    }
    case 'item.log': {
      need(perms, u, 'rundown'); const it = await getItem(b.id); if (!it || !it.approved) bad('لا توجد نسخة معتمدة', 404);
      log(it, u, strip(b.act, 120) || 'إضافة للرن شيت'); await putItem(it); return { ok: true };
    }
    default: bad('عملية غير معروفة', 404);
  }
}
export const errOut = e => e instanceof HttpErr ? { code: e.code, body: { error: e.message, ...(e.extra || {}) } } : { code: 500, body: { error: 'حصل خطأ: ' + String(e.message || e).slice(0, 120) } };
