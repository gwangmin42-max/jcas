"use client";

import { useState } from "react";
import HsLookup from "@/components/HsLookup";
import type { Analysis, ClassifyInput, ClipCaseRef, Enriched, GoodsDesc, Opinion, TextSection } from "@/lib/classify";

type Result = { input: ClassifyInput; analysis: Analysis; enriched: Enriched[] };
const CONF = { high: "높음", medium: "보통", low: "낮음" } as const;
const EMPTY: ClassifyInput = { name: "", usage: "", material: "", structure: "", spec: "", extra: "" };

export default function ClassifyPage() {
  const [form, setForm] = useState<ClassifyInput>(EMPTY);
  const [res, setRes] = useState<Result | null>(null);
  const [chosen, setChosen] = useState(0);
  const [opinion, setOpinion] = useState<Opinion | null>(null);
  const [loading, setLoading] = useState(false);
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState("");
  // 관세청 UNI-PASS 품목분류사례(품명으로 즉시 조회)와 선택한 사례로 만든 물품설명서
  const [clip, setClip] = useState<{ total: number; items: ClipCaseRef[]; usedQuery?: string } | null>(null);
  const [clipLoading, setClipLoading] = useState(false);
  const [clipError, setClipError] = useState("");
  const [goods, setGoods] = useState<GoodsDesc | null>(null);
  const [goodsFor, setGoodsFor] = useState<string | null>(null); // 작성 중이거나 작성된 사례번호
  const [goodsLoading, setGoodsLoading] = useState(false);
  const [goodsMode, setGoodsMode] = useState<"ai" | "template">("template");

  const set = (k: keyof ClassifyInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });

  async function searchCases() {
    const q = form.name.trim();
    if (!q) {
      setClipError("품명을 입력해 주세요.");
      return;
    }
    setClipLoading(true);
    setClipError("");
    setClip(null);
    setGoods(null);
    setGoodsFor(null);
    try {
      const r = await fetch(`/api/clip?q=${encodeURIComponent(q)}&u=${encodeURIComponent(form.usage.trim())}`);
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error || "사례 조회에 실패했습니다.");
      setClip({ total: j.total, items: j.items, usedQuery: j.usedQuery });
    } catch (err) {
      setClipError(err instanceof Error ? err.message : "사례 조회에 실패했습니다.");
    } finally {
      setClipLoading(false);
    }
  }

  async function makeGoods(c: ClipCaseRef) {
    setGoodsLoading(true);
    setGoodsFor(c.rrdcNo);
    setGoods(null);
    setError("");
    try {
      const extra = [form.usage && `용도: ${form.usage}`, form.material && `재질·성분: ${form.material}`, form.structure && `구조·기능: ${form.structure}`, form.spec && `규격·모델: ${form.spec}`, form.extra].filter(Boolean).join(" / ");
      const r = await fetch("/api/classify/goods", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ productName: form.name, extra, chosen: c, related: clip?.items ?? [] }) });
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

  async function run(e: React.FormEvent) {
    e.preventDefault();
    void searchCases(); // 사례는 AI 분석을 기다리지 않고 바로 보여준다
    setLoading(true);
    setError("");
    setRes(null);
    setOpinion(null);
    setChosen(0);
    try {
      const r = await fetch("/api/classify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "분석에 실패했습니다.");
      setRes(j);
    } catch (err) {
      setError(err instanceof Error ? err.message : "분석에 실패했습니다.");
    } finally {
      setLoading(false);
    }
  }

  async function makeOpinion() {
    if (!res) return;
    setWriting(true);
    setError("");
    try {
      const r = await fetch("/api/classify/opinion", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...res, chosen }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "의견서 작성에 실패했습니다.");
      setOpinion(j.opinion);
      setTimeout(() => document.getElementById("opinion")?.scrollIntoView({ behavior: "smooth" }), 50);
    } catch (err) {
      setError(err instanceof Error ? err.message : "의견서 작성에 실패했습니다.");
    } finally {
      setWriting(false);
    }
  }

  async function download() {
    const r = await fetch("/api/classify/docx", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ opinion }) });
    if (!r.ok) {
      setError("파일 생성에 실패했습니다.");
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(await r.blob());
    a.download = "품목분류_분류의견서.docx";
    a.click();
  }

  const c = res?.analysis.candidates[chosen];
  const en = res?.enriched[chosen];

  return (
    <main className="cls">
      <h1>AI 품목분류</h1>
      <p className="sub">품명과 용도만 대략 적으면 관세청 UNI-PASS에서 비슷한 품목분류사례를 찾아 줍니다. 사례를 고르면 그 사례를 참고해 사전심사 물품설명서를 작성합니다.</p>

      <form className="cls-form" onSubmit={(e) => { e.preventDefault(); void searchCases(); }} style={{ padding: 28, gap: 18 }}>
        <label style={{ fontSize: 15 }}>
          품명
          <input value={form.name} onChange={set("name")} placeholder="예: 도로녹화 카메라" required style={{ fontSize: 20, padding: "16px 18px" }} />
        </label>
        <label style={{ fontSize: 15 }}>
          용도 <span className="cls-meta">(선택 · 사례가 안 나올 때 도움이 됩니다)</span>
          <input value={form.usage} onChange={set("usage")} placeholder="예: 차량 주행 영상 녹화" style={{ fontSize: 18, padding: "14px 18px" }} />
        </label>
        <button className="cls-btn" disabled={clipLoading} style={{ fontSize: 18, padding: "16px 20px" }}>
          {clipLoading ? "찾는 중…" : "유사 분류사례 찾기"}
        </button>
      </form>
      {error && <p className="cls-err">{error}</p>}

      {(clip || clipError || clipLoading) && (
        <section className="cls-card" style={{ marginTop: 20 }}>
          <h2>유사 분류사례 · 관세청 UNI-PASS</h2>
          {clipLoading && <p className="cls-meta">조회 중…</p>}
          {clipError && <p className="cls-err">{clipError}</p>}
          {clip && clip.items.length === 0 && <p className="cls-meta">유사한 품목분류 사례를 찾지 못했습니다. 더 일반적인 표현이나 영문 품명으로 다시 찾아 보세요.</p>}
          {clip && clip.items.length > 0 && clip.usedQuery && clip.usedQuery !== form.name.trim() && <p className="cls-meta">“{form.name.trim()}”로는 사례가 없어 “{clip.usedQuery}”로 찾은 결과입니다.</p>}
          {clip && clip.items.length > 0 && (
            <>
              <p className="cls-meta">
                전체 {clip.total.toLocaleString()}건{clip.total > clip.items.length ? ` 중 상위 ${clip.items.length}건` : ""} · 비슷한 사례의 [물품설명서 작성]을 누르면 그 사례를 참고해 사전심사 물품설명서 초안을 만듭니다.
              </p>
              <ul style={{ listStyle: "none", padding: 0 }}>
                {clip.items.map((c) => (
                  <li key={c.rrdcNo} style={{ borderTop: "1px solid var(--line)", padding: "12px 0" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <b>{c.hs}</b> · {c.name}
                        <div className="cls-meta">{[c.org, c.date, c.rrdcNo].filter(Boolean).join(" · ")}</div>
                      </div>
                      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                        <a href={c.url} target="_blank" rel="noreferrer" className="cls-meta">원문</a>
                        <button type="button" className="cls-btn" style={{ padding: "8px 14px" }} disabled={goodsLoading} onClick={() => void makeGoods(c)}>
                          {goodsLoading && goodsFor === c.rrdcNo ? "작성 중…" : goodsFor === c.rrdcNo && goods ? "다시 작성" : "물품설명서 작성"}
                        </button>
                      </div>
                    </div>
                    {c.desc && <div style={{ fontSize: 13, marginTop: 6 }}>{c.desc.slice(0, 220)}{c.desc.length > 220 ? "…" : ""}</div>}
                    {c.reason && <div className="cls-meta" style={{ marginTop: 4 }}>결정사유: {c.reason.slice(0, 220)}{c.reason.length > 220 ? "…" : ""}</div>}
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      {goods && (
        <section id="goods" className="cls-card" style={{ marginTop: 20 }}>
          <div className="cls-op-head">
            <h2>품목분류 사전심사 물품설명서 (초안)</h2>
            <button className="cls-btn" onClick={() => void downloadGoods()}>Word 다운로드</button>
          </div>
          <p className="cls-meta">{goodsMode === "ai" ? `참고 사례 ${goodsFor}를 바탕으로 한 AI 초안입니다.` : `참고 사례 ${goodsFor}의 내용을 양식에 옮겨 담은 초안입니다(AI 미사용·무료). “※ 참고 사례” 문구와 “기입 필요” 항목은 인보이스·카탈로그를 보고 직접 고쳐 쓰세요.`} 수정한 내용이 Word에 반영되며, 사진은 Word에서 넣습니다. 호의 용어·해설서 인용은 원문을 확인하세요.</p>
          <GoodsEditor goods={goods} onChange={setGoods} />
        </section>
      )}

      <details className="cls-card" style={{ marginTop: 28 }}>
        <summary style={{ cursor: "pointer", fontWeight: 700 }}>고급 기능 · HS코드·세율 조회 / AI 분류 검토(근거·한국·미국 사례·분류의견서)</summary>
        <section className="cls-card">
          <h2>HS·세율·사례 조회</h2>
          <HsLookup
            onPick={(hs) => {
              setForm((f) => ({ ...f, extra: `검토 대상 HS: ${hs.replace(/^(\d{4})(\d{2})(\d{4})$/, "$1.$2-$3")}${f.extra ? " / " + f.extra : ""}` }));
              document.getElementById("ai-form")?.scrollIntoView({ behavior: "smooth" });
            }}
          />
        </section>
  
  
        <h2 className="cls-h2" id="ai-form">AI 품목분류 검토</h2>
        <p className="cls-meta">위에 입력한 품명·용도를 그대로 사용합니다. 아래 항목은 선택이며, 적을수록 정확해지고 물품설명서에도 반영됩니다.</p>
        <form className="cls-form" onSubmit={run}>
          <label>
            재질·성분
            <input value={form.material} onChange={set("material")} placeholder="예: ABS 수지 케이스, 리튬폴리머 배터리" />
          </label>
          <label>
            구조·기능·작동원리
            <textarea rows={3} value={form.structure} onChange={set("structure")} placeholder="예: 블루투스 5.3 수신, 마이크 내장, 충전 케이스 포함" />
          </label>
          <div className="cls-row">
            <label>
              규격·형태
              <input value={form.spec} onChange={set("spec")} placeholder="모델명, 크기, 전압 등" />
            </label>
            <label>
              기타 참고사항
              <input value={form.extra} onChange={set("extra")} placeholder="세트 구성, 수입 형태(부품/완제품) 등" />
            </label>
          </div>
          <button className="cls-btn" disabled={loading || !form.name.trim()}>
            {loading ? "AI 분석 중… (1~2분 소요)" : "AI 품목분류 검토"}
          </button>
        </form>
      </details>

      {res && (
        <section className="cls-res">
          <div className="cls-card">
            <h2>검토 결과</h2>
            <p>{res.analysis.summary}</p>
            {res.analysis.missingInfo.length > 0 && (
              <div className="cls-warn">
                <b>판단에 더 필요한 정보</b>
                <ul>
                  {res.analysis.missingInfo.map((m, i) => (
                    <li key={i}>{m}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="cls-tabs">
            {res.analysis.candidates.map((k, i) => (
              <button key={i} className={i === chosen ? "on" : ""} onClick={() => setChosen(i)}>
                {k.hs6} <small>{k.nameKo}</small>
              </button>
            ))}
          </div>

          {c && (
            <div className="cls-card">
              <h2>
                {c.hs6} {c.nameKo} <span className={`cls-conf ${c.confidence}`}>확신도 {CONF[c.confidence]}</span>
              </h2>
              <h3>판단 근거</h3>
              <ul>
                {c.reasoning.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
              {c.gri.length > 0 && <p className="cls-meta">적용 통칙: {c.gri.join(", ")}</p>}
              {c.excluded && (
                <>
                  <h3>경합 호 비교·유의점</h3>
                  <p>{c.excluded}</p>
                </>
              )}

              <h3>관세율·수입요건 (관세청 UNI-PASS)</h3>
              {en?.verified ? (
                <>
                  <p>
                    <b>{en.verified.hs.replace(/^(\d{4})(\d{2})(\d{4})$/, "$1.$2-$3")}</b> {en.verified.name} · 기본 {en.verified.basic ?? "-"}%
                    {en.verified.wto && ` · WTO ${en.verified.wto}%`}
                  </p>
                  {en.verified.fta.length > 0 && (
                    <details>
                      <summary>협정세율 {en.verified.fta.length}건</summary>
                      <p className="cls-meta">{en.verified.fta.map((f) => `${f.label} ${f.rate}%`).join(" · ")}</p>
                    </details>
                  )}
                  {en.requirements ? (
                    en.requirements.length ? (
                      <ul>
                        {en.requirements.map((r, i) => (
                          <li key={i}>
                            <b>{r.law}</b> · {r.agency} · {r.doc}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="cls-meta">세관장확인 대상 요건 없음</p>
                    )
                  ) : (
                    <p className="cls-meta">{en.requirementsNote}</p>
                  )}
                </>
              ) : (
                <p className="cls-meta">{en?.requirementsNote}</p>
              )}
              {res.analysis.requirementsNote.length > 0 && (
                <>
                  <h3>수입요건 검토 참고</h3>
                  <ul>
                    {res.analysis.requirementsNote.map((x, i) => (
                      <li key={i}>{x}</li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}

          <div className="cls-card">
            <h2>유사 분류사례</h2>
            <h3>한국</h3>
            {res.analysis.koreaCases.length === 0 && (en?.domesticCases.length ?? 0) === 0 && <p className="cls-meta">확인된 사례가 없습니다.</p>}
            <ul>
              {res.analysis.koreaCases.map((x, i) => (
                <li key={`a${i}`}>
                  <CaseItem c={x} />
                </li>
              ))}
              {en?.domesticCases.map((d, i) => (
                <li key={`d${i}`}>
                  {d.title}{" "}
                  <span className="cls-meta">{[d.set, d.no, d.date].filter(Boolean).join(" · ")}</span>
                </li>
              ))}
            </ul>
            <h3>미국 (CBP Rulings)</h3>
            {res.analysis.usCases.length === 0 ? (
              <p className="cls-meta">확인된 사례가 없습니다.</p>
            ) : (
              <ul>
                {res.analysis.usCases.map((x, i) => (
                  <li key={i}>
                    <CaseItem c={x} />
                  </li>
                ))}
              </ul>
            )}
            <p className="cls-meta">※ 사례는 AI 웹검색과 HS BOX 색인으로 수집한 것으로, 인용 전에 원문 확인이 필요합니다.</p>
          </div>

          <div className="cls-card cls-cta">
            <div>
              <b>품목분류 사전심사 대비 분류의견서</b>
              <p className="cls-meta">
                선택한 분류({c?.hs6} {c?.nameKo})를 근거로 의견서 초안을 작성합니다.
              </p>
            </div>
            <button className="cls-btn" onClick={makeOpinion} disabled={writing}>
              {writing ? "작성 중…" : "분류의견서 작성"}
            </button>
          </div>

          {res.analysis.caveats.length > 0 && <p className="cls-meta">※ {res.analysis.caveats.join(" / ")}</p>}
        </section>
      )}

      {opinion && (
        <section id="opinion" className="cls-card cls-op">
          <div className="cls-op-head">
            <h2>{opinion.title}</h2>
            <button className="cls-btn" onClick={download}>
              Word 다운로드
            </button>
          </div>
          <p className="cls-meta">AI 초안입니다. 관세사 검토·수정 후 사용하세요. “(신청인 기재 필요)” 항목은 직접 채워야 합니다.</p>
          <table className="cls-tbl">
            <tbody>
              {opinion.goods.map((g, i) => (
                <tr key={i}>
                  <th>{g.label}</th>
                  <td>{g.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            <b>
              신청 세번: {opinion.proposedHs} {opinion.proposedName}
            </b>
          </p>
          {opinion.sections.map((s, i) => (
            <div key={i}>
              <h3>{s.heading}</h3>
              {s.paragraphs.map((x, j) => (
                <p key={j}>{x}</p>
              ))}
            </div>
          ))}
          {opinion.comparison?.length > 0 && (
            <>
              <h3>경합 호 비교</h3>
              <table className="cls-tbl">
                <tbody>
                  {opinion.comparison.map((x, i) => (
                    <tr key={i}>
                      <th>
                        {x.hs} {x.name}
                      </th>
                      <td>
                        <b>{x.verdict}</b> — {x.reason}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
          {opinion.cases?.length > 0 && (
            <>
              <h3>관련 사례</h3>
              <ul>
                {opinion.cases.map((x, i) => (
                  <li key={i}>
                    [{x.kind}] {x.title} ({x.ref}) — {x.point}
                  </li>
                ))}
              </ul>
            </>
          )}
          <h3>결론</h3>
          <p>{opinion.conclusion}</p>
          {opinion.attachments?.length > 0 && (
            <>
              <h3>첨부 권장 자료</h3>
              <ul>
                {opinion.attachments.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
    </main>
  );
}

function CaseItem({ c }: { c: { title: string; ref?: string; url?: string; summary: string; relevance?: string } }) {
  return (
    <>
      {c.url ? (
        <a href={c.url} target="_blank" rel="noreferrer">
          {c.title}
        </a>
      ) : (
        <b>{c.title}</b>
      )}{" "}
      {c.ref && <span className="cls-meta">{c.ref}</span>}
      <div>
        {c.summary}
        {c.relevance && <span className="cls-meta"> — {c.relevance}</span>}
      </div>
    </>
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
