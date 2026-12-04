"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  ArrowLeft,
  Bot,
  MoreHorizontal,
  Search,
  Send,
  Smile,
  Image as ImageIcon,
  CheckCheck,
  Users,
  X,
  MessageCircle,
  UserRound,
  Home,
} from "lucide-react";
import { ScrayprLogo } from "./ScrayprGraphics";
import { TelegramCard } from "./TelegramCard";
import { WatchTogether } from "./WatchTogether";
import { EXTERNAL_LINK_PROPS, TELEGRAM_CHANNEL_URL } from "@/lib/community";

export interface ChatConversation {
  id: string;
  name: string;
  handle: string;
  avatarColor: string;
  avatarInitials: string;
  isOnline: boolean;
  unreadCount: number;
  roleTag: string;
}

export interface ChatMessage {
  id?: number;
  conversationId: string;
  senderName: string;
  senderType: "user" | "peer" | string;
  content: string;
  imageUrl?: string | null;
  timestampLabel: string;
}

const QUICK_EMOJIS = ["🔥", "⚽", "🏆", "🎯", "😉", "🚀", "👏", "💯", "👑", "⚡"];

const SHAREABLE_PHOTOS = [
  {
    label: "European Night Stadium",
    url: "/media/scraypr/stadium-hero.jpg",
  },
  {
    label: "Matchday Pitch & Ball",
    url: "/media/scraypr/stadium-hero.jpg",
  },
];

export function ChatView({
  conversations,
  messages,
  currentUsername,
  onSendMessage,
  myCode,
  onOpenDirect,
  onHome,
  onOpenAI,
}: {
  conversations: ChatConversation[];
  messages: ChatMessage[];
  currentUsername: string;
  onSendMessage: (payload: {
    conversationId: string;
    content: string;
    imageUrl?: string | null;
  }) => Promise<void>;
  /** Permanent user code, shown at the top of the people sheet. */
  myCode?: string | null;
  /** Opens the 1:1 chat screen (bottom tabs step aside there). */
  onOpenDirect?: () => void;
  onHome?: () => void;
  /** Opens the Scraypr AI room. Kept in the header so chat stays a standard messenger. */
  onOpenAI?: () => void;
}) {
  // Default to active conversation view matching the reference screenshot, with instant toggle to Chat List
  const [viewMode, setViewMode] = useState<"conversation" | "list">(
    "conversation"
  );
  const [activeConvId, setActiveConvId] = useState<string>("conv-main-lounge");
  const [searchQuery, setSearchQuery] = useState("");
  const [messageInput, setMessageInput] = useState("");
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showPhotoPicker, setShowPhotoPicker] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  /** Upload a predictor photo to Cloudflare R2, then attach it to the chat. */
  async function handleDeviceUpload(file: File) {
    if (!file.type.startsWith("image/")) return;
    setUploading(true);
    try {
      const res = await fetch("/api/files", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: file.name, contentType: file.type }),
      });
      const data = await res.json();
      if (data.status === "ok" && data.uploadUrl) {
        await fetch(data.uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": file.type },
          body: file,
        });
        setSelectedImage(data.url);
        setShowPhotoPicker(false);
      }
    } catch (err) {
      console.error("R2 upload failed:", err);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  const activeConversation =
    conversations.find((c) => c.id === activeConvId) || conversations[0];

  const activeMessages = messages.filter(
    (m) => m.conversationId === activeConvId
  );

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeMessages.length, activeConvId]);

  const filteredConversations = conversations.filter(
    (c) =>
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.handle.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.roleTag.toLowerCase().includes(searchQuery.toLowerCase())
  );

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!messageInput.trim() && !selectedImage) return;

    setSending(true);
    await onSendMessage({
      conversationId: activeConvId,
      content: messageInput.trim(),
      imageUrl: selectedImage,
    });
    setMessageInput("");
    setSelectedImage(null);
    setShowEmojiPicker(false);
    setShowPhotoPicker(false);
    setSending(false);
  }

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden">
      {/* Top Header — fixed height, never scrolls */}
      <div className="shrink-0 flex items-center justify-between px-4 pt-3 pb-2 border-b border-blue-400/10">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              if (viewMode === "conversation") {
                setViewMode("list");
              } else if (onHome) {
                onHome();
              } else {
                setViewMode("conversation");
              }
            }}
            className="w-9 h-9 rounded-xl scraypr-glass-pill flex items-center justify-center text-slate-200 hover:text-white cursor-pointer"
            title={
              viewMode === "conversation"
                ? "Back to the chat list"
                : "Back to Scraypr home"
            }
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-extrabold text-white tracking-tight">
                Chat
              </h1>
              {viewMode === "conversation" && activeConversation && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-400/30">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  {activeConversation.isOnline ? "Online" : "Away"}
                </span>
              )}
            </div>
            <p className="max-w-[190px] truncate text-[10.5px] text-slate-400">
              {viewMode === "conversation"
                ? activeConversation?.name || "Scraypr Matchday Chat"
                : `${conversations.length} Predictor Channels & Direct Chats`}
            </p>
          </div>
        </div>

        {/* Standard messenger actions: AI room, list, direct, more. */}
        <div className="flex items-center gap-1.5">
          {onOpenAI && (
            <button
              type="button"
              onClick={onOpenAI}
              className="px-2.5 py-1.5 rounded-xl scraypr-glass-pill text-[11px] font-semibold text-cyan-200 hover:text-white flex items-center gap-1.5 cursor-pointer"
              aria-label="Ask Scraypr AI"
            >
              <Bot className="w-3.5 h-3.5" />
              <span>AI</span>
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              setViewMode(viewMode === "conversation" ? "list" : "conversation")
            }
            className="px-2.5 py-1.5 rounded-xl scraypr-glass-pill text-[11px] font-semibold text-cyan-300 hover:text-white flex items-center gap-1.5 cursor-pointer"
          >
            <Users className="w-3.5 h-3.5" />
            <span>{viewMode === "conversation" ? "List" : "Messages"}</span>
          </button>

          {onOpenDirect && (
            <button
              type="button"
              onClick={onOpenDirect}
              className="px-3 py-1.5 rounded-xl scraypr-glass-pill text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
              aria-label="Open direct chat"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Direct</span>
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              setViewMode(viewMode === "conversation" ? "list" : "conversation")
            }
            className="w-9 h-9 rounded-xl scraypr-glass-pill flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
            aria-label="Chat options"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* The operator's live picture sits between the header and the messages:
          it never scrolls away, and it disappears when nothing is configured. */}
      <WatchTogether />

      {/* Everything above the composer lives in one scroll area; the input bar is
          a shrink-0 sibling so it is always welded to the bottom of the screen. */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4">
      {/* Horizontal Quick Conversation Switcher Strip */}
      <div className="flex flex-wrap items-center gap-2 pb-2 mb-2">
        {onOpenDirect && (
          <button
            type="button"
            onClick={onOpenDirect}
            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 flex items-center gap-1.5 cursor-pointer"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            Direct
          </button>
        )}
        <a
          href={TELEGRAM_CHANNEL_URL}
          {...EXTERNAL_LINK_PROPS}
          className="px-3 py-1.5 rounded-xl text-xs font-bold bg-sky-400/15 border border-sky-300/45 text-sky-200 flex items-center gap-1.5 cursor-pointer hover:bg-sky-400/25"
        >
          <Send className="w-3.5 h-3.5" />
          Telegram updates
        </a>
        {conversations.map((conv) => {
          const isSelected = conv.id === activeConvId;
          return (
            <button
              key={conv.id}
              type="button"
              onClick={() => {
                setActiveConvId(conv.id);
                setViewMode("conversation");
              }}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-2xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                isSelected
                  ? "bg-gradient-to-r from-indigo-600/80 to-purple-600/80 text-white border border-cyan-400/50 shadow-[0_4px_12px_rgba(99,102,241,0.35)]"
                  : "bg-[#111936]/90 text-slate-300 border border-white/10 hover:text-white"
              }`}
            >
              <span className="relative flex items-center justify-center w-5 h-5 rounded-full bg-gradient-to-br from-cyan-400 to-purple-600 text-[10px] font-bold text-white">
                {conv.avatarInitials}
                {conv.isOnline && (
                  <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-400 ring-1 ring-[#0B1026]" />
                )}
              </span>
              <span>{conv.name.replace("Scraypr ", "")}</span>
              {conv.unreadCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-cyan-400 text-[#050816] text-[10px] font-extrabold">
                  {conv.unreadCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* MODE 1: CHAT DIRECTORY / CONVERSATION LIST */}
      {viewMode === "list" ? (
        <div className="flex-1 space-y-3">
          {/* Pinned: where Scraypr drops match updates (and, soon, the group). */}
          <TelegramCard />

          {/* Chat Search Input */}
          <label className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl scraypr-input">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              placeholder="Search predictors or conversations..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-transparent text-xs text-white placeholder:text-slate-400 focus:outline-none"
            />
          </label>

          {/* Conversations List */}
          <div className="space-y-2.5">
            {filteredConversations.map((conv) => {
              const convMsgs = messages.filter(
                (m) => m.conversationId === conv.id
              );
              const lastMsg = convMsgs[convMsgs.length - 1];

              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => {
                    setActiveConvId(conv.id);
                    setViewMode("conversation");
                  }}
                  className="w-full p-3.5 rounded-2xl scraypr-glass-card hover:border-cyan-400/40 flex items-center justify-between gap-3 text-left transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative shrink-0">
                      {conv.avatarInitials === "S" ? (
                        <div className="w-12 h-12 rounded-full bg-[#151E42] border border-cyan-400/30 flex items-center justify-center">
                          <ScrayprLogo size={30} />
                        </div>
                      ) : (
                        <div
                          className={`w-12 h-12 rounded-full bg-gradient-to-br ${conv.avatarColor} flex items-center justify-center text-sm font-extrabold text-white shadow-md`}
                        >
                          {conv.avatarInitials}
                        </div>
                      )}
                      <span
                        className={`absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full ring-2 ring-[#0B1026] ${
                          conv.isOnline ? "bg-emerald-400" : "bg-slate-500"
                        }`}
                      />
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-white truncate">
                          {conv.name}
                        </span>
                        <span className="text-[10px] text-cyan-300/80 font-medium">
                          {conv.handle}
                        </span>
                      </div>
                      <p className="text-[11px] text-purple-300/80 font-medium">
                        {conv.roleTag}
                      </p>
                      <p className="text-xs text-slate-300 truncate mt-0.5">
                        {lastMsg
                          ? `${
                              lastMsg.senderType === "user" ? "You: " : ""
                            }${lastMsg.content}`
                          : "Start predicting together..."}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <span className="text-[10px] text-slate-400 font-medium">
                      {lastMsg?.timestampLabel || "Just now"}
                    </span>
                    {conv.unreadCount > 0 ? (
                      <span className="px-2 py-0.5 rounded-full bg-gradient-to-r from-cyan-400 to-blue-500 text-[#050816] text-[10px] font-extrabold">
                        {conv.unreadCount} new
                      </span>
                    ) : (
                      <span className="text-[10px] text-slate-500">Open →</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        /* MODE 2: INDIVIDUAL CONVERSATION SCREEN (Matches Reference Screenshot) */
        <div className="space-y-3.5 pb-3">
          <div className="space-y-3.5">
            {activeMessages.map((msg, idx) => {
              const isUser = msg.senderType === "user";
              return (
                <div
                  key={msg.id || idx}
                  className={`flex flex-col ${
                    isUser ? "items-end" : "items-start"
                  }`}
                >
                  <div
                    className={`flex items-end gap-2.5 max-w-[86%] ${
                      isUser ? "flex-row-reverse" : "flex-row"
                    }`}
                  >
                    {/* Peer Avatar with Scraypr "S" emblem matching reference screenshot */}
                    {!isUser && (
                      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500 via-purple-600 to-blue-600 p-1 flex items-center justify-center shrink-0 shadow-[0_0_12px_rgba(99,102,241,0.45)]">
                        <ScrayprLogo size={20} />
                      </div>
                    )}

                    <div className="space-y-2">
                      <div
                        className={`px-4 py-2.5 rounded-2xl text-xs font-medium leading-relaxed ${
                          isUser
                            ? "bg-gradient-to-r from-[#4355F9] to-[#6347F9] text-white rounded-br-sm shadow-[0_6px_20px_rgba(79,70,229,0.4)]"
                            : "bg-[#151D3C]/95 border border-blue-400/20 text-slate-100 rounded-bl-sm"
                        }`}
                      >
                        <p>{msg.content}</p>
                        {!isUser && (
                          <span className="block mt-1 text-[10px] text-slate-400">
                            {msg.timestampLabel}
                          </span>
                        )}
                      </div>

                      {/* Attached Stadium Image Card (Matching Reference Screenshot) */}
                      {msg.imageUrl && (
                        <div
                          onClick={() => setLightboxImage(msg.imageUrl!)}
                          className="rounded-2xl overflow-hidden border-2 border-indigo-400/35 shadow-[0_8px_24px_rgba(15,23,42,0.7)] cursor-pointer max-w-[230px] group"
                        >
                          <img
                            src={msg.imageUrl}
                            alt="Matchday Stadium Attachment"
                            className="w-full h-28 object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Outgoing timestamp + read checkmarks */}
                  {isUser && (
                    <div className="mt-1 flex items-center gap-1 text-[10px] text-slate-400 pr-1">
                      <span>{msg.timestampLabel}</span>
                      <CheckCheck className="w-3.5 h-3.5 text-cyan-400" />
                    </div>
                  )}
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>

          {/* Selected Photo Preview Banner */}
          {selectedImage && (
            <div className="mt-2 p-2 rounded-2xl bg-[#131C3E] border border-cyan-400/30 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <img
                  src={selectedImage}
                  alt="Preview"
                  className="w-12 h-9 rounded-lg object-cover"
                />
                <span className="text-xs text-cyan-200 font-medium">
                  Stadium photo attached
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedImage(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Photo Attachment Tray */}
          {showPhotoPicker && (
            <div className="mt-2 p-3 rounded-2xl scraypr-glass-card border border-cyan-400/30">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-white">
                  Share Matchday Stadium Photo
                </span>
                <button
                  type="button"
                  onClick={() => setShowPhotoPicker(false)}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {SHAREABLE_PHOTOS.map((photo) => (
                  <button
                    key={photo.url}
                    type="button"
                    onClick={() => {
                      setSelectedImage(photo.url);
                      setShowPhotoPicker(false);
                    }}
                    className="rounded-xl overflow-hidden border border-white/15 hover:border-cyan-400 text-left group cursor-pointer"
                  >
                    <img
                      src={photo.url}
                      alt={photo.label}
                      className="w-full h-16 object-cover"
                    />
                    <div className="p-1.5 bg-[#0B1026] text-[10px] font-semibold text-slate-200 truncate">
                      {photo.label}
                    </div>
                  </button>
                ))}
              </div>

              {/* Upload straight into Cloudflare R2 */}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="mt-2 w-full py-2 rounded-xl bg-[#0D142E] border border-cyan-400/25 text-[11px] font-bold text-cyan-200 hover:text-white disabled:opacity-60 cursor-pointer"
              >
                {uploading ? "Uploading to Cloudflare R2…" : "Upload a photo from your device"}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleDeviceUpload(f);
                }}
              />
            </div>
          )}

          {/* Emoji Picker Tray */}
          {showEmojiPicker && (
            <div className="mt-2 p-2.5 rounded-2xl scraypr-glass-card border border-purple-400/30 flex items-center justify-between gap-1 flex-wrap">
              {QUICK_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    setMessageInput((prev) => `${prev}${emoji}`);
                    setShowEmojiPicker(false);
                  }}
                  className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-base cursor-pointer"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}

        </div>
      )}
      </div>

      {/* Composer — pinned. shrink-0 sibling of the scroll area, with the iOS
          safe-area inset so it never hides behind the home indicator. */}
      {viewMode === "conversation" && (
      <div className="shrink-0 px-4 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] border-t border-blue-400/15 bg-[#060A1C]/95 backdrop-blur">
          <form
            onSubmit={handleSend}
            className="flex items-center gap-2 p-1.5 rounded-2xl bg-[#111938] border border-blue-400/25"
          >
            <button
              type="button"
              onClick={() => {
                setShowPhotoPicker(!showPhotoPicker);
                setShowEmojiPicker(false);
              }}
              className="w-9 h-9 rounded-xl bg-[#18224A] hover:bg-[#1F2C5E] flex items-center justify-center text-slate-300 hover:text-cyan-300 transition-colors cursor-pointer shrink-0"
              aria-label="Share photo"
              title="Attach stadium photo"
            >
              <ImageIcon className="w-4 h-4" />
            </button>

            <input
              type="text"
              placeholder={`Type a message as ${currentUsername}...`}
              value={messageInput}
              onChange={(e) => setMessageInput(e.target.value)}
              className="flex-1 bg-transparent text-xs text-white placeholder:text-slate-400 focus:outline-none px-1"
            />

            <button
              type="button"
              onClick={() => {
                setShowEmojiPicker(!showEmojiPicker);
                setShowPhotoPicker(false);
              }}
              className="w-8 h-8 rounded-xl flex items-center justify-center text-amber-300 hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              aria-label="Add emoji"
              title="Insert emoji"
            >
              <Smile className="w-5 h-5" />
            </button>

            <button
              type="submit"
              disabled={sending}
              className="w-10 h-10 rounded-full bg-gradient-to-tr from-indigo-600 via-purple-500 to-cyan-400 flex items-center justify-center text-white shadow-[0_0_14px_rgba(139,92,246,0.6)] hover:brightness-110 transition-all cursor-pointer shrink-0"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
      </div>
      )}


      {/* Lightbox Modal for Shared Stadium Image */}
      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div className="relative max-w-lg w-full rounded-3xl overflow-hidden border border-cyan-400/40 bg-[#080C21] p-2">
            <img
              src={lightboxImage}
              alt="Stadium Full View"
              className="w-full h-auto rounded-2xl"
            />
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              className="absolute top-4 right-4 w-9 h-9 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
