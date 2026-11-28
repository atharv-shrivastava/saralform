def test_health_and_root_endpoints(client):
    root_res = client.get("/")
    assert root_res.status_code == 200
    assert "SaralForm" in root_res.json()["data"]["app"]

    health_res = client.get("/api/v1/health")
    assert health_res.status_code == 200
    assert health_res.json()["data"]["status"] == "healthy"
    assert health_res.json()["data"]["database"] == "connected"


def test_register_login_logout_and_me_flow(client):
    register_payload = {
        "full_name": "Aarav Verma",
        "email": "Aarav@Example.com",
        "phone_number": "+91 9876543210",
        "password": "securepassword123",
    }
    reg_res = client.post("/api/v1/auth/register", json=register_payload)
    assert reg_res.status_code == 201
    reg_body = reg_res.json()
    assert reg_body["requestId"].startswith("req_")
    reg_data = reg_body["data"]
    assert reg_data["token_type"] == "bearer"
    assert reg_data["user"]["email"] == "aarav@example.com"
    assert reg_data["user"]["full_name"] == "Aarav Verma"

    # Duplicate email registration returns CONFLICT envelope
    dup_res = client.post("/api/v1/auth/register", json=register_payload)
    assert dup_res.status_code == 409
    assert dup_res.json()["error"]["code"] == "CONFLICT"

    # Login with JSON username field
    login_res = client.post(
        "/api/v1/auth/login",
        json={"username": "aarav@example.com", "password": "securepassword123"},
    )
    assert login_res.status_code == 200
    token = login_res.json()["data"]["access_token"]

    # OAuth2 form token endpoint (Swagger UI)
    token_res = client.post(
        "/api/v1/auth/token",
        data={"username": "aarav@example.com", "password": "securepassword123"},
    )
    assert token_res.status_code == 200
    assert token_res.json()["access_token"]

    # Wrong password rejected with UNAUTHENTICATED envelope
    bad_login = client.post(
        "/api/v1/auth/login",
        json={"email": "aarav@example.com", "password": "wrongpassword"},
    )
    assert bad_login.status_code == 401
    assert bad_login.json()["error"]["code"] == "UNAUTHENTICATED"

    # Protected endpoints without token rejected
    assert client.get("/api/v1/auth/me").status_code == 401
    assert client.get("/api/v1/me").status_code == 401

    # Protected /auth/me & /me with valid token
    headers = {"Authorization": f"Bearer {token}"}
    auth_me = client.get("/api/v1/auth/me", headers=headers)
    assert auth_me.status_code == 200
    assert auth_me.json()["data"]["email"] == "aarav@example.com"

    me_res = client.get("/api/v1/me", headers=headers)
    assert me_res.status_code == 200
    me_data = me_res.json()["data"]
    assert me_data["user"]["email"] == "aarav@example.com"
    assert me_data["profileSummary"]["filledFields"] >= 2

    # Logout revokes session so the same JWT can no longer access protected routes
    logout_res = client.post("/api/v1/auth/logout", headers=headers)
    assert logout_res.status_code == 200
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 401


def test_update_profile_and_privacy_overview(client):
    reg_res = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Priya Nair",
            "email": "priya@example.com",
            "password": "password123",
        },
    )
    token = reg_res.json()["data"]["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    patch_payload = {
        "preferredLanguage": "hi",
        "fields": [
            {"canonicalKey": "city", "value": "Pune"},
            {"canonicalKey": "state", "value": "Maharashtra"},
            {"canonicalKey": "postal_code", "value": "411001"},
        ],
    }
    patch_res = client.patch("/api/v1/profile", json=patch_payload, headers=headers)
    assert patch_res.status_code == 200
    updated = patch_res.json()["data"]
    assert updated["generalProfile"]["city"] == "Pune"
    assert updated["generalProfile"]["postalCode"] == "411001"
    assert updated["generalProfile"]["preferredLanguage"] == "hi"

    get_res = client.get("/api/v1/profile", headers=headers)
    assert get_res.status_code == 200
    assert get_res.json()["data"]["generalProfile"]["state"] == "Maharashtra"

    privacy_res = client.get("/api/v1/privacy/overview", headers=headers)
    assert privacy_res.status_code == 200
    assert len(privacy_res.json()["data"]["sessions"]) >= 1


def test_forgot_password_generic_response(client):
    res = client.post(
        "/api/v1/auth/forgot-password",
        json={"email": "nonexistent@example.com"},
    )
    assert res.status_code == 200
    assert "recovery instructions" in res.json()["data"]["message"].lower()


def test_user_isolation_and_rate_limiting(client):
    user_a = client.post(
        "/api/v1/auth/register",
        json={"full_name": "User A", "email": "usera@example.com", "password": "password123"},
    ).json()["data"]
    user_b = client.post(
        "/api/v1/auth/register",
        json={"full_name": "User B", "email": "userb@example.com", "password": "password123"},
    ).json()["data"]

    headers_a = {"Authorization": f"Bearer {user_a['access_token']}"}
    headers_b = {"Authorization": f"Bearer {user_b['access_token']}"}

    client.patch(
        "/api/v1/profile",
        json={"fields": [{"canonicalKey": "city", "value": "Jaipur"}]},
        headers=headers_a,
    )

    b_profile = client.get("/api/v1/profile", headers=headers_b).json()["data"]
    assert b_profile["generalProfile"]["email"] == "userb@example.com"
    assert b_profile["generalProfile"]["city"] is None

    hit_429 = False
    for _ in range(35):
        res = client.post(
            "/api/v1/auth/login",
            json={"email": "usera@example.com", "password": "wrongpassword"},
        )
        if res.status_code == 429:
            assert res.json()["error"]["code"] == "RATE_LIMITED"
            hit_429 = True
            break
    assert hit_429 is True
