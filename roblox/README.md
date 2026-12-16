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

## Investors

Four investors sit in the lounge: a family office (A$5M), a pension fund
(A$50M), an endowment (A$150M) and a sovereign fund (A$800M). Each invests once
your record passes its bar (days on record, return since launch, worst drawdown
over that record). Once in, it pays 2 and 20: 2% a year of management fee
(250 game days a year) and 20% of gains over its own high-water mark, taken
from its units, so the unit price you report stays gross. Your fees build up
as "Fees earned". At the first close past its drawdown limit an investor
redeems at that day's unit price; if paying it leaves the fund over its gross
limit, every position is cut pro rata. It can be pitched again after 10 days.
The lounge's back wall shows your own track record (each player sees theirs).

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

## Publish it

1. Build `AndraFloor.rbxlx` as above and open it in Roblox Studio, signed in
   with the account (or group) that will own the game.
2. *File → Publish to Roblox As…* → *Create new experience*. Name: **Andra
   Floor**. Description, for example: "Run your own hedge fund on a trading
   floor. Hire a team, trade, call the banks, raise money from investors.
   Play money only." Genre: Simulation. Devices: Computer, Phone, Tablet.
3. *Game Settings → Security*: turn on *Enable Studio Access to API Services*
   (to test saving in Studio). Published servers save funds and rankings
   without it.
4. On the Creator Hub (create.roblox.com → your experience):
   - *Places → Configure → Icon*: upload `assets/icon.png` (the horse, 512×512).
   - *Thumbnails*: upload `assets/thumb-1.jpg` … `thumb-6.jpg`.
   - Upload `andra-horse.png` under *Development Items → Decals/Images*, copy its
     asset id into `Theme.LOGO`, rebuild and publish again.
   - *Questionnaire* (Experience Guidelines / maturity): fill it in. The game
     has no violence, no real money, no user text; the trading is play money.
   - *Audience / Access*: start as *Private*, test with a friend on a phone and
     a computer, then set it *Public*.
5. Every later change: rebuild, open, *File → Publish to Roblox* (same
   experience). Running servers move to the new version when they restart.

Before going public, have the game reviewed by andra-legal: it shows options,
leverage and structured notes to a young audience, with play money.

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
