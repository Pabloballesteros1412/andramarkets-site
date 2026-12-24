// node --test supabase/functions/monitor/test/
// The reports here are written by hand from the published field names; no real account is in them.
import test from "node:test";
import assert from "node:assert/strict";
import { answer, day, read } from "../flex.js";

const st = (body, base = "EUR", to = "20261221") => `<FlexStatement accountId="U0000000" fromDate="20261221" toDate="${to}" period="LastBusinessDay">
<AccountInformation accountId="U0000000" name="A Person" currency="${base}" />${body}</FlexStatement>`;
const doc = (...s) => `<FlexQueryResponse queryName="Andra" type="AF"><FlexStatements count="${s.length}">${s.join("")}</FlexStatements></FlexQueryResponse>`;
const cash = '<CashReport><CashReportCurrency currency="EUR" endingCash="10" /><CashReportCurrency currency="BASE_SUMMARY" endingCash="1,240.185" /></CashReport>';
const op = (o) => `<OpenPosition ${Object.entries({ currency: "USD", fxRateToBase: "0.85", assetCategory: "STK", symbol: "MSFT", description: "MICROSOFT CORP", conid: "272093",
  listingExchange: "NASDAQ", position: "10", markPrice: "400", positionValue: "4000", costBasisMoney: "3000", levelOfDetail: "SUMMARY", ...o }).map(([k, v]) => `${k}="${v}"`).join(" ")} />`;
const book = (...r) => `<OpenPositions>${r.join("")}</OpenPositions>`;

test("a report becomes a snapshot in the base currency, without the account's number or name", () => {
  const { snap } = read(doc(st(cash + book(op({}), op({ levelOfDetail: "LOT", position: "4", openDateTime: "20250312;101500" }), op({ levelOfDetail: "LOT", position: "6", openDateTime: "20240105" })))));
  assert.equal(snap.base, "EUR"); assert.equal(snap.asof, "2026-12-21"); assert.equal(snap.cash, 1240.19);
  assert.deepEqual(snap.pos, [{ s: "MSFT", n: "MICROSOFT CORP", x: "NASDAQ", a: "STK", i: "", u: "USD", q: 10, p: 400, v: 3400, c: 2550, d: "2024-01-05" }]);
  assert.doesNotMatch(JSON.stringify(snap), /U0000000|A Person/);
});
test("lots alone are added up", () => {
  const { snap } = read(doc(st(cash + book(op({ levelOfDetail: "LOT", position: "4", positionValue: "1600", costBasisMoney: "1000" }), op({ levelOfDetail: "LOT", position: "6", positionValue: "2400", costBasisMoney: "2000" })))));
  assert.equal(snap.pos[0].q, 10); assert.equal(snap.pos[0].v, 3400); assert.equal(snap.pos[0].c, 2550);
});
test("two accounts are one portfolio; two base currencies are refused", () => {
  const { snap } = read(doc(st(cash + book(op({}))), st(cash + book(op({})))));
  assert.equal(snap.pos.length, 1); assert.equal(snap.pos[0].v, 6800); assert.equal(snap.cash, 2480.37);
  assert.equal(read(doc(st(cash + book()), st(cash + book(), "USD"))).problem, "bases");
});
test("shorts are negative; a future counts nothing and a CFD its gain", () => {
  const { snap } = read(doc(st(cash + book(op({ position: "-10", positionValue: "-4000", costBasisMoney: "-3000" }), op({ conid: "2", assetCategory: "FUT", positionValue: "300000" }), op({ conid: "3", assetCategory: "CFD" })))));
  assert.deepEqual(snap.pos.map((p) => p.v), [-3400, 0, 850]);
  assert.deepEqual(snap.pos.map((p) => p.c), [-2550, null, null]);
});
test("an empty account is a portfolio of cash", () => {
  assert.deepEqual(read(doc(st(cash + "<OpenPositions />"))).snap.pos, []);
});
test("what the query lacks is named", () => {
  assert.match(read(doc(st(cash))).missing.join(), /Open Positions/);
  assert.match(read(doc(st(book(op({}))))).missing.join(), /Cash Report/);
  assert.match(read(doc(st(cash + book(op({})), "EUR", "12/21/2026"))).missing.join(), /yyyyMMdd/);
  assert.match(read(doc(st(cash + book(op({ fxRateToBase: "" }))))).missing.join(), /FX Rate/);
  assert.equal(read("<FlexQueryResponse/>").problem, "report");
});
test("entities are read once and as text", () => {
  assert.equal(read(doc(st(cash + book(op({ description: "AT&amp;T &lt;b&gt; &amp;lt;" }))))).snap.pos[0].n, "AT&T <b> &lt;");
});
test("answers that are not reports", () => {
  assert.deepEqual(answer("<FlexStatementResponse><Status>Success</Status><ReferenceCode>123</ReferenceCode></FlexStatementResponse>"), { ref: "123" });
  const fail = (c) => answer(`<FlexStatementResponse><Status>Fail</Status><ErrorCode>${c}</ErrorCode><ErrorMessage>x</ErrorMessage></FlexStatementResponse>`).problem;
  assert.deepEqual([1012, 1015, 1013, 1014, 1019, 1018, 1001].map(fail), ["expired", "token", "ip", "query", "busy", "busy", "busy"]);
  assert.equal(answer("").problem, "busy"); assert.equal(answer("<html>").problem, "busy");
  assert.equal(answer("<FlexQueryResponse queryName='x'>"), null);
});
test("days", () => {
  assert.equal(day("2026-12-21;160000"), "2026-12-21"); assert.equal(day("21/12/2026"), null); assert.equal(day(""), null);
});
