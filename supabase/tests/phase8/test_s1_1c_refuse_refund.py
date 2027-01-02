"""Stage 1.1c Refusing a refund (#553, part of #98): refused, not received, asking once, cancelling after a no.

Rules: docs/redesign/pages/19-refuse-a-refund.html. Run on its own:
    python3 -I supabase/tests/phase8/run.py --only S1.1c
"""

ID = "S1.1c"
TITLE = "Refuse a refund"
MIGRATION = "refuse_refund"
FUNCTION = None
DECISIONS = []
MANUAL = "none until the screens are built (#98)"


def run(h):
    host, guest, joiner, stranger = h.login(h.HOST), h.login(h.GUEST), h.login(h.JOINER), h.login(h.STRANGER)
    gary, jo = h.id(h.GUEST), h.id(h.JOINER)
    ok = (200, 204)

    status, body = h.rpc("refuse_refund", {"p_obligation_id": "00000000-0000-0000-0000-000000000000"}, host)
    if not h.check("the refuse_refund migration is applied", status != 404, (status, body)):
        return

    event, code = h.make_event("refuse refund", 96)
    if not h.check("host can create a temp event", event, h.last_error):
        return
    h.join(code, h.GUEST, h.JOINER, h.STRANGER)
    for who in (h.GUEST, h.JOINER, h.STRANGER):
        h.rsvp(event, who, "yes")

    def create(min_people, max_people=None):
        status, cid = h.rpc("create_collection", {"p_event_id": event, "p_title": "Lift passes", "p_per_person_cents": 6000,
                                                  "p_min_people": min_people, "p_max_people": max_people, "p_deadline": h.iso(48)}, host)
        h.check(f"test setup: a collection for {min_people}", status == 200, (status, cid))
        return cid

    def coll(cid, token=host):
        _, body = h.rpc("get_collection", {"p_id": cid}, token)
        return body if isinstance(body, dict) else {}

    def person(cid, user, token=host):
        return next((p for p in coll(cid, token).get("people", []) if p["user_id"] == user), {})

    def share(oid, token=host):
        _, rows = h.get("obligations", token, f"id=eq.{oid}&select=status,confirmed_at,refund_requested_at,refund_refused_at,refunded_at")
        return rows[0] if isinstance(rows, list) and rows else {}

    def history(oid, token=host):
        _, rows = h.get("obligation_events", token, f"obligation_id=eq.{oid}&select=event,actor_id&order=created_at")
        return [r["event"] for r in rows] if isinstance(rows, list) else rows

    def pay(cid, token, confirm=True):
        oid = h.rpc("join_collection", {"p_id": cid}, token)[1]
        h.rpc("claim_paid", {"p_obligation_id": oid}, token)
        if confirm:
            h.rpc("confirm_received", {"p_obligation_id": oid}, host)
        return oid

    def mine(cid, token):
        _, rows = h.rpc("get_my_collections", {}, token)
        return next((c for c in rows if c["id"] == cid), {}) if isinstance(rows, list) else {}

    def in_dues(oid, token):
        _, rows = h.rpc("get_my_dues", {"p_event_id": event}, token)
        return any(r.get("obligation_id") == oid for r in rows)

    def act(fn, oid, token=host):
        return h.rpc(fn, {"p_obligation_id": oid}, token)

    def told(who, kind):
        return h.notifications(who, kind, event)

    # A confirmed payment: asked, refused ------------------------------------------------------------
    c1 = create(2)
    g1, j1 = pay(c1, guest), pay(c1, joiner)
    h.check("two confirmed: funded, and everyone is told once", coll(c1).get("status") == "funded"
            and (told(h.HOST, "collect_funded"), told(h.GUEST, "collect_funded"), told(h.JOINER, "collect_funded")) == (1, 1, 1))
    status, body = act("refuse_refund", g1)
    h.check("nothing to refuse when nobody asked", h.refused(status, body) and h.mentions(body, "not_requested"), (status, body))
    status, body = h.rpc("leave_collection", {"p_id": c1}, guest)
    h.check("Gary asks for a refund, and it's no longer funded", body == "refund_requested" and coll(c1).get("status") == "open", (status, body))
    row = mine(c1, host)
    h.check("Hannah's list says who asked, and how many", (row.get("refund_requests"), row.get("refund_requester_name"))
            == (1, person(c1, gary).get("name")) and row.get("refund_requester_name"), row)
    row = mine(c1, joiner)
    h.check("...and Jo's doesn't", row.get("refund_requests") == 0 and row.get("refund_requester_name") is None, row)
    for name, token in (("Gary", guest), ("Jo", joiner), ("Sam", stranger)):
        status, body = act("refuse_refund", g1, token)
        h.check(f"{name} can't refuse Gary's refund", h.refused(status, body), (status, body))
    status, body = act("dispute_payment", g1)
    h.check("'Not received' is refused once a payment was confirmed", h.refused(status, body) and h.mentions(body, "payment_confirmed"), (status, body))

    confirmed_at = share(g1).get("confirmed_at")
    status, body = act("refuse_refund", g1)
    s = share(g1)
    h.check("Hannah says no", status in ok and s.get("refund_refused_at") and s.get("refund_requested_at") and not s.get("refunded_at"), (status, body, s))
    h.check("...the first confirmation stands", s.get("confirmed_at") == confirmed_at, s)
    h.check("...Gary is told once, and only of the no", told(h.GUEST, "collect_refund_refused") == 1 and told(h.GUEST, "collect_confirmed") == 1)
    c = coll(c1)
    h.check("...he counts again, so it's funded", c.get("status") == "funded" and c["counts"]["confirmed_cents"] == 12000
            and c["counts"]["joined"] == 2 and c["counts"]["refunds_due"] == 0, c.get("counts"))
    h.check("...without telling anyone 'funded' a second time",
            (told(h.HOST, "collect_funded"), told(h.GUEST, "collect_funded"), told(h.JOINER, "collect_funded")) == (1, 1, 1))
    p = person(c1, gary)
    h.check("...older apps see a confirmed payment, newer ones a refused flag", p.get("state") == "confirmed" and p.get("refund_refused") is True, p)
    c = coll(c1, guest)
    h.check("...Gary sees the same", c.get("my_state") == "confirmed" and c.get("my_refund_refused") is True, c)
    p = person(c1, gary, joiner)
    h.check("...Jo isn't shown the no", p.get("state") == "confirmed" and p.get("refund_refused") is False, p)
    h.check("...it's back in both people's dues", in_dues(g1, guest) and in_dues(g1, host))
    _, rows = h.rpc("get_my_obligations", {}, guest)
    h.check("...the pay page gets the refusal", any(r["id"] == g1 and r["refund_refused_at"] for r in rows), rows)
    h.check("...Hannah has no request left to answer", mine(c1, host).get("refund_requests") == 0 and mine(c1, host).get("refunds_due") == 0)
    h.check("...history says asked, then refused", history(g1, guest) == ["reported", "confirmed", "refund_requested", "refund_refused"], history(g1, guest))
    status, body = act("refuse_refund", g1)
    h.check("a second no is refused (already_refused)", h.refused(status, body) and h.mentions(body, "already_refused"), (status, body))
    status, body = h.rpc("leave_collection", {"p_id": c1}, guest)
    h.check("Gary can ask only once per payment", h.refused(status, body) and h.mentions(body, "refund_refused"), (status, body))
    status, body = h.rpc("join_collection", {"p_id": c1}, guest)
    h.check("joining again is his same share: he's still in", status == 200 and body == g1, (status, body))

    # Booked: a waiting request can still be refused, and a refused one refunded
    h.rpc("mark_booked", {"p_id": c1}, host)
    h.rpc("leave_collection", {"p_id": c1}, joiner)
    status, body = act("refuse_refund", j1)
    h.check("a request on a booked collection can be refused", status in ok and coll(c1).get("status") == "booked", (status, body))
    status, body = act("mark_refunded", g1)
    h.check("Hannah can still refund Gary after saying no", status in ok and share(g1).get("refunded_at"), (status, body))
    p = person(c1, gary)
    h.check("...and it reads refunded, not refused", p.get("state") == "refunded" and p.get("refund_refused") is False, p)
    h.check("...with refunded in the history", history(g1)[-1] == "refunded", history(g1))
    status, body = act("refuse_refund", g1)
    h.check("a refunded one can't be refused (already_refunded)", h.refused(status, body) and h.mentions(body, "already_refunded"), (status, body))

    # Never confirmed: a no confirms it ---------------------------------------------------------------
    c2 = create(1)
    g2 = pay(c2, guest, confirm=False)
    h.rpc("leave_collection", {"p_id": c2}, guest)
    status, body = act("refuse_refund", g2)
    h.check("refusing a payment nobody confirmed also confirms it", status in ok and share(g2).get("confirmed_at")
            and coll(c2).get("status") == "funded", (status, body, share(g2)))
    h.check("...and history has both, in order", history(g2) == ["reported", "refund_requested", "confirmed", "refund_refused"], history(g2))

    # Cancelling after a no: owed back like everyone else
    status, body = h.rpc("cancel_collection", {"p_id": c2}, host)
    s = share(g2)
    h.check("cancelling after a no clears it: the money is due back", status in ok and s.get("refund_requested_at")
            and not s.get("refund_refused_at") and person(c2, gary).get("state") == "refund_requested", (status, body, s))
    h.check("...it's a refund due, not a request to answer", (mine(c2, host).get("refunds_due"), mine(c2, host).get("refund_requests")) == (1, 0), mine(c2, host))
    status, body = act("refuse_refund", g2)
    h.check("...and it can't be refused", h.refused(status, body) and h.mentions(body, "refund_due"), (status, body))
    act("mark_refunded", g2)

    # Never confirmed: not received --------------------------------------------------------------------
    c3 = create(1)
    g3 = pay(c3, guest, confirm=False)
    h.rpc("leave_collection", {"p_id": c3}, guest)
    status, body = act("dispute_payment", g3)
    s = share(g3)
    h.check("'Not received' closes the request and Gary owes again", status in ok and s.get("status") == "disputed"
            and not s.get("refund_requested_at") and in_dues(g3, guest), (status, body, s))
    h.check("...history keeps that he asked", history(g3) == ["reported", "refund_requested", "disputed"], history(g3))
    pay(c3, joiner)
    c = coll(c3, guest)
    h.check("...the app can tell he may leave a funded one", c.get("status") == "funded" and c.get("my_refund_closed") is True, c)
    act("claim_paid", g3, guest)
    status, body = h.rpc("leave_collection", {"p_id": c3}, guest)
    h.check("a new payment can be asked about again", status == 200 and body == "refund_requested", (status, body))
    act("dispute_payment", g3)
    status, body = h.rpc("leave_collection", {"p_id": c3}, guest)
    h.check("Gary leaves while it's funded but not booked", status == 200 and body == "left" and not person(c3, gary), (status, body))

    # Booked: someone who hasn't paid can't leave
    h.rpc("cancel_collection", {"p_id": c3}, host)
    c4 = create(1)
    g4 = h.rpc("join_collection", {"p_id": c4}, guest)[1]
    pay(c4, joiner)
    h.check("Gary never asked for anything here", coll(c4, guest).get("my_refund_closed") is False)
    h.rpc("mark_booked", {"p_id": c4}, host)
    status, body = h.rpc("leave_collection", {"p_id": c4}, guest)
    h.check("once it's booked, someone who hasn't paid can't leave", h.refused(status, body) and h.mentions(body, "booked")
            and share(g4).get("status") == "owed", (status, body))

    # Someone takes the place of a person who was refunded: the same spot is never collected twice (#98) -----
    c5 = create(2, max_people=2)
    g5, j5 = pay(c5, guest), pay(c5, joiner)
    h.check("two in, both confirmed: $120 for two spots", coll(c5).get("status") == "funded"
            and coll(c5)["counts"]["confirmed_cents"] == 12000, coll(c5).get("counts"))
    jo_before = share(j5)
    h.rpc("leave_collection", {"p_id": c5}, guest)
    status, body = act("mark_refunded", g5)
    c = coll(c5)
    h.check("Gary is refunded: his $60 stops counting, and it's open again", status in ok and c.get("status") == "open"
            and c["counts"]["confirmed_cents"] == 6000 and c["counts"]["joined"] == 1, (status, body, c.get("counts")))
    status, s5 = h.rpc("join_collection", {"p_id": c5}, stranger)
    h.check("Sam takes the spot, with a share of his own", status == 200 and s5 not in (g5, j5), (status, s5))
    c = coll(c5)
    h.check("...Gary's old payment doesn't pay for it", c.get("status") == "open" and c["counts"]["confirmed_cents"] == 6000
            and share(s5).get("status") == "owed", (c.get("counts"), share(s5)))
    h.check("...only Sam owes", (in_dues(g5, guest), in_dues(s5, stranger)) == (False, True))
    status, body = h.rpc("join_collection", {"p_id": c5}, guest)
    h.check("...Gary can't come back onto the spot he was refunded for", h.refused(status, body) and h.mentions(body, "left"), (status, body))
    gary_before = share(g5)
    act("claim_paid", g5, guest)
    h.check("...and tapping paid again changes nothing", share(g5) == gary_before and coll(c5)["counts"]["claimed"] == 1, share(g5))
    act("claim_paid", s5, stranger)
    act("confirm_received", s5)
    c = coll(c5)
    h.check("Sam pays: funded again, still $120 for two spots", c.get("status") == "funded" and c["counts"]["confirmed_cents"] == 12000
            and (c["counts"]["joined"], c["counts"]["refunds_due"]) == (2, 0), c.get("counts"))
    h.check("...Jo's payment never moved", share(j5) == jo_before, (jo_before, share(j5)))
    h.check("...Gary's history still ends with his refund", history(g5) == ["reported", "confirmed", "refund_requested", "refunded"], history(g5))
