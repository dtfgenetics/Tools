"""Exercise the hosted client with a same-origin REST test double, not production credentials."""
import json
import re
from playwright.sync_api import sync_playwright
from browser_acceptance import serve
def run(url):
    with sync_playwright() as p:
        browser=p.chromium.launch(headless=True)
        page=browser.new_page(viewport={"width":1280,"height":900})
        page.set_default_timeout(60000)
        errors=[]
        page.on("pageerror",lambda e: errors.append(str(e)))
        page.on("dialog",lambda d:d.accept())
        origin=url.rsplit("/",1)[0]
        state={"revision":0,"project":None,"previous":None,"writes":0,"damaged":False}
        config={"endpoint":origin+"/wp-json/dtf-pedigree/v1/project","nonce":"fixture-nonce","ownerId":11}
        def html(route):
            response=route.fetch()
            body=response.text().replace("<script>",'<script type="application/json" id="dtf-private-config">'+json.dumps(config)+"</script><script>",1)
            route.fulfill(response=response,body=body)
        def rest(route):
            request=route.request
            assert request.headers.get("x-wp-nonce")=="fixture-nonce"
            if request.method=="GET":
                if request.url.endswith("/previous"):
                    route.fulfill(json={"revision":state["revision"]-1,"currentRevision":state["revision"],"project":state["previous"]})
                elif state["damaged"]:
                    route.fulfill(status=503,json={"code":"dtf_pedigree_invalid_storage","message":"Stored project failed its integrity check.","data":{"currentRevision":state["revision"],"hasPrevious":True}})
                else:
                    route.fulfill(json={"revision":state["revision"],"project":state["project"],"hasPrevious":state["previous"] is not None})
            else:
                body=request.post_data_json
                if body["expectedRevision"]!=state["revision"]:
                    route.fulfill(status=409,json={"message":"Conflict"})
                    return
                state["previous"]=state["project"]
                state["project"]=body["project"]
                state["revision"]+=1
                state["writes"]+=1
                route.fulfill(json={"revision":state["revision"],"changed":True})
        page.route("**/index.html",html)
        page.route(re.compile(re.escape(config["endpoint"])+r"(?:/previous)?$"),rest)
        page.goto(url)
        page.wait_for_function("!!window.studio")
        assert page.locator("#privateStoragePanel").is_visible()
        assert page.locator("#privateSave").is_disabled()
        assert state["writes"]==0
        assert page.evaluate("localStorage.getItem('dtf-pedigree-project-v1')") is None
        assert page.evaluate("localStorage.getItem('dtf-hosted-account-11:dtf-pedigree-project-v1')") is not None
        page.locator("#privateLoad").click()
        page.wait_for_function("!document.querySelector('#privateSave').disabled")
        page.locator("#privateSave").click()
        page.wait_for_function("document.querySelector('#privateState').textContent.includes('revision 1')")
        assert state["writes"]==1 and state["revision"]==1
        page.locator("#cultivar").select_option("Blue Mango F4 (Regular)")
        page.locator("#privateSave").click()
        page.wait_for_function("document.querySelector('#privateState').textContent.includes('revision 2')")
        assert state["writes"]==2 and state["revision"]==2
        page.locator("#privatePrevious").click()
        page.wait_for_function("!document.querySelector('#privateLoad').disabled")
        assert "Previous revision restored locally" in page.locator("#privateState").inner_text(), page.locator("#privateState").inner_text()
        assert page.locator("#cultivar").input_value()==state["previous"]["settings"]["cultivar"]
        assert state["writes"]==2
        state["revision"]=3
        page.locator("#privateSave").click()
        page.wait_for_function("document.querySelector('#privateState').textContent.includes('Account revision changed')")
        assert page.locator("#privateSave").is_disabled()
        assert state["writes"]==2
        state["damaged"]=True
        page.locator("#privateLoad").click()
        page.wait_for_function("!document.querySelector('#privatePrevious').disabled")
        assert page.locator("#privateSave").is_disabled()
        page.locator("#privatePrevious").click()
        page.wait_for_function("!document.querySelector('#privateLoad').disabled")
        assert "Previous revision restored locally" in page.locator("#privateState").inner_text(), page.locator("#privateState").inner_text()
        assert page.locator("#privateSave").is_enabled()
        assert state["writes"]==2
        config["ownerId"]=22
        page.reload()
        page.wait_for_function("!!window.studio")
        assert page.evaluate("localStorage.getItem('dtf-hosted-account-22:dtf-pedigree-project-v1')") is not None
        assert page.locator("#privateSave").is_disabled()
        assert not errors,errors
        browser.close()
        print("Hosted client: explicit load/save, previous recovery, conflict handling and account cache separation passed.")
if __name__=="__main__":
    with serve() as url: run(url)
