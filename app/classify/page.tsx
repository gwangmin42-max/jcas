"use client";

import { useState } from "react";
import type { ClipCaseRef, GoodsDesc, TextSection } from "@/lib/classify";
import type { FindResult } from "@/lib/hsFinder";

export default function ClassifyPage() {
  const [name, setName] = useState("");
  const [usage, setUsage] = useState("");
  const [res, setRes] = useState<FindResult | null>(null);
  const [searched, setSearched] = useState({ name: "", usage: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  // 사례를 골라 만든 사전심사 물품설명서
  const [goods, setGoods] = useState<GoodsDesc | null>(null);
  const [goodsFor, setGoodsFor] = useState<string | null>(null);
  const [goodsLoading, setGoodsLoading] = useState(false);
  const [goodsMode, setGoodsMode] = useState<"ai" | "template">("template");

  async function find(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setLoading(true);
    setError("");
    setRes(null);
    setGoods(null);
    setGoodsFor(null);
    try {
      const r = await fetch("/api/classify/find", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, usage }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "조회에 실패했습니다.");
      setRes(j);
      setSearched({ name: name.trim(), usage: usage.trim() });
    } catch (err) {
      setError(err instanceof Error ? err.message : "조회에 실패했습니다.");
    } finally {
      setLoading(false);
    }
  }

  async function makeGoods(c: ClipCaseRef) {
    setGoodsLoading(true);
    setGoodsFor(c.rrdcNo);
    setGoods(null);
    setError("");
    try {
      const related = res?.candidates.flatMap((k) => k.cases) ?? [];
      const extra = searched.usage ? `용도: ${searched.usage}` : "";
      const r = await fetch("/api/classify/goods", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ productName: searched.name, extra, chosen: c, related }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "물품설명서 작성에 실패했습니다.");
      setGoods(j.goods);
      setGoodsMode(j.mode === "ai" ? "ai" : "template");
      setTimeout(() => document.getElementById("goods")?.scrollIntoView({ behavior: "smooth" }), 50);
    } catch (err) {
      setError(err instanceof Error ? err.message : "물품설명서 작성에 실패했습니다.");
      setGoodsFor(null);
    } finally {
      setGoodsLoading(false);
    }
  }

  async function downloadGoods() {
    const r = await fetch("/api/classify/goods/docx", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ goods }) });
    if (!r.ok) {
      setError("파일 생성에 실패했습니다.");
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(await r.blob());
    a.download = "품목분류사전심사_물품설명서.docx";
    a.click();
  }

  return (
    <main className="cls">
      <h1>AI 품목분류</h1>
      <p className="sub">품명과 용도를 한글이나 영문으로 대략 적으면, 관세청 품목분류사례를 근거로 HS코드 후보를 찾고 뒷받침하는 한국 사례와 미국 CBP 검색 링크를 보여줍니다.</p>

      <form className="cls-form" onSubmit={find} style={{ padding: 28, gap: 18 }}>
        <label style={{ fontSize: 15 }}>
          품명 <span className="cls-meta">(한글·영문)</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 도로녹화 카메라 / vehicle dash camera" required style={{ fontSize: 20, padding: "16px 18px" }} />
        </label>
        <label style={{ fontSize: 15 }}>
          용도 <span className="cls-meta">(한글·영문 · 적을수록 정확해집니다)</span>
          <input value={usage} onChange={(e) => setUsage(e.target.value)} placeholder="예: 차량 주행 영상 녹화 / recording driving video" style={{ fontSize: 18, padding: "14px 18px" }} />
        </label>
        <button className="cls-btn" disabled={loading} style={{ fontSize: 18, padding: "16px 20px" }}>
          {loading ? "HS코드 찾는 중…" : "HS코드 분류하기"}
        </button>
      </form>
      {error && <p className="cls-err" style={{ marginTop: 16 }}>{error}</p>}

      {res && (
        <section style={{ display: "grid", gap: 16, marginTop: 24 }}>
          {(res.translated.name || res.translated.usage) && (
            <p className="cls-meta">
              영문 변환(기계번역, 참고용): {[res.translated.name, res.translated.usage].filter(Boolean).join(" / ")} — 번역이 어색하면 영문으로 직접 입력해 보세요.
            </p>
          )}
          {res.candidates.length === 0 && <p className="cls-card cls-meta">유사한 품목분류사례를 찾지 못했습니다. 더 일반적인 표현이나 영문으로 다시 입력해 보세요.</p>}

          {res.candidates.map((k, i) => (
            <div key={k.hs6} className="cls-card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
                <h2 style={{ margin: 0 }}>
                  {i + 1}순위 · HS {k.hs6}
                  {i === 0 && <span className="cls-conf high">가장 유력</span>}
                </h2>
                <span className="cls-meta">관련도 {k.score}% · 한국 사례 {k.caseCount}건</span>
              </div>
              <div style={{ height: 6, background: "var(--line)", borderRadius: 99, margin: "10px 0" }}>
                <div style={{ width: `${k.score}%`, height: 6, background: "var(--brand)", borderRadius: 99 }} />
              </div>
              <p className="cls-meta">
                10단위 분포: {k.hs10.map((h) => `${h.hs} (${h.count}건)`).join(" · ")}
              </p>

              <h3>한국 관세청 품목분류사례</h3>
              <ul style={{ listStyle: "none", padding: 0 }}>
                {k.cases.map((c) => (
                  <li key={c.rrdcNo} style={{ borderTop: "1px solid var(--line)", padding: "10px 0" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <b>{c.hs}</b> · {c.name.slice(0, 120)}
                        <div className="cls-meta">{[c.org, c.date, c.rrdcNo].filter(Boolean).join(" · ")}</div>
                      </div>
                      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                        <a href={c.url} target="_blank" rel="noreferrer" className="cls-meta">원문 ↗</a>
                        <button type="button" className="cls-btn" style={{ padding: "6px 12px", fontSize: 13 }} disabled={goodsLoading} onClick={() => void makeGoods(c)}>
                          {goodsLoading && goodsFor === c.rrdcNo ? "작성 중…" : goodsFor === c.rrdcNo && goods ? "다시 작성" : "이 사례로 물품설명서"}
                        </button>
                      </div>
                    </div>
                    {c.reason && <div className="cls-meta" style={{ marginTop: 4 }}>결정사유: {c.reason.slice(0, 200)}{c.reason.length > 200 ? "…" : ""}</div>}
                  </li>
                ))}
              </ul>

              <h3>미국 CBP 분류사례 (CROSS)</h3>
              <p style={{ margin: "4px 0" }}>
                <a href={k.crossUrl} target="_blank" rel="noreferrer">
                  CBP CROSS에서 “{res.englishQuery || k.hs6}” 검색 ↗
                </a>
              </p>
              <p className="cls-meta">미국 사례는 CBP 사이트가 외부 프로그램의 직접 조회를 허용하지 않아 검색 결과 화면으로 연결합니다. 미국 HTS는 앞 6단위가 HS와 같습니다.</p>
            </div>
          ))}

          {res.candidates.length > 0 && (
            <p className="cls-meta">
              ※ 입력한 품명·용도와 관세청 사례 본문이 겹치는 정도로 후보를 추정한 참고 자료이며, 분류 확정이 아닙니다. 인용 전에 사례 원문과 호의 용어·주·해설서를 확인하세요.
            </p>
          )}
        </section>
      )}

      {goods && (
        <section id="goods" className="cls-card" style={{ marginTop: 24 }}>
          <div className="cls-op-head">
            <h2>품목분류 사전심사 물품설명서 (초안)</h2>
            <button className="cls-btn" onClick={() => void downloadGoods()}>Word 다운로드</button>
          </div>
          <p className="cls-meta">{goodsMode === "ai" ? `참고 사례 ${goodsFor}를 바탕으로 한 AI 초안입니다.` : `참고 사례 ${goodsFor}의 내용을 양식에 옮겨 담은 초안입니다(AI 미사용·무료). “※ 참고 사례” 문구와 “기입 필요” 항목은 인보이스·카탈로그를 보고 직접 고쳐 쓰세요.`} 수정한 내용이 Word에 반영되며, 사진은 Word에서 넣습니다. 호의 용어·해설서 인용은 원문을 확인하세요.</p>
          <GoodsEditor goods={goods} onChange={setGoods} />
        </section>
      )}
    </main>
  );
}

// ── 물품설명서 편집기 (양식 구조: 1. 물품설명서 / 2. 신청인의 분류의견) ──
const BASIC_LABEL: [keyof GoodsDesc["basic"], string][] = [["name", "물품명"], ["spec", "상세 규격"], ["material", "재질"], ["size", "물품 크기"], ["origin", "제조국"]];

function Area({ label, value, onChange, rows = 3 }: { label: string; value: string; onChange: (v: string) => void; rows?: number }) {
  return (
    <label>
      {label}
      <textarea rows={rows} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function SectionList({ title, list, onChange }: { title: string; list: TextSection[]; onChange: (l: TextSection[]) => void }) {
  return (
    <>
      <h3>{title}</h3>
      {list.map((x, i) => (
        <div key={i} style={{ display: "grid", gap: 6, marginBottom: 10 }}>
          <input value={x.heading} onChange={(e) => onChange(list.map((y, j) => (j === i ? { ...y, heading: e.target.value } : y)))} style={{ fontWeight: 600 }} />
          <textarea rows={Math.min(10, Math.max(3, Math.ceil(x.text.length / 70)))} value={x.text} onChange={(e) => onChange(list.map((y, j) => (j === i ? { ...y, text: e.target.value } : y)))} />
        </div>
      ))}
    </>
  );
}

function GoodsEditor({ goods, onChange }: { goods: GoodsDesc; onChange: (g: GoodsDesc) => void }) {
  const up = <K extends keyof GoodsDesc>(k: K) => (v: GoodsDesc[K]) => onChange({ ...goods, [k]: v });
  return (
    <div className="cls-form" style={{ border: 0, padding: 0 }}>
      <label>
        제목 (모델명 포함)
        <input value={goods.title} onChange={(e) => up("title")(e.target.value)} />
      </label>

      <h3>1. 신청물품 정보 · 1) 기본정보</h3>
      {BASIC_LABEL.map(([k, label]) => (
        <label key={k}>
          {label}
          <input value={goods.basic[k]} onChange={(e) => onChange({ ...goods, basic: { ...goods.basic, [k]: e.target.value } })} />
        </label>
      ))}

      <h3>2) 신청물품 형태 및 용도</h3>
      <Area label="형태·용도 (문단은 줄바꿈으로 구분)" value={goods.formUsage} onChange={up("formUsage")} rows={6} />
      <h3>주요 구성요소 표</h3>
      {goods.components.map((c, i) => (
        <div key={i} className="cls-row">
          <input value={c.name} onChange={(e) => up("components")(goods.components.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
          <input value={c.func} onChange={(e) => up("components")(goods.components.map((x, j) => (j === i ? { ...x, func: e.target.value } : x)))} />
        </div>
      ))}
      <SectionList title="구성요소별 상세" list={goods.details} onChange={up("details")} />

      <h3>3) 제조 공정</h3>
      <Area label="공정 흐름" value={goods.processFlow} onChange={up("processFlow")} rows={2} />
      <SectionList title="단계별 설명" list={goods.processSteps} onChange={up("processSteps")} />

      <Area label="4) 제출서류 목록 (한 줄에 하나)" value={goods.documents.join("\n")} onChange={(v) => up("documents")(v.split("\n"))} rows={4} />

      <h3>2. 신청인의 분류의견</h3>
      <Area label="1) 개요" value={goods.opinionOverview} onChange={up("opinionOverview")} rows={4} />
      <SectionList title="2) 신청물품의 분류검토" list={goods.opinionSections} onChange={up("opinionSections")} />
      <label>
        신청 세번
        <input value={goods.proposedHs} onChange={(e) => up("proposedHs")(e.target.value)} />
      </label>

      <h3>3) 관련 분류사례 (UNI-PASS 조회 결과 · 자동 입력)</h3>
      {goods.cases.length === 0 ? (
        <p className="cls-meta">같은 4단위 호의 사례가 없어 표를 생략합니다.</p>
      ) : (
        <ul>
          {goods.cases.map((c, i) => (
            <li key={i}>
              <b>{c.hs}</b> · {c.desc} <span className="cls-meta">{c.ref}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
