"""8.18 Itemised receipt splits: type or scan, claim what you had, confirm, lock into split debts."""

import urllib.error
import urllib.request

ID = "8.18"
TITLE = "Receipt splits (claim, confirm, lock)"
MIGRATION = "receipts"  # also …_bills_tab.sql, …_dues.sql and …_claim_units.sql
FUNCTION = None
DECISIONS = ["RCPT-1", "RCPT-2", "RCPT-3"]
MANUAL = "manual_checklist.md §8.18 (scan a real receipt on iPhone, two-phone claim, camera on iOS)"

# The brief's worked example: $96 of food, a 10% Sunday surcharge, $105.60
NONNAS = [
    {"name": "Margherita", "amount_cents": 2400},
    {"name": "Lasagne", "amount_cents": 2800},
    {"name": "Garlic bread", "amount_cents": 1200},
    {"name": "Spritz", "quantity": 2, "amount_cents": 3200},
    {"name": "Sunday surcharge 10%", "amount_cents": 960, "kind": "adjustment", "rate_bp": 1000},
]


def draft(rid, items, total, subtotal=None, source="demo"):
    return {"p_receipt_id": rid, "p_items": items, "p_total_cents": total,
            "p_printed_subtotal_cents": subtotal, "p_merchant": "Nonna's", "p_source": source}


def upload(h, path, token, data=b"\xff\xd8\xff\xe0 not really a jpeg"):
    req = urllib.request.Request(f"{h.url}/storage/v1/object/receipts/{path}", data=data, method="POST")
    req.add_header("apikey", h.key)
    req.add_header("Authorization", f"Bearer {token}")
    req.add_header("Content-Type", "image/jpeg")
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.status
    except urllib.error.HTTPError as e:
        return e.code


def remove(h, path, token):
    """What the app's storage.remove() sends. Returns the deleted rows."""
    _, rows = h.request("DELETE", "/storage/v1/object/receipts", token, {"prefixes": [path]})
    return [o.get("name") for o in rows] if isinstance(rows, list) else rows


def photo_access(h):
    """The photo is the payer's alone until the bill is sent (#473)."""
    host, payer, going, declined = h.login(h.HOST), h.login(h.GUEST), h.login(h.JOINER), h.login(h.STRANGER)
    event, code = h.make_event("receipt photo", 72)
    if not h.check("host can create a temp event for photo access", event, h.last_error):
        return
    h.join(code, h.GUEST, h.JOINER, h.STRANGER)
    h.rsvp(event, h.GUEST, "yes")
    h.rsvp(event, h.JOINER, "yes")
    h.rsvp(event, h.STRANGER, "no")
    folder = f"{event}/{h.id(h.GUEST)}"
    shared_with = [("the host", host), ("a going guest", going)]
    others = shared_with + [("a declined guest", declined)]  # never sees it (#518)

    def sees(token, name):
        status, _ = h.request("GET", f"/storage/v1/object/authenticated/receipts/{folder}/{name}", token)
        _, rows = h.request("POST", "/storage/v1/object/list/receipts", token, {"prefix": folder})
        return status == 200, any(o.get("name") == name for o in rows) if isinstance(rows, list) else rows

    def only_payer(name, when):
        got = sees(payer, name)
        h.check(f"{when}: the payer reads and lists the photo", got == (True, True), got)
        for who, token in others:
            got = sees(token, name)
            h.check(f"{when}: {who} can't read or list it", got == (False, False), got)

    def everyone(name, when):
        for who, token in [("the payer", payer)] + shared_with:
            got = sees(token, name)
            h.check(f"{when}: {who} reads and lists the photo", got == (True, True), got)
        got = sees(declined, name)
        h.check(f"{when}: a declined guest can't read or list it", got == (False, False), got)

    def bill_seen(token, rid):
        return [bool(h.get("receipts", token, f"id=eq.{rid}&select=id")[1]),
                bool(h.get("receipt_items", token, f"receipt_id=eq.{rid}&select=id")[1]),
                bool(h.rpc("get_receipt", {"p_receipt_id": rid}, token)[1])]

    def bill(rid, when, seen):
        h.check(f"{when}: the payer sees the bill", bill_seen(payer, rid) == [True] * 3, bill_seen(payer, rid))
        for who, token in others:
            got, want = bill_seen(token, rid), seen and token != declined
            h.check(f"{when}: {who} {'sees' if want else 'gets nothing of'} the bill", got == [want] * 3, got)

    def new_bill(name):
        upload(h, f"{folder}/{name}", payer)
        h.on_cleanup(lambda: remove(h, f"{folder}/{name}", payer))
        only_payer(name, f"{name}, no bill yet")
        _, rid = h.rpc("create_receipt", {"p_event_id": event, "p_image_path": f"{folder}/{name}"}, payer)
        h.rpc("save_receipt_draft", draft(rid, [{"name": "Chips", "amount_cents": 1000}], 1000, source="manual"), payer)
        only_payer(name, f"{name}, draft")
        return rid

    rid = new_bill("shared.jpg")
    status, body = h.rpc("send_receipt", {"p_receipt_id": rid}, payer)
    h.check("the bill is sent", status in (200, 204), (status, body))
    everyone("shared.jpg", "sent")
    _, r = h.rpc("get_receipt", {"p_receipt_id": rid}, payer)
    h.rpc("set_receipt_claims", {"p_receipt_id": rid, "p_item_ids": [l["id"] for l in (r or {}).get("lines", [])]}, payer)
    status, body = h.rpc("lock_receipt", {"p_receipt_id": rid}, payer)
    h.check("the bill is locked", status == 200, (status, body))
    everyone("shared.jpg", "locked")
    h.rpc("cancel_receipt", {"p_receipt_id": rid}, payer)
    only_payer("shared.jpg", "cancelled after sending")
    bill(rid, "cancelled after sending", True)

    rid = new_bill("unsent.jpg")
    bill(rid, "draft", False)
    status, body = h.rpc("cancel_receipt", {"p_receipt_id": rid}, payer)
    h.check("the draft is cancelled", status in (200, 204), (status, body))
    only_payer("unsent.jpg", "cancelled, never sent")
    bill(rid, "cancelled, never sent", False)

    got = remove(h, f"{folder}/unsent.jpg", payer)
    h.check("the payer can delete their photo", got == [f"{folder}/unsent.jpg"] and sees(payer, "unsent.jpg") == (False, False), got)


def declined_off_bills(h):
    """Someone who said Can't go isn't asked, and can't see a bill or claim from it (#518, SYS-E15)."""
    payer, unanswered, declined = h.login(h.GUEST), h.login(h.JOINER), h.login(h.STRANGER)
    event, code = h.make_event("receipt declined", 72)
    if not h.check("host can create a temp event for declined guests and bills", event, h.last_error):
        return
    h.join(code, h.GUEST, h.JOINER, h.STRANGER)
    h.rsvp(event, h.GUEST, "yes")
    h.rsvp(event, h.STRANGER, "no")
    status, body = h.rpc("create_receipt", {"p_event_id": event, "p_description": "Sneaky"}, declined)
    h.check("a declined guest can't start a bill", h.refused(status, body), (status, body))
    _, rid = h.rpc("create_receipt", {"p_event_id": event, "p_description": "Declined"}, payer)
    h.rpc("save_receipt_draft", draft(rid, [{"name": "Chips", "amount_cents": 1000}], 1000, source="manual"), payer)
    status, body = h.rpc("send_receipt", {"p_receipt_id": rid}, payer)
    h.check("the bill is sent with a declined guest on the event", status in (200, 204), (status, body))
    _, r = h.rpc("get_receipt", {"p_receipt_id": rid}, payer)
    claim = {"p_receipt_id": rid, "p_item_ids": [l["id"] for l in (r or {}).get("lines", [])]}

    def places(token):
        """Is the bill on Home, in Money, and does its page open?"""
        _, home = h.rpc("get_my_open_receipts", {}, token)
        _, money = h.rpc("get_my_dues", {"p_event_id": event}, token)
        _, page = h.rpc("get_receipt", {"p_receipt_id": rid}, token)
        return [any(b["receipt_id"] == rid for b in home), any(b.get("receipt_id") == rid for b in money), bool(page)]

    h.check("the host and someone who hasn't answered are still asked",
            h.notifications(h.HOST, "receipt_to_claim", event) == 1 and h.notifications(h.JOINER, "receipt_to_claim", event) == 1)
    h.check("…and someone who hasn't answered sees it on Home, in Money and its page", places(unanswered) == [True] * 3, places(unanswered))
    h.check("a declined guest isn't asked to claim the bill", h.notifications(h.STRANGER, "receipt_to_claim", event) == 0)
    h.check("…and sees it nowhere: Home, Money or its page", places(declined) == [False] * 3, places(declined))
    status, body = h.rpc("set_receipt_claims", claim, declined)
    h.check("…and can't claim from it", h.refused(status, body), (status, body))

    # Changing the answer moves them on and off the bill
    h.rsvp(event, h.STRANGER, "maybe")
    status, body = h.rpc("set_receipt_claims", claim, declined)
    h.check("changing to Maybe lets them claim", status in (200, 204) and places(declined) == [True] * 3, (status, body, places(declined)))
    h.rsvp(event, h.STRANGER, "no")
    _, r = h.rpc("get_receipt", {"p_receipt_id": rid}, payer)
    h.check("changing back to Can't go takes their ticks off, so the bill isn't stuck",
            [l["claimers"] for l in (r or {}).get("lines", [])] == [[]] and places(declined) == [False] * 3, r)

    # Owing money outlives the answer
    h.rsvp(event, h.STRANGER, "maybe")
    h.rpc("set_receipt_claims", claim, declined)
    h.rpc("confirm_receipt_share", {"p_receipt_id": rid, "p_expected_cents": 1000}, declined)
    status, split = h.rpc("lock_receipt", {"p_receipt_id": rid}, payer)
    h.check("the payer locks the bill", status == 200, (status, split))
    h.rsvp(event, h.STRANGER, "no")
    _, debts = h.get("obligations", declined, f"split_id=eq.{split}&select=amount_cents,status")
    h.check("saying Can't go after that doesn't clear what they owe", debts == [{"amount_cents": 1000, "status": "owed"}], debts)
    h.check("…and they can still open that bill and see it in Money", places(declined)[1:] == [True, True], places(declined))

    # The person who paid can finish their own bill after saying Can't go
    _, mine = h.rpc("create_receipt", {"p_event_id": event, "p_description": "Cake"}, payer)
    h.rpc("save_receipt_draft", draft(mine, [{"name": "Cake", "amount_cents": 2000}], 2000, source="manual"), payer)
    h.rpc("send_receipt", {"p_receipt_id": mine}, payer)
    h.rsvp(event, h.GUEST, "no")
    _, r = h.rpc("get_receipt", {"p_receipt_id": mine}, payer)
    cake = {"p_receipt_id": mine, "p_item_ids": [l["id"] for l in (r or {}).get("lines", [])]}
    status, body = h.rpc("set_receipt_claims", cake, payer)
    locked, split = h.rpc("lock_receipt", {"p_receipt_id": mine}, payer)
    h.check("a payer who says Can't go can still finish their bill", status in (200, 204) and locked == 200, (status, body, locked, split))


def run(h):
    host, guest, joiner, stranger = h.login(h.HOST), h.login(h.GUEST), h.login(h.JOINER), h.login(h.STRANGER)
    hannah, gary, jo = h.id(h.HOST), h.id(h.GUEST), h.id(h.JOINER)

    # Gary paid the bill, so he needs a PayID; give him one only for this run
    _, rows = h.get("payment_methods", guest, "select=value")
    if not rows:
        status, body = h.rpc("set_payid", {"p_value": "gary.receipt@wya.test"}, guest)
        h.check("test setup: Gary gets a PayID", status in (200, 204), (status, body))
        h.on_cleanup(lambda: h.rpc("remove_payid", {}, guest))
    photo_access(h)
    declined_off_bills(h)

    event, code = h.make_event("receipt", 72)
    if not h.check("host can create a temp event", event, h.last_error):
        return
    h.join(code, h.GUEST, h.JOINER)
    h.rsvp(event, h.GUEST, "yes")
    h.rsvp(event, h.JOINER, "yes")
    items = lambda rid, *names: {"p_receipt_id": rid, "p_item_ids": [
        l["id"] for l in (h.rpc("get_receipt", {"p_receipt_id": rid}, guest)[1] or {}).get("lines", [])
        if l["name"] in names]}

    # Starting a bill -----------------------------------------------------------------
    status, body = h.rpc("create_receipt", {"p_event_id": event, "p_description": "Crashing"}, stranger)
    h.check("strangers can't start a bill on the event", h.refused(status, body), (status, body))
    status, body = h.rpc("create_receipt", {"p_event_id": event, "p_image_path": f"{event}/{hannah}/x.jpg"}, guest)
    h.check("the photo has to be in the payer's own folder", h.refused(status, body), (status, body))
    h.check("Gary can upload a receipt photo to his folder", upload(h, f"{event}/{gary}/test.jpg", guest) in (200, 201))
    h.on_cleanup(lambda: h.request("DELETE", f"/storage/v1/object/receipts/{event}/{gary}/test.jpg", guest))
    h.check("…but not into someone else's", upload(h, f"{event}/{hannah}/test.jpg", guest) >= 400)
    h.check("strangers can't upload to the event", upload(h, f"{event}/{h.id(h.STRANGER)}/test.jpg", stranger) >= 400)

    status, rid = h.rpc("create_receipt", {"p_event_id": event, "p_image_path": f"{event}/{gary}/test.jpg",
                                           "p_description": "Dinner at Nonna's"}, guest)
    if not h.check("a Going guest starts a bill", status == 200 and isinstance(rid, str), (status, rid)):
        return
    status, body = h.rpc("get_receipt", {"p_receipt_id": rid}, host)
    h.check("a draft is the payer's alone", body is None, (status, body))
    # OCR-1: scanned or typed, a bill isn't shared until the payer has checked it and sent it
    status, typed = h.rpc("create_bill", {"p_event_id": event, "p_items": NONNAS, "p_total_cents": 10560,
                                          "p_description": "Typed, not sent"}, guest)
    if h.check("a typed bill is made", status == 200 and isinstance(typed, str), (status, typed)):
        _, seen = h.get("receipts", joiner, f"id=eq.{typed}&select=id")
        _, lines = h.get("receipt_items", joiner, f"receipt_id=eq.{typed}&select=id")
        h.check("OCR-1: an unsent bill and its lines are hidden from guests", seen == [] and lines == [], (seen, lines))
        status, body = h.rpc("set_receipt_claims", {"p_receipt_id": typed, "p_item_ids": []}, joiner)
        h.check("OCR-1: nobody can claim on an unsent bill", h.refused(status, body), (status, body))
        status, body = h.rpc("send_receipt", {"p_receipt_id": typed}, joiner)
        h.check("OCR-1: only the payer can share it", h.refused(status, body), (status, body))
        h.rpc("cancel_receipt", {"p_receipt_id": typed}, guest)
    status, body = h.rpc("save_receipt_draft", draft(rid, NONNAS, 10560, 9600), host)
    h.check("only the payer edits the draft", h.refused(status, body), (status, body))

    # The lines must add up -------------------------------------------------------------
    off = [dict(l) for l in NONNAS]
    off[1]["amount_cents"] = 2900
    h.rpc("save_receipt_draft", draft(rid, off, 10560, 9600), guest)
    status, body = h.rpc("send_receipt", {"p_receipt_id": rid}, guest)
    h.check("a bill whose items don't match the printed subtotal can't be sent",
            h.refused(status, body) and h.mentions(body, "receipt_unbalanced"), (status, body))
    status, body = h.rpc("save_receipt_draft", draft(rid, NONNAS, 10560, 9600), guest)
    h.check("the payer fixes the line", status in (200, 204), (status, body))
    status, body = h.rpc("send_receipt", {"p_receipt_id": rid}, guest)
    h.check("…and sends it", status in (200, 204), (status, body))  # returns nothing since the Bills tab
    _, msgs = h.get("chat_messages", guest, f"event_id=eq.{event}&kind=eq.receipt&select=id,data")
    h.check("no card in the chat: bills live in the Bills tab", msgs == [], msgs)
    _, bills = h.get("receipts", joiner, f"event_id=eq.{event}&select=id,status")
    h.check("Jo sees the sent bill (the Bills tab lists it)", isinstance(bills, list) and any(b["id"] == rid for b in bills), bills)
    h.check("Hannah and Jo are asked to pick what they had",
            h.notifications(h.HOST, "receipt_to_claim", event) == 1 and h.notifications(h.JOINER, "receipt_to_claim", event) == 1)
    status, body = h.insert("receipt_claims", {"item_id": rid, "user_id": jo, "receipt_id": rid, "event_id": event}, joiner,
                            select="item_id")
    h.check("claims can't be written directly", h.refused(status, body), (status, body))
    status, body = h.rpc("get_receipt", {"p_receipt_id": rid}, stranger)
    h.check("strangers can't see the bill", body is None or h.refused(status, body), (status, body))

    # Claiming: the worked example -----------------------------------------------------
    h.rpc("set_receipt_claims", items(rid, "Margherita", "Garlic bread"), guest)
    h.rpc("set_receipt_claims", items(rid, "Lasagne", "Garlic bread"), host)
    status, body = h.rpc("set_receipt_claims", items(rid, "Spritz", "Garlic bread"), joiner)
    h.check("Jo ticks what she had", status in (200, 204), (status, body))
    status, body = h.rpc("set_receipt_claims", items(rid, "Sunday surcharge 10%"), joiner)
    h.check("surcharges can't be ticked (they follow what you ordered)", h.refused(status, body), (status, body))
    _, r = h.rpc("get_receipt", {"p_receipt_id": rid}, joiner)
    shares = {p["user_id"]: p["share_cents"] for p in (r or {}).get("people", [])}
    h.check("worked example: Gary $30.80, Hannah $35.20, Jo $39.60",
            shares.get(gary) == 3080 and shares.get(hannah) == 3520 and shares.get(jo) == 3960, shares)
    h.check("everything is claimed", (r or {}).get("claimed_cents") == 9600, r and r.get("claimed_cents"))

    status, body = h.rpc("lock_receipt", {"p_receipt_id": rid}, guest)
    h.check("can't lock before everyone confirms", h.refused(status, body) and h.mentions(body, "receipt_not_ready"),
            (status, body), assumes="RCPT-1")
    status, body = h.rpc("confirm_receipt_share", {"p_receipt_id": rid, "p_expected_cents": 3900}, joiner)
    h.check("confirming a stale amount is refused (share_changed)",
            h.refused(status, body) and h.mentions(body, "share_changed"), (status, body))
    h.rpc("confirm_receipt_share", {"p_receipt_id": rid, "p_expected_cents": 3960}, joiner)
    h.rpc("confirm_receipt_share", {"p_receipt_id": rid, "p_expected_cents": 3520}, host)
    h.check("Gary hears everyone's confirmed", h.notifications(h.GUEST, "receipt_ready", event) == 1)

    # The payer fixes a price: only the person whose share moved confirms again
    _, r = h.rpc("get_receipt", {"p_receipt_id": rid}, guest)
    lasagne = next((l["id"] for l in (r or {}).get("lines", []) if l["name"] == "Lasagne"), None)
    status, body = h.rpc("edit_receipt_item", {"p_receipt_id": rid, "p_item_id": lasagne, "p_name": "Lasagne",
                                               "p_quantity": 1, "p_amount_cents": 3000}, guest)
    h.check("the payer corrects the lasagne to $30", status == 200, (status, body))
    _, r = h.rpc("get_receipt", {"p_receipt_id": rid}, guest)
    people = {p["user_id"]: p for p in (r or {}).get("people", [])}
    h.check("the surcharge follows: total $107.80, Hannah now $37.40",
            (r or {}).get("total_cents") == 10780 and people.get(hannah, {}).get("share_cents") == 3740, r)
    h.check("Hannah has to confirm again; Jo doesn't",
            people.get(hannah, {}).get("confirmed") is False and people.get(jo, {}).get("confirmed") is True, people)
    h.rpc("confirm_receipt_share", {"p_receipt_id": rid, "p_expected_cents": 3740}, host)

    # Lock -----------------------------------------------------------------------------
    status, body = h.rpc("lock_receipt", {"p_receipt_id": rid}, joiner)
    h.check("only the payer can lock", h.refused(status, body), (status, body))
    status, split = h.rpc("lock_receipt", {"p_receipt_id": rid}, guest)
    h.check("the payer locks it", status == 200 and isinstance(split, str), (status, split))
    _, debts = h.get("obligations", guest, f"split_id=eq.{split}&select=guest_id,amount_cents,kind,status")
    owed = {d["guest_id"]: d["amount_cents"] for d in debts} if isinstance(debts, list) else {}
    h.check("lock creates split debts: Hannah $37.40, Jo $39.60 to Gary",
            owed == {hannah: 3740, jo: 3960} and all(d["kind"] == "split" for d in debts), debts)
    h.check("Jo is told she owes", h.notifications(h.JOINER, "split_owed", event) >= 1)
    _, msgs = h.get("chat_messages", guest, f"event_id=eq.{event}&kind=eq.split&select=id")
    h.check("locking doesn't post a split card in the chat either", msgs == [], msgs)
    _, dues = h.rpc("get_my_dues", {"p_event_id": event}, joiner)
    jo_due = next((d for d in dues if d.get("kind") == "bill" and d.get("direction") == "owe"), {}) if isinstance(dues, list) else {}
    h.check("Jo's dues: she owes Gary $39.60 for the bill, with her 2 items and $3.60 of extras",
            jo_due.get("amount_cents") == 3960 and jo_due.get("other_id") == gary and len(jo_due.get("items") or []) == 2
            and jo_due.get("extras_cents") == 360 and jo_due.get("merchant") == "Nonna's", jo_due)
    _, dues = h.rpc("get_my_dues", {"p_event_id": event}, guest)
    owed_to_gary = sorted(d["amount_cents"] for d in dues if d.get("direction") == "owed") if isinstance(dues, list) else []
    h.check("Gary's dues: Hannah and Jo owe him $37.40 and $39.60", owed_to_gary == [3740, 3960], dues)
    status, body = h.rpc("get_my_dues", {"p_event_id": event}, stranger)
    h.check("strangers' dues show nobody else's", body == [], (status, body))
    status, body = h.rpc("set_receipt_claims", items(rid, "Spritz"), joiner)
    h.check("ticks are refused once locked", h.refused(status, body) and h.mentions(body, "receipt_locked"), (status, body))

    # Unlock while nobody has paid, then not after -------------------------------------
    status, body = h.rpc("unlock_receipt", {"p_receipt_id": rid}, guest)
    h.check("the payer reopens it while nobody has paid", status in (200, 204), (status, body))
    _, debts = h.get("obligations", joiner, f"split_id=eq.{split}&select=id")
    h.check("…the debts are gone", debts == [], debts)
    status, split = h.rpc("lock_receipt", {"p_receipt_id": rid}, guest)
    h.check("…and it locks again without anyone re-confirming", status == 200, (status, split))
    _, debts = h.get("obligations", joiner, f"split_id=eq.{split}&select=id")
    if isinstance(debts, list) and debts:
        h.rpc("claim_paid", {"p_obligation_id": debts[0]["id"]}, joiner)
    status, body = h.rpc("unlock_receipt", {"p_receipt_id": rid}, guest)
    h.check("can't reopen once someone has paid", h.refused(status, body) and h.mentions(body, "receipt_paid"), (status, body))

    # Odd cents and discounts ----------------------------------------------------------
    status, rid2 = h.rpc("create_receipt", {"p_event_id": event, "p_description": "Odd cents"}, guest)
    h.rpc("save_receipt_draft", draft(rid2, [{"name": "Chips", "amount_cents": 1000},
                                             {"name": "Cocktail", "amount_cents": 777},
                                             {"name": "Happy hour", "amount_cents": -100, "kind": "adjustment"}],
                                      1677, source="manual"), guest)
    h.rpc("send_receipt", {"p_receipt_id": rid2}, guest)
    _, open_bills = h.rpc("get_my_open_receipts", {}, joiner)
    h.check("Jo sees the new bill under Needs you",
            isinstance(open_bills, list) and any(b["receipt_id"] == rid2 for b in open_bills), open_bills)
    h.rpc("set_receipt_claims", items(rid2, "Chips"), guest)
    h.rpc("set_receipt_claims", items(rid2, "Chips"), host)
    h.rpc("set_receipt_claims", items(rid2, "Chips", "Cocktail"), joiner)
    _, r = h.rpc("get_receipt", {"p_receipt_id": rid2}, guest)
    shares = {p["user_id"]: p["share_cents"] for p in (r or {}).get("people", [])}
    h.check("shares add up to the total exactly, payer covers the odd cents",
            sum(shares.values()) == 1677 and shares.get(hannah) == 314 and shares.get(jo) == 1047
            and shares.get(gary) == 316, shares)
    status, body = h.rpc("cancel_receipt", {"p_receipt_id": rid2}, joiner)
    h.check("only the payer can cancel a bill", h.refused(status, body), (status, body))
    status, body = h.rpc("cancel_receipt", {"p_receipt_id": rid2}, guest)
    h.check("the payer cancels it", status in (200, 204), (status, body))

    # Part of a line: 3 wines, Gary had 2, Jo had 1 (…_claim_units.sql) ---------------------
    status, rid4 = h.rpc("create_receipt", {"p_event_id": event, "p_description": "Wine"}, guest)
    h.rpc("save_receipt_draft", draft(rid4, [{"name": "Wine", "quantity": 3, "amount_cents": 6000},
                                             {"name": "Karaage", "quantity": 2, "amount_cents": 3000}], 9000, source="manual"), guest)
    h.rpc("send_receipt", {"p_receipt_id": rid4}, guest)
    _, r = h.rpc("get_receipt", {"p_receipt_id": rid4}, guest)
    ids = {l["name"]: l["id"] for l in (r or {}).get("lines", [])}
    if ids:
        h.rpc("set_receipt_claims", {"p_receipt_id": rid4, "p_item_ids": [ids["Wine"], ids["Karaage"]], "p_units": {ids["Wine"]: 2}}, guest)
        status, body = h.rpc("set_receipt_claims", {"p_receipt_id": rid4, "p_item_ids": [ids["Wine"]], "p_units": {ids["Wine"]: 2}}, joiner)
        h.check("can't claim more wines than are left", h.refused(status, body) and h.mentions(body, "too_many_units"), (status, body))
        h.rpc("set_receipt_claims", {"p_receipt_id": rid4, "p_item_ids": [ids["Wine"], ids["Karaage"]], "p_units": {ids["Wine"]: 1}}, joiner)
        _, r = h.rpc("get_receipt", {"p_receipt_id": rid4}, guest)
        shares = {p["user_id"]: p["share_cents"] for p in (r or {}).get("people", [])}
        h.check("3 wines: Gary pays for 2 ($40), Jo for 1 ($20); karaage shared ($15 each)",
                shares.get(jo) == 3500 and shares.get(gary) == 5500, shares)
        h.check("…and the wine counts as fully claimed", (r or {}).get("claimed_cents") == 9000, r and r.get("claimed_cents"))
        h.rpc("set_receipt_claims", {"p_receipt_id": rid4, "p_item_ids": [ids["Karaage"]]}, joiner)
        _, r = h.rpc("get_receipt", {"p_receipt_id": rid4}, guest)
        h.check("with 1 wine unclaimed, locking says so", any("1 of 3 Wine" in b for b in (r or {}).get("blockers", [])), r and r.get("blockers"))
        h.rpc("cancel_receipt", {"p_receipt_id": rid4}, guest)

    # Someone marked absent or removed can't hold the bill up, or be charged (#472) ----------------------
    def people_gone(title):
        """Gary's bill on a started event: Jo alone on Pizza, Jo and Hannah on Chips."""
        ev, code = h.make_event(title, -1)
        h.join(code, h.GUEST, h.JOINER)
        h.rsvp(ev, h.GUEST, "yes")
        h.rsvp(ev, h.JOINER, "yes")
        _, bill = h.rpc("create_receipt", {"p_event_id": ev, "p_description": title}, guest)
        h.rpc("save_receipt_draft", draft(bill, [{"name": "Pizza", "amount_cents": 2000},
                                                 {"name": "Chips", "amount_cents": 1000}], 3000, source="manual"), guest)
        h.rpc("send_receipt", {"p_receipt_id": bill}, guest)
        h.rpc("set_receipt_claims", items(bill, "Pizza", "Chips"), joiner)
        h.rpc("set_receipt_claims", items(bill, "Chips"), host)
        h.rpc("confirm_receipt_share", {"p_receipt_id": bill, "p_expected_cents": 500}, host)
        return ev, bill

    def finish(bill, who):
        _, r = h.rpc("get_receipt", {"p_receipt_id": bill}, guest)
        blockers = (r or {}).get("blockers", [])
        h.check(f"{who}: their line is free again, and nobody is waiting on them",
                "Pizza: nobody has ticked it" in blockers and not any("Jo" in b for b in blockers), blockers)
        people = {p["user_id"]: p for p in (r or {}).get("people", [])}
        h.check(f"{who}: Hannah's share moved, so she has to confirm again",
                people.get(hannah, {}).get("share_cents") == 1000 and people.get(hannah, {}).get("confirmed") is False, people)
        h.rpc("set_receipt_claims", items(bill, "Pizza"), guest)
        h.rpc("confirm_receipt_share", {"p_receipt_id": bill, "p_expected_cents": 1000}, host)
        status, split = h.rpc("lock_receipt", {"p_receipt_id": bill}, guest)
        h.check(f"{who}: the payer can lock the bill", status == 200, (status, split))
        _, debts = h.get("obligations", guest, f"split_id=eq.{split}&select=guest_id,amount_cents")
        h.check(f"{who}: only Hannah owes, $10; nothing for Jo",
                isinstance(debts, list) and {d["guest_id"]: d["amount_cents"] for d in debts} == {hannah: 1000}, debts)

    ev, bill = people_gone("Absent claimer")
    status, body = h.rpc("record_attendance", {"p_event_id": ev, "p_absent": [jo]}, host)
    h.check("test setup: the host marks Jo absent", status in (200, 204), (status, body))
    finish(bill, "absent")

    # Even a confirmed share goes: a split can't include someone who isn't on the event
    ev, bill = people_gone("Removed claimer")
    h.rpc("confirm_receipt_share", {"p_receipt_id": bill, "p_expected_cents": 2500}, joiner)
    status, body = h.rpc("remove_guest", {"p_event_id": ev, "p_user_id": jo}, host)
    h.check("test setup: the host removes Jo", status == 200, (status, body))
    finish(bill, "removed")

    # Removed after locking: the locked bill stays as it was, and reopening it drops them
    ev, bill = people_gone("Removed after lock")
    h.rpc("confirm_receipt_share", {"p_receipt_id": bill, "p_expected_cents": 2500}, joiner)
    h.rpc("lock_receipt", {"p_receipt_id": bill}, guest)
    h.rpc("remove_guest", {"p_event_id": ev, "p_user_id": jo}, host)
    claimers = lambda: {c for l in (h.rpc("get_receipt", {"p_receipt_id": bill}, guest)[1] or {}).get("lines", []) for c in l["claimers"]}
    h.check("a locked bill keeps what a removed person ticked", jo in claimers(), claimers())
    status, body = h.rpc("unlock_receipt", {"p_receipt_id": bill}, guest)
    h.check("the payer reopens it", status in (200, 204), (status, body))
    h.check("…and the removed person's ticks are gone", jo not in claimers() and hannah in claimers(), claimers())

    # Someone who had none of it owes nothing (#40): Hannah doesn't drink, so she claims nothing ----------
    status, rid5 = h.rpc("create_receipt", {"p_event_id": event, "p_description": "Round of drinks"}, guest)
    h.rpc("save_receipt_draft", draft(rid5, [{"name": "Beer", "amount_cents": 2500}, {"name": "Wine", "amount_cents": 3000},
                                             {"name": "Cocktail", "amount_cents": 4500}], 10000, 10000, source="manual"), guest)
    h.rpc("send_receipt", {"p_receipt_id": rid5}, guest)
    h.rpc("set_receipt_claims", items(rid5, "Beer", "Cocktail"), guest)
    h.rpc("set_receipt_claims", items(rid5, "Wine"), joiner)
    _, r = h.rpc("get_receipt", {"p_receipt_id": rid5}, guest)
    shares = {p["user_id"]: p["share_cents"] for p in (r or {}).get("people", [])}
    h.check("Hannah claimed nothing, so her share is $0; Gary pays $70, Jo $30",
            shares.get(hannah, 0) == 0 and shares.get(gary) == 7000 and shares.get(jo) == 3000, shares)
    h.rpc("confirm_receipt_share", {"p_receipt_id": rid5, "p_expected_cents": 3000}, joiner)
    status, split5 = h.rpc("lock_receipt", {"p_receipt_id": rid5}, guest)
    h.check("the payer locks without Hannah doing anything", status == 200 and isinstance(split5, str), (status, split5))
    _, debts = h.get("obligations", guest, f"split_id=eq.{split5}&select=guest_id,amount_cents")
    owed = {d["guest_id"]: d["amount_cents"] for d in debts} if isinstance(debts, list) else {}
    h.check("only Jo owes Gary, $30; Hannah owes nothing", owed == {jo: 3000}, debts)
