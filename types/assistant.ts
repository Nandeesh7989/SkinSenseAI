/**
 * SkinSense AI — Phase 12 AI Skincare Assistant Types
 * Grounded conversational assistant interfaces, tools, and safety guardrails.
 */

export type AssistantRole = "user" | "assistant" | "system";

export type AssistantIntent =
  | "ROUTINE_QUERY"
  | "ROUTINE_SIMPLIFICATION"
  | "ROUTINE_CHANGE"
  | "PRODUCT_QUERY"
  | "PRODUCT_REPLACEMENT"
  | "INGREDIENT_QUERY"
  | "ADHERENCE_QUERY"
  | "PROGRESS_QUERY"
  | "SKIN_PROFILE"
  | "SKIN_ANALYSIS"
  | "OPTIMIZATION_QUERY"
  | "MEDICAL_REDIRECT"
  | "GENERAL_SKINCARE"
  | "UNKNOWN";

export type AssistantConfidence = "high" | "medium" | "low";

export interface ProposedRoutineChange {
  id: string;
  user_id: string;
  change_type: "simplify_routine" | "replace_product" | "modify_steps" | string;
  title: string;
  description: string;
  affected_steps: string[];
  proposed_steps: string[];
  target_complexity?: "minimal" | "balanced" | "advanced" | string;
  replacement_data?: Record<string, any>;
  status: "pending_confirmation" | "confirmed" | "cancelled";
  created_at: string;
}

export interface AssistantToolCall {
  id: string;
  tool_name: string;
  arguments: Record<string, any>;
  result?: Record<string, any>;
  status: "success" | "failed";
}

export interface AssistantMessage {
  id: string;
  conversation_id: string;
  role: AssistantRole;
  content: string;
  intent?: AssistantIntent;
  confidence?: AssistantConfidence;
  tool_calls: AssistantToolCall[];
  proposed_change?: ProposedRoutineChange | null;
  sources: string[];
  suggested_follow_ups: string[];
  metadata?: Record<string, any>;
  created_at: string;
}

export interface AssistantConversation {
  id: string;
  user_id: string;
  title: string;
  created_at: string;
  updated_at: string;
  last_message_preview?: string;
  message_count: number;
}

export interface ChatRequest {
  user_id: string;
  message: string;
  conversation_id?: string;
  response_style?: "concise" | "balanced" | "detailed";
}

export interface ChatResponse {
  conversation_id: string;
  message: AssistantMessage;
  proposed_change?: ProposedRoutineChange | null;
  disclaimer: string;
}

export interface ConfirmActionRequest {
  user_id: string;
  proposal_id: string;
  conversation_id: string;
  confirm: boolean;
}

export interface ConfirmActionResponse {
  success: boolean;
  action_type: string;
  new_routine_id?: string;
  new_version_number?: number;
  message: string;
}

export interface ConversationListResponse {
  conversations: AssistantConversation[];
  total: number;
}

export interface ConversationDetailResponse {
  conversation: AssistantConversation;
  messages: AssistantMessage[];
}

export interface QuickSuggestionItem {
  id: string;
  title: string;
  query: string;
  category: "routine" | "ingredients" | "progress" | "adherence" | "twin";
  iconName: string;
}
