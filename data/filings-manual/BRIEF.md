# Reading filings by hand for the Filing Analyzer

The Filing Analyzer on andramarkets.com shows readers the key facts a filing
discloses. Findings are written by hand in a Claude Code session (no API) and
must pass the same literal check the API's findings pass.

## For each filing of your company

1. The text to read is `data/filings-manual/_text/{TICKER}-{accession}.txt`. Its
   header repeats the task and the JSON schema. It is the WHOLE report: cover,
   narrative sections and the financial statements with their notes (table rows
   start with "| "). Read all of it, in parts with offset/limit (it can run to
   100,000 words or more): findings should be spread across the document, not
   taken from the first pages. Section markers may be imperfect; that is fine.
2. Write `data/filings-manual/{TICKER}/{accession}.json`: an object with
   `findings`, `competitors`, `products`, `technologies` (schema in the header).
3. Check it: `python3 scripts/filings/check_manual.py data/filings-manual/{TICKER}/{accession}.json`.
   Fix every REJECTED line (copy the phrase again, exactly; or change the value
   so its figures or words appear in the same paragraph) and run it again until
   none is rejected.

Do not edit anything else, do not run `run.py`, do not commit.

## How many and which

- 10-K and 20-F: 22 to 25 findings. 10-Q: 18 to 24. Never more than 25.
- Spread them over the six categories (capital, risk, tech, stakes, rivals,
  products) as far as the filing supports. A 10-Q may have no rivals; a bank has
  little "tech". At least two categories need three or more findings.
- Use the financial statements too: net income, EPS, operating cash flow,
  capital spending, debt maturities, segment figures, share counts, and from the
  cover the market value held by non-affiliates and shares outstanding.
- Prefer what a careful reader would most want: results and their change,
  margins, cash and debt, guidance, big deals and stakes, named competitors,
  concentration (customers, countries), lawsuits with amounts, new products,
  facilities, events of the period. Skip boilerplate risk language that every
  company carries; prefer risks specific to this company, with a figure or name.
- Facts only. Never advice or a judgment about the stock: no "buy", "sell",
  "undervalued", "strong", "weak", "should". Labels describe; they do not judge.

## Each finding

- `value`: at most 12 characters, as a reader would quote it: `$52.9B`, `43%`,
  `+78%`, `−14%`, `18A`, `OHIO`, `AMD`. Every figure in the value must be written
  the same way in the paragraph of the phrase (`$52.9B` passes only if "52.9"
  is in it; from a table row of "37,416" write `$37,416M`). A word value
  (`OHIO`) must be a word of that paragraph.
- A value that is a rise or a fall carries its sign: `+9%`, `−14%`, `−$1,612M`
  (use the minus sign −, not a hyphen). Levels (revenue, cash) carry no sign.
- `label`: one plain English line under 90 characters saying what the value is,
  with the period when it matters ("Q3 2026 revenue, up $2.9B on a year earlier").
- `category`: one of the six.
- `phrase`: 2 to 12 consecutive words copied character for character from ONE
  line of the text, containing or next to the value. Not across lines; not from
  a `[[p.` marker. For a table row (a line starting "| "), copy without the
  "| ". Each phrase must be different.
- `page` and `section`: from the nearest `[[p.N · …]]` marker above the phrase
  (section as the key in the marker, e.g. `1A`; for "Part II Item 1" write `II.1`).
- `kind`: `pos` favourable for the company, `neg` unfavourable, `neutral`.

`competitors`, `products`, `technologies`: names exactly as written in the text,
at most 25 each (competitors: companies named as competing with this one).

## Example (Intel 10-K)

```json
{"value": "14A", "label": "Next node could be paused without a big external customer",
 "category": "risk", "phrase": "pause or discontinue our pursuit of Intel 14A",
 "page": 20, "section": "7", "kind": "neg"}
```
