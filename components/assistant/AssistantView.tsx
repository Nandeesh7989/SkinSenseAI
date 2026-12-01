"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  AssistantConversation,
  AssistantMessage,
  ProposedRoutineChange,
  QuickSuggestionItem,
} from "@/types/assistant";
import {
  sendChatMessage,
  getConversations,
  getMessages,
  confirmAction,
  deleteConversation,
  QUICK_SUGGESTIONS,
} from "@/lib/api/assistant-service";
import { getCurrentUser } from "@/lib/auth/auth-service";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { DisclaimerBanner } from "@/components/ui/DisclaimerBanner";
import {
  Bot,
  User as UserIcon,
  Send,
  Sparkles,
  Layers,
  FlaskConical,
  Activity,
  TrendingUp,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Plus,
  Trash2,
  MessageSquare,
  ShieldAlert,
  ArrowRight,
  ExternalLink,
  Wrench,
  Info,
  Clock,
  Compass,
} from "lucide-react";
import { cn } from "@/lib/utils";

export const AssistantView: React.FC = () => {
  const [conversations, setConversations] = useState<AssistantConversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [loading, setLoading] = useState(false);
  const [expandedTools, setExpandedTools] = useState<Record<string, boolean>>({});
  const [confirmedProposals, setConfirmedProposals] = useState<
    Record<string, { status: "confirmed" | "cancelled"; message?: string; version?: number }>
  >({});
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-scroll to bottom
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, loading]);

  // Load conversations on mount
  useEffect(() => {
    const user = getCurrentUser();
    const effectiveUserId = user ? user.id : "demo_user";

    getConversations(effectiveUserId).then((data) => {
      setConversations(data.conversations || []);
      if (data.conversations && data.conversations.length > 0) {
        const first = data.conversations[0];
        setActiveConvId(first.id);
        loadMessages(first.id, effectiveUserId);
      } else {
        startNewConversation();
      }
    });
  }, []);

  const loadMessages = async (convId: string, userId?: string) => {
    const msgs = await getMessages(convId, userId);
    setMessages(msgs);
  };

  const handleSelectConversation = (convId: string) => {
    setActiveConvId(convId);
    const user = getCurrentUser();
    loadMessages(convId, user ? user.id : "demo_user");
  };

  const startNewConversation = () => {
    const newId = `conv_${Date.now()}`;
    const newConv: AssistantConversation = {
      id: newId,
      user_id: getCurrentUser()?.id || "demo_user",
      title: "New Skincare Inquiry",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      last_message_preview: "Ask about your skin profile, routine, or ingredients...",
      message_count: 0,
    };
    setConversations((prev) => [newConv, ...prev]);
    setActiveConvId(newId);
    setMessages([]);
  };

  const handleDeleteConversation = async (e: React.MouseEvent, convId: string) => {
    e.stopPropagation();
    await deleteConversation(convId);
    setConversations((prev) => prev.filter((c) => c.id !== convId));
    if (activeConvId === convId) {
      const remaining = conversations.filter((c) => c.id !== convId);
      if (remaining.length > 0) {
        setActiveConvId(remaining[0].id);
        loadMessages(remaining[0].id);
      } else {
        startNewConversation();
      }
    }
  };

  const handleSendMessage = async (textToSend?: string) => {
    const query = (textToSend || inputValue).trim();
    if (!query || loading) return;

    setInputValue("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }

    const tempUserMsg: AssistantMessage = {
      id: `msg_user_${Date.now()}`,
      conversation_id: activeConvId || "default",
      role: "user",
      content: query,
      tool_calls: [],
      sources: [],
      suggested_follow_ups: [],
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, tempUserMsg]);
    setLoading(true);

    try {
      const res = await sendChatMessage(
        query,
        activeConvId || undefined,
        "balanced",
        getCurrentUser()?.id
      );

      setActiveConvId(res.conversation_id);
      setMessages((prev) => [...prev, res.message]);

      // Update conversations list title/preview
      setConversations((prev) => {
        const found = prev.find((c) => c.id === res.conversation_id);
        if (found) {
          return prev.map((c) =>
            c.id === res.conversation_id
              ? {
                  ...c,
                  updated_at: new Date().toISOString(),
                  last_message_preview: query.slice(0, 45) + (query.length > 45 ? "..." : ""),
                  message_count: c.message_count + 2,
                }
              : c
          );
        } else {
          return [
            {
              id: res.conversation_id,
              user_id: getCurrentUser()?.id || "demo_user",
              title: query.slice(0, 30) + (query.length > 30 ? "..." : ""),
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
              last_message_preview: query.slice(0, 45),
              message_count: 2,
            },
            ...prev,
          ];
        }
      });
    } catch (err) {
      console.error("Error communicating with assistant:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmAction = async (proposal: ProposedRoutineChange, confirm: boolean) => {
    setActionLoading(proposal.id);
    try {
      const res = await confirmAction(
        proposal.id,
        activeConvId || "default",
        confirm,
        getCurrentUser()?.id
      );

      setConfirmedProposals((prev) => ({
        ...prev,
        [proposal.id]: {
          status: confirm ? "confirmed" : "cancelled",
          message: res.message,
          version: res.new_version_number,
        },
      }));
    } catch (err) {
      console.error("Error updating routine from proposal:", err);
    } finally {
      setActionLoading(null);
    }
  };

  const toggleTools = (msgId: string) => {
    setExpandedTools((prev) => ({ ...prev, [msgId]: !prev[msgId] }));
  };

  // Helper to render markdown bold and simple lists
  const renderMessageContent = (content: string) => {
    const lines = content.split("\n");
    return lines.map((line, idx) => {
      // Bold rendering
      const parts = line.split(/(\*\*.*?\*\*)/g);
      const parsedLine = parts.map((part, pIdx) => {
        if (part.startsWith("**") && part.endsWith("**")) {
          return (
            <strong key={pIdx} className="text-white font-semibold">
              {part.slice(2, -2)}
            </strong>
          );
        }
        return part;
      });

      if (line.trim().startsWith("• ") || line.trim().startsWith("- ")) {
        return (
          <li key={idx} className="ml-4 list-disc text-slate-300 my-1 leading-relaxed">
            {parsedLine}
          </li>
        );
      }
      if (/^\d+\.\s/.test(line.trim())) {
        return (
          <li key={idx} className="ml-4 list-decimal text-slate-300 my-1 leading-relaxed">
            {parsedLine}
          </li>
        );
      }
      if (line.trim() === "") {
        return <div key={idx} className="h-2" />;
      }
      return (
        <p key={idx} className="text-slate-200 my-1 leading-relaxed">
          {parsedLine}
        </p>
      );
    });
  };

  return (
    <div className="w-full max-w-7xl mx-auto space-y-4">
      {/* Disclaimer Banner */}
      <DisclaimerBanner />

      {/* Main Container */}
      <div className="bg-slate-900/80 backdrop-blur border border-slate-800 rounded-2xl overflow-hidden shadow-2xl flex flex-col md:flex-row h-[780px]">
        {/* Sidebar: Conversation Threads */}
        <aside
          className={cn(
            "w-full md:w-80 bg-slate-950/70 border-r border-slate-800 flex flex-col transition-all duration-300",
            sidebarOpen ? "block" : "hidden md:flex"
          )}
        >
          {/* Sidebar Header */}
          <div className="p-4 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center">
                <Bot className="w-4 h-4 text-emerald-400" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">Conversations</h3>
                <p className="text-xs text-slate-400">SkinSense AI Threads</p>
              </div>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={startNewConversation}
              className="border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 text-xs gap-1.5 h-8 px-2.5"
            >
              <Plus className="w-3.5 h-3.5" />
              New
            </Button>
          </div>

          {/* Conversations List */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1 scrollbar-thin scrollbar-thumb-slate-800">
            {conversations.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-500">
                No past conversations. Click "+ New" to begin.
              </div>
            ) : (
              conversations.map((conv) => (
                <div
                  key={conv.id}
                  onClick={() => handleSelectConversation(conv.id)}
                  className={cn(
                    "group relative flex items-start gap-3 p-3 rounded-xl cursor-pointer transition-all text-left",
                    activeConvId === conv.id
                      ? "bg-slate-800/90 border border-emerald-500/30 text-white shadow-sm"
                      : "hover:bg-slate-900/80 text-slate-300 border border-transparent"
                  )}
                >
                  <MessageSquare className="w-4 h-4 text-slate-400 mt-0.5 shrink-0 group-hover:text-emerald-400" />
                  <div className="flex-1 min-w-0 pr-6">
                    <p className="text-xs font-medium text-slate-200 truncate group-hover:text-white">
                      {conv.title || "Skincare Consultation"}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {conv.last_message_preview || "Active consultation thread"}
                    </p>
                  </div>
                  <button
                    onClick={(e) => handleDeleteConversation(e, conv.id)}
                    className="opacity-0 group-hover:opacity-100 hover:text-rose-400 text-slate-500 p-1 transition-opacity absolute right-2 top-2.5"
                    title="Delete thread"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Sidebar Footer Context */}
          <div className="p-3 border-t border-slate-800/80 bg-slate-900/50">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <ShieldAlert className="w-3.5 h-3.5 text-teal-400 shrink-0" />
              <span className="text-[11px]">Grounded in Skin Twin & Phase 1-11</span>
            </div>
          </div>
        </aside>

        {/* Main Chat Pane */}
        <main className="flex-1 flex flex-col bg-slate-900/40 relative overflow-hidden">
          {/* Header */}
          <header className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between bg-slate-950/40 backdrop-blur z-10">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-500/20 to-teal-500/20 border border-emerald-500/30 flex items-center justify-center shadow-lg shadow-emerald-950/50">
                <Sparkles className="w-5 h-5 text-emerald-400" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold text-white">SkinSense AI Assistant</h2>
                  <Badge variant="teal" className="border-emerald-500/30 text-emerald-400 text-[10px] py-0 px-1.5">
                    Grounded Skincare AI
                  </Badge>
                </div>
                <p className="text-xs text-slate-400">Context-aware • Zero Hallucination • Clinical Safety Guided</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Link href="/dashboard/skin-twin">
                <Button variant="outline" size="sm" className="h-8 text-xs border-slate-700 bg-slate-800/60 gap-1.5 text-slate-200 hover:bg-slate-800 hover:text-white">
                  <Compass className="w-3.5 h-3.5 text-teal-400" />
                  Skin Twin
                </Button>
              </Link>
              <Link href="/dashboard/routine">
                <Button variant="outline" size="sm" className="h-8 text-xs border-slate-700 bg-slate-800/60 gap-1.5 text-slate-200 hover:bg-slate-800 hover:text-white">
                  <Layers className="w-3.5 h-3.5 text-indigo-400" />
                  My Routine
                </Button>
              </Link>
            </div>
          </header>

          {/* Messages Scroll Area */}
          <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-5 scrollbar-thin scrollbar-thumb-slate-800">
            {messages.length === 0 ? (
              // Empty State
              <div className="h-full flex flex-col items-center justify-center max-w-xl mx-auto text-center space-y-6 py-8">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-emerald-500/20 via-teal-500/10 to-indigo-500/20 border border-emerald-500/30 flex items-center justify-center shadow-xl shadow-emerald-950/40">
                  <Bot className="w-8 h-8 text-emerald-400" />
                </div>
                <div className="space-y-2">
                  <h3 className="text-lg font-semibold text-white">How can I support your skincare journey?</h3>
                  <p className="text-xs text-slate-400 leading-relaxed max-w-md">
                    I am directly connected to your **Skin Intelligence Profile**, active AM/PM routine, ingredient compatibility, and adherence records. Ask me anything below!
                  </p>
                </div>

                {/* Quick Action Cards Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full text-left">
                  {QUICK_SUGGESTIONS.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => handleSendMessage(item.query)}
                      className="p-3 rounded-xl bg-slate-850/60 hover:bg-slate-800/80 border border-slate-800 hover:border-emerald-500/30 transition-all text-left flex items-start gap-3 group"
                    >
                      <div className="w-7 h-7 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0 mt-0.5 group-hover:bg-emerald-500/20">
                        {item.category === "routine" && <Layers className="w-3.5 h-3.5 text-emerald-400" />}
                        {item.category === "ingredients" && <FlaskConical className="w-3.5 h-3.5 text-teal-400" />}
                        {item.category === "progress" && <TrendingUp className="w-3.5 h-3.5 text-indigo-400" />}
                        {item.category === "adherence" && <Activity className="w-3.5 h-3.5 text-sky-400" />}
                        {item.category === "twin" && <Sparkles className="w-3.5 h-3.5 text-amber-400" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-slate-200 group-hover:text-emerald-300">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate mt-0.5">{item.query}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              // Message Thread
              messages.map((msg) => {
                const isUser = msg.role === "user";
                const isMedical = msg.intent === "MEDICAL_REDIRECT";

                return (
                  <div
                    key={msg.id}
                    className={cn(
                      "flex gap-3 max-w-3xl",
                      isUser ? "ml-auto flex-row-reverse" : "mr-auto"
                    )}
                  >
                    {/* Avatar */}
                    <div
                      className={cn(
                        "w-8 h-8 rounded-xl flex items-center justify-center shrink-0 shadow-md",
                        isUser
                          ? "bg-slate-800 border border-slate-700 text-slate-300"
                          : isMedical
                          ? "bg-amber-500/10 border border-amber-500/30 text-amber-400"
                          : "bg-emerald-500/10 border border-emerald-500/30 text-emerald-400"
                      )}
                    >
                      {isUser ? <UserIcon className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                    </div>

                    {/* Bubble Content */}
                    <div className="space-y-3 flex-1 min-w-0">
                      <div
                        className={cn(
                          "p-4 rounded-2xl text-xs md:text-sm border shadow-sm leading-relaxed",
                          isUser
                            ? "bg-emerald-950/30 border-emerald-800/40 text-slate-100 rounded-tr-none"
                            : isMedical
                            ? "bg-amber-950/20 border-amber-500/30 text-amber-100 rounded-tl-none"
                            : "bg-slate-850/90 border-slate-800 text-slate-200 rounded-tl-none"
                        )}
                      >
                        {/* Medical Alert Header if redirected */}
                        {isMedical && (
                          <div className="flex items-center gap-2 mb-2 pb-2 border-b border-amber-500/20 text-amber-300 text-xs font-semibold">
                            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
                            Clinical Safety Advisory (Non-Medical Redirection)
                          </div>
                        )}

                        {/* Text Content */}
                        <div className="space-y-1">{renderMessageContent(msg.content)}</div>

                        {/* Tool Calls Accordion */}
                        {!isUser && msg.tool_calls && msg.tool_calls.length > 0 && (
                          <div className="mt-3 pt-2.5 border-t border-slate-800/80">
                            <button
                              onClick={() => toggleTools(msg.id)}
                              className="flex items-center gap-1.5 text-[11px] text-slate-400 hover:text-emerald-400 transition-colors"
                            >
                              <Wrench className="w-3 h-3 text-emerald-400" />
                              <span>
                                {msg.tool_calls.length} Data Tool{msg.tool_calls.length > 1 ? "s" : ""} Executed
                              </span>
                              {expandedTools[msg.id] ? (
                                <ChevronUp className="w-3 h-3 ml-1" />
                              ) : (
                                <ChevronDown className="w-3 h-3 ml-1" />
                              )}
                            </button>

                            {expandedTools[msg.id] && (
                              <div className="mt-2 space-y-1.5 bg-slate-950/60 p-2.5 rounded-lg border border-slate-800/60 text-[11px] font-mono">
                                {msg.tool_calls.map((tc, tIdx) => (
                                  <div key={tIdx} className="space-y-0.5">
                                    <div className="flex items-center justify-between text-emerald-400">
                                      <span>⚡ {tc.tool_name}</span>
                                      <span className="text-[10px] text-slate-500">{tc.status}</span>
                                    </div>
                                    <p className="text-slate-400 truncate">
                                      Args: {JSON.stringify(tc.arguments)}
                                    </p>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Sources Pill Row */}
                        {!isUser && msg.sources && msg.sources.length > 0 && (
                          <div className="mt-2 pt-2 border-t border-slate-800/50 flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] text-slate-500 font-medium">Grounded Sources:</span>
                            {msg.sources.map((src, sIdx) => (
                              <span
                                key={sIdx}
                                className="px-1.5 py-0.5 rounded text-[10px] bg-slate-800 text-teal-300 border border-slate-700/60"
                              >
                                {src}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Proposed Routine Change Card */}
                      {msg.proposed_change && (
                        <Card className="p-4 bg-gradient-to-br from-slate-900 to-slate-950 border border-emerald-500/40 shadow-xl space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-2">
                                <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/40 text-[10px]">
                                  Pending Confirmation
                                </Badge>
                                <span className="text-xs text-slate-400">Routine Modification Proposal</span>
                              </div>
                              <h4 className="text-sm font-semibold text-white mt-1">
                                {msg.proposed_change.title}
                              </h4>
                            </div>
                            <Layers className="w-5 h-5 text-emerald-400 shrink-0" />
                          </div>

                          <p className="text-xs text-slate-300 leading-relaxed">
                            {msg.proposed_change.description}
                          </p>

                          {/* Steps Comparison */}
                          {msg.proposed_change.proposed_steps && msg.proposed_change.proposed_steps.length > 0 && (
                            <div className="p-2.5 rounded-lg bg-slate-950/80 border border-slate-800 space-y-1">
                              <p className="text-[11px] font-semibold text-slate-300">Proposed Steps Regimen:</p>
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                {msg.proposed_change.proposed_steps.map((st, stIdx) => (
                                  <span
                                    key={stIdx}
                                    className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[11px] border border-slate-700"
                                  >
                                    {st}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Action Buttons */}
                          {confirmedProposals[msg.proposed_change.id] ? (
                            <div
                              className={cn(
                                "p-3 rounded-xl border flex items-center justify-between text-xs",
                                confirmedProposals[msg.proposed_change.id].status === "confirmed"
                                  ? "bg-emerald-950/30 border-emerald-500/30 text-emerald-300"
                                  : "bg-slate-800/50 border-slate-700 text-slate-400"
                              )}
                            >
                              <div className="flex items-center gap-2">
                                {confirmedProposals[msg.proposed_change.id].status === "confirmed" ? (
                                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                                ) : (
                                  <XCircle className="w-4 h-4 text-slate-400" />
                                )}
                                <span>{confirmedProposals[msg.proposed_change.id].message}</span>
                              </div>

                              {confirmedProposals[msg.proposed_change.id].status === "confirmed" && (
                                <Link
                                  href="/dashboard/routine"
                                  className="text-emerald-400 underline hover:text-emerald-300 font-semibold flex items-center gap-1"
                                >
                                  View Routine
                                  <ArrowRight className="w-3 h-3" />
                                </Link>
                              )}
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 pt-1">
                              <Button
                                size="sm"
                                disabled={actionLoading === msg.proposed_change.id}
                                onClick={() => handleConfirmAction(msg.proposed_change!, true)}
                                className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs h-8 gap-1.5"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Confirm & Update Routine (V2)
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={actionLoading === msg.proposed_change.id}
                                onClick={() => handleConfirmAction(msg.proposed_change!, false)}
                                className="border-slate-700 text-slate-300 hover:bg-slate-800 text-xs h-8 gap-1.5"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                Keep Current Routine
                              </Button>
                            </div>
                          )}
                        </Card>
                      )}

                      {/* Suggested Follow-Ups */}
                      {!isUser && msg.suggested_follow_ups && msg.suggested_follow_ups.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          {msg.suggested_follow_ups.map((sug, sIdx) => (
                            <button
                              key={sIdx}
                              onClick={() => handleSendMessage(sug)}
                              className="px-2.5 py-1 rounded-full text-[11px] bg-slate-850 hover:bg-slate-800 text-slate-300 hover:text-emerald-300 border border-slate-800 hover:border-emerald-500/30 transition-all text-left flex items-center gap-1"
                            >
                              <span>{sug}</span>
                              <ArrowRight className="w-2.5 h-2.5 opacity-60" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {/* Loading Indicator */}
            {loading && (
              <div className="flex gap-3 max-w-3xl mr-auto">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4 text-emerald-400 animate-pulse" />
                </div>
                <div className="p-4 rounded-2xl rounded-tl-none bg-slate-850/80 border border-slate-800 flex items-center gap-2 text-xs text-slate-400">
                  <div className="flex gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-bounce" />
                    <span className="w-1.5 h-1.5 rounded-full bg-teal-400 animate-bounce [animation-delay:0.2s]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-bounce [animation-delay:0.4s]" />
                  </div>
                  <span className="text-slate-400 ml-1">Consulting Skin Intelligence layers...</span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input Bar */}
          <footer className="p-3 md:p-4 border-t border-slate-800 bg-slate-950/70 backdrop-blur">
            <div className="max-w-4xl mx-auto space-y-2">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendMessage();
                }}
                className="relative flex items-center bg-slate-900 border border-slate-700/80 rounded-2xl focus-within:border-emerald-500/50 shadow-inner transition-colors"
              >
                <textarea
                  ref={textareaRef}
                  value={inputValue}
                  rows={1}
                  onChange={(e) => {
                    setInputValue(e.target.value);
                    e.target.style.height = "auto";
                    e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                  placeholder="Ask SkinSense AI about your routine, skin twin, ingredients, or progress..."
                  className="flex-1 bg-transparent py-3 px-4 text-xs md:text-sm text-white placeholder-slate-500 resize-none outline-none leading-relaxed"
                />

                <Button
                  type="submit"
                  size="sm"
                  disabled={!inputValue.trim() || loading}
                  className="mr-2 h-8 w-8 p-0 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-30 disabled:hover:bg-emerald-600 shrink-0"
                >
                  <Send className="w-4 h-4" />
                </Button>
              </form>

              <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
                <span>Press Enter to send, Shift+Enter for newline</span>
                <span className="flex items-center gap-1">
                  <ShieldAlert className="w-3 h-3 text-slate-400" />
                  Non-medical cosmetic skincare AI
                </span>
              </div>
            </div>
          </footer>
        </main>
      </div>
    </div>
  );
};
