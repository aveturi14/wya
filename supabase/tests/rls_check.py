"""Access-control checks against the dev Supabase project.

Logs in as the seed accounts (see supabase/seed.sql) and as a logged-out
visitor, and checks what each can read and write. Safe to re-run: anything
it changes is restored.

    python3 -I supabase/tests/rls_check.py

Reads the project URL and publishable key from .env.local if present, else
.env (WYA_SUPABASE_URL / WYA_SUPABASE_ANON_KEY override). Refuses to run against
anything but wya-dev or a local stack: it signs in as the seed accounts and
edits seed data.
"""

import concurrent.futures
import datetime
import json
import pathlib
import re
import os
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid

ROOT = pathlib.Path(__file__).resolve().parents[2]
SEED_EVENT = "33333333-3333-3333-3333-333333333333"
GUEST_ID = "22222222-2222-2222-2222-222222222222"
STRANGER_ID = "55555555-5555-5555-5555-555555555555"
HOST_ID = "11111111-1111-1111-1111-111111111111"
JOINER_ID = "66666666-6666-6666-6666-666666666666"


DEV_PROJECT_REF = "gvfcjxldokhodgnmmqar"
# Activity items from this run are cleared at the end (a little slack for clock drift)
RUN_STARTED = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(seconds=5)).isoformat()


def load_env():
    env = {}
    env_file = ROOT / ".env.local" if (ROOT / ".env.local").exists() else ROOT / ".env"
    for line in env_file.read_text().splitlines():
        if "=" in line and not line.startswith("#"):
            k, v = line.split("=", 1)
            env[k.strip()] = v.strip()
    return (os.environ.get("WYA_SUPABASE_URL") or env["EXPO_PUBLIC_SUPABASE_URL"],
            os.environ.get("WYA_SUPABASE_ANON_KEY") or env["EXPO_PUBLIC_SUPABASE_ANON_KEY"])


URL, KEY = load_env()
if urllib.parse.urlparse(URL).hostname not in (f"{DEV_PROJECT_REF}.supabase.co", "127.0.0.1", "localhost"):
    sys.exit(f"Refusing to run: {URL} is not wya-dev or a local stack")
PASSWORD = os.environ.get("WYA_TEST_PASSWORD") or sys.exit("Set WYA_TEST_PASSWORD (the shared @wya.test password, see .env.example) and re-run.")


def request(method, path, token=None, body=None, headers=None):
    req = urllib.request.Request(URL + path, method=method)
    req.add_header("apikey", KEY)
    req.add_header("Authorization", f"Bearer {token or KEY}")
    req.add_header("Content-Type", "application/json")
    for k, v in (headers or {}).items():
        req.add_header(k, v)
    data = json.dumps(body).encode() if body is not None else None
    try:
        with urllib.request.urlopen(req, data) as resp:
            raw = resp.read()
            return resp.status, json.loads(raw) if raw else None
    except urllib.error.HTTPError as e:
        raw = e.read()
        try:
            return e.code, json.loads(raw)
        except ValueError:
            return e.code, raw.decode()


def login(email):
    status, body = request("POST", "/auth/v1/token?grant_type=password", body={"email": email, "password": PASSWORD})
    if status != 200:
        sys.exit(f"Login failed for {email}: {body}")
    return body["access_token"]


def get(table, token=None, query="select=*"):
    return request("GET", f"/rest/v1/{table}?{query}", token)


def rpc(fn, args, token=None):
    return request("POST", f"/rest/v1/rpc/{fn}", token, args)


def patch(table, query, body, token):
    # events.address isn't selectable (address gating), so return the changed columns instead of `*`
    if table == "events" and "select=" not in query:
        query += "&select=" + ",".join(["id"] + [k for k in body if k != "address"])
    return request("PATCH", f"/rest/v1/{table}?{query}", token, body, {"Prefer": "return=representation"})


failures = []


def check(name, ok, detail=""):
    print(("  ✅ " if ok else "  ❌ ") + name + ("" if ok else f"  →  {detail}"))
    if not ok:
        failures.append(name)


def denied(status):
    return status >= 400


# ---------------------------------------------------------------------------
print("Logged-out visitor")
for table in ["events", "profiles", "rsvps", "event_invites", "chat_messages"]:
    status, rows = get(table)
    check(f"can't read {table}", status >= 400 or rows == [], (status, rows))
status, rows = rpc("get_invite_preview", {"p_code": "seedinvite"})
check("invite preview shows the event title", status == 200 and rows and rows[0]["title"] == "Seed Dinner Party", (status, rows))
check("invite preview hides the address", status == 200 and rows and "address" not in rows[0], rows)
# Posters (9.3): a logged-out invite draws the poster and explains the pledge, but never names guests
check("invite preview has the poster and pledge fields", status == 200 and rows and {"poster_line", "stickers", "venue_name", "going_count", "maybe_count", "deposit_mode", "deposit_cents", "cutoff_hours"} <= set(rows[0]), rows)
check("invite preview counts guests without naming them", status == 200 and rows and isinstance(rows[0]["going_count"], int) and not any(k in rows[0] for k in ("guests", "guest_names", "faces")), rows)
check("invite preview uses the new looks", status == 200 and rows and rows[0]["theme"] in ("sunset", "violet", "ocean", "lime", "peach", "tomato", "midnight"), rows)
status, rows = rpc("get_invite_preview", {"p_code": "not-a-code"})
check("invalid invite code previews nothing", status == 200 and rows == [], (status, rows))
status, body = rpc("accept_invite", {"p_code": "seedinvite"})
check("can't accept an invite", denied(status), (status, body))
status, body = rpc("get_invite_code", {"p_event_id": SEED_EVENT})
check("can't get an invite code", denied(status), (status, body))
for helper in ["is_event_host", "is_event_guest", "can_chat"]:
    status, body = rpc(helper, {"p_event_id": SEED_EVENT})
    check(f"can't call helper {helper} over the API", denied(status), (status, body))
status, body = request("POST", "/storage/v1/object/list/avatars", body={"prefix": ""})
check("can't list avatar files", denied(status) or body == [], (status, body))
# No rights at all, not just no rows (#88); get_access_gaps also catches new tables left open
status, body = get("events", query="select=id")
check("is refused by the table itself", status in (401, 403), (status, body))
status, body = rpc("get_collection_preview", {"p_code": "not-a-code"})
check("collection preview still answers", status == 200, (status, body))
status, body = rpc("get_access_gaps", {})
check("can't ask what's exposed", denied(status), (status, body))
status, gaps = rpc("get_access_gaps", {}, login("stranger@wya.test"))
check("every table has row-level security and nothing else is open signed out", status == 200 and gaps == [], (status, gaps))
# #200: the same for how security definer functions are written. Needs psql, so local stack only
if urllib.parse.urlparse(os.environ.get("SUPABASE_DB_URL", "")).hostname in ("127.0.0.1", "localhost"):
    loose = subprocess.check_output(["psql", os.environ["SUPABASE_DB_URL"], "-XAtq", "-v", "ON_ERROR_STOP=1", "-c", """
        select n.nspname || '.' || p.proname || f.problem
        from pg_catalog.pg_proc p
        join pg_catalog.pg_namespace n on n.oid = p.pronamespace
        cross join lateral (values
          (': search_path is not empty', not coalesce('search_path=""' = any(p.proconfig), false)),
          (': signed-out visitors can run it', has_schema_privilege('anon', n.oid, 'usage')
             and has_function_privilege('anon', p.oid, 'execute')
             and p.proname not in ('get_invite_preview', 'get_invite_preview_v2', 'get_invite_preview_v3',
                                   'get_collection_preview', 'decline_invite'))
        ) f(problem, bad)
        where p.prosecdef and n.nspname in ('public', 'private') and f.bad
        order by 1"""], text=True).split("\n")
    loose = [line for line in loose if line]
    check("every security definer function has an empty search_path and is closed to signed-out visitors", loose == [], loose)

# ---------------------------------------------------------------------------
print("Stranger (logged in, never invited)")
stranger = login("stranger@wya.test")
status, rows = get("events", stranger, "select=id,host_id")
own_events = [r["id"] for r in rows] if status == 200 else []
check("sees no one else's events", status == 200 and all(r["host_id"] == STRANGER_ID for r in rows), rows)
status, rows = get("events", stranger, f"id=eq.{SEED_EVENT}&select=id")
check("can't open the seed event by id", status == 200 and rows == [], rows)
status, rows = get("profiles", stranger, "select=id")
check("sees only their own profile", status == 200 and [r["id"] for r in rows] == [STRANGER_ID], rows)
status, rows = get("event_invites", stranger, "select=event_id")
check("sees no one else's invite codes", status == 200 and all(r["event_id"] in own_events for r in rows), rows)
status, body = rpc("get_invite_code", {"p_event_id": SEED_EVENT}, stranger)
check("gets no invite code for the seed event", status == 200 and body is None, (status, body))
status, body = request("POST", "/rest/v1/rsvps", stranger, {"event_id": SEED_EVENT, "user_id": STRANGER_ID, "status": "yes"})
check("can't insert an RSVP directly", denied(status), (status, body))
status, rows = get("chat_messages", stranger)
check("sees no chat messages", status == 200 and rows == [], rows)
status, body = request("POST", "/rest/v1/chat_messages", stranger, {"event_id": SEED_EVENT, "user_id": STRANGER_ID, "content": "hi"})
check("can't post in the seed event's chat", denied(status), (status, body))

# ---------------------------------------------------------------------------
print("Guest (RSVP'd Going to the seed event)")
guest = login("guest@wya.test")
status, rows = get("events", guest, "select=id")
ids = [r["id"] for r in rows] if status == 200 else []
check("sees the seed event", SEED_EVENT in ids, rows)
status, rows = get("rsvps", guest, "select=user_id")
check("sees only their own RSVPs", status == 200 and rows and all(r["user_id"] == GUEST_ID for r in rows), rows)
status, rows = get("profiles", guest, "select=id")
pids = [r["id"] for r in rows] if status == 200 else []
check("sees the host's profile", HOST_ID in pids, rows)
check("doesn't see the stranger's profile", STRANGER_ID not in pids, rows)
status, rows = get("event_invites", guest)
check("can't read invite codes directly", status == 200 and rows == [], rows)
status, body = rpc("get_invite_code", {"p_event_id": SEED_EVENT}, guest)
check("gets the invite code while re-sharing is allowed", status == 200 and body == "seedinvite", (status, body))
status, body = patch("rsvps", f"event_id=eq.{SEED_EVENT}&user_id=eq.{GUEST_ID}", {"event_id": "00000000-0000-0000-0000-000000000000"}, guest)
check("can't move their RSVP to another event", denied(status), (status, body))
status, body = patch("rsvps", f"event_id=eq.{SEED_EVENT}&user_id=eq.{GUEST_ID}", {"status": "invited"}, guest)
check("can't set their status back to 'invited'", denied(status), (status, body))
status, body = patch("rsvps", f"event_id=eq.{SEED_EVENT}&user_id=eq.{GUEST_ID}", {"status": "maybe"}, guest)
check("can change their answer", status == 200 and body and body[0]["status"] == "maybe", (status, body))
patch("rsvps", f"event_id=eq.{SEED_EVENT}&user_id=eq.{GUEST_ID}", {"status": "no"}, guest)
status, body = rpc("get_invite_code", {"p_event_id": SEED_EVENT}, guest)
check("declined: no invite code", status == 200 and body is None, (status, body))
status, body = rpc("create_personal_invite", {"p_event_id": SEED_EVENT}, guest)
check("declined: no one-person invite", denied(status), (status, body))
status, body = rpc("get_event_addresses", {"p_event_ids": [SEED_EVENT]}, guest)
check("declined: no address", status == 200 and body == [], (status, body))
status, body = rpc("get_guest_list", {"p_event_id": SEED_EVENT}, guest)
check("declined: still sees who's going", status == 200 and isinstance(body, list), (status, body))
status, body = get("profiles", guest, "select=phone")
check("can't read anyone's phone number", denied(status), (status, body))
patch("rsvps", f"event_id=eq.{SEED_EVENT}&user_id=eq.{GUEST_ID}", {"status": "yes"}, guest)
status, body = patch("events", f"id=eq.{SEED_EVENT}", {"title": "Hacked"}, guest)
check("can't edit the host's event", status == 200 and body == [] or denied(status), (status, body))
status, rows = get("chat_messages", guest, f"event_id=eq.{SEED_EVENT}")
check("can read the event chat", status == 200 and len(rows) > 0, (status, rows))

# ---------------------------------------------------------------------------
print("Host")
host = login("host@wya.test")

note_event = str(uuid.uuid4())
note_args = {"p_event_id": note_event, "p_link": {"requires_approval": False}}
try:
    status, body = rpc("create_event", {"p_event": {
        "id": note_event, "title": "Public note test", "date": "2099-03-01T10:00:00Z",
        "address": "Private address", "description": "Private description", "notes": "Guest notes",
        "invite_note": "\tBring a plate. \n",
    }}, host)
    check("the host creates an event with a public invite note", status == 200 and body == note_event, (status, body))
    status, code = rpc("get_invite_code", {"p_event_id": note_event}, host)
    check("the host can copy its invite link", status == 200 and isinstance(code, str), (status, code))
    status, legacy = rpc("get_invite_preview", {"p_code": code})
    status_v2, preview = rpc("get_invite_preview_v2", {"p_code": code})
    check("existing invite codes still work in both previews", status == status_v2 == 200 and legacy and preview
          and preview[0] == {**legacy[0], "invite_note": "Bring a plate."}, (status, status_v2, legacy, preview))
    check("the new preview keeps private fields and guest names out", preview and
          not {"address", "description", "notes", "guest_names", "guests", "faces"} & preview[0].keys(), preview)
    status, rows = get("events", query=f"id=eq.{note_event}&select=invite_note")
    check("logged-out visitors can't read the note directly from events", denied(status), (status, rows))
    status, body = rpc("update_event", {**note_args, "p_event": {"invite_note": "Tampered"}}, guest)
    check("only the host can edit the public note", denied(status), (status, body))
    status, body = rpc("update_event", {**note_args, "p_event": {"invite_note": "Use the side gate."}}, host)
    check("the host can edit the public note", status in (200, 204), (status, body))
    status, preview = rpc("get_invite_preview_v2", {"p_code": code})
    check("the invite shows the edited note", status == 200 and preview and preview[0]["invite_note"] == "Use the side gate.", preview)
    status, body = rpc("update_event", {**note_args, "p_event": {"invite_note": None}}, host)
    check("the host can clear the public note", status in (200, 204), (status, body))
    status, preview = rpc("get_invite_preview_v2", {"p_code": code})
    check("clearing the note never falls back to a private field", status == 200 and preview and preview[0]["invite_note"] is None, preview)
    status, rows = rpc("get_invite_preview_v2", {"p_code": "not-a-code"})
    check("an invalid invite code reveals no note", status == 200 and rows == [], (status, rows))
finally:
    rpc("delete_event", {"p_event_id": note_event}, host)
status, rows = get("rsvps", host, f"event_id=eq.{SEED_EVENT}&select=user_id")
check("sees guests' RSVPs for their event", status == 200 and GUEST_ID in [r["user_id"] for r in rows], rows)
status, rows = get("event_invites", host, f"event_id=eq.{SEED_EVENT}")
check("can read their invite code", status == 200 and rows and rows[0]["code"] == "seedinvite", rows)
status, body = patch("events", f"id=eq.{SEED_EVENT}", {"allow_guest_invites": False}, host)
check("can turn off guest re-sharing", status == 200 and body and body[0]["allow_guest_invites"] is False, (status, body))
status, body = rpc("get_invite_code", {"p_event_id": SEED_EVENT}, guest)
check("guest gets no code once re-sharing is off", status == 200 and body is None, (status, body))
status, body = rpc("get_invite_code", {"p_event_id": SEED_EVENT}, host)
check("host still gets the code", status == 200 and body == "seedinvite", (status, body))
patch("events", f"id=eq.{SEED_EVENT}", {"allow_guest_invites": True}, host)

# ---------------------------------------------------------------------------
print("Joiner (accepts the seed invite)")
joiner = login("joiner@wya.test")
status, body = rpc("accept_invite", {"p_code": "seedinvite"}, joiner)
check("accepting the invite returns the event id", status == 200 and body == SEED_EVENT, (status, body))
status, body = rpc("accept_invite", {"p_code": "not-a-code"}, joiner)
check("an invalid code returns nothing", status == 200 and body is None, (status, body))
status, rows = get("events", joiner, f"id=eq.{SEED_EVENT}&select=id")
check("can now see the event", status == 200 and len(rows) == 1, rows)
status, rows = get("rsvps", joiner, f"event_id=eq.{SEED_EVENT}&select=status")
check("has an RSVP row (invited until they answer)", status == 200 and len(rows) == 1, rows)
if rows and rows[0]["status"] == "invited":
    status, msgs = get("chat_messages", joiner, f"event_id=eq.{SEED_EVENT}")
    check("can't read the chat before answering Going/Maybe", status == 200 and msgs == [], msgs)

# ---------------------------------------------------------------------------
print("Guest list")
status, rows = rpc("get_guest_list", {"p_event_id": SEED_EVENT}, host)
gary = next((r for r in rows if r["user_id"] == GUEST_ID), None) if status == 200 else None
check("host sees guests with their notes", gary is not None and gary["additional_details"] == "Vegetarian, +1", (status, rows))
check("host also sees guests who haven't answered", status == 200 and any(r["status"] == "invited" for r in rows), rows)
check("host sees each guest's track record", gary is not None and set(gary["reliability"] or {}) == {"attended", "counted", "open_debts"}, gary)
status, rows = rpc("get_guest_list", {"p_event_id": SEED_EVENT}, guest)
check("guest sees who's going", status == 200 and any(r["user_id"] == GUEST_ID for r in rows), (status, rows))
check("guest never sees anyone's notes", status == 200 and all(r["additional_details"] is None for r in rows), rows)
check("guest sees only Going/Maybe", status == 200 and all(r["status"] in ("yes", "maybe") for r in rows), rows)
check("guest never sees pledges or track records", status == 200 and all(r["pledge_cents"] is None and r["reliability"] is None for r in rows), rows)
status, rows = rpc("get_guest_list", {"p_event_id": SEED_EVENT}, stranger)
check("stranger gets an empty guest list", status == 200 and rows == [], (status, rows))
status, body = rpc("get_guest_list", {"p_event_id": SEED_EVENT})
check("logged-out visitor can't get the guest list", denied(status), (status, body))

# ---------------------------------------------------------------------------
print("Removing a guest (on a temporary event, deleted at the end)")
status, body = request("POST", "/rest/v1/events?select=id", host,
                       {"host_id": HOST_ID, "title": "RLS temp event", "date": "2030-01-01T19:00:00Z", "address": "Nowhere"},
                       {"Prefer": "return=representation"})
temp_id = body[0]["id"] if status == 201 else None
check("host can create an event", temp_id is not None, (status, body))
if temp_id:
    _, invite = get("event_invites", host, f"event_id=eq.{temp_id}&select=code")
    code = invite[0]["code"]
    rpc("accept_invite", {"p_code": code}, joiner)
    rpc("accept_invite", {"p_code": code}, guest)
    status, rows = get("notifications", host, f"event_id=eq.{temp_id}&type=eq.joined&select=actor_id")
    check("host is notified when a guest joins", status == 200 and JOINER_ID in [r["actor_id"] for r in rows], (status, rows))
    status, body = patch("events", f"id=eq.{temp_id}", {"date": "2030-01-02T19:00:00Z"}, host)
    check("host can change the event's time", status == 200 and len(body) == 1, (status, body))
    status, body = patch("events", f"id=eq.{temp_id}", {"poster_line": "Jess turns", "stickers": ["bring a plus one"], "theme": "midnight"}, host)
    check("host can set the poster's serif line, a sticker and a new look", status == 200 and body and body[0]["stickers"] == ["bring a plus one"], (status, body))
    status, body = patch("events", f"id=eq.{temp_id}", {"stickers": ["one", "two", "three"]}, host)
    check("an event can't have more than two host stickers", denied(status), (status, body))
    status, body = patch("events", f"id=eq.{temp_id}", {"stickers": ["x" * 25]}, host)
    check("a sticker can't be longer than 24 characters", denied(status), (status, body))
    status, body = patch("events", f"id=eq.{temp_id}", {"poster_line": "x" * 41}, host)
    check("the serif line can't be longer than 40 characters", denied(status), (status, body))
    status, body = patch("events", f"id=eq.{temp_id}", {"theme": "bubblegum"}, host)
    check("the old look names are gone", denied(status), (status, body))
    status, rows = get("events", guest, f"id=eq.{temp_id}&select=poster_line,stickers")
    check("a guest can read the poster columns", status == 200 and rows and rows[0]["poster_line"] == "Jess turns", (status, rows))
    status, rows = get("events", stranger, f"id=eq.{temp_id}&select=poster_line,stickers")
    check("a stranger can't read the poster columns", status == 200 and rows == [], (status, rows))
    status, rows = get("notifications", joiner, f"event_id=eq.{temp_id}&type=eq.event_updated&select=data")
    check("guests are notified when the time changes", status == 200 and rows and "time" in rows[0]["data"]["changes"], (status, rows))
    def moves(token):
        return get("notifications", token, f"event_id=eq.{temp_id}&type=eq.event_updated&select=data&order=created_at.desc")[1]
    check("...with the old and the new start", rows and rows[0]["data"]["date"].startswith("2030-01-02T19:00") and rows[0]["data"]["old_date"].startswith("2030-01-01T19:00"), rows)
    check("...and no time zone when the app didn't send one", rows and rows[0]["data"]["time_zone"] is None, rows)
    patch("rsvps", f"event_id=eq.{temp_id}&user_id=eq.{JOINER_ID}", {"status": "no"}, joiner)
    link = {"expires_at": None, "max_uses": None, "requires_approval": False}
    def edit(event):
        return rpc("update_event", {"p_event_id": temp_id, "p_event": event, "p_link": link}, host)
    before = len(moves(joiner))
    status, body = edit({"venue_name": "Elsewhere"})
    check("someone who can't go isn't told about a new place", status in (200, 204) and len(moves(joiner)) == before, (status, body))
    status, body = edit({"end_date": "2030-01-02T23:00:00Z"})
    check("...or a new end", status in (200, 204) and len(moves(joiner)) == before, (status, body))
    check("a new end alone carries no new start", "date" not in moves(guest)[0]["data"], moves(guest)[0])
    status, body = edit({"date": "2030-01-09T08:00:00Z", "venue_name": "Somewhere new", "time_zone": "Australia/Sydney"})
    mine = moves(joiner)
    check("someone who can't go is told the new date, and only that", status in (200, 204) and len(mine) == before + 1 and mine[0]["data"]["changes"] == ["time"], (status, body, mine[:1]))
    check("...and everyone else hears about the place too", moves(guest)[0]["data"]["changes"] == ["time", "place"], moves(guest)[0])
    check("the note keeps the host's time zone", moves(guest)[0]["data"]["time_zone"] == "Australia/Sydney", moves(guest)[0])
    status, body = edit({"date": "2030-01-10T08:00:00Z", "time_zone": "Mars/Base"})
    check("a made-up time zone is ignored, and the date still saves", status in (200, 204) and moves(guest)[0]["data"]["time_zone"] is None, (status, body, moves(guest)[0]))

    # "Still coming?" (#581): an answer remembers the date it was for
    def say(token, user, **body):
        return patch("rsvps", f"event_id=eq.{temp_id}&user_id=eq.{user}", body, token)
    def answered_for(token=guest, user=GUEST_ID):
        return (get("rsvps", token, f"event_id=eq.{temp_id}&user_id=eq.{user}&select=answered_for")[1][0]["answered_for"] or "")[:10]
    say(guest, GUEST_ID, status="yes")
    say(joiner, JOINER_ID, status="no")
    check("an answer for the date as it is remembers nothing", answered_for() == "")
    edit({"date": "2030-02-12T08:00:00Z"})
    check("after a move, a Going answer is still for the old date", answered_for() == "2030-01-10", answered_for())
    check("...someone who can't go isn't asked", answered_for(joiner, JOINER_ID) == "")
    edit({"date": "2030-02-20T08:00:00Z"})
    check("a second move keeps the date they said yes to", answered_for() == "2030-01-10", answered_for())
    check("...which is the old date their note gives", moves(guest)[0]["data"]["old_date"].startswith("2030-01-10"), moves(guest)[0])
    check("...and not the one for someone who can't go", moves(joiner)[0]["data"]["old_date"].startswith("2030-02-12"), moves(joiner)[0])
    check("the host can read who hasn't answered the new date", answered_for(host) == "2030-01-10")
    status, body = say(guest, GUEST_ID, answered_for=None)
    check("nobody can write it themselves", denied(status), (status, body))
    say(guest, GUEST_ID, status="yes", additional_details="Bringing a jacket")
    check("saving a note isn't an answer", answered_for() == "2030-01-10", answered_for())
    def told_host():
        return len(get("notifications", host, f"event_id=eq.{temp_id}&type=eq.rsvp&actor_id=eq.{GUEST_ID}&select=id")[1])
    before = told_host()
    status, body = say(guest, GUEST_ID, status="yes")
    check("saying the same again is", status == 200 and answered_for() == "", (status, body))
    check("...and tells the host nothing new", told_host() == before)
    edit({"date": "2030-02-21T08:00:00Z"})
    say(guest, GUEST_ID, status="maybe", additional_details="Might be late")
    check("so is another answer, with a note or without", answered_for() == "")

    # The host's count, and Remind (#581)
    def reanswered(user):
        return (get("rsvps", host, f"event_id=eq.{temp_id}&user_id=eq.{user}&select=reanswered_for")[1][0]["reanswered_for"] or "")[:10]
    def remind(token, *users):
        return rpc("remind_new_date", {"p_event_id": temp_id, "p_user_ids": list(users)}, token)
    check("an answer to a new date remembers which date", reanswered(GUEST_ID) == "2030-02-21", reanswered(GUEST_ID))
    check("...and someone who was never asked has none", reanswered(JOINER_ID) == "")
    status, body = say(guest, GUEST_ID, reanswered_for=None)
    check("...nobody can write it themselves", denied(status), (status, body))
    sent = len(moves(guest))
    status, body = remind(host, GUEST_ID, JOINER_ID)
    check("nobody left to answer: nobody is reminded", status == 200 and body == 0 and len(moves(guest)) == sent, (status, body))
    edit({"date": "2030-03-03T08:00:00Z"})
    sent, sent_no = len(moves(guest)), len(moves(joiner))
    status, body = remind(guest, GUEST_ID)
    check("a guest can't remind people", denied(status) and len(moves(guest)) == sent, (status, body))
    status, body = remind(None, GUEST_ID)
    check("nor can someone signed out", denied(status), (status, body))
    status, body = remind(host, GUEST_ID, JOINER_ID, STRANGER_ID)
    check("the host reminds only who still has to answer", status == 200 and body == 1 and len(moves(guest)) == sent + 1 and len(moves(joiner)) == sent_no, (status, body))
    note = moves(guest)[0]["data"]
    check("...with both dates again, marked as a reminder", note.get("reminder") is True and note["date"].startswith("2030-03-03") and note["old_date"].startswith("2030-02-21"), note)
    status, body = remind(host, GUEST_ID)
    check("a second reminder within 12 hours is refused, and sends nothing", status >= 400 and "rate_limited" in str(body) and len(moves(guest)) == sent + 1, (status, body))
    status, body = rpc("remove_guest", {"p_event_id": temp_id, "p_user_id": JOINER_ID}, guest)
    check("a guest can't remove anyone", denied(status), (status, body))
    status, body = rpc("remove_guest", {"p_event_id": temp_id, "p_user_id": JOINER_ID}, host)
    check("host can remove a guest", status == 200 and body is True, (status, body))
    status, rows = get("events", joiner, f"id=eq.{temp_id}&select=id")
    check("removed guest loses access to the event", status == 200 and rows == [], rows)
    status, body = rpc("accept_invite", {"p_code": code}, joiner)
    check("removed guest can't rejoin with the invite link", denied(status), (status, body))
    status, body = request("DELETE", f"/rest/v1/events?id=eq.{temp_id}&select=id", guest, headers={"Prefer": "return=representation"})
    check("a guest can't delete the host's event", status == 200 and body == [] or denied(status), (status, body))
    status, body = request("DELETE", f"/rest/v1/events?id=eq.{temp_id}&select=id", host, headers={"Prefer": "return=representation"})
    check("host can delete their event", status == 200 and len(body) == 1, (status, body))
    status, rows = get("notifications", guest, "type=eq.event_cancelled&data->>title=eq.RLS%20temp%20event&select=id,event_id&order=created_at.desc&limit=1")
    check("guests are notified when an event is cancelled", status == 200 and len(rows) == 1 and rows[0]["event_id"] is None, (status, rows))

# ---------------------------------------------------------------------------
# J3 (#317): Can't go needs no account. The one write signed-out visitors may make; it reads nothing back.
print("Can't go without an account (on a temporary event, deleted at the end)")
status, body = request("POST", "/rest/v1/events?select=id", host,
                       {"host_id": HOST_ID, "title": "RLS temp event", "date": "2030-01-01T19:00:00Z", "address": "Nowhere"},
                       {"Prefer": "return=representation"})
decline_event = body[0]["id"] if status == 201 else None
check("host can create an event for the decline checks", decline_event is not None, (status, body))
if decline_event:
    try:
        _, invite = get("event_invites", host, f"event_id=eq.{decline_event}&select=code")
        dcode = invite[0]["code"]
        status, body = rpc("decline_invite", {"p_code": dcode, "p_name": "  Pat  ", "p_note": "Have fun! Next time."})
        check("signed out: can say Can't go with a name and note", status in (200, 204) and body in (None, ""), (status, body))
        status, body = rpc("decline_invite", {"p_code": dcode})
        check("signed out: name and note are optional", status in (200, 204), (status, body))
        status, body = rpc("decline_invite", {"p_code": "not-a-code"})
        check("signed out: a wrong code is refused", denied(status) and body.get("hint") == "invite_invalid", (status, body))
        status, body = rpc("decline_invite", {"p_code": dcode, "p_name": "x" * 61})
        check("signed out: a name over 60 characters is refused", denied(status), (status, body))
        status, body = rpc("decline_invite", {"p_code": dcode, "p_note": "x" * 281})
        check("signed out: a note over 280 characters is refused", denied(status), (status, body))
        status, rows = get("link_declines")
        check("signed out: can't read declines", denied(status), (status, rows))
        status, body = request("POST", "/rest/v1/link_declines", None, {"event_id": decline_event, "code": dcode})
        check("signed out: can't write a decline directly", denied(status), (status, body))
        status, body = request("POST", "/rest/v1/link_declines", stranger, {"event_id": decline_event, "code": dcode})
        check("signed in: can't write a decline directly either", denied(status), (status, body))
        status, rows = get("link_declines", stranger, f"event_id=eq.{decline_event}")
        check("a stranger can't read the event's declines", status == 200 and rows == [], (status, rows))
        status, rows = rpc("get_guest_list", {"p_event_id": decline_event}, host)
        anon = [r for r in rows if r.get("no_account")] if status == 200 else []
        check("host sees both declines as Can't go, marked no account",
              len(anon) == 2 and all(r["status"] == "no" for r in anon), (status, rows))
        check("host sees the trimmed name and the note",
              any(r["full_name"] == "Pat" and r["additional_details"] == "Have fun! Next time." for r in anon), anon)
        check("without a name the row has no name (the app shows Someone)", any(r["full_name"] is None for r in anon), anon)
        # #351: the two declines above each tell the host once, and nobody else
        said = f"event_id=eq.{decline_event}&type=eq.rsvp&select=actor_id,data"
        status, rows = get("notifications", host, said)
        check("the host gets exactly one Activity item per decline, with no actor",
              status == 200 and len(rows) == 2 and all(r["actor_id"] is None and r["data"]["status"] == "no" for r in rows)
              and sorted(r["data"]["actor_name"] or "" for r in rows) == ["", "Pat"], (status, rows))
        check("the note is not copied into Activity", "Next time" not in json.dumps(rows), rows)
        for who, token in (("a guest", guest), ("a stranger", stranger), ("another account", joiner)):
            status, rows = get("notifications", token, said)
            check(f"{who} gets no item and can't see the name", status == 200 and rows == [], (status, rows))
        status, rows = get("notifications", None, said)
        check("signed out: can't read the items", denied(status) or rows == [], (status, rows))
        rpc("accept_invite", {"p_code": dcode}, guest)
        status, rows = rpc("get_guest_list", {"p_event_id": decline_event}, guest)
        check("a guest never sees the no-account declines", status == 200 and not any(r.get("no_account") for r in rows), (status, rows))
        status, body = rpc("decline_invite", {"p_code": dcode}, guest)
        check("someone on the event can't decline through the link", denied(status) and body.get("hint") == "already_member", (status, body))
        status, body = rpc("decline_invite", {"p_code": dcode}, host)
        check("the host can't decline their own event through the link", denied(status) and body.get("hint") == "already_member", (status, body))
        status, body = rpc("decline_invite", {"p_code": dcode}, stranger)
        check("a signed-in stranger (no RSVP) can still decline through the link", status in (200, 204), (status, body))
        # Cap: no more declines than the link has places
        rpc("set_invite_limits", {"p_event_id": decline_event, "p_expires_at": None, "p_max_uses": 4, "p_requires_approval": False}, host)
        status, body = rpc("decline_invite", {"p_code": dcode})
        check("a link for 4 takes a fourth decline", status in (200, 204), (status, body))
        status, body = rpc("decline_invite", {"p_code": dcode})
        check("the cap holds: a fifth is refused", denied(status) and body.get("hint") == "decline_cap", (status, body))
        rpc("set_invite_limits", {"p_event_id": decline_event, "p_expires_at": None, "p_max_uses": None, "p_requires_approval": False}, host)
        # Rate limit: 10 declines per link per 10 minutes (4 used above)
        results = [rpc("decline_invite", {"p_code": dcode}) for _ in range(7)]
        check("the rate limit holds: the 11th decline in 10 minutes is refused",
              all(s in (200, 204) for s, _ in results[:6]) and denied(results[6][0]) and results[6][1].get("hint") == "rate_limited",
              [(s, b) for s, b in results])
        status, rows = request("DELETE", f"/rest/v1/link_declines?event_id=eq.{decline_event}&select=id", host, headers={"Prefer": "return=representation"})
        check("host can clear their event's declines", status == 200 and len(rows) == 10, (status, rows))
        # A stopped link takes no decline
        rpc("set_invite_limits", {"p_event_id": decline_event, "p_expires_at": "2000-01-01T00:00:00Z", "p_max_uses": None, "p_requires_approval": False}, host)
        status, body = rpc("decline_invite", {"p_code": dcode})
        check("an expired link takes no decline", denied(status) and body.get("hint") == "invite_invalid", (status, body))
    finally:
        rpc("delete_event", {"p_event_id": decline_event}, host)

# ---------------------------------------------------------------------------
print("Chats")
status, rows = rpc("get_my_chats", {}, guest)
check("guest's chat list includes the seed event", status == 200 and SEED_EVENT in [r["event_id"] for r in rows], (status, rows))
status, rows = rpc("get_my_chats", {}, joiner)
check("an invited (unanswered) guest doesn't get the chat", status == 200 and SEED_EVENT not in [r["event_id"] for r in rows], (status, rows))
status, rows = rpc("get_my_chats", {}, stranger)
check("stranger's chat list has no one else's events", status == 200 and SEED_EVENT not in [r["event_id"] for r in rows], (status, rows))
status, body = rpc("get_my_chats", {})
check("logged-out visitor can't list chats", denied(status), (status, body))
rpc("mark_chat_read", {"p_event_id": SEED_EVENT}, guest)
status, rows = rpc("get_my_chats", {}, guest)
seed = next((r for r in rows if r["event_id"] == SEED_EVENT), None) if status == 200 else None
check("marking a chat read clears its unread count", seed is not None and seed["unread"] == 0, seed)
status, rows = get("chat_reads", host, f"user_id=eq.{GUEST_ID}")
check("nobody can see someone else's read receipts", status == 200 and rows == [], rows)

# ---------------------------------------------------------------------------
print("Activity")
status, rows = get("notifications", host, f"event_id=eq.{SEED_EVENT}&type=eq.rsvp&actor_id=eq.{GUEST_ID}&select=data")
check("host is notified when a guest changes their RSVP", status == 200 and len(rows) > 0, (status, rows))
status, rows = get("notifications", guest, f"user_id=eq.{HOST_ID}")
check("nobody can read someone else's notifications", status == 200 and rows == [], rows)
status, body = request("POST", "/rest/v1/notifications", guest, {"user_id": HOST_ID, "type": "joined", "data": {}})
check("nobody can create notifications directly", denied(status), (status, body))
status, rows = get("notifications", host, "select=id&limit=1")
if rows:
    status, body = patch("notifications", f"id=eq.{rows[0]['id']}", {"type": "event_cancelled"}, host)
    check("notifications can't be rewritten (only marked read)", denied(status), (status, body))
status, body = rpc("mark_notifications_read", {}, host)
status, rows = get("notifications", host, "read_at=is.null&select=id")
check("mark_notifications_read clears the unread count", status == 200 and rows == [], rows)

# ---------------------------------------------------------------------------
print("Pledges: PayID")
HOST_PAYID = "0412345678"
status, body = rpc("set_payid", {"p_value": HOST_PAYID}, host)
check("a mobile PayID is saved in +61 format", status == 200 and body == "+61412345678", (status, body))
status, body = rpc("set_payid", {"p_value": "51 824 753 556"}, stranger)
check("a valid ABN is accepted", status == 200 and body == "51824753556", (status, body))
status, body = rpc("set_payid", {"p_value": "12 345 678 901"}, stranger)
check("an ABN with a bad checksum is rejected", denied(status), (status, body))
status, body = rpc("set_payid", {"p_value": "not a payid"}, stranger)
check("nonsense is rejected", denied(status), (status, body))
rpc("remove_payid", {}, stranger)
status, rows = get("payment_methods", guest, f"user_id=eq.{HOST_ID}")
check("nobody can read someone else's PayID", status == 200 and rows == [], rows)
status, body = request("POST", "/rest/v1/payment_methods", stranger, {"user_id": STRANGER_ID, "provider": "payid", "value": "x"})
check("PayIDs can't be written without validation", denied(status), (status, body))
# Since the wallet (9.13) pledges are paid into the host's wya wallet: no PayID needed
status, body = request("POST", "/rest/v1/events?select=id", joiner,
                       {"host_id": JOINER_ID, "title": "RLS temp event: no PayID party", "date": "2030-01-01T19:00:00Z", "address": "Nowhere", "deposit_mode": "pledge"},
                       {"Prefer": "return=representation"})
check("a pledge event no longer needs the host to have a PayID", status == 201, (status, body))
if status == 201 and isinstance(body, list) and body:
    request("DELETE", f"/rest/v1/events?id=eq.{body[0]['id']}", joiner)

now = datetime.datetime.now(datetime.timezone.utc)
def iso(delta_hours):
    return (now + datetime.timedelta(hours=delta_hours)).isoformat()

def make_event(title, start_in_hours, cutoff_hours=24, mode="pledge", cents=500):
    status, body = request("POST", "/rest/v1/events?select=id", host,
                           {"host_id": HOST_ID, "title": title, "date": iso(start_in_hours), "address": "Test St",
                            "deposit_mode": mode, "deposit_cents": cents, "cutoff_hours": cutoff_hours},
                           {"Prefer": "return=representation"})
    if status != 201:
        return None, None
    event_id = body[0]["id"]
    _, inv = get("event_invites", host, f"event_id=eq.{event_id}&select=code")
    return event_id, inv[0]["code"]

def rsvp(event_id, user_id, token, status_value):
    return patch("rsvps", f"event_id=eq.{event_id}&user_id=eq.{user_id}", {"status": status_value}, token)

def pledge_of(event_id, user_id):
    _, rows = rpc("get_guest_list", {"p_event_id": event_id}, host)
    row = next((r for r in rows if r["user_id"] == user_id), None)
    return row["pledge_cents"] if row else "missing"

def debt(event_id, user_id, token):
    _, rows = get("obligations", token, f"event_id=eq.{event_id}&guest_id=eq.{user_id}")
    return rows[0] if rows else None

def notified(token, type_, event_id):
    _, rows = get("notifications", token, f"type=eq.{type_}&event_id=eq.{event_id}&select=id")
    return len(rows) if isinstance(rows, list) else 0

temp_events = []

# #230: check the installed RPC rejects non-hosts with its authorization error.
lock_event_id, lock_code = make_event("RLS temp event: lock rights", 96, mode="none")
check("create a plan for lock authorization", lock_event_id is not None)
if lock_event_id:
    temp_events.append(lock_event_id)
    rpc("accept_invite", {"p_code": lock_code}, guest)
    patch("events", f"id=eq.{lock_event_id}", {"kind": "open"}, host)
    status, slots = rpc("add_slots", {"p_event_id": lock_event_id,
        "p_slots": [{"starts_at": iso(96)}, {"starts_at": iso(120)}]}, host)
    check("create future candidates for lock authorization", status == 200 and isinstance(slots, list) and len(slots) == 2, (status, slots))
    if status == 200 and isinstance(slots, list) and slots:
        for label, token in (("guest", guest), ("stranger", stranger)):
            status, body = rpc("lock_event", {"p_event_id": lock_event_id, "p_slot_id": slots[0]}, token)
            check(f"{label} cannot lock a time: installed RPC checks the host",
                  status == 403 and isinstance(body, dict) and body.get("code") == "42501", (status, body))
        status, body = rpc("lock_event", {"p_event_id": lock_event_id, "p_slot_id": slots[0]}, host)
        check("the host can lock a future candidate", status in (200, 204), (status, body))

# #231: check the new RPC exists before trusting its authorization refusals.
print("Event deletion: host authorization")
delete_event_id, delete_code = make_event("RLS temp event: delete RPC", 72, mode="none")
check("create an event for delete authorization", delete_event_id is not None)
if delete_event_id:
    temp_events.append(delete_event_id)
    rpc("accept_invite", {"p_code": delete_code}, guest)
    for label, token in (("a guest", guest), ("a stranger", stranger)):
        status, body = rpc("delete_event", {"p_event_id": delete_event_id}, token)
        check(f"{label} cannot delete the event through the RPC",
              status == 403 and isinstance(body, dict) and body.get("code") == "42501"
              and body.get("message") == "Only the host can delete this event", (status, body))
    status, body = rpc("delete_event", {"p_event_id": delete_event_id})
    check("a signed-out visitor cannot call delete_event",
          status in (401, 403) and isinstance(body, dict) and body.get("code") == "42501", (status, body))
    status, body = rpc("delete_event", {"p_event_id": delete_event_id}, host)
    _, rows = get("events", host, f"id=eq.{delete_event_id}&select=id")
    check("the host deletes through the installed RPC", status == 200 and body == [] and rows == [], (status, body, rows))


# INV-E15: use a fresh event so the guest is unanswered on every run (#236).
share_event, share_code = make_event("RLS temp event: unanswered sharing", 48, mode="none")
temp_events.append(share_event)
if share_event:
    rpc("accept_invite", {"p_code": share_code}, joiner)
    status, rows = get("rsvps", joiner, f"event_id=eq.{share_event}&select=status")
    check("sharing fixture is an unanswered invitee", status == 200 and rows and rows[0]["status"] == "invited", rows)
    status, body = rpc("get_invite_code", {"p_event_id": share_event}, joiner)
    check("unanswered invitee gets the share code", status == 200 and body == share_code, (status, body))
    patch("events", f"id=eq.{share_event}", {"allow_guest_invites": False}, host)
    status, body = rpc("get_invite_code", {"p_event_id": share_event}, joiner)
    check("unanswered invitee cannot share when host disables it", status == 200 and body is None, (status, body))

# ---------------------------------------------------------------------------
print("Pledges: saying I'm in, before the cutoff")
e1, code1 = make_event("Pledge test: early", start_in_hours=72, cutoff_hours=24)
temp_events.append(e1)
check("host can create a pledge event", e1 is not None, e1)
if e1:
    rpc("accept_invite", {"p_code": code1}, guest)
    rpc("accept_invite", {"p_code": code1}, joiner)
    rsvp(e1, GUEST_ID, guest, "yes")
    check("I'm in on a pledge event saves the pledge", pledge_of(e1, GUEST_ID) == 500, pledge_of(e1, GUEST_ID))
    rsvp(e1, GUEST_ID, guest, "no")
    check("cancelling before the cutoff is free (no debt, pledge cleared)",
          debt(e1, GUEST_ID, guest) is None and pledge_of(e1, GUEST_ID) is None, (debt(e1, GUEST_ID, guest), pledge_of(e1, GUEST_ID)))
    rsvp(e1, GUEST_ID, guest, "yes")
    patch("events", f"id=eq.{e1}", {"deposit_cents": 1000}, host)
    rsvp(e1, JOINER_ID, joiner, "yes")
    check("a guest keeps the amount they agreed to when the host changes it",
          pledge_of(e1, GUEST_ID) == 500 and pledge_of(e1, JOINER_ID) == 1000, (pledge_of(e1, GUEST_ID), pledge_of(e1, JOINER_ID)))
    status, body = rsvp(e1, STRANGER_ID, stranger, "yes")
    check("someone not invited can't RSVP", status == 200 and body == [] or denied(status), (status, body))

# ---------------------------------------------------------------------------
print("Pledges: after the cutoff")
e2, code2 = make_event("Pledge test: late", start_in_hours=2, cutoff_hours=24)
temp_events.append(e2)
if e2:
    rpc("accept_invite", {"p_code": code2}, guest)
    rpc("accept_invite", {"p_code": code2}, joiner)
    status, body = rsvp(e2, JOINER_ID, joiner, "maybe")
    check("Maybe isn't allowed after the cutoff", denied(status) and "PAST_CUTOFF" in json.dumps(body), (status, body))
    rsvp(e2, GUEST_ID, guest, "yes")
    rsvp(e2, GUEST_ID, guest, "no")
    d = debt(e2, GUEST_ID, guest)
    check("a late cancellation creates a debt", d is not None and d["reason"] == "late_cancel" and d["amount_cents"] == 500, d)
    check("the guest is told they owe", notified(guest, "pledge_owed", e2) == 1)
    check("the host sees the debt too", debt(e2, GUEST_ID, host) is not None)
    check("nobody else sees it", debt(e2, GUEST_ID, stranger) is None)
    status, body = request("POST", "/rest/v1/obligations", stranger, {"event_id": e2, "guest_id": STRANGER_ID, "host_id": HOST_ID, "amount_cents": 1, "reason": "no_show"})
    check("debts can't be created directly", denied(status), (status, body))
    if d:
        status, body = patch("obligations", f"id=eq.{d['id']}", {"status": "paid"}, guest)
        check("debts can't be edited directly", denied(status), (status, body))
        status, rows = rpc("get_payment_instructions", {"p_obligation_id": d["id"]}, guest)
        check("the guest who owes sees the host's PayID", status == 200 and rows and rows[0]["payid"] == "+61412345678", (status, rows))
        status, body = rpc("get_payment_instructions", {"p_obligation_id": d["id"]}, stranger)
        check("nobody else gets the PayID", denied(status), (status, body))

        print("Pledges: owing blocks RSVPs to that host")
        rsvp(e1, GUEST_ID, guest, "no")
        status, body = rsvp(e1, GUEST_ID, guest, "yes")
        check("can't say I'm in to the same host's event while owing", denied(status) and "OPEN_DEBT" in json.dumps(body), (status, body))
        status, body = rsvp(e1, GUEST_ID, guest, "maybe")
        check("can't say Maybe either", denied(status), (status, body))
        status, body = rpc("remove_payid", {}, host)
        check("a host can't remove their PayID while owed money", denied(status), (status, body))

        print("Pledges: paying, disputing, excuses, waiving")
        status, body = rpc("claim_paid", {"p_obligation_id": d["id"]}, stranger)
        check("only the guest can say they've paid", denied(status), (status, body))
        rpc("claim_paid", {"p_obligation_id": d["id"]}, guest)
        check("I've paid settles it straight away", debt(e2, GUEST_ID, guest)["status"] == "paid")
        check("the host is told", notified(host, "payment_claimed", e2) >= 1)
        status, body = rsvp(e1, GUEST_ID, guest, "yes")
        check("paying lifts the RSVP block", status == 200 and body and body[0]["status"] == "yes", (status, body))
        status, body = rpc("dispute_payment", {"p_obligation_id": d["id"]}, guest)
        check("only the host can dispute", denied(status), (status, body))
        rpc("dispute_payment", {"p_obligation_id": d["id"]}, host)
        check("a dispute reopens the debt and tells the guest",
              debt(e2, GUEST_ID, guest)["status"] == "disputed" and notified(guest, "payment_disputed", e2) == 1)
        rpc("submit_excuse", {"p_obligation_id": d["id"], "p_excuse": "My car broke down"}, guest)
        check("the guest can send an excuse", debt(e2, GUEST_ID, guest)["status"] == "excuse_pending")
        status, body = rpc("submit_excuse", {"p_obligation_id": d["id"], "p_excuse": "Again"}, guest)
        check("only one excuse per debt", denied(status), (status, body))
        status, body = rpc("resolve_excuse", {"p_obligation_id": d["id"], "p_accept": True}, guest)
        check("only the host decides on excuses", denied(status), (status, body))
        rpc("resolve_excuse", {"p_obligation_id": d["id"], "p_accept": False}, host)
        dd = debt(e2, GUEST_ID, guest)
        check("a declined excuse means still owed", dd["status"] == "owed" and dd["excuse_declined"] is True, dd)
        status, body = rpc("submit_excuse", {"p_obligation_id": d["id"], "p_excuse": "Please"}, guest)
        check("no second excuse after a decline", denied(status), (status, body))
        rpc("waive_obligation", {"p_obligation_id": d["id"]}, host)
        check("the host can let it go", debt(e2, GUEST_ID, guest)["status"] == "waived" and notified(guest, "debt_waived", e2) == 1)

# ---------------------------------------------------------------------------
print("Payments: recipient confirmation is final (#233)")
final_event, final_code = make_event("RLS temp event: final payment", 72, mode="none")
temp_events.append(final_event)
check("create an event for the final-payment check", final_event is not None)
if final_event:
    rpc("accept_invite", {"p_code": final_code}, guest)
    rsvp(final_event, GUEST_ID, guest, "yes")
    status, split = rpc("create_split", {"p_event_id": final_event, "p_description": "Dinner", "p_total_cents": 1000,
                                       "p_participants": [GUEST_ID], "p_shares": None}, host)
    check("create a real split for the final-payment check", status == 200 and isinstance(split, str), (status, split))
    final_debt = debt(final_event, GUEST_ID, guest)
    if final_debt:
        rpc("claim_paid", {"p_obligation_id": final_debt["id"]}, guest)
        status, body = rpc("confirm_received", {"p_obligation_id": final_debt["id"]}, host)
        confirmed = debt(final_event, GUEST_ID, guest)
        check("the recipient confirms the reported payment", status in (200, 204) and confirmed["confirmed_at"], (status, body))
        status, body = rpc("dispute_payment", {"p_obligation_id": final_debt["id"]}, host)
        check("the recipient cannot reopen a confirmed debt",
              denied(status) and isinstance(body, dict) and body.get("hint") == "payment_confirmed", (status, body))
        check("the confirmed debt is unchanged after refusal", debt(final_event, GUEST_ID, guest) == confirmed)
        status, body = rpc("waive_obligation", {"p_obligation_id": final_debt["id"]}, host)
        check("the recipient cannot waive a confirmed debt", denied(status), (status, body))
        check("a refused waiver leaves the confirmed debt unchanged", debt(final_event, GUEST_ID, guest) == confirmed)
    else:
        check("the final-payment check has a debt", False)

# ---------------------------------------------------------------------------
print("Pledges: who came")
e3, code3 = make_event("Pledge test: started", start_in_hours=-1, cutoff_hours=24)
temp_events.append(e3)
if e3:
    rpc("accept_invite", {"p_code": code3}, guest)
    rpc("accept_invite", {"p_code": code3}, joiner)
    rsvp(e3, GUEST_ID, guest, "yes")
    rsvp(e3, JOINER_ID, joiner, "yes")
    status, body = rpc("record_attendance", {"p_event_id": e3, "p_absent": [JOINER_ID]}, guest)
    check("only the host marks attendance", denied(status), (status, body))
    rpc("record_attendance", {"p_event_id": e3, "p_absent": [JOINER_ID]}, host)
    d3 = debt(e3, JOINER_ID, joiner)
    check("a no-show with a pledge owes it", d3 is not None and d3["reason"] == "no_show", d3)
    check("someone who came owes nothing", debt(e3, GUEST_ID, guest) is None)
    rpc("record_attendance", {"p_event_id": e3, "p_absent": []}, host)
    check("re-ticking a guest removes their no-show debt", debt(e3, JOINER_ID, joiner) is None)
    rpc("record_attendance", {"p_event_id": e3, "p_absent": [JOINER_ID]}, host)
    status, rows = rpc("get_reliability", {"p_user_id": JOINER_ID}, host)
    check("hosts see a guest's reliability", status == 200 and rows and rows[0]["counted"] >= 1 and rows[0]["open_debts"] >= 1, rows)
    status, rows = rpc("get_reliability", {"p_user_id": JOINER_ID}, stranger)
    check("strangers don't", status == 200 and rows == [], rows)
    status, rows = rpc("get_reliability", {"p_user_id": JOINER_ID}, joiner)
    check("guests see their own record", status == 200 and len(rows) == 1, rows)
    status, rows = rpc("get_my_obligations", {}, joiner)
    check("the guest's list of what they owe includes it", status == 200 and any(r["event_id"] == e3 and r["role"] == "guest" for r in rows), rows)
    status, body = rpc("waive_all", {"p_event_id": e3}, host)
    check("the host can waive everything at once", status == 200 and body >= 1 and debt(e3, JOINER_ID, joiner)["status"] == "waived", (status, body))
    e_future, _ = (e1, None)
    status, body = rpc("record_attendance", {"p_event_id": e1, "p_absent": []}, host)
    check("attendance can't be marked before the event starts", denied(status), (status, body))

# ---------------------------------------------------------------------------
print("Pledges: turning pledges on and off")
e4, code4 = make_event("Pledge test: switching", start_in_hours=96, cutoff_hours=24, mode="none")
temp_events.append(e4)
if e4:
    rpc("accept_invite", {"p_code": code4}, guest)
    rsvp(e4, GUEST_ID, guest, "yes")
    check("no pledge on a non-pledge event", pledge_of(e4, GUEST_ID) is None)
    patch("events", f"id=eq.{e4}", {"deposit_mode": "pledge"}, host)
    check("turning pledges on doesn't pledge people who already said yes",
          pledge_of(e4, GUEST_ID) is None and notified(guest, "pledge_added", e4) == 1, pledge_of(e4, GUEST_ID))
    rsvp(e4, GUEST_ID, guest, "yes")
    check("confirming I'm in again pledges them", pledge_of(e4, GUEST_ID) == 500, pledge_of(e4, GUEST_ID))
    status, body = rpc("release_pledges", {"p_event_id": e4}, guest)
    check("only the host can release pledges", denied(status), (status, body))
    patch("events", f"id=eq.{e4}", {"deposit_mode": "none"}, host)
    check("turning pledges off keeps existing pledges (option b)", pledge_of(e4, GUEST_ID) == 500)
    rpc("release_pledges", {"p_event_id": e4}, host)
    check("releasing clears everyone's pledge and tells them (option a)",
          pledge_of(e4, GUEST_ID) is None and notified(guest, "pledge_released", e4) == 1, pledge_of(e4, GUEST_ID))

# ---------------------------------------------------------------------------
print("Pledges: Maybe reminders and expiry")
e5, code5 = make_event("Pledge test: maybes", start_in_hours=30, cutoff_hours=24)
temp_events.append(e5)
if e5:
    rpc("accept_invite", {"p_code": code5}, joiner)
    rsvp(e5, JOINER_ID, joiner, "maybe")
    rpc("process_pledge_deadlines", {}, joiner)
    rpc("process_pledge_deadlines", {}, joiner)
    check("a Maybe is reminded once when the cutoff is under 24 hours away", notified(joiner, "maybe_reminder", e5) == 1)
    patch("events", f"id=eq.{e5}", {"date": iso(2)}, host)
    rpc("process_pledge_deadlines", {}, joiner)
    _, rows = get("rsvps", joiner, f"event_id=eq.{e5}&user_id=eq.{JOINER_ID}&select=status")
    check("at the cutoff a Maybe becomes Can't go, and is told",
          rows and rows[0]["status"] == "no" and notified(joiner, "maybe_expired", e5) == 1, rows)

# ---------------------------------------------------------------------------
print("Album")
JPEG = (ROOT / "supabase/tests/fixtures/tiny.jpg").read_bytes()  # an 8×8 JPEG
album_files = []


def upload(path, token):
    req = urllib.request.Request(f"{URL}/storage/v1/object/album/{path}", data=JPEG, method="POST",
                                 headers={"apikey": KEY, "Authorization": f"Bearer {token}", "Content-Type": "image/jpeg"})
    try:
        with urllib.request.urlopen(req) as resp:
            album_files.append(path)
            return resp.status
    except urllib.error.HTTPError as e:
        return e.code


def add_photo(event_id, user_id, token):
    """Upload both files, then register the photo. Returns (photo id, rpc status, rpc body)."""
    pid = str(uuid.uuid4())
    upload(f"{event_id}/{user_id}/{pid}.jpg", token)
    upload(f"{event_id}/{user_id}/{pid}_thumb.jpg", token)
    status, body = rpc("add_photo", {"p_event_id": event_id, "p_photo_id": pid, "p_width": 1600, "p_height": 1200}, token)
    return pid, status, body


def sign(path, token):
    return request("POST", f"/storage/v1/object/sign/album/{path}", token, {"expiresIn": 60})


def photos_in(event_id, token):
    status, rows = get("photos", token, f"event_id=eq.{event_id}&select=id")
    return rows if status == 200 else None


# Answers close once the event is over (#519, EVT-E24)
def answer_of(event_id):
    _, rows = get("rsvps", guest, f"event_id=eq.{event_id}&user_id=eq.{GUEST_ID}&select=status,additional_details")
    return rows[0] if isinstance(rows, list) and rows else {}

def told(event_id):
    _, rows = get("notifications", host, f"type=eq.rsvp&event_id=eq.{event_id}&select=id")
    return len(rows) if isinstance(rows, list) else rows

e_over, code_over = make_event("Answers test: over", start_in_hours=-48, mode="none")
e_on, code_on = make_event("Answers test: still on", start_in_hours=-5, mode="none")
temp_events.extend([e_over, e_on])
check("temp events for late answers", e_over and e_on)
if e_over and e_on:
    for code in (code_over, code_on):
        rpc("accept_invite", {"p_code": code}, guest)
    status, body = rsvp(e_over, GUEST_ID, guest, "yes")
    check("someone who never answered can answer once after the event", status == 200 and answer_of(e_over).get("status") == "yes", (status, body))
    before = told(e_over)
    for late in ("no", "maybe"):
        status, body = rsvp(e_over, GUEST_ID, guest, late)
        check(f"…but can't change it to {late} (event_over)", status >= 400 and isinstance(body, dict) and body.get("hint") == "event_over", (status, body))
    check("…so the answer stays and the host isn't told again", answer_of(e_over).get("status") == "yes" and told(e_over) == before == 1, (answer_of(e_over), before, told(e_over)))
    status, body = patch("rsvps", f"event_id=eq.{e_over}&user_id=eq.{GUEST_ID}", {"status": "yes", "additional_details": "Left my hat"}, guest)
    check("…and a note can still be saved", status == 200 and answer_of(e_over).get("additional_details") == "Left my hat", (status, body))

    # Started, not over: nobody backs out of sharing the cost, but they can still say they came
    def backs_out(change):
        status, body = rsvp(e_on, GUEST_ID, guest, change)
        return status >= 400 and isinstance(body, dict) and body.get("hint") == "event_started", (status, body)

    status, body = rsvp(e_on, GUEST_ID, guest, "maybe")
    check("5 hours in, with no end time, someone can still answer", status == 200 and answer_of(e_on).get("status") == "maybe", (status, body))
    check("once it has started, Maybe can't become Can't go (event_started)", *backs_out("no"))
    status, body = rsvp(e_on, GUEST_ID, guest, "yes")
    check("…but Maybe can become Going", status == 200 and answer_of(e_on).get("status") == "yes", (status, body))
    for change in ("no", "maybe"):
        check(f"…and Going can't become {change}", *backs_out(change))
    check("…so they're still Going, and on any split", answer_of(e_on).get("status") == "yes", answer_of(e_on))
    status, body = patch("events", f"id=eq.{e_on}", {"end_date": iso(-1)}, host)
    check("test setup: the event ended an hour ago", status == 200, (status, body))
    status, body = rsvp(e_on, GUEST_ID, guest, "no")
    check("once its end time has passed, no answer changes", status >= 400 and isinstance(body, dict) and body.get("hint") == "event_over", (status, body))

ea, code_a = make_event("Album test: started", start_in_hours=-1, mode="none")
eb, code_b = make_event("Album test: upcoming", start_in_hours=48, mode="none")
ec, code_c = make_event("Album test: long ago", start_in_hours=-24 * 31, mode="none")
temp_events.extend([ea, eb, ec])
if ea and eb and ec:
    for code in (code_a, code_b, code_c):
        rpc("accept_invite", {"p_code": code}, guest)
    for e in (ea, eb, ec):
        rsvp(e, GUEST_ID, guest, "yes")
    rpc("accept_invite", {"p_code": code_a}, joiner)  # invited, hasn't answered

    pid, status, body = add_photo(ea, GUEST_ID, guest)
    check("a Going guest can add a photo once the party has started", status == 200, (status, body))
    check("the host and invited guests can see it", len(photos_in(ea, host) or []) == 1 and len(photos_in(ea, joiner) or []) == 1)
    check("a stranger can't see it", photos_in(ea, stranger) == [])
    first_path = f"{ea}/{GUEST_ID}/{pid}.jpg"
    status, body = sign(first_path, joiner)
    check("an invited guest can get a short-lived link", status == 200 and "signedURL" in (body or {}), (status, body))
    status, body = sign(first_path, stranger)
    check("a stranger can't get a link", status >= 400, (status, body))
    status, _ = request("GET", f"/storage/v1/object/public/album/{first_path}")
    check("the photo isn't reachable at a public URL", status >= 400, status)
    status, _ = request("GET", f"/storage/v1/object/authenticated/album/{first_path}", stranger)
    check("a stranger can't download it directly", status >= 400, status)

    check("a guest who hasn't answered can't upload", upload(f"{ea}/{JOINER_ID}/{uuid.uuid4()}.jpg", joiner) >= 400)
    rsvp(ea, JOINER_ID, joiner, "maybe")
    check("a Maybe can't upload", upload(f"{ea}/{JOINER_ID}/{uuid.uuid4()}.jpg", joiner) >= 400)
    check("a stranger can't upload", upload(f"{ea}/{STRANGER_ID}/{uuid.uuid4()}.jpg", stranger) >= 400)
    check("nobody can upload into someone else's folder", upload(f"{ea}/{JOINER_ID}/{uuid.uuid4()}.jpg", guest) >= 400)
    status, body = rpc("add_photo", {"p_event_id": ea, "p_photo_id": str(uuid.uuid4()), "p_width": 10, "p_height": 10}, guest)
    check("a photo can't be registered without its files", status >= 400, (status, body))
    _, status, body = add_photo(eb, GUEST_ID, guest)
    check("a Going guest can add a photo before the party starts (albums open at creation)", status == 200, (status, body))
    _, status, body = add_photo(ec, GUEST_ID, guest)
    check("the album is closed 30 days after the start", status >= 400, (status, body))

    rpc("record_attendance", {"p_event_id": ea, "p_absent": [GUEST_ID]}, host)
    _, status, body = add_photo(ea, GUEST_ID, guest)
    check("a no-show can't add photos", status >= 400, (status, body))
    rpc("record_attendance", {"p_event_id": ea, "p_absent": []}, host)

    with concurrent.futures.ThreadPoolExecutor(10) as pool:
        added = list(pool.map(lambda _: add_photo(ea, GUEST_ID, guest), range(29)))
    check("a guest can add up to 30 photos", all(s == 200 for _, s, _ in added) and len(photos_in(ea, guest)) == 30,
          [b for _, s, b in added if s != 200][:1])
    _, status, body = add_photo(ea, GUEST_ID, guest)
    check("the 31st is refused (YOUR_LIMIT)", status >= 400 and "YOUR_LIMIT" in json.dumps(body), (status, body))

    _, rows = get("notifications", host, f"type=eq.photos_added&event_id=eq.{ea}&read_at=is.null&select=data")
    check("the host gets one bundled notification that counts all 30",
          isinstance(rows, list) and len(rows) == 1 and rows[0]["data"]["count"] == 30, rows)
    check("guests who aren't going aren't notified", notified(joiner, "photos_added", ea) == 0)
    check("you're not notified about your own photos", notified(guest, "photos_added", ea) == 0)

    victim = added[0][0]
    status, body = rpc("delete_photo", {"p_photo_id": victim}, joiner)
    check("a guest can't delete someone else's photo", status >= 400, (status, body))
    status, body = request("DELETE", "/storage/v1/object/album", joiner, {"prefixes": [f"{ea}/{GUEST_ID}/{victim}.jpg"]})
    check("…or remove its file", status == 200 and body == [], (status, body))
    status, body = rpc("delete_photo", {"p_photo_id": victim}, guest)
    check("you can delete your own photo", status == 200 and body and body[0]["path"].endswith(f"{victim}.jpg"), (status, body))
    status, body = rpc("delete_photo", {"p_photo_id": added[1][0]}, host)
    check("the host can delete anyone's photo", status == 200 and len(body or []) == 1, (status, body))
    status, body = request("DELETE", "/storage/v1/object/album", host, {"prefixes": [f"{ea}/{GUEST_ID}/{added[1][0]}.jpg"]})
    check("…and its files", status == 200 and len(body or []) == 1, (status, body))

    # Photos tab (get_my_albums): the same visibility as the album itself
    def albums(token):
        status, rows = rpc("get_my_albums", {}, token)
        return {r["event_id"]: r for r in rows} if status == 200 else ("error", status, rows)
    mine = albums(guest)
    row = mine.get(ea) if isinstance(mine, dict) else None
    check("Photos tab: a Going guest sees the album with the right count", row is not None and row["photo_count"] == 28, row)
    check("Photos tab: it's marked open and has up to 6 thumbnails from that album",
          row is not None and row["is_open"] and 0 < len(row["thumb_paths"]) <= 6
          and all(p.startswith(f"{ea}/") and p.endswith("_thumb.jpg") for p in row["thumb_paths"]), row)
    # An upcoming album is listed once it has a photo (added above), and not before
    check("Photos tab: an upcoming album with a photo is listed and open",
          isinstance(mine, dict) and eb in mine and mine[eb]["is_open"] and mine[eb]["photo_count"] == 1, mine)
    ed, _ = make_event("Album test: upcoming, empty", start_in_hours=72, mode="none")
    temp_events.append(ed)
    host_albums = albums(host)
    check("Photos tab: an upcoming album with no photos isn't listed",
          ed is not None and isinstance(host_albums, dict) and ed not in host_albums, host_albums)
    check("Photos tab: a long-closed album with no photos isn't listed", isinstance(mine, dict) and ec not in mine, mine)
    host_row = (albums(host) or {}).get(ea)
    check("Photos tab: the host sees it with the same count", host_row is not None and host_row["photo_count"] == 28, host_row)
    joiner_row = (albums(joiner) or {}).get(ea)
    check("Photos tab: an invited guest (Maybe) sees it too", joiner_row is not None and joiner_row["photo_count"] == 28, joiner_row)
    strange = albums(stranger)
    check("Photos tab: a stranger sees none of these albums",
          isinstance(strange, dict) and not ({ea, eb, ec, SEED_EVENT} & set(strange)), strange)
    status, body = rpc("get_my_albums", {})
    check("Photos tab: logged-out visitors can't call get_my_albums", denied(status), (status, body))

    # #573: thumbnails skip people you hid and photos you reported; the count doesn't change
    def thumbs(token):
        row = (albums(token) or {}).get(ea) or {}
        return row.get("photo_count"), row.get("thumb_paths")
    hosts_photo, status, body = add_photo(ea, HOST_ID, host)  # the newest, from someone else
    check("test setup: the host adds a photo", status == 200, (status, body))
    hosts_thumb = f"{ea}/{HOST_ID}/{hosts_photo}_thumb.jpg"
    count, all_thumbs = thumbs(joiner)
    guests_view = thumbs(guest)
    rpc("hide_person", {"p_user": GUEST_ID}, joiner)
    check("Photos tab: a hidden person's thumbnails are gone and the count stays", thumbs(joiner) == (count, [hosts_thumb]), thumbs(joiner))
    check("…only for whoever hid them", thumbs(guest) == guests_view, thumbs(guest))
    rpc("unhide_person", {"p_user": GUEST_ID}, joiner)
    check("…and they're back after unhiding", thumbs(joiner) == (count, all_thumbs), thumbs(joiner))
    if urllib.parse.urlparse(os.environ.get("SUPABASE_DB_URL", "")).hostname in ("127.0.0.1", "localhost"):  # only psql can delete a report
        rpc("report_item", {"p_kind": "photo", "p_target": hosts_photo, "p_event": ea, "p_type": "other"}, joiner)
        after_report = thumbs(joiner)
        check("Photos tab: a reported photo's thumbnail is gone for the reporter, and the count stays",
              after_report[0] == count and hosts_thumb not in (after_report[1] or [hosts_thumb]), after_report)
        check("…but not for anyone else", thumbs(guest) == guests_view, thumbs(guest))
        subprocess.check_output(["psql", os.environ["SUPABASE_DB_URL"], "-XAtq", "-v", "ON_ERROR_STOP=1", "-c",
                                 f"delete from public.reports where target_id = '{hosts_photo}'"])

    rpc("remove_guest", {"p_event_id": ea, "p_user_id": JOINER_ID}, host)
    check("a removed guest loses access to the album", photos_in(ea, joiner) == [] and sign(first_path, joiner)[0] >= 400)
    after = albums(joiner)
    check("Photos tab: a removed guest no longer sees the album", isinstance(after, dict) and ea not in after, after)

    # The files outlive their rows, so clear them before the events go
    for i in range(0, len(album_files), 100):
        request("DELETE", "/storage/v1/object/album", host, {"prefixes": album_files[i:i + 100]})

# ---------------------------------------------------------------------------
print("Chat images")


def upload_bytes(bucket, path, token, data, content_type, headers=None):
    req = urllib.request.Request(f"{URL}/storage/v1/object/{bucket}/{path}", data=data, method="POST",
                                 headers={"apikey": KEY, "Authorization": f"Bearer {token}", "Content-Type": content_type, **(headers or {})})
    try:
        with urllib.request.urlopen(req) as r:
            return r.status
    except urllib.error.HTTPError as e:
        return e.code


# The public buckets take small images only (#87)
for bucket, folder in (("avatars", GUEST_ID), ("event-images", f"covers/{GUEST_ID}")):
    path = f"{folder}/limit-{uuid.uuid4()}"
    check(f"{bucket} refuses a 6 MB image", upload_bytes(bucket, path + ".jpg", guest, b"\xff\xd8" + b"0" * 6_000_000, "image/jpeg") >= 400)
    check(f"{bucket} refuses a web page", upload_bytes(bucket, path + ".html", guest, b"<h1>x</h1>", "text/html") >= 400)


def upload_chat(path, token):
    req = urllib.request.Request(f"{URL}/storage/v1/object/event-images/{path}", data=JPEG, method="POST",
                                 headers={"apikey": KEY, "Authorization": f"Bearer {token}", "Content-Type": "image/jpeg"})
    try:
        with urllib.request.urlopen(req) as resp:
            return resp.status
    except urllib.error.HTTPError as e:
        return e.code


def post_message(event_id, user_id, token, content=None, image_path=None):
    return request("POST", "/rest/v1/chat_messages", token,
                   {"event_id": event_id, "user_id": user_id, "content": content, "image_path": image_path},
                   {"Prefer": "return=representation"})


ei, code_i = make_event("Chat image test", start_in_hours=48, mode="none")
temp_events.append(ei)
if ei:
    rpc("accept_invite", {"p_code": code_i}, guest)
    rsvp(ei, GUEST_ID, guest, "yes")
    mine = f"chat/{GUEST_ID}/{uuid.uuid4()}.jpg"
    check("a guest can upload into their own chat folder", upload_chat(mine, guest) == 200)
    check("nobody can upload into someone else's chat folder", upload_chat(f"chat/{HOST_ID}/{uuid.uuid4()}.jpg", guest) >= 400)
    status, body = post_message(ei, GUEST_ID, guest, image_path=mine)
    check("a Going guest can send an image-only message", status == 201, (status, body))
    status, body = post_message(ei, GUEST_ID, guest, image_path=f"chat/{HOST_ID}/x.jpg")
    check("a message can't point at someone else's image", denied(status), (status, body))
    status, body = post_message(ei, GUEST_ID, guest, image_path="https://example.com/pixel.gif")
    check("a message can't point at an outside URL", denied(status), (status, body))
    status, body = post_message(ei, GUEST_ID, guest, content="   ")
    check("an empty message is refused", denied(status), (status, body))
    _, rows = rpc("get_my_chats", {}, host)
    chat = next((r for r in rows or [] if r["event_id"] == ei), None)
    check("the chat list previews an image as 📷 Photo", chat is not None and chat["last_message"] == "📷 Photo", chat)
    status, body = request("DELETE", "/storage/v1/object/event-images", host, {"prefixes": [mine]})
    check("nobody can delete someone else's chat image", status == 200 and body == [], (status, body))
    status, body = request("DELETE", "/storage/v1/object/event-images", guest, {"prefixes": [mine]})
    check("you can delete your own chat image", status == 200 and len(body or []) == 1, (status, body))

# ---------------------------------------------------------------------------
# #562: the host removes someone from chat or photos, and can let them back
print("Removed from chat or photos")


def block(token, event_id, user_id, place, on=True):
    return rpc("set_event_block", {"p_event": event_id, "p_user": user_id, "p_place": place, "p_blocked": on}, token)


def blocks(token, event_id):
    status, rows = rpc("get_event_blocks", {"p_event": event_id}, token)
    return sorted((r["user_id"], r["place"]) for r in rows) if status == 200 else ("error", status, rows)


def refused_with(result, code, hint=None):
    status, body = result
    return status >= 400 and isinstance(body, dict) and body.get("code") == code and (hint is None or body.get("hint") == hint)


def chat_of(token, event_id):
    status, rows = get("chat_messages", token, f"event_id=eq.{event_id}&select=id,content,kind")
    return rows if status == 200 else ("error", status, rows)


def sign_album(path, token):
    return request("POST", f"/storage/v1/object/sign/album/{path}", token, {"expiresIn": 60})[0]


def delete_files(token, paths):
    return request("DELETE", "/storage/v1/object/album", token, {"prefixes": paths})


def my_albums(token):
    status, rows = rpc("get_my_albums", {}, token)
    return [r["event_id"] for r in rows] if status == 200 else ("error", status, rows)


bl, code_bl = make_event("Block test", start_in_hours=48, mode="none")
temp_events.append(bl)
check("temp event for blocks", bl)
if bl:
    rpc("accept_invite", {"p_code": code_bl}, guest)
    rpc("accept_invite", {"p_code": code_bl}, joiner)
    rsvp(bl, GUEST_ID, guest, "yes")
    rsvp(bl, JOINER_ID, joiner, "yes")

    check("a guest can't remove anyone from chat", refused_with(block(guest, bl, JOINER_ID, "chat"), "42501"))
    check("a stranger can't either", refused_with(block(stranger, bl, GUEST_ID, "chat"), "42501"))
    status, body = request("POST", "/rest/v1/events?select=id", stranger,
                           {"host_id": STRANGER_ID, "title": "Block test: theirs", "date": iso(48), "address": "x"},
                           {"Prefer": "return=representation"})
    theirs = body[0]["id"] if status == 201 else None
    check("test setup: a second host with their own event", theirs, (status, body))
    check("a host of another event can't remove someone from this one", refused_with(block(stranger, bl, GUEST_ID, "photos"), "42501"))
    if theirs:
        request("DELETE", f"/rest/v1/events?id=eq.{theirs}", stranger)
    status, body = block(None, bl, GUEST_ID, "chat")
    check("logged-out visitors can't call set_event_block", denied(status), (status, body))
    status, body = rpc("get_event_blocks", {"p_event": bl})
    check("logged-out visitors can't call get_event_blocks", denied(status), (status, body))
    check("the host can't remove themselves", refused_with(block(host, bl, HOST_ID, "chat"), "22023", "not_a_guest"))
    check("someone who isn't on the event can't be removed", refused_with(block(host, bl, STRANGER_ID, "chat"), "22023", "not_a_guest"))
    check("only chat and photos can be taken away", refused_with(block(host, bl, GUEST_ID, "money"), "22023"))
    status, body = request("POST", "/rest/v1/event_blocks", host, {"event_id": bl, "user_id": GUEST_ID, "place": "chat"})
    check("not even the host writes the table directly", denied(status), (status, body))
    status, body = get("event_blocks", guest)
    check("nobody reads the table directly", denied(status), (status, body))

    status, body = post_message(bl, GUEST_ID, guest, content="before")
    check("test setup: the guest says something first", status == 201, (status, body))
    status, poll = rpc("create_poll", {"p_event_id": bl, "p_question": "Pizza?", "p_options": ["yes", "no"]}, guest)
    check("test setup: the guest starts a poll", status == 200, (status, poll))
    status, item = rpc("add_plan_item", {"p_event_id": bl, "p_title": "Dinner", "p_duration_minutes": 60, "p_fixed_start": None}, guest)
    check("test setup: the guest adds to the plan", status == 200, (status, item))
    pid, status, body = add_photo(bl, GUEST_ID, guest)
    check("test setup: the guest adds a photo", status == 200, (status, body))
    host_pid, status, body = add_photo(bl, HOST_ID, host)
    check("test setup: the host adds a photo", status == 200, (status, body))
    own_files = [f"{bl}/{GUEST_ID}/{pid}.jpg", f"{bl}/{GUEST_ID}/{pid}_thumb.jpg"]
    host_file = f"{bl}/{HOST_ID}/{host_pid}.jpg"

    # Chat
    status, body = block(host, bl, GUEST_ID, "chat")
    check("the host can remove a guest from chat", status in (200, 204), (status, body))
    status, body = block(host, bl, GUEST_ID, "chat")
    check("...and doing it again is fine", status in (200, 204), (status, body))
    _, rows = get("notifications", guest, f"type=eq.event_blocked&event_id=eq.{bl}&select=data")
    check("the guest is told once, who and what",
          isinstance(rows, list) and len(rows) == 1 and rows[0]["data"]["place"] == "chat"
          and rows[0]["data"]["actor_name"] and rows[0]["data"]["title"] == "Block test", rows)
    check("the host sees the block", blocks(host, bl) == [(GUEST_ID, "chat")], blocks(host, bl))
    check("the removed guest sees their own", blocks(guest, bl) == [(GUEST_ID, "chat")], blocks(guest, bl))
    check("another guest doesn't", blocks(joiner, bl) == [], blocks(joiner, bl))
    check("a stranger doesn't", blocks(stranger, bl) == [], blocks(stranger, bl))
    status, rows = rpc("get_my_chats", {}, guest)
    check("removed from chat: no row and no preview in their chats",
          status == 200 and bl not in [r["event_id"] for r in rows], (status, rows))
    check("removed from chat: reads no messages", chat_of(guest, bl) == [], chat_of(guest, bl))
    status, body = post_message(bl, GUEST_ID, guest, content="after")
    check("...can't send one", refused_with((status, body), "42501"), (status, body))
    chat_file = f"chat/{GUEST_ID}/{uuid.uuid4()}.jpg"
    upload_chat(chat_file, guest)
    status, body = post_message(bl, GUEST_ID, guest, image_path=chat_file)
    check("...nor a picture", refused_with((status, body), "42501"), (status, body))
    request("DELETE", "/storage/v1/object/event-images", guest, {"prefixes": [chat_file]})
    check("...can't start a poll", refused_with(rpc("create_poll", {"p_event_id": bl, "p_question": "?", "p_options": ["a", "b"]}, guest), "42501"))
    check("...or vote in one", refused_with(rpc("vote_poll", {"p_message_id": poll, "p_option_ids": []}, guest), "42501"))
    status, rows = rpc("get_poll_results", {"p_message_id": poll}, guest)
    check("...or see its results", status == 200 and rows == [], (status, rows))
    check("...or close their own", refused_with(rpc("close_poll", {"p_message_id": poll}, guest), "42501"))
    check("...can't add to the plan", refused_with(rpc("add_plan_item", {"p_event_id": bl, "p_title": "x", "p_duration_minutes": 30, "p_fixed_start": None}, guest), "42501"))
    check("...or remove from it", refused_with(rpc("remove_plan_item", {"p_item_id": item}, guest), "42501"))
    check("...or post it", refused_with(rpc("post_plan", {"p_event_id": bl}, guest), "42501"))
    status, rows = rpc("get_plan", {"p_event_id": bl}, guest)
    check("...or read it", status == 200 and rows == [] and get("plan_items", guest, f"event_id=eq.{bl}")[1] == [], (status, rows))
    check("...which the others still can", len(rpc("get_plan", {"p_event_id": bl}, joiner)[1]) == 1)
    said = chat_of(host, bl)
    check("what they posted stays for everyone else", len(said) == 2 and len(chat_of(joiner, bl)) == 2, said)
    check("the other guest can still send", post_message(bl, JOINER_ID, joiner, content="hi")[0] == 201)

    # The rest of the event, money included, is theirs still
    status, rows = rpc("get_event_addresses", {"p_event_ids": [bl]}, guest)
    check("removed from chat: still gets the address", status == 200 and len(rows) == 1, (status, rows))
    status, rows = rpc("get_guest_list", {"p_event_id": bl}, guest)
    check("...and who's going", status == 200 and len(rows) >= 2, (status, rows))
    status, split = rpc("create_split", {"p_event_id": bl, "p_description": "Ice", "p_total_cents": 1000,
                                         "p_participants": [GUEST_ID, HOST_ID], "p_shares": None}, host)
    check("the host can still split a bill with them", status == 200, (status, split))
    _, rows = get("obligations", guest, f"split_id=eq.{split}&select=id,status")
    owed = rows[0] if isinstance(rows, list) and rows else {}
    check("...they see what they owe", owed.get("status") == "owed", rows)
    status, dues = rpc("get_my_dues", {}, guest)
    check("...on Money too", status == 200 and any(d.get("obligation_id", d.get("id")) == owed.get("id") for d in dues), (status, dues))
    status, body = rpc("claim_paid", {"p_obligation_id": owed.get("id")}, guest)
    check("...and can report paying it", status in (200, 204), (status, body))
    rpc("confirm_received", {"p_obligation_id": owed.get("id")}, host)
    # Asking to be paid needs a PayID (#47)
    _, had_payid = get("payment_methods", guest, f"user_id=eq.{GUEST_ID}&select=value")
    rpc("set_payid", {"p_value": "gary-block@wya.test"}, guest)
    before = len(chat_of(host, bl))
    status, mine_split = rpc("create_split", {"p_event_id": bl, "p_description": "Cups", "p_total_cents": 500,
                                              "p_participants": [GUEST_ID, JOINER_ID], "p_shares": None}, guest)
    check("a split by someone removed from chat works, with no card in the chat",
          status == 200 and len(chat_of(host, bl)) == before, (status, mine_split, before, len(chat_of(host, bl))))
    if had_payid:
        rpc("set_payid", {"p_value": had_payid[0]["value"]}, guest)
    else:
        request("DELETE", f"/rest/v1/payment_methods?user_id=eq.{GUEST_ID}", guest)

    # Photos are separate
    check("removed from chat only: still sees the album", len(photos_in(bl, guest) or []) == 2, photos_in(bl, guest))
    status, body = block(host, bl, GUEST_ID, "chat", False)
    check("the host can let them back into chat", status in (200, 204) and blocks(host, bl) == [], (status, body))
    status, rows = rpc("get_my_chats", {}, guest)
    row = next((r for r in rows if r["event_id"] == bl), None) if status == 200 else None
    check("let back: the chat is in their list again, with its preview", row and row["last_message"], (status, rows))
    check("let back: reads again", len(chat_of(guest, bl)) >= 3, chat_of(guest, bl))
    check("...and writes", post_message(bl, GUEST_ID, guest, content="back")[0] == 201)
    _, rows = get("notifications", guest, f"type=eq.event_blocked&event_id=eq.{bl}&select=id")
    check("letting back tells nobody", len(rows) == 1, rows)

    status, body = block(host, bl, GUEST_ID, "photos")
    check("the host can remove a guest from photos", status in (200, 204), (status, body))
    check("removed from photos: no photo rows", photos_in(bl, guest) == [], photos_in(bl, guest))
    check("...not the album", rpc("get_album", {"p_event_id": bl}, guest)[0] >= 400)
    check("...not in their Photos tab", bl not in my_albums(guest), my_albums(guest))
    check("...no link to the host's file", sign_album(host_file, guest) >= 400)
    check("...nor to their own", sign_album(own_files[0], guest) >= 400)
    status, _ = request("GET", f"/storage/v1/object/authenticated/album/{own_files[0]}", guest)
    check("...nor a direct download", status >= 400, status)
    check("...can't upload", upload(f"{bl}/{GUEST_ID}/{uuid.uuid4()}.jpg", guest) >= 400)
    check("...can't register a photo", refused_with(rpc("add_photo", {"p_event_id": bl, "p_photo_id": str(uuid.uuid4()), "p_width": 10, "p_height": 10}, guest), "42501"))
    check("...can't delete what they added", refused_with(rpc("delete_photo", {"p_photo_id": pid}, guest), "42501"))
    status, body = delete_files(guest, own_files)
    check("...or its files", status >= 400 or body == [], (status, body))
    check("their photo stays for the host and other guests",
          len(photos_in(bl, host)) == 2 and len(photos_in(bl, joiner)) == 2 and sign_album(own_files[0], joiner) == 200)
    check("they can still chat", post_message(bl, GUEST_ID, guest, content="still here")[0] == 201)
    _, rows = get("notifications", guest, f"type=eq.photos_added&event_id=eq.{bl}&read_at=is.null&select=id")
    for r in rows:
        patch("notifications", f"id=eq.{r['id']}", {"read_at": iso(0)}, guest)
    add_photo(bl, JOINER_ID, joiner)
    _, rows = get("notifications", guest, f"type=eq.photos_added&event_id=eq.{bl}&read_at=is.null&select=id")
    check("...and aren't told about new photos", rows == [], rows)

    status, body = block(host, bl, GUEST_ID, "photos", False)
    check("let back into photos: sees the album again",
          status in (200, 204) and len(photos_in(bl, guest)) == 3 and sign_album(own_files[0], guest) == 200 and bl in my_albums(guest),
          (status, body, photos_in(bl, guest)))

    block(host, bl, GUEST_ID, "photos")
    status, body = rpc("delete_photo", {"p_photo_id": pid}, host)
    check("the host can still delete a removed person's photo", status == 200, (status, body))
    status, body = delete_files(host, own_files)
    check("...and its files", status == 200 and len(body) == 2, (status, body))

    block(host, bl, GUEST_ID, "chat")
    rpc("remove_guest", {"p_event_id": bl, "p_user_id": GUEST_ID}, host)
    check("removed from the event too: the blocks stay", blocks(host, bl) == [(GUEST_ID, "chat"), (GUEST_ID, "photos")], blocks(host, bl))
    check("...and they no longer see them", blocks(guest, bl) == [], blocks(guest, bl))
    check("...and the host can still lift one", block(host, bl, GUEST_ID, "chat", False)[0] in (200, 204)
          and blocks(host, bl) == [(GUEST_ID, "photos")], blocks(host, bl))
    for i in range(0, len(album_files), 100):
        delete_files(host, album_files[i:i + 100])

# ---------------------------------------------------------------------------
# #538: the real Storage API, which checks an upsert differently. The rest is fair_use_limits.sql
print("File limits")
mine = []
for _ in range(21):
    path = f"{GUEST_ID}/cap-{uuid.uuid4()}.jpg"
    if upload_bytes("avatars", path, guest, JPEG, "image/jpeg") != 200:
        break
    mine.append(path)
check("avatar uploads stop at 20", 0 < len(mine) <= 20 and upload_bytes("avatars", f"{GUEST_ID}/cap-over.jpg", guest, JPEG, "image/jpeg") >= 400, len(mine))
if mine:
    status = upload_bytes("avatars", mine[0], guest, JPEG, "image/jpeg", {"x-upsert": "true"})
    check("you can still replace your own file at the cap", status == 200, status)
    request("DELETE", "/storage/v1/object/avatars", guest, {"prefixes": mine[:1]})
    check("after deleting one you can upload again", upload_bytes("avatars", mine[0], guest, JPEG, "image/jpeg") == 200)
    request("DELETE", "/storage/v1/object/avatars", guest, {"prefixes": mine})
status, body = post_message(SEED_EVENT, GUEST_ID, guest, content="a" * 4001)
check("a message over 4,000 characters is refused", status >= 400 and "too_long" in json.dumps(body), (status, body))

# ---------------------------------------------------------------------------
print("Address gating (the address is the reward for committing on pledge events)")


def addresses(event_id, token):
    status, rows = rpc("get_event_addresses", {"p_event_ids": [event_id]}, token)
    return [r["address"] for r in rows] if status == 200 else ("error", status, rows)


# ROLE-D10 (#475): exact coordinates say where it is, so they're closed like the address
app_columns = re.search(r"EVENT_COLUMNS =\s*'([^']+)'", ROOT.joinpath("src/lib/events.ts").read_text()).group(1).replace(" ", "")


def check_coordinates(who, event_id, token):
    for column in ("latitude", "longitude"):
        status, body = get("events", token, f"id=eq.{event_id}&select={column}")
        check(f"{who} can't select events.{column}", denied(status) and body.get("code") == "42501", (status, body))


ea_, code_a = make_event("Address gating test", start_in_hours=72, cutoff_hours=24)
temp_events.append(ea_)
if ea_:
    rpc("accept_invite", {"p_code": code_a}, guest)
    status, body = get("events", guest, f"id=eq.{ea_}&select=address")
    check("an invited guest can't select the address column", denied(status), (status, body))
    status, body = get("events", guest, f"id=eq.{ea_}")
    check("select=* on events is refused (address isn't selectable)", denied(status), (status, body))
    status, rows = get("events", guest, f"id=eq.{ea_}&select=id,title,venue_name")
    check("an invited guest still reads the other columns", status == 200 and len(rows) == 1, (status, rows))
    status, body = get("events", host, f"id=eq.{ea_}&select=address")
    check("even the host can't select the address column directly", denied(status), (status, body))
    check("the host gets the address from get_event_addresses", addresses(ea_, host) == ["Test St"], addresses(ea_, host))
    check_coordinates("the host", ea_, host)
    check_coordinates("a signed-out visitor", ea_, None)
    status, rows = get("events", host, f"id=eq.{ea_}&select={app_columns}")
    check("the host reads every column the app asks for", status == 200 and len(rows) == 1, (status, rows))
    check("an invited guest gets no address on a pledge event", addresses(ea_, guest) == [], addresses(ea_, guest))
    status, _ = rsvp(ea_, GUEST_ID, guest, "maybe")
    check("a Maybe guest gets the address", status == 200 and addresses(ea_, guest) == ["Test St"], (status, addresses(ea_, guest)))
    status, _ = rsvp(ea_, GUEST_ID, guest, "yes")
    check("a Going guest gets the address", status == 200 and addresses(ea_, guest) == ["Test St"], (status, addresses(ea_, guest)))
    check_coordinates("a Going guest", ea_, guest)
    status, rows = get("events", guest, f"id=eq.{ea_}&select={app_columns}")
    check("a Going guest reads every column the app asks for", status == 200 and len(rows) == 1, (status, rows))
    status, _ = rsvp(ea_, GUEST_ID, guest, "no")
    check("a Can't go guest loses the address again", status == 200 and addresses(ea_, guest) == [], (status, addresses(ea_, guest)))
    check_coordinates("a declined guest", ea_, guest)
    status, rows = get("events", guest, f"id=eq.{ea_}&select={app_columns}")
    check("a declined guest reads every column the app asks for", status == 200 and len(rows) == 1, (status, rows))
    check("a stranger gets no address", addresses(ea_, stranger) == [], addresses(ea_, stranger))
    status, body = rpc("get_event_addresses", {"p_event_ids": [ea_]})
    check("logged-out visitors can't call get_event_addresses", denied(status), (status, body))
if ei:
    rpc("accept_invite", {"p_code": code_i}, joiner)
    check("on a non-pledge event an invited guest gets the address", addresses(ei, joiner) == ["Test St"], addresses(ei, joiner))

# ---------------------------------------------------------------------------
for event_id in temp_events:
    if event_id:
        request("DELETE", f"/rest/v1/events?id=eq.{event_id}", host)
status, rows = get("obligations", guest, "select=id&event_id=in.(" + ",".join(e for e in temp_events if e) + ")")
check("deleting an event deletes its debts", status == 200 and rows == [], rows)
# Uses Sam, who is owed nothing: the seed host can carry leftover debts from manual testing on the shared project
rpc("set_payid", {"p_value": HOST_PAYID}, stranger)
status, body = rpc("remove_payid", {}, stranger)
check("with nothing owed, a PayID can be removed", status in (200, 204), (status, body))

# ---------------------------------------------------------------------------
print("Collections: people join by approval (#140)")
status, body = rpc("approve_all_requests", {"p_collection_id": "00000000-0000-0000-0000-000000000000"}, host)
check("there is no 'Let everyone in' function", isinstance(body, dict) and body.get("code") == "PGRST202", (status, body))
status, body = rpc("get_collection_preview", {"p_code": "no-such-code"})
check("a signed-out visitor still gets the collection preview call (nothing for a missing code)", status == 200 and body is None, (status, body))

print("Direct invites: invite_people (one call, J6)")
status, body = rpc("invite_people", {"p_event_id": SEED_EVENT, "p_user_ids": [JOINER_ID]})
check("logged-out visitors can't call invite_people", denied(status), (status, body))
status, body = request("POST", "/rest/v1/events?select=id", host,
                       {"host_id": HOST_ID, "title": "RLS temp event: direct invites", "date": "2030-01-01T19:00:00Z", "address": "Nowhere"},
                       {"Prefer": "return=representation"})
di_event = body[0]["id"] if status == 201 else None
check("host can create the event for the invite checks", di_event is not None, (status, body))
if di_event:
    status, body = rpc("invite_people", {"p_event_id": di_event, "p_user_ids": [JOINER_ID]}, stranger)
    check("someone who isn't on the event can't invite", denied(status), (status, body))
    status, body = rpc("invite_people", {"p_event_id": "00000000-0000-0000-0000-000000000000", "p_user_ids": [JOINER_ID]}, host)
    check("an event that doesn't exist is refused like any other", denied(status), (status, body))
    for label, ids in (("nobody", []), ("a null list", None), ("more than 50 people", [str(uuid.uuid4()) for _ in range(51)])):
        status, body = rpc("invite_people", {"p_event_id": di_event, "p_user_ids": ids}, host)
        check(f"inviting {label} is refused", denied(status), (status, body))
    status, body = rpc("invite_people", {"p_event_id": di_event, "p_user_ids": [JOINER_ID, JOINER_ID, STRANGER_ID, HOST_ID]}, host)
    check("the host invites a connected person once, and the rest are skipped with reasons",
          status == 200 and body["invited"] == [JOINER_ID]
          and {s["user_id"]: s["reason"] for s in body["skipped"]} == {STRANGER_ID: "not_connected", HOST_ID: "already_on"}, (status, body))
    status, rows = get("rsvps", joiner, f"event_id=eq.{di_event}&user_id=eq.{JOINER_ID}&select=status")
    check("the invited person has an 'invited' RSVP", status == 200 and rows and rows[0]["status"] == "invited", (status, rows))
    status, rows = get("notifications", joiner, f"event_id=eq.{di_event}&type=eq.direct_invite&select=actor_id")
    check("they get exactly one direct_invite notification", status == 200 and len(rows) == 1 and rows[0]["actor_id"] == HOST_ID, (status, rows))
    status, rows = get("notifications", host, f"event_id=eq.{di_event}&actor_id=eq.{JOINER_ID}&select=type")
    check("the host isn't also told that they joined", status == 200 and rows == [], (status, rows))
    status, body = rpc("invite_people", {"p_event_id": di_event, "p_user_ids": [JOINER_ID]}, host)
    check("inviting the same person again is skipped as already on the event", status == 200 and body["invited"] == [] and body["skipped"][0]["reason"] == "already_on", (status, body))
    status, body = request("POST", "/rest/v1/events?select=id", host,
                           {"host_id": HOST_ID, "title": "RLS temp event: direct invite race", "date": "2030-01-01T19:00:00Z", "address": "Nowhere"},
                           {"Prefer": "return=representation"})
    race_event = body[0]["id"] if status == 201 else None
    check("host can create a separate direct-invite race event", race_event is not None, (status, body))
    if race_event:
        with concurrent.futures.ThreadPoolExecutor(2) as pool:
            results = list(pool.map(lambda _: rpc("invite_people", {"p_event_id": race_event, "p_user_ids": [GUEST_ID]}, host), range(2)))
        payloads = [payload for status, payload in results if status == 200]
        check("concurrent direct invites insert one RSVP and skip the conflict", len(payloads) == 2
              and sum(len(r["invited"]) for r in payloads) == 1
              and sum(sum(s["reason"] == "already_on" for s in r["skipped"]) for r in payloads) == 1, results)
        status, rows = get("notifications", guest, f"event_id=eq.{race_event}&type=eq.direct_invite&select=id")
        check("the concurrent invite race sends one notification", status == 200 and len(rows) == 1, (status, rows))
        status, body = rpc("set_invite_limits", {"p_event_id": race_event, "p_expires_at": None, "p_max_uses": None, "p_requires_approval": True}, host)
        check("host can require approval for the same event", status in (200, 204), (status, body))
        _, race_code = rpc("get_invite_code", {"p_event_id": race_event}, host)
        status, body = rpc("accept_invite", {"p_code": race_code}, stranger)
        _, rows = get("rsvps", stranger, f"event_id=eq.{race_event}&user_id=eq.{STRANGER_ID}&select=status")
        check("the test guest is waiting for approval", status == 200 and rows == [{"status": "requested"}], (status, body, rows))
        status, body = rpc("invite_people", {"p_event_id": race_event, "p_user_ids": [JOINER_ID]}, stranger)
        check("a requester can't invite, matching private.can_invite", denied(status), (status, body))
        rpc("delete_event", {"p_event_id": race_event}, host)
    # A guest can invite only while the host allows it and they haven't declined
    patch("events", f"id=eq.{di_event}", {"allow_guest_invites": False}, host)
    status, body = rpc("invite_people", {"p_event_id": di_event, "p_user_ids": [GUEST_ID]}, host)
    check("the host can invite while guest invites are off", status == 200 and body["invited"] == [GUEST_ID], (status, body))
    status, body = rpc("invite_people", {"p_event_id": di_event, "p_user_ids": [GUEST_ID]}, joiner)
    check("a guest can't invite while the host has switched guest invites off", denied(status), (status, body))
    patch("events", f"id=eq.{di_event}", {"allow_guest_invites": True}, host)
    status, body = rpc("invite_people", {"p_event_id": di_event, "p_user_ids": [GUEST_ID]}, joiner)
    check("a guest can invite when the host allows it", status == 200 and body["skipped"] and body["skipped"][0]["reason"] == "already_on", (status, body))
    patch("rsvps", f"event_id=eq.{di_event}&user_id=eq.{JOINER_ID}", {"status": "no"}, joiner)
    status, body = rpc("invite_people", {"p_event_id": di_event, "p_user_ids": [STRANGER_ID]}, joiner)
    check("someone who declined can't invite", denied(status), (status, body))
    # The older propose / approve route still works for older app builds
    status, action = rpc("propose_action", {"p_kind": "invite_people", "p_event_id": di_event, "p_payload": {"user_ids": [JOINER_ID]}, "p_ttl_seconds": 600}, host)
    status, body = rpc("approve_action", {"p_action_id": action}, host) if status == 200 else (status, action)
    check("the propose / approve route still answers", status == 200 and "invited" in body, (status, body))
    rpc("delete_event", {"p_event_id": di_event}, host)

# #351, local stack only (it reads and sets the private rate counter with psql, as test-db.sh allows)
DB_URL = os.environ.get("SUPABASE_DB_URL", "")
if urllib.parse.urlparse(URL).hostname in ("127.0.0.1", "localhost") and urllib.parse.urlparse(DB_URL).hostname in ("127.0.0.1", "localhost"):
    print("Direct invites: the daily limit counts only real invites (#351)")
    psql = ["psql", DB_URL, "-XAtq", "-v", "ON_ERROR_STOP=1"]
    status, body = request("POST", "/rest/v1/events?select=id", host,
                           {"host_id": HOST_ID, "title": "RLS temp event: invite limit", "date": "2030-01-01T19:00:00Z", "address": "Nowhere"},
                           {"Prefer": "return=representation"})
    limit_event = body[0]["id"] if status == 201 else None
    check("host can create the event for the limit check", limit_event is not None, (status, body))
    if limit_event:
        hits_key = f"direct_invite:{HOST_ID}"
        day = "to_timestamp(floor(extract(epoch from now()) / 86400) * 86400)"
        subprocess.check_output(psql + ["-c", f"insert into private.rate_limits (key, window_start, hits) values ('{hits_key}', {day}, 50) "
                                              "on conflict (key, window_start) do update set hits = 50"])
        # Someone else adds the guest and has not committed yet: invite_people passes its check, then meets the row
        other = subprocess.Popen(psql, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
        other.stdin.write(f"begin; insert into public.rsvps (event_id, user_id, status) values ('{limit_event}', '{GUEST_ID}', 'invited'); select 'held';\n")
        other.stdin.flush()
        other.stdout.readline()
        with concurrent.futures.ThreadPoolExecutor(1) as pool:
            call = pool.submit(rpc, "invite_people", {"p_event_id": limit_event, "p_user_ids": [GUEST_ID]}, host)
            time.sleep(2)  # long enough to reach the insert and wait on the held row
            other.communicate("commit;\n", timeout=10)
            status, body = call.result(timeout=20)
        check("someone added mid-call is skipped as already on, even at the daily limit",
              status == 200 and body["skipped"] == [{"user_id": GUEST_ID, "reason": "already_on"}], (status, body))
        status, body = rpc("invite_people", {"p_event_id": limit_event, "p_user_ids": [JOINER_ID]}, host)
        check("a real invite past the limit is still refused", status != 200 and body.get("hint") == "rate_limited", (status, body))
        subprocess.check_output(psql + ["-c", f"delete from private.rate_limits where key = '{hits_key}'"])
        rpc("delete_event", {"p_event_id": limit_event}, host)

print("Link previews: a live deposit and the event photo, only when the link allows it (#432)")
V2_KEYS = {"event_id", "title", "date", "host_name", "cover_image", "theme", "requires_approval", "link_status",
           "poster_line", "stickers", "venue_name", "kind", "going_count", "maybe_count", "deposit_mode",
           "deposit_cents", "cutoff_hours", "invite_note"}
V3_KEYS = V2_KEYS | {"collect_cents", "collect_deadline"}
PHOTO = "https://example.test/cover.jpg"
# The keys of the money link's preview, signed out: anything new here is a widening
COLLECT_KEYS = {"link_status", "event_image", "id", "title", "merchant_note", "per_person_cents", "min_people",
                "max_people", "target_cents", "deadline", "status", "organiser_name", "organiser_avatar",
                "joined", "confirmed", "me"}
link_events = []


def link_event(name):
    """A host's event with a photo, and its invite code."""
    status, body = request("POST", "/rest/v1/events?select=id", host,
                           {"host_id": HOST_ID, "title": f"RLS temp event: link {name}", "date": "2030-01-01T19:00:00Z",
                            "address": "Secret St", "cover_image": PHOTO}, {"Prefer": "return=representation"})
    if status != 201:
        check(f"host can create the event for the {name} checks", False, (status, body))
        return None, None
    event_id = body[0]["id"]
    link_events.append(event_id)
    return event_id, rpc("get_invite_code", {"p_event_id": event_id}, host)[1]


def deposit(event_id, deadline=None, max_people=None, min_people=1):
    """Starts a $20 collection; returns (id, link code)."""
    status, cid = rpc("create_collection", {"p_event_id": event_id, "p_title": "Secret deposit title", "p_per_person_cents": 2000,
                                            "p_min_people": min_people, "p_deadline": deadline or iso(48),
                                            "p_max_people": max_people, "p_merchant_note": "Secret note"}, host)
    if status != 200:
        check("host can start a collection for the preview checks", False, (status, cid))
        return None, None
    return cid, rpc("get_collection", {"p_id": cid}, host)[1]["link_code"]


def v3(code, token=None):
    status, rows = rpc("get_invite_preview_v3", {"p_code": code}, token)
    return rows[0] if status == 200 and rows else {"error": (status, rows)}


def no_deposit(row, link_status="open"):
    return (set(row) == V3_KEYS and row["link_status"] == link_status
            and row["collect_cents"] is None and row["collect_deadline"] is None)


rpc("set_payid", {"p_value": HOST_PAYID}, host)
try:
    ev, code = link_event("live deposit")
    row = v3(code)
    check("an event with no collection shows no deposit", no_deposit(row), row)
    soon = iso(48)
    cid, ccode = deposit(ev, soon)
    row = v3(code)
    check("signed out, the invite shows a live deposit's amount and date", row.get("collect_cents") == 2000
          and row["collect_deadline"] and datetime.datetime.fromisoformat(row["collect_deadline"]) == datetime.datetime.fromisoformat(soon), row)
    check("v3 returns exactly v2's keys plus the two deposit ones", set(row) == V3_KEYS, sorted(row))
    status, old = rpc("get_invite_preview_v2", {"p_code": code})
    check("...and v2's values are unchanged", status == 200 and old and set(old[0]) == V2_KEYS
          and old[0] == {k: row.get(k) for k in V2_KEYS}, (old, row))
    status, rows = rpc("get_invite_preview_v3", {"p_code": "not-a-code"})
    check("an invalid invite code previews nothing in v3", status == 200 and rows == [], (status, rows))
    _, other_code = link_event("other event")
    row = v3(other_code)
    check("another event's link doesn't show this deposit", no_deposit(row), row)

    status, seen = rpc("get_collection_preview", {"p_code": ccode})
    check("signed out, an open money link shows the event's photo", status == 200 and seen.get("event_image") == PHOTO, seen)
    check("...and nothing else about the event", status == 200 and set(seen) == COLLECT_KEYS, sorted(seen))
    rpc("set_collection_link", {"p_collection_id": cid, "p_enabled": False}, host)
    status, seen = rpc("get_collection_preview", {"p_code": ccode})
    check("a switched-off money link returns no photo at all", status == 200
          and set(seen) == {"link_status", "title", "organiser_name"} and seen["link_status"] == "off", seen)

    rpc("set_invite_limits", {"p_event_id": ev, "p_expires_at": iso(-1), "p_max_uses": None, "p_requires_approval": False}, host)
    row = v3(code)
    check("an expired invite link shows no deposit", no_deposit(row, "expired"), row)
    rpc("set_invite_limits", {"p_event_id": ev, "p_expires_at": None, "p_max_uses": 1, "p_requires_approval": False}, host)
    rpc("accept_invite", {"p_code": code}, stranger)
    row = v3(code)
    check("a used-up invite link shows no deposit", no_deposit(row, "used_up"), row)
    rpc("set_invite_limits", {"p_event_id": ev, "p_expires_at": None, "p_max_uses": None, "p_requires_approval": False}, host)
    patch("events", f"id=eq.{ev}", {"max_guests": 1}, host)
    patch("rsvps", f"event_id=eq.{ev}&user_id=eq.{STRANGER_ID}", {"status": "yes"}, stranger)
    row = v3(code)
    check("a full event's link shows no deposit", no_deposit(row, "full"), row)
    patch("events", f"id=eq.{ev}", {"max_guests": None}, host)
    row = v3(code)
    check("...and it's back once the link is open again", row.get("collect_cents") == 2000, row)
    rpc("cancel_collection", {"p_id": cid}, host)
    row = v3(code)
    check("a cancelled collection shows no deposit", no_deposit(row), row)

    ev, code = link_event("full collection")
    cid, ccode = deposit(ev, max_people=1)
    row = v3(code)
    check("a collection with a place left shows its deposit", row.get("collect_cents") == 2000, row)
    rpc("request_to_join", {"p_code": ccode}, guest)
    status, body = rpc("approve_request", {"p_collection_id": cid, "p_user_id": GUEST_ID}, host)
    _, c = rpc("get_collection", {"p_id": cid}, host)
    row = v3(code)
    check("a full collection shows no deposit", status in (200, 204) and c["status"] == "open" and no_deposit(row), (status, body, row))

    ev, code = link_event("funded collection")
    cid, ccode = deposit(ev)
    rpc("request_to_join", {"p_code": ccode}, guest)
    rpc("approve_request", {"p_collection_id": cid, "p_user_id": GUEST_ID}, host)
    ob = (debt(ev, GUEST_ID, guest) or {}).get("id")
    rpc("claim_paid", {"p_obligation_id": ob}, guest)
    status, body = rpc("confirm_received", {"p_obligation_id": ob}, host)
    _, c = rpc("get_collection", {"p_id": cid}, host)
    row = v3(code)
    check("a collection that's no longer open (funded) shows no deposit", c["status"] == "funded" and no_deposit(row), (c["status"], status, body, row))

    # A standalone collection sits on a hidden event: give that a photo too, so "none" means something
    status, cid = rpc("create_standalone_collection", {"p_title": "RLS temp event: link standalone", "p_per_person_cents": 2000,
                                                       "p_min_people": 1, "p_deadline": iso(48), "p_max_people": None,
                                                       "p_target_cents": None, "p_merchant_note": None}, host)
    _, c = rpc("get_collection", {"p_id": cid}, host)
    hidden = c["event_id"]
    link_events.append(hidden)
    status, body = patch("events", f"id=eq.{hidden}", {"cover_image": PHOTO}, host)
    check("the hidden event can be given a photo for the check", status == 200 and body, (status, body))
    status, seen = rpc("get_collection_preview", {"p_code": c["link_code"]})
    check("a standalone money link has no event photo", status == 200 and set(seen) == COLLECT_KEYS and seen["event_image"] is None, seen)
    hidden_code = rpc("get_invite_code", {"p_event_id": hidden}, host)[1]
    row = v3(hidden_code)
    check("a standalone collection is never an invite's deposit", no_deposit(row), row)

    # Local stack only: the API can't set a deadline in the past, or (since #334) let a guest run a new
    # collection, so both are written with psql
    if urllib.parse.urlparse(URL).hostname in ("127.0.0.1", "localhost") and urllib.parse.urlparse(os.environ.get("SUPABASE_DB_URL", "")).hostname in ("127.0.0.1", "localhost"):
        def sql(statement):
            subprocess.check_output(["psql", os.environ["SUPABASE_DB_URL"], "-XAtq", "-v", "ON_ERROR_STOP=1", "-c", statement])

        ev, code = link_event("passed deadline")
        cid, _ = deposit(ev)
        row = v3(code)
        check("a deposit before its deadline shows", row.get("collect_cents") == 2000, row)
        sql(f"update public.collections set deadline = now() - interval '1 minute' where id = '{cid}'")
        row = v3(code)
        check("a passed deadline shows no deposit", no_deposit(row), row)

        ev, code = link_event("someone else's collection")
        cid, _ = deposit(ev)
        check("the host's own collection shows first", v3(code).get("collect_cents") == 2000, v3(code))
        sql(f"update public.collections set organiser_id = '{GUEST_ID}' where id = '{cid}'")
        row = v3(code)
        check("a collection run by someone else shows no deposit", no_deposit(row), row)
finally:
    for event_id in link_events:
        status, body = rpc("delete_event", {"p_event_id": event_id}, host)
        if status >= 400:
            check("the preview checks clean up their events", False, (event_id, status, body))

# #150: App Review's demo accounts and real ones never meet. is_demo can't be set over the API.
print("Demo accounts (#150)")
for who, uid, token in (("yourself", STRANGER_ID, stranger), ("someone else", HOST_ID, stranger)):
    status, body = request("PATCH", f"/rest/v1/profiles?id=eq.{uid}", token, {"is_demo": True})
    check(f"can't set is_demo on {who}", status == 403 and "permission denied" in str(body), (status, body))
status, body = request("POST", "/rest/v1/profiles", stranger, {"id": STRANGER_ID, "is_demo": True})
check("can't insert a profile with is_demo", status == 403 and "permission denied" in str(body), (status, body))
status, body = get("profiles", stranger, f"id=eq.{STRANGER_ID}&select=is_demo")
check("can't read is_demo", status == 403, (status, body))

# Flagging an account takes the service key or SQL, so the rest is local only
if urllib.parse.urlparse(os.environ.get("SUPABASE_DB_URL", "")).hostname in ("127.0.0.1", "localhost") and urllib.parse.urlparse(URL).hostname in ("127.0.0.1", "localhost"):
    def psql(statement):
        return subprocess.check_output(["psql", os.environ["SUPABASE_DB_URL"], "-XAtq", "-v", "ON_ERROR_STOP=1", "-c", statement], text=True).strip()

    def apart(result):
        status, body = result
        return status >= 400 and isinstance(body, dict) and body.get("hint") == "not_for_account"

    def party(owner, title):
        eid = str(uuid.uuid4())
        status, body = rpc("create_event", {"p_event": {"id": eid, "title": title, "date": iso(72), "address": "Test St"}}, owner)
        check(f"can create {title}", status == 200, (status, body))
        return eid, rpc("get_invite_code", {"p_event_id": eid}, owner)[1]

    def money_link(owner, title):
        rpc("set_payid", {"p_value": HOST_PAYID}, owner)
        status, cid = rpc("create_standalone_collection", {"p_title": title, "p_per_person_cents": 2000, "p_min_people": 1, "p_deadline": iso(48)}, owner)
        check(f"can create {title}", status == 200, (status, cid))
        _, seen = rpc("get_collection", {"p_id": cid}, owner)
        return cid, seen["link_code"]

    demo_ids = f"'{STRANGER_ID}', '{JOINER_ID}'"
    psql(f"update public.profiles set is_demo = true where id in ({demo_ids})")
    demo_events, real_events = [], []
    try:
        real_event, real_code = party(host, "RLS temp event: real")
        real_events.append(real_event)
        demo_event, demo_code = party(stranger, "RLS temp event: demo")
        demo_events.append(demo_event)
        result = rpc("accept_invite", {"p_code": real_code}, stranger)
        check("a demo account can't join a real event by link", apart(result), result)
        result = rpc("accept_invite", {"p_code": demo_code}, guest)
        check("a real account can't join a demo event by link", apart(result), result)
        status, body = rpc("accept_invite", {"p_code": demo_code}, joiner)
        check("a demo account can join a demo event", status == 200, (status, body))
        for label, token, other, eid in (("demo", stranger, HOST_ID, demo_event), ("real", host, STRANGER_ID, real_event)):
            status, body = rpc("invite_people", {"p_event_id": eid, "p_user_ids": [other]}, token)
            check(f"a {label} host can't invite the other side", status == 200 and body["invited"] == [], (status, body))
        for label, token, eid in (("real", guest, demo_event), ("demo", stranger, real_event)):
            status, rows = get("events", token, f"id=eq.{eid}&select=id")
            check(f"a {label} account can't see the other side's event", status == 200 and rows == [], (status, rows))
        for label, token, uid in (("real", guest, STRANGER_ID), ("demo", stranger, GUEST_ID)):
            status, rows = get("profiles", token, f"id=eq.{uid}&select=id")
            check(f"a {label} account can't see the other side's profile", status == 200 and rows == [], (status, rows))

        for label, owner, other in (("demo", stranger, guest), ("real", host, joiner)):
            cid, ccode = money_link(owner, f"RLS temp event: {label} money")
            (demo_events if label == "demo" else real_events).append(rpc("get_collection", {"p_id": cid}, owner)[1]["event_id"])
            result = rpc("request_to_join", {"p_code": ccode}, other)
            check(f"nobody from the other side can ask to join a {label} collection", apart(result), result)
            status, seen = rpc("get_collection", {"p_id": cid}, other)
            check(f"...or see it", status >= 400 or seen is None, (status, seen))

        # The triggers hold even for a write that skips the functions
        for table, columns, values in (("rsvps", "event_id, user_id, status", f"'{real_event}', '{STRANGER_ID}', 'invited'"),
                                       ("obligations", "event_id, host_id, guest_id, amount_cents, reason", f"'{demo_event}', '{STRANGER_ID}', '{GUEST_ID}', 500, 'x'")):
            tried = subprocess.run(["psql", os.environ["SUPABASE_DB_URL"], "-XAtq", "-c", f"insert into public.{table} ({columns}) values ({values})"], capture_output=True, text=True)
            check(f"no direct {table} row can join the two sides", "open to your account" in tried.stderr, tried.stderr)

        psql(f"insert into public.notifications (user_id, type, event_id, data) values ('{JOINER_ID}', 'rsvp_reminder', '{demo_event}', '{{}}'), ('{GUEST_ID}', 'rsvp_reminder', '{real_event}', '{{}}')")
        queued = lambda eid: psql(f"select count(*) from private.email_outbox o join public.notifications n on n.id = o.notification_id where n.event_id = '{eid}'")
        check("nothing is queued to email a demo account", queued(demo_event) == "0", queued(demo_event))
        check("...while a real account's is queued", queued(real_event) == "1", queued(real_event))
    finally:
        rpc("remove_payid", {}, stranger)  # Sam starts and ends without one
        for owner, ids in ((stranger, demo_events), (host, real_events)):
            for eid in ids:
                rpc("delete_event", {"p_event_id": eid}, owner)
        psql(f"update public.profiles set is_demo = false where id in ({demo_ids})")

print("Test clean-up (the Activity items these tests caused)")
TEST_TITLE = re.compile(r"^(RLS temp event|No PayID party|Pledge test: |Album test: |Chat image test|Address gating test)")


def notes(token):
    _, rows = get("notifications", token, "select=id,data,created_at")
    return rows if isinstance(rows, list) else []


def from_tests(n):
    return bool(TEST_TITLE.match(n["data"].get("title") or "")) or n["created_at"] >= RUN_STARTED


def kept(token):
    return sorted(n["id"] for n in notes(token) if not from_tests(n))


check("the tests left Activity items for the seed accounts", any(from_tests(n) for n in notes(guest)))
before = {who: kept(token) for who, token in (("host", host), ("guest", guest))}
for token in (host, guest, joiner, stranger):
    status, body = rpc("clear_test_notifications", {"p_since": RUN_STARTED}, token)
    if status != 200:
        check("a test account can clear its test Activity items", False, (status, body))
check("no test Activity items are left", not any(from_tests(n) for t in (host, guest, joiner, stranger) for n in notes(t)))
check("Activity items from before the run are kept", before == {"host": kept(host), "guest": kept(guest)})
status, body = rpc("clear_test_notifications", {"p_since": RUN_STARTED})
check("logged-out visitors can't call clear_test_notifications", denied(status), (status, body))

# J8 (#322): the Money tab's totals count collections, so get_my_dues must list collect shares,
# to the two people in them only
print("Money tab: collect shares are in get_my_dues")
status, body = request("POST", "/rest/v1/events?select=id", host,
                       {"host_id": HOST_ID, "title": "RLS temp event: collect dues", "date": iso(72), "address": "Test St"},
                       {"Prefer": "return=representation"})
cd_event = body[0]["id"] if status == 201 else None
cd_code = get("event_invites", host, f"event_id=eq.{cd_event}&select=code")[1][0]["code"] if cd_event else None
if cd_event:
    rpc("accept_invite", {"p_code": cd_code}, guest)
    rsvp(cd_event, GUEST_ID, guest, "yes")
    deposit = {"p_event_id": cd_event, "p_title": "RLS dues deposit", "p_per_person_cents": 2000,
               "p_min_people": 1, "p_deadline": iso(48)}
    status, body = rpc("create_collection", deposit, guest)
    check("a Going guest can't collect money before the event (only the host)",
          denied(status) and "Only the host" in str(body), (status, body))
    status, cd_coll = rpc("create_collection", deposit, host)
    status, cd_debt = rpc("join_collection", {"p_id": cd_coll}, guest)
    check("Gary joins a collection for the dues check", status == 200 and isinstance(cd_debt, str), (status, cd_debt))
    def collect_dues(token):
        status, rows = rpc("get_my_dues", {"p_event_id": cd_event}, token)
        return [r for r in rows if r.get("obligation_id") == cd_debt] if status == 200 and isinstance(rows, list) else ("error", status, rows)
    mine = collect_dues(guest)
    check("Gary's dues list his collect share as one he owes", isinstance(mine, list) and len(mine) == 1
          and mine[0]["kind"] == "collect" and mine[0]["direction"] == "owe" and mine[0]["amount_cents"] == 2000, mine)
    theirs = collect_dues(host)
    check("Hannah's dues list it as owed to her", isinstance(theirs, list) and len(theirs) == 1 and theirs[0]["direction"] == "owed", theirs)
    check("Sam's dues don't list it", collect_dues(stranger) == [], collect_dues(stranger))
    check("Jo's dues don't list it", collect_dues(joiner) == [], collect_dues(joiner))
    # A paid share being refunded is no longer owed to the organiser: it drops out of both lists
    rpc("claim_paid", {"p_obligation_id": cd_debt}, guest)
    check("a reported collect share still counts", len(collect_dues(guest)) == 1, collect_dues(guest))
    status, body = request("PATCH", f"/rest/v1/obligations?id=eq.{cd_debt}", host, {"refund_refused_at": iso(0)})
    check("not even the person owed can write a refusal directly", denied(status), (status, body))
    status, body = rpc("cancel_collection", {"p_id": cd_coll}, host)
    check("cancelling flags the paid share for a refund", status in (200, 204), (status, body))
    check("a share with a refund asked for is out of Gary's dues", collect_dues(guest) == [], collect_dues(guest))
    check("...and out of Hannah's", collect_dues(host) == [], collect_dues(host))
    status, body = rpc("mark_refunded", {"p_obligation_id": cd_debt}, host)
    check("...and stays out once it's refunded", status in (200, 204) and collect_dues(guest) == [], (status, body, collect_dues(guest)))
    request("DELETE", f"/rest/v1/events?id=eq.{cd_event}", host)
else:
    check("host can create the event for the collect dues check", False)
status, body = rpc("get_my_dues", {})
check("logged-out visitors can't call get_my_dues", denied(status), (status, body))

# ---------------------------------------------------------------------------
# #561: report a message, photo or person; hide a person for yourself
print("Report and hide")


def report(token, kind, target, event_id, type_="spam", note=None):
    return rpc("report_item", {"p_kind": kind, "p_target": target, "p_event": event_id, "p_type": type_, "p_note": note}, token)


def refused_with(result, hint):
    status, body = result
    return denied(status) and isinstance(body, dict) and body.get("hint") == hint


def ok(result):
    return result[0] in (200, 204)


def my_chat(token, event_id):
    return next((r for r in rpc("get_my_chats", {}, token)[1] if r["event_id"] == event_id), {})


er, code_r = make_event("RLS temp event: reports", start_in_hours=48, mode="none")
temp_events.append(er)
if er:
    for token, uid_ in ((guest, GUEST_ID), (joiner, JOINER_ID)):
        rpc("accept_invite", {"p_code": code_r}, token)
        rsvp(er, uid_, token, "yes")
    first = post_message(er, GUEST_ID, guest, content="first")[1][0]["id"]
    mine = post_message(er, HOST_ID, host, content="from Hannah")[1][0]["id"]
    bad = post_message(er, JOINER_ID, joiner, content="rude words")[1][0]["id"]
    photo, status, body = add_photo(er, HOST_ID, host)
    check("a photo to report", status == 200, (status, body))

    status, body = report(guest, "message", bad, er, "hate", "  Not ok  ")
    check("a guest can report a message", ok((status, body)), (status, body))
    check("...only once", refused_with(report(guest, "message", bad, er), "already_reported"))
    check("a guest can report a photo", ok(report(guest, "photo", photo, er, "nudity")))
    check("a guest can report a person", ok(report(guest, "person", HOST_ID, er)))
    check("...only once for that event", refused_with(report(guest, "person", HOST_ID, er), "already_reported"))
    status, body = rpc("get_my_reports", {"p_event": er}, guest)
    check("you see your own reports there", status == 200 and sorted((r["kind"], r["target_id"]) for r in body)
          == sorted([("message", bad), ("photo", photo), ("person", HOST_ID)]), (status, body))
    status, body = rpc("get_my_reports", {"p_event": er}, host)
    check("...and nobody else's, not even the host", status == 200 and body == [], (status, body))
    for who, token in (("the reporter", guest), ("the host", host), ("a stranger", stranger), ("a signed-out visitor", None)):
        status, body = get("reports", token)
        check(f"{who} can't read the reports table", denied(status), (status, body))
    status, body = request("POST", "/rest/v1/reports", guest, {"reporter_id": GUEST_ID, "kind": "person", "target_id": HOST_ID,
                           "event_id": er, "reported_id": HOST_ID, "type": "spam", "reported_is_host": True})
    check("nobody writes reports directly", denied(status), (status, body))
    status, body = patch("reports", f"reporter_id=eq.{GUEST_ID}", {"type": "other"}, guest)
    check("...or changes one", denied(status), (status, body))

    check("you can't report your own message", refused_with(report(guest, "message", first, er), "own_item"))
    check("...or yourself", refused_with(report(guest, "person", GUEST_ID, er), "own_item"))
    check("a note over 500 characters is refused", denied(report(joiner, "message", mine, er, note="x" * 501)[0]))
    check("an unknown type is refused", denied(report(joiner, "message", mine, er, "rude")[0]))
    check("a stranger can't report a message they can't see", refused_with(report(stranger, "message", bad, er), "cant_report"))
    check("...nor a photo", refused_with(report(stranger, "photo", photo, er), "cant_report"))
    check("...nor a person", refused_with(report(stranger, "person", HOST_ID, er), "cant_report"))
    check("...and learns nothing from one that doesn't exist", refused_with(report(stranger, "message", str(uuid.uuid4()), er), "cant_report"))
    check("a signed-out visitor can't report", denied(report(None, "person", HOST_ID, er)[0]))
    check("you can't report a message as part of another event", refused_with(report(guest, "message", mine, SEED_EVENT), "cant_report"))
    check("someone who isn't on the event can't be reported there", refused_with(report(guest, "person", STRANGER_ID, er), "cant_report"))
    status, poll = rpc("create_poll", {"p_event_id": er, "p_question": "Where?", "p_options": ["a", "b"]}, host)
    check("a poll card can't be reported", status == 200 and refused_with(report(guest, "message", poll, er), "cant_report"), (status, poll))
    rsvp(er, JOINER_ID, joiner, "no")
    check("someone who said Can't go can't report a message", refused_with(report(joiner, "message", mine, er), "cant_report"))
    check("...or a photo", refused_with(report(joiner, "photo", photo, er), "cant_report"))
    check("...but can report a person, as they still see who's going", ok(report(joiner, "person", HOST_ID, er)))

    # Hide
    check("you can hide someone you share an event with", ok(rpc("hide_person", {"p_user": JOINER_ID}, guest)))
    check("...twice is fine", ok(rpc("hide_person", {"p_user": JOINER_ID}, guest)))
    check("you can't hide yourself", refused_with(rpc("hide_person", {"p_user": GUEST_ID}, guest), "cant_hide"))
    check("you can't hide someone you share nothing with", refused_with(rpc("hide_person", {"p_user": GUEST_ID}, stranger), "cant_hide"))
    check("a signed-out visitor can't hide anyone", denied(rpc("hide_person", {"p_user": GUEST_ID})[0]))
    status, body = rpc("get_hidden_people", {}, guest)
    check("you see who you hid", status == 200 and [(r["user_id"], r["full_name"]) for r in body] == [(JOINER_ID, "Jo Joiner")], (status, body))
    for who, token in (("the hidden person", joiner), ("the host", host)):
        status, body = rpc("get_hidden_people", {}, token)
        check(f"{who} doesn't", status == 200 and body == [], (status, body))
        status, body = get("hidden_people", token)
        check(f"...and {who} can't read the table", denied(status), (status, body))
    rpc("unhide_person", {"p_user": JOINER_ID}, joiner)
    check("nobody else can undo it", len(rpc("get_hidden_people", {}, guest)[1]) == 1)
    check("a signed-out visitor can't call unhide, get or my reports",
          all(denied(rpc(fn, args)[0]) for fn, args in (("unhide_person", {"p_user": JOINER_ID}), ("get_hidden_people", {}),
                                                        ("get_my_reports", {"p_event": er}))))
    status, rows = get("chat_messages", guest, f"id=eq.{bad}&select=id")
    check("a hidden and reported message stays readable", status == 200 and len(rows) == 1, (status, rows))
    status, rows = get("photos", guest, f"id=eq.{photo}&select=id")
    check("...and so does a reported photo", status == 200 and len(rows) == 1, (status, rows))

    # The Chats list: Jo is hidden from Gary. Jo said Can't go, so comes back to post.
    rsvp(er, JOINER_ID, joiner, "yes")
    latest = post_message(er, JOINER_ID, joiner, content="latest from Jo")[1][0]["id"]
    seen = my_chat(guest, er)
    check("the Chats list skips a hidden person's messages", seen.get("last_sender_id") == HOST_ID, seen)
    unread_hidden = seen.get("unread")
    check("...but not for anyone else", my_chat(host, er).get("last_message") == "latest from Jo", my_chat(host, er))
    rpc("unhide_person", {"p_user": JOINER_ID}, guest)
    check("unhiding twice is fine", ok(rpc("unhide_person", {"p_user": JOINER_ID}, guest)))
    seen = my_chat(guest, er)
    check("unhidden, their messages are back, except the reported one",
          seen.get("last_message") == "latest from Jo" and seen.get("unread") == unread_hidden + 1, (unread_hidden, seen))
    report(guest, "message", latest, er)
    seen = my_chat(guest, er)
    check("the Chats list skips a reported message", seen.get("last_sender_id") == HOST_ID and seen.get("unread") == unread_hidden, (unread_hidden, seen))

    if urllib.parse.urlparse(os.environ.get("SUPABASE_DB_URL", "")).hostname in ("127.0.0.1", "localhost"):
        def sql(query):
            return subprocess.check_output(["psql", os.environ["SUPABASE_DB_URL"], "-XAtq", "-v", "ON_ERROR_STOP=1", "-c", query], text=True).strip()
        kept = f"select content, note, serious, reported_is_host, reported_id from public.reports where target_id = '{bad}'"
        check("the report keeps a copy, marked serious", sql(kept) == f"rude words|Not ok|t|f|{JOINER_ID}", sql(kept))
        check("a reported host is marked, and a photo keeps its path",
              sql(f"select reported_is_host, image_path like '%{photo}.jpg' from public.reports where target_id = '{photo}'") == "t|t")
        limit = f"private.rate_limits where key = 'report:{GUEST_ID}'"
        sql(f"update private.rate_limits set hits = 20 where key = 'report:{GUEST_ID}'")
        check("reports are limited to 20 an hour", refused_with(report(guest, "person", JOINER_ID, er), "rate_limited"))
        sql(f"delete from {limit}")
        rpc("delete_event", {"p_event_id": er}, host)
        check("a report outlives its event", get("events", host, f"id=eq.{er}&select=id")[1] == []
              and sql(kept) == f"rude words|Not ok|t|f|{JOINER_ID}", sql(kept))
        sql(f"delete from public.reports where event_id = '{er}'")  # leaves no test reports behind

ZERO_UUID = "00000000-0000-0000-0000-000000000000"
# #96: a link or a forwarded email alone never authorizes a money action; it takes a session
print("Money actions need a signed-in person")
for fn, args in (("claim_paid", {"p_obligation_id": ZERO_UUID}), ("confirm_received", {"p_obligation_id": ZERO_UUID}),
                 ("dispute_payment", {"p_obligation_id": ZERO_UUID}), ("refuse_refund", {"p_obligation_id": ZERO_UUID}),
                 ("mark_refunded", {"p_obligation_id": ZERO_UUID}), ("confirm_receipt_share", {"p_receipt_id": ZERO_UUID, "p_expected_cents": 100})):
    status, body = rpc(fn, args)
    check(f"logged-out visitors can't call {fn}", denied(status), (status, body))

# ---------------------------------------------------------------------------
# #564: the wya team blocks an account from the SQL Editor. Needs psql, so local stack only
if urllib.parse.urlparse(os.environ.get("SUPABASE_DB_URL", "")).hostname in ("127.0.0.1", "localhost"):
    print("Blocking an account from all of wya")

    def sql(statement):
        done = subprocess.run(["psql", os.environ["SUPABASE_DB_URL"], "-XAtq", "-v", "ON_ERROR_STOP=1", "-c", statement],
                              capture_output=True, text=True)
        return done.returncode == 0, (done.stdout + done.stderr).strip()

    for role in ("anon", "authenticated"):
        for fn in ("private.block_account(uuid)", "private.unblock_account(uuid)"):
            got = sql(f"select has_function_privilege('{role}', '{fn}', 'execute')")
            check(f"{role} can't run {fn.split('(')[0]}", got == (True, "f"), got)
    # The guest has chat, RSVPs and notifications, so a refusal means something
    token = login("guest@wya.test")
    credentials = {"email": "guest@wya.test", "password": PASSWORD}
    published = "select schemaname || '.' || tablename from pg_publication_tables where pubname = 'supabase_realtime' "
    got = sql(published + "and not exists (select 1 from pg_policies p where p.schemaname = pg_publication_tables.schemaname "
              "and p.tablename = pg_publication_tables.tablename and p.permissive = 'RESTRICTIVE' "
              "and p.policyname = 'Blocked accounts get nothing')")
    check("every table Realtime sends refuses a blocked account", got == (True, ""), got)

    def seen():
        # Straight to row-level security, as Realtime asks it: no PostgREST, so no pre-request
        claims = json.dumps({"sub": GUEST_ID, "role": "authenticated"})
        return sql(f"begin; set local role authenticated; select set_config('request.jwt.claims', '{claims}', true); "
                   "select count(*) > 0 from public.chat_messages; rollback")

    def files():
        status, body = request("POST", "/storage/v1/object/list/avatars", token, {"prefix": GUEST_ID})
        return [f["name"] for f in body] if status == 200 else (status, body)

    def remove(path):
        return request("DELETE", "/storage/v1/object/avatars", token, {"prefixes": [path]})

    kept, late = f"{GUEST_ID}/block-{uuid.uuid4()}.jpg", f"{GUEST_ID}/block-{uuid.uuid4()}.jpg"
    check("before the block, the guest uploads", upload_bytes("avatars", kept, token, JPEG, "image/jpeg") == 200)
    check("...and reads chat under row-level security", seen()[1].endswith("t"), seen())
    try:
        done = sql(f"select private.block_account('{GUEST_ID}')")
        check("the team can block an account", done[0], done)
        status, body = get("profiles", token, "select=id")
        check("a token issued before the block reads no table", status == 403 and body.get("hint") == "account_blocked", (status, body))
        status, body = rpc("get_my_phone", {}, token)
        check("...and calls no function", status == 403 and body.get("hint") == "account_blocked", (status, body))
        check("...and uploads nothing", upload_bytes("avatars", late, token, JPEG, "image/jpeg") >= 400)
        check("...and reads no file", files() == [], files())
        status, body = request("POST", f"/storage/v1/object/sign/avatars/{kept}", token, {"expiresIn": 60})
        check("...and signs no file link", status >= 400, (status, body))
        status, body = remove(kept)
        check("...and deletes nothing", status >= 400 or body == [], (status, body))
        got = seen()
        check("...and Realtime's question, may they see this row, is no", got[1].endswith("f"), got)
        status, body = request("POST", "/auth/v1/token?grant_type=password", body=credentials)
        check("a blocked account can't sign in", status == 400 and body.get("error_code") == "user_banned", (status, body))
        got = sql(f"select count(*) from auth.sessions where user_id = '{GUEST_ID}'")
        check("its sessions are ended", got == (True, "0"), got)
        status, body = get("profiles", login("host@wya.test"), "select=id")
        check("everyone else carries on", status == 200 and body, (status, body))
        status, body = rpc("get_invite_preview", {"p_code": "seedinvite"})
        check("and so do signed-out visitors", status == 200 and body, (status, body))
        if os.environ.get("WYA_SUPABASE_SERVICE_KEY"):
            key = os.environ["WYA_SUPABASE_SERVICE_KEY"]
            status, body = request("GET", "/rest/v1/profiles?select=id&limit=1", key, headers={"apikey": key})
            check("and the server's own key", status == 200 and body, (status, body))
    finally:
        done = sql(f"select private.unblock_account('{GUEST_ID}')")
    check("the team can unblock it", done[0], done)
    status, body = get("profiles", token, "select=id")
    check("unblocked, the same token reads again", status == 200 and body, (status, body))
    status, body = rpc("get_my_phone", {}, token)
    check("...calls functions", status == 200, (status, body))
    check("...uploads", upload_bytes("avatars", late, token, JPEG, "image/jpeg") == 200)
    check("...reads its files", kept.split("/")[1] in files(), files())
    check("...is seen by row-level security", seen()[1].endswith("t"), seen())
    for path in (kept, late):
        status, body = remove(path)
        check("...and deletes", status == 200 and len(body) == 1, (status, body))
    status, body = request("POST", "/auth/v1/token?grant_type=password", body=credentials)
    check("an unblocked account signs in again", status == 200, (status, body))
    got = sql(f"begin; update auth.users set email = 'deleted-x@deleted.invalid' where id = '{GUEST_ID}'; "
              f"select private.unblock_account('{GUEST_ID}'); rollback")
    check("unblocking never lifts a deleted account's ban", not got[0] and "No account to unblock" in got[1], got)

# ---------------------------------------------------------------------------
# #563: a text message with a blocked word is refused
print("Blocked words in chat")


def say(text, **extra):
    return request("POST", "/rest/v1/chat_messages", guest, {"event_id": SEED_EVENT, "user_id": GUEST_ID, "content": text, **extra},
                   {"Prefer": "return=representation"})


guest = login("guest@wya.test")
sent = []
for text in ("faggot", "you FAGGOT!", "what a (Wetback)...", "kiddie-porn", "child  porn"):
    status, body = say(text)
    check(f"refused: {text!r}", status == 400 and body.get("message") == "blocked_word", (status, body))
status, body = say("towelhead", kind="image", image_path=f"chat/{GUEST_ID}/caption.jpg")
check("a caption is checked too", status == 400 and body.get("message") == "blocked_word", (status, body))
for text in ("Scunthorpe away game, who's keen?", "bloody oath mate, that was shit", "snigger all you like, I'm bringing the esky",
             "Pakistan v Australia at the MCG", "spare some gobbledygook", "there's a chink in the plan, no spic and span house",
             "fire retardant tablecloth", "wog flu, can't make it"):
    status, body = say(text)
    check(f"sent: {text!r}", status == 201, (status, body))
    if status == 201:
        sent.append(body[0]["id"])
for i in sent:
    request("DELETE", f"/rest/v1/chat_messages?id=eq.{i}", guest)
for token in (None, guest):
    who = "signed-in people" if token else "signed-out visitors"
    status, body = request("GET", "/rest/v1/blocked_words?select=word", token)
    check(f"{who} can't read the list", denied(status), (status, body))
if urllib.parse.urlparse(os.environ.get("SUPABASE_DB_URL", "")).hostname in ("127.0.0.1", "localhost"):
    open_to = subprocess.check_output(["psql", os.environ["SUPABASE_DB_URL"], "-XAtq", "-v", "ON_ERROR_STOP=1", "-c",
        "select r || ' ' || p from unnest(array['anon', 'authenticated']) r, unnest(array['select', 'insert', 'update', 'delete']) p "
        "where has_table_privilege(r, 'private.blocked_words', p)"], text=True).strip()
    check("no client role has any right on the list", open_to == "", open_to)

print()
if failures:
    print(f"{len(failures)} check(s) failed")
    sys.exit(1)
print("All access-control checks passed")
