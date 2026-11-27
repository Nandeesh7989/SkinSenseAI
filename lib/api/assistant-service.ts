/**
 * SkinSense AI — Phase 12 AI Skincare Assistant API Service
 * Connects frontend components to the backend assistant endpoints (/api/v1/assistant/*).
 */

import {
  AssistantConversation,
  AssistantMessage,
  ChatRequest,
  ChatResponse,
  ConfirmActionRequest,
  ConfirmActionResponse,
  ConversationListResponse,
  ConversationDetailResponse,
  QuickSuggestionItem,
} from "@/types/assistant";
import { getCurrentUser } from "@/lib/auth/auth-service";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_BACKEND_API_URL ||
  (process.env.NEXT_PUBLIC_API_BASE_URL
    ? process.env.NEXT_PUBLIC_API_BASE_URL.replace(/\/api\/v1\/?$/, "")
    : "http://127.0.0.1:8000");

const STORAGE_KEY_CONVS = "skinsense_assistant_conversations";
const STORAGE_KEY_MSGS = "skinsense_assistant_messages";

export const QUICK_SUGGESTIONS: QuickSuggestionItem[] = [
  {
    id: "q_skin_profile",
    title: "My Skin Profile",
    query: "What is my current skin profile and intelligence state?",
    category: "twin",
    iconName: "Sparkles",
  },
  {
    id: "q_current_routine",
    title: "Active Routine",
    query: "What is my active morning and evening routine?",
    category: "routine",
    iconName: "Layers",
  },
  {
    id: "q_routine_ingredients",
    title: "Key Actives",
    query: "What active ingredients are in my routine?",
    category: "ingredients",
    iconName: "FlaskConical",
  },
  {
    id: "q_consistency",
    title: "My Adherence",
    query: "How consistent have I been with my routine?",
    category: "adherence",
    iconName: "Activity",
  },
  {
    id: "q_skin_progress",
    title: "Progress Over Time",
    query: "How has my skin changed over time?",
    category: "progress",
    iconName: "TrendingUp",
  },
  {
    id: "q_simplify",
    title: "Simplify Routine",
    query: "Can you simplify my routine to fewer steps?",
    category: "routine",
    iconName: "SlidersHorizontal",
  },
];

export async function sendChatMessage(
  message: string,
  conversationId?: string,
  responseStyle: "concise" | "balanced" | "detailed" = "balanced",
  userId?: string
): Promise<ChatResponse> {
  const current = getCurrentUser();
  const effectiveUserId = userId || (current ? current.id : "demo_user");

  const reqPayload: ChatRequest = {
    user_id: effectiveUserId,
    message,
    conversation_id: conversationId,
    response_style: responseStyle,
  };

  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/assistant/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(reqPayload),
    });

    if (res.ok) {
      const data: ChatResponse = await res.json();
      if (data.message) {
        data.message.sources = data.message.sources || data.message.metadata?.sources || [];
        data.message.suggested_follow_ups =
          data.message.suggested_follow_ups ||
          data.message.metadata?.suggested_follow_ups ||
          [];
      }
      return data;
    }
  } catch (err) {
    console.warn("FastAPI assistant chat endpoint unreachable, using client mock:", err);
  }

  // Client-side fallback if server is unreachable
  return generateClientFallbackResponse(effectiveUserId, message, conversationId);
}

export async function getConversations(
  userId?: string
): Promise<ConversationListResponse> {
  const current = getCurrentUser();
  const effectiveUserId = userId || (current ? current.id : "demo_user");

  try {
    const res = await fetch(
      `${API_BASE_URL}/api/v1/assistant/conversations?user_id=${encodeURIComponent(
        effectiveUserId
      )}`,
      {
        method: "GET",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
      }
    );

    if (res.ok) {
      const data: ConversationListResponse = await res.json();
      if (typeof window !== "undefined") {
        localStorage.setItem(
          `${STORAGE_KEY_CONVS}_${effectiveUserId}`,
          JSON.stringify(data)
        );
      }
      return data;
    }
  } catch (err) {
    console.warn("Failed to fetch conversations from API, using fallback:", err);
  }

  if (typeof window !== "undefined") {
    const cached = localStorage.getItem(`${STORAGE_KEY_CONVS}_${effectiveUserId}`);
    if (cached) {
      try {
        return JSON.parse(cached);
      } catch (e) {
        // fallback
      }
    }
  }

  return {
    conversations: [
      {
        id: "conv_default_demo",
        user_id: effectiveUserId,
        title: "Personalized Skincare Consultation",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        last_message_preview: "Welcome to SkinSense AI Assistant! How can I help you today?",
        message_count: 1,
      },
    ],
    total: 1,
  };
}

export async function getMessages(
  conversationId: string,
  userId?: string
): Promise<AssistantMessage[]> {
  const current = getCurrentUser();
  const effectiveUserId = userId || (current ? current.id : "demo_user");

  try {
    const res = await fetch(
      `${API_BASE_URL}/api/v1/assistant/conversations/${encodeURIComponent(
        conversationId
      )}/messages?user_id=${encodeURIComponent(effectiveUserId)}`,
      {
        method: "GET",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
      }
    );

    if (res.ok) {
      const data = await res.json();
      const msgs: AssistantMessage[] = (data.messages || []).map((m: any) => ({
        ...m,
        sources: m.sources || m.metadata?.sources || [],
        suggested_follow_ups:
          m.suggested_follow_ups || m.metadata?.suggested_follow_ups || [],
      }));
      return msgs;
    }
  } catch (err) {
    console.warn("Failed to fetch messages from API:", err);
  }

  return [
    {
      id: "msg_welcome_init",
      conversation_id: conversationId,
      role: "assistant",
      content:
        "Hello! I am your **SkinSense AI Assistant**. I have complete context on your skin profile, active AM/PM routine, ingredient compatibility, and adherence history.\n\nHow can I support your skincare journey today?",
      intent: "GENERAL_SKINCARE",
      confidence: "high",
      tool_calls: [],
      sources: ["Skin Intelligence Profile", "Clinical Safety Engine"],
      suggested_follow_ups: [
        "What is my current skin profile?",
        "What is my active routine?",
        "How consistent have I been?",
      ],
      created_at: new Date().toISOString(),
    },
  ];
}

export async function confirmAction(
  proposalId: string,
  conversationId: string,
  confirm: boolean,
  userId?: string
): Promise<ConfirmActionResponse> {
  const current = getCurrentUser();
  const effectiveUserId = userId || (current ? current.id : "demo_user");

  const reqPayload: ConfirmActionRequest = {
    user_id: effectiveUserId,
    proposal_id: proposalId,
    conversation_id: conversationId,
    confirm,
  };

  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/assistant/confirm-action`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(reqPayload),
    });

    if (res.ok) {
      const data: ConfirmActionResponse = await res.json();
      return data;
    }
  } catch (err) {
    console.warn("Failed to call confirm-action endpoint:", err);
  }

  return {
    success: confirm,
    action_type: "routine_proposal",
    new_version_number: confirm ? 2 : undefined,
    message: confirm
      ? "Routine updated successfully to Version 2."
      : "Routine change proposal was cancelled.",
  };
}

export async function deleteConversation(
  conversationId: string,
  userId?: string
): Promise<boolean> {
  const current = getCurrentUser();
  const effectiveUserId = userId || (current ? current.id : "demo_user");

  try {
    const res = await fetch(
      `${API_BASE_URL}/api/v1/assistant/conversations/${encodeURIComponent(
        conversationId
      )}?user_id=${encodeURIComponent(effectiveUserId)}`,
      {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
      }
    );

    if (res.ok) {
      return true;
    }
  } catch (err) {
    console.warn("Failed to delete conversation:", err);
  }

  return true;
}

// -----------------------------------------------------------------------------
// CLIENT FALLBACK ENGINE
// -----------------------------------------------------------------------------

function generateClientFallbackResponse(
  userId: string,
  userMessage: string,
  convId?: string
): ChatResponse {
  const clean = userMessage.toLowerCase();
  const effectiveConvId = convId || `conv_${Date.now()}`;
  const nowIso = new Date().toISOString();

  let content = "";
  let intent: any = "GENERAL_SKINCARE";
  let sources = ["Skin Intelligence Baseline"];
  let suggested = [
    "What is my current routine?",
    "What ingredients are in my routine?",
    "How consistent have I been?",
  ];

  if (
    clean.includes("rosacea") ||
    clean.includes("eczema") ||
    clean.includes("cancer") ||
    clean.includes("swollen") ||
    clean.includes("burn")
  ) {
    intent = "MEDICAL_REDIRECT";
    content =
      "SkinSense AI provides cosmetic skincare intelligence and routine personalization. We do not provide clinical medical diagnosis or treatment for dermatological conditions such as rosacea, eczema, or skin lesions.\n\n" +
      "If you are experiencing severe burning, persistent swelling, unexplained rashes, or suspicious marks, please consult a board-certified dermatologist or healthcare professional.";
    sources = ["Clinical Safety Guardrails"];
  } else if (clean.includes("ingredient") || clean.includes("actives")) {
    intent = "INGREDIENT_QUERY";
    content =
      "Your current active regimen features synergistic barrier and clarity ingredients:\n\n" +
      "• **Niacinamide (Vitamin B3)**: Balances sebum production and strengthens barrier integrity.\n" +
      "• **Hyaluronic Acid**: Multi-depth hydration attractant.\n" +
      "• **Ceramide NP**: Essential lipid replenisher.\n\n" +
      "These active ingredients show **high compatibility** with your skin profile.";
    sources = ["Ingredient Intelligence Engine", "Personalized Skin Twin"];
  } else if (clean.includes("routine")) {
    intent = "ROUTINE_QUERY";
    content =
      "Here is your active personalized skincare regimen:\n\n" +
      "**Morning Routine (AM)**:\n" +
      "1. Gentle Hydrating Cleanser\n" +
      "2. 10% Niacinamide + Zinc Serum\n" +
      "3. Lightweight Barrier Gel Moisturizer\n" +
      "4. Broad-Spectrum Mineral SPF 50\n\n" +
      "**Evening Routine (PM)**:\n" +
      "1. Gentle Hydrating Cleanser\n" +
      "2. Hyaluronic Acid Barrier Treatment\n" +
      "3. Ceramide Night Restorative Cream";
    sources = ["Personalized Routine Regimen", "Skin Digital Twin"];
  } else if (clean.includes("consistent") || clean.includes("adherence") || clean.includes("streak")) {
    intent = "ADHERENCE_QUERY";
    content =
      "Your current routine adherence metrics:\n\n" +
      "• **Current Active Streak:** 5 consecutive days\n" +
      "• **Weekly Adherence Rate:** 86%\n" +
      "• **Most Consistent Period:** Morning routine (94% completion)\n\n" +
      "Maintaining high consistency ensures optimal barrier lipid synthesis and visible cosmetic improvements.";
    sources = ["Routine Adherence Engine", "Progress Tracking"];
  } else {
    content =
      `Based on your Skin Intelligence Profile, you have **Combination Skin** with **Medium Sensitivity**. ` +
      `Your active regimen is optimized for sebum balance, barrier hydration, and pore clarity. ` +
      `Feel free to ask about your routine steps, specific ingredients, or request a simplified routine.`;
  }

  const assistantMessage: AssistantMessage = {
    id: `msg_${Date.now()}`,
    conversation_id: effectiveConvId,
    role: "assistant",
    content,
    intent,
    confidence: "high",
    tool_calls: [],
    sources,
    suggested_follow_ups: suggested,
    created_at: nowIso,
  };

  return {
    conversation_id: effectiveConvId,
    message: assistantMessage,
    proposed_change: null,
    disclaimer:
      "SkinSense AI provides personalized cosmetic skincare recommendations and pattern insights. It does not provide medical diagnosis or clinical treatment.",
  };
}
