# Andra Floor (Roblox)

Run your own hedge fund on one Roblox trading floor. Every player starts a fund
with A$10M of play money, gives orders to their trader, hears the analyst's idea
of the day, calls a bank for a hedge, pitches investors for capital and climbs
the fund rankings. All game text is in English.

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
- `src/shared/Config.luau`: tickers, sizes, limits, banks, investors, tiers.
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
