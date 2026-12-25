# Translation glossary

The site's own names and the terms that recur, in the four languages besides English
(owner-approved, 11 Dec 2026). Every translation of the catalogue (`es.json`, `pt.json`,
`fr.json`, `de.json`) follows it, by hand or by `tools/i18n_translate.py`.

## How the site writes

- Plain, direct and short, as the English. Address the reader as **tú** (es), **você** (pt, Brazilian),
  **vous** (fr) and **du** (de). Sentence case in headings, as the English (German nouns keep their capital).
- The motto "Markets, on the record." stays in English wherever it appears (owner, 11 Dec 2026).
- Never translated: Andra Markets, tickers and symbols (AAPL, S&P 500, VIX, EUR/USD), company,
  bank, fund, exchange, index and product names (Bloomberg, TradingView, Polymarket, Kalshi,
  Binance, Lightning, Black-Scholes), agencies and their acronyms (Fed, FOMC, ECB, BoE, BoJ,
  BLS, BEA, SEC, CFTC, FINRA, NBER, FRED, IMF), people's names, file formats (PDF, CSV), units
  of code. A firm's or a programme's own English name (Summer Analyst Program) stays as it is.
- Placeholders are kept exactly: `<0>…</0>` and `<1/>` are the page's own elements (links, bold,
  icons), `{0}` a figure or a date the page fills in its language's format. Each must appear in
  the translation as often as in the key; they may move where the language needs them.
- Figures: never write a figure into a translation; they are placeholders. Units: bp → pb (es,
  pt, fr), Bp. (de); bn → mil M (es), bi (pt), Md (fr), Mrd. (de); tn → bill. (es), tri (pt),
  bn (fr: billion), Bio. (de); m (million) → M (es, pt), M (fr), Mio. (de); k → mil (es, pt), k (fr), Tsd. (de).
  % stays %. The minus sign (−) and plus sign (+) of a move stay where they are.
- French typography: a no-break space (U+00A0) before `:` and inside « », a narrow no-break
  space (U+202F) before `;`, `?`, `!`. Spanish opens `¿` and `¡`. Quotation marks: “ ” in es and pt
  as the English, « » in fr, „ “ in de.

## The site's names

| English | Español | Português | Français | Deutsch |
|---|---|---|---|---|
| Markets | Mercados | Mercados | Marchés | Märkte |
| Research | Análisis | Análises | Recherche | Research |
| Hedge Fund Data | Hedge fund | Hedge fund | Hedge fund | Hedgefonds-Daten |
| Tools | Herramientas | Ferramentas | Outils | Tools |
| Crypto | Cripto | Cripto | Crypto | Krypto |
| Careers | Carreras | Carreiras | Carrières | Karriere |
| Forum | Foro | Fórum | Forum | Forum |
| Contact us | Contacto | Contato | Contact | Kontakt |
| Sign in | Entrar | Entrar | Se connecter | Anmelden |
| Account | Cuenta | Conta | Compte | Konto |
| Search | Buscar | Buscar | Rechercher | Suchen |
| Menu / Close | Menú / Cerrar | Menu / Fechar | Menu / Fermer | Menü / Schließen |
| Live Markets | Mercados en vivo | Mercados ao vivo | Marchés en direct | Märkte live |
| Dashboards | Paneles | Painéis | Tableaux de bord | Dashboards |
| Fed & Rates | Fed y tipos | Fed e juros | Fed et taux | Fed & Zinsen |
| Calendar | Calendario | Calendário | Calendrier | Kalender |
| Market Map | Mapa de mercados | Mapa dos mercados | Carte des marchés | Marktkarte |
| World / World markets | Mundo / Mercados del mundo | Mundo / Mercados do mundo | Monde / Marchés du monde | Welt / Weltmärkte |
| FX | Divisas | Câmbio | Changes | Devisen |
| Companies | Empresas | Empresas | Entreprises | Unternehmen |
| Daily note / close note | Nota diaria / nota de cierre | Nota diária / nota de fechamento | Note quotidienne / note de clôture | Tagesnotiz / Schlussnotiz |
| Research Library | Biblioteca de análisis | Biblioteca de análises | Bibliothèque de recherche | Research-Bibliothek |
| Chart of the day | Gráfico del día | Gráfico do dia | Graphique du jour | Chart des Tages |
| Central banks | Bancos centrales | Bancos centrais | Banques centrales | Zentralbanken |
| Recession watch | Vigilancia de recesión | Radar de recessão | Veille récession | Rezessionsradar |
| Market history | Historia del mercado | História do mercado | Histoire du marché | Marktgeschichte |
| Filing Analyzer | Analizador de informes | Analisador de relatórios | Analyseur de rapports | Bericht-Analyzer |
| Ships / From orbit / Jets | Barcos / Desde la órbita / Jets | Navios / Da órbita / Jatos | Navires / Depuis l'orbite / Jets | Schiffe / Aus dem Orbit / Jets |
| Attention / Predictions / Positioning | Atención / Predicciones / Posicionamiento | Atenção / Previsões / Posicionamento | Attention / Prédictions / Positionnement | Aufmerksamkeit / Prognosen / Positionierung |
| Insiders / Power | Insiders / Energía | Insiders / Energia | Initiés / Énergie | Insider / Strom |
| Lab | Laboratorio | Laboratório | Labo | Labor |
| Simulators | Simuladores | Simuladores | Simulateurs | Simulatoren |
| Options / Bonds | Opciones / Bonos | Opções / Títulos | Options / Obligations | Optionen / Anleihen |
| Risk & portfolio | Riesgo y cartera | Risco e carteira | Risque et portefeuille | Risiko & Portfolio |
| Valuation & growth | Valoración y crecimiento | Valuation e crescimento | Valorisation et croissance | Bewertung & Wachstum |
| Market replays | Repeticiones de mercado | Replays de mercado | Rejouer le marché | Markt-Replays |
| Strategy games | Juegos de estrategia | Jogos de estratégia | Jeux de stratégie | Strategiespiele |
| Trading Simulator | Simulador de trading | Simulador de trading | Simulateur de trading | Trading-Simulator |
| Trade the History | Opera la historia | Opere a história | Tradez l'histoire | Handle die Geschichte |
| Panic Test | Test de pánico | Teste de pânico | Test de panique | Panik-Test |
| Guess the Fed | Adivina la Fed | Adivinhe o Fed | Devinez la Fed | Errate die Fed |
| Portfolio Builder | Constructor de carteras | Construtor de carteiras | Constructeur de portefeuille | Portfolio-Baukasten |
| Your fund | Tu fondo | Seu fundo | Votre fonds | Dein Fonds |
| Leagues | Ligas | Ligas | Ligues | Ligen |
| Where it trades | Dónde cotiza | Onde negocia | Où ça s'échange | Wo gehandelt wird |
| Prices / Compare / Pulse | Precios / Comparar / Pulso | Preços / Comparar / Pulso | Prix / Comparer / Pouls | Preise / Vergleich / Puls |
| Liquidations / Derivatives / Network | Liquidaciones / Derivados / Red | Liquidações / Derivativos / Rede | Liquidations / Dérivés / Réseau | Liquidationen / Derivate / Netzwerk |
| Stablecoins & DeFi | Stablecoins y DeFi | Stablecoins e DeFi | Stablecoins et DeFi | Stablecoins & DeFi |
| Interview prep | Preparación de entrevistas | Preparação para entrevistas | Préparation aux entretiens | Interviewvorbereitung |
| Interview simulator | Simulador de entrevistas | Simulador de entrevistas | Simulateur d'entretien | Interview-Simulator |
| Break into Wall Street | Entra en Wall Street | Entre em Wall Street | Percer à Wall Street | Der Weg nach Wall Street |
| Recruiting calendar | Calendario de selección | Calendário de recrutamento | Calendrier de recrutement | Recruiting-Kalender |
| Firms | Firmas | Empresas do setor | Établissements | Firmen |
| Application tracker | Seguimiento de candidaturas | Acompanhamento de candidaturas | Suivi des candidatures | Bewerbungs-Tracker |
| Division test | Test de división | Teste de divisão | Test de division | Bereichstest |
| CV builder | Creador de CV | Criador de currículo | Créateur de CV | Lebenslauf-Builder |
| Methodology / Data sources | Metodología / Fuentes de datos | Metodologia / Fontes de dados | Méthodologie / Sources des données | Methodik / Datenquellen |
| Legal notice / Privacy and cookies | Aviso legal / Privacidad y cookies | Aviso legal / Privacidade e cookies | Mentions légales / Confidentialité et cookies | Impressum / Datenschutz und Cookies |
| Cookie settings | Ajustes de cookies | Configurações de cookies | Paramètres des cookies | Cookie-Einstellungen |
| For information only. Not investment advice. | Solo información. No es asesoramiento de inversión. | Apenas informação. Não é recomendação de investimento. | À titre d'information uniquement. Ceci n'est pas un conseil en investissement. | Nur zur Information. Keine Anlageberatung. |
| In English | En inglés | Em inglês | En anglais | Auf Englisch |

## Market terms

| English | Español | Português | Français | Deutsch |
|---|---|---|---|---|
| close (the session's) | cierre | fechamento | clôture | Schluss |
| move / change | movimiento / variación | movimento / variação | mouvement / variation | Bewegung / Veränderung |
| equities / stocks | renta variable / acciones | ações | actions | Aktien |
| bonds / Treasuries | bonos / Treasuries | títulos / Treasuries | obligations / Treasuries | Anleihen / Treasuries |
| yield / yield curve | rentabilidad / curva de tipos | rendimento / curva de juros | rendement / courbe des taux | Rendite / Zinskurve |
| policy rate | tipo oficial | taxa básica | taux directeur | Leitzins |
| earnings | resultados | resultados | résultats | Quartalszahlen |
| spread | diferencial | spread | écart | Spread |
| volatility | volatilidad | volatilidade | volatilité | Volatilität |
| commodities | materias primas | commodities | matières premières | Rohstoffe |
| hedge fund | hedge fund | hedge fund | hedge fund | Hedgefonds |
| watchlist | lista de seguimiento | lista de acompanhamento | liste de suivi | Watchlist |
| short (a position) | corto / ponerse corto | vendido / vender a descoberto | short / vendre à découvert | Short / leerverkaufen |
| Buy / Sell / Short | Comprar / Vender / Corto | Comprar / Vender / Vender a descoberto | Acheter / Vendre / Short | Kaufen / Verkaufen / Short |
