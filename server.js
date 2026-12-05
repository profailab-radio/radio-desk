import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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

async function gemini(prompt, temperature = 0.8) {
  if (!KEY) throw new Error('NO_KEY');
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': KEY },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature } }),
    signal: AbortSignal.timeout(60000),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error?.message || 'LLM error');
  return j.candidates?.[0]?.content?.parts?.map(p => p.text).join('') || '';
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
  if (what === 'intro') return base + 'اكتب مقدمة جذابة للضيف في حدود 100 إلى 140 كلمة، تنتهي بدخول الضيف.';
  if (what === 'questions') return base + `اكتب ${b.count || 8} أسئلة حوار مرتبة من التعارف إلى عمق الموضوع إلى سؤال ختامي. ${b.previous ? 'هذه أسئلة سابقة لم تعجب المذيع، اكتب أسئلة مختلفة تماما في الصياغة والزاوية:\n' + b.previous + '\n' : ''}اكتب كل سؤال في سطر مرقم.`;
  if (what === 'closing') return base + 'اكتب خاتمة قصيرة (50 إلى 80 كلمة) تشكر الضيف وتلخص الفكرة وتودع المستمعين.';
}

function newsPrompt(items, o) {
  const list = items.map((i, n) => `${n + 1}) [${i.source}] ${i.title} - ${i.summary}`).join('\n');
  return `أنت محرر نشرات في الإذاعة المصرية. اكتب نشرة أخبار إذاعية جاهزة للقراءة على الهواء بصياغة نشرة الأخبار في الإذاعة المصرية: فصحى مبسطة، جمل خبرية قصيرة، تبدأ بتحية وافتتاحية (مثل: هنا القاهرة، أهلا بكم في نشرة الأخبار)، ثم موجز العناوين، ثم التفاصيل مرتبة: أخبار محلية، ثم عربية، ثم دولية${o.sport ? '، ثم الرياضة إن وجدت' : ''}. استخدم عبارات مثل: وفي الشأن المحلي، وعلى الصعيد العربي، وعلى الصعيد الدولي، وفي سياق متصل. اختم بخاتمة النشرة المعتادة. 
الطول المستهدف: حوالي ${o.minutes || 3} دقائق قراءة (${(o.minutes || 3) * 130} كلمة تقريبا). لا تختلق أي خبر أو رقم غير موجود في الأخبار أدناه، ولا تذكر نص هذه التعليمات، ولا تستخدم رموز تنسيق. اذكر المصدر حين يلزم (مثل: بحسب).
${o.notes ? 'ملاحظات المحرر: ' + o.notes + '\n' : ''}
الأخبار المجمعة الآن:
${list}`;
}

const send = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); };
const body = req => new Promise(r => { let d = ''; req.on('data', c => d += c); req.on('end', () => { try { r(JSON.parse(d || '{}')); } catch { r({}); } }); });

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    if (url.pathname.startsWith('/api/')) {
      if (ACCESS && req.headers['x-access-code'] !== ACCESS) return send(res, 401, { error: 'كود الدخول غير صحيح' });
      if (url.pathname === '/api/health') return send(res, 200, { ok: true, llm: !!KEY });
      const b = await body(req);
      if (url.pathname === '/api/segment') {
        if (!b.guest) return send(res, 400, { error: 'اكتب اسم الضيف' });
        if (b.part === 'goals') return send(res, 200, { goals: (await gemini(segmentPrompt({ ...b, goal: '' }, 'goals'))).trim() });
        if (!b.goal) return send(res, 400, { error: 'اكتب هدف الحوار أو اضغط اقترح أهداف' });
        const all3 = b.kind === 'talk' ? ['intro', 'questions', 'closing'] : ['intro', 'questions', 'links', 'closing'];
        const what = ['intro', 'questions', 'links', 'closing'].includes(b.part) ? [b.part] : all3;
        const out = {};
        await Promise.all(what.map(async w => { out[w] = (await gemini(segmentPrompt(b, w))).trim(); }));
        return send(res, 200, out);
      }
      if (url.pathname === '/api/ideas') {
        const t = b.topic ? `المجال أو الموضوع: ${b.topic}\n` : '';
        const p = b.previous ? `هذه اقتراحات سابقة لم تعجب المذيع، اقترح غيرها تماما:\n${b.previous}\n` : '';
        const q = b.what === 'names'
          ? `اقترح 10 أسماء وعناوين جذابة لبرنامج إذاعي${b.topic ? ' عن ' + b.topic : ''}، قصيرة وسهلة النطق ومناسبة للمستمع المصري، وبجانب كل اسم شعار قصير (سلوجان) في نفس السطر. سطر لكل اسم، مرقمة.`
          : `اقترح 8 أفكار لبرامج حوارية إذاعية جديدة ومناسبة للمستمع المصري، لكل فكرة: عنوان، فكرة في جملتين، ونوع الضيوف المناسبين. سطر أو سطرين لكل فكرة، مرقمة.`;
        return send(res, 200, { ideas: (await gemini(`أنت مستشار برامج في الإذاعة المصرية. اكتب بالعربية بلا تنسيق ماركداون.\n${t}${b.notes ? 'ملاحظات: ' + b.notes + '\n' : ''}${p}${q}`, 0.95)).trim() });
      }
      if (url.pathname === '/api/news') {
        const sel = FEEDS.filter(f => !b.regions || b.regions.includes(f.region));
        const all = (await Promise.all(sel.map(readFeed))).flat();
        if (!all.length) return send(res, 502, { error: 'تعذر جلب الأخبار الآن' });
        // balance sources: up to 6 per source, shuffle by recency order within source
        const items = all.slice(0, 48);
        const text = (await gemini(newsPrompt(items, b), 0.4)).trim();
        return send(res, 200, { bulletin: text, sources: [...new Set(items.map(i => i.source))], count: items.length, items: items.map(i => ({ source: i.source, title: i.title, link: i.link })) });
      }
      return send(res, 404, { error: 'not found' });
    }
    const allowed = { '/': 'index.html', '/index.html': 'index.html', '/app.js': 'app.js' };
    const file = allowed[url.pathname];
    if (!file) { res.writeHead(404); return res.end('404'); }
    const p = path.join(__dir, file);
    const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };
    res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  } catch (e) {
    send(res, 500, { error: e.message === 'NO_KEY' ? 'مفتاح الذكاء الاصطناعي غير مضاف بعد' : 'حصل خطأ: ' + e.message });
  }
}).listen(PORT, () => console.log('radio desk on', PORT));
