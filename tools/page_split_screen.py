"""Split screen (split-screen/): two, three or four pages of the site at once (owner-approved mock, 24 Dec 2026:
docs/proposals/split-screen.html). It is opened from the gear of the bar (gear_menu in build_site.py).

Each pane is a frame with a page of the site, so nothing is written twice: a page leaves out its header, footer and sky
when it is in one (THEME_BOOT marks it html.in-pane; assets/gear.css). The list a pane chooses from is the menu's own
(NAV_GROUPS), written once in the page so every language gets its words and addresses, and copied by assets/split.js.
"""
FIRST = ("live-markets/", "calendar/", "fed-rates/", "reports/")  # what a new reader finds


def pages(site):
    base = "../"
    groups = [(name, [(n, href) for n, href, _ in links]) for _, name, _, links in site.NAV_GROUPS]
    groups.append(("Forum", [("Forum", "forum/")]))
    items = "".join(f'<div><p>{name}</p>' + "".join(f'<a href="{base}{href}" data-p="{href}">{n}</a>' for n, href in links) + "</div>"
                    for name, links in groups)
    panes = "".join(f'<section class="sp-pane" aria-label="Pane {i}" data-first="{p}"><header><button type="button" class="sp-name" aria-expanded="false" aria-controls="sp-l{i}">'
                    f'<span translate="no"></span><svg viewBox="0 0 9 6" aria-hidden="true"><path d="M.5.5l4 4 4-4"/></svg></button>'
                    f'<button type="button" class="sp-max"><b>Enlarge</b><b>Back to panes</b></button></header>'
                    f'<div class="sp-list" id="sp-l{i}" hidden></div><iframe title="Pane {i}"></iframe></section>'
                    for i, p in enumerate(FIRST, 1))
    bars = "".join(f'<div class="sp-bar sp-bar--{k}" data-k="{k}" tabindex="0" role="separator" aria-orientation="{o}" aria-label="{label}" '
                   'aria-valuemin="25" aria-valuemax="75" aria-valuenow="50"></div>'
                   for k, o, label in (("x", "vertical", "Width of the panes"), ("y", "horizontal", "Height of the panes")))
    body = f"""<header class="sp-top"><a class="brand" href="{base}" aria-label="Andra Markets, home"><img src="{base}assets/andra-mark-dark.png" alt="" width="140" height="160"><span>Andra Markets</span></a>{site.gear_menu(base)}</header>
<h1 class="vh">Split screen</h1>
<nav id="sp-list" data-root="{base}" hidden>{items}</nav>
<main id="main" class="sp" data-n="4">{panes}{bars}</main>
<p class="sp-small">Split screen needs a wider window. <a href="{base}">Go to the home page</a></p>
<noscript><p>Split screen needs JavaScript.</p></noscript>"""
    return {"split-screen/": site.shell(
        title="Split screen: Andra Markets", desc="Two, three or four pages of Andra Markets at once.",
        body=body, home=base, base=base, path="split-screen/", scripts=("split.js",),
        nav=False, footer=False, scene=False, bare=("split.css",), index=False,
        head=f"\n<style>{site.VIEW_TRANSITION}</style>")}
