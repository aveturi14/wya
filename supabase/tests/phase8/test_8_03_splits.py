"""8.3 Bill splitting: who owes whom, PayID privacy, I've paid / dispute, no RSVP block."""

ID = "8.3"
TITLE = "Bill splitting (/split) and the pay page"
MIGRATION = "splits"
FUNCTION = None
DECISIONS = ["SPLIT-1", "SPLIT-2", "SPLIT-3", "SPLIT-4", "SPLIT-5"]
MANUAL = "manual_checklist.md §8.3 (split card, pay page, copy all, bank shortcuts on a real phone)"


def split_args(event, description, total, participants=None, shares=None):
    return {"p_event_id": event, "p_description": description, "p_total_cents": total,
            "p_participants": participants, "p_shares": shares}


def run(h):
    host, guest, joiner, stranger = h.login(h.HOST), h.login(h.GUEST), h.login(h.JOINER), h.login(h.STRANGER)
    hannah, gary, jo, sam = h.id(h.HOST), h.id(h.GUEST), h.id(h.JOINER), h.id(h.STRANGER)

    # Gary pays the bill, so he needs a PayID; give him one only for this run
    _, rows = h.get("payment_methods", guest, "select=value")
    if not rows:
        status, body = h.rpc("set_payid", {"p_value": "gary.split@wya.test"}, guest)
        h.check("test setup: Gary gets a PayID", status in (200, 204), (status, body))
        h.on_cleanup(lambda: h.rpc("remove_payid", {}, guest))
    _, rows = h.get("payment_methods", host, "select=value")
    hannah_payid = rows[0]["value"] if rows else None

    event, code = h.make_event("split", 72)
    if not h.check("host can create a temp event", event, h.last_error):
        return
    h.join(code, h.GUEST, h.JOINER)
    h.rsvp(event, h.GUEST, "yes")
    h.rsvp(event, h.JOINER, "yes")

    # Asking to be paid needs a PayID (#47)
    _, rows = h.get("payment_methods", joiner, "select=value")
    if not rows:
        status, body = h.rpc("create_split", split_args(event, "Snacks", 300), joiner)
        h.check("a payer without a PayID can't split", status >= 400 and h.mentions(body, "payid_required"), (status, body))
        status, bill = h.rpc("create_receipt", {"p_event_id": event, "p_description": "Snacks"}, joiner)
        h.check("...but can draft a bill", status == 200, (status, bill))
        h.rpc("save_receipt_draft", {"p_receipt_id": bill, "p_total_cents": 300,
                                     "p_items": [{"name": "Chips", "quantity": 1, "amount_cents": 300, "kind": "item"}]}, joiner)
        status, body = h.rpc("send_receipt", {"p_receipt_id": bill}, joiner)
        h.check("...and can't send it", status >= 400 and h.mentions(body, "payid_required"), (status, body))

    # Even split: Hannah, Gary (payer), Jo -> 3 ways --------------------------------
    status, split = h.rpc("create_split", split_args(event, "Dinner", 10000), guest)
    if not h.check("a Going guest splits a $100 bill", status == 200 and isinstance(split, str), (status, split)):
        return
    _, rows = h.rpc("get_split", {"p_split_id": split}, guest)
    shares = {r["user_id"]: r["share_cents"] for r in rows} if isinstance(rows, list) else {}
    h.check("even split: others pay $33.33, the payer absorbs the extra cent",
            shares.get(hannah) == 3333 and shares.get(jo) == 3333 and shares.get(gary) == 3334, shares)
    _, debts = h.get("obligations", joiner, f"split_id=eq.{split}&select=id,kind,reason,status,amount_cents,host_id")
    jo_debt = debts[0] if isinstance(debts, list) and debts else {}
    h.check("Jo owes Gary $33.33 as a split debt",
            jo_debt.get("kind") == "split" and jo_debt.get("reason") == "shared_cost" and jo_debt.get("status") == "owed"
            and jo_debt.get("amount_cents") == 3333 and jo_debt.get("host_id") == gary, debts)
    h.check("Jo is told in Activity", h.notifications(h.JOINER, "split_owed", event) >= 1)
    _, msgs = h.get("chat_messages", guest, f"event_id=eq.{event}&kind=eq.split&select=id")
    h.check("a split card is posted in the chat", isinstance(msgs, list) and len(msgs) == 1, msgs)

    # Who can see what ------------------------------------------------------------
    status, body = h.rpc("get_split", {"p_split_id": split}, stranger)
    h.check("strangers can't see the split", h.refused(status, body) or body == [], (status, body))
    if jo_debt:
        status, pay = h.rpc("get_payment_instructions", {"p_obligation_id": jo_debt["id"]}, joiner)
        row = pay[0] if isinstance(pay, list) and pay else {}
        h.check("Jo sees Gary's PayID to pay him", status == 200 and row.get("payid") and row.get("payid") != hannah_payid,
                (status, pay))
        status, pay = h.rpc("get_payment_instructions", {"p_obligation_id": jo_debt["id"]}, host)
        h.check("Hannah can't see Gary's PayID through Jo's debt", h.refused(status, pay) or not pay, (status, pay))
        status, pay = h.rpc("get_payment_instructions", {"p_obligation_id": jo_debt["id"]})
        h.check("logged-out visitors get nothing (the pay page needs sign-in)", h.refused(status, pay) or not pay,
                (status, pay), assumes="SPLIT-3")
        h.check("get_split doesn't expose PayIDs", not h.mentions(rows, "gary.split@") and
                (not hannah_payid or not h.mentions(rows, hannah_payid)), rows)

        # I've paid and disputes reuse the pledge flow
        status, body = h.rpc("claim_paid", {"p_obligation_id": jo_debt["id"]}, joiner)
        h.check("Jo taps I've paid", status in (200, 204), (status, body))
        claim = f"id=eq.{jo_debt['id']}&select=status,confirmed_at"
        _, d = h.get("obligations", joiner, claim)
        h.check("…it waits for Gary to confirm", d and d[0]["status"] == "paid" and d[0]["confirmed_at"] is None, d)
        for label, token in [("Jo can't confirm their own payment", joiner), ("the host, who isn't owed, can't confirm it", host),
                             ("a stranger can't confirm it", stranger)]:
            status, body = h.rpc("confirm_received", {"p_obligation_id": jo_debt["id"]}, token)
            h.check(label, h.refused(status, body), (status, body))
        status, body = h.rpc("dispute_payment", {"p_obligation_id": jo_debt["id"]}, host)
        h.check("only the person owed can dispute it", h.refused(status, body), (status, body))
        status, body = h.rpc("dispute_payment", {"p_obligation_id": jo_debt["id"]}, guest)
        h.check("Gary disputes an unconfirmed payment", status in (200, 204), (status, body))
        _, rows = h.rpc("get_split", {"p_split_id": split}, joiner)
        jo_row = next((r for r in rows if r["user_id"] == jo), {}) if isinstance(rows, list) else {}
        h.check("the split shows Jo as disputed", jo_row.get("status") == "disputed", rows)
        _, d = h.get("obligations", joiner, claim)
        h.check("the disputed payment stays unconfirmed", d and d[0]["confirmed_at"] is None, d)
        status, body = h.rpc("confirm_received", {"p_obligation_id": jo_debt["id"]}, guest)
        h.check("a disputed payment can't be confirmed", h.refused(status, body) and h.mentions(body, "not_claimed"), (status, body))
        status, body = h.rpc("claim_paid", {"p_obligation_id": jo_debt["id"]}, joiner)
        h.check("Jo reports the payment again", status in (200, 204), (status, body))
        status, body = h.rpc("confirm_received", {"p_obligation_id": jo_debt["id"]}, guest)
        _, confirmed = h.get("obligations", joiner, claim)
        h.check("Gary confirms it arrived", status in (200, 204) and confirmed and confirmed[0]["confirmed_at"], (status, body, confirmed))
        _, rows = h.rpc("get_split", {"p_split_id": split}, guest)
        jo_row = next((r for r in rows if r["user_id"] == jo), {}) if isinstance(rows, list) else {}
        h.check("the split tells the payer Jo's payment is confirmed, so the card hides Didn't get it",
                jo_row.get("confirmed") is True, rows)
        hist = f"obligation_id=eq.{jo_debt['id']}&select=event,actor_id&order=created_at"
        _, before_history = h.get("obligation_events", joiner, hist)
        status, body = h.rpc("dispute_payment", {"p_obligation_id": jo_debt["id"]}, guest)
        h.check("Gary can't dispute a confirmed split payment",
                h.refused(status, body) and h.mentions(body, "payment_confirmed"), (status, body))
        _, d = h.get("obligations", joiner, claim)
        _, after_history = h.get("obligation_events", joiner, hist)
        h.check("a refused dispute preserves the split confirmation and history",
                d == confirmed and after_history == before_history, (d, after_history))

        # Payment history (#40): every report, confirmation and "not received" is kept
        _, ev = h.get("obligation_events", joiner, hist)
        h.check("the history keeps reports, dispute and final confirmation in order",
                isinstance(ev, list) and [e["event"] for e in ev] == ["reported", "disputed", "reported", "confirmed"], ev)
        h.check("…each with who did it",
                isinstance(ev, list) and [e["actor_id"] for e in ev] == [jo, gary, jo, gary], ev)
        _, ev = h.get("obligation_events", guest, hist)
        h.check("the person owed sees the history too", isinstance(ev, list) and len(ev) == 4, ev)
        _, ev = h.get("obligation_events", stranger, hist)
        h.check("a stranger sees none of it", ev == [], ev)
        status, body = h.insert("obligation_events", {"obligation_id": jo_debt["id"], "event": "confirmed", "amount_cents": 1}, joiner)
        h.check("nobody can write to the history directly", h.refused(status, body), (status, body))

    # Custom shares and limits ----------------------------------------------------
    status, body = h.rpc("create_split", split_args(event, "Taxi", 3000, shares={hannah: 1000, jo: 1000}), guest)
    h.check("custom shares that don't add up are refused (shares_mismatch)",
            h.refused(status, body) and h.mentions(body, "shares_mismatch"), (status, body))
    status, split2 = h.rpc("create_split", split_args(event, "Taxi", 3000, shares={hannah: 500, jo: 1500, gary: 1000}), guest)
    h.check("custom shares that add up work", status == 200, (status, split2))
    _, debts = h.get("obligations", joiner, f"event_id=eq.{event}&kind=eq.split&select=id,split_id")
    h.check("Jo can owe two splits on the same event", isinstance(debts, list) and len(debts) == 2, debts)
    status, body = h.rpc("create_split", split_args(event, "Tickets", 3000, participants=[gary, sam]), guest)
    h.check("people who aren't Going can't be added to a split", h.refused(status, body), (status, body), assumes="SPLIT-2")
    for label, args in [("a $0 total", split_args(event, "Nothing", 0)), ("an empty description", split_args(event, "", 100)),
                        ("an 81-character description", split_args(event, "x" * 81, 100)),
                        ("more than $10,000", split_args(event, "Yacht", 1_000_001))]:
        status, body = h.rpc("create_split", args, guest)
        h.check(f"{label} is refused", h.refused(status, body), (status, body))
    status, body = h.rpc("create_split", split_args(event, "Crashing", 1000), stranger)
    h.check("strangers can't split a bill on the event", h.refused(status, body), (status, body))

    # Leaving someone out (#40): an equal split between chosen people, on its own event ---------
    e3, c3 = h.make_event("split subset", 72)
    if h.check("a fresh event for the subset split", e3, h.last_error):
        h.join(c3, h.GUEST, h.JOINER)
        h.rsvp(e3, h.GUEST, "yes")
        h.rsvp(e3, h.JOINER, "yes")
        status, sid = h.rpc("create_split", split_args(e3, "Beers", 2000, participants=[jo]), guest)
        h.check("Gary splits $20 of beers with Jo only", status == 200 and isinstance(sid, str), (status, sid))
        _, debts = h.get("obligations", guest, f"split_id=eq.{sid}&select=guest_id,amount_cents")
        owed = {d["guest_id"]: d["amount_cents"] for d in debts} if isinstance(debts, list) else {}
        h.check("Jo owes $10; Hannah, who wasn't in it, owes nothing", owed == {jo: 1000}, debts)
        # Custom amounts: a $0 share means no debt, and a negative one is refused
        status, sid = h.rpc("create_split", split_args(e3, "Wine", 2000, shares={gary: 1000, jo: 1000, hannah: 0}), guest)
        h.check("custom shares with a $0 share for Hannah work", status == 200 and isinstance(sid, str), (status, sid))
        _, debts = h.get("obligations", guest, f"split_id=eq.{sid}&select=guest_id,amount_cents")
        owed = {d["guest_id"]: d["amount_cents"] for d in debts} if isinstance(debts, list) else {}
        h.check("only Jo owes $10; Hannah's $0 share makes no debt", owed == {jo: 1000}, debts)
        status, body = h.rpc("create_split", split_args(e3, "Refund", 2000, shares={gary: 2500, jo: -500}), guest)
        h.check("a negative share is refused even when the total adds up", h.refused(status, body), (status, body))

    # Only the host and Going guests post a split, custom shares included (ROLE-D3) ---------
    e4, c4 = h.make_event("split not going", 72)
    if h.check("a fresh event for guests who aren't going", e4, h.last_error):
        h.join(c4, h.GUEST, h.JOINER)
        h.rsvp(e4, h.JOINER, "yes")
        custom = split_args(e4, "Not going", 2000, shares={gary: 1000, jo: 1000})
        for answer in ("unanswered", "maybe", "no"):
            if answer != "unanswered":
                status, body = h.rsvp(e4, h.GUEST, answer)
                h.check(f"test setup: Gary answers {answer}", status == 200, (status, body))
            status, body = h.rpc("create_split", custom, guest)
            h.check(f"a guest whose answer is {answer} can't post a split with custom shares", h.refused(status, body), (status, body))
        _, debts = h.get("obligations", joiner, f"event_id=eq.{e4}&select=id")
        h.check("…so Jo owes nothing", debts == [], debts)

    # A split debt doesn't block RSVPs to the payer's events -------------------------
    g_event, g_code = h.make_event("split block", 72, host=h.GUEST)
    if h.check("Gary can host an event", g_event, h.last_error):
        h.join(g_code, h.JOINER)
        status, body = h.rsvp(g_event, h.JOINER, "yes")
        h.check("Jo, who owes Gary for dinner, can still say I'm in to Gary's event", status == 200, (status, body),
                assumes="SPLIT-1")

    _, mine = h.rpc("get_my_obligations", {}, joiner)
    h.check("get_my_obligations returns the kind", isinstance(mine, list) and any(r.get("kind") == "split" for r in mine), mine)

    # Cancelling ------------------------------------------------------------------
    if isinstance(split2, str):
        status, body = h.rpc("cancel_split", {"p_split_id": split2}, joiner)
        h.check("only the payer can cancel a split", h.refused(status, body), (status, body))
        status, body = h.rpc("cancel_split", {"p_split_id": split2}, guest)
        h.check("the payer cancels it", status in (200, 204), (status, body))
        _, debts = h.get("obligations", joiner, f"split_id=eq.{split2}&select=status")
        h.check("…and its debts are waived", debts and all(d["status"] == "waived" for d in debts), debts)
