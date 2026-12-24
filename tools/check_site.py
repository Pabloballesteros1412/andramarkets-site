#!/usr/bin/env python3
"""Check the built site before it is published.

Run after tools/build_site.py. It fails (exit 1) when a page that must carry
content came out without it, so a broken build never replaces the live site:
the last good deploy stays up and GitHub emails the owner about the failed run.

Checks:
- every published close note has its page, and every section the note has
  text for (takeaways, desk view, what we watch, equities, ...) is on it;
- the homepage index lists every section of the inner pages' menu, and each of
  those sections was built as a page of its own;
- every page carries its Content Security Policy before any script, and the
  policy allows each inline script the page runs (by hash), so no script on
  the live site is blocked and no unlisted one runs;
- with SITE_URL set: sitemap.xml lists the homepage and every published close
  note and no redirect, robots.txt points to it, feed.xml is valid RSS with
  the newest note; with SITE_URL unset, none of the three exists;
- with CF_ANALYTICS_TOKEN set: every page but the redirects carries Cloudflare's
  visit count with that token, its policy lets the beacon load and report, and
  the privacy policy describes it; unset, no page carries it.

    python3 tools/check_site.py
"""
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_site as site  # noqa: E402  (the same lists the build uses)

ROOT = site.ROOT


# Sections every full note carries. Listed here, not read from the build, so the check
# still holds if the build's own list is lost (as on 31 Oct 2026, when another list of
# the same name replaced it and every note page shipped without its body).
CORE = ("takeaways", "desk_view", "watching")
NOT_SECTIONS = ("headline", "standfirst")


def check_notes():
    problems, warnings = [], []
    known = set(CORE) | {f for f, _ in site.SECTIONS if re.fullmatch(r"[a-z_]+", f)}
    notes = site.load_notes()
    for rec in notes:
        page = site.REPORTS / rec["date"] / "index.html"
        if not page.exists():
            problems.append(f"reports/{rec['date']}/: page missing")
            continue
        html = page.read_text(encoding="utf-8")
        for field, value in (rec.get("note") or {}).items():
            if field in NOT_SECTIONS or not value:
                continue
            if f'id="s-{field.replace("_", "-")}"' in html:
                continue
            msg = f"reports/{rec['date']}/: the note's {field} is not on the page"
            # a field the site has never shown (new in the agent's output) only warns
            (problems if field in known else warnings).append(msg)
    return len(notes), problems, warnings


def nav_links(html, pattern):
    m = re.search(pattern, html, re.S)
    # page links only: the menu's icons are <use href="#i-..."> too, and the language row
    # (links with hreflang: the same page in another language) is not a section
    return [h for a, h in re.findall(r'(<a [^>]*href="(?:\.\./)*([^"]*)"[^>]*>)', m.group(1)) if "hreflang" not in a] if m else []


def check_home():
    """The homepage index is the homepage's only menu: it must list every section the
    inner pages' menu lists."""
    home = nav_links((ROOT / "index.html").read_text(encoding="utf-8"),
                     r'<main id="main">(.*?)</main>')
    menu = nav_links((site.REPORTS / "index.html").read_text(encoding="utf-8"),
                     r'<nav class="nav"[^>]*>(.*?)</nav>')
    if not home:
        return ["index.html: the section index is empty"]
    # The groups' own links: the homepage gives each group's map, and the sections the phone menu
    # opens under a group (nav__sec, 24 Dec 2026) are reached from there; the account and contact
    # words (nav__acct) are in the homepage's bar. All of them must still exist, below.
    groups = nav_links(re.sub(r'<div class="nav__(?:sec|acct)".*?(?=<div class="nav__group">|<div class="nav__acct">|<nav class="langs)', "",
                              (site.REPORTS / "index.html").read_text(encoding="utf-8"), flags=re.S),
                       r'<nav class="nav"[^>]*>(.*?)</nav>')
    if len(groups) < len(site.NAV_GROUPS):
        problems = ["reports/index.html: the menu lacks a group"]
        return problems
    missing = [h for h in groups if h not in home]
    problems = [f"index.html: the section index lacks {', '.join(missing)}"] if missing else []
    # every section the menu lists is a page of its own (Tools' themes since 4 Nov 2026);
    # Companies is built only when its data is cached, and the deploy then leaves it out
    unbuilt = [h for h in menu if h != "companies/" and not (ROOT / h.split("#")[0] / "index.html").is_file()]
    if unbuilt:
        problems.append(f"the menu links to pages that were not built: {', '.join(unbuilt)}")
    return problems


def check_discovery():
    """The sitemap, robots.txt and feed: complete with SITE_URL, absent without it."""
    files = {name: ROOT / name for name in site.DISCOVERY}
    if not site.SITE_URL:
        return [f"{name}: written without SITE_URL" for name, f in files.items() if f.exists()]
    missing = [name for name, f in files.items() if not f.exists()]
    if missing:
        return [f"{name}: missing" for name in missing]
    problems = []
    try:
        ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
        locs = {e.text for e in ET.parse(files["sitemap.xml"]).getroot().findall("s:url/s:loc", ns)}
        feed = ET.parse(files["feed.xml"]).getroot()
    except ET.ParseError as e:
        return [f"sitemap.xml or feed.xml: not valid XML ({e})"]
    notes = site.load_notes()
    wanted = [site.abs_url()] + [site.abs_url(f"reports/{r['date']}/") for r in notes]
    problems += [f"sitemap.xml: lacks {u}" for u in wanted if u not in locs]
    for loc in locs:
        page = ROOT / loc[len(site.SITE_URL) + 1:] / "index.html"
        if not page.exists():
            problems.append(f"sitemap.xml: {loc} has no page")
        elif 'name="robots" content="noindex"' in page.read_text(encoding="utf-8"):
            problems.append(f"sitemap.xml: {loc} is a redirect")
    if site.abs_url("sitemap.xml") not in files["robots.txt"].read_text(encoding="utf-8"):
        problems.append("robots.txt: does not point to the sitemap")
    links = [e.text for e in feed.findall("channel/item/link")]
    if not links:
        problems.append("feed.xml: no items")
    elif notes and site.abs_url(f"reports/{notes[0]['date']}/") not in links:
        problems.append("feed.xml: lacks the newest close note")
    return problems


def check_csp():
    """Each page's policy comes before its first script and covers every inline script."""
    problems = []
    for f in site.generated_pages():
        html = f.read_text(encoding="utf-8")
        rel = f.relative_to(ROOT).as_posix()
        m = re.search(r'<meta http-equiv="Content-Security-Policy" content="([^"]*)">', html)
        if not m:
            problems.append(f"{rel}: no Content Security Policy")
            continue
        first_script = html.find("<script")
        if first_script >= 0 and first_script < m.start():
            problems.append(f"{rel}: a script comes before the Content Security Policy")
        try:
            hashes = site.inline_hashes(html)
        except site.UnknownInlineScript as e:
            problems.append(f"{rel}: {e}")
            continue
        missing = [h for h in hashes if h not in m.group(1)]
        if missing:
            problems.append(f"{rel}: {len(missing)} inline script(s) not allowed by the policy")
    return problems


def check_analytics():
    """Cloudflare's visit count: on every page but the redirects with the token, on none without."""
    problems = []
    beacon = f'src="{site.BEACON_SRC}"'
    for f in site.generated_pages():
        html = f.read_text(encoding="utf-8")
        rel = f.relative_to(ROOT).as_posix()
        counted = beacon in html
        if not site.ANALYTICS_TOKEN or 'name="robots" content="noindex"' in html:
            if counted:
                problems.append(f"{rel}: carries the visit count" + ("" if site.ANALYTICS_TOKEN else " without CF_ANALYTICS_TOKEN"))
            continue
        if not counted or f'"token": "{site.ANALYTICS_TOKEN}"' not in html:
            problems.append(f"{rel}: lacks the visit count")
            continue
        m = re.search(r'<meta http-equiv="Content-Security-Policy" content="([^"]*)">', html)
        if m and not ("https://static.cloudflareinsights.com" in m.group(1) and site.BEACON_REPORT in m.group(1)):
            problems.append(f"{rel}: the Content Security Policy blocks the visit count")
    privacy = ROOT / "privacy" / "index.html"
    if site.ANALYTICS_TOKEN and privacy.exists() and "Cloudflare Web Analytics" not in privacy.read_text(encoding="utf-8"):
        problems.append("privacy/index.html: does not describe the visit count")
    return problems


def main():
    n, problems, warnings = check_notes()
    problems += check_csp()
    problems += check_home()
    problems += check_discovery()
    problems += check_analytics()
    for w in warnings[:20]:
        print(f"::warning::{w}")
    if problems:
        for p in problems[:40]:
            print(f"::error::{p}")
        if len(problems) > 40:
            print(f"::error::... and {len(problems) - 40} more")
        sys.exit(1)
    print(f"site check passed: {n} close note pages, homepage index, Content Security Policy"
          + (", sitemap, robots.txt and feed" if site.SITE_URL else "")
          + (", visit count" if site.ANALYTICS_TOKEN else ""))


if __name__ == "__main__":
    main()
