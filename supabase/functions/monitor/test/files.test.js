// The brokers' files (assets/monitor-files.js). The headings and the shape of the rows are those of real exports
// published by open source importers (Portfolio Performance, Export-To-Ghostfolio, opensteuerauszug, gloomberb).
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { deflateRawSync } from "node:zlib";
const F = createRequire(import.meta.url)("../../../../assets/monitor-files.js");

const one = (broker, text, name = "x.csv") => F.read([{ name, day: "2026-12-18", bytes: new TextEncoder().encode(text) }], broker);
const book = async (...a) => { const r = await one(...a); assert.ok(r.book, JSON.stringify(r)); return r.book; };
const find = (b, k) => b.pos.find((p) => p.i === k || p.s === k);

test("figures in either notation", () => {
  const cases = [["1.234,56", ",", 1234.56], ["1,234.56", ".", 1234.56], ["313,00", ".", 313], ["1.526", ",", 1526], ["1.526", ".", 1.526], ["1,526", ".", 1526],
    ["0,123", ".", 0.123], ["0,76672417", ".", 0.76672417], ["-$30.93", ".", -30.93], ["USD 1,190.10", ".", 1190.1], ["1.234.567", ".", 1234567], ["-0,56", ",", -0.56], ["", ".", null], ["Not available", ".", null]];
  for (const [s, m, v] of cases) assert.equal(F.number(s, m), v, s);
});
test("a typed figure that could be read two ways is asked again", () => {
  assert.equal(F.typed(""), null);
  assert.equal(F.typed("€310.00"), 310);
  assert.equal(F.typed("12,5"), 12.5);
  assert.equal(F.typed("0,125"), 0.125);
  assert.ok(Number.isNaN(F.typed("1,234")));
  assert.ok(Number.isNaN(F.typed("abc")));
});
test("dates as the files write them", () => {
  assert.equal(F.stamp("12.04.2024 13:01:45"), "2024-04-12T13:01:45");
  assert.equal(F.stamp("22/05/2025 9:04:36"), "2025-05-22T09:04:36");
  assert.equal(F.stamp("2026-03-06T10:20:05.865Z").slice(0, 16), "2026-03-06T10:20");
  assert.equal(F.stamp("45000"), "2023-03-15T00:00:00");
  assert.equal(F.stamp("Total"), "");
});

test("DEGIRO: positions, cash by currency, decimal comma, and a claim worth nothing", async () => {
  const b = await book("DEGIRO", `Product,Symbool/ISIN,Aantal,Slotkoers,Lokale waarde,,Waarde in EUR
CASH & CASH FUND & FTX CASH (EUR),,,,EUR,"201,76","201,76"
CASH & CASH FUND & FTX CASH (USD),,,,USD,"1.200,50","1.026,07"
ISHARES CORE MSCI WORLD UCITS ETF USD (ACC),IE00B4L5Y983,12,"98,51",EUR,"1182,12","1182,12"
"ASML, HOLDING",NL0010273215,2,"655,30",EUR,"1.310,60","1.310,60"
ROYAL DUTCH SHELL CLAIM,,5,"0,00",EUR,"0,00","0,00"
`);
  assert.deepEqual(b.cash, [["EUR", 201.76], ["USD", 1200.5]]);
  assert.equal(b.base, "EUR"); assert.equal(b.asof, "2026-12-18"); assert.equal(b.pos.length, 3);
  const a = find(b, "NL0010273215");
  assert.equal(a.q, 2); assert.ok(Math.abs(a.p - 655.3) < 1e-9); assert.equal(a.c, null); assert.equal(a.n, "ASML, HOLDING");
});
test("DEGIRO: decimal point, a fraction of a share, and the same in Spanish headings", async () => {
  for (const head of ["Product,Symbol/ISIN,Amount,Closing,Local value,,Value in EUR", "Producto,Symbol/ISIN,Cantidad,Precio de cierre,Valor local,,Valor en EUR"]) {
    const m = find(await book("DEGIRO", `${head}\nMICROSOFT CORP - COMMON STOCK,US5949181045,1.5,412.10,USD,618.15,570.21\n`), "US5949181045");
    assert.equal(m.q, 1.5); assert.ok(Math.abs(m.p - 412.1) < 1e-9); assert.equal(m.u, "USD");
  }
});
test("DEGIRO's account movements are not its positions", async () => {
  assert.equal((await one("DEGIRO", "Datum,Tijd,Valutadatum,Product,ISIN,Omschrijving,FX,Mutatie,,Saldo,,Order Id\n05-01-2026,10:00,05-01-2026,APPLE INC,US0378331005,Koop 2,,EUR,\"-380,20\",EUR,\"10,00\",abc\n")).error, "unknown");
});

const TR = '"datetime","date","account_type","category","type","asset_class","name","symbol","shares","price","amount","fee","tax","currency","original_amount","original_currency","fx_rate","description","transaction_id","counterparty_name","counterparty_iban","payment_reference","mcc_code"';
test("Trade Republic: average cost, cash with its fees, dividends that carry shares, crypto kept apart", async () => {
  const b = await book("Trade Republic", `${TR}
"2026-03-07T10:00:00Z","2026-03-07","DEFAULT","TRADING","SELL","STOCK","Apple","US0378331005","-1.0000000000","130.00","130.00","-1.00","","EUR","","","","","4","","","",""
"2026-03-06T12:00:00Z","2026-03-06","DEFAULT","CASH","DIVIDEND","STOCK","Apple","US0378331005","3.0000000000","","3.00","","-0.50","EUR","","","","","3","","","",""
"2026-03-06T11:00:00Z","2026-03-06","DEFAULT","TRADING","BUY","STOCK","Apple","US0378331005","1.0000000000","120.00","-120.00","-1.00","","EUR","","","","","2","","","",""
"2026-03-06T10:00:00Z","2026-03-06","DEFAULT","TRADING","BUY","STOCK","Apple","US0378331005","2.0000000000","90.00","-180.00","-1.00","","EUR","","","","","1","","","",""
"2026-03-05T10:00:00Z","2026-03-05","DEFAULT","TRADING","BUY","CRYPTO","Bitcoin","BTC","0.0008490000","58853.42","-49.97","","","EUR","","","","","0b","","","",""
"2026-03-05T09:00:00Z","2026-03-05","DEFAULT","CASH","CUSTOMER_INPAYMENT","","","","","","1007.00","-7.00","","EUR","","","","","0","","","",""
`);
  const a = find(b, "US0378331005");
  assert.deepEqual([a.q, a.c, a.p, a.d, a.o], [2, 100, 130, "2026-03-06", undefined]);
  assert.equal(find(b, "BTC").a, "CRYPTO");
  assert.deepEqual(b.cash, [["EUR", Math.round((1000 - 49.97 - 181 - 121 + 2.5 + 129) * 100) / 100]]);
});
test("Trade Republic with semicolons, sold in full, and bought again", async () => {
  const b = await book("Trade Republic", `datetime;date;account_type;category;type;asset_class;name;symbol;shares;price;amount;fee;tax;currency;x
2021-08-06T00:00:00.000000Z;2021-08-06;DEFAULT;TRADING;BUY;STOCK;VARTA;DE000A0TGJ55;2.0;136.50;-273.00;-1.00;;EUR;
2021-10-06T00:00:00.000000Z;2021-10-06;DEFAULT;TRADING;SELL;STOCK;VARTA;DE000A0TGJ55;-2.0;112.25;224.50;-1.00;;EUR;
2022-01-06T00:00:00.000000Z;2022-01-06;DEFAULT;TRADING;BUY;STOCK;VARTA;DE000A0TGJ55;3.0;50;-150.00;-1.00;;EUR;
2022-01-06T00:00:00.000000Z;2022-01-06;DEFAULT;TRADING;BUY;STOCK;Sold;NO0010890304;3.0;50;-150.00;;;EUR;
2022-01-07T00:00:00.000000Z;2022-01-07;DEFAULT;TRADING;SELL;STOCK;Sold;NO0010890304;-3.0;50;150.00;;;EUR;
`);
  assert.equal(b.pos.length, 1);
  assert.deepEqual([b.pos[0].q, b.pos[0].c, b.pos[0].d], [3, 50, "2022-01-06"]);
  assert.deepEqual(b.cash, []);   // spent more than came in: the file is not whole, so no cash is claimed
});

const T2 = "Action,Time,ISIN,Ticker,Name,No. of shares,Price / share,Currency (Price / share),Exchange rate,Result,Currency (Result),Total,Currency (Total),ID";
test("Trading 212: a split keeps the cost, a dividend adds nothing, pence, and a second file that overlaps", async () => {
  const rows = [`Deposit,2023-12-18 11:45:06.326,,,,,,,,,,31.00,"EUR",a`, `Market buy,2023-12-18 14:30:03.613,CA46500E8678,ISOU,"IsoEnergy",8.0,2.00,USD,1.09,,"EUR",14.7,"EUR",b`,
    `Dividend (Dividend),2023-12-27 12:05:25,CA46500E8678,ISOU,"IsoEnergy",8.0,0.23,USD,Not available,,,0.03,"EUR",`, `Stock split close,2025-03-24 07:24:24.095,CA46500E8678,ISOU,"IsoEnergy",8.0,2.07,USD,1.03,0.00,"EUR",15,"EUR",c`,
    `Stock split open,2025-03-24 07:24:24.104,CA46500E8678,ISOU,"IsoEnergy",2.0,8.28,USD,1.03,,"EUR",15,"EUR",d`, `Limit buy,2025-04-01 08:00:00,GB00BP6MXD84,SHEL,"Shell",10,2500,GBX,85,,"EUR",290,"EUR",e`];
  const bytes = (r) => new TextEncoder().encode([T2, ...r].join("\n"));
  const r = await F.read([{ name: "a", day: "2026-12-18", bytes: bytes(rows.slice(0, 5)) }, { name: "b", day: "2026-12-18", bytes: bytes(rows.slice(3)) }], "Trading 212");
  const i = find(r.book, "CA46500E8678"), s = find(r.book, "GB00BP6MXD84");
  assert.deepEqual([i.q, i.c, i.d], [2, 8, "2023-12-18"]);
  assert.deepEqual([s.q, s.p, s.u], [10, 2500, "GBX"]);
  assert.equal(r.book.base, "EUR");
});
test("Scalable Capital: decimal comma, and only what was executed", async () => {
  const b = await book("Scalable Capital", `date;time;status;reference;description;assetType;type;isin;shares;price;amount;fee;tax;currency
2024-10-23;13:10:35;Executed;"C";"Uranium Energy Co";Security;Buy;US9168961038;80;7,34;-587,20;0,00;0,00;EUR
2024-10-23;14:10:35;Cancelled;"D";"Uranium Energy Co";Security;Buy;US9168961038;80;7,34;-587,20;0,00;0,00;EUR
2024-10-22;16:04:22;Executed;"A";"Uranium Energy Co";Security;Savings plan;US9168961038;1.200;7,00;-8.400,00;0,00;0,00;EUR
2024-10-24;16:04:22;Executed;"E";"Uranium Energy Co";Security;Corporate action;US9168961038;5;;0;0,00;0,00;EUR
`);
  assert.equal(b.pos[0].q, 1285); assert.equal(b.pos[0].o, 1); assert.equal(b.pos[0].c, null);
});
test("Revolut: moves between its own companies are not purchases, and mixed currencies leave the cost unknown", async () => {
  const b = await book("Revolut", `Date,Ticker,Type,Quantity,Price per share,Total Amount,Currency,FX Rate
2019-11-15T23:15:55.878985Z,,CASH TOP-UP,,,$5.22,USD,1.1055
2023-07-14T13:30:00.797Z,MA,BUY - MARKET,0.5,$400.00,$200,USD,1.1241
2023-07-15T13:30:00.797Z,MA,SELL - MARKET,0.2,"$1,402.13",$80.34,USD,1.1241
2023-09-09T09:21:25.730802Z,MA,TRANSFER FROM REVOLUT TRADING LTD TO REVOLUT SECURITIES EUROPE UAB,0.3,,$0,USD,0.0902
2023-09-09T09:21:26Z,MSFT,BUY - MARKET,1,$300,$300,USD,1
2025-09-08T07:29:03.333Z,MSFT,BUY - MARKET,"0,76672417",€26.09,€20,EUR,1
`);
  assert.deepEqual([find(b, "MA").q, find(b, "MA").c, find(b, "MA").p], [0.3, 400, 1402.13]);
  assert.deepEqual([find(b, "MSFT").q, find(b, "MSFT").c, find(b, "MSFT").u], [1.76672417, null, "EUR"]);
});
test("XTB, the older file: part of an order, dates with points, cash", async () => {
  const b = await book("XTB", `ID;Type;Time;Symbol;Comment;Amount\r
3;Stocks/ETF sale;12.04.2024 13:01:46;SPYL.DE;CLOSE BUY 2 @ 12.00;24\r
2;Stocks/ETF purchase;12.04.2024 13:01:45;SPYL.DE;OPEN BUY 8/42.5658 @ 11.7480;-93.98\r
1;Deposit;04.04.2024 09:30:02;;JP_MORGAN deposit;1000\r
`);
  assert.deepEqual([b.pos[0].q, b.pos[0].d], [6, "2024-04-12"]); assert.ok(Math.abs(b.pos[0].c - 11.7475) < 1e-6);
  assert.deepEqual(b.cash, [["EUR", 930.02]]);
});
test("XTB, the newer file: lines above the headings, decimal comma, a total, and the currency in the file's name", async () => {
  const b = await book("XTB", `Account number;0000000;;;;;;
Cash Operations;;;;;;;
Date from (UTC);2025-01-01 00:00:00;;;;;;
Type;Ticker;Instrument;Time;Amount;ID;Comment;Product
Deposit;;;2025-01-02 09:00:00;100;1;Deposit;My Trades
Stock purchase;EXAM.DE;Example ETF;2025-01-03 10:00:00;-50,25;2;OPEN BUY 2 @ 25.125;My Trades
Stock sell;EXAM.DE;Example ETF;2025-01-04 10:00:00;24,75;3;CLOSE BUY 0.5 @ 49.5;My Trades
Dividend;EXAM.DE;Example ETF;2025-01-10 10:00:00;0,35;15;EXAM.DE EUR 0.3500/ SHR;My Trades
Total;;;;74,85;;;
`, "PLN_1.csv");
  assert.deepEqual([b.pos[0].q, b.pos[0].c, b.pos[0].u, b.pos[0].n], [1.5, 25.125, "PLN", "Example ETF"]);
  assert.deepEqual(b.cash, [["PLN", 74.85]]);
});

test("more sold than bought is not shown as a figure", async () => {
  const b = await book("Trade Republic", `${TR.replace(/"/g, "")}\n2026-03-07T10:00:00Z,2026-03-07,DEFAULT,TRADING,SELL,STOCK,Apple,US0378331005,-1.0,130,130,,,EUR,,,,,4,,,,\n`);
  assert.deepEqual([b.pos[0].q, b.pos[0].c, b.pos[0].o], [null, null, 2]);
});
test("the wrong broker's file, a PDF, an old workbook and nonsense", async () => {
  const revolut = "Date,Ticker,Type,Quantity,Price per share,Total Amount,Currency,FX Rate\n2023-07-14T13:30:00.797Z,MA,BUY - MARKET,0.5,$400,$200,USD,1\n";
  assert.deepEqual(await one("XTB", revolut), { error: "other", other: "Revolut" });
  assert.equal((await one("XTB", "%PDF-1.7")).error, "pdf");
  assert.equal((await F.read([{ name: "a.xls", day: null, bytes: new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]) }], "XTB")).error, "xls");
  for (const t of ["", "hello", "PK broken", "a,b\n1,2"]) assert.equal((await one("Trading 212", t)).error, "unknown", t);
});

// A small workbook: several sheets, shared and inline text, a gap in a row, a day as Excel's number.
function zip(files) {
  const parts = [], dir = []; let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const n = Buffer.from(name), raw = Buffer.from(text), z = deflateRawSync(raw), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(8, 8); h.writeUInt32LE(z.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(z.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    parts.push(h, n, z); dir.push(c, n); at += 30 + n.length + z.length;
  }
  const d = Buffer.concat(dir), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(dir.length / 2, 8); e.writeUInt16LE(dir.length / 2, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...parts, d, e]));
}
test("an Excel workbook, with the table on its second sheet", async () => {
  const sh = ["ID", "Type", "Time", "Symbol", "Comment", "Amount", "Stocks/ETF purchase", "AT&amp;T.US", "OPEN BUY 2 @ 20"];
  const cell = (ref, i) => `<c r="${ref}" t="s"><v>${i}</v></c>`;
  const bytes = zip({
    "xl/workbook.xml": "<workbook/>",
    "xl/sharedStrings.xml": `<sst>${sh.map((t) => `<si><t>${t}</t></si>`).join("")}</sst>`,
    "xl/worksheets/sheet1.xml": `<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Closed positions</t></is></c></row></sheetData></worksheet>`,
    "xl/worksheets/sheet2.xml": `<worksheet><sheetData><row r="1">${["B1", "C1", "D1", "E1", "F1", "G1"].map(cell).join("")}</row><row r="2"><c r="B2"><v>1</v></c>${cell("C2", 6)}<c r="D2"><v>45000.5</v></c>${cell("E2", 7)}${cell("F2", 8)}<c r="G2"><v>-4.0E1</v></c></row></sheetData></worksheet>` });
  const b = (await F.read([{ name: "EUR_1.xlsx", day: "2026-12-18", bytes }], "XTB")).book;
  assert.deepEqual([b.pos[0].s, b.pos[0].q, b.pos[0].c, b.pos[0].d], ["AT&T.US", 2, 20, "2023-03-15"]);
});

test("a holding is matched to a company only when there is no doubt", () => {
  const co = (s, n, m, u, i) => ({ s, n, m, u, ...(i ? { i } : {}) });
  const match = F.matcher([co("AAPL", "Apple Inc.", "us", "USD", "US0378331005"), co("SAN.MC", "Banco Santander, S.A.", "europe", "EUR", "ES0113900J37"), co("SAN.PA", "Sanofi", "europe", "EUR"),
    co("NOVO-B.CO", "Novo Nordisk A/S", "europe", "DKK"), co("V", "Visa Inc.", "us", "USD"), co("TUI1.DE", "TUI AG", "europe", "EUR"), co("BMW.DE", "BMW AG", "europe", "EUR"), co("BMW3.DE", "BMW AG", "europe", "EUR"), co("BTC", "Some Trust", "us", "USD")]);
  const m = (r, b) => (match({ i: "", s: "", n: "", u: "EUR", ...r }, b) || {}).s;
  assert.equal(m({ i: "US0378331005", n: "whatever", u: "EUR" }), "AAPL");                       // bought in euros at another exchange
  assert.equal(m({ i: "US92826C8394", n: "VISA INC CLASS A" }), "V");
  assert.equal(m({ i: "US6701002056", n: "NOVO NORDISK A/S ADR" }), undefined);                  // the receipt, not the share
  assert.equal(m({ i: "US6701002056", n: "Novo Nordisk" }), undefined);
  assert.equal(m({ i: "DK0062498333", n: "Novo Nordisk" }), "NOVO-B.CO");
  assert.equal(m({ i: "DE0005190003", n: "BMW AG" }), undefined);                                // two share classes, one name
  assert.equal(m({ i: "FR0000120578", n: "SANOFI" }), "SAN.PA");
  assert.equal(m({ s: "SAN" }), undefined);                                                      // Santander or Sanofi
  assert.equal(m({ s: "AAPL" }), "AAPL"); assert.equal(m({ s: "BTC", a: "CRYPTO" }), undefined);
  assert.equal(m({ s: "SAN.ES" }, "XTB"), "SAN.MC"); assert.equal(m({ s: "SAN.FR" }, "XTB"), "SAN.PA"); assert.equal(m({ s: "AAPL.US" }, "XTB"), "AAPL"); assert.equal(m({ s: "IWDA.NL" }, "XTB"), undefined);
});

// Crypto wallets. Ledger's columns, types and signs are its own exporter's (@ledgerhq/live-common, csvExport.ts); Trezor's are BittyTax's.
const LH = "Operation Date,Status,Currency Ticker,Operation Type,Operation Amount,Operation Fees,Operation Hash,Account Name,Account xpub,Countervalue Ticker,Countervalue at Operation Date,Countervalue at CSV Export";
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
test("Ledger: a payment's amount includes its fee, a failed one costs only the fee, staking stays held", async () => {
  const b = await book("Ledger", [LH,
    "2024-01-02T10:00:00.000Z,Confirmed,BTC,IN,0.5,0.0001,h1,Bitcoin 1,xpub1,EUR,20000.00,40000.00",
    "2024-02-02T10:00:00.000Z,Confirmed,BTC,OUT,0.1001,0.0001,h2,Bitcoin 1,xpub1,EUR,4200.00,8008.00",
    "2024-02-02T10:00:00.000Z,Confirmed,BTC,IN,0.1,0.0001,h2,Bitcoin 2,xpub2,EUR,4200.00,8000.00",
    "2024-03-02T10:00:00.000Z,Confirmed,ETH,IN,2,0.001,h3,Ethereum 1,0xabc,EUR,5000.00,6000.00",
    "2024-03-03T10:00:00.000Z,Failed,ETH,OUT,1.002,0.002,h4,Ethereum 1,0xabc,EUR,2500.00,3006.00",
    "2024-03-04T10:00:00.000Z,Confirmed,ETH,FEES,0.003,0.003,h5,Ethereum 1,0xabc,EUR,7.00,9.00",
    "2024-03-04T10:00:00.000Z,Confirmed,ETH,NFT_OUT,1,,h5,Ethereum 1,0xabc,EUR,,",
    "2024-03-04T10:00:00.000Z,Confirmed,USDC,OUT,50,,h5,Ethereum 1,0xabc,EUR,46.00,43.00",
    "2024-03-01T10:00:00.000Z,Confirmed,USDC,IN,50,,h6,Ethereum 1,0xabc,EUR,46.00,43.00",
    "2024-04-01T10:00:00.000Z,Confirmed,DOT,IN,10,0.01,h7,Polkadot 1,1x,EUR,60.00,50.00",
    "2024-04-02T10:00:00.000Z,Confirmed,DOT,BOND,8,0.02,h8,Polkadot 1,1x,EUR,48.00,40.00", ""].join("\r\n"));
  assert.equal(b.base, "EUR"); assert.deepEqual(b.cash, []); assert.equal(b.pos.length, 3);
  near(find(b, "BTC").q, 0.4999); near(find(b, "ETH").q, 1.995); near(find(b, "DOT").q, 9.98);
  const btc = find(b, "BTC");
  assert.equal(btc.a, "CRYPTO"); assert.equal(btc.c, null); assert.equal(btc.o, undefined); near(btc.p, 80000); assert.equal(btc.on, "2026-12-18");
});
test("Ledger: an operation nobody knows is flagged, and a file without the older column is read", async () => {
  const old = LH.replace("Status,", "").replace("Account xpub", "Account id");
  const b = await book("Ledger", `${old}\n2024-01-02T10:00:00.000Z,SOL,IN,3,0.00001,h1,Solana 1,x,USD,300.00,450.00\n2024-01-03T10:00:00.000Z,SOL,TELEPORT,1,0.00001,h2,Solana 1,x,USD,100.00,150.00\n`);
  assert.equal(find(b, "SOL").o, 1); near(find(b, "SOL").q, 3); assert.equal(b.base, "USD");
});
const TH = "Timestamp;Date;Time;Type;Transaction ID;Fee;Fee unit;Address;Label;Amount;Amount unit;Fiat (EUR);Other";
const trezor = (...rows) => [TH, ...rows].join("\r\n");
test("Trezor: several accounts at once, one fee for a payment to two addresses, none for what arrives", async () => {
  const enc = (s) => new TextEncoder().encode(s), day = "2026-12-18";
  const r = await F.read([
    { name: "btc.csv", day, bytes: enc(trezor("1704189600;1/2/2024;10:00:00 AM GMT+1;RECV;t1;0.0002;BTC;bc1a;;1;BTC;40,000.00;", "1706868000;2/2/2024;10:00:00 AM GMT+1;SENT;t2;0.0001;BTC;bc1b;;0.2;BTC;8,500.00;", "1706868000;2/2/2024;10:00:00 AM GMT+1;SENT;t2;;BTC;bc1c;;0.1;BTC;4,250.00;", "1706968000;2/3/2024;1:00:00 PM GMT+1;SELF;t3;0.0003;BTC;bc1d;;0.0003;BTC;12.00;")) },
    { name: "eth.csv", day, bytes: enc(trezor("1704189600;1/2/2024;10:00:00 AM GMT+1;RECV;e1;0.001;ETH;0xa;;2;ETH;4,000.00;", "1704289600;1/3/2024;1:00:00 PM GMT+1;FAILED;e2;0.004;ETH;0xb;;1;ETH;2,000.00;", "1704189600;1/2/2024;10:00:00 AM GMT+1;RECV;e3;0.001;ETH;0xa;;100;USDT;92.00;", "1704389600;1/4/2024;1:00:00 PM GMT+1;SENT;e4;0.005;ETH;0xb;;100;USDT;92.00;")) }], "Trezor");
  const b = r.book; assert.ok(b, JSON.stringify(r)); assert.equal(b.base, "EUR"); assert.equal(b.pos.length, 2);
  near(find(b, "BTC").q, 0.6996); near(find(b, "ETH").q, 1.991);
});
test("Trezor: the same file chosen twice counts once", async () => {
  const f = { name: "a.csv", day: "2026-12-18", bytes: new TextEncoder().encode(trezor("1704189600;1/2/2024;10:00:00 AM GMT+1;RECV;t1;0.0002;BTC;bc1a;;1;BTC;40,000.00;")) };
  const r = await F.read([f, { ...f, name: "a (1).csv" }], "Trezor");
  assert.equal(r.book.pos.length, 1); assert.equal(find(r.book, "BTC").q, 1);
});
test("Trezor: more out than in means a file is missing, and nothing is guessed", async () => {
  const b = await book("Trezor", trezor("1706868000;2/2/2024;10:00:00 AM GMT+1;SENT;t2;0.0001;BTC;bc1b;;0.2;BTC;8,500.00;"));
  assert.equal(find(b, "BTC").o, 2); assert.equal(find(b, "BTC").q, null);
});
