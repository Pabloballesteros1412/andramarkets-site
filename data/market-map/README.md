# Market Map: where the places and lines come from

Read once, December 2026. `tools/page_market_map.py` turns these files into the scripts beside the page. Nothing here is estimated;
a field a source does not give is left empty and the card leaves it out.

| File | What | Source |
|---|---|---|
| `places.json` | LNG terminals, coal mines, steel plants | Global Energy Monitor trackers, CC BY 4.0 |
| | Refineries, oil terminals and storage, oil and gas fields, offshore platforms | OGIM v3.1, Environmental Defense Fund (Zenodo 24505991), CC BY 4.0. Seventeen refineries carry a newer capacity, from Wikipedia and the trade press |
| | Mines and smelters | Open database on global coal and metal mine production, Jasansky and others (Zenodo 7369478), CC BY 4.0. Its last full year is 2018 or 2019 for most mines: the card says the year |
| | Power stations | Global Power Plant Database, World Resources Institute, CC BY 4.0 |
| | Ports | IMF PortWatch |
| | Airports | OurAirports (public domain); cargo from ACI |
| | Chip plants | Placed by hand and checked on the satellite image |
| | Exchanges, central banks, delivery hubs | Wikidata and Wikipedia, checked on the satellite image |
| `lines.json` | Gas pipelines | Global Energy Monitor, CC BY 4.0, simplified |
| | Oil pipelines | OGIM v3.1, CC BY 4.0, simplified |
| | Railways and rivers | Natural Earth (public domain) |
| `sea.json` | Thirty trade routes: distance, passages, the way round each closure | Shortest way on the Eurostat maritime network (the searoute data), worked out by us |
| `net.json` | The network the Route planner searches | Eurostat maritime network |
| `straits.json` | The 28 chokepoints and where they are | IMF PortWatch. Their transits come at build time from `.cache/hf/ships.json` |
| `countries.json` | Borders | Natural Earth 1:50m (public domain), simplified |
| | What each country sells, its rank and share, and who buys it, 2024 | CEPII BACI, from UN Comtrade, Etalab Open Licence 2.0. "Other Asia, nes" is Taiwan |
| `trade.json` | 74 goods: who sells each and where each buyer buys it, 2024, by value | The same. Goods sent on through a third country count as that country's |
| `owners.json` | Listed companies, and how the sources write their names | Matched by us to the owners in `places.json`; the last close comes at build time from the company pages |
| `cams.json` | Live streams on YouTube: the video, the place it shows, its kind and who streams it | Placed by hand, 1 January 2027, from each stream's own title. `tools/cams_data.py` checks every six hours that each may still be embedded |
| `wayback.json` | Releases of Esri's World Imagery Wayback, and the eight places of Then and now with the day of each photograph | Esri, Vantor, Earthstar Geographics |

Not kept here: earthquakes (USGS), storms and volcanoes (NASA EONET), from `tools/events_data.py`, and heat (NASA FIRMS), from
`tools/orbit_data.py`, both in `.cache/hf/`; a copy older than a day is left out of the page. Nor the cameras' lists (`tools/cams_data.py`, `.cache/hf/cams.json`):
traffic cameras from each road authority's open list and Windy's webcams from its API; only where each is and what it is called is kept. The scripts that made the files are in
`docs/proposals/market-map-3-src/`.

`assets/map-lanes.webp` is the World Bank and IMF Global Shipping Traffic Density; `assets/map-world.jpg` is the picture that
stands under the map while the tiles load. Submarine cables are left out: the one complete map of them does not allow this use.
