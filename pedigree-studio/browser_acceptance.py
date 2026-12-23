"""Real-browser acceptance for the standalone Studio; no external services or credentials."""
import argparse
import contextlib
import functools
import http.server
import json
import struct
import threading
import zlib
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
PROJECT_KEY = "dtf-pedigree-project-v1"


@contextlib.contextmanager
def serve():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    worker = threading.Thread(target=server.serve_forever, daemon=True)
    worker.start()
    try:
        yield f"http://127.0.0.1:{server.server_port}/index.html"
    finally:
        server.shutdown()
        server.server_close()
        worker.join()


def png_info(data):
    assert data[:8] == b"\x89PNG\r\n\x1a\n", "PNG signature"
    pos = 8
    dimensions = density = None
    seen_end = False
    while pos < len(data):
        length = struct.unpack_from(">I", data, pos)[0]
        end = pos + 12 + length
        assert end <= len(data), "Truncated PNG chunk"
        kind = data[pos + 4:pos + 8]
        payload = data[pos + 8:end - 4]
        assert zlib.crc32(kind + payload) & 0xffffffff == struct.unpack_from(">I", data, end - 4)[0], kind
        if kind == b"IHDR":
            dimensions = struct.unpack_from(">II", payload)
        if kind == b"pHYs":
            assert density is None, "Duplicate density metadata"
            density = struct.unpack(">IIB", payload)
        if kind == b"IEND":
            seen_end = True
            assert end == len(data)
        pos = end
    assert seen_end and dimensions and density == (11811, 11811, 1), (dimensions, density)
    return dimensions


def accepted(page, cards=1):
    state = page.locator("body").get_attribute("data-rejected")
    assert state == "false", page.locator("#status").inner_text()
    assert page.locator("#art [data-cultivar]").count() == cards
    assert page.locator("#art [data-slot]").count() == 62 * cards
    assert page.evaluate("window.studio.exportOK(true)"), page.locator("#status").inner_text()


def proof(page, expected, target):
    page.locator("#makeProof").click()
    page.locator("#proofImage").wait_for(state="visible", timeout=60000)
    assert page.locator("#proofImage").evaluate("(im) => [im.naturalWidth,im.naturalHeight]") == list(expected)
    raw = page.evaluate("async () => Array.from(new Uint8Array(await (await fetch(document.querySelector('#proofImage').src)).arrayBuffer()))")
    data = bytes(raw)
    assert png_info(data) == expected
    target.write_bytes(data)
    page.locator("#closeProof").click()


def run(engine, url, out):
    errors = []
    with sync_playwright() as p:
        browser = getattr(p, engine).launch(headless=True)
        context = browser.new_context(viewport={"width": 1440, "height": 900}, accept_downloads=True)
        page = context.new_page()
        page.set_default_timeout(60000)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("dialog", lambda dialog: dialog.accept())
        page.goto(url)
        page.wait_for_function("!!window.studio")
        names = page.locator("#cultivar option").evaluate_all("(options) => options.map(o=>o.value)")
        assert len(names) == 21, names
        original = page.evaluate("window.studio.db")
        assert len(original) == 47 and len({r["identityId"] for r in original.values()}) == 47
        assert all(r["identityId"] for r in original.values())
        for width in (1440, 390):
            page.set_viewport_size({"width": width, "height": 900})
            for name in names:
                page.locator("#cultivar").select_option(name)
                accepted(page)
        page.set_viewport_size({"width": 1440, "height": 900})
        page.locator("#cultivar").select_option("Blue Mango F1")
        proof(page, (1575, 1200), out / f"{engine}-blue-mango-f1.png")
        page.locator("#cultivar").select_option("Blue Mango F4 (Regular)")
        proof(page, (1575, 1200), out / f"{engine}-blue-mango-f4.png")
        page.locator("#repeatCard").click()
        accepted(page, 4)
        proof(page, (3300, 2550), out / f"{engine}-letter.png")
        page.reload()
        page.wait_for_function("!!window.studio")
        assert page.locator("#mode").input_value() == "four"
        accepted(page, 4)
        assert page.evaluate("window.studio.db") == original, "Reload changed records or stable IDs"
        page.locator("#mode").select_option("single")
        backup = {"schema": "dtf-breeder-pedigree", "version": 2, "records": [
            {"child": "Fixture cross", "a": "Somango XXL", "b": "Blue Glue"},
            {"child": "Blue Mango F1", "a": "Blueberry Butcher", "b": "Somango XXL"}
        ]}
        page.locator("#builderFile").set_input_files({"name": "fixture.json", "mimeType": "application/json", "buffer": json.dumps(backup).encode()})
        page.wait_for_function("!document.querySelector('#builderApply').disabled")
        assert "1 existing conflict(s)" in page.locator("#builderState").inner_text()
        assert "Fixture cross" not in page.evaluate("window.studio.db")
        page.locator("#builderApply").click()
        page.wait_for_function("Object.hasOwn(window.studio.db,'Fixture cross')")
        changed = page.evaluate("window.studio.db")
        assert changed["Blue Mango F1"] == original["Blue Mango F1"]
        assert changed["Fixture cross"]["parents"] == ["Blue Cali Glue F1", "Somango XXL"]
        assert changed["Fixture cross"]["status"] == "reported"
        page.locator("#cultivar").select_option("Fixture cross")
        assert page.locator("body").get_attribute("data-rejected") == "true"
        assert not page.evaluate("window.studio.exportOK(true)")
        page.reload()
        page.wait_for_function("!!window.studio")
        assert page.evaluate("window.studio.db") == changed
        page.locator("#cultivar").select_option("Blue Mango F1")
        accepted(page)
        page.locator("#art [data-slot]").first.evaluate("(e)=>e.dataset.name='tampered'")
        assert not page.evaluate("window.studio.exportOK(true)")
        assert not errors, errors
        browser.close()
    print(f"{engine}: 42 card/viewport cases, 3 PNG proofs, reload, transactional import and tamper rejection passed")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--engine", choices=("chromium", "firefox"), default="chromium")
    parser.add_argument("--output", type=Path, default=ROOT / "browser-proofs")
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    with serve() as url:
        run(args.engine, url, args.output)
