import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { TEXT_SIZES, DEFAULT_TEXT_SIZE, type UserSettings, type LlmProvider, type LlmConfig } from '../types/settings'
import type { ProfileScope } from '../types/profile'
import { recordJournalEntry } from './recentJournals'
import { DEFAULT_THERAPY, type TherapyType } from '../services/prompts/therapists'
import { DEFAULT_ANTHROPIC_MAIN_MODEL, DEFAULT_ANTHROPIC_LIGHTWEIGHT_MODEL } from '../services/models'
import { DEFAULT_JOURNAL_INDEX_LIMIT } from '../services/contextAssembler'

interface SettingsState extends UserSettings {
  setApiKey: (key: string) => void
  setPreferredModel: (model: string) => void
  setAnthropicLightweightModel: (model: string) => void
  completeOnboarding: () => void
  toggleSidebar: () => void
  setSidebarCollapsed: (collapsed: boolean) => void
  toggleSessionPanel: () => void
  setSessionPanelCollapsed: (collapsed: boolean) => void
  setShowTokenUsage: (value: boolean) => void
  setPrivateMode: (value: boolean) => void
  setProfileGenerationMode: (mode: 'incremental' | 'full') => void
  setProfileScope: (scope: ProfileScope) => void
  setMaxOutputTokens: (tokens: number) => void
  setContextBudget: (tokens: number) => void
  setJournalIndexLimit: (count: number) => void
  setModelContextWindowOverride: (tokens: number | null) => void
  setJournalPath: (path: string) => void
  recordJournal: (path: string) => void
  removeRecentJournal: (path: string) => void
  setTheme: (theme: 'light' | 'dark' | 'system') => void
  setEntryTextSize: (size: number) => void
  setTherapyType: (type: TherapyType) => void
  setProvider: (provider: LlmProvider) => void
  setLocalBaseUrl: (url: string) => void
  setLocalModel: (model: string) => void
  setLocalLightweightModel: (model: string) => void
  setOpenaiApiKey: (key: string) => void
  setOpenaiModel: (model: string) => void
  setOpenaiLightweightModel: (model: string) => void
  setVeniceApiKey: (key: string) => void
  setVeniceModel: (model: string) => void
  setVeniceLightweightModel: (model: string) => void
}

const DEFAULT_LOCAL_BASE_URL = 'http://localhost:1234/v1'

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      apiKey: '',
      preferredModel: DEFAULT_ANTHROPIC_MAIN_MODEL,
      anthropicLightweightModel: DEFAULT_ANTHROPIC_LIGHTWEIGHT_MODEL,
      maxOutputTokens: 4096,
      contextBudget: 500000,
      journalIndexLimit: DEFAULT_JOURNAL_INDEX_LIMIT,
      modelContextWindowOverride: null,
      onboardingComplete: false,
      sidebarCollapsed: false,
      sessionPanelCollapsed: false,
      showTokenUsage: false,
      privateMode: false,
      profileGenerationMode: 'incremental',
      profileScope: { kind: 'all' },
      journalPath: '',
      recentJournals: [],
      theme: 'system',
      entryTextSize: DEFAULT_TEXT_SIZE,
      therapyType: DEFAULT_THERAPY,
      provider: 'anthropic',
      localBaseUrl: DEFAULT_LOCAL_BASE_URL,
      localModel: '',
      localLightweightModel: '',
      openaiApiKey: '',
      openaiModel: '',
      openaiLightweightModel: '',
      veniceApiKey: '',
      veniceModel: '',
      veniceLightweightModel: '',

      setApiKey: (key) => set({ apiKey: key }),
      setPreferredModel: (model) => set({ preferredModel: model }),
      setAnthropicLightweightModel: (model) => set({ anthropicLightweightModel: model }),
      setMaxOutputTokens: (tokens) => set({ maxOutputTokens: tokens }),
      setContextBudget: (tokens) => set({ contextBudget: tokens }),
      setJournalIndexLimit: (count) => set({ journalIndexLimit: count }),
      setModelContextWindowOverride: (tokens) => set({ modelContextWindowOverride: tokens }),
      completeOnboarding: () => set({ onboardingComplete: true }),
      toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
      setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
      toggleSessionPanel: () => set((state) => ({ sessionPanelCollapsed: !state.sessionPanelCollapsed })),
      setSessionPanelCollapsed: (collapsed) => set({ sessionPanelCollapsed: collapsed }),
      setShowTokenUsage: (value) => set({ showTokenUsage: value }),
      setPrivateMode: (value) => set({ privateMode: value }),
      setProfileGenerationMode: (mode) => set({ profileGenerationMode: mode }),
      setProfileScope: (scope) => set({ profileScope: scope }),
      setJournalPath: (path) => set({ journalPath: path }),
      recordJournal: (path) => set((state) => ({ recentJournals: recordJournalEntry(state.recentJournals, path) })),
      removeRecentJournal: (path) => set((state) => ({ recentJournals: state.recentJournals.filter((j) => j.path !== path) })),
      setTheme: (theme) => set({ theme }),
      setEntryTextSize: (size) => set({ entryTextSize: size }),
      setTherapyType: (type) => set({ therapyType: type }),
      setProvider: (provider) => set({ provider }),
      setLocalBaseUrl: (url) => set({ localBaseUrl: url }),
      setLocalModel: (model) => set({ localModel: model }),
      setLocalLightweightModel: (model) => set({ localLightweightModel: model }),
      setOpenaiApiKey: (key) => set({ openaiApiKey: key }),
      setOpenaiModel: (model) => set({ openaiModel: model }),
      setOpenaiLightweightModel: (model) => set({ openaiLightweightModel: model }),
      setVeniceApiKey: (key) => set({ veniceApiKey: key }),
      setVeniceModel: (model) => set({ veniceModel: model }),
      setVeniceLightweightModel: (model) => set({ veniceLightweightModel: model }),
    }),
    {
      name: 'nopy-settings',
      version: 13,
      // v0 → v1 added the local-LLM fields (provider/localBaseUrl/localModel).
      // v1 → v2 added the OpenAI fields (openaiApiKey/openaiModel).
      // v2 → v3 added per-provider lightweight model slots. Anthropic seeds
      // to Haiku (sensible default); OpenAI/local seed blank — the dispatcher
      // falls back to the main slot when blank so users with single-model
      // setups (e.g. LM Studio) get a working zero-config experience.
      // v3 → v4 added the Context Workspace's modelContextWindowOverride
      // (null = auto-detect the model's window).
      // v4 → v5 added journalIndexLimit (how many entries the Journal Index
      // card injects; 0 = all). Seeds to the previous hardcoded default of 30.
      // v5 → v6 added recentJournals (the journal launcher's quick-pick list).
      // Existing users have a journalPath but no recents, so we seed the list
      // with their current journal — it shows up as the highlighted suggestion
      // on first launch into the new launcher. A fresh install has no persisted
      // blob, so migrate() never runs and recentJournals stays the empty default.
      // v6 → v7 added showTokenUsage (chat-header billed-token display). Seeds
      // OFF so existing users see no change until they opt in.
      // v7 → v8 added privateMode (journal-only mode that hides every AI
      // surface). Seeds OFF so the upgrade changes nothing until switched on.
      // v8 → v9 added profileGenerationMode (incremental vs full rewrite of the
      // full psychological profile). Seeds to 'incremental', the new default.
      // v9 → v10 added profileScope (which index records feed generation).
      // Seeds to every entry, which is what generation always did before.
      // v10 → v11 added the Venice provider fields (veniceApiKey/veniceModel
      // /veniceLightweightModel). Seeds blank — the provider is opt-in and
      // the dispatcher's fallback keeps single-model setups working.
      // v11 → v12 added entryTextSize. Seeds to the size every entry opened at
      // before it was remembered.
      // v12 → v13 puts the journal in use on the list of recent ones. Changing
      // journal in Settings used to leave it out.
      migrate: (persistedState, version) => {
        const state = persistedState as Partial<UserSettings> & Record<string, unknown>
        let next = state
        if (version < 1) {
          next = {
            ...next,
            provider: next.provider ?? 'anthropic',
            localBaseUrl: next.localBaseUrl ?? DEFAULT_LOCAL_BASE_URL,
            localModel: next.localModel ?? '',
          }
        }
        if (version < 2) {
          next = {
            ...next,
            openaiApiKey: next.openaiApiKey ?? '',
            openaiModel: next.openaiModel ?? '',
          }
        }
        if (version < 3) {
          next = {
            ...next,
            anthropicLightweightModel: next.anthropicLightweightModel ?? DEFAULT_ANTHROPIC_LIGHTWEIGHT_MODEL,
            localLightweightModel: next.localLightweightModel ?? '',
            openaiLightweightModel: next.openaiLightweightModel ?? '',
          }
        }
        if (version < 4) {
          next = {
            ...next,
            modelContextWindowOverride: next.modelContextWindowOverride ?? null,
          }
        }
        if (version < 5) {
          next = {
            ...next,
            journalIndexLimit: next.journalIndexLimit ?? DEFAULT_JOURNAL_INDEX_LIMIT,
          }
        }
        if (version < 6) {
          const jp = typeof next.journalPath === 'string' ? next.journalPath : ''
          next = {
            ...next,
            recentJournals: jp ? recordJournalEntry([], jp) : [],
          }
        }
        if (version < 7) {
          next = {
            ...next,
            showTokenUsage: next.showTokenUsage ?? false,
          }
        }
        if (version < 8) {
          next = {
            ...next,
            privateMode: next.privateMode ?? false,
          }
        }
        if (version < 9) {
          next = {
            ...next,
            profileGenerationMode: next.profileGenerationMode ?? 'incremental',
          }
        }
        if (version < 10) {
          next = {
            ...next,
            profileScope: next.profileScope ?? { kind: 'all' },
          }
        }
        if (version < 11) {
          next = {
            ...next,
            veniceApiKey: next.veniceApiKey ?? '',
            veniceModel: next.veniceModel ?? '',
            veniceLightweightModel: next.veniceLightweightModel ?? '',
          }
        }
        if (version < 12) {
          next = {
            ...next,
            entryTextSize: next.entryTextSize ?? DEFAULT_TEXT_SIZE,
          }
        }
        if (version < 13) {
          const { journalPath, recentJournals = [] } = next
          if (journalPath && !recentJournals.some((j) => j.path === journalPath)) {
            next = { ...next, recentJournals: recordJournalEntry(recentJournals, journalPath) }
          }
        }
        return next
      },
      // Runs on every load, after any migration. A text size nopy does not
      // have would leave the writer's own words unreadable, so it is replaced.
      merge: (saved, current) => {
        const merged = { ...current, ...(saved as Partial<SettingsState> | undefined) }
        return TEXT_SIZES.includes(merged.entryTextSize) ? merged : { ...merged, entryTextSize: DEFAULT_TEXT_SIZE }
      },
    }
  )
)

/**
 * Slice consumed by `services/llm.ts` to dispatch LLM calls. The `LlmConfig`
 * type lives in `types/settings.ts` so the dispatcher can import it without
 * pulling in the full store.
 *
 * Note the rename: the persisted key is `preferredModel` (kept for backward
 * compatibility with existing user data), but it's exposed to the dispatcher
 * as `anthropicMainModel` for symmetry with the OpenAI/local main slots.
 *
 * IMPORTANT: this selector returns a fresh object on every call, so React
 * components MUST wrap it in `useShallow` to avoid an infinite re-render
 * loop:
 *
 *   import { useShallow } from 'zustand/react/shallow'
 *   const llmConfig = useSettingsStore(useShallow(selectLlmConfig))
 *
 * Plain `getState()` calls outside React (e.g. inside imperative handlers)
 * don't need useShallow — they execute once and don't trigger renders.
 */
export const selectLlmConfig = (s: SettingsState): LlmConfig => ({
  provider: s.provider,
  apiKey: s.apiKey,
  anthropicMainModel: s.preferredModel,
  anthropicLightweightModel: s.anthropicLightweightModel,
  localBaseUrl: s.localBaseUrl,
  localModel: s.localModel,
  localLightweightModel: s.localLightweightModel,
  openaiApiKey: s.openaiApiKey,
  openaiModel: s.openaiModel,
  openaiLightweightModel: s.openaiLightweightModel,
  veniceApiKey: s.veniceApiKey,
  veniceModel: s.veniceModel,
  veniceLightweightModel: s.veniceLightweightModel,
})
