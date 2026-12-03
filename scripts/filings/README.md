# Filing Analyzer data

Reads 10-K, 10-Q, 20-F and 13F filings from SEC EDGAR and writes what the
`/analyzer/` page shows: `data/filings/index.json` and one
`data/filings/{TICKER}/{accession}.json` per filing. Run weekly by
`.github/workflows/filings.yml`; only new accession numbers are read.

| File | What it does |
|---|---|
| `universe.py` | Writes `data/filings/universe.json`: the 100 largest S&P 500 companies by SPY weight (plus Intel), eight 20-F filers, eighteen 13F managers. Run by hand to move the list. |
| `edgar.py` | EDGAR client: User-Agent with `SEC_CONTACT_EMAIL`, eight requests a second. |
| `parse.py` | Filing HTML to pages of blocks, each with its section (Item 1A, 7, ...). Handles CSS page breaks and print-converted layouts (one box per page, one div per line). |
| `extract.py` | One Claude call per filing (structured output), then the literal check: a finding is kept only if its phrase is in one block word for word, has 2 to 12 words, and its value is in that block. |
| `keywords.py` | Rule-based tags (figures, risk, technology, stakes, rivals, products words, and the names Claude found) for the boxes the craft leaves. |
| `thirteenf.py` | 13F holdings reports without AI: cover, information table combined by CUSIP, findings from the figures and the previous report. |
| `run.py` | The orchestrator. `--only INTC`, `--dry-run`, `--force`, `--manual`, `--no-funds`, `--no-companies`. |

Sections read: 10-K Items 1, 1A, 1C, 3, 7, 7A; 10-Q MD&A, market risk, legal
proceedings, risk factors, other information; 20-F Items 3, 4, 5, 11. When they
are not recognised (or hold under 3,000 words) the whole report is read and the
file says so in `note`. A section is read up to 40,000 words.

Only the pages that hold a finding are stored, so a filing is 30 to 120 KB.

Local run:

```bash
SEC_CONTACT_EMAIL=you@example.com ANTHROPIC_API_KEY=... python3 scripts/filings/run.py --only INTC
```

## Manual findings (no API)

`--manual` takes a company filing's findings from
`data/filings-manual/{TICKER}/{accession}.json` instead of calling the API.
These are written by hand in a Claude Code session, in the same schema as the
API's answer. For a filing without that file, the run writes the text to read,
with the instructions and the schema, to `data/filings-manual/_text/` (not
versioned) and skips it. Manual findings pass the same literal check, and the
filing's `usage` says `{"model": "manual"}`.

```bash
SEC_CONTACT_EMAIL=you@example.com python3 scripts/filings/run.py --manual --only INTC
```
