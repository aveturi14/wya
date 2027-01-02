"""Stage 1.1d A waiting refund request keeps its spot (#578): a collection never goes over its maximum.

Run on its own:
    python3 -I supabase/tests/phase8/run.py --only S1.1d
"""

ID = "S1.1d"
TITLE = "A refund request keeps its spot"
MIGRATION = "refund_keeps_spot"
FUNCTION = None
DECISIONS = []
MANUAL = None


def run(h):
    host, guest, joiner, stranger = h.login(h.HOST), h.login(h.GUEST), h.login(h.JOINER), h.login(h.STRANGER)
    event, code = h.make_event("refund keeps spot", 96)
    if not h.check("host can create a temp event", event, h.last_error):
        return
    h.join(code, h.GUEST, h.JOINER, h.STRANGER)
    for who in (h.GUEST, h.JOINER, h.STRANGER):
        h.rsvp(event, who, "yes")

    def coll(cid, token=host):
        _, body = h.rpc("get_collection", {"p_id": cid}, token)
        return body if isinstance(body, dict) else {}

    def collect():
        status, cid = h.rpc("create_collection", {"p_event_id": event, "p_title": "Lift passes", "p_per_person_cents": 6000,
                                                  "p_min_people": 1, "p_max_people": 2, "p_deadline": h.iso(48)}, host)
        h.check("test setup: a collection for two", status == 200, (status, cid))
        return cid

    def pay(cid, token):
        oid = h.rpc("join_collection", {"p_id": cid}, token)[1]
        h.rpc("claim_paid", {"p_obligation_id": oid}, token)
        return oid

    # Both spots taken, and Gary asks for his money back. Nobody is confirmed yet, so the collection stays open
    # and only the maximum keeps Sam out.
    for name, answer in (("No refund", "refuse_refund"), ("Not received", "dispute_payment"), ("Refunded", "mark_refunded")):
        cid = collect()
        gary = pay(cid, guest)
        pay(cid, joiner)
        h.rpc("leave_collection", {"p_id": cid}, guest)
        link = coll(cid).get("link_code")
        h.check(f"{name}: while Gary waits, Sam isn't offered the spot", coll(cid, stranger).get("can_join") is False)
        _, preview = h.rpc("get_collection_preview", {"p_code": link})
        h.check("...the link says 2 of 2", preview.get("joined") == 2, preview)
        status, body = h.rpc("join_collection", {"p_id": cid}, stranger)
        h.check("...and Sam can't take it", h.refused(status, body) and h.mentions(body, "full"), (status, body))

        status, body = h.rpc(answer, {"p_obligation_id": gary}, host)
        if answer == "mark_refunded":
            h.check("once Gary is refunded, Sam is offered it", coll(cid, stranger).get("can_join") is True, (status, body))
            status, body = h.rpc("join_collection", {"p_id": cid}, stranger)
            h.check("...and takes it", status == 200, (status, body))
        counts = coll(cid).get("counts", {})
        h.check(f"after {name!r}, two are in, never three", status in (200, 204) and counts.get("joined") == 2, (status, body, counts))
        h.rpc("cancel_collection", {"p_id": cid}, host)

    # Keeping the spot doesn't make someone who wants out part of the good news
    cid = collect()
    for share in [pay(cid, guest), pay(cid, joiner)]:  # both in before the first confirmation funds it
        h.rpc("confirm_received", {"p_obligation_id": share}, host)
    h.rpc("leave_collection", {"p_id": cid}, guest)
    status, body = h.rpc("mark_booked", {"p_id": cid}, host)
    told = (h.notifications(h.GUEST, "collect_booked", event), h.notifications(h.JOINER, "collect_booked", event))
    h.check("booked while Gary waits: Jo is told it's all set, and Gary isn't", status in (200, 204) and told == (0, 1), (status, body, told))
