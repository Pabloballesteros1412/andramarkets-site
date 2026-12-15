# Andra Floor (Roblox)

Run your own hedge fund on one Roblox trading floor. Every player starts a fund
with A$10M of play money, gives orders to their trader, hears each analyst's idea
of the day, hires and lets go of staff, calls three banks for products, pitches
investors for capital and climbs the fund rankings. All game text is in English.

## The team (Hiring)

Three candidates apply each day. Skill (1 to 5) shows as a range until you
interview them; what they ask leans on their true skill. Salaries are paid at
every close; letting someone go costs five days' pay.

- Analyst (up to 3): one idea a day each; more skill, more hits.
- Trader (1): cheaper execution with skill.
- Risk manager (1): cuts any position down past a stop at the close.
- Quant (1): shows the fair value of every bank quote and helps negotiation.

## The banks

Sterling & Vane, Halden Brothers and Meridian Bank each quote four of five
products a day, at their own markup over a Black-Scholes fair value: an S&P 500
put spread, a put on your largest long, a leverage line (gross limit 300%),
cheaper borrow for shorts, and an autocallable note (you invest 10% of the fund;
it pays a coupon when called, and loses below its barrier). Negotiating can
cut the margin; failing costs relationship with that bank.

## Open it in Roblox Studio

1. Install [Rojo](https://rojo.space) 7.4.
2. Build the place, then open `AndraFloor.rbxlx` in Roblox Studio:

```bash
rojo build default.project.json -o AndraFloor.rbxlx
```

   Or run `rojo serve` and connect with the Rojo plugin to live-sync edits.
3. To save funds and rankings, publish the place and turn on
   *Game Settings → Security → Enable Studio Access to API Services*. Without it
   the game runs, but funds last one session.
4. Upload `andra-horse.png` (repo root) to Roblox as an image and paste its
   asset id into `Theme.LOGO` in `src/shared/Theme.luau`. Until then the logo
   slots stay empty: the horse is never redrawn.

## How it is built

- `src/shared/Market.luau`: the simulated market. A pure function of the clock,
  so every server shows the same prices and saved funds stay valid. One game day
  is 10 minutes (`Config.DAY_SECONDS`), with a price every 5 seconds. Each day a
  few names carry a hidden catalyst; the analyst's high-conviction ideas point at
  them. Prices revert slowly to a base, so skill, not drift, makes money.
- `src/shared/Fund.luau`: one fund. Cash, positions, average cost, hedges, a unit
  price (so raising capital does not inflate returns), drawdown and the close.
- `src/shared/Config.luau`: tickers, sizes, limits, banks, products, roles, investors, tiers.
- `src/shared/Pricing.luau`: fair values (Black-Scholes) and each bank's daily quotes.
- `src/shared/Staff.luau`: candidates, salaries and what each role does.
- `src/shared/Theme.luau`, `Format.luau`: colours, type and how figures read.
  Red and green only on a rise or a fall, always with + or the true minus sign.
- `src/server/Floor.luau`, `Bots.luau`: build the floor and its robots and keep
  the shared screens live. `Main.server.luau`: clock, funds, saving, rankings,
  and every action, checked on the server.
- `src/client/Main.client.luau`, `Ui.luau`: the HUD and the panels.

## Tests

The pure modules (market, fund, format) run in plain Luau:

```bash
luau tests/run.luau
```

`tests/sim.luau` runs the real server script under [Lune](https://lune-org.github.io/docs)
with stand-in Players, DataStores and remotes, drives the clock through several
closes and calls every action (orders, ideas, hiring, each bank product):

```bash
lune run tests/sim.luau
```
