import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deskApi, errOut, sessionUser, sourcesOn, newsOk, filterNews } from './deskapi.js';

const __dir = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;
const KEY = process.env.GEMINI_API_KEY || '';
const MODEL = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
const ACCESS = process.env.ACCESS_CODE || ''; // optional simple password

const FEEDS = [
  { name: 'اليوم السابع', region: 'eg', url: 'https://www.youm7.com/rss/SectionRss?SectionID=65' },
  { name: 'المصري اليوم', region: 'eg', url: 'https://www.almasryalyoum.com/rss/rssfeeds' },
  { name: 'سكاي نيوز عربية', region: 'ar', url: 'https://www.skynewsarabia.com/web/rss' },
  { name: 'الجزيرة نت', region: 'world', url: 'https://www.aljazeera.net/aljazeerarss/a7c186be-1baa-4bd4-9d80-a84db769f779/73d0e1b4-532f-45ef-b135-bfdff8b8cab9' },
  { name: 'بي بي سي عربي', region: 'world', url: 'https://feeds.bbci.co.uk/arabic/rss.xml' },
  { name: 'سي إن إن بالعربية', region: 'world', url: 'https://arabic.cnn.com/rss' },
  { name: 'BBC World', region: 'world', url: 'https://feeds.bbci.co.uk/news/world/rss.xml' },
];

const decode = s => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")
  .replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

async function readFeed(f) {
  try {
    const r = await fetch(f.url, { headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(10000) });
    const xml = await r.text();
    const items = [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/g)].slice(0, 8).map(m => {
      const g = t => { const x = m[0].match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)); return x ? decode(x[1]) : ''; };
      return { source: f.name, region: f.region, title: g('title'), summary: g('description').slice(0, 300), date: g('pubDate'), link: g('link') };
    }).filter(i => i.title);
    return items;
  } catch { return []; }
}

const MODELS = (process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : []).concat(['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-flash-latest', 'gemini-3.5-flash-lite']);
async function kvGet(k) {
  const U = process.env.KV_REST_API_URL, T = process.env.KV_REST_API_TOKEN;
  if (!U || !T) return null;
  try { const r = await fetch(U, { method: 'POST', headers: { authorization: 'Bearer ' + T, 'content-type': 'application/json' }, body: JSON.stringify(['GET', k]), signal: AbortSignal.timeout(4000) }); const j = await r.json(); return j.result; } catch { return null; }
}
async function keyPool() {
  let stored = [];
  try { stored = JSON.parse(await kvGet('keys')) || []; } catch { stored = []; }
  const list = [{ id: 'env', label: 'مفتاح جوجل الأساسي', value: KEY }].concat(stored.filter(k => k.on && k.provider === 'gemini').map(k => ({ id: k.id, label: k.label, value: k.value })));
  const dead = (globalThis.__DEAD ||= new Map());
  return list.filter(k => k.value && !(dead.get(k.id) && Date.now() - dead.get(k.id) < 600000));
}
const isORKey = v => /^sk-or-/.test(String(v || ''));
async function openaiPool() {
  let stored = [];
  try { stored = JSON.parse(await kvGet('keys')) || []; } catch { stored = []; }
  const dead = (globalThis.__DEAD ||= new Map());
  return stored.filter(k => k.on && k.provider === 'openai' && k.value && !isORKey(k.value) && !(dead.get(k.id) && Date.now() - dead.get(k.id) < 600000))
    .map(k => ({ id: k.id, label: k.label, value: k.value }));
}
const OAMODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';
async function openaiCall(prompt, temperature, json, kk) {
  const body = { model: OAMODEL, messages: [{ role: 'user', content: prompt }], temperature };
  if (json) body.response_format = { type: 'json_object' };
  const r = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + kk.value }, body: JSON.stringify(body), signal: AbortSignal.timeout(25000),
  }).catch(e => ({ ok: false, status: 0, json: async () => ({ error: { message: e.message } }) }));
  const j = await r.json();
  if (r.ok) {
    if (kk.id !== 'env') { fetch(process.env.KV_REST_API_URL, { method: 'POST', headers: { authorization: 'Bearer ' + process.env.KV_REST_API_TOKEN, 'content-type': 'application/json' }, body: JSON.stringify(['SET', 'keylast', kk.label]) }).catch(() => {}); }
    return { ok: true, text: j.choices?.[0]?.message?.content || '' };
  }
  return { ok: false, status: r.status, msg: String(j.error?.message || r.status).slice(0, 120) };
}
const ORMODEL = process.env.OPENROUTER_MODEL || 'google/gemini-3.8-flash';
function kvLast(label) {
  const U = process.env.KV_REST_API_URL, T = process.env.KV_REST_API_TOKEN;
  if (!U || !T) return;
  fetch(U, { method: 'POST', headers: { authorization: 'Bearer ' + T, 'content-type': 'application/json' }, body: JSON.stringify(['SET', 'keylast', label]) }).catch(() => {});
}
async function openrouterPool() {
  let stored = [];
  try { stored = JSON.parse(await kvGet('keys')) || []; } catch { stored = []; }
  const dead = (globalThis.__DEAD ||= new Map());
  return stored.filter(k => k.on && k.value && (k.provider === 'openrouter' || isORKey(k.value)) && !(dead.get(k.id) && Date.now() - dead.get(k.id) < 600000))
    .map(k => ({ id: k.id, label: k.label, value: k.value, model: String(k.model || ORMODEL).trim() || ORMODEL }));
}
const orWeak = m => /:free|lite|mini|small|nano/i.test(String(m || ''));
async function openrouterCall(prompt, temperature, json, kk) {
  const model = kk.model || ORMODEL;
  const go = (withJson, mt) => {
    const body = { model, messages: [{ role: 'user', content: prompt }], temperature, max_tokens: mt || +(process.env.OPENROUTER_MAX_TOKENS || 1200) };
    if (json && withJson) body.response_format = { type: 'json_object' };
    return fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + kk.value, 'HTTP-Referer': 'https://radio-desk.vercel.app', 'X-Title': 'Radio Desk' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30000),
    }).catch(e => ({ ok: false, status: 0, json: async () => ({ error: { message: e.message } }) }));
  };
  let r = await go(true);
  let j = await r.json();
  if (!r.ok && r.status === 402) {
    const afford = +(String(j.error?.message || '').match(/afford (\d+)/i) || [])[1];
    if (afford > 700) { r = await go(true, Math.max(600, afford - 250)); j = await r.json(); }
  }
  if (!r.ok && r.status === 400 && json) { r = await go(false); j = await r.json(); }
  if (r.ok) { if (kk.id !== 'env') kvLast(kk.label); return { ok: true, text: j.choices?.[0]?.message?.content || '', model }; }
  const raw = String(j.error?.message || r.status);
  return { ok: false, status: r.status, model, credits: r.status === 402 || /insufficient credits|out of credits|credit/i.test(raw), msg: raw.slice(0, 140) };
}
async function gemini(prompt, temperature = 0.8, json = false, audio = null, pref = 'auto') {
  const POOL = await keyPool();
  const OR = audio ? [] : await openrouterPool();
  const OA = audio ? [] : await openaiPool();
  const DEAD = () => (globalThis.__DEAD ||= new Map());
  let lastErr = 'LLM error';
  const plog = (globalThis.__PLOG ||= []);
  const pl = m => { if (plog.length < 12) plog.push(m); };
  const note = m => { lastErr = (lastErr === 'LLM error' ? '' : lastErr + ' | ') + m; };
  let oaDone = false, orAllDone = false;
  const tryOA = async () => {
    oaDone = true;
    for (const kk of OA) {
      const o = await openaiCall(prompt, temperature, json, kk);
      if (o.ok) { globalThis.__LASTMODEL = 'OpenAI ' + OAMODEL; return o.text; }
      pl('OpenAI: ' + (o.status || '') + ' ' + o.msg);
      if ([401, 403, 429].includes(o.status)) { DEAD().set(kk.id, Date.now()); continue; }
      note('openai: ' + o.msg);
    }
    return null;
  };
  const tryOR = async pool => {
    if (pool === OR) orAllDone = true;
    for (const kk of pool) {
      const o = await openrouterCall(prompt, temperature, json, kk);
      if (o.ok) { globalThis.__LASTMODEL = 'OpenRouter ' + o.model; return o.text; }
      pl('OpenRouter ' + o.model + ': ' + (o.status || '') + ' ' + o.msg);
      if ([401, 402, 403, 429].includes(o.status) || o.credits) {
        DEAD().set(kk.id, Date.now());
        if (o.credits) note('مفتاح OpenRouter «' + kk.label + '» خلص رصيده (402 insufficient credits). اشحن الرصيد من openrouter.ai/credits أو ضيف مفتاح تاني، أو غيّر موديل المفتاح.');
        continue;
      }
      note('openrouter ' + o.model + ': ' + o.msg);
    }
    return null;
  };
  const strongOR = OR.filter(k => !orWeak(k.model));
  const weakOR = OR.filter(k => orWeak(k.model));
  if (!audio && pref === 'openrouter') { const t = await tryOR(OR); if (t !== null) return t; }
  if (!audio && pref === 'openai') { const t = await tryOA(); if (t !== null) return t; }
  if (!audio && pref === 'auto') { const t = await tryOR(strongOR); if (t !== null) return t; }
  if (!POOL.length && pref !== 'gemini' && !oaDone) { const t = await tryOA(); if (t !== null) return t; }
  if (!POOL.length) {
    if (!audio && pref !== 'gemini' && !orAllDone) { const t = await tryOR(OR); if (t !== null) return t; }
    if (lastErr !== 'LLM error') throw new Error(lastErr);
    throw new Error('NO_KEY');
  }
  const T0 = Date.now();
  for (const kk of POOL) {
  for (const model of MODELS) {
    for (const think of [true, false]) {
      const generationConfig = { temperature };
      if (json) generationConfig.responseMimeType = 'application/json';
      if (think) generationConfig.thinkingConfig = { thinkingBudget: 0 };
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': kk.value },
        body: JSON.stringify({ contents: [{ parts: (audio ? [{ inline_data: { mime_type: audio.mime, data: audio.data } }] : []).concat([{ text: prompt }]) }], generationConfig }),
        signal: AbortSignal.timeout(audio ? 50000 : 18000),
      }).catch(e => ({ ok: false, status: 0, json: async () => ({ error: { message: e.message } }) }));
      const j = await r.json();
      if (r.ok) { globalThis.__LASTMODEL = 'Gemini ' + model; if (kk.id !== 'env') kvLast(kk.label); return j.candidates?.[0]?.content?.parts?.map(p => p.text).join('') || ''; }
      if (r.status === 429 || r.status === 403 || r.status === 401) { pl('Gemini ' + model + ': ' + r.status); DEAD().set(kk.id, Date.now()); break; }
      note(model + ': ' + String(j.error?.message || r.status).slice(0, 120));
      if (r.status === 400 && think) continue;
      break;
    }
    if (Date.now() - T0 > (audio ? 40000 : 22000)) break;
  }
  if (Date.now() - T0 > (audio ? 40000 : 22000)) break;
  }
  if (!audio && pref !== 'gemini') {
    if (!orAllDone) { const t = await tryOR(weakOR.length ? weakOR : OR); if (t !== null) return t; }
    if (!oaDone) { const t = await tryOA(); if (t !== null) return t; }
  }
  throw new Error(lastErr);
}

const TONES = {
  warm: 'دافئ وإنساني، قريب من المستمع',
  formal: 'رسمي رصين',
  light: 'خفيف ومرح بلا إسفاف',
};

function segmentPrompt(b, what) {
  const kind = b.kind === 'talk' ? 'برنامج حواري (توك شو إذاعي) بإيقاع حواري أطول ومساحة للنقاش' : 'فترة مفتوحة إذاعية بإيقاع سريع وفقرات قصيرة';
  const base = `نوع الحلقة: ${kind}
أنت كاتب مذيعين محترف في الإذاعة المصرية. اكتب بالعربية المبسطة بلهجة مسموعة قريبة من الإذاعة المصرية، جمل قصيرة تصلح للقراءة على الهواء، من غير رموز أو ترقيم زائد أو تنسيق ماركداون.
الضيف: ${b.guest}
وظيفة الضيف: ${b.job}
هدف الحوار: ${b.goal}
${b.show ? 'اسم البرنامج: ' + b.show + '\n' : ''}${b.notes ? 'ملاحظات المذيع: ' + b.notes + '\n' : ''}نبرة الحلقة: ${TONES[b.tone] || TONES.warm}
${b.noNames ? 'ممنوع ذكر أسماء أشخاص أو أماكن أو أرقام في النص.\n' : ''}`;
  if (what === 'goals') return base.replace(/هدف الحوار: .*\n/, '') + `اقترح ${b.count || 5} أهداف مختلفة ومحددة لهذا الحوار مع هذا الضيف، كل هدف في سطر مرقم وفي جملة واحدة واضحة. ${b.previous ? 'هذه أهداف سابقة لم تعجب المذيع، اقترح أهدافا مختلفة:\n' + b.previous + '\n' : ''}`;
  if (what === 'links') return base + `اكتب ${b.linksCount || 4} فقرات ربط قصيرة (كل فقرة 25 إلى 45 كلمة) يقولها المذيع بين محاور الحوار وبعد الفواصل، بأسلوب كأنه على الهواء، متصلة بهدف الحوار. كل فقرة تحت عنوان صغير مثل: فقرة ربط 1.`;
  if (what === 'music') return base + 'اقترح خطة موسيقى تصويرية للحلقة. لكل عنصر (التتر، المقدمة، كل محور، الفواصل، الخاتمة) اكتب سطرا بالشكل: العنصر | المزاج | الآلات | BPM | توقيت دخول وخروج الموسيقى | برومبت إنجليزي قصير يصلح لأدوات توليد الموسيقى. ثم سطر أخير بخمس كلمات بحث إنجليزية للمكتبات المجانية. الموسيقى خلفية هادئة لا تغطي على الصوت.';
  if (what === 'bio') return base + 'اكتب نبذة تعريفية عن الضيف (60 إلى 90 كلمة) يقرأها المذيع على الهواء، بناء على اسمه ووظيفته فقط، من غير اختلاق إنجازات أو أرقام غير مذكورة.';
  if (what === 'promo') return base + 'اكتب 3 برومو قصيرة (10 إلى 20 ثانية لكل واحدة) للحلقة تشد المستمع، كل واحدة في سطر منفصل ومرقمة.';
  if (what === 'social') return base + 'اكتب منشور سوشيال ميديا للحلقة (فيسبوك وانستجرام) بالعامية المصرية الراقية، مع 4 إلى 6 هاشتاجات في النهاية.';
  if (what === 'soundbites') return base + 'اقترح 6 جمل لافتة (ساوند بايت) يمكن استخراجها من هذا الحوار لتُستخدم في الإعلان عن الحلقة أو المقاطع القصيرة، كل جملة في سطر مرقم.';
  if (what === 'runsheet') return base + `اكتب جدول سير الحلقة (رن شيت) لحلقة مدتها ${b.minutes || 30} دقيقة بالتوقيت: كل سطر بالشكل: 00:00 | العنصر | المدة بالدقائق | ملاحظة للمخرج. يشمل: افتتاحية وتتر، المقدمة، محاور الحوار، الفواصل، الخاتمة. اجعل مجموع المدد يساوي مدة الحلقة تقريبا.`;
  if (what === 'intro') return base + 'اكتب مقدمة جذابة للضيف في حدود 100 إلى 140 كلمة، تنتهي بدخول الضيف.';
  if (what === 'questions') return base + `اكتب ${b.count || 8} أسئلة حوار مرتبة من التعارف إلى عمق الموضوع إلى سؤال ختامي. ${b.previous ? 'هذه أسئلة سابقة لم تعجب المذيع، اكتب أسئلة مختلفة تماما في الصياغة والزاوية:\n' + b.previous + '\n' : ''}اكتب كل سؤال في سطر مرقم.`;
  if (what === 'closing') return base + 'اكتب خاتمة قصيرة (50 إلى 80 كلمة) تشكر الضيف وتلخص الفكرة وتودع المستمعين.';
}

function newsPrompt(items, o) {
  const list = items.map((i, n) => `${n + 1}) [${i.source}] ${i.title} - ${i.summary}`).join('\n');
  return `أنت محرر نشرات في الإذاعة المصرية. اكتب نشرة أخبار إذاعية جاهزة للقراءة على الهواء بصياغة نشرة الأخبار في الإذاعة المصرية: فصحى مبسطة، جمل خبرية قصيرة، تبدأ بتحية وافتتاحية (مثل: هنا القاهرة، أهلا بكم في نشرة الأخبار)، ثم موجز العناوين، ثم التفاصيل مرتبة: أخبار محلية، ثم عربية، ثم دولية${o.sport ? '، ثم الرياضة إن وجدت' : ''}. استخدم عبارات مثل: وفي الشأن المحلي، وعلى الصعيد العربي، وعلى الصعيد الدولي، وفي سياق متصل. اختم بخاتمة النشرة المعتادة. 
الطول المستهدف: حوالي ${o.minutes || 3} دقائق قراءة (${Math.max((o.minutes || 3) * 130, Math.min(15, +o.count || 8) * 45)} كلمة تقريبا). لا تختلق أي خبر أو رقم غير موجود في الأخبار أدناه، ولا تذكر نص هذه التعليمات، ولا تستخدم رموز تنسيق. اذكر المصدر حين يلزم (مثل: بحسب).
${o.notes ? 'ملاحظات المحرر: ' + o.notes + '\n' : ''}
الأخبار المجمعة الآن:
${list}`.replace('الطول المستهدف:', `عدد الأخبار في النشرة: ${Math.min(15, Math.max(3, +o.count || 8))} خبرا مختلفا بالضبط (من أهم الأخبار المتنوعة محليا وعربيا وعالميا إن توفرت)، وكل خبر في فقرة قصيرة منفصلة. الطول المستهدف:`);
}

const send = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); };
const body = req => req.body && typeof req.body === 'object' ? Promise.resolve(req.body) : new Promise(r => { let d = ''; req.on('data', c => d += c); req.on('end', () => { try { r(JSON.parse(d || '{}')); } catch { r({}); } }); });

const HITS = new Map(); let DAY = { d: '', n: 0 };
function limited(req) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'x').split(',')[0].trim();
  const now = Date.now(); const day = new Date().toISOString().slice(0, 10);
  if (DAY.d !== day) DAY = { d: day, n: 0 };
  if (++DAY.n > 600) return 'تم الوصول للحد اليومي للاستخدام التجريبي، جرب بكرة';
  const a = (HITS.get(ip) || []).filter(t => now - t < 3600000); a.push(now); HITS.set(ip, a);
  if (HITS.size > 500) HITS.clear();
  return a.length > 40 ? 'عدد الطلبات كتير في الساعة دي، استنى شوية' : '';
}
export default async function handler(req, res) {
  try {
    const url = new URL(req.url, 'http://x');
    if (url.pathname.startsWith('/api/')) {
      if (ACCESS && req.headers['x-access-code'] !== ACCESS) return send(res, 401, { error: 'كود الدخول غير صحيح' });
      if (url.pathname === '/api/health') return send(res, 200, { ok: true, llm: !!KEY });
      if (url.pathname === '/api/desk') {
        try { const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'x').split(',')[0].trim(); const r = await deskApi(req, await body(req), ip); return send(res, 200, r); }
        catch (e) { const o = errOut(e); return send(res, o.code, o.body); }
      }
      const b0 = await body(req);
      if (url.pathname === '/api/news' && (b0.mode === 'cards' || b0.mode === 'compose')) {
        const su = await sessionUser(req).catch(() => null); if (!su) return send(res, 401, { error: 'سجّل الدخول أولا' });
        const k = su.username, hr = Math.floor(Date.now() / 3600000); const m = (globalThis.__UH ||= new Map()); const kk = k + hr; m.set(kk, (m.get(kk) || 0) + 1); if (m.size > 300) m.clear();
        if (m.get(kk) > 120) return send(res, 429, { error: 'عدد الطلبات كتير في الساعة دي' });
      } else { const lim = limited(req); if (lim) return send(res, 429, { error: lim }); }
      const b = b0;
      if (url.pathname === '/api/segment') {
        if (!b.guest) return send(res, 400, { error: 'اكتب اسم الضيف' });
        if (b.part === 'goals') return send(res, 200, { goals: (await gemini(segmentPrompt({ ...b, goal: '' }, 'goals'))).trim() });
        if (!b.goal) return send(res, 400, { error: 'اكتب هدف الحوار أو اضغط اقترح أهداف' });
        if (b.part === 'rundown') {
          const mins = b.minutes || 30;
          const head = segmentPrompt({ ...b }, 'intro').split('اكتب مقدمة')[0];
          const p1 = head + `أنت منتج برامج إذاعية محترف. ابنِ هيكل رن شيت لحلقة مدتها ${mins} دقيقة (${b.kind === 'talk' ? 'برنامج حواري، بدون فقرات ربط' : 'فترة مفتوحة مع فقرات ربط قصيرة بين المحاور'}). أعد JSON فقط: {"segments":[{"type":"","title":"","min":0,"cue":"","mp":""}]}. type واحد من: title, intro, qa, links, break, closing. مجموع min يساوي ${mins} بالضبط. cue ملاحظة مخرج قصيرة بالعربية عن الموسيقى. mp وصف إنجليزي قصير للموسيقى. من 5 إلى 9 عناصر. العناوين قصيرة.`;
          const p2 = head + `اكتب بالعربية، كل عنوان على سطر يبدأ بالاسم ثم نقطتين: bio: نبذة عن الضيف 60 كلمة دون اختلاق. promo: ثلاث برومو قصيرة مرقمة. social: منشور سوشيال مع هاشتاجات. soundbites: ست جمل لافتة مرقمة. لا ماركداون.`;
          const [raw, extra] = await Promise.all([gemini(p1, 0.7, true), gemini(p2, 0.8).catch(() => '')]);
          let o; try { o = JSON.parse(raw.replace(/^```json|```$/g, '').trim()); } catch { throw new Error('رد غير مفهوم من الذكاء الاصطناعي، حاول مرة أخرى'); }
          if (Array.isArray(o)) o = { segments: o }; else if (!Array.isArray(o.segments)) o = { segments: Object.values(o).find(Array.isArray) || [] };
          if (!o.segments.length) throw new Error('لم يصل رن شيت، حاول مرة أخرى ' + raw.slice(0, 150));
          const segs = o.segments.map(x => ({ type: String(x.type || 'qa'), title: String(x.title || ''), min: Number(x.min) || 1, script: '', cue: String(x.cue || ''), mp: String(x.mp || '') }));
          const qaN = Math.max(1, segs.filter(x => x.type === 'qa').length), per = Math.max(1, Math.round((b.count || 8) / qaN));
          await Promise.all(segs.map(async sg => {
            if (sg.type === 'break' || sg.type === 'title') return;
            const q = sg.type === 'qa' ? `اكتب ${per} أسئلة حوار لهذا المحور، كل سؤال في سطر مرقم، مبنية على هدف الحوار.` : 'اكتب النص الذي يقرؤه المذيع بصياغة مسموعة قصيرة.';
            sg.script = (await gemini(head + `العنصر: ${sg.type} - ${sg.title} - ${sg.min} دقيقة. ${q}`, 0.8).catch(() => '')).trim();
          }));
          const out = { segments: segs, bio: '', promo: '', social: '', soundbites: '' };
          const keys = ['bio', 'promo', 'social', 'soundbites'];
          keys.forEach((k, i) => { const m = extra.match(new RegExp(k + '\\s*[:：]([\\s\\S]*?)(?=\\n\\s*(?:' + keys.filter(x => x !== k).join('|') + ')\\s*[:：]|$)')); if (m) out[k] = m[1].trim(); });
          return send(res, 200, out);
        }
        if (b.part === 'segscript') {
          const sg = b.segment || {};
          const p = segmentPrompt({ ...b }, 'intro').split('اكتب مقدمة')[0] + `اكتب نص هذا العنصر من الرن شيت: النوع: ${sg.type}، العنوان: ${sg.title}، المدة: ${sg.min} دقيقة. ${sg.type === 'qa' ? 'اكتب أسئلة الحوار لهذا المحور، كل سؤال في سطر مرقم، مبنية على هدف الحوار.' : 'اكتب النص الذي يقرؤه المذيع بصياغة مسموعة.'} ${sg.script ? 'النص الحالي لم يعجب المذيع، اكتب نسخة مختلفة:\n' + sg.script : ''}`;
          return send(res, 200, { script: (await gemini(p, 0.9)).trim() });
        }
        if (b.part === 'package') {
          const kindTxt = b.kind === 'talk' ? 'برنامج حواري' : 'فترة مفتوحة';
          const p = segmentPrompt(b, 'intro').split('اكتب مقدمة')[0] + `اكتب حزمة تحضير كاملة للحلقة (${kindTxt}) وأعدها JSON فقط بالمفاتيح التالية، وكل قيمة نص عربي: intro (مقدمة 100 إلى 140 كلمة)، questions (${b.count || 8} أسئلة مرقمة كل سؤال في سطر، مبنية على هدف الحوار)، ${b.kind === 'talk' ? '' : 'links (4 فقرات ربط قصيرة 25 إلى 45 كلمة، كل واحدة بعنوان فقرة ربط ورقمها)، '}closing (خاتمة 50 إلى 80 كلمة)، bio (نبذة عن الضيف 60 إلى 90 كلمة دون اختلاق معلومات)، promo (3 برومو قصيرة مرقمة)، social (منشور سوشيال ميديا مع هاشتاجات)، soundbites (6 جمل لافتة مرقمة)، music (خطة موسيقى تصويرية: كل سطر: العنصر | المزاج | الآلات | BPM | توقيت الدخول والخروج | برومبت إنجليزي قصير لتوليد الموسيقى، وسطر أخير بخمس كلمات بحث إنجليزية للمكتبات المجانية)، runsheet (جدول سير الحلقة لمدة ${b.minutes || 30} دقيقة، كل سطر: 00:00 | العنصر | المدة بالدقائق | ملاحظة). لا تستخدم ماركداون.`;
          const raw = await gemini(p, 0.8, true);
          let o; try { o = JSON.parse(raw.replace(/^```json|```$/g, '').trim()); } catch { throw new Error('رد غير مفهوم من الذكاء الاصطناعي، حاول مرة أخرى'); }
          const out2 = {}; for (const k of Object.keys(o)) out2[k] = Array.isArray(o[k]) ? o[k].join('\n') : String(o[k]);
          return send(res, 200, out2);
        }
        const all3 = b.kind === 'talk' ? ['intro', 'questions', 'closing'] : ['intro', 'questions', 'links', 'closing'];
        const what = ['intro', 'questions', 'links', 'closing', 'bio', 'promo', 'social', 'soundbites', 'runsheet', 'music'].includes(b.part) ? [b.part] : all3;
        const out = {};
        await Promise.all(what.map(async w => { out[w] = (await gemini(segmentPrompt(b, w))).trim(); }));
        return send(res, 200, out);
      }
      if (url.pathname === '/api/audio') {
        if (b.part === 'transcribe') {
          if (!b.audio || String(b.audio).length > 4300000) return send(res, 413, { error: 'المقطع كبير، جرب ملف أقصر' });
          const t = await gemini('فرّغ هذا المقطع الصوتي إلى نص مكتوب بلغة الكلام نفسها كما قيل بدقة، بدون أي شرح أو إضافة وبدون ذكر أنك نموذج. استخدم علامات الترقيم. لو لا يوجد كلام مفهوم اكتب فقط: [لا يوجد كلام]', 0.1, false, { mime: b.mime || 'audio/wav', data: b.audio });
          return send(res, 200, { text: t.trim() });
        }
        if (b.part === 'analyze') {
          const text = String(b.text || '').slice(0, 60000); if (text.length < 20) throw new Error('النص قصير جدا للتحليل');
          const p = `أمامك تفريغ نصي لمقطع صوتي. حلله بالعربية المبسطة وأعد JSON فقط بهذا الشكل: {"summary":"ملخص في 4 إلى 6 جمل","topics":["موضوع"],"news":[{"headline":"عنوان خبري قصير","detail":"جملة أو جملتان من التفريغ فقط","importance":"عالية|متوسطة"}]}. استخرج أهم الأخبار والمعلومات الواردة في المقطع مرتبة من الأهم (حتى 10)، ولا تختلق أي معلومة غير موجودة في التفريغ. لو لا توجد أخبار اترك news فارغة.\n\nالتفريغ:\n${text}`;
          const raw = await gemini(p, 0.3, true);
          let o; try { o = JSON.parse(raw.replace(/^```json|```$/g, '').trim()); } catch { throw new Error('رد غير مفهوم، حاول مرة أخرى'); }
          return send(res, 200, { summary: String(o.summary || ''), topics: Array.isArray(o.topics) ? o.topics.map(String) : [], news: Array.isArray(o.news) ? o.news.map(n => ({ headline: String(n.headline || ''), detail: String(n.detail || ''), importance: String(n.importance || '') })) : [] });
        }
        return send(res, 400, { error: 'طلب غير صحيح' });
      }
      if (url.pathname === '/api/ideas') {
        const t = b.topic ? `المجال أو الموضوع: ${b.topic}\n` : '';
        const p = b.previous ? `هذه اقتراحات سابقة لم تعجب المذيع، اقترح غيرها تماما:\n${b.previous}\n` : '';
        const q = b.what === 'names'
          ? `اقترح 10 أسماء وعناوين جذابة لبرنامج إذاعي${b.topic ? ' عن ' + b.topic : ''}، قصيرة وسهلة النطق ومناسبة للمستمع المصري، وبجانب كل اسم شعار قصير (سلوجان) في نفس السطر. سطر لكل اسم، مرقمة.`
          : `اقترح 8 أفكار لبرامج حوارية إذاعية جديدة ومناسبة للمستمع المصري، لكل فكرة: عنوان، فكرة في جملتين، ونوع الضيوف المناسبين. سطر أو سطرين لكل فكرة، مرقمة.`;
        return send(res, 200, { ideas: (await gemini(`أنت مستشار برامج في الإذاعة المصرية. اكتب بالعربية بلا تنسيق ماركداون.\n${t}${b.notes ? 'ملاحظات: ' + b.notes + '\n' : ''}${p}${q}`, 0.95)).trim() });
      }
      if (url.pathname === '/api/music') {
        const a = b.answers || {};
        const q = `أنت مشرف موسيقى تصويرية لبرامج الراديو والتلفزيون. المذيع جاوب على أسئلة تحديد الموسيقى المطلوبة:
الغرض: ${a.purpose || ''}
المزاج: ${a.mood || ''}
الآلات: ${a.instruments || ''}
الإيقاع: ${a.tempo || ''}
المدة: ${a.length || ''}
بصوت غناء؟ ${a.vocals || 'لا، موسيقى فقط'}
تفاصيل إضافية: ${a.extra || ''}
${b.step === 'refine' ? 'سؤال المتابعة للمذيع كان: ' + (b.question || '') + ' وإجابته: ' + (b.reply || '') + '\n' : ''}
أعد JSON فقط بالمفاتيح: prompt (برومبت إنجليزي واحد واضح ومفصل يصلح للصقه في أي أداة توليد موسيقى، يذكر المزاج والآلات والإيقاع والبنية والمدة وأن الموسيقى بدون غناء ما لم يطلب غيره)، arabic (شرح بالعربية في سطرين لما سيسمعه)، question (سؤال متابعة واحد قصير بالعربية يساعد المذيع يحسن الوصف أكثر، أو نص فارغ لو الوصف مكتمل)، tips (نصيحتان بالعربية لاستخدام الموسيقى كخلفية دون تغطية صوت المذيع)، search (5 كلمات بحث إنجليزية للمكتبات المجانية).`;
        const raw = await gemini(q, 0.7, true);
        let o; try { o = JSON.parse(raw.replace(/^```json|```$/g, '').trim()); } catch { throw new Error('رد غير مفهوم، حاول مرة أخرى'); }
        for (const k of Object.keys(o)) if (Array.isArray(o[k])) o[k] = o[k].join('\n');
        return send(res, 200, o);
      }
      if (url.pathname === '/api/news' && b.mode === 'cards') {
        const names = Array.isArray(b.sources) ? b.sources : null;
        const sel = (await sourcesOn()).filter(f => !names || names.includes(f.name));
        const all = (await Promise.all(sel.map(readFeed))).flat();
        if (!all.length) return send(res, 502, { error: 'تعذر جلب الأخبار الآن. يمكنك إدخال مصدر يدويا' });
        const cards = all.map(i => { const t = Date.parse(i.date); return { source: i.source, region: i.region, title: i.title, summary: i.summary, link: /^https?:\/\//i.test(i.link) ? i.link : '', iso: isNaN(t) ? '' : new Date(t).toISOString() }; });
        const f = filterNews(cards);
        const failN = sel.length - new Set(all.map(i => i.source)).size;
        if (f.thin) return send(res, 200, { cards: f.keep, thin: f.keep.length, dropped: f.dropped, fetchedAt: new Date().toISOString(), failed: failN, msg: 'المصادر رجعت ' + cards.length + ' مادة، اتشال منها ' + f.dropped + ' بفلتر المشاهير والترفيه، فاضل ' + f.keep.length + ' خبر بس. جرّب جلب تاني بعد شوية، أو أضف مصدر من صفحة الإدارة.' });
        return send(res, 200, { cards: f.keep, dropped: f.dropped, fetchedAt: new Date().toISOString(), failed: failN });
      }
      if (url.pathname === '/api/news' && b.mode === 'bulletin') {
        globalThis.__PLOG = [];
        const STYLE = "الفترة الإخبارية الأولي\nالأحد ٦ ديسمبر\nإعداد طارق سرور\n\nالرئيس السيسي ورئيس وزراء أيرلندا يبحثان تعزيز العلاقات الثنائية وتطورات الأوضاع في غزة\n\nالتعليم العالي تتيح دليلًا استرشاديًا بالجامعات والمراكز البحثية الدولية لدعم المتقدمين لبرنامج علماء المستقبل 2026/2027\n\nوزير الأوقاف: المسابقة العالمية تجسد امتداد مسيرة مصر التاريخية في خدمة القرآن الكريم\n\n218 فرصة عمل للمصريين في قبرص برواتب تصل إلى 2200 يورو شهريًا\n\n\"التضامن الاجتماعي\" تعلن فتح باب التقديم لمبادرة الأم المثالية لعام 2027 بدءًا من غدٍ الأحد 6 ديسمبر وحتى الخميس 24 ديسمبر الجاري\n\nاستمرار الحملة القومية لتحصين الماشية ضد الحمى القلاعية وحمى الوادي المتصدع بالوادي الجديد\n\nحملات نظافة وإزالة تعديات وأسواق مخفضة.. حصاد جهود 5 مراكز بالوادي الجديد\n\nرفع كفاءة المرافق وتحسين الطرق وتوفير السلع الغذائية.. ومتابعة ميدانية مستمرة ولقاءات مباشرة لبحث مطالب المواطنين\n\nمركز الخارجة.. منافذ للسلع المخفضة وتطوير المرافق بالقرى\n\nمركز الداخلة.. أسواق اليوم الواحد وحملات لرفع الإشغالات وتحسين الطرق\n\nمركز الفرافرة.. صيانة محطات المياه وإزالة تعديات وتكثيف الرقابة\n\nمركز بلاط.. صيانة شبكات المياه واستكمال مشروعات الصرف الصحي\n\nمركز باريس.. متابعة محطات المياه وتقنين أوضاع اليد وتحسين الخدمات\n\n#تلقى الرئيس عبد الفتاح السيسي اتصالًا هاتفيًا من مايكل مارتن، رئيس وزراء أيرلندا، تناول تطورات العلاقات الثنائية بين البلدين وسبل تعزيز التعاون في المجالات التجارية والاستثمارية والصحية والتعليمية والاتصالات وتكنولوجيا المعلومات.\nوصرح السفير محمد الشناوي، المتحدث الرسمي باسم رئاسة الجمهورية، بأن الاتصال تناول كذلك فرص التعاون في مجال استقدام العمالة المصرية المدربة إلى أيرلندا، إلى جانب تعزيز التنسيق السياسي والتشاور بشأن القضايا الإقليمية والدولية.\nوأضاف المتحدث الرسمي أن المباحثات تطرقت إلى تطورات القضية الفلسطينية، حيث أكد الرئيس السيسي أهمية الالتزام باتفاق وقف الحرب في قطاع غزة، وضمان دخول المساعدات الإنسانية دون عوائق، والبدء في برامج التعافي المبكر وإعادة الإعمار.\n\n#أتاحت وزارة التعليم العالي والبحث العلمي دليلًا استرشاديًا بالجامعات والمراكز البحثية المرموقة دوليًا، لمساعدة المتقدمين لبرنامج «علماء المستقبل» للعام 2026/2027، في اختيار المؤسسات الأكاديمية والبحثية المناسبة لتخصصاتهم وخططهم البحثية.\nوأوضح الدكتور عبد العزيز قنصوة، وزير التعليم العالي والبحث العلمي، أن الدليل يتضمن أبرز الجامعات والمؤسسات البحثية الدولية، ومجالات تميزها العلمي والتكنولوجي، إلى جانب فرص التعاون الأكاديمي وتيسير التواصل مع المشرفين والجهات البحثية بالخارج.\nويشمل الدليل تخصصات الذكاء الاصطناعي، وعلوم البيانات، والأمن السيبراني، والطاقة المتجددة، والطب، والتكنولوجيا الحيوية والزراعة الذكية.\nوأكدت الوزارة أن الدليل استرشادي وغير حصري، ولا يمثل شرطًا للتقدم أو قيدًا على اختيار الجامعة أو المؤسسة البحثية، مع خضوع جميع الجهات لمعايير التقييم ذاتها.\n\n#افتتح الدكتور أسامة الأزهري - وزير الأوقاف، أمس السبت فعاليات المسابقة العالمية الثالثة والثلاثين للقرآن الكريم، بمسجد مصر الكبير، برعاية كريمة من فخامة الرئيس عبد الفتاح السيسي - رئيس الجمهورية، وبإنابة كريمة عن دولة المهندس الدكتور مصطفى مدبولي - رئيس مجلس الوزراء، وبمشاركة متسابقين يمثلون 61 دولة، في إطار الدور الريادي لمصر في خدمة القرآن الكريم ورعاية حفظته وأهله.\nوأوضح أن إطلاق اسم القارئ الكبير الشيخ عبد الفتاح الشعشاعي على هذه الدورة يأتي تقديرًا لمسيرته القرآنية العظيمة، ووفاءً لعطائه في خدمة كتاب الله، وتكريمًا لأسرته وقريته ومحبي مدرسته القرآنية، مشيرًا إلى أن المسابقة تمثل مناسبة متجددة لإبراز عراقة المدرسة المصرية في التلاوة والإقراء، وتعريف الأجيال الجديدة بأعلامها ورموزها.\n\n#تنفيذًا لرؤية الدولة المصرية بفتح أسواق عمل خارجية جديدة أمام الكوادر المصرية الماهرة، من خلال قنوات رسمية ومنظمة تحفظ حقوقها، أعلن وزير العمل حسن رداد عن توفير 218 فرصة عمل جديدة للمصريين في جمهورية قبرص، بقطاعي السياحة والفنادق والتشييد والبناء، لدى عدد من الشركات والمؤسسات القبرصية، برواتب شهرية تصل إلى 2200 يورو، ومزايا متنوعة تشمل الإقامة والوجبات اليومية والسكن وتذاكر السفر والتأمين الصحي.\nوأوضحت وزارة العمل أن التقديم على الفرص الـ218 متاح من خلال رابط إلكتروني، خصصته الوزارة لاستقبال طلبات الراغبين في الالتحاق بالوظائف المعلنة، وفحصها وترشيح الكوادر المناسبة وفقًا لمتطلبات الشركات واشتراطات كل مهنة وذلك على مدار اليوم السبت وغدًا الأحد\n\n#أعلنت الدكتورة مايا مرسي، وزيرة التضامن الاجتماعي، فتح باب التقديم لمسابقة الأم المثالية لعام 2027، اعتبارًا من اليوم الأحد 6 ديسمبر، وحتى 24 ديسمبر الجاري، من خلال مديريات التضامن الاجتماعي بجميع المحافظات.\nوتشمل المسابقة تكريم 46 أمًّا من الأمهات المثاليات والبديلات وأمهات ذوي الإعاقة، إلى جانب أمهات شهداء القوات المسلحة والشرطة.\nوأكدت الوزيرة أن الاختيار يعتمد على قصص العطاء والتضحية والتميز في تربية الأبناء ورعايتهم، وفقًا للشروط والمعايير المعلنة، داعية الراغبات في التقدم إلى التوجه لمديريات التضامن الاجتماعي خلال فترة التقديم.\n\n#تواصل مديرية الطب البيطري أعمال الحملة القومية الثالثة لعام 2026 لتحصين الماشية ضد مرضي الحمى القلاعية وحمى الوادي المتصدع، وذلك في إطار جهود الدولة للحفاظ على الثروة الحيوانية والحد من انتشار الأمراض الوبائية.\nوقال الدكتور عصام محمد كومي، مدير مديرية الطب البيطري بالوادي الجديد، إن فرق التحصين تواصل عملها بمختلف المناطق، حيث شهدت إدارة الفرافرة البيطرية استمرار أعمال التحصين.\nوأكد ضرورة تعاون المربين مع لجان التحصين، واستقبال الفرق البيطرية وتقديم الحيوانات للتحصين، مشيرًا إلى أهمية التحصينات الدورية في رفع المناعة الوقائية للماشية، والحد من الخسائر الاقتصادية، وحماية الثروة الحيوانية ودعم الأمن الغذائي.\n\n#واصلت الوحدات المحلية بمراكز محافظة الوادي الجديد جهودها الميدانية والخدمية في مختلف القطاعات، لتنفيذ أعمال تحسين مستوى الخدمات المقدمة للمواطنين، ورفع كفاءة المرافق والبنية الأساسية، وتوفير السلع الغذائية بأسعار مناسبة، إلى جانب تكثيف حملات النظافة والتجميل والتصدي للتعديات على أراضي أملاك الدولة.\n\n#تواصل الوحدة المحلية لمركز الخارجة طرح الخضروات والفاكهة بأسعار مخفضة من خلال منافذها، مع تجهيز الصوب الزراعية بقرى المنيرة تمهيدًا لزراعتها وطرح إنتاجها بأسعار مناسبة، دعمًا للأمن الغذائي وتخفيفًا للأعباء عن المواطنين.\nوفي قطاع المرافق، بدأت أعمال إنشاء محطة انتظار للمواطنين بقرى الجزائر، إلى جانب إصلاح عطل ببئر مياه بقرى بشاير الخير لضمان انتظام إمدادات مياه الشرب، كما استمرت أعمال رفع المخلفات بمختلف الشوارع والأحياء.\nوفي ملف التنظيم، جرى إزالة حالة تعدٍ بالبناء دون ترخيص على أراضي أملاك الدولة بقرية المنيرة، ومواصلة أعمال لجان تحصيل مستحقات الدولة من المحال التجارية، فضلًا عن متابعة ملفات التقنين وتسريع معدلات الإنجاز بالقرى.\nوشملت المتابعة المرور على الوحدة الصحية بقرية المنيرة للتحقق من انتظام العمل وتواجد الأطقم الطبية، إلى جانب استمرار اللقاءات المباشرة مع المواطنين والاستماع إلى مطالبهم وشكاواهم والعمل على حلها.\n\n#وفي مركز الداخلة، استمرت جهود توفير السلع الغذائية من الخضروات والدواجن والأسماك بمنفذ الوحدة المحلية بميدان حي الجناين بمدينة موط ومنافذ الوحدات القروية، إلى جانب تنظيم سوق اليوم الواحد بمدينة موط وقرية أسمنت لتوفير السلع بأسعار مناسبة.\nوفي قطاع المرافق، تواصلت أعمال تسوية الطرق الداخلية بالمدينة والقرى التابعة، بالتوازي مع تكثيف حملات النظافة وتهذيب الأشجار لتحسين الرؤية المرورية وتأمين الطرق.\nكما واصلت الوحدة المحلية التصدي للتعديات على أراضي أملاك الدولة واتخاذ الإجراءات القانونية حيال المخالفات، مع دعم الأنشطة المجتمعية والخدمية ومتابعة جهود تطوير الخدمات بالقرى.\n\n#شهد مركز الفرافرة استمرار تشغيل السوق الحضاري بمدينة الفرافرة وتنظيم سوق اليوم الواحد أسبوعيًا، مع توفير المنتجات الغذائية بالتعاون مع المصرية ماركت بمجمعات خدمات المواطنين بالقرى التابعة للمركز.\nوفي قطاع مياه الشرب والصرف الصحي، نُفذت أعمال الغسيل الدوري لخزانات محطات المياه وصيانة الشبكات بالمدينة والقرى، مع متابعة انتظام تشغيل محطات المياه والرفع والاستعانة بالمولدات الاحتياطية لضمان استمرارية الخدمة.\n\n#وفي مركز بلاط، انتظم تشغيل السوق الحضاري بالمدينة والقرى، مع توفير السلع الغذائية والخضروات، فيما تواصلت أعمال الغسيل الدوري لخزانات محطات المياه وصيانة الآبار والشبكات الرئيسية وإصلاح خطوط مياه الشرب بعدد من القرى.\n\n#هذا فيما تواصل الوحدة المحلية لمركز باريس، جهودها توفير الخضروات والأسماك الطازجة بمنفذ الوحدة المحلية بمدينة باريس والقرى التابعة، مع متابعة انتظام تشغيل محطة مياه الشرب بقرى المكس القبلي للتحقق من كفاءة التشغيل واستمرارية الخدمة.";
        const raw = (Array.isArray(b.cards) ? b.cards : []).slice(0, 12).map((c, n) => ({ n: n + 1, source: String(c.source || '').slice(0, 80), title: String(c.title || '').slice(0, 300), summary: String(c.summary || '').slice(0, 600), link: /^https?:\/\//i.test(String(c.link || '')) ? String(c.link).slice(0, 600) : '' }));
        const kept = raw.filter(newsOk);
        if (!kept.length) return send(res, 400, { error: 'الأخبار المختارة كلها اتشالت بفلتر المشاهير والترفيه. اختر أخبارا خبرية (سياسة، اقتصاد، أمن، صحة عامة، طقس، رياضة)' });
        // خبر واحد = واقعة واحدة: نشيل التكرار بين المصادر قبل العناوين
        const wnorm = t => String(t || '').replace(/[^\u0621-\u064A0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
        const STOPW = /^(في|من|على|عن|إلى|الى|مع|بعد|قبل|خلال|حول|أن|إن|الذي|التي|هذا|هذه|كما|قد|ما|لا|ثم|بين|عند|لدى|ضد|حتى|كل|بعض|أمام|هو|هي|هم|كان|كانت|يكون|تكون|قال|أعلن|أكد|أوضح|أشار|بحث|استعرض|شهد|تشهد|بشأن|خلال|ضد|دون)$/;
        const toks = t => new Set(wnorm(t).split(' ').filter(w => w.length >= 4 && !STOPW.test(w)));
        const jac = (a, b2) => { let inter = 0; a.forEach(w => { if (b2.has(w)) inter++; }); const u = a.size + b2.size - inter; return u ? inter / u : 0; };
        const dedupe = list => {
          const scored = list.map(c => ({ c, t: toks(c.title + ' ' + c.summary) })).sort((x, y) => (y.c.summary || '').length - (x.c.summary || '').length);
          const out = [];
          for (const sc of scored) {
            const dup = out.find(o => jac(sc.t, o.t) >= 0.4 || jac(toks(sc.c.title), toks(o.c.title)) >= 0.5);
            if (!dup) out.push(sc); else if ((sc.c.summary || '').length > (dup.c.summary || '').length) { dup.c = sc.c; dup.t = sc.t; }
          }
          return out.map(x => x.c).sort((a, b2) => a.n - b2.n);
        };
        const NAVW = ['الرئيسية', 'أخبار', 'آخر الأخبار', 'الأكثر قراءة', 'اخترنا لكم', 'تقارير خاصة', 'شرق أوسط', 'عالم', 'رياضة', 'اقتصاد', 'فن', 'ثقافة', 'المزيد', 'توك شو', 'ملفات', 'فيديو', 'إنفوجرافيك'];
        const cleanNav = t => {
          let x = String(t || '').replace(/\s+/g, ' ').trim();
          for (let k = 0; k < 12; k++) {
            const w = x.split(' ')[0];
            if (w && NAVW.includes(w) && x.split(' ').length > 1) x = x.slice(w.length).trim(); else break;
          }
          return x;
        };
        kept.forEach(c => { c.title = cleanNav(c.title || ''); c.summary = cleanNav(c.summary || ''); });
        const deduped = dedupe(kept);
        const bodyOf = async c => {
          if (!c.link) return { body: '', why: 'no-link' };
          try {
            const r = await fetch(c.link, { redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36', accept: 'text/html,application/xhtml+xml', 'accept-language': 'ar,en;q=0.8' }, signal: AbortSignal.timeout(4500) });
            if (!r.ok) return { body: '', why: 'http-' + r.status };
            const ct = String(r.headers.get('content-type') || '');
            if (ct && !/html|xml/.test(ct)) return { body: '', why: 'type-' + ct.split(';')[0] };
            const html = await r.text();
            const h = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<nav[\s\S]*?<\/nav>/gi, ' ').replace(/<header[\s\S]*?<\/header>/gi, ' ').replace(/<footer[\s\S]*?<\/footer>/gi, ' ');
            let ps = [...h.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)].map(m => decode(m[1])).map(t => cleanNav(t)).filter(t => t.length > 60 && /[\u0600-\u06FF]/.test(t));
            if (ps.join(' ').length < 200) { const art = h.match(/<article[\s\S]*?<\/article>/i); if (art) ps = [cleanNav(decode(art[0]))]; }
            const body = ps.join(' ').replace(/\s+/g, ' ').trim();
            if (body.length <= 120) return { body: '', why: 'short-' + body.length };
            return { body: body.slice(0, 3000), why: 'ok' };
          } catch (e) { return { body: '', why: /abort|timeout/i.test(String(e && e.name)) ? 'timeout' : 'fetch-fail' }; }
        };
        await Promise.all(deduped.map(async c => { const r = await bodyOf(c); c.body = r.body; c.why = r.why; }));
        const bl = deduped.filter(c => c.why !== 'ok').map(c => 'نص المقال ما اتجابش (' + c.why + '): ' + (c.source || '') + ' — ' + String(c.title || '').slice(0, 40));
        if (bl.length) { const P = (globalThis.__PLOG ||= []); P.unshift(...bl); }
        const rich = deduped.filter(c => (c.body && c.body.length > 400) || (c.summary || '').length > 260);
        const all = b.stage === 'expand' ? deduped : (rich.length >= 5 ? rich : deduped);
        if (b.stage !== 'expand' && all.length < 5) return send(res, 400, { error: 'الأخبار اللي عدّت الفلتر ' + all.length + ' بس، والنشرة بتحتاج ٥ أخبار على الأقل. أضف أخبارا من البطاقات أو جرّب جلب جديد.' });
        const who = String(b.name || '').slice(0, 60).trim() || 'مكتب الأخبار';
        const gov = String(b.gov || '').slice(0, 40).trim() || 'الوادي الجديد';
        const kind = ['general', 'local', 'national', 'world', 'governorates'].includes(b.type) ? b.type : 'general';
        const PREF = ['openai', 'gemini', 'openrouter'].includes(b.model) ? b.model : 'auto';
        const wMode = ['none', 'inline', 'separate'].includes(b.weather) ? b.weather : 'inline';
        const sMode = ['none', 'inline', 'separate'].includes(b.sports) ? b.sports : 'inline';
        const kindTxt = { general: 'نشرة أخبار عامة تشمل المحافظات', local: 'نشرة أخبار محلية عن محافظة ' + gov, national: 'نشرة أخبار قومية داخلية بدون المحافظات', world: 'نشرة أخبار عالمية', governorates: 'نشرة أخبار المحافظات' }[kind];
        const dateLine = new Date().toLocaleDateString('ar-EG', { timeZone: 'Africa/Cairo', weekday: 'long', day: 'numeric', month: 'long' }).replace('،', '').trim();
        const hh = +(new Date().toLocaleString('en-GB', { timeZone: 'Africa/Cairo', hour: 'numeric', hour12: false }).split(',')[1] || '0');
        const HOUR_AR = ['الثانية عشرة', 'الواحدة', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة', 'السابعة', 'الثامنة', 'التاسعة', 'العاشرة', 'الحادية عشرة'];
        const hourWord = HOUR_AR[hh % 12];
        const reader = String(b.reader || '').slice(0, 60).trim() || who;
        const writer = String(b.writer || '').slice(0, 60).trim() || who;
        const openMain = '.. ' + hourWord + ' في إذاعة جمهورية مصر العربية من القاهرة. سيداتي وسادتي نحييكم، وإليكم فترتنا الإخبارية بها نشرة الأخبار. هذه أولًا نشرتنا الإخبارية يقرأها ' + reader + '.';
        const closeFor = t => 'قدمنا لكم ' + t + ' الساعة ' + hourWord + '، قرأها عليكم ' + reader + ' وكتبها ' + writer + '.';
        const closeMain = closeFor('نشرة أخبار');
        const WK = ['طقس', 'أمطار', 'الأرصاد', 'حرارة', 'رياح', 'شبورة', 'موجة حارة', 'موجة باردة', 'سيول', 'الصقيع'];
        const SK = ['الأهلي', 'الزمالك', 'مباراة', 'الدوري', 'منتخب', 'كرة القدم', 'رياضة', 'لاعب', 'بطولة', 'أولمبياد', 'ميدالية', 'بيراميدز'];
        const isW = c => WK.some(k => (c.title + ' ' + c.summary).includes(k));
        const isS = c => SK.some(k => (c.title + ' ' + c.summary).includes(k));
        const latin = t => /[A-Za-z]{2,}/.test(String(t || ''));
        const clean = t => { let x = String(t || '').trim(); for (let i = 0; i < 3; i++) { const y = x.replace(/^(بالفيديو|بالصور|فيديو|صور|اعرف|تفاصيل|عاجل|خاص|حصريا|شاهد)[\s.\u2026,:،\-]*/u, '').trim(); if (y === x) break; x = y; } return x.replace(/\s+/g, ' ').trim(); };
        const catOf = (h, cards) => { const c = cards.find(x => x.n === h.n); const t = c ? c.title + ' ' + c.summary : ''; if (t.includes(gov)) return 4; if (WK.some(k => t.includes(k))) return 3; if (SK.some(k => t.includes(k))) return 2; if (/مصر|السيسي|مدبولي|وزير|وزارة|مجلس الوزراء|مجلس النواب|القاهرة|الجيزة|الإسكندرية/.test(t)) return 0; return 1; };
        const fb = (cards, n) => { const c = cards.find(x => x.n === n); return c && c.summary ? c.summary : (c ? c.title : ''); };
        const expandOne = async (cards, h, strict) => {
          const c = cards.find(x => x.n === h.n);
          const pLen = '\n\n٧. اكتب من ثلاث إلى خمس جمل متصلة. ممنوع تكتفي بجملة أو جملتين. كل جملة لازم تحمل تفصيلة من نص المصدر: اسم أو صفة أو رقم أو مبلغ أو مكان أو تاريخ. لو المصدر فيه تفاصيل أكثر استخدمها كلها.';
          const bodyPart = c && c.body ? '\n\nنص الخبر من صفحة المصدر (اكتب منه، واحتفظ بكل تفصيلة فيه):\n' + String(c.body).slice(0, 2200) : '';
          const pB = 'أنت محرر أخبار في الإذاعة المصرية بأسلوب نشرة البرنامج العام. اكتب الخبر في قسم «الأنباء بالتفصيل» بصيغة الماضي، من جملتين إلى خمس جمل متصلة، فصحى إذاعية رسمية.\n\nقواعد صارمة:\n١. اكتب من نص المصدر نفسه لا من عنوانه، واحتفظ بكل رقم ومبلغ ونسبة وتاريخ ومكان واسم وصفة وردت في المصدر، واكتب الأرقام بالحروف (عشرة في المائة، مائتين، ألفين وعشرة).\n٢. الفاعل الحقيقي أولا مع فعل خبري ملموس: بحث، أشاد، استعرض، أكد، أعلن، وافق، أصدر، افتتح، أوضح، أشار، قرر، وصل، وقّع، تفقد. ممنوع: يراهن، يتجه إلى، يهدف إلى، تتسع، يسعى، يسلط الضوء على، يعكس، يجسد، يشهد، يلقي الضوء.\n٣. سلسلة الجمل: جملة تفتح بالفاعل وفعله، ثم «و + نفس الفاعل» تكملة لنفس الحدث، ثم «كما + نفس الفاعل» تفصيلة إضافية، ولو فيه طرف تانٍ اختم بـ «من جانبه،» باسمه ومنصبه.\n٤. بعد ذكر المسؤول الأول بلقبه الكامل، لا تعيد اسمه ولقبه: استخدم «وأوضح» أو «وأضاف» أو «وأشار» فقط.\n٥. ممنوع كلمات الرأي والتحليل والاحتمالات: مستقبل، تداعيات، مخاطر، أهمية كبيرة، خطوة مهمة، دور محوري، يراهن، مشهد، مساعٍ، يعكس، من المرجح، يُتوقع، يتوقع، بإمكانه، قد يؤدي، قد يشهد، ربما، يمكن أن. ممنوع التعداد والنقاط والإيموجي والحروف الأجنبية.\n٦. لا تختلق اسما ولا رقما ولا تصريحا ولا مكانا ولا تاريخا. لو المصدر ناقص اكتب الموجود فقط.\n\nمثال الأسلوب المطلوب (انسخ إيقاعه لا معلوماته):\n«بحث الرئيس عبد الفتاح السيسي مع نائب رئيس الوزراء الإيطالي التعاون بين البلدين في مختلف المجالات. وأشاد الرئيس خلال جلسة مباحثاته مع المسؤول الإيطالي بمستوى العلاقات الثنائية، كما استعرض جهود مصر في دعم الاستقرار الإقليمي. من جانبه، أعرب نائب رئيس الوزراء الإيطالي عن تقديره للدور المصري في المنطقة.»\n\nمثال مرفوض: «مصر تتجه إلى توسيع استخدام التقنيات، ويهدف هذا التوجه الاستراتيجي إلى الحد من الحوادث.»\nبديله المقبول: «أعلن وزير النقل أن الوزارة بدأت تركيب كاميرات ذكية على مئات الكيلومترات من الطرق السريعة. وأوضح أن المرحلة الأولى تشمل عدة محافظات، كما أشار إلى أن التشغيل التجريبي يبدأ الشهر المقبل.»\n\nالعنوان: ' + h.line + '\nالمصدر: [' + (c ? c.source : '') + '] ' + (c ? c.title : '') + (c && c.summary ? ' — ' + c.summary : '');
          const pB2 = strict ? (pB + '\n\nتحذير: نسختك السابقة استخدمت فعلا أو كلمة ممنوعة. أعد كتابة الفقرة من أولها: ابدأ بـ«أعلن» أو «أكد» أو «قال» أو «أوضح» + الجهة أو المسؤول المذكور في المصدر، ثم جملة «و + نفس الفاعل»، ثم «كما + نفس الفاعل». ممنوع تماما: تتجه، بهدف، يهدف، يسعى، يراهن، مستقبل، تداعيات، مخاطر، وأي حديث عن أهداف أو توجيهات أو خطط. اذكر فقط ما في المصدر من أفعال وأرقام وتفاصيل.') : pB;
          const t = await Promise.race([
            gemini(pB2 + pLen + bodyPart, strict ? 0.2 : 0.35, false, null, PREF).catch(() => ''),
            new Promise(r => setTimeout(() => r(''), 40000))
          ]);
          let tx = String(t || '').replace(/^#+\s*/, '').replace(/[\u064B-\u0652\u0670]/g, '').trim();
          if (tx && !/[.؟!]$/.test(tx)) { const m = tx.match(/^[\s\S]*[.؟!]/); if (m && m[0].trim().length > 60) tx = m[0].trim(); }
          return { n: h.n, text: tx };
        };
        if (b.stage === 'expand') {
          const hs = (Array.isArray(b.headlines) ? b.headlines : []).slice(0, 4).map(h => ({ n: +h.n, line: String(h.line || '').slice(0, 300) })).filter(h => all.some(c => c.n === h.n));
          if (!hs.length) return send(res, 400, { error: 'لا توجد عناوين للتفصيل' });
          await Promise.all(hs.map(async h => { const c = all.find(x => x.n === h.n); if (c && !c.body) c.body = await bodyOf(c); }));
          const T0 = Date.now(); const EL = () => Date.now() - T0;
          let exp = await Promise.all(hs.map(h => expandOne(all, h)));
          const sents = t => String(t || '').split(/[.؟!]+\s*|\n+/).map(x => x.trim()).filter(x => x.length > 12).length;
          const BANNED = /تتجه|بهدف|يراهن|يسلط الضوء|يعكس|يجسد|يشهد|تتسع|يسعى|مستقبل|تداعيات|مخاطر|من المرجح|يُتوقع|يتوقع|بإمكانه|قد يؤدي|قد يشهد|قد يت|قد يس|قد يح|قد تكون|قد يكون|ربما/;
          const bad = e => !e.text || latin(e.text);
          const miss = exp.filter(bad);
          if (miss.length && EL() < 26000) { const again = await Promise.all(miss.map(e => expandOne(all, hs.find(h => h.n === e.n), true))); const am = new Map(again.map(a => [a.n, a.text])); exp = exp.map(e => bad(e) ? { n: e.n, text: (am.get(e.n) && !latin(am.get(e.n))) ? am.get(e.n) : fb(all, e.n) } : e); }
          const soft = exp.filter(e => e.text && !latin(e.text) && BANNED.test(e.text));
          if (soft.length && EL() < 40000) { const re2 = await Promise.all(soft.map(e => expandOne(all, hs.find(h => h.n === e.n), true))); const m2 = new Map(re2.map(a => [a.n, a.text])); exp = exp.map(e => { const nv = m2.get(e.n); return (nv && !latin(nv) && !BANNED.test(nv)) ? { n: e.n, text: nv } : e; }); }
          const short = exp.filter(e => e.text && !latin(e.text) && sents(e.text) < 3);
          if (short.length && EL() < 46000) { const re3 = await Promise.all(short.map(e => expandOne(all, hs.find(h => h.n === e.n), true))); const m3 = new Map(re3.map(a => [a.n, a.text])); exp = exp.map(e => { const nv = m3.get(e.n); return (nv && !latin(nv) && sents(nv) >= 3) ? { n: e.n, text: nv } : e; }); }
          const issues = exp.filter(e => e.text && BANNED.test(e.text)).map(e => e.n);
          const thin = exp.filter(e => !e.text || sents(e.text) < 3).map(e => e.n);
          return send(res, 200, { stage: 'expand', blocks: exp.map(e => ({ n: e.n, text: e.text, thin: thin.includes(e.n) })), model: globalThis.__LASTMODEL || '', issues, thin, plog: (globalThis.__PLOG || []).slice(0, 8) });
        }
        const wCards = all.filter(c => isW(c) && !isS(c));
        const sCards = all.filter(c => isS(c));
        const main = all.filter(c => { if (wMode !== 'inline' && isW(c) && !isS(c)) return false; if (sMode !== 'inline' && isS(c)) return false; return true; });
        const docsIn = [{ key: 'main', title: 'الفترة الإخبارية', cards: main.length ? main : all }];
        if (wMode === 'separate' && wCards.length) docsIn.push({ key: 'weather', title: 'نشرة الطقس', cards: wCards });
        if (sMode === 'separate' && sCards.length) docsIn.push({ key: 'sports', title: 'نشرة الرياضة', cards: sCards });
        const docs = []; let HEAD_FELL_BACK = false;
        for (const d of docsIn) {
          const list = d.cards.map(c => `${c.n}) [${c.source}] ${c.title}${c.summary ? ' — ' + c.summary : ''}`).join('\n');
          const pA = 'أنت محرر أخبار في إذاعة مصرية بأسلوب نشرة البرنامج العام. المطلوب: ' + kindTxt + '. اكتب عناوين قسم «عناوين النشرة» بصيغة المضارع.\n\nقواعد:\n١. كل عنوان حدث واحد فقط: فاعل + فعل + مفعول أو تفصيلة. ممنوع جمع موضوعين في عنوان واحد.\n٢. من ست إلى اثنتي عشرة كلمة، سطر واحد، بدون ترقيم وبدون نقطة أو علامات ترقيم في الآخر.\n٣. فعل خبري ملموس: يبحث، يؤكد، يعلن، يوافق، يصدر، يفتتح، يوقّع، يقرر، يصل، يوضح، يشيد، يستعرض، يتفقد. ممنوع: يراهن، يتجه إلى، يهدف إلى، يسلط الضوء على، يعكس، يجسد، يشهد، تتسع، يسعى، يلقي الضوء.\n٤. ممنوع: مستقبل، تداعيات، مخاطر، حصاد، مساعٍ، مشهد، حوار مفتوح، على طريقة. وممنوع أي سؤال أو علامة استفهام أو ثلاث نقط أو «ما خياراته» أو «ماذا ناقش» أو «تعرف على» أو «شاهد».\n٥. سمِّ الجهة أو المسؤول (وزارة الصحة، وزير الري، مجلس الوزراء، رئيس الحكومة) مش «الصحف» أو «التقارير» أو «المراقبون».\n٦. احذف الكلمات الدعائية (اعرف، تفاصيل، بالفيديو، صور، عاجل جدا) ولا تختلق رقما ولا اسما. رتب: الرئاسة والسياسة أولا، ثم الوزارات والاقتصاد، ثم الرياضة، ثم الطقس، ثم محافظة ' + gov + ' في الآخر.\n\nأمثلة مرفوضة ← مقبولة (للصيغة فقط، ولا تنقل منها معلومات أو أرقاما):\n«الصحف البريطانية تسلط الضوء على مستقبل الاتحاد الأوروبي وتداعيات الذكاء الاصطناعي» ← «وزير الخارجية البريطاني يؤكد بقاء بلاده خارج الاتحاد الأوروبي»\n«مصر تتجه إلى توسيع استخدام تقنيات الذكاء الاصطناعي في الطرق» ← «وزارة النقل تعلن تركيب كاميرات ذكية على مئات الكيلومترات من الطرق»\n«إيلون ماسك يراهن على مستقبل تسلا عبر الروبوتات» ← «شركة تسلا تعلن بدء إنتاج الروبوتات الشبيهة بالبشر في مصنعها»\n\nالأخبار المتاحة:\n' + list + '\n\nأعد JSON فقط بهذا الشكل: {"headlines":[{"n":رقم الخبر,"line":"العنوان"}]}';
          let hs = []; let fellBack = false;
          const norm = t => String(t || '').replace(/[^\u0621-\u064A0-9a-zA-Z ]/g, ' ').replace(/\s+/g, ' ').trim();
          const copied = (line, cards) => { const a = norm(line); if (a.length < 8) return false; return cards.some(c => norm(clean(c.title)) === a); };
          const CLICK = /[؟?]|…|\.\.\.|ما خياراته|ماذا ناقش|تعرف على|شاهد|(^|\s)(كيف|لماذا|هل|ماذا|أين|متى)(\s|$)/;
          for (let att = 0; att < 3 && !hs.length; att++) {
            try {
              const pAa = att === 0 ? pA : (pA + '\n\nمهم: أعد كائن JSON صالح فقط بلا أي كلام قبله أو بعده، وبلا شرح ولا أمثلة. اكتب العناوين بصياغتك أنت من عندك، ممنوع نسخ عنوان المصدر حرفيا، وممنوع علامة استفهام أو «ماذا» أو «كيف» في العنوان.');
              const o = JSON.parse((await gemini(pAa, att === 0 ? 0.4 : 0.25, true, null, PREF)).replace(/^```json|```$/g, '').trim());
              hs = (o.headlines || []).filter(h => h && h.line).map(h => ({ n: +h.n, line: clean(h.line) })).filter(h => h.line && d.cards.some(c => c.n === h.n) && !latin(h.line) && !copied(h.line, d.cards) && !CLICK.test(h.line));
            } catch { hs = []; }
          }
          if (!hs.length) {
            hs = d.cards.filter(c => !latin(c.title)).map(c => {
              const src = clean(String(c.body || c.summary || c.title));
              const first = src.split(/[.؟!]/)[0].trim().split(' ').slice(0, 14).join(' ');
              let line = clean(first.length > 24 ? first : c.title);
              if (CLICK.test(line)) line = line.replace(/[؟?…]+/g, ' ').replace(/^(كيف|لماذا|هل|ماذا)\s+/, '').trim();
              return { n: c.n, line };
            });
            fellBack = true;
          }
          if (fellBack) HEAD_FELL_BACK = true;
          const have = new Set(hs.map(h => h.n));
          d.cards.filter(c => !have.has(c.n) && !latin(c.title)).forEach(c => {
            const src = clean(String(c.body || c.summary || c.title));
            const first = src.split(/[.؟!]/)[0].trim().split(' ').slice(0, 14).join(' ');
            let line = clean(first.length > 24 ? first : c.title);
            if (CLICK.test(line)) line = line.replace(/[؟?…]+/g, ' ').replace(/^(كيف|لماذا|هل|ماذا)\s+/, '').trim();
            hs.push({ n: c.n, line });
          });
          hs = hs.slice(0, 8);
          hs = hs.map((h, i) => ({ h, i, r: catOf(h, d.cards) })).sort((a, b2) => a.r - b2.r || a.i - b2.i).map(x => x.h);
          const head = (d.key === 'main' ? 'الفترة الإخبارية الأولي' : d.title) + '\n' + dateLine + '\nإعداد ' + who;
          const open = d.key === 'main' ? openMain : ('.. ' + hourWord + ' في إذاعة جمهورية مصر العربية من القاهرة. سيداتي وسادتي نحييكم، وإليكم ' + d.title + '.');
          const close = d.key === 'main' ? closeMain : closeFor(d.title);
          docs.push({ key: d.key, title: d.title, head, open, close, dateLine, headlines: hs.map(h => ({ n: h.n, line: h.line, cat: catOf(h, d.cards) })) });
        }
        const LITE = /lite/i.test(globalThis.__LASTMODEL || '');
        const WARN_TXT = [HEAD_FELL_BACK ? 'العناوين اتكتبت من عناوين المصادر زي ما هي لأن الموديل ما رجعش عناوين صالحة. راجعها أو أعد التوليد.' : '', LITE ? 'الصياغة بموديل احتياطي أضعف (flash-lite) لأن الموديلات الأقوى ما ردّتش دلوقتي. جرّب إعادة التوليد بعد شوية عشان الصياغة تبقى أقوى.' : ''].filter(Boolean).join(' ');
        return send(res, 200, { stage: 'headlines', kind, dateLine, docs, gov, weatherCards: wCards.length, sportsCards: sCards.length, model: globalThis.__LASTMODEL || '', warn: WARN_TXT, weak: LITE, bodies: all.filter(c => c.body).length, cards: all.length, plog: (globalThis.__PLOG || []).slice(0, 8) });
      }
      if (url.pathname === '/api/news' && b.mode === 'compose') {
        const cs = (Array.isArray(b.cards) ? b.cards : []).slice(0, 15).map((c, n) => ({ n: n + 1, ref: c.ref, source: String(c.source || '').slice(0, 80), title: String(c.title || '').slice(0, 300), summary: String(c.summary || '').slice(0, 500) }));
        if (!cs.length) return send(res, 400, { error: 'اختر خبرا واحدا على الأقل' });
        const lang = b.lang === 'egy' ? 'مصرية مبسطة' : b.lang === 'simple' ? 'فصحى مبسطة' : 'فصحى إذاعية رصينة';
        const rules = String(b.rules || '').slice(0, 600);
        const chunks = []; for (let i = 0; i < cs.length; i += 4) chunks.push(cs.slice(i, i + 4));
        const norm = t => String(t).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
        const nums = t => (norm(t).match(/\d+(?:[.,]\d+)?/g) || []).map(x => x.replace(',', '.'));
        const outs = await Promise.all(chunks.map(async ch => {
          const p = `أنت محرر نشرات في الإذاعة المصرية. لكل خبر من الأخبار التالية اكتب سطرا إذاعيا واحدا جاهزا للقراءة (من 25 إلى 55 كلمة) بلغة ${lang}، معتمدا فقط على العنوان والملخص المعطيين. ممنوع إضافة أي رقم أو اسم أو تاريخ أو تصريح أو معلومة غير موجودة فيهما. لا تكتب جملة إسناد للمصدر فالمحرر يضيفها. إن كانت المعلومات قليلة فاكتب جملة أقصر. ${rules ? 'قواعد المحطة في كتابة الأسماء والأرقام: ' + rules + '.' : ''}\nأعد JSON فقط على الشكل: [{"n":رقم الخبر,"text":"السطر"}]\n\n` + ch.map(c => `الخبر ${c.n}) [${c.source}] ${c.title} - ${c.summary}`).join('\n');
          let arr = []; try { arr = JSON.parse((await gemini(p, 0.3, true)).replace(/^```json|```$/g, '').trim()); } catch { arr = []; }
          return Array.isArray(arr) ? arr : [];
        }));
        const got = new Map(outs.flat().map(o => [+o.n, String(o.text || '')]));
        const lines = cs.map(c => { const text = got.get(c.n) || ''; const src = nums(c.title + ' ' + c.summary); const extra = nums(text).filter(x => !src.includes(x)); return { ref: c.ref, text, warn: !text ? ['تعذرت الصياغة الآلية لهذا الخبر'] : extra.length ? ['رقم غير موجود في المصدر: ' + extra.join('، ')] : [] }; });
        return send(res, 200, { lines });
      }
      if (url.pathname === '/api/news') {
        const sel = (await sourcesOn()).filter(f => !b.regions || b.regions.includes(f.region));
        const all = (await Promise.all(sel.map(readFeed))).flat();
        if (!all.length) return send(res, 502, { error: 'تعذر جلب الأخبار الآن' });
        // balance sources: up to 6 per source, shuffle by recency order within source
        const items = all.slice(0, 48);
        const text = (await gemini(newsPrompt(items, b), 0.4)).trim();
        return send(res, 200, { bulletin: 'مسودة للمراجعة التحريرية قبل الإذاعة\n\n' + text, sources: [...new Set(items.map(i => i.source))], count: items.length, items: items.map(i => ({ source: i.source, title: i.title, link: i.link, date: i.date })), fetchedAt: new Date().toISOString() });
      }
      return send(res, 404, { error: 'not found' });
    }
    const allowed = { '/': 'index.html', '/index.html': 'index.html', '/app.js': 'app.js', '/desk.js': 'desk.js' };
    const file = allowed[url.pathname];
    if (!file) { res.writeHead(404); return res.end('404'); }
    const p = path.join(__dir, file);
    const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };
    res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  } catch (e) {
    send(res, 500, { error: e.message === 'NO_KEY' ? 'مفتاح الذكاء الاصطناعي غير مضاف بعد' : 'حصل خطأ: ' + e.message });
  }
}

if (process.argv[1] && process.argv[1].endsWith('server.js')) http.createServer(handler).listen(PORT, () => console.log('radio desk on', PORT));
