import httpx
import io
import uuid
from PIL import Image

BASE_API = "http://127.0.0.1:8000"
BASE_WEB = "http://localhost:3000"

client = httpx.Client(timeout=10.0)

print("--- 1. Testing Next.js Frontend Routes ---")
web_routes = [
    "/",
    "/register",
    "/login",
    "/onboarding",
    "/questionnaire",
    "/profile-summary",
    "/dashboard",
    "/skin-analysis",
    "/ai-analysis",
]
for route in web_routes:
    res = client.get(f"{BASE_WEB}{route}")
    assert res.status_code == 200, f"Failed route {route}: {res.status_code}"
    print(f"  [PASS] {route} -> 200 OK")

print("\n--- 2. Testing Auth & Profile Endpoints ---")
test_email = f"clinician_{uuid.uuid4().hex[:6]}@skinsense.ai"
reg_res = client.post(
    f"{BASE_API}/api/v1/auth/register",
    json={
        "full_name": "Dr. Elena Vance",
        "email": test_email,
        "password": "Password123!",
    },
)
assert reg_res.status_code == 201, f"Register failed: {reg_res.text}"
user_id = reg_res.json()["user"]["id"]
print(f"  [PASS] Registered User ID: {user_id}")

login_res = client.post(
    f"{BASE_API}/api/v1/auth/login",
    json={"email": test_email, "password": "Password123!"},
)
assert login_res.status_code == 200, f"Login failed: {login_res.text}"
tok = login_res.json()["access_token"][:15]
print(f"  [PASS] User Authenticated Token: {tok}...")

profile_res = client.post(
    f"{BASE_API}/api/v1/profiles",
    json={
        "age_range": "25_34",
        "gender": "female",
        "skin_type": "combination",
        "concerns": ["acne", "pigmentation"],
        "sensitivity": "medium",
        "current_routine": "basic",
        "preferences": {
            "routine_style": "balanced",
            "fragrance_free": True,
            "cruelty_free": True,
            "primary_goal": "barrier_repair",
        },
    },
)
assert profile_res.status_code == 201, f"Profile failed: {profile_res.text}"
prof_id = profile_res.json()["id"]
print(f"  [PASS] Profile Created ID: {prof_id}")

print("\n--- 3. Testing Phase 2 Image Preprocessing & Storage Pipeline ---")
# Create synthetic clear skin sample image (600x600 RGB with warm skin tone)
img = Image.new("RGB", (600, 600), color=(210, 165, 145))
buf = io.BytesIO()
img.save(buf, format="JPEG", quality=95)
image_bytes = buf.getvalue()

# Test Validate
val_res = client.post(
    f"{BASE_API}/api/images/validate",
    files={"file": ("derm_scan.jpg", image_bytes, "image/jpeg")},
)
assert val_res.status_code == 200, f"Validate failed: {val_res.text}"
val_data = val_res.json()
print(f"  [PASS] Image Quality Score: {val_data['quality_score']} / 100")
print(f"  [PASS] Quality Breakdown: {val_data['quality_breakdown']}")

# Test Upload & Preprocessing
up_res = client.post(
    f"{BASE_API}/api/images/upload",
    files={"file": ("derm_scan.jpg", image_bytes, "image/jpeg")},
    data={"user_id": user_id},
)
assert up_res.status_code == 200, f"Upload failed: {up_res.text}"
up_data = up_res.json()
image_id = up_data["image_id"]
print(f"  [PASS] Image Uploaded & Processed ID: {image_id}")
print(f"  [PASS] Status: {up_data['status']}")

# Test Get Image Record
get_res = client.get(f"{BASE_API}/api/images/{image_id}")
assert get_res.status_code == 200, f"Get failed: {get_res.text}"
fname = get_res.json()["file_name"]
print(f"  [PASS] Retrieved Image Record for {fname}")

# Test Get User History
hist_res = client.get(f"{BASE_API}/api/images/user/{user_id}")
assert hist_res.status_code == 200, f"History failed: {hist_res.text}"
print(f"  [PASS] History Count for User: {hist_res.json()['count']}")

# Test File Stream
file_res = client.get(f"{BASE_API}/api/images/{image_id}/file/processed")
assert file_res.status_code == 200, f"File stream failed: {file_res.text}"
assert file_res.headers["content-type"] == "image/jpeg"
print(f"  [PASS] Processed File Stream: {len(file_res.content)} bytes")

# Test Delete
del_res = client.delete(f"{BASE_API}/api/images/{image_id}")
assert del_res.status_code == 200, f"Delete failed: {del_res.text}"
del_id = del_res.json()["deleted_id"]
print(f"  [PASS] Successfully deleted image record and files: {del_id}")

print("\n=============================================")
print("ALL INTEGRATION TESTS PASSED CLEANLY!")
print("=============================================")

