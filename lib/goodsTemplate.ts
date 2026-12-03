// AI 없이 만드는 물품설명서 초안(무료).
// 선택한 UNI-PASS 사례의 번호·결정세번·물품설명·결정사유를 양식의 해당 칸에 옮겨 담는다.
// 신청 물품의 사실(모델·재질·크기·제조국·공정 등)은 알 수 없으므로 "기입 필요"로 남기고,
// 사례에서 가져온 문구는 "※ 참고 사례"로 표시해 신청물품에 맞게 고쳐 쓰게 한다.
import { buildCases, type ClipCaseRef, type GoodsDesc } from "./classify";

const NEED = "기입 필요";

export function templateGoodsDescription(args: { productName: string; extra?: string; chosen: ClipCaseRef; related?: ClipCaseRef[] }): GoodsDesc {
  const { productName, extra, chosen, related = [] } = args;
  const head4 = chosen.hs.replace(/\D/g, "").slice(0, 4);
  const caseLabel = `${chosen.org ? chosen.org + " " : ""}${chosen.date} 사례(${chosen.rrdcNo})`.trim();

  // 사례 물품설명을 구성요소로 나눈다. 괄호 안의 쉼표는 나누지 않는다.
  const parts: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of chosen.desc) {
    if (ch === "(" || ch === "（") depth++;
    if (ch === ")" || ch === "）") depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) {
      if (cur.trim()) parts.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  const comps = parts.filter((p) => p.length <= 40).slice(0, 8);

  return {
    title: `[${productName} (모델명 기입 필요)]`,
    basic: { name: productName, spec: extra?.trim() || NEED, material: NEED, size: NEED, origin: NEED },
    formUsage: [
      `신청물품(${productName})의 형태, 장착 위치, 용도, 작동 방식을 기재합니다. (기입 필요)`,
      `※ 참고 사례 물품설명(${caseLabel}) — 신청물품에 맞게 고쳐 쓰고 이 줄은 삭제하세요: ${chosen.desc || "(설명 없음)"}`,
    ].join("\n"),
    components: comps.length ? comps.map((c) => ({ name: c, func: "기능 기입 필요 (참고 사례의 구성요소)" })) : [{ name: NEED, func: NEED }],
    details: [{ heading: "① 구성요소별 설명", text: "구성요소별 구조·기능·재질을 기재합니다. (기입 필요)" }],
    processFlow: "제조 공정 흐름을 기재합니다. (기입 필요)",
    processSteps: [{ heading: "① 제조 단계별 설명", text: NEED }],
    documents: ["제조자 카탈로그", "물품 사진", "설계도면 및 사용설명서(해당 시)", "상업송장(Invoice)"],
    opinionOverview: [
      `신청물품(${productName})의 품목분류를 신청합니다. 신청인은 ${chosen.hs} 해당 여부에 대한 사전심사를 요청합니다. (신청 세번은 검토 후 확정)`,
      `참고로 ${caseLabel}에서는 유사 물품을 ${chosen.hs}로 결정하였습니다.`,
    ].join("\n"),
    opinionSections: [
      { heading: `(1) 제${head4}호의 용어`, text: `(제${head4}호 용어·해설서 원문 확인 후 인용)` },
      {
        heading: "(2) 신청물품의 4단위 호에 대한 판단",
        text: `※ 참고 사례 결정사유(${chosen.rrdcNo}) — 신청물품에 맞게 고쳐 쓰세요: ${chosen.reason || "(기재 없음)"}\n경합 가능한 다른 호가 있으면 배제 사유를 기재합니다. (기입 필요)`,
      },
      { heading: "(3) 4단위 호 이하 세번의 판단", text: `소호·10단위 결정 근거를 기재합니다. (기입 필요, 참고 결정세번 ${chosen.hs})` },
    ],
    proposedHs: chosen.hs,
    cases: buildCases(chosen, related),
  };
}
