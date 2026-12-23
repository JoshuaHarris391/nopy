import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { ROOT_STATE } from '../../stores/navigationStore'
import { useChatStore } from '../../stores/chatStore'
import type { ChatSession } from '../../types/chat'

/**
 * The conversation at this address, or null until it is open. The store holds
 * one open conversation and is changed separately from the address, so the two
 * can differ for a moment: then this is null, never another conversation.
 *
 * An address with no conversation behind it becomes the companion's page.
 */
export function useOpenConversation(id: string | undefined): ChatSession | null {
  const navigate = useNavigate()
  const loaded = useChatStore((s) => s.loaded)
  const listed = useChatStore((s) => s.sessions.some((meta) => meta.id === id && meta.status === 'active'))
  const session = useChatStore((s) => (id && s.activeSession?.id === id ? s.activeSession : null))
  const isOpen = session !== null

  useEffect(() => {
    if (!id || !loaded || (listed && isOpen)) return
    let here = true
    // In place of the address, and as a page with nothing behind it, so no arrow leads back.
    const leave = () => { if (here) navigate('/chat', { replace: true, state: ROOT_STATE }) }
    if (listed) {
      void useChatStore.getState().loadSession(id)
        .catch((e) => console.error('[useOpenConversation] Could not open a conversation:', e))
        .then(() => { if (useChatStore.getState().activeSession?.id !== id) leave() })
    } else {
      leave()
    }
    return () => { here = false }
  }, [id, loaded, listed, isOpen, navigate])

  return session
}
