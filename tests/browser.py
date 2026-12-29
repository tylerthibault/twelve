"""Run after npm run build:demo with Python Playwright and Chromium installed."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
import threading
from playwright.sync_api import sync_playwright


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory="dist-demo"))
threading.Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM") or None)
    page = browser.new_page(viewport={"width":390, "height":844})
    page.set_default_timeout(13000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda msg: print(msg.text[:250]) if msg.type=="error" else None)

    def check(name):
        page.wait_for_timeout(120)
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), name
        if os.getenv("CAPTURES"):
            page.screenshot(path=os.path.join(os.environ["CAPTURES"],name+".png"))

    def press(name):
        page.get_by_role("button",name=name,exact=True).first.click()

    def fill(name,value):
        page.get_by_label(name,exact=True).first.fill(value)

    def body():
        return page.locator("body").inner_text()

    page.goto(f"http://127.0.0.1:{server.server_port}",wait_until="networkidle")
    check("welcome")
    press("Explore the demo")
    check("today")
    page.set_viewport_size({"width":1330,"height":940})
    check("desktop")
    page.set_viewport_size({"width":390,"height":844})
    press("Continue plan")
    check("checklist")
    press("Reschedule")
    press("+ 7 days")
    press("Confirm new dates")
    press("Mark ready")
    press("Mark given")
    press("Demo accounts")
    press("Switch to Sam")
    assert "pottery afternoon" not in body()
    assert "Reflect together" not in body()
    press("Demo accounts")
    press("Switch to Alex")
    press("View gesture")
    press("Preview reveal")
    fill("What should your partner see?", "A studio break")
    press("Reveal to partner")
    press("Demo accounts")
    press("Switch to Sam")
    assert "A studio break" in body() and "Clay House" not in body()
    press("Reflect together")
    press("5")
    fill("What felt caring? What would you change?", "Loved the wheel")
    press("Share my feedback with Alex")
    press("Let my remarks inform future idea prompts")
    press("Save reflection")
    press("Shared memories")
    assert "Loved the wheel" in body()
    press("Journal")
    press("Log observation")
    fill("Observation","A very private detail")
    press("Save observation")
    page.reload(wait_until="networkidle")
    press("Journal")
    assert "A very private detail" in body()
    press("Demo accounts")
    press("Switch to Alex")
    press("Journal")
    assert "A very private detail" not in body()
    press("Journey")
    check("journey")
    press("04 Say it out loud")
    press("Explore ideas")
    assert "Loved the wheel" in body()
    press("Create my own gesture")
    fill("Gesture","Coffee gift card")
    fill("Amount","10")
    press("Review action plan")
    check("review")
    press("Save plan")
    press("04 Say it out loud")
    press("View gesture")
    assert "Coffee gift card" in body()
    press("Cancel gesture")
    press("Remove plan")
    press("Demo accounts")
    press("Reset local demo")
    press("Confirm reset of both accounts")
    press("Start from scratch")
    press("Guided conversation")
    fill("What would you happily spend a free afternoon doing?", "Birdwatching")
    press("See all questions")
    press("Review sharing")
    press("Save profile")
    press("Choose this month")
    press("Invite Sam")
    press("Switch to Sam")
    press("Us")
    press("Accept invitation")
    press("Get to know Alex")
    assert "Birdwatching" not in body()
    check("connected")
    assert not errors,errors
    browser.close()
server.shutdown()
print("Browser smoke test passed")
