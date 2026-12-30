"""Offline circuit checks. Run BROWSER=/path/to/chromium python audit_canvas.py [app.html]."""
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

SIZES = [(1366, 768), (320, 568)]
EXAMPLE_COUNTS = [16, 21, 17, 18, 17, 22, 26, 22]
VIEWS = ["all", "power", "feedback", "sense", "injections"]

# A part may only exist in a detail view. Selection must reach its actual symbol,
# make it the single Tab target, and keep its center in the visible drawing.
LOCATIONS = r"""() => {
  const board = document.querySelector('.wb-stage .cxBoard');
  const revision = UI.projectRevision(), items = board.partList(), errors = [];
  const viewport = board.querySelector('.cxPane');
  for (const {key, label} of items) {
    if (!key || !label?.trim()) errors.push([key, 'missing key or label']);
    UI.wbSelect(key);
    if (!board.locate(key)) {
      errors.push([key, 'not found']);
      continue;
    }
    const active = board.querySelectorAll('.cxPart[tabindex="0"]'), part = active[0];
    if (active.length !== 1 || part.dataset.component !== key ||
        part.getAttribute('aria-pressed') !== 'true') {
      errors.push([key, 'selection', active.length, part?.dataset.component]);
      continue;
    }
    const rect = part.querySelector('.cxHalo').getBoundingClientRect();
    const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
    const pane = viewport.getBoundingClientRect();
    if (!(rect.width > 0 && rect.height > 0 &&
          x >= pane.left && x <= pane.right && y >= pane.top && y <= pane.bottom)) {
      errors.push([key, 'outside pane']);
    }
    if (UI.projectRevision() !== revision) errors.push([key, 'changed project']);
  }
  return {keys: items.map(x => x.key), errors};
}"""

# SVG line boxes include space above and below each label. Check those boxes
# for clipping and use actual glyph bounds to distinguish ink from line spacing.
LABELS = r"""mode => {
  const board = document.querySelector('.wb-stage .cxBoard');
  const button = board.querySelector('[data-canvas-view="' + mode + '"]');
  button.click();
  const svg = board.querySelector('.cxDrawing'), bounds = svg.getBoundingClientRect();
  const errors = [];
  const ctx = document.createElement('canvas').getContext('2d');
  const tags = [...svg.querySelectorAll('text')].map(n => {
    const label = n.textContent, box = n.getBoundingClientRect();
    if (box.left < bounds.left || box.right > bounds.right ||
        box.top < bounds.top || box.bottom > bounds.bottom) errors.push(['clipped', label]);
    ctx.font = getComputedStyle(n).font;
    const m = ctx.measureText(label), transform = n.getScreenCTM();
    const p = n.getStartPositionOfChar(0).matrixTransform(transform);
    const sx = box.width / m.width, sy = transform.d;
    const ink = {
      left: p.x - m.actualBoundingBoxLeft * sx, right: p.x + m.actualBoundingBoxRight * sx,
      top: p.y - m.actualBoundingBoxAscent * sy, bottom: p.y + m.actualBoundingBoxDescent * sy
    };
    if (!(ink.right > ink.left && ink.bottom > ink.top)) errors.push(['unmeasurable', label]);
    return [label, ink];
  });
  if (button.getAttribute('aria-pressed') !== 'true') errors.push('wrong view');
  if (!tags.length || !bounds.width || !bounds.height) errors.push('empty schematic');
  if (/\b(?:undefined|NaN|null)\b|\[object Object\]/.test(svg.innerHTML)) errors.push('invalid content');
  const bar = board.querySelector('.cxToolbar');
  if (bar.scrollWidth > bar.clientWidth) errors.push('toolbar overflow');
  for (let i = 0; i < tags.length; i++) {
    const [label, a] = tags[i];
    for (let j = i + 1; j < tags.length; j++) {
      const [other, b] = tags[j];
      const dx = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const dy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (dx > .75 && dy > .75) {
        errors.push(['overlap', label, other, dx, dy]);
      }
    }
  }
  return {count: tags.length, errors};
}"""


def resize(page, width, height):
    page.set_viewport_size({"width": width, "height": height})
    page.evaluate("() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))")


def run(page):
    failures = []
    page.set_default_timeout(20000)
    page.on("pageerror", lambda exc: failures.append(("browser", exc.stack or str(exc))))
    page.on("console", lambda msg: failures.append(("console", msg.text)) if msg.type == "error" else None)
    page.on("request", lambda req: failures.append(("network", req.url)) if req.url.startswith("http") else None)
    page.context.set_offline(True)
    source = Path(sys.argv[1] if len(sys.argv) > 1 else "Converter_Studio.html")
    page.goto(source.resolve().as_uri())
    ready = "UI.ready() && document.querySelector('.wb-stage .cxDrawing')"
    page.wait_for_function(ready)
    totals = [0] * len(SIZES)
    for index, expected in enumerate(EXAMPLE_COUNTS):
        resize(page, *SIZES[0])
        page.locator('.lab-tool[aria-label="Examples"]').click()
        choices = page.locator(".cs-examples button")
        assert choices.count() == len(EXAMPLE_COUNTS), "Unexpected SIMPLIS example count"
        name = choices.nth(index).locator("strong").inner_text()
        choices.nth(index).click()
        page.wait_for_function(ready)
        previous = None
        for j, (width, height) in enumerate(SIZES):
            resize(page, width, height)
            result = page.evaluate(LOCATIONS)
            keys = result["keys"]
            issues = result["errors"]
            if len(keys) != expected or len(set(keys)) != expected:
                issues.append(["expected unique components", expected, keys])
            if previous is not None and previous != keys:
                issues.append(["component list changed at mobile width", previous, keys])
            previous = keys
            if issues:
                failures.append((name, width, issues))
            totals[j] += len(keys)
            print("Example", index + 1, name, f"{width}x{height}", len(keys), "locations",
                  issues or "PASS")
    print("Component locations by viewport", totals)
    resize(page, 1536, 864)
    references = page.evaluate("PCM.EXAMPLES.map(q => q.id)")
    assert len(references) == len(set(references)) == 20, "Unexpected reference set"
    drawings = 0
    for ref in references:
        page.evaluate("id => UI.open(UI.example(PCM.EXAMPLES.find(q => q.id === id)), 'workbench')", ref)
        page.wait_for_function(ready)
        counts = []
        for mode in VIEWS:
            result = page.evaluate(LABELS, mode)
            if result["errors"]:
                failures.append((ref, mode, result["errors"]))
            counts.append(f"{mode}={result['count']}")
            drawings += 1
        print("Reference", ref, "labels at 1536x864", *counts)
    print("Reference drawings", drawings)
    print("Failures", failures)
    assert totals == [159, 159] and drawings == 100 and not failures
    print("PASS")


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ.get("BROWSER"), args=["--disable-gpu"])
        try:
            print("Chromium", browser.version, "offline")
            run(browser.new_page(viewport={"width": SIZES[0][0], "height": SIZES[0][1]}))
        finally:
            browser.close()
