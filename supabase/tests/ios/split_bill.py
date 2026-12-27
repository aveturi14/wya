#!/usr/bin/env python3
"""Splitting a bill between two test accounts, tapped through the iOS app (#38, #40).

Jo pays Hannah by PayID, Hannah says it didn't arrive, Jo pays again, Hannah confirms.
Needs: a booted simulator with the dev build, the dev server running, idb, WYA_TEST_PASSWORD.

    python3 -I supabase/tests/ios/split_bill.py <simulator udid> [screenshot dir]
"""
import json, pathlib, subprocess, sys, time

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "phase8"))
import _harness as H  # noqa: E402

UDID = sys.argv[1]
SHOTS = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else None


def idb(*args):
    return subprocess.check_output(["idb", "ui", *args, "--udid", UDID])


def screen():
    return [(x.get("type"), " ".join(filter(None, (x.get("AXLabel"), x.get("AXValue")))), x["frame"]) for x in json.loads(idb("describe-all"))]


def find(text, below=0, kind=None):
    for t, label, f in screen():
        if text in label and f["y"] >= below and kind in (None, t):
            return f
    return None


def wait(text, seconds=40, **kw):
    end = time.time() + seconds
    hidden = 0
    while time.time() < end:
        f = find(text, **kw)
        if f:
            return f
        for popup in ("Not Now", "Open"):  # iOS's save-password and open-link prompts
            p = next((f for t, l, f in screen() if t == "Button" and l == popup), None)
            if p:
                tap_frame(p)
        # iOS's "Save Password?" sheet hides everything from idb: tap "Not Now" where it sits (iPhone 18 Pro)
        hidden = hidden + 1 if len([1 for _, l, _ in screen() if l]) <= 1 else 0
        if hidden >= 4:
            idb("tap", "127", "547")
            hidden = 0
        time.sleep(1)
    seen = [label for _, label, _ in screen() if label]
    raise AssertionError(f"never saw {text!r}; on screen: {seen}")


def tap_frame(f):
    idb("tap", str(int(f["x"] + f["width"] / 2)), str(int(f["y"] + f["height"] / 2)))
    time.sleep(1)


def tap(text, **kw):
    tap_frame(wait(text, kind="Button", **kw))


def scroll_to(text, **kw):
    for _ in range(8):
        f = find(text, **kw)
        if f and f["y"] + f["height"] < 780:  # clear of the tab bar
            return f
        idb("swipe", "200", "700", "200", "350", "--duration", "0.3")
        time.sleep(1)
    return wait(text, **kw)


def open_page(path):
    subprocess.check_call(["xcrun", "simctl", "openurl", UDID, f"wya://{path}"])
    time.sleep(3)


def shot(name):
    if SHOTS:
        subprocess.check_call(["xcrun", "simctl", "io", UDID, "screenshot", str(SHOTS / f"{name}.png")],
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def sign_in(email):
    tap("Continue with email")
    box = wait("What's your email?", kind="TextField")
    time.sleep(2)  # let the screen finish sliding in, or the first tap misses the field
    for _ in range(3):
        idb("tap", str(int(box["x"] + box["width"] - 10)), str(int(box["y"] + box["height"] / 2)))  # cursor at the end
        time.sleep(1)
        idb("key-sequence", *["42"] * 60)  # delete the last email the phone filled in
        time.sleep(3)  # the deletes are still landing when idb returns
        idb("text", email)
        time.sleep(1)
        if find(email, kind="TextField"):
            break
    assert find(email, kind="TextField"), "couldn't type the email"
    tap("Use a password instead")
    tap_frame(wait("Enter your password", kind="TextField"))
    idb("text", h.password)
    time.sleep(1)
    idb("key", "40")  # return
    time.sleep(2)
    if find("Sign in", kind="Button"):
        tap("Sign in")
    # Signed in once the tabs are up (the password prompt, if any, is dismissed inside wait)
    wait("Chats", seconds=60)


def sign_out():
    open_page("account")
    tap_frame(scroll_to("Sign out", kind="Button"))
    time.sleep(1)
    tap_frame([f for t, l, f in screen() if t == "Button" and l == "Sign out"][-1])  # the dialog's button
    wait("Continue with email")


def step(name):
    print("PASS " + name, flush=True)


h = H.Harness()
h.password = __import__("os").environ["WYA_TEST_PASSWORD"]
host, joiner = h.login(H.HOST), h.login(H.JOINER)
hannah, jo = H.IDS[H.HOST], H.IDS[H.JOINER]


def debt():
    _, rows = h.get("obligations", joiner, f"id=eq.{debt_id}&select=status,confirmed_at,reference")
    return rows[0]


try:
    event, code = h.make_event("ios split", 72)
    h.join(code, H.JOINER)
    h.rsvp(event, H.JOINER, "yes")
    status, split = h.rpc("create_split", {"p_event_id": event, "p_description": "UI lunch", "p_total_cents": 2468,
                                           "p_shares": {hannah: 1234, jo: 1234}}, host)
    assert status == 200, (status, split)
    _, rows = h.get("obligations", joiner, f"split_id=eq.{split}&select=id,reference")
    debt_id, reference = rows[0]["id"], rows[0]["reference"]

    def pay():
        open_page(f"pay/{debt_id}")
        wait(reference)  # the PayID card is up
        shot("1-pay")
        tap_frame(scroll_to("I've paid", kind="Button"))
        wait("Waiting for")
        shot("2-waiting")
        assert debt()["status"] == "paid" and debt()["confirmed_at"] is None, debt()

    def as_hannah(button):
        open_page("dues")
        card = scroll_to(reference)
        shot("3-confirm")
        tap_frame(scroll_to(button, below=find(reference)["y"], kind="Button"))

    open_page("account")
    if not find("Continue with email"):
        sign_out()  # left signed in by an earlier run

    sign_in(H.JOINER)
    pay()
    step("Jo sees Hannah's PayID, taps I've paid, and waits for Hannah")
    sign_out()

    sign_in(H.HOST)
    as_hannah("Not received")
    time.sleep(1)
    tap_frame([f for t, l, f in screen() if t == "Button" and l == "Not received"][-1])  # the dialog's button
    time.sleep(3)
    assert debt()["status"] == "disputed", debt()
    step("Hannah says it didn't arrive: Jo owes it again")
    sign_out()

    sign_in(H.JOINER)
    pay()
    step("Jo pays again")
    sign_out()

    sign_in(H.HOST)
    as_hannah("Got it")
    time.sleep(3)
    assert debt()["confirmed_at"], debt()
    step("Hannah taps Got it: confirmed")
    sign_out()

    sign_in(H.JOINER)
    open_page(f"pay/{debt_id}")
    wait("Confirmed")
    shot("4-confirmed")
    step("Jo sees it's confirmed")
    sign_out()
finally:
    shot("last")
    h.cleanup()
