"""Exercise the default built client with a disposable, migrated database."""
import os
import re
import secrets
import subprocess
import time
import urllib.request
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

url = os.environ["TEST_DATABASE_URL"]
assert urlparse(url).path.endswith("_test")
base = "http://127.0.0.1:43219"
server = subprocess.Popen(["node","--experimental-strip-types","server/main.ts"],
    env={**os.environ,"PORT":"43219","HOST":"127.0.0.1","APP_ORIGIN":base,
         "DATABASE_URL":url,"ALLOW_REGISTRATION":"true","AI_ENABLED":"false"})
try:
    for attempt in range(60):
        try:
            urllib.request.urlopen(base + "/health",timeout=1).close()
            break
        except OSError:
            time.sleep(.1)
    assert server.poll() is None
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM") or None)
        errors = []
        def press(p,name):
            p.get_by_role("button",name=name,exact=True).first.click()
        def fill(p,name,value):
            p.get_by_label(name,exact=True).first.fill(value)
        passwords={}
        def sign_up(person):
            p=browser.new_context(viewport={"width":390,"height":844}).new_page()
            p.set_default_timeout(15000)
            p.on("pageerror",lambda e:errors.append(str(e)))
            p.on("response",lambda r:print(r.status,r.url.split("/")[-1]) if r.status>=400 and r.status!=401 else None)
            if person=="Jamie":
                p.add_init_script("""window.SpeechRecognition=class {
                   start(){setTimeout(()=>{this.onresult?.({results:[[{transcript:'Painting'}]]});this.onend?.()},40)}
                   abort(){} stop(){this.onend?.()}
                }""")
            p.goto(base,wait_until="domcontentloaded")
            press(p,"Create an account")
            fill(p,"First name",person)
            fill(p,"Email",secrets.token_hex(10)+"@example.invalid")
            passwords[person]=secrets.token_hex(20)
            fill(p,"Password",passwords[person])
            press(p,"Create account")
            if person=="Jamie":
                press(p,"Guided conversation")
                press(p,"Allow and dictate reply")
                press(p,"Use this answer")
                p.get_by_text("What do you enjoy most about that activity?",exact=True).wait_for()
                press(p,"See all questions")
                assert p.get_by_label("What would you happily spend a free afternoon doing?").input_value()=="Painting"
            else:
                press(p,"Typed questionnaire")
            fill(p,"What would you happily spend a free afternoon doing?","Painting")
            if person=="Casey":
                p.get_by_text("Draft saved",exact=True).wait_for()
                p.reload(wait_until="networkidle")
                assert p.get_by_label("What would you happily spend a free afternoon doing?").input_value()=="Painting"
            press(p,"Review sharing")
            if person=="Jamie": p.get_by_text("Painting",exact=True).click()
            press(p,"Save profile")
            press(p,"Choose this month")
            p.get_by_text("Invite your partner",exact=True).wait_for()
            return p

        a=sign_up("Casey")
        b=sign_up("Jamie")
        press(a,"Create invitation")
        code=a.get_by_text(re.compile(r"^[a-zA-Z0-9_-]{43}$")).inner_text()
        press(a,"Continue to Today")
        press(a,"Log observation")
        fill(a,"Observation","A calm evening would help")
        press(a,"Save observation")
        a.get_by_text("A calm evening would help",exact=True).wait_for()
        press(a,"Today")
        press(a,"View this month")
        press(a,"Create my own gesture")
        fill(a,"Gesture","Private kitchen cleanup")
        press(a,"Act of care")
        fill(a,"What would help","An evening off")
        fill(a,"Supplies","Secret place")
        press(a,"Review action plan")
        press(a,"Save plan")
        press(a,"01 Start with a small detail")
        press(a,"View gesture")
        def state(p):
            return p.request.get(base+"/api/me").json()["scope"]
        def plan():
            return state(a)["own"]["plans"][0]
        a.get_by_text("Private kitchen cleanup",exact=True).first.wait_for()
        fill(b,"Partner’s invitation code",code)
        press(b,"Accept invitation")
        b.get_by_text("Jamie + Casey",exact=True).wait_for()
        assert "Private kitchen" not in str(state(b))
        a.get_by_text("Gather Secret place",exact=True).click()
        a.get_by_text(re.compile("^COMPLETE",re.I)).first.wait_for()
        completed=plan()["tasks"][0]
        assert completed["done"]
        # A second tab edits the exact same plan while the first holds a draft.
        other=a.context.new_page()
        other.set_default_timeout(15000)
        other.goto(base,wait_until="networkidle")
        press(other,"Continue plan")
        press(other,"Edit plan")
        fill(other,"Gesture","Draft on a second device")
        press(a,"Reschedule")
        press(a,"+ 7 days")
        press(a,"Confirm new dates")
        a.get_by_text("An evening off",exact=True).first.click()
        a.get_by_text(re.compile("Actions · 2/2",re.I)).first.wait_for()
        press(a,"Mark ready")
        assert plan()["tasks"][0]==completed
        press(other,"Review action plan")
        press(other,"Save plan")
        other.get_by_text("This item changed elsewhere.",exact=False).wait_for()
        assert plan()["title"]=="Private kitchen cleanup"
        assert "Draft on a second device" in other.locator("body").inner_text()
        other.close()
        press(a,"Mark given")
        press(a,"Preview reveal")
        b.reload(wait_until="networkidle")
        assert "Private kitchen" not in b.locator("body").inner_text()
        assert "Reflect together" not in b.locator("body").inner_text()
        assert "Secret place" not in str(state(b)) and "A calm evening" not in str(state(b))
        fill(a,"What should your partner see?","Time to rest")
        press(a,"Reveal to partner")
        a.get_by_text("Casey + Jamie",exact=True).wait_for()
        press(b,"Reflect together")
        press(b,"5")
        fill(b,"What felt caring? What would you change?","For my eyes only")
        press(b,"Save reflection")
        press(b,"Shared memories")
        assert not state(a)["sent"][0].get("feedback")
        press(b,"Edit reflection")
        fill(b,"What felt caring? What would you change?","Good conversation")
        press(b,"Share my feedback with Casey")
        press(b,"Save reflection")
        press(b,"Shared memories")
        assert "Secret place" not in b.locator("body").inner_text()
        press(a,"Us")
        press(a,"Shared memories")
        a.get_by_text("Good conversation",exact=False).wait_for()
        press(a,"Us")
        press(a,"Get to know Jamie")
        a.get_by_text("Painting",exact=True).wait_for()
        press(b,"Us")
        press(b,"My profile")
        press(b,"Review sharing")
        b.get_by_text("Painting",exact=True).click()
        press(b,"Save profile")
        a.get_by_text("No answers shared yet.",exact=True).wait_for()
        press(a,"Us")
        assert not a.evaluate("document.cookie")
        stale=a.evaluate("""async () => (await fetch('/api/connect', {method:'POST',
          headers:{'Content-Type':'application/json','X-Twelve':'1','X-Twelve-Viewer':'old-viewer'},
          body:JSON.stringify({action:'disconnect',space:'00000000-0000-4000-8000-000000000000'})})).status""")
        assert stale==409
        press(a,"Today")
        press(a,"Log observation")
        fill(a,"Observation","Old local gallery")
        press(a,"Depends on where we live")
        press(a,"Save observation")
        a.get_by_text("Old local gallery",exact=True).wait_for()
        press(a,"Journey")
        press(a,"02 Make the day lighter")
        press(a,"Create my own gesture")
        fill(a,"Gesture","Friends night out")
        press(a,"Experience")
        fill(a,"Reservation","Gallery")
        press(a,"Review action plan")
        press(a,"Save plan")
        press(a,"02 Make the day lighter")
        press(a,"Us")
        press(a,"What Twelve remembers")
        press(a,"Review after a move")
        press(a,"Confirm move")
        a.get_by_text(re.compile("Retired ",re.I)).first.wait_for()
        assert not state(a)["own"]["notes"][0]["active"]
        press(a,"Today")
        press(a,"Review after a move")
        press(a,"Review logistics")
        press(a,"Review action plan")
        press(a,"Confirm reviewed plan")
        press(a,"02 Make the day lighter")
        assert not plan().get("review")
        press(a,"Us")
        press(a,"Account")
        a.get_by_text("Email delivery is off.",exact=False).first.wait_for()
        a.get_by_text("Device delivery is off.",exact=False).wait_for()
        month=state(a)["start"][5:7]
        fill(a,"Partner birthday (MM-DD)",month+"-16")
        fill(a,"Spending guide per gesture","0")
        press(a,"Save preferences")
        a.get_by_text("Preferences saved.",exact=True).wait_for()
        assert state(a)["own"]["prefs"]["budget"]=="0"
        assert "prefs" not in state(b)["own"]
        fill(a,"Current password",passwords["Casey"])
        with a.expect_download() as download:
            press(a,"Export my data")
        exported=download.value.path().read_text()
        assert "Secret place" in exported and "Good conversation" not in exported
        press(a,"Delete account")
        assert a.get_by_role("button",name="Permanently delete my account").is_disabled()
        press(a,"Keep my account")
        assert a.evaluate("document.documentElement.scrollWidth<=innerWidth")
        # UI-only alternate entitlement fixture. The real API denial is tested separately.
        limited=a.context.new_page()
        limited.set_default_timeout(12000)
        def grants(route):
            response=route.fetch()
            if response.status!=200:
                route.fulfill(response=response)
                return
            payload=response.json()
            payload["grants"]["journal.capture"]=False
            route.fulfill(response=response,json=payload)
        limited.route("**/api/me",grants)
        limited.goto(base,wait_until="networkidle")
        press(limited,"Journal")
        limited.get_by_text("A calm evening would help",exact=True).wait_for()
        press(limited,"Log observation")
        fill(limited,"Observation","Not allowed")
        assert limited.get_by_role("button",name="Save observation",exact=True).is_disabled()
        assert "Not allowed" not in str(state(a))
        press(a,"Sign out")
        limited.get_by_text("Welcome back.",exact=True).wait_for()
        assert "Not allowed" not in limited.locator("body").inner_text()
        limited.close()
        a.get_by_text("Welcome back.",exact=True).wait_for()
        press(a,"Create an account")
        fill(a,"First name","Morgan")
        fill(a,"Email",secrets.token_hex(10)+"@example.invalid")
        fill(a,"Password",secrets.token_hex(20))
        press(a,"Create account")
        press(a,"Typed questionnaire")
        assert not a.get_by_label("What would you happily spend a free afternoon doing?").input_value()
        assert "Secret place" not in str(state(a))
        assert not errors,errors
        print("Two-session browser flow passed")
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=10)
