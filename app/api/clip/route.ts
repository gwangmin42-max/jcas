import { searchClipCases, searchClipSmart } from "@/lib/clip";

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const q = (sp.get("q") ?? "").trim();
  const usage = (sp.get("u") ?? "").trim().slice(0, 300);
  if (!q) return Response.json({ ok: false, error: "검색어를 입력하세요." }, { status: 400 });
  const digits = q.replace(/[\s.\-]/g, "");
  try {
    if (/^\d{4,10}$/.test(digits)) return Response.json({ ok: true, ...(await searchClipCases({ hs: digits })), usedQuery: q });
    return Response.json({ ok: true, ...(await searchClipSmart(q.slice(0, 200), usage)) });
  } catch {
    return Response.json({ ok: false, error: "관세청 품목분류사례 조회에 실패했습니다. 잠시 후 다시 시도하세요." }, { status: 502 });
  }
}
