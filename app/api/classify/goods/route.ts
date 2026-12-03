import { NextRequest, NextResponse } from "next/server";
import { writeGoodsDescription, type ClipCaseRef } from "@/lib/classify";
import { templateGoodsDescription } from "@/lib/goodsTemplate";

export const maxDuration = 120;

export async function POST(req: NextRequest) {
  try {
    const b = await req.json();
    const c = b?.chosen as ClipCaseRef | undefined;
    if (!b?.productName?.trim() || !c?.rrdcNo) return NextResponse.json({ error: "품명과 선택한 사례가 필요합니다." }, { status: 400 });
    const clip = (v: unknown, n: number) => String(v ?? "").slice(0, n);
    const clean = (x: ClipCaseRef) => ({ rrdcNo: clip(x.rrdcNo, 40), hs: clip(x.hs, 20), name: clip(x.name, 500), desc: clip(x.desc, 4000), reason: clip(x.reason, 4000), org: clip(x.org, 100), date: clip(x.date, 20), url: clip(x.url, 300) });
    const related = Array.isArray(b.related) ? (b.related as ClipCaseRef[]).slice(0, 20).map(clean) : [];
    const args = { productName: clip(b.productName, 300).trim(), extra: clip(b.extra, 2000).trim() || undefined, chosen: clean(c), related };
    // ANTHROPIC_API_KEY가 있으면 AI가 작성하고, 없으면(무료) 사례를 양식에 옮겨 담은 초안을 만든다.
    const ai = Boolean(process.env.ANTHROPIC_API_KEY);
    const goods = ai ? await writeGoodsDescription(args) : templateGoodsDescription(args);
    return NextResponse.json({ goods, mode: ai ? "ai" : "template" });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "물품설명서 작성 중 오류가 발생했습니다." }, { status: 500 });
  }
}
