"""Use a disposable Postgres database via TEST_DATABASE_URL."""
import hashlib
import os
import subprocess
import sys
import unittest
from unittest.mock import patch

import psycopg
from fastapi.testclient import TestClient
from api import index


@unittest.skipUnless(os.environ.get("TEST_DATABASE_URL"), "needs isolated PostgreSQL")
class Progress(unittest.TestCase):
    def test_revision_isolation_and_expiry(self):
        url = "/api/progress"
        headers = {"Origin": "http://localhost:3000"}
        with (
            patch.dict(os.environ, DATABASE_URL=os.environ["TEST_DATABASE_URL"]),
            patch.object(index, "production", False),
            TestClient(index.app, headers=headers) as a,
            TestClient(index.app, headers=headers) as b,
        ):
            self.assertEqual(a.put(url, json={}).status_code, 401)
            first = a.get(url).json()
            saved = dict(first, totalCoins=12)
            self.assertEqual(a.put(url, json=saved).json(), {"revision": 1})
            self.assertEqual(a.put(url, json=saved).status_code, 409)
            self.assertEqual(a.delete(url, headers={"If-Match": "0"}).status_code, 409)
            self.assertEqual(b.get(url).json(), first)
            self.assertEqual(a.get(url).json(), dict(saved, revision=1))
            key = hashlib.sha256(a.cookies[index.cookie].encode()).hexdigest()
            with index.database() as db:
                db.execute("UPDATE buggy_saves SET last_seen=now()-interval '366 days' WHERE player=%s", (key,))
            try:
                report = subprocess.check_output([sys.executable, "checks/expired.py"], text=True)
                self.assertRegex(report, r"[1-9][0-9]* inactive")
                self.assertEqual(a.put(url, json=dict(saved, revision=1)).status_code, 409)
                self.assertEqual(a.get(url).json(), first)
                self.assertNotEqual(hashlib.sha256(a.cookies[index.cookie].encode()).hexdigest(), key)
            finally:
                with index.database() as db:
                    count = db.execute("DELETE FROM buggy_saves WHERE player=%s", (key,)).rowcount
                    self.assertEqual(count, 1)
            self.assertEqual(a.put(url, json=saved).status_code, 200)
            self.assertEqual(a.delete(url, headers={"If-Match": "1"}).status_code, 200)
            self.assertEqual(a.get(url).json(), first)
            with patch.object(index, "database", side_effect=psycopg.OperationalError()):
                self.assertEqual(a.get(url).status_code, 503)
