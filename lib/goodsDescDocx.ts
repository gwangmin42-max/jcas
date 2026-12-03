// 품목분류 사전심사 물품설명서 Word 파일.
// 양식: 5. 품목분류사전심사/품목분류사전심사_물품설명서_양식.hwp (HWP는 만들 수 없어 같은 구성의 Word로 출력)
import { Document, Packer, Paragraph, Table, TableRow, TableCell, TextRun, WidthType, AlignmentType, ShadingType } from "docx";
import type { GoodsDesc, TextSection } from "./classify";

const FONT = "맑은 고딕";
const run = (text: string, o: { bold?: boolean; size?: number } = {}) => new TextRun({ text, font: FONT, bold: o.bold, size: o.size ?? 21 });
const para = (text: string, o: { bold?: boolean; indent?: number; after?: number; center?: boolean; size?: number } = {}) =>
  new Paragraph({
    children: [run(text, o)],
    alignment: o.center ? AlignmentType.CENTER : undefined,
    indent: { left: o.indent ?? 0 },
    spacing: { after: o.after ?? 100, line: 340 },
  });
const big = (text: string) => para(text, { bold: true, size: 26, after: 120 });
const sub = (text: string) => para(text, { bold: true, size: 23, after: 80 });
const body = (text: string, indent = 0) => text.split(/\r?\n/).filter((l) => l.trim()).map((l) => para(l, { indent }));
const caption = (text: string) => para(text, { center: true, size: 19, after: 160 });
const photo = (label: string) => [
  new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 80, after: 40 },
    border: { top: { style: "single", size: 4, color: "BBBBBB", space: 30 }, bottom: { style: "single", size: 4, color: "BBBBBB", space: 30 }, left: { style: "single", size: 4, color: "BBBBBB", space: 8 }, right: { style: "single", size: 4, color: "BBBBBB", space: 8 } },
    children: [run("(사진 삽입)", { size: 19 })],
  }),
  caption(label),
];

function cell(text: string, w: number, head = false) {
  return new TableCell({
    width: { size: w, type: WidthType.PERCENTAGE },
    shading: head ? { type: ShadingType.CLEAR, fill: "EDEDED", color: "auto" } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    children: [para(text, { bold: head, after: 0, center: head })],
  });
}
const table = (rows: string[][], widths: number[]) =>
  new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: rows.map((r, ri) => new TableRow({ tableHeader: ri === 0, children: r.map((c, ci) => cell(c, widths[ci], ri === 0)) })) });
const sections = (list: TextSection[], indent = 0) => list.flatMap((s) => [para(s.heading, { bold: true, indent, after: 60 }), ...body(s.text, indent + 200)]);

export async function buildGoodsDescDocx(g: GoodsDesc): Promise<Buffer> {
  const kids: (Paragraph | Table)[] = [
    para("물품설명서", { bold: true, size: 40, center: true, after: 120 }),
    para(g.title, { bold: true, size: 26, center: true, after: 300 }),

    big("1. 신청물품 정보"),
    sub("1) 신청물품 기본정보"),
    ...photo("[그림1. 신청물품 사진]"),
    table(
      [
        ["구분", "상세"],
        ["물품명", g.basic.name],
        ["상세 규격", g.basic.spec],
        ["재질", g.basic.material],
        ["물품 크기", g.basic.size],
        ["제조국", g.basic.origin],
      ],
      [22, 78]
    ),
    caption("[표1. 신청물품 기본정보]"),

    sub("2) 신청물품 형태 및 용도"),
    ...body(g.formUsage),
    ...photo("[그림2. 신청물품 형태 사진]"),
    table([["구성 요소", "기능 요약"], ...g.components.map((c) => [c.name, c.func])], [28, 72]),
    caption("[표2. 신청물품 주요 구성요소]"),
    ...sections(g.details),

    sub("3) 제조 공정"),
    ...body(g.processFlow),
    ...sections(g.processSteps),

    sub("4) 제출서류 목록"),
    ...g.documents.map((d, i) => para(`(${i + 1}) ${d}`, { indent: 200, after: 60 })),
    para("끝.", { center: true, after: 200 }),

    big("2. 신청인의 분류의견"),
    sub("1) 개요"),
    ...body(g.opinionOverview),
    sub("2) 신청물품의 분류검토"),
    ...sections(g.opinionSections),
    para(`신청 세번: ${g.proposedHs}`, { bold: true }),
  ];
  if (g.cases.length) {
    kids.push(
      sub("3) 관련 분류사례"),
      ...body("관세청 품목분류사례(UNI-PASS)에서 확인되는 동일·유사 물품의 분류사례는 아래와 같습니다."),
      table([["No", "참조번호", "물품설명(요약)", "결정세번"], ...g.cases.map((c, i) => [String(i + 1), c.ref, c.desc, c.hs])], [6, 26, 52, 16]),
      caption("[표3. 국내 분류사례]")
    );
  }
  kids.push(para("- End of Document -", { center: true }));
  return Packer.toBuffer(new Document({ sections: [{ children: kids }] }));
}
