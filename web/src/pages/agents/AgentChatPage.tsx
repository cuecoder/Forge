import { useState, useRef, useEffect, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  IconSend,
  IconPlus,
  IconRobot,
  IconChevronLeft,
  IconTrash,
  IconPaperclip,
  IconMicrophone,
  IconMicrophoneOff,
  IconBolt,
} from '@tabler/icons-react'
import { cn } from '@/lib/utils'

interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  ts: Date
  attachment?: string
}

interface Conversation {
  id: string
  title: string
  ts: Date
  messages: Message[]
}

let _c = 0
const uid = () => Math.random().toString(36).slice(2, 9)

const AGENT_NAMES: Record<string, string> = {
  '1': 'Support Bot',
  '2': 'Data Analyst',
  '3': 'Code Reviewer',
  '4': 'Onboarding Guide',
  '5': 'Sales Assistant',
  '6': 'Legal Summariser',
  '7': 'Log Analyser',
}

const MOCK_REPLIES = [
  "Understood. Let me work through that for you.",
  "Great question — here's what I found based on available context.",
  "On it. Here's a concise breakdown of your request.",
  "Got it. Processing your input now — here's my response.",
]

function fmt(d: Date) {
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function groupLabel(d: Date) {
  const diff = Date.now() - d.getTime()
  if (diff < 86_400_000) return 'Today'
  if (diff < 172_800_000) return 'Yesterday'
  if (diff < 7 * 86_400_000) return 'Previous 7 Days'
  return 'Previous 30 Days'
}

const GROUP_ORDER = ['Today', 'Yesterday', 'Previous 7 Days', 'Previous 30 Days']


// Web Speech API types
interface ISpeechRecognition extends EventTarget {
  lang: string
  interimResults: boolean
  continuous: boolean
  start(): void
  stop(): void
  onresult: ((e: ISpeechRecognitionEvent) => void) | null
  onend: (() => void) | null
  onerror: (() => void) | null
}
interface ISpeechRecognitionEvent {
  results: { [i: number]: { [j: number]: { transcript: string } }; length: number }
}
declare global {
  interface Window {
    SpeechRecognition: new () => ISpeechRecognition
    webkitSpeechRecognition: new () => ISpeechRecognition
  }
}

export function AgentChatPage() {
  const { agentId, conversationId } = useParams<{ agentId: string; conversationId?: string }>()
  const navigate = useNavigate()
  const agentName = AGENT_NAMES[agentId ?? ''] ?? 'Agent'

  const [convs, setConvs] = useState<Conversation[]>([])
  const [activeId, setActiveId] = useState<string | null>(conversationId ?? null)
  const [input, setInput] = useState('')
  const [thinking, setThinking] = useState(false)
  const [recording, setRecording] = useState(false)
  const [attachment, setAttachment] = useState<string | null>(null)

  const bottomRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const recognitionRef = useRef<ISpeechRecognition | null>(null)

  const active = convs.find((c) => c.id === activeId) ?? null
  const hasMessages = (active?.messages.length ?? 0) > 0

  useEffect(() => {
    if (hasMessages) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [active?.messages.length, thinking, hasMessages])

  const newChat = useCallback(() => {
    setActiveId(null)
    setInput('')
    setAttachment(null)
    navigate(`/agent/${agentId}`, { replace: true })
    setTimeout(() => textareaRef.current?.focus(), 40)
  }, [agentId, navigate])

  const switchConv = (id: string) => {
    setActiveId(id)
    navigate(`/agent/${agentId}/${id}`, { replace: true })
  }

  const deleteConv = (id: string, e: React.MouseEvent) => {
    e.stopPropagation()
    setConvs((p) => p.filter((c) => c.id !== id))
    if (activeId === id) newChat()
  }

  const send = async () => {
    const text = input.trim()
    if ((!text && !attachment) || thinking) return
    setInput('')
    setAttachment(null)
    if (textareaRef.current) textareaRef.current.style.height = 'auto'

    const userMsg: Message = {
      id: uid(),
      role: 'user',
      content: text || '📎 Attachment',
      ts: new Date(),
      attachment: attachment ?? undefined,
    }
    let cid = activeId

    if (!cid) {
      cid = `conv-${uid()}`
      const fresh: Conversation = {
        id: cid,
        title: (text || 'Attachment').slice(0, 45),
        ts: new Date(),
        messages: [userMsg],
      }
      setConvs((p) => [fresh, ...p])
      setActiveId(cid)
      navigate(`/agent/${agentId}/${cid}`, { replace: true })
    } else {
      setConvs((p) =>
        p.map((c) => c.id === cid ? { ...c, messages: [...c.messages, userMsg], ts: new Date() } : c)
      )
    }

    setThinking(true)
    await new Promise((r) => setTimeout(r, 1000 + Math.random() * 600))

    const reply: Message = {
      id: uid(),
      role: 'assistant',
      content: MOCK_REPLIES[_c++ % MOCK_REPLIES.length],
      ts: new Date(),
    }
    setConvs((p) =>
      p.map((c) => c.id === cid ? { ...c, messages: [...c.messages, reply] } : c)
    )
    setThinking(false)
  }

  const onKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() }
  }

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) setAttachment(file.name)
    e.target.value = ''
  }

  const toggleMic = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SR) { alert('Speech recognition not supported in this browser.'); return }

    if (recording) {
      recognitionRef.current?.stop()
      setRecording(false)
      return
    }

    const recognition = new SR()
    recognition.lang = 'en-US'
    recognition.interimResults = true
    recognition.continuous = false

    recognition.onresult = (e: ISpeechRecognitionEvent) => {
      let transcript = ''
      for (let i = 0; i < e.results.length; i++) transcript += e.results[i][0].transcript

      setInput(transcript)
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto'
        textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`
      }
    }
    recognition.onend = () => setRecording(false)
    recognition.onerror = () => setRecording(false)

    recognitionRef.current = recognition
    recognition.start()
    setRecording(true)
  }

  const grouped = convs.reduce<Record<string, Conversation[]>>((acc, c) => {
    const label = groupLabel(c.ts)
    ;(acc[label] ??= []).push(c)
    return acc
  }, {})

  return (
    <div className="flex h-screen overflow-hidden bg-[#F9F9F9]">

      {/* ── Left panel ── */}
      <div className="w-[220px] shrink-0 flex flex-col bg-white border-r border-[#EBEBEB]">

        {/* Logo */}
        <div className="flex items-center gap-2.5 px-4 h-[52px] border-b border-[#EBEBEB] shrink-0">
          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-[#1A1A1A]">
            <IconBolt size={12} className="text-white" />
          </div>
          <span className="text-[13px] font-semibold text-[#1A1A1A] tracking-tight">Forge</span>
        </div>

        {/* Back + New */}
        <div className="flex items-center justify-between px-3 py-2.5 border-b border-[#F0F0F0]">
          <button
            onClick={() => navigate('/agents')}
            className="flex items-center gap-1 text-[11px] text-[#9CA3AF] hover:text-[#1A1A1A] transition-colors"
          >
            <IconChevronLeft size={12} />
            Agents
          </button>
          <button
            onClick={newChat}
            className="flex items-center gap-1 text-[11px] font-medium text-[#F59E0B] hover:text-[#D97706] transition-colors"
          >
            <IconPlus size={12} />
            New chat
          </button>
        </div>

        {/* Agent name */}
        <div className="px-4 pt-3 pb-1">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#C4C4C4]">Agent</p>
          <p className="text-[12px] font-medium text-[#1A1A1A] mt-0.5 truncate">{agentName}</p>
        </div>

        {/* Conversation list */}
        <div className="flex-1 overflow-y-auto mt-1">
          {convs.length === 0 ? (
            <p className="px-4 py-8 text-[11px] text-[#C4C4C4] text-center leading-relaxed">
              No conversations yet
            </p>
          ) : (
            GROUP_ORDER.filter((g) => grouped[g]?.length).map((group) => (
              <div key={group}>
                <p className="px-4 pt-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#C4C4C4]">
                  {group}
                </p>
                {grouped[group].map((conv) => (
                  <button
                    key={conv.id}
                    onClick={() => switchConv(conv.id)}
                    className={cn(
                      'group relative w-full text-left px-4 py-2 transition-colors',
                      activeId === conv.id ? 'bg-[#F0F0F0]' : 'hover:bg-[#F7F7F7]'
                    )}
                  >
                    <p className={cn(
                      'text-[12px] truncate pr-6 leading-snug',
                      activeId === conv.id ? 'font-medium text-[#1A1A1A]' : 'text-[#3D3D3D]'
                    )}>
                      {conv.title}
                    </p>
                    <button
                      onClick={(e) => deleteConv(conv.id, e)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 h-5 w-5 flex items-center justify-center rounded opacity-0 group-hover:opacity-100 text-[#C4C4C4] hover:text-red-400 transition-all"
                    >
                      <IconTrash size={11} />
                    </button>
                  </button>
                ))}
              </div>
            ))
          )}
        </div>
      </div>

      {/* ── Chat area ── */}
      <div className="flex flex-1 flex-col min-w-0">

        {/* Topbar */}
        <div className="flex items-center px-6 h-[52px] border-b border-[#EBEBEB] bg-white shrink-0">
          <div className="flex items-center gap-2">
            <div className="h-6 w-6 rounded-full bg-[#FFFBEB] flex items-center justify-center">
              <IconRobot size={13} className="text-[#F59E0B]" />
            </div>
            <span className="text-[13px] font-semibold text-[#1A1A1A]">
              {active ? active.title : agentName}
            </span>
          </div>
        </div>

        {/* Messages scroll area */}
        <div className="flex-1 overflow-y-auto">
          {/* When no messages: center the empty state */}
          {!hasMessages && (
            <div className="flex h-full items-center justify-center">
              <div className="flex flex-col items-center gap-4 text-center">
                <div className="h-16 w-16 rounded-2xl bg-[#F3F4F6] flex items-center justify-center">
                  <IconRobot size={30} className="text-[#9CA3AF]" />
                </div>
                <div>
                  <p className="text-[16px] font-semibold text-[#1A1A1A]">{agentName}</p>
                  <p className="text-[13px] text-[#9CA3AF] mt-1">How can I help you today?</p>
                </div>
              </div>
            </div>
          )}

          {/* When messages exist: settle to bottom */}
          {hasMessages && active && (
            <div className="flex flex-col justify-end min-h-full px-8 py-6">
              <div className="flex flex-col gap-5 max-w-[720px] w-full mx-auto">
                {active.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={cn('flex gap-3', msg.role === 'user' ? 'flex-row-reverse' : 'flex-row')}
                  >
                    {msg.role === 'assistant' && (
                      <div className="h-7 w-7 rounded-full bg-[#FFFBEB] flex items-center justify-center shrink-0 mt-1">
                        <IconRobot size={13} className="text-[#F59E0B]" />
                      </div>
                    )}
                    <div className={cn('flex flex-col gap-1 max-w-[75%]', msg.role === 'user' ? 'items-end' : 'items-start')}>
                      {msg.attachment && (
                        <div className="flex items-center gap-1.5 text-[11px] text-[#F59E0B] bg-[#FFFBEB] rounded-lg px-2.5 py-1 mb-1">
                          <IconPaperclip size={11} />
                          {msg.attachment}
                        </div>
                      )}
                      <div className={cn(
                        'px-4 py-2.5 text-[13px] leading-relaxed',
                        msg.role === 'user'
                          ? 'bg-[#1A1A1A] text-white rounded-[18px] rounded-tr-[4px]'
                          : 'bg-white border border-[#EBEBEB] text-[#1A1A1A] rounded-[18px] rounded-tl-[4px] shadow-sm'
                      )}>
                        {msg.content}
                      </div>
                      <span className="text-[10px] text-[#C4C4C4] px-1">{fmt(msg.ts)}</span>
                    </div>
                  </div>
                ))}

                {thinking && (
                  <div className="flex gap-3">
                    <div className="h-7 w-7 rounded-full bg-[#FFFBEB] flex items-center justify-center shrink-0 mt-1">
                      <IconRobot size={13} className="text-[#F59E0B]" />
                    </div>
                    <div className="bg-white border border-[#EBEBEB] rounded-[18px] rounded-tl-[4px] px-4 py-3 flex items-center gap-1.5 shadow-sm">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#C4C4C4] animate-bounce [animation-delay:0ms]" />
                      <span className="h-1.5 w-1.5 rounded-full bg-[#C4C4C4] animate-bounce [animation-delay:160ms]" />
                      <span className="h-1.5 w-1.5 rounded-full bg-[#C4C4C4] animate-bounce [animation-delay:320ms]" />
                    </div>
                  </div>
                )}
                <div ref={bottomRef} />
              </div>
            </div>
          )}
        </div>

        {/* Input box */}
        <div className="px-8 pb-6 pt-3 shrink-0">
          <div className="max-w-[720px] mx-auto">
            {attachment && (
              <div className="flex items-center gap-2 mb-2 px-1">
                <IconPaperclip size={12} className="text-[#F59E0B]" />
                <span className="text-[11px] text-[#F59E0B] truncate">{attachment}</span>
                <button
                  onClick={() => setAttachment(null)}
                  className="text-[#C4C4C4] hover:text-red-400 text-[11px] ml-auto"
                >✕</button>
              </div>
            )}
            <div className={cn(
              'flex items-end gap-2 rounded-2xl border bg-white px-4 py-3 shadow-sm transition-colors',
              recording ? 'border-red-300' : 'border-[#DCDCDC] focus-within:border-[#9CA3AF]'
            )}>
              {/* Attach */}
              <button
                onClick={() => fileRef.current?.click()}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[#C4C4C4] hover:text-[#F59E0B] hover:bg-[#FFFBEB] transition-colors shrink-0"
                title="Attach file"
              >
                <IconPaperclip size={16} />
              </button>
              <input ref={fileRef} type="file" className="hidden" onChange={onFileChange} />

              {/* Textarea */}
              <textarea
                ref={textareaRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={onKey}
                placeholder={recording ? 'Listening…' : `Message ${agentName}…`}
                rows={1}
                className="flex-1 resize-none bg-transparent text-[13px] text-[#1A1A1A] placeholder:text-[#C4C4C4] focus:outline-none max-h-36 leading-relaxed py-0.5"
                onInput={(e) => {
                  const t = e.currentTarget
                  t.style.height = 'auto'
                  t.style.height = `${t.scrollHeight}px`
                }}
              />

              {/* Mic */}
              <button
                onClick={toggleMic}
                className={cn(
                  'flex h-7 w-7 items-center justify-center rounded-lg transition-colors shrink-0',
                  recording
                    ? 'bg-red-500 text-white animate-pulse'
                    : 'text-[#C4C4C4] hover:text-[#F59E0B] hover:bg-[#FFFBEB]'
                )}
                title={recording ? 'Stop recording' : 'Voice input'}
              >
                {recording ? <IconMicrophoneOff size={15} /> : <IconMicrophone size={15} />}
              </button>

              {/* Send */}
              <button
                onClick={send}
                disabled={(!input.trim() && !attachment) || thinking}
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1A1A1A] text-white disabled:opacity-25 hover:bg-[#333] transition-colors shrink-0"
              >
                <IconSend size={14} />
              </button>
            </div>
            <p className="mt-2 text-center text-[10px] text-[#C4C4C4]">
              Enter ↵ to send · Shift+Enter for new line
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
