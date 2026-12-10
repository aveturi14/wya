"""#234: a missing saved PayID does not block reporting an external payment."""

import os
from urllib.parse import urlparse

ID = "PAY-E2"
TITLE = "Report payment without the recipient's saved PayID"
MIGRATION = "splits"
FUNCTION = None
DECISIONS = []
MANUAL = "Pay page without a saved PayID: I've paid remains available; recipient checks the external payment."


def run(h):
    service_key = os.environ.get("WYA_SUPABASE_SERVICE_KEY")
    if urlparse(h.url).hostname not in ("localhost", "127.0.0.1") or not service_key:
        h.record("skipped", "missing saved PayID fixture", "needs the local stack and WYA_SUPABASE_SERVICE_KEY")
        return
    host, guest = h.login(h.HOST), h.login(h.GUEST)
    hannah, gary = h.id(h.HOST), h.id(h.GUEST)
    status, saved = h.get("payment_methods", host, "provider=eq.payid&select=value")
    if not h.check("read the original PayID before changing the local fixture", status == 200 and isinstance(saved, list), (status, saved)):
        return
    original = saved[0]["value"] if saved else None

    def restore_payid():
        status, body = h.rpc("set_payid", {"p_value": original}, host) if original else h.delete("payment_methods", f"user_id=eq.{hannah}&provider=eq.payid", service_key)
        h.check("restore the recipient's original PayID setting", status in (200, 204), (status, body))

    h.on_cleanup(restore_payid)
    if not original:
        status, body = h.rpc("set_payid", {"p_value": "no-payid-test@wya.test"}, host)
        if not h.check("set up a PayID to create the test split", status in (200, 204), (status, body)):
            return
    event, code = h.make_event("payment without saved PayID", 72)
    if not h.check("create an event for the no-PayID payment", event, h.last_error):
        return
    h.join(code, h.GUEST)
    h.rsvp(event, h.GUEST, "yes")
    status, split = h.rpc("create_split", {"p_event_id": event, "p_description": "Dinner", "p_total_cents": 2000,
                                          "p_shares": {hannah: 1000, gary: 1000}}, host)
    if not h.check("create the split before the PayID is removed", status == 200, (status, split)):
        return
    _, debts = h.get("obligations", guest, f"split_id=eq.{split}&guest_id=eq.{gary}&select=id")
    if not h.check("the guest owes their split share", isinstance(debts, list) and len(debts) == 1, debts):
        return
    debt = debts[0]["id"]
    # remove_payid correctly refuses outstanding debts; model a missing historical value locally.
    status, body = h.delete("payment_methods", f"user_id=eq.{hannah}&provider=eq.payid", service_key)
    if not h.check("local fixture removes the saved PayID after creating the split", status in (200, 204), (status, body)):
        return
    status, instructions = h.rpc("get_payment_instructions", {"p_obligation_id": debt}, guest)
    h.check("payment instructions have no saved PayID", status == 200 and instructions and instructions[0]["payid"] is None, (status, instructions))
    status, body = h.rpc("claim_paid", {"p_obligation_id": debt}, guest)
    h.check("a payment can be reported without a saved PayID", status in (200, 204), (status, body))
    query = f"id=eq.{debt}&select=status,confirmed_at"
    _, rows = h.get("obligations", guest, query)
    h.check("a no-PayID report waits for recipient confirmation", rows and rows[0]["status"] == "paid" and rows[0]["confirmed_at"] is None, rows)
    status, body = h.rpc("confirm_received", {"p_obligation_id": debt}, guest)
    h.check("the debtor cannot confirm a no-PayID payment", h.refused(status, body), (status, body))
    status, body = h.rpc("confirm_received", {"p_obligation_id": debt}, host)
    _, rows = h.get("obligations", guest, query)
    h.check("the recipient can confirm a no-PayID payment", status in (200, 204) and rows and rows[0]["confirmed_at"] is not None, (status, body, rows))
