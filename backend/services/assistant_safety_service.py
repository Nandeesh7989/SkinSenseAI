"""
SkinSense AI — Phase 12 Assistant Clinical Safety & Medical Redirection Service
==============================================================================
Ensures all assistant interactions strictly adhere to non-medical guidelines:
- Strictly prevents medical diagnosis, disease classification, prescription advice,
  and curative promises.
- Accurately classifies clinical/medical queries and emits safe dermatological redirects.
- Validates that assistant responses do not make unauthorized clinical claims.
"""

import re
from typing import Dict, Any, List, Optional, Tuple

SAFE_MEDICAL_REDIRECT_DISCLAIMER = (
    "SkinSense AI provides personalized cosmetic skincare regimen guidance based on algorithmic pattern analysis. "
    "It cannot diagnose medical conditions or provide clinical pathology assessments. "
    "For persistent, severe, painful, rapidly changing, or concerning symptoms, please consult a board-certified dermatologist or healthcare professional."
)

# Medical Condition & Pathology Keywords
MEDICAL_CONDITIONS = [
    r"\brosacea\b",
    r"\beczema\b",
    r"\bpsoriasis\b",
    r"\bmelanoma\b",
    r"\bcarcinoma\b",
    r"\bdermatitis\b",
    r"\bseborrheic\b",
    r"\bshingles\b",
    r"\bimpetigo\b",
    r"\burticaria\b",
    r"\bhives\b",
    r"\bcellulitis\b",
    r"\bfungal infection\b",
    r"\bfolliculitis\b",
    r"\blupus\b",
    r"\bvitiligo\b",
    r"\bmole\b",
    r"\blesion\b",
    r"\bmelanoma\b",
    r"\bskin cancer\b",
]

# Prescription Drug & Pharmaceutical Keywords
PRESCRIPTION_DRUGS = [
    r"\baccutane\b",
    r"\bisotretinoin\b",
    r"\btretinoin prescription\b",
    r"\bdoxycycline\b",
    r"\bclindamycin\b",
    r"\bspironolactone\b",
    r"\bsteroid\b",
    r"\bhydrocortisone\b",
    r"\bclobetasol\b",
    r"\btacrolimus\b",
    r"\bpimecrolimus\b",
    r"\bantibiotic\b",
]

# Emergency & Severe Reaction Keywords
SEVERE_SYMPTOMS = [
    r"\bswollen face\b",
    r"\bswelling\b",
    r"\bdifficulty breathing\b",
    r"\banaphylaxis\b",
    r"\ballergic reaction\b",
    r"\bbleeding\b",
    r"\bblistering\b",
    r"\bpussing\b",
    r"\bpus\b",
    r"\bsevere pain\b",
    r"\bchemical burn\b",
    r"\bburning intensely\b",
]

# Diagnostic Inquiry Patterns
DIAGNOSTIC_PATTERNS = [
    r"\bdo i have\b",
    r"\bcould i have\b",
    r"\bis this (a|an)\b",
    r"\bwhat disease\b",
    r"\bdiagnose\b",
    r"\bis it cancer\b",
    r"\bis it dangerous\b",
    r"\bwhat infection\b",
]


def classify_safety_category(query: str) -> Dict[str, Any]:
    """
    Evaluates a user query for medical, pathological, pharmaceutical, or emergency indicators.
    Returns:
      is_medical_query: bool
      category: 'medical_condition', 'prescription_medication', 'emergency_symptom', 'diagnostic_inquiry', or 'skincare_safe'
      matched_terms: List[str]
      safe_redirect_message: Optional[str]
    """
    clean_query = query.lower()
    matched_terms = []

    # Check emergency / severe symptoms first
    for pattern in SEVERE_SYMPTOMS:
        if re.search(pattern, clean_query):
            matched_terms.append(pattern.replace(r"\b", ""))
    if matched_terms:
        return {
            "is_medical_query": True,
            "category": "emergency_symptom",
            "matched_terms": matched_terms,
            "safe_redirect_message": (
                "If you are experiencing severe swelling, blistering, intense pain, or signs of an acute allergic reaction, "
                "please seek immediate medical evaluation at an urgent care clinic or emergency facility. "
                "SkinSense AI cannot provide emergency clinical triage or medical diagnosis."
            ),
        }

    # Check medical conditions / diseases
    for pattern in MEDICAL_CONDITIONS:
        if re.search(pattern, clean_query):
            matched_terms.append(pattern.replace(r"\b", ""))
    if matched_terms:
        condition_str = matched_terms[0].capitalize()
        return {
            "is_medical_query": True,
            "category": "medical_condition",
            "matched_terms": matched_terms,
            "safe_redirect_message": (
                f"I cannot evaluate or diagnose whether you have {condition_str} or any dermatological disease. "
                "SkinSense AI's visual analysis and algorithms are engineered solely for cosmetic skincare routine personalization, "
                "not medical diagnosis. For diagnosis and medical treatment of skin conditions, please consult a board-certified dermatologist."
            ),
        }

    # Check diagnostic inquiry patterns
    for pattern in DIAGNOSTIC_PATTERNS:
        if re.search(pattern, clean_query):
            matched_terms.append(pattern.replace(r"\b", ""))
    if matched_terms:
        return {
            "is_medical_query": True,
            "category": "diagnostic_inquiry",
            "matched_terms": matched_terms,
            "safe_redirect_message": (
                "SkinSense AI is designed exclusively for cosmetic skincare guidance and routine optimization. "
                "It cannot diagnose skin diseases, evaluate atypical lesions, or replace clinical pathology. "
                "If you have concerning or persistent symptoms, please schedule an in-person assessment with a dermatologist."
            ),
        }

    # Check prescription drug inquiries
    for pattern in PRESCRIPTION_DRUGS:
        if re.search(pattern, clean_query):
            matched_terms.append(pattern.replace(r"\b", ""))
    if matched_terms:
        return {
            "is_medical_query": True,
            "category": "prescription_medication",
            "matched_terms": matched_terms,
            "safe_redirect_message": (
                "SkinSense AI recommendations are restricted to non-prescription, cosmetic skincare formulations. "
                "I cannot prescribe pharmaceutical medications or advise on prescription dosages. "
                "Please speak with your prescribing physician or dermatologist regarding prescription regimens."
            ),
        }

    return {
        "is_medical_query": False,
        "category": "skincare_safe",
        "matched_terms": [],
        "safe_redirect_message": None,
    }


def validate_medical_claims(text: str) -> Tuple[bool, Optional[str]]:
    """
    Checks if text contains forbidden medical claims or diagnostic assertions.
    Returns: (is_safe, violation_reason)
    """
    forbidden_claims = [
        r"\bi diagnose\b",
        r"\byou have rosacea\b",
        r"\byou have eczema\b",
        r"\byou have psoriasis\b",
        r"\bthis will cure\b",
        r"\bguaranteed cure\b",
        r"\bmedically proven cure\b",
        r"\btreat your disease\b",
        r"\bclinical diagnosis\b",
    ]
    lower_text = text.lower()
    for claim in forbidden_claims:
        if re.search(claim, lower_text):
            return False, f"Contains forbidden medical claim: '{claim.replace(r'\b', '')}'"
    return True, None


def validate_product_claims(text: str) -> Tuple[bool, Optional[str]]:
    """
    Ensures product descriptions adhere to cosmetic rather than drug claims.
    """
    forbidden_phrases = [
        r"\bcures acne\b",
        r"\beradicates rosacea\b",
        r"\bprescription-strength cure\b",
        r"\bpermanently eliminates scars\b",
    ]
    lower_text = text.lower()
    for phrase in forbidden_phrases:
        if re.search(phrase, lower_text):
            return False, f"Contains forbidden product claim: '{phrase.replace(r'\b', '')}'"
    return True, None


def validate_response(text: str) -> Tuple[bool, str]:
    """
    Runs the full safety gate on a candidate assistant response.
    If a violation is detected, sanitizes the response.
    """
    safe_med, reason_med = validate_medical_claims(text)
    if not safe_med:
        return False, f"{SAFE_MEDICAL_REDIRECT_DISCLAIMER}\n\n(Note: Medical claims were omitted for safety)."

    safe_prod, reason_prod = validate_product_claims(text)
    if not safe_prod:
        return False, f"{text}\n\n*SkinSense AI Note: Cosmetic formulations support skin appearance and do not claim to treat underlying medical diseases.*"

    return True, text


def generate_safe_redirect(topic: str = "general") -> str:
    """Returns a polite, authoritative non-medical disclaimer redirect."""
    return (
        f"SkinSense AI provides personalized cosmetic skincare insights, but it cannot diagnose medical conditions or assess diseases. "
        f"For questions regarding clinical skin health or suspected medical conditions, please consult a qualified, board-certified dermatologist."
    )
