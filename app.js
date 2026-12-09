(function () {
  const E = window.GiftEngine, S = window.GiftSeed, TODAY = S.TODAY;
  const qs = new URLSearchParams(location.search);
  const GIFT_ON = qs.get("gift") !== "0"; // ?gift=0 = 수정 전 화면(증정 기능 없음) 대조용
  const KEY = GIFT_ON ? "mg_state_v2" : "mg_state_before_v2"; // v2.0: 상태 모양이 바뀌어 v1.3 시안(/v1.3/)과 따로 저장
  const $ = (s, el = document) => el.querySelector(s);
  // 받침 있으면 «이», 없으면 «가» (헬스가 / 운동복이)
  const iga = (w) => { const c = String(w ?? "").trim().slice(-1).charCodeAt(0) - 0xac00; return c >= 0 && c <= 11171 && c % 28 === 0 ? "가" : "이"; };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const won = (n) => Number(n).toLocaleString("ko-KR");
  const ME = "u1";

  let st = load();
  let view = qs.get("v") === "my" ? "admin" : (qs.get("v") || "admin");
  let open = {}; // 관리자 증정 칸 펼침 상태
  let done = null; // 결제 완료 화면 데이터
  // 부가서비스 선택·결제진행에서 고른 상품 (주소 ?buy=p_pt_event:e12&start=2026-11-27 로 바로 열 수 있음)
  let cart = { key: qs.get("buy") || "p_pt_event:e12", start: qs.get("start") || S.START, extras: {} };

  function fresh(exist) { return { exist, data: S.seed({ withGifts: GIFT_ON, withExistingHealth: exist }) }; }
  function load() {
    if (qs.has("reset")) return fresh(qs.get("exist") !== "0");
    try { const v = JSON.parse(localStorage.getItem(KEY)); if (v && v.data) return v; } catch (e) {}
    return fresh(qs.get("exist") !== "0");
  }
  const save = () => localStorage.setItem(KEY, JSON.stringify(st));
  const D = () => st.data;
  const prod = (id) => D().products.find((p) => p.id === id);

  function toast(t) { document.querySelectorAll(".saved").forEach((x) => x.remove()); const d = document.createElement("div"); d.className = "saved"; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 1600); }

  // ───────── 공통 입력 부품 (브라우저 기본 모양 대신 화면과 같은 모양) ─────────
  let csOpen = null; // 열린 선택 상자 id
  const CHEV = `<i class="chev" aria-hidden="true"></i>`;
  // 선택 상자: items=[{v,label,disabled,note}] · attrs = 고르면 실행할 data-act 등
  function cs(id, items, value, attrs, { placeholder = "선택하세요", cls = "", disabled = false } = {}) {
    const cur = items.find((x) => x.v === value);
    const isOpen = csOpen === id && !disabled;
    return `<div class="cs ${cls} ${isOpen ? "open" : ""} ${disabled ? "dis" : ""}" data-cs="${esc(id)}">
      <button type="button" class="cs-b" data-csb="${esc(id)}" ${disabled ? "disabled" : ""} aria-haspopup="listbox" aria-expanded="${isOpen}"><span class="cs-v ${cur ? "" : "ph"}">${esc(cur ? cur.label : placeholder)}</span>${CHEV}</button>
      ${isOpen ? `<ul class="cs-l" role="listbox">${items.map((x) => `<li role="option" aria-selected="${x.v === value}" class="${x.v === value ? "on" : ""} ${x.disabled ? "dis" : ""}" ${x.disabled ? "" : `${attrs} data-v="${esc(x.v)}"`}>${esc(x.label)}${x.note ? `<span class="cs-n">${esc(x.note)}</span>` : ""}</li>`).join("")}</ul>` : ""}
    </div>`;
  }
  const rdb = (on, t, attrs, dis) => `<button type="button" class="rd rdb ${on ? "on" : ""}" ${attrs} ${dis ? "disabled" : ""} role="radio" aria-checked="${on}"><i></i>${t}</button>`;

  // ───────── 관리자 판매설정 ─────────
  const USE_KO = { unlimited: "무제한", period: "기간내", daily: "하루", weekly: "주", monthly: "월" };
  const PAY_KO = { sub: "구독결제", contract: "약정구독결제", normal: "일반결제" };
  const rd = (on, t) => `<span class="rd ${on ? "on" : ""}"><i></i>${t}</span>`;
  const extraName = (x) => `${E.extraLabel(x)}${x.name && x.name.trim() ? ` (${x.kind})` : ""}`;
  const ext = (id) => (D().extras || []).find((x) => x.id === id);

  // 접힌 요약: 멤버십 « / »로, 부가서비스는 « + » 뒤에. 3개 이상이면 멤버십 첫 개 + 부가서비스 첫 개 + «외 n개»
  function giftSummary(p, o) {
    if (!GIFT_ON) return "";
    const ms = E.resolveGifts(D().products, p, o).map((r) => (r.error ? "⚠️ 설정 확인 필요" : `${r.label}${r.gift.periodMode === "same" ? "(구매 기간과 동일)" : ""} · ${r.choice.label}`));
    const xs = E.resolveExtraGifts(D().extras, p, o).map((r) => (r.error ? `⚠️ ${r.error === "증정 대상 부가서비스가 삭제됐습니다" ? "삭제된 부가서비스" : "설정 확인 필요"}` : `${r.label}${r.gift.periodMode === "same" ? "(구매 기간과 동일)" : ""}`));
    const total = ms.length + xs.length;
    if (total <= 2) return [ms.join(" / "), xs.join(" / ")].filter(Boolean).join(" + ");
    const shown = [ms[0], xs[0]].filter(Boolean);
    // 줄여서 안 보이는 줄에 문제가 있으면 요약 끝에 따로 알린다(접힌 채로도 보이게)
    const hiddenBad = ms.slice(1).concat(xs.slice(1)).filter((t) => t.startsWith("⚠️")).length;
    return `${shown.join(" + ")} 외 ${total - shown.length}개${hiddenBad ? ` · ⚠️ 확인 필요 ${hiddenBad}개` : ""}`;
  }

  function periodRow(key, i, g, o, kind) {
    const pre = kind === "x" ? "x" : "g";
    const custom = g.periodMode === "custom";
    return `<div class="row"><span class="k">증정 기간</span><span class="v pm" role="radiogroup">
        ${rdb(!custom, `구매 상품 기간과 동일(${o.period}${o.unit})`, `data-act="${pre}pm" data-k="${key}" data-i="${i}" data-v="same"`)}
        ${rdb(custom, "직접 입력", `data-act="${pre}pm" data-k="${key}" data-i="${i}" data-v="custom"`)}
        ${custom ? `<span class="cust"><input type="text" inputmode="numeric" class="num" value="${esc(g.periodValue || 1)}" data-act="${pre}pv" data-k="${key}" data-i="${i}" aria-label="증정 기간 숫자">
        ${cs(`${pre}pu:${key}:${i}`, ["일", "개월", "년"].map((u) => ({ v: u, label: u })), g.periodUnit === "일" || g.periodUnit === "년" ? g.periodUnit : "개월", `data-act="${pre}pu" data-k="${key}" data-i="${i}"`, { cls: "unit" })}</span>` : ""}
      </span></div>`;
  }

  function giftPanel(p, o) {
    if (!GIFT_ON) return "";
    const key = `${p.id}:${o.id}`;
    if (!E.canGift(p)) {
      return `<div class="gf dis"><div class="gf-h"><button class="sw" disabled aria-label="구매 시 증정(추후 지원)"></button><span class="t">🎁 구매 시 증정</span>
        <span class="sum muted">${PAY_KO[p.payType]}는 자동 증정 추후 지원 — 지금은 회원상세 «수동 증정»을 써 주세요</span></div></div>`;
    }
    o.extraGifts = o.extraGifts || [];
    const total = o.gifts.length + o.extraGifts.length;
    const on = total > 0;
    const isOpen = open[key] ?? false;
    const others = D().products.filter((x) => x.id !== p.id);
    const canDel = total > 1;
    const mItems = o.gifts.map((g, i) => {
      const t = prod(g.targetProductId);
      const ch = t ? E.resolveChoice(t, g.usageKey) : null;
      const val = t && ch ? `${t.id}|${ch.key}` : "";
      // 증정할 멤버십 목록 = (멤버십 · 그 멤버십 가격 줄에 걸린 이용횟수). 이용횟수는 여기서 새로 정할 수 없다.
      const items = others.flatMap((x) => E.usageChoices(x).map((c) => ({ v: `${x.id}|${c.key}`,
        label: `${E.productLabel(x)}${E.productLabel(x) === x.category ? "" : ` (${x.category})`}${x.visible ? "" : " · 감춤"} — 이용횟수 ${c.label}` })));
      return `<div class="gi" data-gi="m${i}">
        ${canDel ? `<button class="del" data-act="gdel" data-k="${key}" data-i="${i}">삭제 ✕</button>` : ""}
        <div class="row"><span class="k">증정할 멤버십</span><span class="v">${cs(`gtgt:${key}:${i}`, items, val, `data-act="gtgt" data-k="${key}" data-i="${i}"`, { cls: "tgt" })}
          ${t ? "" : `<span class="err">증정할 멤버십을 고르세요</span>`}${t && !ch ? `<span class="err">이용횟수가 바뀌었어요 — 다시 고르세요</span>` : ""}</span></div>
        <div class="row"><span class="k">이용횟수</span><span class="v">
          ${ch ? `<span class="lim-ro">${esc(ch.label)}</span><span class="note">${esc(E.productLabel(t))} 판매설정 그대로 · 여기서 바꿀 수 없어요</span>` : `<span class="note">증정할 멤버십을 고르면 그 멤버십의 이용횟수가 그대로 들어가요</span>`}</span></div>
        ${periodRow(key, i, g, o, "m")}
      </div>`;
    }).join("");
    const allX = D().extras || [];
    const xItems = o.extraGifts.map((g, i) => {
      const t = ext(g.targetExtraId);
      const gone = g.targetExtraId && (!t || t.deleted);
      const taken = o.extraGifts.filter((y, j) => j !== i).map((y) => y.targetExtraId);
      const items = allX.filter((x) => !x.deleted).map((x) => ({ v: x.id, label: `${extraName(x)}${x.visible ? "" : " · 감춤"}`, disabled: taken.includes(x.id), note: taken.includes(x.id) ? "이미 골랐어요" : "" }));
      if (gone) items.unshift({ v: g.targetExtraId, label: `(삭제됨) ${t ? extraName(t) : "부가서비스"}`, disabled: true });
      return `<div class="gi xg ${gone ? "bad" : ""}" data-gi="x${i}">
        ${canDel ? `<button class="del" data-act="xdel" data-k="${key}" data-i="${i}">삭제 ✕</button>` : ""}
        <div class="row"><span class="k">증정할 부가서비스</span><span class="v">${cs(`xtgt:${key}:${i}`, items, g.targetExtraId || "", `data-act="xtgt" data-k="${key}" data-i="${i}"`, { cls: "tgt" })}
          ${!g.targetExtraId ? `<span class="err">증정할 부가서비스를 고르세요</span>` : ""}${gone ? `<span class="err">증정 대상 부가서비스가 삭제됐어요 — 다른 걸 고르거나 이 줄을 지우세요</span>` : ""}${t && !t.deleted && !t.visible ? `<span class="note">온라인 판매는 감춤 상태지만 증정은 돼요</span>` : ""}</span></div>
        <div class="row"><span class="k">이용횟수</span><span class="v"><span class="lim-ro">횟수 제한 없음</span><span class="note">부가서비스는 횟수 설정이 없어요</span></span></div>
        ${periodRow(key, i, g, o, "x")}
      </div>`;
    }).join("");
    const noX = !allX.some((x) => !x.deleted);
    return `<div class="gf ${on ? "" : "off"} ${on && isOpen ? "opened" : ""}" data-gf="${key}">
      <div class="gf-h"><button class="sw ${on ? "on" : ""}" data-act="gsw" data-k="${key}" aria-label="구매 시 증정"></button>
        <span class="t">🎁 구매 시 증정</span>
        <span class="sum ${on ? "" : "muted"}">${on ? esc(giftSummary(p, o)) : "꺼짐"}</span>
        ${on ? `<button class="tg" data-act="gtog" data-k="${key}">${isOpen ? "접기 ▲" : "설정 ▼"}</button>` : ""}</div>
      ${on && isOpen ? `<div class="gf-b">${mItems}${xItems}
        <div class="adds"><button class="gadd" data-act="gadd" data-k="${key}" ${o.gifts.length >= 3 ? "disabled" : ""}>+ 증정 멤버십 추가 (최대 3개)</button>
        <button class="gadd" data-act="xadd" data-k="${key}" ${o.extraGifts.length >= 3 || noX || o.extraGifts.length >= allX.filter((x) => !x.deleted).length ? "disabled" : ""}>+ 증정 부가서비스 추가 (최대 3개)</button></div>
        ${noX ? `<p class="note nox">이 시설에 부가서비스 판매설정이 없어요 — 아래 «부가서비스 판매 설정»에서 먼저 만들어 주세요</p>` : ""}</div>` : ""}
    </div>`;
  }

  // 부가서비스 판매 설정(선택) — 형 캡처 12-09 재현. 시안에서는 노출/감추기·삭제만 눌러 볼 수 있음
  let xOpen = {};
  function extrasView() {
    const xs = D().extras || [];
    let no = 0;
    const blocks = xs.map((x) => {
      if (x.deleted) return GIFT_ON ? `<div class="xb gone"><span>(시안) 삭제된 부가서비스 · ${esc(extraName(x))} — 이걸 증정으로 고른 가격 줄에는 경고가 떠요</span><button class="btn sm" data-xrestore="${x.id}">되살리기(시안)</button></div>` : "";
      no++;
      const isOpen = !!xOpen[x.id];
      const shown = x.rows.slice(0, 3);
      return `<section class="xb">
        <div class="blk-h sm">☰ 부가서비스 ${no} <button class="x" data-xdel="${x.id}" aria-label="부가서비스 삭제">✕</button></div>
        <div class="grid2">
          <div class="fld"><span class="lb">부가서비스 선택</span><div class="box">${esc(x.kind)} ${CHEV}</div></div>
          <div class="fld w"><span class="lb">부가서비스 이름 개별 설정(선택)</span><div class="box">${esc(x.name)}</div></div>
        </div>
        ${isOpen ? `<div class="sec"><span class="lb">온라인판매 노출 여부 선택</span><div class="radios">
            ${rdb(x.visible, "노출", `data-xvis="${x.id}" data-v="1"`)}${rdb(!x.visible, "감추기", `data-xvis="${x.id}" data-v="0"`)}</div></div>
          <div class="sec chk"><span class="lb b">온라인 결제시 멤버십 기간과 동일한 기간으로만 결제할 수 있게 제한하려면 체크</span><span class="cb ${x.sameOnly ? "on" : ""}" aria-hidden="true"></span></div>
          <div class="sec"><span class="lb">부가서비스 기간, 가격 설정</span>
          ${shown.map((r) => `<div class="pline xr"><span class="hd">☰</span><span class="inp w-per">${r.period}</span><span class="inp sel w-unit">${r.unit}</span><span class="inp w-pr">${won(r.price)}</span><span class="unit">원</span><span class="xx">✕</span></div>`).join("")}
          ${x.rows.length > shown.length ? `<p class="note more">(시안: 나머지 기간·가격 ${x.rows.length - shown.length}줄 생략)</p>` : ""}
          <button class="btn-o">+ 기간 추가하기</button></div>` : ""}
        <button class="more-b" data-xmore="${x.id}">${isOpen ? "접기" : "눌러서 더보기"} <i class="chev w"></i></button>
      </section>`;
    }).join("");
    return `<div class="xs"><h2>부가서비스 판매 설정(선택)</h2><p class="desc">운동복, 개인락카 등 판매할 부가서비스를 설정합니다.</p>${blocks}
      <button class="btn-p" data-xaddblk="1">+ 부가서비스 추가하기</button></div>`;
  }

  function adminView() {
    const blocks = D().products.map((p, bi) => `
      <section class="blk">
        <div class="blk-h">☰ 입장이용 멤버십 ${bi + 1} <span class="x">✕</span></div>
        <div class="grid2">
          <div class="fld"><span class="lb">멤버십 종목 선택</span><div class="box">${esc(p.category)} ${CHEV}</div></div>
          <div class="fld w"><span class="lb">멤버십 이름 개별 설정(선택)</span><div class="box">${esc(p.name)}</div></div>
        </div>
        <div class="sec"><span class="lb red">온라인판매 노출 여부 선택(admin only)</span><div class="radios">${rd(p.visible, "노출")}${rd(!p.visible, "감추기")}</div></div>
        <div class="sec"><span class="lb">그룹멤버십(여러명 사용가능) 여부 선택</span><div class="radios">${rd(p.group, "그룹멤버십")}${rd(!p.group, "1인멤버십")}</div></div>
        <div class="sec"><span class="lb">이용가능시간 제한 여부 선택</span><div class="radios">${rd(!p.timeLimit, "없음")}${rd(p.timeLimit, "제한")}</div></div>
        <div class="sec"><div class="lb b">멤버십 기간, 이용횟수, 가격설정</div><div class="lb" style="margin-top:8px">결제방식 선택</div>
          <div class="radios">${rd(p.payType === "sub", "구독결제")}${rd(p.payType === "contract", "약정구독결제")}${rd(p.payType === "normal", "일반결제")}</div></div>
        ${p.options.map((o) => `
          <div class="prow" data-row="${p.id}:${o.id}">
            <div class="pline"><span class="hd">☰</span><span class="inp w-per">${o.period}</span><span class="inp sel w-unit">${o.unit}</span>
              <span class="inp sel w-use">${USE_KO[o.usage]}</span><span class="inp w-cnt">${o.usage === "unlimited" ? "-" : o.count}</span><span class="unit">회 이용 가능</span></div>
            <div class="pline b2"><span class="inp w-pr strike">${won(o.listPrice)}</span><span class="unit">원</span><span class="inp w-pr">${won(o.price)}</span><span class="unit">원</span><span class="xx">✕</span></div>
            ${giftPanel(p, o)}
          </div>`).join("")}
      </section>`).join("");
    return `<div class="adm"><h2>멤버십 판매 설정(필수)</h2><p class="desc">판매할 센터 멤버십 종류 및 가격 설정을 합니다. 최소 1개 이상의 멤버십 정보를 입력해주세요.</p>${blocks}${extrasView()}</div>`;
  }

  function findOpt(key) { const [pid, oid] = key.split(":"); const p = prod(pid); return { p, o: p.options.find((x) => x.id === oid) }; }
  const CLICK_ACTS = ["gsw", "gtog", "gadd", "gdel", "xadd", "xdel"];
  function onAdmin(e) {
    const el = e.target.closest("[data-act]"); if (!el) return;
    const act = el.dataset.act, key = el.dataset.k, i = Number(el.dataset.i);
    if (!key) return;
    if (e.type === "click" && el.tagName === "INPUT") return;
    if (e.type !== "click" && CLICK_ACTS.includes(act)) return;
    const { p, o } = findOpt(key);
    o.extraGifts = o.extraGifts || [];
    const val = el.dataset.v ?? el.value;
    const kind = act[0] === "x" ? "x" : "g";
    const g = kind === "x" ? o.extraGifts[i] : o.gifts[i];
    const nextId = (pre) => `${pre}_${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
    if (act === "gsw") {
      if (o.gifts.length || o.extraGifts.length) { o.gifts = []; o.extraGifts = []; }
      else { const t = D().products.find((x) => x.id !== p.id && x.category !== p.category) || D().products.find((x) => x.id !== p.id);
        o.gifts = [{ id: nextId("gr"), targetProductId: t ? t.id : "", periodMode: "same", periodValue: 1, periodUnit: "개월", usageKey: t ? E.usageChoices(t)[0]?.key : "" }]; open[key] = true; }
    } else if (act === "gtog") open[key] = !open[key];
    else if (act === "gadd" && o.gifts.length < 3) o.gifts.push({ id: nextId("gr"), targetProductId: "", periodMode: "same", periodValue: 1, periodUnit: "개월", usageKey: "" });
    else if (act === "xadd" && o.extraGifts.length < 3) {
      const taken = o.extraGifts.map((y) => y.targetExtraId);
      const first = (D().extras || []).find((x) => !x.deleted && !taken.includes(x.id));
      o.extraGifts.push({ id: nextId("xr"), targetExtraId: first ? first.id : "", periodMode: "same", periodValue: 1, periodUnit: "개월" });
    }
    else if (act === "gdel") o.gifts.splice(i, 1);
    else if (act === "xdel") o.extraGifts.splice(i, 1);
    else if (act === "gtgt") { const [tid, uk] = String(val).split("|"); g.targetProductId = tid || ""; g.usageKey = uk || ""; csOpen = null; }
    else if (act === "xtgt") { g.targetExtraId = val || ""; csOpen = null; }
    else if (act === "gpm" || act === "xpm") g.periodMode = val;
    else if (act === "gpv" || act === "xpv") g.periodValue = Math.max(1, parseInt(String(val).replace(/\D/g, ""), 10) || 1);
    else if (act === "gpu" || act === "xpu") { g.periodUnit = val; csOpen = null; }
    else return;
    save(); setTimeout(render); // change→재그리기가 blur 중에 노드를 지우면 오류가 나서 한 박자 늦춘다
  }

  // ───────── 고객 구매 ─────────
  // 카드 띠: 멤버십은 종목명(D4), 부가서비스는 이름. 2개 이상이면 «첫 번째 외 n»
  function giftCardLabel(p, o) {
    const ms = E.resolveGifts(D().products, p, o).filter((r) => !r.error).map((r) => `${r.target.category} ${E.periodLabel(r.per.n, r.per.unit)}`);
    const xs = E.resolveExtraGifts(D().extras, p, o).filter((r) => !r.error).map((r) => r.label);
    const all = ms.concat(xs);
    if (!all.length) return "";
    return all.length > 1 ? `${all[0]} 외 ${all.length - 1}` : all[0];
  }
  function cardHead(p, o) {
    if (o.usage === "period") return [`${o.count}회`, `${o.period}${o.unit}`];
    return [`${o.period}${o.unit}`, `${E.usageLabel(o)} 이용`];
  }
  function cardBody(o) {
    const ev = o.listPrice > o.price;
    let per = "";
    if (o.usage === "period" && o.count > 1) per = `회당 ${won(Math.round(o.price / o.count / 100) * 100)}원`;
    else if (o.unit === "개월" && o.period > 1) per = `월 ${won(Math.round(o.price / o.period))}원`;
    if (!ev && !per) return `<span class="one">${won(o.price)}원</span>`;
    return `${ev ? `<span class="lp">${won(o.listPrice)}원</span>` : ""}<span class="p">${won(o.price)}원</span>${per ? `<span class="big">${per}</span>` : ""}`;
  }
  const NOTICE = {
    p_health: "🎁헬스 2, 5개월 11월 특별상품<br>🎁헬스 6개월, 1년 할인 이벤트!",
    p_pt_event: "⭐1개월 회원권=신규 전용<br>⭐12, 22, 32, 42회 회원권=신규&재등록",
    p_pt: "🔥언제든 레슨 받을 수 있는 기간 제한 없는 PT🔥",
  };
  function shopView() {
    const secs = D().products.filter((p) => p.visible).map((p) => {
      const anyGift = GIFT_ON && p.options.some((o) => giftCardLabel(p, o));
      const cards = p.options.map((o) => {
        const [h1, h2] = cardHead(p, o), ev = o.listPrice > o.price, gl = GIFT_ON ? giftCardLabel(p, o) : "";
        return `<div class="card ${ev ? "ev" : ""}" data-buy="${p.id}:${o.id}">
          ${ev ? `<span class="ebadge">이벤트<br>할인가</span>` : ""}
          <div class="c1">${h1}</div><div class="c2">${h2}</div><div class="c3">${cardBody(o)}</div>
          ${anyGift ? (gl ? `<div class="gift">🎁<span>${esc(gl)} 증정</span></div>` : `<div class="gift empty"></div>`) : ""}
        </div>`;
      }).join("");
      return `<h4>${esc(E.productLabel(p))}</h4><div class="cards">${cards}</div>${NOTICE[p.id] ? `<div class="notice">${NOTICE[p.id]}</div>` : ""}`;
    }).join("");
    return `<div class="phone shop"><div class="ph-top"><span class="bk">‹</span>${esc(S.CENTER)}</div>
      <div class="ins"><i></i>최대 <b>7개월</b> 무이자 할부</div><h3>멤버십 구매</h3>${secs}<div style="height:40px"></div></div>`;
  }

  // ───────── 실결제 화면 재현: 부가서비스 선택(실서버 옛 이름 옵션선택) → 결제진행 (형 캡처 구조 그대로, 증정 줄만 끼워 넣음) ─────────
  const ICON_TAG = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"><path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z"/><circle cx="8" cy="8" r="1.4" fill="currentColor"/></svg>`;
  const ICON_GIFT = (w = 13, sw = 2.4) => `<svg viewBox="0 0 24 24" width="${w}" height="${w}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"><rect x="3" y="8" width="18" height="5" rx="1"/><path d="M5 13v8h14v-8M12 8v13M12 8S10.5 3 7.5 3.8C5.6 4.3 6.5 8 12 8zm0 0s1.5-5 4.5-4.2C18.4 4.3 17.5 8 12 8z"/></svg>`;
  const ICON_LOCK = `<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M7 10V8a5 5 0 0 1 10 0v2h1.5a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1V11a1 1 0 0 1 1-1zm2.5 0h5V8a2.5 2.5 0 0 0-5 0z"/></svg>`;
  const nw = (t) => `<span class="nw">${t}</span>`; // 이용횟수·금액 같은 짧은 표기는 중간에서 안 끊기게

  function checkout(key) {
    const { p, o } = findOpt(key);
    const start = cart.start || S.START;
    const months = o.unit === "개월" ? Number(o.period) : 1;
    const xgifts = GIFT_ON ? E.previewExtraGifts(D(), ME, p, o, start) : [];
    const giftedIds = xgifts.map((g) => g.target.id);
    // 부가서비스 목록 = 판매설정에서 노출 중인 것. 증정으로 들어가는 건 체크 칸을 막고 «증정 포함»(금액 계산은 그대로)
    const forSale = S.EXTRAS.filter((x) => { const t = ext(x.id); return !t || (t.visible && !t.deleted); });
    const extras = forSale.map((x) => { const gifted = giftedIds.includes(x.id); return { ...x, gifted, on: !gifted && !!cart.extras[x.id], price: x.monthly * months }; });
    const extraSum = extras.filter((x) => x.on).reduce((a, x) => a + x.price, 0);
    const list = Number(o.listPrice) + extraSum, sale = Number(o.price) + extraSum, disc = list - sale;
    const gifts = GIFT_ON ? E.previewGifts(D(), ME, p, o, start) : [];
    return { p, o, start, end: E.endOf(start, o.period, o.unit), extras, list, sale, disc, pct: Math.floor((disc / list) * 100),
      point: Math.round(sale * S.POINT_RATE), gifts, xgifts };
  }
  const giftName = (g) => E.productLabel(g.target);
  const giftShort = (g) => `${g.target.category} ${E.periodLabel(g.per.n, g.per.unit)}`; // 혜택 줄은 종목명(D4)
  const xName = (g) => E.extraLabel(g.target);

  function rxHead(title) {
    return `${qs.has("clean") ? `<div class="sb"><b>1:12</b><span>▮▮▮▮ LTE ▭</span></div>` : ""}<div class="rx-hd"><span class="rx-bk" data-go="${title === "부가서비스 선택" ? "shop" : "opt"}"></span><h1>${title}</h1></div>`;
  }
  function rxBar(c, label, btn, act) {
    return `<div class="rx-bar">
      ${c.disc > 0 ? `<div class="b1"><s>${won(c.list)}원</s><span class="pill">${won(c.disc)}원 할인 · ${c.pct}%↓</span></div>` : ""}
      <div class="b2"><span class="${label === "합계총액" ? "pk" : ""}">${label}</span><b>${won(c.sale)}<small>원</small></b></div>
      <div class="b3"><i>P<sup>+</sup></i>결제하면 <b>${won(c.point)}P</b> 적립돼요</div>
      <button class="rx-btn" ${act}>${btn}</button></div>`;
  }

  function optView() {
    const c = checkout(cart.key);
    const { p, o } = c;
    const gifts = c.gifts.map((g) => `<div class="rx-row gift" data-gift="${g.target.id}">
        <span class="ic g">${ICON_GIFT()}</span>
        <div class="gx"><div class="g1"><span class="gt">함께 드려요</span> · <span class="gn">${esc(giftName(g))} ${nw(E.periodLabel(g.per.n, g.per.unit) + " ·")}</span> ${nw(`<span class="lim">${esc(g.choice.label)}</span>`)}</div>
          <div class="g2">${g.start} ~ ${g.end}</div>
          ${g.chained ? `<div class="g2 ch">보유 중인 ${esc(g.target.category)}(~${g.after})${iga(g.target.category)} 끝난 다음 날부터 시작해요</div>` : ""}
          <div class="lock">${ICON_LOCK}결제하면 자동으로 함께 들어가요 · 뺄 수 없어요</div></div>
        <span class="z">0원</span></div>`).join("") + c.xgifts.map((g) => `<div class="rx-row gift" data-xgift="${g.target.id}">
        <span class="ic g">${ICON_GIFT()}</span>
        <div class="gx"><div class="g1"><span class="gt">함께 드려요</span> · <span class="gn">${esc(xName(g))} ${nw(E.periodLabel(g.per.n, g.per.unit) + " ·")}</span> ${nw(`<span class="lim">${E.NO_LIMIT}</span>`)}</div>
          <div class="g2">${g.start} ~ ${g.end}</div>
          ${g.chained ? `<div class="g2 ch">보유 중인 ${esc(g.target.kind)}(~${g.after})${iga(g.target.kind)} 끝난 다음 날부터 시작해요</div>` : ""}
          <div class="lock">${ICON_LOCK}결제하면 자동으로 함께 들어가요 · 뺄 수 없어요</div></div>
        <span class="z">0원</span></div>`).join("");
    const ex = c.extras.map((x, i) => x.gifted ? `<div class="rx-ex ${i ? "bt" : ""} gifted" data-extra-gifted="${x.id}">
        <div class="h"><i class="gi-ic">${ICON_GIFT(13)}</i><span class="n">${x.name}</span><span class="s pk">증정 포함</span></div>
        <div class="obox"><span>${o.period}${o.unit} · 증정으로 함께 들어가요</span><span>0원</span></div>
        <div class="lock">${ICON_LOCK}증정으로 들어가서 따로 고를 수 없어요</div></div>` : `<div class="rx-ex ${i ? "bt" : ""}">
        <label class="h"><input type="checkbox" data-extra="${x.id}" ${x.on ? "checked" : ""}><i></i><span class="n">${x.name}</span><span class="s">${x.on ? "선택함" : "선택 안 함"}</span></label>
        <div class="obox"><span>${o.period}${o.unit} · 멤버십과 동일</span><span>${won(x.price)}원</span></div>
        <div class="lock">${ICON_LOCK}멤버십 기간과 같은 기간만 선택할 수 있어요</div></div>`).join("");
    const nOn = c.extras.filter((x) => x.on).length;
    return `<div class="phone rx">${rxHead("부가서비스 선택")}<div class="rx-body">
      <div class="rx-row ms"><span class="k">멤버십</span>
        <span class="v"><span class="nm">${esc(E.productLabel(p))}</span>${GIFT_ON ? `<span class="lim">${nw(esc(E.usageLabel(o)))}</span>` : ""}</span>
        <span class="pr">${o.listPrice > o.price ? `<s>${won(o.listPrice)}원</s>` : ""}<b>${won(o.price)}원</b></span></div>
      ${o.listPrice > o.price ? `<div class="rx-row ev"><span class="ic t">${ICON_TAG}</span><span class="et">이벤트 할인</span><span class="pill">${won(o.listPrice - o.price)}원 할인 · ${Math.floor(((o.listPrice - o.price) / o.listPrice) * 100)}%↓</span></div>` : ""}
      ${gifts}
      <div class="rx-row"><span class="k">이용기간</span><span class="v d">${c.start} ~ ${c.end}</span></div>
      <div class="rx-exh"><b>부가서비스</b><span>${nOn ? `${nOn}개 선택` : "선택 안 함"}</span></div>
      <p class="rx-exd">체크해서 부가서비스를 넣거나 뺄 수 있어요</p>
      ${ex}
    </div>${rxBar(c, "합계총액", "선택완료", `data-go="pay"`)}</div>`;
  }

  function payView() {
    const c = checkout(cart.key);
    const { p, o } = c;
    const title = `${E.productLabel(p)} ${o.period}${o.unit}`;
    const ticketGifts = c.gifts.map((g) => `<div class="tg">${ICON_GIFT(13)}<span>${esc(giftName(g))} ${nw(E.periodLabel(g.per.n, g.per.unit) + " 증정 ·")} ${nw(esc(g.choice.label) + " · 0원")}</span></div>`).join("")
      + c.xgifts.map((g) => `<div class="tg">${ICON_GIFT(13)}<span>${esc(xName(g))} ${nw(E.periodLabel(g.per.n, g.per.unit) + " 증정 ·")} ${nw(E.NO_LIMIT + " · 0원")}</span></div>`).join("");
    const items = [
      `<div class="it"><div class="t">${esc(title)}</div><div class="r"><span>${c.start} ~ ${c.end}</span><b>${won(o.listPrice)}원</b></div>${GIFT_ON ? `<div class="u">이용횟수 ${nw(esc(E.usageLabel(o)))}</div>` : ""}</div>`,
      ...c.gifts.map((g) => `<div class="it gi2"><div class="t"><span class="chipg">${ICON_GIFT(11)}증정</span>${esc(giftName(g))} ${nw(E.periodLabel(g.per.n, g.per.unit))}</div>
        <div class="r"><span>${g.start} ~ ${g.end}</span><b>0원</b></div><div class="u">이용횟수 ${nw(esc(g.choice.label))} · 결제하면 자동으로 들어가요</div>
        ${g.chained ? `<div class="u ch">보유 중인 ${esc(g.target.category)}(~${g.after})${iga(g.target.category)} 끝난 다음 날부터</div>` : ""}</div>`),
      ...c.xgifts.map((g) => `<div class="it gi2"><div class="t"><span class="chipg">${ICON_GIFT(11)}증정</span>${esc(xName(g))} ${nw(E.periodLabel(g.per.n, g.per.unit))}</div>
        <div class="r"><span>${g.start} ~ ${g.end}</span><b>0원</b></div><div class="u">${E.NO_LIMIT} · 결제하면 자동으로 들어가요</div>
        ${g.chained ? `<div class="u ch">보유 중인 ${esc(g.target.kind)}(~${g.after})${iga(g.target.kind)} 끝난 다음 날부터</div>` : ""}</div>`),
      ...c.extras.filter((x) => x.on).map((x) => `<div class="it"><div class="t">${x.name} ${o.period}${o.unit}</div><div class="r"><span>${c.start} ~ ${c.end}</span><b>${won(x.price)}원</b></div></div>`),
    ].join("");
    const benefitNames = c.gifts.map(giftShort).concat(c.xgifts.map((g) => `${xName(g)} ${E.periodLabel(g.per.n, g.per.unit)}`));
    const giftBenefit = benefitNames.length ? ` <span class="nw">+ <em class="gfb">${(benefitNames.length > 2 ? `${benefitNames[0]} 외 ${benefitNames.length - 1}개` : benefitNames.join(" · "))
      .split(" ").map(esc).join(" ")} 증정</em></span>` : "";
    return `<div class="phone rx pay">${rxHead("결제진행")}<div class="rx-body">
      <div class="rx-row"><span class="k b">이용센터</span><span class="v b">${esc(S.CENTER)}</span></div>
      <div class="rx-row tk"><span class="k b">이용권</span><span class="v"><span class="b">${esc(title)}</span>${GIFT_ON ? `<span class="tu">${nw(esc(E.usageLabel(o)))}</span>` : ""}${ticketGifts}</span></div>
      <div class="rx-row"><span class="k b">이용기간</span><span class="v d">${c.start} ~ ${c.end}</span></div>
      <div class="rx-hist"><div class="h">결제내역</div>${items}</div>
      <div class="rx-row sum"><span class="k g">상품 금액</span><b>${won(c.list)}원</b></div>
      <div class="rx-row"><span class="k b">쿠폰</span><span class="rt">적용가능 쿠폰 0장</span></div>
      <div class="rx-in"><div class="k b">쿠폰 코드</div><div class="f"><input placeholder="쿠폰 코드 입력" aria-label="쿠폰 코드"><button>코드확인</button></div></div>
      <div class="rx-in pt"><div class="hh"><span class="k b">포인트</span><span class="pv">90,372,373 P</span></div><div class="f"><input placeholder="0 원" aria-label="포인트"><button>전액사용</button></div></div>
      ${c.disc > 0 ? `<div class="rx-disc"><div class="h">할인 내역</div>
        <div class="l"><span class="ic t">${ICON_TAG}</span><span class="et">이벤트 할인</span><b>-${won(c.disc)}원</b></div>
        <div class="tot"><b>총 <em>${won(c.disc)}원</em> 아꼈어요</b><span>${won(c.list)}원에서 ${c.pct}% 할인</span></div></div>` : ""}
      <div class="rx-ben">${ICON_GIFT(19, 1.8)}<p><span class="g">이번 결제 혜택</span> ${c.disc > 0 ? `<em class="pk">할인 ${won(c.disc)}원</em> + ` : ""}<em class="gr">적립 ${won(c.point)}P</em>${giftBenefit}</p></div>
      <p class="rx-note">※ 포인트로 결제한 금액은 적립에서 제외돼요</p>
      <div class="rx-hr"></div>
      <div class="rx-pm"><b>결제수단 선택</b>${["신용카드", "카드 간편결제", "Npay"].map((t, i) => `<label><input type="radio" name="pm" ${i ? "" : "checked"}><i></i>${t}</label>`).join("")}</div>
      <p class="rx-agree">※ 주문 내용을 확인하였으며, <u>환불규정, 서비스 이용약관</u> 및 결제에 동의합니다.</p>
    </div>${rxBar(c, "최종 결제금액", "결제하기", `data-pay="${cart.key}"`)}</div>`;
  }

  function pay(key) {
    const { p, o } = findOpt(key);
    const c = checkout(key);
    const r = E.completePayment(D(), { memberId: ME, productId: p.id, optionId: o.id, start: cart.start || S.START, today: TODAY,
      extras: c.extras.filter((x) => x.on).map((x) => ({ id: x.id, name: x.name, price: x.price })) });
    save();
    done = { r, p, o };
    view = "done"; render(); scrollTo(0, 0);
  }

  function giftLines(list) {
    return list.map((g) => `<div class="gl">🎁 <b>${esc(g.name)} ${esc(g.perLabel)}</b> · ${esc(E.usageLabel(g))} <span class="z">0원</span><br>
      <span class="d">${g.start} ~ ${g.end}</span>
      ${g.gift.chainedAfter ? `<br><span class="chain">보유 중인 ${esc(g.category)}(~${g.gift.chainedAfter})${iga(g.category)} 끝난 다음 날부터 시작해요</span>` : ""}</div>`).join("");
  }
  function doneView() {
    const { r, p, o } = done;
    const res = E.resolveGifts(D().products, p, o).filter((x) => !x.error);
    const gifts = r.gifts.map((g) => { const x = res.find((y) => y.target.id === g.productId); return { ...g, perLabel: x ? E.periodLabel(x.per.n, x.per.unit) : "" }; });
    const xres = E.resolveExtraGifts(D().extras, p, o).filter((x) => !x.error);
    const xg = (r.extraGifts || []).map((g) => { const x = xres.find((y) => y.target.id === g.extraId); return { ...g, perLabel: x ? E.periodLabel(x.per.n, x.per.unit) : "" }; });
    const xLines = xg.map((g) => `<div class="gl">🎁 <b>${esc(g.name)} ${esc(g.perLabel)}</b> · ${E.NO_LIMIT} <span class="z">0원</span><br>
      <span class="d">${g.start} ~ ${g.end}</span>
      ${g.gift.chainedAfter ? `<br><span class="chain">보유 중인 ${esc(g.kind)}(~${g.gift.chainedAfter})${iga(g.kind)} 끝난 다음 날부터 시작해요</span>` : ""}</div>`).join("");
    // 이 결제로 받은 부가서비스: 돈 내고 산 것(금액) + 증정(«증정» 표시·0원). 하나도 없으면 줄 자체를 안 그림
    const paidX = (D().extraItems || []).filter((x) => x.paymentId === r.payment.id && x.source === "purchase");
    const xRows = paidX.map((x) => `<span class="xl"><span class="xn">${esc(x.name)} · ${nw(`${o.period}${o.unit} · ${won(x.price)}원`)}</span></span>`)
      .concat(xg.map((g) => `<span class="xl"><span class="chipg">증정</span><span class="xn">${esc(g.name)} · ${nw(`${esc(g.perLabel)} · 0원`)}</span></span>`)).join("");
    const gTitle = gifts.length && xg.length ? "증정 멤버십·부가서비스가 함께 발급됐어요" : xg.length ? "증정 부가서비스가 함께 발급됐어요" : "증정 멤버십이 함께 발급됐어요";
    return `<div class="phone"><div class="ph-top">결제 완료</div><div class="done">
      <div class="ok">✓</div><h5>결제가 완료됐어요</h5><p class="sub">${esc(r.payment.title)} · ${won(r.payment.amount)}원</p>
      <div class="kv" style="margin-top:22px"><span class="k">구매 멤버십</span><span class="v">${esc(E.productLabel(p))}<br><span style="font-weight:400;color:#6B7280;font-size:12.5px">${r.purchase.start} ~ ${r.purchase.end} · ${esc(E.usageLabel(r.purchase))}</span></span></div>
      ${xRows ? `<div class="kv xk"><span class="k">부가서비스</span><span class="v">${xRows}</span></div>` : ""}
      ${gifts.length || xg.length ? `<div class="gbox"><div class="gt">🎁 ${gTitle}</div>${giftLines(gifts)}${xLines}</div>` : ""}
      <button class="paybtn" data-go="shop">확인</button>
    </div></div>`;
  }

  // ───────── 관리자 ─────────
  const sourceChip = (m) => m.source === "gift_auto" ? `<span class="chip gift">🎁 ${esc(m.gift.sourceCategory)} 구매 증정</span>`
    : m.source === "gift_manual" ? `<span class="chip man">수동 증정</span>` : `<span class="chip">구매</span>`;
  const stChip = (s) => `<span class="chip st-${s}">${E.STATUS_KO[s]}</span>`;
  const usageTxt = (m) => E.usageLabel(m);
  // 회원상세용: 제한 + 지금 창에서 쓴 횟수
  function usageNow(m) {
    const u = E.usageState(m, TODAY > m.start ? TODAY : m.start);
    if (m.status === "revoked" && m.revokeUsage) return `${u.label} · 회수 전 ${m.revokeUsage.used}회 사용`;
    if (m.status === "scheduled") return `${u.label} · ${m.start}부터`;
    if (!["active"].includes(m.status)) return `${u.label} · ${u.used}회 사용`;
    if (!u.limited) return `${u.label} · 지금까지 ${u.used}회 이용`;
    if (m.usage === "period") return `${u.label} · ${u.inWin}회 사용 · ${u.left}회 남음`;
    return `${u.label} · ${u.win} ${u.inWin}/${m.count}회 사용`;
  }

  function memberView() {
    const u = D().members[0];
    const ms = D().memberships.filter((m) => m.memberId === u.id);
    const pays = D().payments.filter((p) => p.memberId === u.id);
    const logs = D().logs.filter((l) => l.memberId === u.id);
    const xis = (D().extraItems || []).filter((m) => m.memberId === u.id);
    const dead = (s) => !["active", "scheduled", "paid"].includes(s);
    return `<div class="ad2"><h2>회원 상세 · ${esc(u.name)}</h2><p class="mi">${u.phone} · ${esc(S.CENTER)}</p>
      <h3>보유 멤버십 <button class="btn" data-manual="1">+ 수동 증정</button></h3>
      <div class="tw"><table><thead><tr><th>멤버십</th><th>구분</th><th>기간</th><th>이용횟수</th><th>금액</th><th>상태</th><th>출처</th></tr></thead><tbody>
      ${ms.map((m) => `<tr class="${dead(m.status) ? "dead" : ""}"><td><b>${esc(m.name)}</b></td><td>${sourceChip(m)}</td><td>${m.start} ~ ${m.end}</td><td><b>${esc(usageTxt(m))}</b><br><span class="src">${esc(usageNow(m).split(" · ").slice(1).join(" · "))}</span>${["active", "scheduled"].includes(m.status) ? `<br><button class="btn sm" data-use="${m.id}" title="시안 조작: 그 멤버십 첫 이용 가능일(오늘 또는 시작일)에 입장 1회 기록">입장 +1 (시안)</button>` : ""}</td>
        <td>${m.price ? won(m.price) + "원" : "0원"}</td><td>${stChip(m.status)}</td>
        <td>${m.source === "gift_auto" ? `<span class="src">결제 ${esc(m.gift.paymentId)}<br>${esc(m.gift.sourceTitle)}${m.gift.chainedAfter ? `<br>기존 ${esc(m.category)} 종료(${m.gift.chainedAfter}) 다음 날 시작` : ""}${m.status === "revoked" ? `<br>${m.revokedAt} 회수 · ${esc(m.revokeReason)}${m.revokeUsage ? ` · 회수 전 ${m.revokeUsage.used}회 사용(${esc(E.usageLabel(m))})` : ""}` : ""}</span>` : m.paymentId ? `<span class="src">결제 ${esc(m.paymentId)}</span>` : `<span class="src">관리자 수동</span>`}</td></tr>`).join("")}
      </tbody></table></div>
      <h3>부가서비스</h3>
      <div class="tw"><table><thead><tr><th>부가서비스</th><th>구분</th><th>기간</th><th>이용횟수</th><th>금액</th><th>상태</th><th>출처</th></tr></thead><tbody>
      ${xis.map((m) => `<tr class="${dead(m.status) ? "dead" : ""}" data-xi="${m.id}"><td><b>${esc(m.name)}</b>${m.kind === "개인락카" ? `<br><span class="src">락카 번호 ${m.lockerNo ? esc(m.lockerNo) + "번" : "— 락카 관리 기능에서 배정(수동·자동)"}</span>` : ""}</td><td>${sourceChip(m)}</td><td>${m.start} ~ ${m.end}</td><td>${E.NO_LIMIT}</td>
        <td>${m.price ? won(m.price) + "원" : "0원"}</td><td>${stChip(m.status)}</td>
        <td>${m.source === "gift_auto" ? `<span class="src">결제 ${esc(m.gift.paymentId)}<br>${esc(m.gift.sourceTitle)}${m.gift.chainedAfter ? `<br>기존 ${esc(m.kind)} 종료(${m.gift.chainedAfter}) 다음 날 시작` : ""}${m.status === "revoked" ? `<br>${m.revokedAt} 회수 · ${esc(m.revokeReason)}${m.revokeAssign ? ` · ${esc(m.revokeAssign)}번 비움` : ""}` : ""}</span>` : `<span class="src">결제 ${esc(m.paymentId)}</span>`}</td></tr>`).join("") || `<tr><td colspan="7" class="empty">부가서비스 없음</td></tr>`}
      </tbody></table></div>
      <h3>결제 내역</h3>
      <div class="tw"><table><thead><tr><th>결제번호</th><th>결제일</th><th>상품</th><th>금액</th><th>상태</th><th>증정</th><th></th></tr></thead><tbody>
      ${pays.map((p) => { const gs = D().memberships.filter((m) => m.source === "gift_auto" && m.gift.paymentId === p.id)
          .concat((D().extraItems || []).filter((m) => m.source === "gift_auto" && m.gift.paymentId === p.id));
        return `<tr class="${dead(p.status) ? "dead" : ""}"><td>${esc(p.id)}</td><td>${p.paidAt}</td><td>${esc(p.title)}</td><td>${won(p.amount)}원</td><td>${stChip(p.status)}</td>
        <td>${gs.map((g) => `${esc(g.name)} ${stChip(g.status)}`).join("<br>") || "-"}</td>
        <td>${p.status === "paid" ? `<button class="btn red" data-refund="${p.id}">환불·취소</button>` : ""}</td></tr>`; }).join("")}
      </tbody></table></div>
      <h3>증정 기록</h3><ul class="log">${logs.slice().reverse().map((l) => `<li class="${l.type}"><b>${{ gift_grant: "자동 발급", gift_revoke: "자동 회수", gift_skip: "건너뜀", manual: "수동 증정" }[l.type]}</b>${l.at} · ${esc(l.text)}</li>`).join("") || `<li>기록 없음</li>`}</ul>
    </div>`;
  }

  function refundModal(pid) {
    rfPid = pid;
    const p = D().payments.find((x) => x.id === pid);
    const pv = E.refundPreview(D(), pid);
    const gs = pv.memberships, xs = pv.extras;
    const what = gs.length && xs.length ? "증정 멤버십·부가서비스" : xs.length ? "증정 부가서비스" : "증정 멤버십";
    $("#modal").innerHTML = `<div class="dim c" data-close="1"><div class="mdl"><h5>환불·취소</h5>
      <p>${esc(p.title)} · ${won(p.amount)}원</p>
      <div class="mi">처리 구분<div class="seg" role="radiogroup">${["환불", "결제취소"].map((t) => `<button type="button" class="${rfReason === t ? "on" : ""}" data-rfr="${t}" role="radio" aria-checked="${rfReason === t}">${t}</button>`).join("")}</div></div>
      ${gs.length || xs.length ? `<div class="warn">이 결제로 자동 발급된 ${what}도 함께 회수됩니다.<br>${gs.map((g) => `🎁 <b>${esc(g.name)}</b> ${g.start}~${g.end} (${E.STATUS_KO[g.status]} · 이용횟수 ${esc(E.usageLabel(g))} 중 ${(g.uses || []).length}회 사용)`)
        .concat(xs.map((g) => `🎁 <b>${esc(g.name)}</b> ${g.start}~${g.end} (${E.STATUS_KO[g.status]} · ${E.NO_LIMIT}${g.lockerNo ? ` · ${esc(g.lockerNo)}번 비움` : ""})`)).join("<br>")}<br><span class="mi">${gs.length ? "사용 횟수는 회수 기록에 남습니다." : "회수 내용은 증정 기록에 남습니다."}</span></div>` : ""}
      <div class="acts"><button class="btn" data-close="1">닫기</button><button class="btn pri" data-dorefund="${pid}">확인</button></div></div></div>`;
  }

  let rfPid = null;
  let mn = { p: "p_health", s: TODAY, n: "1" }, rfReason = "환불";
  // 날짜 고르기: 브라우저 기본 날짜 칸 대신 하루씩 앞뒤로 (시안 범위 오늘~+60일)
  function dateStep(id, v) {
    return `<span class="dstep" data-ds="${id}"><button type="button" data-dsb="${id}" data-d="-1" aria-label="하루 앞" ${v <= TODAY ? "disabled" : ""}>‹</button><b>${v}</b><button type="button" data-dsb="${id}" data-d="1" aria-label="하루 뒤">›</button></span>`;
  }
  function manualModal() {
    $("#modal").innerHTML = `<div class="dim c" data-close="1"><div class="mdl mn"><h5>수동 증정 (기존 기능 그대로)</h5>
      <div class="mi">멤버십${cs("mn-p", D().products.map((p) => ({ v: p.id, label: E.productLabel(p) })), mn.p, `data-mnp="1"`, { cls: "full" })}</div>
      <div class="mi">시작일${dateStep("mn-s", mn.s)}</div>
      <label class="mi">기간(개월)<input type="text" inputmode="numeric" id="mn-n" value="${esc(mn.n)}" class="num full"></label>
      <div class="acts"><button class="btn" data-close="1">닫기</button><button class="btn pri" data-domanual="1">증정</button></div></div></div>`;
  }

  function salesView() {
    const v = E.sales(D());
    return `<div class="ad2"><h2>매출 (11월 · ${esc(S.CENTER)})</h2>
      <div class="tiles" style="margin-top:16px">
        <div class="tile"><div class="k">결제 매출</div><div class="v">${won(v.gross)}원</div></div>
        <div class="tile"><div class="k">환불·취소</div><div class="v">-${won(v.refund)}원</div></div>
        <div class="tile"><div class="k">순매출</div><div class="v">${won(v.net)}원</div></div>
        <div class="tile g"><div class="k">자동 증정 발급 (매출 제외)</div><div class="v">${v.giftCount + v.extraGiftCount}건 · 0원</div><div class="s">멤버십 ${v.giftCount}건 · 부가서비스 ${v.extraGiftCount}건</div></div>
      </div>
      <p class="hint">증정 멤버십·부가서비스는 결제가 없는 0원 발급이라 매출·정산·수수료 집계에 들어가지 않습니다. 건수만 따로 셉니다.</p>
      <h3>결제 목록</h3><div class="tw"><table><thead><tr><th>결제번호</th><th>결제일</th><th>상품</th><th>금액</th><th>상태</th></tr></thead><tbody>
      ${D().payments.map((p) => `<tr><td>${esc(p.id)}</td><td>${p.paidAt}</td><td>${esc(p.title)}</td><td>${won(p.amount)}원</td><td>${stChip(p.status)}</td></tr>`).join("")}
      </tbody></table></div></div>`;
  }

  // ───────── 공통 ─────────
  function render() {
    document.querySelectorAll("#nav a").forEach((a) => a.classList.toggle("on", a.dataset.v === view || (["done", "opt", "pay"].includes(view) && a.dataset.v === "shop")));
    const ex = $("#o-exist"); ex.classList.toggle("on", !!st.exist); ex.setAttribute("aria-checked", String(!!st.exist));
    $("#o-start-w").innerHTML = dateStep("o-start", cart.start);
    if (view === "done" && !done) view = "shop";
    const V = { admin: adminView, shop: shopView, opt: optView, pay: payView, done: doneView, member: memberView, sales: salesView }[view] || adminView;
    $("#app").innerHTML = V();
    document.body.dataset.view = view;
  }
  const rerenderModal = () => { if ($("#modal .mdl.mn")) manualModal(); else if (rfPid && $("#modal .mdl")) refundModal(rfPid); };

  document.addEventListener("click", (e) => {
    const t = e.target;
    // 선택 상자 열고 닫기 (바깥 누르면 닫힘)
    const csb = t.closest("[data-csb]");
    if (csb) { csOpen = csOpen === csb.dataset.csb ? null : csb.dataset.csb; if ($("#modal .mdl")) rerenderModal(); else render(); return; }
    if (csOpen && !t.closest(".cs-l")) { csOpen = null; if ($("#modal .mdl")) rerenderModal(); else render(); if (!t.closest("[data-act],[data-go],[data-buy],#nav a,[data-close]")) return; }
    const mnp = t.closest("[data-mnp]"); if (mnp) { mn.p = mnp.dataset.v; csOpen = null; manualModal(); return; }
    const dsb = t.closest("[data-dsb]"); if (dsb) {
      const id = dsb.dataset.dsb, d = Number(dsb.dataset.d);
      if (id === "o-start") { const v = E.addDays(cart.start, d); cart.start = v < TODAY ? TODAY : v; render(); }
      else { const v = E.addDays(mn.s, d); mn.s = v < TODAY ? TODAY : v; manualModal(); }
      return;
    }
    const rfr = t.closest("[data-rfr]"); if (rfr) { rfReason = rfr.dataset.rfr; refundModal(rfPid); return; }
    const nav = t.closest("#nav a"); if (nav) { view = nav.dataset.v; done = null; render(); scrollTo(0, 0); return; }
    if (t.dataset.close && (t.classList.contains("dim") ? t === e.target : true)) { $("#modal").innerHTML = ""; rfPid = null; return; }
    const buy = t.closest("[data-buy]"); if (buy) { cart = { ...cart, key: buy.dataset.buy, extras: {} }; view = "opt"; render(); scrollTo(0, 0); return; }
    const use = t.closest("[data-use]"); if (use) {
      const m = D().memberships.find((x) => x.id === use.dataset.use);
      const r = E.recordUse(m, TODAY > m.start ? TODAY : m.start);
      save(); render(); toast(r.ok ? `입장 1회 기록 · ${E.usageLabel(m)}` : `막힘 — ${r.why}`); return;
    }
    const pb = t.closest("[data-pay]"); if (pb) return pay(pb.dataset.pay);
    const go = t.closest("[data-go]"); if (go) { view = go.dataset.go; done = null; render(); scrollTo(0, 0); return; }
    const rf = t.closest("[data-refund]"); if (rf) { rfReason = "환불"; return refundModal(rf.dataset.refund); }
    const drf = t.closest("[data-dorefund]"); if (drf) {
      const r = E.refundPayment(D(), drf.dataset.dorefund, { today: TODAY, reason: rfReason });
      save(); $("#modal").innerHTML = ""; rfPid = null; render(); toast(`처리 완료 · 증정 ${r.revoked.length + (r.revokedExtras || []).length}건 회수`); return;
    }
    // 부가서비스 판매설정 (시안 조작: 더보기·노출/감추기·삭제·되살리기)
    const xm = t.closest("[data-xmore]"); if (xm) { xOpen[xm.dataset.xmore] = !xOpen[xm.dataset.xmore]; render(); return; }
    const xv = t.closest("[data-xvis]"); if (xv) { ext(xv.dataset.xvis).visible = xv.dataset.v === "1"; save(); render(); toast(xv.dataset.v === "1" ? "노출로 바꿨어요" : "감추기로 바꿨어요 — 증정은 그대로 돼요"); return; }
    const xd = t.closest("[data-xdel]"); if (xd) { ext(xd.dataset.xdel).deleted = true; save(); render(); toast("(시안) 부가서비스를 삭제했어요 — 증정 줄에 경고가 떠요"); return; }
    const xr = t.closest("[data-xrestore]"); if (xr) { ext(xr.dataset.xrestore).deleted = false; save(); render(); toast("되살렸어요"); return; }
    if (t.closest("[data-xaddblk]")) { toast("시안에서는 부가서비스를 새로 만들지 않아요"); return; }
    if (t.closest("[data-manual]")) { mn = { p: "p_health", s: TODAY, n: "1" }; return manualModal(); }
    if (t.closest("[data-domanual]")) {
      const p = prod(mn.p), s = mn.s || TODAY, n = Math.max(1, parseInt(($("#mn-n").value || "").replace(/\D/g, ""), 10) || 1), o = p.options[0];
      const m = { id: "ms_m" + Date.now().toString(36), memberId: ME, productId: p.id, category: p.category, name: E.productLabel(p), usage: o.usage, count: Number(o.count),
        start: s, end: E.endOf(s, n, "개월"), price: 0, source: "gift_manual", paymentId: null, gift: null };
      m.status = E.statusOf(m.start, m.end, TODAY);
      D().memberships.push(m); D().logs.push({ at: TODAY, type: "manual", memberId: ME, text: `수동 증정 — ${m.name} ${n}개월 (${m.start}~${m.end})` });
      save(); $("#modal").innerHTML = ""; render(); return;
    }
    if (view === "admin") onAdmin(e);
  });
  document.addEventListener("change", (e) => {
    if (e.target.dataset.extra) { cart.extras[e.target.dataset.extra] = e.target.checked; render(); return; }
    if (view === "admin") onAdmin(e);
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && csOpen) { csOpen = null; if ($("#modal .mdl")) rerenderModal(); else render(); } });
  $("#o-reset").addEventListener("click", () => { st = fresh(st.exist); open = {}; xOpen = {}; done = null; save(); render(); toast("처음 상태로 돌렸어요"); });
  $("#o-exist").addEventListener("click", () => { st = fresh(!st.exist); done = null; save(); render(); toast(st.exist ? "헬스(~12-20) 보유 상태로 처음부터" : "헬스 없는 상태로 처음부터"); });
  if (!GIFT_ON) $(".demo-opt").insertAdjacentHTML("afterbegin", `<span class="mode">수정 전 화면 (증정 기능 없음)</span>`);
  if (qs.get("open")) qs.get("open").split(",").forEach((k) => (open[k] = true));
  if (qs.get("xopen")) qs.get("xopen").split(",").forEach((k) => (xOpen[k] = true));
  if (qs.get("xdel")) qs.get("xdel").split(",").forEach((k) => { const x = ext(k); if (x) x.deleted = true; });
  save(); render();
})();
