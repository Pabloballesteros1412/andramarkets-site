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

`assets/map-lanes.webp` is the World Bank and IMF Global Shipping Traffic Density; `assets/map-world.jpg` is the picture that
stands under the map while the tiles load. Submarine cables are left out: the one complete map of them does not allow this use.
