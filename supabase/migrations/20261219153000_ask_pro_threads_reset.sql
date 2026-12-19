-- 10x Text Pro Ask: add thread chart metadata + indexes and clear legacy cramped Ask chats for a fresh slate.
-- Only touches Ask chat tables (chat_messages, chat_sessions, ask_ai_cache).

ALTER TABLE public.chat_sessions
  ADD COLUMN IF NOT EXISTS chart_scope text NOT NULL DEFAULT 'self',
  ADD COLUMN IF NOT EXISTS chart_label text;

CREATE INDEX IF NOT EXISTS chat_sessions_profile_updated_idx
  ON public.chat_sessions (profile_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS chat_messages_session_created_idx
  ON public.chat_messages (session_id, created_at ASC);

DELETE FROM public.chat_messages;
DELETE FROM public.chat_sessions;
DELETE FROM public.ask_ai_cache;
