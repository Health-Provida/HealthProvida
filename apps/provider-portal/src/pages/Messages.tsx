import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Inbox,
  MessageSquare,
  Search,
  Send,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { PageHeading } from "@/components/provider/ui-bits";
import { useProvider } from "@/lib/provider-store";
import { supabase } from "@/lib/supabase";
import {
  fetchProviderConversations,
  fetchProviderMessages,
  markProviderConversationRead,
  sendProviderMessage,
  type ProviderConversation,
  type ProviderMessage,
} from "@/lib/supabase-services";

function formatRelativeTime(dateStr: string): string {
  const d = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHrs = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHrs < 24) return `${diffHrs}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function formatFullTime(dateStr: string): string {
  return new Date(dateStr).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatDateLabel(dateStr: string): string {
  const d = new Date(dateStr);
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);

  if (d.toDateString() === now.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
}

export default function Messages() {
  const { hospital } = useProvider();
  const clinicId = hospital?.id ? Number(hospital.id) : null;

  const [conversations, setConversations] = useState<ProviderConversation[]>([]);
  const [convsLoading, setConvsLoading] = useState(true);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ProviderMessage[]>([]);
  const [msgsLoading, setMsgsLoading] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [sending, setSending] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [mobileShowThread, setMobileShowThread] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const loadConversations = useCallback(async () => {
    if (!clinicId) return;
    setConvsLoading(true);
    try {
      const data = await fetchProviderConversations();
      setConversations(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to load conversations";
      toast.error(message);
    } finally {
      setConvsLoading(false);
    }
  }, [clinicId]);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  const loadMessages = useCallback(async (convId: string) => {
    setMsgsLoading(true);
    try {
      const data = await fetchProviderMessages(convId);
      setMessages(data);
      await markProviderConversationRead(convId);
      setConversations((prev) =>
        prev.map((c) => (c.id === convId ? { ...c, unreadCount: 0 } : c)),
      );
      window.dispatchEvent(new CustomEvent("provider-messages-updated"));
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to load messages";
      toast.error(message);
    } finally {
      setMsgsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeConvId) {
      loadMessages(activeConvId);
    }
  }, [activeConvId, loadMessages]);

  // Realtime subscription for messages in the active conversation
  useEffect(() => {
    if (!activeConvId || !supabase) return;

    const client = supabase;
    const channel = client
      .channel(`messages:${activeConvId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${activeConvId}`,
        },
        (payload) => {
          const newMsg = payload.new as ProviderMessage;
          setMessages((prev) => {
            if (prev.some((m) => m.id === newMsg.id)) return prev;
            return [...prev, newMsg];
          });
          setConversations((prev) =>
            prev
              .map((c) =>
                c.id === activeConvId
                  ? {
                      ...c,
                      lastMessage: {
                        id: newMsg.id,
                        content: newMsg.content,
                        created_at: newMsg.created_at,
                        sender_type: newMsg.sender_type,
                        is_read: newMsg.is_read,
                      },
                      updated_at: newMsg.created_at,
                    }
                  : c,
              )
              .sort(
                (a, b) =>
                  new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime(),
              ),
          );
          if (newMsg.sender_type === "patient") {
            markProviderConversationRead(activeConvId)
              .then(() => {
                window.dispatchEvent(new CustomEvent("provider-messages-updated"));
              })
              .catch(() => {});
          }
        },
      )
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, [activeConvId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = replyText.trim();
    if (!trimmed || !activeConvId || sending) return;

    setSending(true);
    setReplyText("");

    const tempId = `temp-${Date.now()}`;
    const optimisticMsg: ProviderMessage = {
      id: tempId,
      conversation_id: activeConvId,
      sender_type: "provider",
      sender_id: null,
      content: trimmed,
      is_read: false,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticMsg]);

    try {
      const created = await sendProviderMessage(activeConvId, trimmed);
      setMessages((prev) => {
        const withoutTemp = prev.filter((m) => m.id !== tempId);
        if (withoutTemp.some((m) => m.id === created.id)) return withoutTemp;
        return [...withoutTemp, created];
      });
      setConversations((prev) =>
        prev
          .map((c) =>
            c.id === activeConvId
              ? {
                  ...c,
                  lastMessage: {
                    id: created.id,
                    content: created.content,
                    created_at: created.created_at,
                    sender_type: created.sender_type,
                    is_read: created.is_read,
                  },
                  updated_at: created.created_at,
                }
              : c,
          )
          .sort(
            (a, b) =>
              new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime(),
          ),
      );
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setReplyText(trimmed);
      const message = err instanceof Error ? err.message : "Failed to send message";
      toast.error(message);
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.patientName.toLowerCase().includes(q) ||
        c.patientEmail.toLowerCase().includes(q) ||
        (c.subject ?? "").toLowerCase().includes(q) ||
        (c.lastMessage?.content ?? "").toLowerCase().includes(q),
    );
  }, [conversations, searchQuery]);

  const activeConv = useMemo(
    () => conversations.find((c) => c.id === activeConvId) ?? null,
    [conversations, activeConvId],
  );

  const groupedMessages = useMemo(() => {
    const items: Array<
      | { type: "date"; key: string; date: string }
      | { type: "message"; key: string; message: ProviderMessage; showTime: boolean }
    > = [];

    messages.forEach((msg, idx) => {
      const dateKey = new Date(msg.created_at).toDateString();
      const prevDateKey =
        idx > 0 ? new Date(messages[idx - 1].created_at).toDateString() : null;
      if (dateKey !== prevDateKey) {
        items.push({ type: "date", key: `date-${dateKey}`, date: msg.created_at });
      }
      const nextMsg = messages[idx + 1];
      const showTime =
        !nextMsg ||
        nextMsg.sender_type !== msg.sender_type ||
        new Date(nextMsg.created_at).getTime() - new Date(msg.created_at).getTime() >
          300000;
      items.push({ type: "message", key: msg.id, message: msg, showTime });
    });

    return items;
  }, [messages]);

  return (
    <div>
      <PageHeading
        title="Messages"
        description={
          hospital
            ? `Patient inquiries and direct messages for ${hospital.name}.`
            : "Patient inquiries and direct messages."
        }
      />

      <Card className="overflow-hidden border bg-card shadow-sm" style={{ height: "calc(100vh - 210px)", minHeight: "520px" }}>
        <div className="flex h-full">
          {/* Left Panel — Conversation list */}
          <div
            className={`w-full md:w-[340px] md:min-w-[300px] border-r flex flex-col ${
              mobileShowThread ? "hidden md:flex" : "flex"
            }`}
          >
            <div className="border-b p-3.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search patient conversations…"
                  className="pl-9 pr-8"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <X className="size-3.5" />
                  </button>
                ) : null}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y">
              {convsLoading ? (
                <div className="space-y-3 p-4">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="flex items-start gap-3 animate-pulse">
                      <div className="size-10 rounded-full bg-muted shrink-0" />
                      <div className="flex-1 space-y-2">
                        <div className="h-4 w-32 rounded bg-muted" />
                        <div className="h-3 w-44 rounded bg-muted" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filteredConversations.length > 0 ? (
                filteredConversations.map((conv) => {
                  const isActive = conv.id === activeConvId;
                  const hasUnread = conv.unreadCount > 0;
                  return (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => {
                        setActiveConvId(conv.id);
                        setMobileShowThread(true);
                      }}
                      className={`w-full text-left p-3.5 transition-colors border-l-2 ${
                        isActive
                          ? "bg-primary/5 border-l-primary"
                          : "hover:bg-muted/50 border-l-transparent"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-primary font-semibold text-sm">
                          {conv.patientName.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p
                              className={`truncate text-sm ${
                                hasUnread ? "font-bold text-foreground" : "font-medium text-foreground"
                              }`}
                            >
                              {conv.patientName}
                            </p>
                            {conv.lastMessage ? (
                              <span className="shrink-0 text-[11px] text-muted-foreground">
                                {formatRelativeTime(conv.lastMessage.created_at)}
                              </span>
                            ) : null}
                          </div>
                          {conv.subject ? (
                            <p className="truncate text-[11px] text-muted-foreground">
                              {conv.subject}
                            </p>
                          ) : null}
                          <div className="mt-1 flex items-center justify-between gap-2">
                            <p
                              className={`truncate text-xs ${
                                hasUnread
                                  ? "font-medium text-foreground"
                                  : "text-muted-foreground"
                              }`}
                            >
                              {conv.lastMessage
                                ? `${conv.lastMessage.sender_type === "provider" ? "You: " : ""}${conv.lastMessage.content}`
                                : "No messages yet"}
                            </p>
                            {hasUnread ? (
                              <Badge className="h-5 min-w-5 shrink-0 justify-center rounded-full px-1.5 text-[10px]">
                                {conv.unreadCount > 9 ? "9+" : conv.unreadCount}
                              </Badge>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })
              ) : (
                <div className="flex h-full flex-col items-center justify-center p-6 text-center">
                  <div className="mb-3 grid size-12 place-items-center rounded-xl bg-muted text-muted-foreground">
                    <Inbox className="size-6" />
                  </div>
                  <p className="text-sm font-medium text-foreground">
                    {conversations.length > 0 ? "No matching conversations" : "No messages yet"}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {conversations.length > 0
                      ? "Try adjusting your search query."
                      : "Patient messages for your clinic will appear here."}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Right Panel — Message Thread */}
          <div
            className={`flex-1 flex flex-col min-w-0 ${
              !mobileShowThread ? "hidden md:flex" : "flex"
            }`}
          >
            {activeConv ? (
              <>
                <div className="flex items-center gap-3 border-b bg-card px-4 py-3">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="md:hidden shrink-0"
                    onClick={() => setMobileShowThread(false)}
                  >
                    <ArrowLeft className="size-4" />
                  </Button>
                  <div className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                    <User className="size-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-semibold text-foreground">
                      {activeConv.patientName}
                    </h3>
                    <p className="truncate text-xs text-muted-foreground">
                      {activeConv.patientEmail || activeConv.subject || "Patient"}
                    </p>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto bg-muted/20 px-4 py-3 space-y-2">
                  {msgsLoading ? (
                    <div className="space-y-4 py-4 animate-pulse">
                      <div className="flex justify-start">
                        <div className="h-10 w-48 rounded-2xl bg-muted" />
                      </div>
                      <div className="flex justify-end">
                        <div className="h-10 w-44 rounded-2xl bg-primary/20" />
                      </div>
                      <div className="flex justify-start">
                        <div className="h-14 w-56 rounded-2xl bg-muted" />
                      </div>
                    </div>
                  ) : messages.length > 0 ? (
                    <>
                      {groupedMessages.map((item) => {
                        if (item.type === "date") {
                          return (
                            <div key={item.key} className="my-3 flex items-center gap-3">
                              <div className="h-px flex-1 bg-border" />
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                                {formatDateLabel(item.date)}
                              </span>
                              <div className="h-px flex-1 bg-border" />
                            </div>
                          );
                        }
                        const isProvider = item.message.sender_type === "provider";
                        return (
                          <div
                            key={item.key}
                            className={`flex ${isProvider ? "justify-end" : "justify-start"}`}
                          >
                            <div className="max-w-[78%] sm:max-w-[68%]">
                              <div
                                className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                                  isProvider
                                    ? "rounded-br-sm bg-primary text-primary-foreground shadow-xs"
                                    : "rounded-bl-sm border bg-card text-card-foreground shadow-xs"
                                }`}
                              >
                                {item.message.content}
                              </div>
                              {item.showTime ? (
                                <p
                                  className={`mt-1 px-1 text-[10px] text-muted-foreground ${
                                    isProvider ? "text-right" : "text-left"
                                  }`}
                                >
                                  {formatFullTime(item.message.created_at)}
                                  {isProvider && item.message.is_read ? (
                                    <CheckCircle2 className="ml-1 inline-block size-3 text-primary" />
                                  ) : null}
                                </p>
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                      <div ref={messagesEndRef} />
                    </>
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                      <div className="mb-3 grid size-12 place-items-center rounded-xl bg-primary/10 text-primary">
                        <MessageSquare className="size-6" />
                      </div>
                      <p className="text-sm font-medium text-foreground">No messages yet</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Send a reply to begin chatting with this patient.
                      </p>
                    </div>
                  )}
                </div>

                <form
                  onSubmit={handleSend}
                  className="flex items-end gap-2.5 border-t bg-card p-3.5"
                >
                  <Textarea
                    ref={inputRef}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleSend(e);
                      }
                    }}
                    placeholder="Write a reply…"
                    rows={1}
                    className="min-h-[42px] max-h-[120px] resize-none"
                  />
                  <Button
                    type="submit"
                    disabled={!replyText.trim() || sending}
                    className="h-[42px] shrink-0 px-4"
                  >
                    <Send className="size-4" />
                    <span className="sr-only sm:not-sr-only sm:ml-1.5">Send</span>
                  </Button>
                </form>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
                <div className="mb-4 grid size-16 place-items-center rounded-2xl bg-primary/10 text-primary">
                  <MessageSquare className="size-8" />
                </div>
                <h3 className="text-base font-semibold text-foreground">
                  Select a Conversation
                </h3>
                <p className="mt-1 max-w-xs text-sm text-muted-foreground">
                  Choose a patient conversation from the left panel to view messages and reply.
                </p>
              </div>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}
