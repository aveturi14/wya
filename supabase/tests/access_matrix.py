#!/usr/bin/env python3
"""docs/ACCESS_MATRIX.md, role by role (#102). docs/ACCESS_TESTS.md maps each cell to a check here.

Every refusal is paired with someone who is allowed. Local stack only (scripts/test-db.sh): it signs up
throwaway accounts for the roles the seed doesn't have.
"""
import importlib.util, pathlib, secrets, sys, urllib.error, urllib.request, uuid

spec = importlib.util.spec_from_file_location("harness", pathlib.Path(__file__).parent / "phase8/_harness.py")
hz = importlib.util.module_from_spec(spec)
spec.loader.exec_module(hz)
h = hz.Harness()
if not (h.live and h.url.startswith(("http://127.0.0.1", "http://localhost"))):
    sys.exit("Local stack only. Use scripts/test-db.sh.")
check, rpc, get = h.check, h.rpc, h.get
JPEG = (pathlib.Path(__file__).parent / "fixtures/tiny.jpg").read_bytes()

# Accounts -------------------------------------------------------------------------------------------
tag = secrets.token_hex(4)
T, ID = {"signed out": None}, {}
for who in ["host", "member", "debtor", "other", "declined", "pending", "withdrawn", "removed", "stranger"]:
    status, body = h.request("POST", "/auth/v1/signup", body={
        "email": f"matrix-{who}-{tag}@example.com", "password": secrets.token_urlsafe(18), "data": {"full_name": who.title()}})
    assert status == 200, (status, body)
    T[who], ID[who] = body["access_token"], body["user"]["id"]
for who in ["host", "member"]:
    assert rpc("set_payid", {"p_value": f"{who}-{tag}@wya.test"}, T[who])[0] in (200, 204)

NOT_GUESTS = ["pending", "withdrawn", "removed", "stranger", "signed out"]


def ok(result):
    status, body = result
    assert status in (200, 201, 204), (status, body)
    return body


def forbidden(name, result, code="42501"):
    """The database said no for this reason (signed out: no right to call at all)."""
    status, body = result
    check(name, status >= 400 and isinstance(body, dict) and body.get("code") == code, result)


def nothing(name, who, result):
    """Signed in: an empty answer. Signed out: no right to ask."""
    if T[who] is None:
        forbidden(name, result)
    else:
        check(name, result[0] == 200 and result[1] in ([], None), result)


def storage(method, path, token, data=None):
    req = urllib.request.Request(f"{h.url}/storage/v1/object/{path}", data, method=method, headers={
        "apikey": h.key, "Authorization": f"Bearer {token or h.key}", "Content-Type": "image/jpeg"})
    try:
        with urllib.request.urlopen(req) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode(errors="replace")


def put(name, bucket, path, who, allowed):
    status, body = storage("POST", f"{bucket}/{path}", T[who], JPEG)
    check(name, status == 200 if allowed else status >= 400 and "row-level security" in body, (status, body))


def sign(bucket, path, who):
    return h.request("POST", f"/storage/v1/object/sign/{bucket}/{path}", T[who], {"expiresIn": 60})


def hidden_file(name, bucket, path, who):
    status, body = sign(bucket, path, who)
    check(f"{name}: no signed link", status >= 400 and h.mentions(body, "not found"), (status, body))
    status, body = storage("GET", f"authenticated/{bucket}/{path}", T[who])
    check(f"{name}: no direct download", status >= 400, status)
    status, body = h.request("POST", f"/storage/v1/object/list/{bucket}", T[who], {"prefix": path.rsplit("/", 1)[0]})
    check(f"{name}: folder lists nothing", status >= 400 or body == [], (status, body))


# The event: open (time TBD) first, so there are candidate times to mark ------------------------------
ev = ok(h.insert("events", {"host_id": ID["host"], "title": "Matrix event", "date": h.iso(72), "address": "1 Secret St",
                            "contact_numbers": ["0400 000 000"], "cover_image": "https://example.test/cover.jpg"}, T["host"]))[0]["id"]
code = ok(rpc("get_invite_code", {"p_event_id": ev}, T["host"]))
for who in ["member", "debtor", "other", "declined", "removed"]:
    ok(rpc("accept_invite", {"p_code": code}, T[who]))


def gets_number(name, who):
    status, rows = rpc("get_event_contacts", {"p_event_ids": [ev]}, T[who])
    check(name, status == 200 and [r["contact_numbers"] for r in rows] == [["0400 000 000"]], (status, rows))


gets_number("unanswered: gets the contact number", "other")


def answer(who, status):
    return h.patch("rsvps", f"event_id=eq.{ev}&user_id=eq.{ID[who]}",
                   {"status": status, "additional_details": f"note from {who}"}, T[who], select="status")


for who in ["member", "debtor", "other"]:
    ok(answer(who, "yes"))
ok(answer("declined", "no"))
forbidden("a guest can't remove anyone (member)", rpc("remove_guest", {"p_event_id": ev, "p_user_id": ID["removed"]}, T["member"]))
check("the host can remove a guest", ok(rpc("remove_guest", {"p_event_id": ev, "p_user_id": ID["removed"]}, T["host"])) is True)
limits = {"p_event_id": ev, "p_expires_at": None, "p_max_uses": None, "p_requires_approval": True}
ok(rpc("set_invite_limits", limits, T["host"]))
ok(rpc("accept_invite", {"p_code": code}, T["pending"]))

print("Mark candidate times")
ok(h.patch("events", f"id=eq.{ev}", {"kind": "open"}, T["host"]))
slots = ok(rpc("add_slots", {"p_event_id": ev, "p_slots": [{"starts_at": h.iso(72)}, {"starts_at": h.iso(96)}]}, T["host"]))
vote = {"p_event_id": ev, "p_answers": {slots[0]: "yes"}}
for who in ["host", "member", "declined"]:
    status, body = rpc("set_availability", vote, T[who])
    check(f"{who}: can mark a time", status in (200, 204), (status, body))
for who in NOT_GUESTS:
    forbidden(f"{who}: can't mark a time", rpc("set_availability", vote, T[who]))
    nothing(f"{who}: can't see the time votes", who, rpc("get_slot_summary", {"p_event_id": ev}, T[who]))
ok(rpc("lock_event", {"p_event_id": ev, "p_slot_id": slots[0]}, T["host"]))

# Withdrawn: asked to be let in through the event's money link, then took it back
cid = ok(rpc("create_collection", {"p_event_id": ev, "p_title": "Matrix deposit", "p_per_person_cents": 2000,
                                   "p_min_people": 1, "p_deadline": h.iso(48)}, T["host"]))
link = ok(rpc("get_collection", {"p_id": cid}, T["host"]))["link_code"]
check("withdrawn: the request was made", ok(rpc("request_to_join", {"p_code": link}, T["withdrawn"]))["state"] == "requested")
ok(rpc("withdraw_request", {"p_collection_id": cid}, T["withdrawn"]))
forbidden("withdrawn: still can't mark a time after taking a request back", rpc("set_availability", vote, T["withdrawn"]))

print("Link previews and Can't go: every role")
for who in ["signed out", "pending", "member", "declined", "withdrawn", "removed", "host"]:
    row = (rpc("get_invite_preview_v3", {"p_code": code}, T[who])[1] or [{}])[0]
    check(f"{who}: sees the invite preview", row.get("title") == "Matrix event" and "address" not in row, row)
    check(f"{who}: sees the live deposit's amount and date", row.get("collect_cents") == 2000 and row.get("collect_deadline"), row)
    seen = ok(rpc("get_collection_preview", {"p_code": link}, T[who]))
    check(f"{who}: sees the event photo on the money link", seen.get("event_image") == "https://example.test/cover.jpg", seen)
for who in ["signed out", "withdrawn"]:
    status, body = rpc("decline_invite", {"p_code": code}, T[who])
    check(f"{who}: can say Can't go through the link", status in (200, 204), (status, body))
status, body = rpc("decline_invite", {"p_code": code}, T["removed"])
check("removed: signed in, can't say Can't go through the link",
      status == 400 and body.get("code") == "P0001" and body.get("hint") == "already_member", (status, body))
print("Event details, address, who's going, notes, phones")
for who in ["host", "member", "declined"]:
    check(f"{who}: sees the event", len(ok(get("events", T[who], f"id=eq.{ev}&select=id,title"))) == 1)
    going = ok(rpc("get_guest_list", {"p_event_id": ev}, T[who]))
    check(f"{who}: sees who's going", ID["member"] in [r["user_id"] for r in going], going)
    notes = {r["additional_details"] for r in going if r["additional_details"]}
    mine = ok(get("rsvps", T[who], f"event_id=eq.{ev}&select=user_id,additional_details"))
    if who == "host":
        check("host: sees every note", {"note from member", "note from declined"} <= notes, notes)
    else:
        check(f"{who}: sees no one's note in the guest list", not notes and all(r["reliability"] is None for r in going), going)
        check(f"{who}: reads only their own RSVP row", [r["user_id"] for r in mine] == [ID[who]], mine)
for who in NOT_GUESTS:
    nothing(f"{who}: no event details", who, get("events", T[who], f"id=eq.{ev}&select=id,title"))
    nothing(f"{who}: no guest list", who, rpc("get_guest_list", {"p_event_id": ev}, T[who]))
    if T[who]:
        rows = ok(get("rsvps", T[who], f"event_id=eq.{ev}&select=user_id"))
        check(f"{who}: reads no one else's RSVP row", all(r["user_id"] == ID[who] for r in rows), rows)
        nothing(f"{who}: no reliability record of a guest", who, rpc("get_reliability", {"p_user_id": ID["member"]}, T[who]))
for who in ["host", "member"]:
    rows = ok(rpc("get_event_addresses", {"p_event_ids": [ev]}, T[who]))
    check(f"{who}: gets the address", [r["address"] for r in rows] == ["1 Secret St"], rows)
for who in ["declined"] + NOT_GUESTS:
    nothing(f"{who}: no address", who, rpc("get_event_addresses", {"p_event_ids": [ev]}, T[who]))
for who in ["host", "member"]:
    gets_number(f"{who}: gets the contact number", who)
for who in ["declined"] + NOT_GUESTS:
    nothing(f"{who}: no contact number", who, rpc("get_event_contacts", {"p_event_ids": [ev]}, T[who]))
for who in T:
    forbidden(f"{who}: can't select contact numbers", get("events", T[who], f"id=eq.{ev}&select=contact_numbers"))
for who in T:
    forbidden(f"{who}: can't select phone numbers", get("profiles", T[who], "select=phone"))
check("host: can read the same profiles without phone", ok(get("profiles", T["host"], f"id=eq.{ID['member']}&select=id")))

print("Chat")
message = lambda who: h.insert("chat_messages", {"event_id": ev, "user_id": ID.get(who, ID["host"]), "content": "hi"}, T[who])
for who in ["host", "member"]:
    status, body = message(who)
    check(f"{who}: can write in the chat", status == 201, (status, body))
    check(f"{who}: can read the chat", ok(get("chat_messages", T[who], f"event_id=eq.{ev}&select=id")))
ok(answer("other", "maybe"))
status, body = message("other")
check("maybe: can write in the chat", status == 201, (status, body))
check("maybe: can read the chat", ok(get("chat_messages", T["other"], f"event_id=eq.{ev}&select=id")))
gets_number("maybe: gets the contact number", "other")
ok(answer("other", "yes"))
for who in ["declined"] + NOT_GUESTS:
    nothing(f"{who}: reads no chat", who, get("chat_messages", T[who], f"event_id=eq.{ev}&select=id"))
    forbidden(f"{who}: can't write in the chat", message(who))

print("Photos (album)")
pid = str(uuid.uuid4())
photo = f"{ev}/{ID['member']}/{pid}.jpg"
for path in [photo, photo.replace(".jpg", "_thumb.jpg")]:
    put(f"member: can upload {'a thumbnail' if 'thumb' in path else 'a photo'}", "album", path, "member", True)
ok(rpc("add_photo", {"p_event_id": ev, "p_photo_id": pid, "p_width": 8, "p_height": 8}, T["member"]))
for who in ["host", "member"]:
    check(f"{who}: sees the album", len(ok(rpc("get_album", {"p_event_id": ev}, T[who]))["photos"]) == 1)
    check(f"{who}: can sign a photo link", sign("album", photo, who)[0] == 200)
for who in ["declined"] + NOT_GUESTS:
    forbidden(f"{who}: can't open the album", rpc("get_album", {"p_event_id": ev}, T[who]))
    nothing(f"{who}: no photo rows", who, get("photos", T[who], f"event_id=eq.{ev}&select=id"))
    hidden_file(f"{who}: album file", "album", photo, who)
    mine = f"{ev}/{ID.get(who, ID['host'])}/{uuid.uuid4()}.jpg"
    put(f"{who}: can't upload to the album", "album", mine, who, False)
    forbidden(f"{who}: can't register a photo", rpc("add_photo", {"p_event_id": ev, "p_photo_id": pid, "p_width": 8, "p_height": 8}, T[who]))
    forbidden(f"{who}: can't delete a photo", rpc("delete_photo", {"p_photo_id": pid}, T[who]))

print("Invite link")
for who in ["host", "member"]:
    check(f"{who}: gets the invite link", ok(rpc("get_invite_code", {"p_event_id": ev}, T[who])) == code)
for who in ["declined"] + NOT_GUESTS:
    nothing(f"{who}: no invite link", who, rpc("get_invite_code", {"p_event_id": ev}, T[who]))
    forbidden(f"{who}: can't make a one-person link", rpc("create_personal_invite", {"p_event_id": ev}, T[who]))
    nothing(f"{who}: can't read invite codes", who, get("event_invites", T[who], f"event_id=eq.{ev}&select=code"))
ok(h.patch("events", f"id=eq.{ev}", {"allow_guest_invites": False}, T["host"]))
check("member: no invite link once the host turns it off", ok(rpc("get_invite_code", {"p_event_id": ev}, T["member"])) is None)

print("Edit, delete, remove people")
edit = lambda title: {"p_event_id": ev, "p_event": {"title": title}, "p_link": {"requires_approval": True}}
for who in ["member", "declined"] + NOT_GUESTS:
    status, body = h.patch("events", f"id=eq.{ev}", {"title": "Hacked"}, T[who])
    check(f"{who}: can't edit the event", (status == 200 and body == []) if T[who] else (status == 401 and body.get("code") == "42501"), (status, body))
    forbidden(f"{who}: update_event is refused", rpc("update_event", edit("Hacked"), T[who]))
    forbidden(f"{who}: delete_event is refused", rpc("delete_event", {"p_event_id": ev}, T[who]))
    for fn, args in [("remove_guest", {}), ("approve_join", {}), ("decline_join", {})]:
        forbidden(f"{who}: {fn} is refused", rpc(fn, {"p_event_id": ev, "p_user_id": ID["pending"], **args}, T[who]))
    forbidden(f"{who}: set_invite_limits is refused", rpc("set_invite_limits", limits, T[who]))
check("the event is unchanged after all that", ok(get("events", T["host"], f"id=eq.{ev}&select=title")) == [{"title": "Matrix event"}])
status, body = rpc("update_event", edit("Renamed"), T["host"])
check("host: can edit the event", status in (200, 204), (status, body))

print("Receipt photo and lines (member paid; debtor and other are on the bill)")
receipt = f"{ev}/{ID['member']}/{uuid.uuid4()}.jpg"
put("member: can upload a receipt photo", "receipts", receipt, "member", True)
rid = ok(rpc("create_receipt", {"p_event_id": ev, "p_image_path": receipt}, T["member"]))
ok(rpc("save_receipt_draft", {"p_receipt_id": rid, "p_items": [{"name": "Dinner", "amount_cents": 3000}],
                              "p_total_cents": 3000, "p_source": "manual"}, T["member"]))
lines = lambda who: get("receipt_items", T[who], f"receipt_id=eq.{rid}&select=id")
for who in ["debtor", "other", "host"]:
    nothing(f"{who}: no lines of a draft bill", who, lines(who))
ok(rpc("send_receipt", {"p_receipt_id": rid}, T["member"]))
for who in ["member", "debtor", "other", "host"]:
    check(f"{who}: sees the sent bill's lines", len(ok(lines(who))) == 1)
    check(f"{who}: can open the sent bill's photo", sign("receipts", receipt, who)[0] == 200)
for who in NOT_GUESTS:
    nothing(f"{who}: no receipt lines", who, lines(who))
    nothing(f"{who}: no receipt", who, get("receipts", T[who], f"id=eq.{rid}&select=id"))
    nothing(f"{who}: get_receipt gives nothing", who, rpc("get_receipt", {"p_receipt_id": rid}, T[who]))
    hidden_file(f"{who}: receipt photo", "receipts", receipt, who)

print("Debts (member is paid; debtor and other owe; the host is not on it)")
sid = ok(rpc("create_split", {"p_event_id": ev, "p_description": "Dinner", "p_total_cents": 3000,
                              "p_shares": {ID["member"]: 1000, ID["debtor"]: 1000, ID["other"]: 1000}}, T["member"]))
owed = lambda who: ok(get("obligations", T["member"], f"split_id=eq.{sid}&guest_id=eq.{ID[who]}&select=id"))[0]["id"]
debt, second = owed("debtor"), owed("other")
row = lambda who: get("obligations", T[who], f"id=eq.{debt}&select=id,status")
history = lambda who: get("obligation_events", T[who], f"obligation_id=eq.{debt}&select=event")
OUTSIDE = ["other", "host", "stranger", "removed", "signed out"]
for who in ["debtor", "member"]:
    check(f"{who}: sees the debt", len(ok(row(who))) == 1)
for who in OUTSIDE:
    nothing(f"{who}: can't see someone's debt", who, row(who))
    forbidden(f"{who}: gets no PayID for it", rpc("get_payment_instructions", {"p_obligation_id": debt}, T[who]))
    forbidden(f"{who}: can't report it paid", rpc("claim_paid", {"p_obligation_id": debt}, T[who]))
    nothing(f"{who}: can't read the recipient's saved PayID", who, get("payment_methods", T[who], f"user_id=eq.{ID['member']}&select=value"))
check("member: the recipient reads their own saved PayID",
      ok(get("payment_methods", T["member"], "select=value")) == [{"value": f"member-{tag}@wya.test"}])
forbidden("member: the recipient can't report it paid", rpc("claim_paid", {"p_obligation_id": debt}, T["member"]))
shares = ok(rpc("get_split", {"p_split_id": sid}, T["other"]))
theirs = next(r for r in shares if r["user_id"] == ID["debtor"])
check("other: sees only the share's status, not the debt's id", theirs["status"] == "owed" and theirs["obligation_id"] is None, theirs)
for who in ["host", "stranger", "signed out"]:
    nothing(f"{who}: gets nothing from get_split", who, rpc("get_split", {"p_split_id": sid}, T[who]))
status, body = rpc("get_payment_instructions", {"p_obligation_id": debt}, T["debtor"])
check("debtor: gets the PayID while they owe", status == 200 and body and body[0]["payid"] == f"member-{tag}@wya.test", (status, body))
ok(rpc("claim_paid", {"p_obligation_id": debt}, T["debtor"]))
check("debtor: no PayID once they've reported it paid", ok(rpc("get_payment_instructions", {"p_obligation_id": debt}, T["debtor"])) == [])
for who in ["debtor"] + OUTSIDE:
    for fn in ["confirm_received", "dispute_payment"]:
        forbidden(f"{who}: {fn} is refused", rpc(fn, {"p_obligation_id": debt}, T[who]))
    forbidden(f"{who}: waive_obligation is refused", rpc("waive_obligation", {"p_obligation_id": second}, T[who]))
for who in ["debtor", "member"]:
    check(f"{who}: sees the payment history", [r["event"] for r in ok(history(who))] == ["reported"], history(who))
for who in OUTSIDE:
    nothing(f"{who}: sees no payment history", who, history(who))
for name, fn, args in [("say Not received", "dispute_payment", debt), ("let someone off", "waive_obligation", second)]:
    status, body = rpc(fn, {"p_obligation_id": args}, T["member"])
    check(f"member: the recipient can {name}", status in (200, 204), (status, body))
ok(rpc("claim_paid", {"p_obligation_id": debt}, T["debtor"]))
status, body = rpc("confirm_received", {"p_obligation_id": debt}, T["member"])
check("member: the recipient can confirm", status in (200, 204), (status, body))

print("Public buckets: only your own folder (files are public by URL)")
for bucket, path in [("avatars", f"{ID['host']}/{tag}.jpg"), ("event-images", f"covers/{ID['host']}/{tag}.jpg"),
                     ("event-images", f"venues/{ID['host']}/{tag}.jpg"), ("event-images", f"chat/{ID['host']}/{tag}.jpg")]:
    label = f"{bucket}/{path.split('/')[0] if bucket == 'event-images' else 'own'}"
    put(f"host: can upload to {label}", bucket, path, "host", True)
    for who in ["member", "declined", "removed", "stranger", "signed out"]:
        put(f"{who}: can't upload into the host's {label}", bucket, f"{path[:-4]}-{uuid.uuid4().hex[:6]}.jpg", who, False)
        status, body = storage("PUT", f"{bucket}/{path}", T[who], JPEG)
        check(f"{who}: can't overwrite the host's {label}", status >= 400, (status, body))
        h.request("DELETE", f"/storage/v1/object/{bucket}", T[who], {"prefixes": [path]})
        status, body = h.request("POST", f"/storage/v1/object/list/{bucket}", T[who], {"prefix": path.rsplit("/", 1)[0]})
        check(f"{who}: can't list the host's {label}", status >= 400 or body == [], (status, body))
    check(f"host: the {label} file survived their deletes", storage("GET", f"public/{bucket}/{path}", None)[0] == 200)
    status, body = h.request("DELETE", f"/storage/v1/object/{bucket}", T["host"], {"prefixes": [path]})
    check(f"host: can delete their own {label} file", status == 200 and len(body) == 1, (status, body))

status, body = rpc("delete_event", {"p_event_id": ev}, T["host"])
check("host: can't delete an event with money on it", status >= 400 and h.mentions(body, "has_money"), (status, body))
spare = ok(h.insert("events", {"host_id": ID["host"], "title": "Matrix spare", "date": h.iso(72), "address": "x"}, T["host"]))[0]["id"]
status, body = rpc("delete_event", {"p_event_id": spare}, T["host"])
check("host: can delete an event with no money", status == 200, (status, body))

failed = [name for _, status, name, _ in h.results if status == hz.FAIL]
print(f"\n{len(h.results) - len(failed)} passed, {len(failed)} failed")
sys.exit(1 if failed else 0)
