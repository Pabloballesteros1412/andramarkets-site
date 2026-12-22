import test from "node:test";
import assert from "node:assert/strict";
import { brokerName, clean } from "../book.js";

const row = { i: "ES0148396007", s: "ITX", n: "Inditex", y: "ITX.MC", u: "EUR", q: 66, p: 59.16, on: "2026-12-21", c: 40, d: "2024-05-02" };
const book = (o, p) => ({ base: "EUR", asof: "2026-12-21", cash: [["EUR", 310]], pos: [{ ...row, ...p }], ...o });

test("a good book comes back with the same figures, and nothing it did not know", () => {
  const b = clean(book({ extra: 1 }, { evil: "x", o: 1 }));
  assert.deepEqual(b, { base: "EUR", asof: "2026-12-21", cash: [["EUR", 310]], pos: [{ ...row, a: "" }] });
});
test("what is not a figure, a currency or a name is refused", () => {
  for (const p of [{ q: 0 }, { q: "5" }, { q: Infinity }, { u: "euros" }, { p: -1 }, { c: "1" }, { n: "", s: "", i: "" }]) assert.equal(clean(book({}, p)), null, JSON.stringify(p));
  for (const o of [{ base: "" }, { cash: [["EUR", "x"]] }, { cash: {} }, { pos: [null] }, { pos: Array(501).fill(row) }, { pos: [], cash: [] }]) assert.equal(clean(book(o)), null, JSON.stringify(o).slice(0, 60));
  assert.equal(clean(null), null);
});
test("what the file did not say stays unknown, never zero", () => {
  const [p] = clean(book({}, { p: undefined, c: null, d: "2024-13-01", on: "x" })).pos;
  assert.deepEqual([p.p, p.c, p.d, p.on], [null, null, null, null]);
});
test("a broker's name", () => {
  assert.equal(brokerName("  DEGIRO "), "DEGIRO");
  for (const n of ["", "ibkr", "<b>", 5, null]) assert.equal(brokerName(n), "");
});
