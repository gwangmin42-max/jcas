import { NextRequest, NextResponse } from "next/server";
import { findHsCandidates } from "@/lib/hsFinder";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const b = await req.json();
    const name = String(b?.name ?? "").trim().slice(0, 200);
    const usage = String(b?.usage ?? "").trim().slice(0, 300);
    if (!name) return NextResponse.json({ error: "품명을 입력해 주세요." }, { status: 400 });
    return NextResponse.json(await findHsCandidates(name, usage));
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "조회 중 오류가 발생했습니다." }, { status: 502 });
  }
}
