"""
SkinSense AI - SQLite Database & Secure Authentication Test Suite
Tests:
Test 1: Registration of new user -> SQLite record verified -> Login with correct credentials -> SUCCESS
Test 2: Correct email + wrong password -> LOGIN FAILS (401 Unauthorized)
Test 3: Wrong email + password -> LOGIN FAILS (401 Unauthorized)
Test 4: Non-existent user -> LOGIN FAILS (401 Unauthorized)
Test 5: Protected API without token / with invalid token -> FAILS (401 Unauthorized)
Test 6: User A accesses their own data -> SUCCESS
Test 7: User A attempts to access User B's private data -> FAILS (403 Forbidden data isolation)
"""
import sys
import uuid
import httpx
import sqlite3
from pathlib import Path

BASE_URL = "http://127.0.0.1:8000/api/v1"
DB_PATH = Path(__file__).resolve().parent / "skinsense.db"


def test_sqlite_auth():
    print("=" * 60)
    print("STARTING SKINSENSE AI SQLITE & AUTH VERIFICATION SUITE")
    print("=" * 60)

    client = httpx.Client(base_url=BASE_URL, timeout=10.0)

    # -------------------------------------------------------------------------
    # TEST 1: Register new user -> SQLite record created -> Login -> SUCCESS
    # -------------------------------------------------------------------------
    print("\n[TEST 1] Register new user -> SQLite record -> Login with correct credentials")
    unique_suffix = str(uuid.uuid4())[:8]
    user_a_email = f"user_a_{unique_suffix}@example.com"
    user_a_password = "SecurePassword@2026!"
    user_a_name = "User Alpha"

    reg_payload = {
        "full_name": user_a_name,
        "email": user_a_email,
        "password": user_a_password,
    }
    reg_res = client.post("/auth/register", json=reg_payload)
    assert reg_res.status_code == 201, f"Expected 201 Created, got {reg_res.status_code}: {reg_res.text}"
    reg_data = reg_res.json()
    user_a_id = reg_data["user"]["id"]
    token_a = reg_data["access_token"]
    print(f" -> Registration succeeded for {user_a_email} (ID: {user_a_id})")
    assert token_a, "Missing access_token in registration response"

    # Verify directly in SQLite database
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute("SELECT id, name, email, password_hash FROM users WHERE email = ?", (user_a_email,))
    db_row = cursor.fetchone()
    conn.close()

    assert db_row is not None, "User record was not found in SQLite users table!"
    assert db_row[0] == user_a_id, "User ID in SQLite mismatch!"
    assert db_row[3].startswith("$2b$") or db_row[3].startswith("$2a$"), "Password was NOT hashed with bcrypt!"
    assert user_a_password not in db_row[3], "Plain-text password leak in database!"
    print(f" -> SQLite verification PASS: bcrypt hash stored securely ({db_row[3][:18]}...)")

    # Now login with the correct credentials
    login_res = client.post("/auth/login", json={"email": user_a_email, "password": user_a_password})
    assert login_res.status_code == 200, f"Expected 200 OK, got {login_res.status_code}: {login_res.text}"
    login_data = login_res.json()
    assert login_data["user"]["email"] == user_a_email
    assert login_data["access_token"]
    print(" -> Login with correct credentials: PASS (Status 200 OK, valid JWT returned)")

    # -------------------------------------------------------------------------
    # TEST 2: Correct email + wrong password -> LOGIN MUST FAIL
    # -------------------------------------------------------------------------
    print("\n[TEST 2] Correct email + WRONG password")
    bad_pwd_res = client.post("/auth/login", json={"email": user_a_email, "password": "WrongPassword123!"})
    assert bad_pwd_res.status_code == 401, f"Expected 401 Unauthorized, got {bad_pwd_res.status_code}"
    err_msg = bad_pwd_res.json().get("detail", "")
    assert "Invalid email or password." in err_msg, f"Unexpected message: {err_msg}"
    print(f" -> Wrong password correctly rejected: PASS (401 Unauthorized: '{err_msg}')")

    # -------------------------------------------------------------------------
    # TEST 3: Wrong email + password -> LOGIN MUST FAIL
    # -------------------------------------------------------------------------
    print("\n[TEST 3] Wrong email + password")
    wrong_email_res = client.post("/auth/login", json={"email": "wrong.format.user@example.com", "password": user_a_password})
    assert wrong_email_res.status_code == 401, f"Expected 401 Unauthorized, got {wrong_email_res.status_code}"
    print(f" -> Wrong email correctly rejected: PASS (401 Unauthorized)")

    # -------------------------------------------------------------------------
    # TEST 4: Non-existent user -> LOGIN MUST FAIL
    # -------------------------------------------------------------------------
    print("\n[TEST 4] Completely non-existent user email")
    ghost_email = f"ghost_user_{uuid.uuid4()}@doesnotexist.com"
    non_existent_res = client.post("/auth/login", json={"email": ghost_email, "password": "AnyPassword!2026"})
    assert non_existent_res.status_code == 401, f"Expected 401 Unauthorized, got {non_existent_res.status_code}"
    print(f" -> Non-existent user correctly rejected: PASS (401 Unauthorized: 'Invalid email or password.')")

    # -------------------------------------------------------------------------
    # TEST 5: Logout / Protected API without token / with invalid token
    # -------------------------------------------------------------------------
    print("\n[TEST 5] Protected /auth/me without token & with invalid token")
    # Request without token
    no_token_res = client.get("/auth/me")
    assert no_token_res.status_code == 401, f"Expected 401 Unauthorized without token, got {no_token_res.status_code}"
    print(" -> Access without token correctly blocked: PASS (401)")

    # Request with invalid token
    bad_token_res = client.get("/auth/me", headers={"Authorization": "Bearer invalid_garbage_jwt_token"})
    assert bad_token_res.status_code == 401, f"Expected 401 Unauthorized with invalid token, got {bad_token_res.status_code}"
    print(" -> Access with forged/expired token correctly blocked: PASS (401)")

    # Request with valid token
    me_res = client.get("/auth/me", headers={"Authorization": f"Bearer {token_a}"})
    assert me_res.status_code == 200, f"Expected 200 OK with valid token, got {me_res.status_code}"
    assert me_res.json()["email"] == user_a_email
    print(f" -> Access with valid token succeeded: PASS (User: {me_res.json()['name']})")

    # -------------------------------------------------------------------------
    # TEST 6 & 7: User Isolation (User A vs User B data access)
    # -------------------------------------------------------------------------
    print("\n[TEST 6 & 7] Multi-tenant User Isolation Verification")
    user_b_email = f"user_b_{unique_suffix}@example.com"
    user_b_password = "SecurePasswordB@2026!"
    reg_b = client.post("/auth/register", json={
        "full_name": "User Beta",
        "email": user_b_email,
        "password": user_b_password,
    })
    assert reg_b.status_code == 201
    user_b_id = reg_b.json()["user"]["id"]
    token_b = reg_b.json()["access_token"]
    print(f" -> Registered User Beta (ID: {user_b_id})")

    # Create private skin profile for User B
    prof_payload = {
        "user_id": user_b_id,
        "age_range": "25_34",
        "gender": "female",
        "skin_type": "dry",
        "sensitivity": "high",
        "current_routine": "minimalist",
        "preferences": {
            "routine_style": "minimalist",
            "fragrance_free": True,
            "cruelty_free": True,
            "primary_goal": "barrier_repair",
        },
        "concerns": ["dryness", "redness"],
    }
    prof_res = client.post("/profiles", json=prof_payload, headers={"Authorization": f"Bearer {token_b}"})
    assert prof_res.status_code == 201
    print(f" -> User B created private skin profile: PASS")

    # TEST 6: User B can access User B's own profile
    user_b_own_access = client.get(f"/profiles/{user_b_id}", headers={"Authorization": f"Bearer {token_b}"})
    assert user_b_own_access.status_code == 200
    assert user_b_own_access.json()["skin_type"] == "dry"
    print(" -> User B accessing User B's profile: PASS (Status 200)")

    # TEST 7: User A attempts to access User B's profile -> MUST BE REJECTED WITH 403 FORBIDDEN
    user_a_breach_attempt = client.get(f"/profiles/{user_b_id}", headers={"Authorization": f"Bearer {token_a}"})
    assert user_a_breach_attempt.status_code == 403, f"SECURITY FAILURE: Expected 403 Forbidden, got {user_a_breach_attempt.status_code}"
    print(" -> User A attempting to access User B's profile: CORRECTLY FORBIDDEN (Status 403 PASS)")

    # User A attempts to access User B's routines -> MUST BE REJECTED WITH 403 FORBIDDEN
    user_a_routine_breach = client.get(f"/routine/user/{user_b_id}", headers={"Authorization": f"Bearer {token_a}"})
    assert user_a_routine_breach.status_code == 403, f"SECURITY FAILURE: Expected 403 Forbidden, got {user_a_routine_breach.status_code}"
    print(" -> User A attempting to access User B's routines: CORRECTLY FORBIDDEN (Status 403 PASS)")

    # User A attempts to access User B's assistant conversations -> MUST BE REJECTED WITH 403 FORBIDDEN
    user_a_conv_breach = client.get(f"/assistant/conversations?user_id={user_b_id}", headers={"Authorization": f"Bearer {token_a}"})
    assert user_a_conv_breach.status_code == 403, f"SECURITY FAILURE: Expected 403 Forbidden, got {user_a_conv_breach.status_code}"
    print(" -> User A attempting to access User B's conversations: CORRECTLY FORBIDDEN (Status 403 PASS)")

    print("\n" + "=" * 60)
    print("ALL 7 TESTS COMPLETED SUCCESSFULLY! ZERO SECURITY FAILURES.")
    print("=" * 60)


if __name__ == "__main__":
    test_sqlite_auth()
