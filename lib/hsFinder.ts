// 품명·용도(한글/영문)로 HS 후보를 찾는다. AI·유료 API 없이, 관세청 UNI-PASS 품목분류사례의 결정세번을 근거로 한다.
// 여러 검색어로 사례를 모아 같은 6단위 세번끼리 묶고, 많이·정확히 겹친 순서로 후보 순위를 매긴다.
import { searchClipCases, type ClipCase } from "./clip";

export type HsCandidate = {
  hs6: string; // 8525.89
  score: number; // 상대 점수 (0~100, 1위 = 100)
  caseCount: number; // 이 세번으로 모인 사례 수
  hs10: { hs: string; count: number }[]; // 10단위 분포
  cases: ClipCase[]; // 이 세번의 대표 사례(점수순)
  crossUrl: string; // 미국 CBP CROSS 검색 링크
};

export type FindResult = {
  translated: { name: string; usage: string }; // 한글 입력을 영문으로 바꾼 값(기계번역, 참고용)
  queries: string[];
  totalCases: number;
  candidates: HsCandidate[];
  englishQuery: string; // CROSS 검색에 쓴 영문(없으면 6단위 세번)
};

const words = (s: string) => Array.from(new Set(s.split(/[\s,/·ㆍ()]+/).map((w) => w.trim()).filter((w) => w.length >= 2)));
const hs6Of = (hs: string) => {
  const d = hs.replace(/\D/g, "");
  return d.length >= 6 ? `${d.slice(0, 4)}.${d.slice(4, 6)}` : d;
};
const crossLink = (term: string) => `https://rulings.cbp.gov/search?term=${encodeURIComponent(term)}&collection=ALL&sortBy=RELEVANCE&pageSize=30&page=1`;

// 한글이 있으면 무료 번역 API(MyMemory)로 영문을 얻는다. 실패하거나 느리면 빈 문자열 — 검색은 원문만으로 계속한다.
async function toEnglish(text: string): Promise<string> {
  if (!/[가-힣]/.test(text)) return "";
  try {
    const r = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text.slice(0, 300))}&langpair=ko|en`, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) return "";
    const j = (await r.json()) as { responseData?: { translatedText?: string }; responseStatus?: number };
    const t = j.responseData?.translatedText?.trim() ?? "";
    return j.responseStatus === 200 && t && !/[가-힣]/.test(t) && !/MYMEMORY|QUERY LENGTH/i.test(t) ? t : "";
  } catch {
    return "";
  }
}

export async function findHsCandidates(name: string, usage = ""): Promise<FindResult> {
  const [enName, enUsage] = await Promise.all([toEnglish(name), toEnglish(usage)]);
  const nameWords = words(name);
  const usageWords = words(usage).filter((w) => !nameWords.includes(w));
  const enNameWords = words(enName).filter((w) => w.length >= 3);
  const enUsageWords = words(enUsage).filter((w) => w.length >= 4 && !enNameWords.includes(w));
  // 검색어와 가중치: 품명 전체 > 품명 단어 > 용도 단어
  const queries: { q: string; w: number }[] = [
    { q: name.trim(), w: 3 },
    ...nameWords.filter((w) => w !== name.trim()).map((q) => ({ q, w: 2 })),
    ...usageWords.slice(0, 3).map((q) => ({ q, w: 1 })),
    ...(enName ? [{ q: enName, w: 2 }] : []),
    ...enNameWords.slice(0, 3).map((q) => ({ q, w: 1.5 })),
    ...enUsageWords.slice(0, 2).map((q) => ({ q, w: 1 })),
  ].slice(0, 12);

  const settled = await Promise.allSettled(queries.map((x) => searchClipCases({ word: x.q, limit: 30 })));
  const hits = new Map<string, { c: ClipCase; hit: number }>();
  let anyOk = false;
  settled.forEach((r, i) => {
    if (r.status !== "fulfilled") return;
    anyOk = true;
    for (const c of r.value.items) {
      const prev = hits.get(c.rrdcNo);
      hits.set(c.rrdcNo, { c, hit: (prev?.hit ?? 0) + queries[i].w });
    }
  });
  if (!anyOk) throw new Error("관세청 품목분류사례 조회에 실패했습니다. 잠시 후 다시 시도하세요.");

  // 사례 본문(품명·물품설명)에 입력 단어가 여러 개 함께 들어 있을수록 크게 가산한다(제곱).
  // "차량"처럼 일반적인 단어 하나만 걸린 사례가 순위를 끌어올리지 못하게 하기 위함이다.
  const tokens = [
    ...nameWords.map((t) => ({ t: t.toLowerCase(), w: 2 })),
    ...usageWords.map((t) => ({ t: t.toLowerCase(), w: 1 })),
    ...enNameWords.map((t) => ({ t: t.toLowerCase(), w: 1.5 })),
    ...enUsageWords.map((t) => ({ t: t.toLowerCase(), w: 1 })),
  ];
  const full = name.trim().toLowerCase();
  const scored = new Map<string, { c: ClipCase; s: number }>();
  for (const [id, { c, hit }] of hits) {
    const text = `${c.name} ${c.desc}`.toLowerCase();
    const matched = tokens.filter((x) => text.includes(x.t)).reduce((sum, x) => sum + x.w, 0);
    const rel = matched * matched + (full && text.includes(full) ? 10 : 0);
    scored.set(id, { c, s: rel + 0.2 * hit });
  }

  const groups = new Map<string, { score: number; cases: { c: ClipCase; s: number }[] }>();
  for (const v of scored.values()) {
    const k = hs6Of(v.c.hs);
    if (!k) continue;
    const g = groups.get(k) ?? { score: 0, cases: [] };
    g.cases.push(v);
    groups.set(k, g);
  }
  // 한 세번에 사례가 많다는 이유만으로 앞서지 않도록, 가장 관련 높은 사례 3건의 점수 합으로 순위를 정한다.
  for (const g of groups.values()) g.score = g.cases.map((x) => x.s).sort((a, b) => b - a).slice(0, 3).reduce((a, b) => a + b, 0);
  const ranked = Array.from(groups.entries()).sort((a, b) => b[1].score - a[1].score).slice(0, 5);
  const top = ranked[0]?.[1].score || 1;

  // CROSS 검색어: 입력에 영문이 있으면 그 영문, 없으면 6단위 세번(HTS도 앞 6단위가 같음)
  const typed = [name, usage].join(" ").match(/[A-Za-z][A-Za-z- ]{2,}/g)?.map((x) => x.trim()).join(" ") ?? "";
  const english = typed || enName;

  const candidates: HsCandidate[] = ranked.map(([hs6, g]) => {
    const sorted = g.cases.sort((a, b) => b.s - a.s);
    const dist = new Map<string, number>();
    for (const x of sorted) dist.set(x.c.hs, (dist.get(x.c.hs) ?? 0) + 1);
    return {
      hs6,
      score: Math.round((g.score / top) * 100),
      caseCount: g.cases.length,
      hs10: Array.from(dist.entries()).map(([hs, count]) => ({ hs, count })).sort((a, b) => b.count - a.count),
      cases: sorted.slice(0, 5).map((x) => x.c),
      crossUrl: crossLink(english || hs6),
    };
  });

  return { translated: { name: enName, usage: enUsage }, queries: queries.map((x) => x.q), totalCases: scored.size, candidates, englishQuery: english };
}
