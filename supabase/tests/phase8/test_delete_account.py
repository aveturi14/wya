#!/usr/bin/env python3
"""delete_my_account (#55, #41), on throwaway accounts. Never run it with a seed account.

    python3 -I supabase/tests/phase8/test_delete_account.py     (wya-dev only; reads .env)
"""
import json, pathlib, secrets, sys, urllib.error, urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[3]
env = dict(l.split("=", 1) for l in (ROOT / ".env").read_text().splitlines() if "=" in l and not l.startswith("#"))
URL = env["EXPO_PUBLIC_SUPABASE_URL"].strip('"')
KEY = env["EXPO_PUBLIC_SUPABASE_ANON_KEY"].strip('"')
assert "gvfcjxldokhodgnmmqar" in URL, "only runs against wya-dev"
failed = []


def call(path, body=None, token=None, method=None):
    req = urllib.request.Request(URL + path, None if body is None else json.dumps(body).encode(),
                                 {"apikey": KEY, "Authorization": f"Bearer {token or KEY}", "Content-Type": "application/json"},
                                 method=method)
    try:
        with urllib.request.urlopen(req) as r:
            return r.status, json.loads(r.read() or "null")
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()


def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  {detail}"))
    ok or failed.append(name)


email, password = f"delete-{secrets.token_hex(4)}@wya.test", secrets.token_urlsafe(18)
status, body = call("/auth/v1/signup", {"email": email, "password": password, "data": {"full_name": "Temp Person"}})
assert status == 200, (status, body)
token, uid = body["access_token"], body["user"]["id"]

status, body = call("/rest/v1/rpc/delete_my_account", {})
check("logged-out visitors can't call it", status in (401, 403, 404), (status, body))
status, body = call("/rest/v1/events", {"title": "temp", "date": "2099-01-01T00:00:00Z", "host_id": uid}, token)
if status in (200, 201, 204):
    status, body = call("/rest/v1/rpc/delete_my_account", {}, token)
    check("refused while hosting an upcoming event", status == 400 and "has_upcoming_events" in str(body), (status, body))
    call(f"/rest/v1/events?host_id=eq.{uid}", token=token, method="DELETE")
else:
    check("could create a temp event", False, (status, body))

status, body = call("/rest/v1/rpc/delete_my_account", {}, token)
check("deletes the account", status in (200, 204), (status, body))
status, rows = call(f"/rest/v1/profiles?id=eq.{uid}&select=full_name,avatar_url,phone", token=token)
check("the profile reads Deleted user", rows == [{"full_name": "Deleted user", "avatar_url": None, "phone": None}], (status, rows))
status, body = call("/auth/v1/token?grant_type=password", {"email": email, "password": password})
check("the old sign-in no longer works", status == 400, (status, body))

sys.exit(1 if failed else 0)
