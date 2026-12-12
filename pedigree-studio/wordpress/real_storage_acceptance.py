"""Real HTTP, WordPress cookie/nonce and MariaDB integration. Disposable fixture only."""
import json
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:18765"
ROOT = Path(__file__).resolve().parents[2]
PLUGIN = "dtf-pedigree-storage"
ROUTE = BASE + "/?rest_route=/dtf-pedigree/v1/project"

def wp(*args):
    return subprocess.check_output(
        ["docker", "compose", "-f", "pedigree-studio/wordpress/integration.compose.yml",
         "run", "--rm", "-T", "cli", *args], cwd=ROOT, text=True
    )

def login(browser, name, password):
    ctx = browser.new_context(viewport={"width": 1280, "height": 900})
    page = ctx.new_page()
    page.set_default_timeout(45000)
    page.on("dialog", lambda d: d.accept())
    page.goto(BASE + "/wp-login.php")
    page.locator("#user_login").fill(name)
    page.locator("#user_pass").fill(password)
    page.locator("#wp-submit").click()
    page.wait_for_function("location.pathname.includes('/wp-admin/')")
    assert any(c["name"].startswith("wordpress_logged_in_") for c in ctx.cookies())
    return ctx, page

def nonce(ctx):
    r = ctx.request.get(BASE + "/wp-admin/admin-ajax.php?action=rest-nonce")
    assert r.ok and len(r.text().strip()) == 10, (r.status, r.text()[:100])
    return r.text().strip()

def call(ctx, token, method="GET", body=None, previous=False):
    url = ROUTE + ("/previous" if previous else "")
    headers = {"X-WP-Nonce": token} if token is not None else {}
    response = ctx.request.fetch(url, method=method, headers=headers, data=body)
    return response.status, response.json(), response.headers

def expect(ctx, token, status, **kwargs):
    actual, body, headers = call(ctx, token, **kwargs)
    assert actual == status, (actual, status, body)
    assert "no-store" in headers.get("cache-control", ""), headers
    return body

def settled(page, phrase):
    page.wait_for_function("!document.querySelector('#privateLoad').disabled")
    assert phrase in page.locator("#privateState").inner_text(), page.locator("#privateState").inner_text()

def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        anonymous = browser.new_context()
        expect(anonymous, None, 401)
        owner, page = login(browser, "fixtureowner", "Fixture-only-owner-24")
        token = nonce(owner)
        expect(owner, None, 401)
        expect(owner, "invalid", 403)
        viewer, vp = login(browser, "fixtureviewer", "Fixture-only-viewer-24")
        expect(viewer, nonce(viewer), 403)
        other, op = login(browser, "fixtureother", "Fixture-only-other-24")
        other_token = nonce(other)
        assert expect(other, other_token, 200)["project"] is None
        assert expect(owner, token, 200)["revision"] == 0

        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(BASE + "/wp-admin/admin-post.php?action=dtf_pedigree_studio")
        page.wait_for_function("!!window.studio")
        assert page.locator("#privateStoragePanel").is_visible()
        assert len(page.evaluate("window.studio.db")) == 47
        page.locator("#privateLoad").click()
        settled(page, "No account project exists")
        page.locator("#privateSave").click()
        settled(page, "revision 1")
        first = expect(owner, token, 200)
        assert first["revision"] == 1 and len(first["project"]["records"]) == 47
        assert expect(other, other_token, 200)["project"] is None
        unchanged = expect(owner, token, 200, method="PUT", body={"expectedRevision":1,"project":first["project"]})
        assert unchanged["changed"] is False and unchanged["revision"] == 1
        page.locator("#cultivar").select_option("Blue Mango F4 (Regular)")
        page.locator("#privateSave").click()
        settled(page, "revision 2")
        second = expect(owner, token, 200)
        assert second["revision"] == 2
        assert expect(owner, token, 200, previous=True)["project"] == first["project"]
        page.locator("#privatePrevious").click()
        settled(page, "Previous revision restored locally")
        assert page.locator("#cultivar").input_value() == first["project"]["settings"]["cultivar"]
        assert expect(owner, token, 200)["revision"] == 2

        # Real concurrent HTTP writers, both using the same expected revision.
        results = page.evaluate("""async ({url,nonce,project})=>{
          const submit=async n=>{const copy=structuredClone(project);
            copy.records['Blue Mango F1'].note='fixture competing edit '+n;
            const res=await fetch(url,{method:'PUT',credentials:'same-origin',
              headers:{'X-WP-Nonce':nonce,'Content-Type':'application/json'},
              body:JSON.stringify({expectedRevision:2,project:copy})});
            return {status:res.status,body:await res.json()};};
          return Promise.all([submit(1),submit(2)]);
        }""", {"url":ROUTE,"nonce":token,"project":second["project"]})
        assert sorted(r["status"] for r in results)==[200,409], results
        third=expect(owner,token,200)
        assert third["revision"]==3
        assert expect(owner,token,200,previous=True)["revision"]==2

        # Simulate a schema-1 installation while preserving both saved payloads.
        wp("eval", """
          global $wpdb; $t=dtf_pedigree_table();
          if ($wpdb->query("ALTER TABLE $t DROP COLUMN previous_revision, DROP COLUMN previous_hash")===false) exit(1);
          update_option(DTF_PEDIGREE_SCHEMA_OPTION,1,false);
        """)
        expect(owner,token,503)
        wp("eval","dtf_pedigree_install(); if (!dtf_pedigree_verify_schema()) exit(1);")
        assert expect(owner,token,200)["project"]==third["project"]
        prior=expect(owner,token,200,previous=True)
        assert prior["project"]==second["project"] and prior["integrityVerified"] is False

        # Corrupt only the current bytes in the isolated database, recover via API.
        wp("eval", """
          global $wpdb; $t=dtf_pedigree_table();
          $id=get_user_by('login','fixtureowner')->ID;
          if ($wpdb->update($t,['payload'=>'{}'],['owner_id'=>$id])!==1) exit(1);
        """)
        damaged=expect(owner,token,503)
        assert damaged["data"]["currentRevision"]==3 and damaged["data"]["hasPrevious"]
        page.locator("#privateLoad").click()
        settled(page,"failed its integrity check")
        assert page.locator("#privateSave").is_disabled()
        page.locator("#privatePrevious").click()
        settled(page,"Previous revision restored locally")
        page.locator("#privateSave").click()
        settled(page,"revision 4")
        recovered=expect(owner,token,200)
        assert recovered["revision"]==4
        assert recovered["project"]["records"]==second["project"]["records"]
        preserved=expect(owner,token,200,previous=True)
        assert preserved["revision"]==2 and preserved["project"]==second["project"]

        # Plugin lifecycle must not delete private project data.
        wp("plugin","deactivate",PLUGIN)
        wp("plugin","activate",PLUGIN)
        assert expect(owner,token,200)["project"]==recovered["project"]
        assert expect(other,other_token,200)["project"] is None
        assert not errors,errors
        browser.close()
        print("Real WordPress/MariaDB acceptance passed: cookie/nonce permissions, account isolation, verified writes, concurrent saves, additive upgrade, corruption recovery and plugin lifecycle.")
if __name__ == "__main__":
    run()
