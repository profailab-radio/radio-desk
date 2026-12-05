import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deskApi, errOut, sessionUser } from './deskapi.js';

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

const MODELS = (process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : []).concat(['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-flash-latest']);
async function gemini(prompt, temperature = 0.8, json = false, audio = null) {
  if (!KEY) throw new Error('NO_KEY');
  let lastErr = 'LLM error'; const T0 = Date.now();
  for (const model of MODELS) {
    for (const think of [true, false]) {
      const generationConfig = { temperature };
      if (json) generationConfig.responseMimeType = 'application/json';
      if (think) generationConfig.thinkingConfig = { thinkingBudget: 0 };
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': KEY },
        body: JSON.stringify({ contents: [{ parts: (audio ? [{ inline_data: { mime_type: audio.mime, data: audio.data } }] : []).concat([{ text: prompt }]) }], generationConfig }),
        signal: AbortSignal.timeout(audio ? 50000 : 28000),
      }).catch(e => ({ ok: false, status: 0, json: async () => ({ error: { message: e.message } }) }));
      const j = await r.json();
      if (r.ok) return j.candidates?.[0]?.content?.parts?.map(p => p.text).join('') || '';
      lastErr = (lastErr === 'LLM error' ? '' : lastErr + ' | ') + model + ': ' + String(j.error?.message || r.status).slice(0, 120);
      if (r.status === 400 && think) continue;
      break;
    }
    if (Date.now() - T0 > (audio ? 40000 : 30000)) break;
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
        const sel = FEEDS.filter(f => !names || names.includes(f.name));
        const all = (await Promise.all(sel.map(readFeed))).flat();
        if (!all.length) return send(res, 502, { error: 'تعذر جلب الأخبار الآن. يمكنك إدخال مصدر يدويا' });
        const cards = all.map(i => { const t = Date.parse(i.date); return { source: i.source, region: i.region, title: i.title, summary: i.summary, link: /^https?:\/\//i.test(i.link) ? i.link : '', iso: isNaN(t) ? '' : new Date(t).toISOString() }; });
        return send(res, 200, { cards, fetchedAt: new Date().toISOString(), failed: sel.length - new Set(all.map(i => i.source)).size });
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
        const sel = FEEDS.filter(f => !b.regions || b.regions.includes(f.region));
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
