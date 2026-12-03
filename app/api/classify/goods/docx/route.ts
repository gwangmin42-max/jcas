import { NextRequest, NextResponse } from "next/server";
import { buildGoodsDescDocx } from "@/lib/goodsDescDocx";

export const maxDuration = 30;

export async function POST(req: NextRequest) {
  try {
    const { goods } = await req.json();
    if (!goods || !goods.basic || !Array.isArray(goods.components)) return NextResponse.json({ error: "물품설명서 내용이 없습니다." }, { status: 400 });
    const buf = await buildGoodsDescDocx(goods);
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent("품목분류사전심사_물품설명서.docx")}`,
      },
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "파일 생성 오류" }, { status: 500 });
  }
}
