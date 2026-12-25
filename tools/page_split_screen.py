"""Split screen (split-screen/): two, three or four Andra Markets at once (owner, 24 and 25 Dec 2026: "quiero que cada parte sea la
propia web"). It is opened from the gear of the bar (gear_menu in build_site.py).

Each pane is a frame with the whole site: its own header, menu, gear, sky and footer, and all of them open on the homepage.
THEME_BOOT marks a page in one html.in-pane: its gear is shown at every width (assets/gear.css) and its Split screen speaks to
this page (assets/lang.js, assets/split.js). There is no bar of this page's own.
"""


def pages(site):
    base = "../"
    panes = "".join(f'<iframe class="sp-pane" title="Pane {i}"></iframe>' for i in range(1, 5))
    bars = "".join(f'<div class="sp-bar sp-bar--{k}" data-k="{k}" tabindex="0" role="separator" aria-orientation="{o}" aria-label="{label}" '
                   'aria-valuemin="25" aria-valuemax="75" aria-valuenow="50"></div>'
                   for k, o, label in (("x", "vertical", "Width of the panes"), ("y", "horizontal", "Height of the panes")))
    body = f"""<h1 class="vh">Split screen</h1>
<main id="main" class="sp" data-n="4" data-root="{base}">{panes}{bars}</main>
<p class="sp-small">Split screen needs a wider window. <a href="{base}">Go to the home page</a></p>
<noscript><p>Split screen needs JavaScript.</p></noscript>"""
    return {"split-screen/": site.shell(
        title="Split screen: Andra Markets", desc="Two, three or four pages of Andra Markets at once.",
        body=body, home=base, base=base, path="split-screen/", scripts=("split.js",),
        nav=False, footer=False, scene=False, bare=("split.css",), index=False,
        head=f"\n<style>{site.VIEW_TRANSITION}</style>")}
