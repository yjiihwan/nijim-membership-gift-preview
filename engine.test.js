const assert = require("assert");
const E = require("./engine.js").GiftEngine;
const { seed, TODAY } = require("./data.js").GiftSeed;
let n = 0; const ok = (name, fn) => { fn(); n++; console.log("✓", name); };

ok("기존 헬스 없음: PT 10회/1개월 → 헬스 1개월 0원, 시작일=구매 시작일", () => {
  const s = seed({ withExistingHealth: false });
  const r = E.completePayment(s, { memberId: "u1", productId: "p_pt", optionId: "t10", start: TODAY, today: TODAY });
  assert.equal(r.gifts.length, 1);
  const g = r.gifts[0];
  assert.deepEqual([g.category, g.price, g.start, g.end, g.usage, g.source], ["헬스", 0, "2026-11-17", "2026-12-16", "daily", "gift_auto"]);
  assert.equal(g.gift.paymentId, r.payment.id);
  assert.equal(r.purchase.end, "2026-12-16");
});
ok("기존 헬스(~12-20) 보유: 증정 시작 12-21, 종료 01-20", () => {
  const s = seed();
  const r = E.completePayment(s, { memberId: "u1", productId: "p_pt", optionId: "t10", start: TODAY, today: TODAY });
  assert.deepEqual([r.gifts[0].start, r.gifts[0].end, r.gifts[0].status], ["2026-12-21", "2027-01-20", "scheduled"]);
  assert.equal(r.gifts[0].gift.chainedAfter, "2026-12-20");
});
ok("두 번 사면 두 번째 증정은 첫 증정 끝난 다음 날부터", () => {
  const s = seed();
  E.completePayment(s, { memberId: "u1", productId: "p_pt", optionId: "t10", start: TODAY, today: TODAY });
  const r2 = E.completePayment(s, { memberId: "u1", productId: "p_pt_event", optionId: "e12", start: TODAY, today: TODAY });
  assert.deepEqual([r2.gifts[0].start, r2.gifts[0].end], ["2027-01-21", "2027-03-20"]);
});
ok("같은 결제 두 번 완료 처리돼도 증정은 1번(멱등)", () => {
  const s = seed();
  E.completePayment(s, { memberId: "u1", productId: "p_pt", optionId: "t10", start: TODAY, today: TODAY, paymentId: "PX" });
  const r = E.completePayment(s, { memberId: "u1", productId: "p_pt", optionId: "t10", start: TODAY, today: TODAY, paymentId: "PX" });
  assert.equal(r.duplicate, true);
  assert.equal(s.memberships.filter((m) => m.source === "gift_auto").length, 1);
});
ok("매출에 증정분 0원·미포함", () => {
  const s = seed();
  E.completePayment(s, { memberId: "u1", productId: "p_pt", optionId: "t10", start: TODAY, today: TODAY });
  const v = E.sales(s);
  assert.equal(v.net, 140000 + 650000);
  assert.equal(v.msRevenue, 140000 + 650000);
  assert.equal(v.giftCount, 1);
});
ok("환불 → 원 결제 환불 + 증정 회수 + 기록, 매출 차감", () => {
  const s = seed();
  const r = E.completePayment(s, { memberId: "u1", productId: "p_pt", optionId: "t10", start: TODAY, today: TODAY });
  const f = E.refundPayment(s, r.payment.id, { today: TODAY });
  assert.equal(f.revoked.length, 1);
  assert.equal(s.memberships.find((m) => m.id === r.gifts[0].id).status, "revoked");
  assert.equal(s.memberships.find((m) => m.id === r.purchase.id).status, "refunded");
  assert.ok(s.logs.some((l) => l.type === "gift_revoke"));
  assert.equal(E.sales(s).net, 140000);
  assert.equal(E.refundPayment(s, r.payment.id, { today: TODAY }).revoked.length, 0);
});
ok("다른 결제 환불은 이 증정을 건드리지 않음", () => {
  const s = seed();
  const r = E.completePayment(s, { memberId: "u1", productId: "p_pt", optionId: "t10", start: TODAY, today: TODAY });
  E.refundPayment(s, "pay_seed1", { today: TODAY });
  assert.equal(s.memberships.find((m) => m.id === r.gifts[0].id).status, "scheduled");
});
ok("증정 없는 줄(PT 1일)은 증정 0건", () => {
  const s = seed();
  assert.equal(E.completePayment(s, { memberId: "u1", productId: "p_pt", optionId: "t1", start: TODAY, today: TODAY }).gifts.length, 0);
});
ok("구독결제 상품은 설정이 있어도 증정 안 함(1차)", () => {
  const s = seed();
  s.products.find((p) => p.id === "p_pila").options[0].gifts = [{ targetProductId: "p_health", periodMode: "same", usageKey: "unlimited:2" }];
  assert.equal(E.completePayment(s, { memberId: "u1", productId: "p_pila", optionId: "s1", start: TODAY, today: TODAY }).gifts.length, 0);
});
ok("증정 대상이 삭제된 경우 건너뛰고 기록", () => {
  const s = seed();
  s.products.find((p) => p.id === "p_pt").options[1].gifts = [{ targetProductId: "p_gone", periodMode: "same" }];
  const r = E.completePayment(s, { memberId: "u1", productId: "p_pt", optionId: "t10", start: TODAY, today: TODAY });
  assert.equal(r.gifts.length, 0);
  assert.ok(s.logs.some((l) => l.type === "gift_skip"));
});
ok("직접 입력 기간 15일, 여러 개 증정", () => {
  const s = seed({ withExistingHealth: false });
  s.products.find((p) => p.id === "p_pt").options[1].gifts.push({ targetProductId: "p_pila", periodMode: "custom", periodValue: 15, periodUnit: "일", usageKey: "monthly:8" });
  const r = E.completePayment(s, { memberId: "u1", productId: "p_pt", optionId: "t10", start: TODAY, today: TODAY });
  assert.equal(r.gifts.length, 2);
  assert.deepEqual([r.gifts[1].category, r.gifts[1].end, r.gifts[1].usage, r.gifts[1].count], ["필라테스", "2026-12-01", "monthly", 8]);
});
ok("월말 시작: 01-31 + 1개월 → 02-27 종료", () => assert.equal(E.endOf("2027-01-31", 1, "개월"), "2027-02-27"));
ok("미리보기 = 실제 발급 시작일", () => {
  const s = seed();
  const p = s.products.find((x) => x.id === "p_pt"), o = p.options[1];
  const pv = E.previewGifts(s, "u1", p, o, TODAY);
  const r = E.completePayment(s, { memberId: "u1", productId: "p_pt", optionId: "t10", start: TODAY, today: TODAY });
  assert.deepEqual([pv[0].start, pv[0].end], [r.gifts[0].start, r.gifts[0].end]);
});

// ── v1.1 이용횟수 제한 ──
ok("증정은 대상 멤버십 제한을 그대로: PT 이벤트 → 헬스 하루 1회, 구매분은 기간 내 12회", () => {
  const s = seed({ withExistingHealth: false });
  const r = E.completePayment(s, { memberId: "u1", productId: "p_pt_event", optionId: "e12", start: "2026-11-27", today: TODAY });
  assert.deepEqual([r.purchase.usage, r.purchase.count, E.usageLabel(r.purchase)], ["period", 12, "기간 내 12회"]);
  assert.deepEqual([r.gifts[0].usage, r.gifts[0].count, E.usageLabel(r.gifts[0])], ["daily", 1, "하루 1회"]);
  assert.deepEqual([r.gifts[0].start, r.gifts[0].end], ["2026-11-27", "2027-01-26"]);
});
ok("증정 2개: 무제한 + 주 2회, 구매 기간 내 20회", () => {
  const s = seed({ withExistingHealth: false });
  const r = E.completePayment(s, { memberId: "u1", productId: "p_long", optionId: "L20", start: "2026-11-27", today: TODAY });
  assert.equal(E.usageLabel(r.purchase), "기간 내 20회");
  assert.deepEqual(r.gifts.map((g) => E.usageLabel(g)), ["무제한", "주 2회"]);
  assert.deepEqual(r.gifts.map((g) => g.end), ["2027-01-26", "2026-12-26"]);
});
ok("관리자가 고를 수 있는 제한 = 대상 가격 줄에 있는 조합만", () => {
  const s = seed();
  const t = s.products.find((p) => p.id === "p_health");
  assert.deepEqual(E.usageChoices(t).map((c) => c.label), ["하루 1회", "무제한"]);
  assert.deepEqual(E.usageChoices(s.products.find((p) => p.id === "p_gx")).map((c) => c.label), ["주 2회", "월 12회"]);
});
ok("대상 제한이 하나뿐이면 바뀐 값을 따라가고, 여러 개인데 고른 값이 없어지면 건너뜀+기록", () => {
  const s = seed({ withExistingHealth: false });
  s.products.find((p) => p.id === "p_premium").options.forEach((o) => { o.usage = "daily"; o.count = 2; });
  const r = E.completePayment(s, { memberId: "u1", productId: "p_long", optionId: "L20", start: TODAY, today: TODAY });
  assert.equal(E.usageLabel(r.gifts[0]), "하루 2회");
  const s2 = seed({ withExistingHealth: false });
  s2.products.find((p) => p.id === "p_health").options.forEach((o, i) => { if (o.usage === "daily") o.count = 2; });
  const r2 = E.completePayment(s2, { memberId: "u1", productId: "p_pt_event", optionId: "e12", start: TODAY, today: TODAY });
  assert.equal(r2.gifts.length, 0);
  assert.ok(s2.logs.some((l) => l.type === "gift_skip" && /이용횟수/.test(l.text)));
});
ok("하루 1회 증정: 같은 날 두 번째 입장 막힘, 다음 날 가능", () => {
  const s = seed({ withExistingHealth: false });
  const g = E.completePayment(s, { memberId: "u1", productId: "p_pt_event", optionId: "e12", start: TODAY, today: TODAY }).gifts[0];
  assert.equal(E.recordUse(g, TODAY).ok, true);
  assert.equal(E.recordUse(g, TODAY).ok, false);
  assert.equal(E.recordUse(g, "2026-11-18").ok, true);
});
ok("주 2회·월 n회·기간 내 n회 창 계산", () => {
  const w = { usage: "weekly", count: 2, start: "2026-11-01", end: "2026-12-31", status: "active", uses: [] };
  assert.ok(E.recordUse(w, "2026-11-16").ok && E.recordUse(w, "2026-11-22").ok); // 월·일 = 같은 주
  assert.equal(E.recordUse(w, "2026-11-22").ok, false);
  assert.equal(E.recordUse(w, "2026-11-23").ok, true); // 다음 주 월요일
  const m = { usage: "monthly", count: 1, start: "2026-11-01", end: "2026-12-31", status: "active", uses: ["2026-11-30"] };
  assert.equal(E.recordUse(m, "2026-11-30").ok, false);
  assert.equal(E.recordUse(m, "2026-12-01").ok, true);
  const p = { usage: "period", count: 2, start: "2026-11-01", end: "2026-12-31", status: "active", uses: ["2026-11-02", "2026-12-02"] };
  assert.equal(E.usageState(p, "2026-12-10").left, 0);
  assert.equal(E.recordUse(p, "2026-12-10").ok, false);
});
ok("환불 회수 때 사용 횟수·제한을 기록에 남김", () => {
  const s = seed({ withExistingHealth: false });
  const r = E.completePayment(s, { memberId: "u1", productId: "p_pt_event", optionId: "e12", start: TODAY, today: TODAY });
  E.recordUse(r.gifts[0], TODAY);
  const f = E.refundPayment(s, r.payment.id, { today: TODAY });
  assert.deepEqual(f.revoked[0].revokeUsage, { usage: "daily", count: 1, used: 1, lastUse: TODAY });
  assert.equal(f.revoked[0].revokedFrom, "active");
  assert.ok(s.logs.some((l) => l.type === "gift_revoke" && /하루 1회 중 1회 사용/.test(l.text)));
  assert.equal(E.recordUse(r.gifts[0], "2026-11-18").ok, false);
});

// ───────── v2.0 부가서비스 증정 (T46~) ─────────
const buyE12 = (s, extra = {}) => E.completePayment(s, { memberId: "u1", productId: "p_pt_event", optionId: "e12", start: "2026-11-27", today: TODAY, ...extra });
ok("T46 PT 이벤트 2개월 결제 → 헬스 + 운동복 2개월 0원 증정, 결제 금액 그대로", () => {
  const s = seed({ withExistingHealth: false });
  const r = buyE12(s);
  assert.equal(r.payment.amount, 760000);
  assert.equal(r.gifts.length, 1);
  assert.equal(r.extraGifts.length, 1);
  const x = r.extraGifts[0];
  assert.deepEqual([x.kind, x.name, x.price, x.start, x.end, x.source, x.status], ["운동복", "운동복", 0, "2026-11-27", "2027-01-26", "gift_auto", "scheduled"]);
  assert.equal(x.gift.paymentId, r.payment.id);
  assert.equal(x.usage, undefined); // 부가서비스는 이용횟수 없음
  assert.ok(s.logs.some((l) => l.type === "gift_grant" && /운동복 2개월 · 횟수 제한 없음/.test(l.text)));
});
ok("T47 운동복 보유 중(~12-20)이면 운동복 증정은 끝난 다음 날부터", () => {
  const s = seed({ withExistingHealth: false });
  s.extraItems.push({ id: "xi_seed", memberId: "u1", extraId: "x_wear", kind: "운동복", name: "운동복", start: "2026-10-21", end: "2026-12-20", price: 10000, source: "purchase", paymentId: "pay_x", gift: null, status: "active" });
  const pv = E.previewExtraGifts(s, "u1", s.products.find((p) => p.id === "p_pt_event"), s.products.find((p) => p.id === "p_pt_event").options[1], "2026-11-27");
  const r = buyE12(s);
  assert.deepEqual([r.extraGifts[0].start, r.extraGifts[0].end, r.extraGifts[0].gift.chainedAfter], ["2026-12-21", "2027-02-20", "2026-12-20"]);
  assert.deepEqual([pv[0].start, pv[0].end], [r.extraGifts[0].start, r.extraGifts[0].end]); // 미리보기 = 실제
});
ok("T48 결제 승인 콜백이 두 번 와도(결제 중복·증정 단계 재실행) 증정은 규칙마다 1번", () => {
  const s = seed({ withExistingHealth: false });
  const r = buyE12(s, { paymentId: "PX2" });
  assert.equal(buyE12(s, { paymentId: "PX2" }).duplicate, true);
  const p = s.products.find((x) => x.id === "p_pt_event");
  const again = E.grantGifts(s, { payment: r.payment, product: p, option: p.options[1], start: "2026-11-27", today: TODAY });
  assert.deepEqual([again.gifts.length, again.extraGifts.length], [0, 0]);
  assert.equal(s.memberships.filter((m) => m.source === "gift_auto").length, 1);
  assert.equal(s.extraItems.filter((m) => m.source === "gift_auto").length, 1);
  assert.equal(r.extraGifts[0].gift.key, "PX2|x|xr_wear");
});
ok("T49 전액 환불 → 멤버십 증정·부가서비스 증정 둘 다 회수 + 기록, 다시 환불해도 0건", () => {
  const s = seed({ withExistingHealth: false });
  const r = buyE12(s);
  const pv = E.refundPreview(s, r.payment.id);
  assert.deepEqual([pv.memberships.length, pv.extras.length], [1, 1]);
  const f = E.refundPayment(s, r.payment.id, { today: TODAY });
  assert.deepEqual([f.revoked.length, f.revokedExtras.length], [1, 1]);
  assert.equal(s.memberships.find((m) => m.id === r.gifts[0].id).status, "revoked");
  const x = s.extraItems.find((m) => m.id === r.extraGifts[0].id);
  assert.deepEqual([x.status, x.revokedFrom, x.revokeReason], ["revoked", "scheduled", "원 결제 환불"]);
  assert.equal(s.logs.filter((l) => l.type === "gift_revoke").length, 2);
  assert.ok(s.logs.some((l) => l.type === "gift_revoke" && /부가서비스\) — 운동복/.test(l.text)));
  const f2 = E.refundPayment(s, r.payment.id, { today: TODAY });
  assert.deepEqual([f2.revoked.length, (f2.revokedExtras || []).length], [0, 0]);
});
ok("T50 결제취소도 같은 회수(사유 «원 결제 결제취소»)", () => {
  const s = seed({ withExistingHealth: false });
  const r = buyE12(s);
  const f = E.refundPayment(s, r.payment.id, { today: TODAY, reason: "결제취소" });
  assert.equal(f.revokedExtras[0].revokeReason, "원 결제 결제취소");
  assert.equal(f.payment.status, "cancelled");
});
ok("T51 다른 결제 환불은 부가서비스 증정을 건드리지 않음", () => {
  const s = seed();
  const r = buyE12(s);
  E.refundPayment(s, "pay_seed1", { today: TODAY });
  assert.equal(s.extraItems.find((m) => m.id === r.extraGifts[0].id).status, "scheduled");
});
ok("T52 매출: 부가서비스 증정 0원·미포함, 건수만 따로", () => {
  const s = seed({ withExistingHealth: false });
  buyE12(s);
  const v = E.sales(s);
  assert.equal(v.net, 760000);
  assert.deepEqual([v.giftCount, v.extraGiftCount], [1, 1]);
  E.refundPayment(s, s.payments[0].id, { today: TODAY });
  assert.deepEqual([E.sales(s).net, E.sales(s).extraGiftCount], [0, 0]);
});
ok("T53 멤버십 3개 + 부가서비스 3개(최대) 모두 발급, «감추기» 부가서비스(수건)도 증정됨", () => {
  const s = seed({ withExistingHealth: false });
  const r = E.completePayment(s, { memberId: "u1", productId: "p_max", optionId: "M24", start: "2026-11-27", today: TODAY });
  assert.deepEqual([r.gifts.length, r.extraGifts.length], [3, 3]);
  const towel = r.extraGifts.find((x) => x.kind === "수건");
  assert.deepEqual([towel.name, towel.start, towel.end], ["수건 무제한(샤워실)", "2026-11-27", "2026-12-11"]); // 직접 입력 15일
  assert.equal(s.extras.find((x) => x.id === "x_towel").visible, false);
  const f = E.refundPayment(s, r.payment.id, { today: TODAY });
  assert.deepEqual([f.revoked.length, f.revokedExtras.length], [3, 3]);
});
ok("T54 증정 대상 부가서비스가 삭제됨 → 그 증정만 건너뛰고 기록, 결제·나머지 증정은 성공", () => {
  const s = seed({ withExistingHealth: false });
  s.extras.find((x) => x.id === "x_locker").deleted = true;
  const r = E.completePayment(s, { memberId: "u1", productId: "p_max", optionId: "M24", start: "2026-11-27", today: TODAY });
  assert.equal(r.payment.status, "paid");
  assert.deepEqual([r.gifts.length, r.extraGifts.length], [3, 2]);
  assert.ok(s.logs.some((l) => l.type === "gift_skip" && /부가서비스 증정 건너뜀 — 증정 대상 부가서비스가 삭제됐습니다/.test(l.text)));
});
ok("T55 같은 부가서비스를 두 번 골라 저장된 경우(서버 검증 우회) 두 번째는 건너뜀", () => {
  const s = seed({ withExistingHealth: false });
  const o = s.products.find((p) => p.id === "p_pt_event").options[1];
  o.extraGifts.push({ id: "xr_dup", targetExtraId: "x_wear", periodMode: "same", periodValue: 1, periodUnit: "개월" });
  const r = buyE12(s);
  assert.equal(r.extraGifts.length, 1);
  assert.ok(s.logs.some((l) => l.type === "gift_skip" && /두 번/.test(l.text)));
});
ok("T56 구독결제 상품은 부가서비스 증정 설정이 있어도 발급 0", () => {
  const s = seed({ withExistingHealth: false });
  s.products.find((p) => p.id === "p_pila").options[0].extraGifts = [{ id: "xr_s", targetExtraId: "x_wear", periodMode: "same" }];
  const r = E.completePayment(s, { memberId: "u1", productId: "p_pila", optionId: "s1", start: TODAY, today: TODAY });
  assert.equal(r.extraGifts.length, 0);
});
ok("T57 1월 31일 시작 1개월: 부가서비스 증정 종료일 = 구매 멤버십 종료일(같은 날짜 함수)", () => {
  const s = seed({ withExistingHealth: false });
  const r = E.completePayment(s, { memberId: "u1", productId: "p_pt_event", optionId: "e6", start: "2027-01-31", today: TODAY });
  assert.equal(r.extraGifts[0].end, r.purchase.end);
  assert.equal(r.extraGifts[0].end, "2027-02-27");
});
ok("T58 돈 내고 고른 부가서비스는 결제 금액에 들어가고(부가서비스 선택 합계와 같음) 환불 때 «환불», 증정은 «회수»", () => {
  const s = seed({ withExistingHealth: false });
  const r = E.completePayment(s, { memberId: "u1", productId: "p_pt_event", optionId: "e12", start: "2026-11-27", today: TODAY, extras: [{ id: "x_locker", name: "개인락카", price: 10000 }] });
  assert.equal(r.payment.amount, 770000);
  const paid = s.extraItems.find((x) => x.source === "purchase");
  assert.deepEqual([paid.kind, paid.price], ["개인락카", 10000]);
  assert.equal(E.sales(s).net, 770000);
  E.refundPayment(s, r.payment.id, { today: TODAY });
  assert.equal(paid.status, "refunded");
  assert.equal(s.extraItems.find((x) => x.source === "gift_auto").status, "revoked");
});
ok("T59 개인락카 증정에 번호가 배정돼 있었으면 회수 때 번호를 기록하고 기존 락카 해지 흐름(번호 비움)으로 넘김", () => {
  const s = seed({ withExistingHealth: false });
  const r = E.completePayment(s, { memberId: "u1", productId: "p_max", optionId: "M24", start: "2026-11-27", today: TODAY });
  const lk = r.extraGifts.find((x) => x.kind === "개인락카");
  lk.lockerNo = "17"; // 실서비스 배정 방식으로 번호가 들어갔다고 가정
  const f = E.refundPayment(s, r.payment.id, { today: TODAY });
  const got = f.revokedExtras.find((x) => x.kind === "개인락카");
  assert.deepEqual([got.revokeAssign, got.lockerNo], ["17", null]);
  assert.ok(s.logs.some((l) => /배정 번호 17번 비움/.test(l.text)));
});
ok("T60 증정으로 들어가는 부가서비스(운동복)를 같은 결제에서 또 사려 하면 결제 거절, 기록 0", () => {
  const s = seed({ withExistingHealth: false });
  assert.throws(() => buyE12(s, { extras: [{ id: "x_wear", name: "운동복", price: 10000 }] }), /따로 결제할 수 없음/);
  assert.deepEqual([s.payments.length, s.memberships.length, s.extraItems.length], [0, 0, 0]);
});
ok("T61 증정 기간 직접 입력 «1년» = 12개월, 2월 29일 시작도 말일 맞춤", () => {
  assert.equal(E.endOf("2026-11-27", 1, "년"), "2027-11-26");
  assert.equal(E.endOf("2028-02-29", 1, "년"), "2029-02-27");
  const s = seed({ withExistingHealth: false });
  const o = s.products.find((p) => p.id === "p_pt_event").options[1];
  o.extraGifts[0] = { ...o.extraGifts[0], periodMode: "custom", periodValue: 1, periodUnit: "년" };
  const r = buyE12(s);
  assert.deepEqual([r.extraGifts[0].start, r.extraGifts[0].end], ["2026-11-27", "2027-11-26"]);
});
console.log(`\n${n}개 통과`);
