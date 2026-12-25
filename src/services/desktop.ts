import type { Identity, Connection, Setup } from '../contracts/identity'
import type { Catalog, BankInput, QuestionBank } from '../contracts/catalog'
import { invoke, isTauri } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import type { AgentProfile, AgentReply, ChatMessage } from '../contracts/desktop'

export const desktop = isTauri() ? getCurrentWindow() : null

type ProfileState = [profile: AgentProfile, hasKey: boolean | null]
interface ProfileInput {
  profile: AgentProfile
  key: string | null
  clear: boolean
}
interface AgentRequest {
  id: string
  base: string
  turn: {
    studyTask?: boolean
    context: unknown
    messages: { role: ChatMessage['role']; content: string }[]
  }
}

export const readCatalog = () => invoke<Catalog>('load_catalog')
export const writeBank = (bank: BankInput) => invoke<QuestionBank>('save_bank', { bank })
export const deleteBank = (id: number) => invoke<void>('delete_bank', { id })
export const writeQuestionTags = (id: number, tags: readonly string[], difficulty?: number) =>
  invoke<void>('save_question_tags', { id, tags, difficulty })
export const readWorkspace = (initial: string) =>
  invoke<{ data: string | null; revision: number }>('load_workspace', { initial })
export const writeWorkspace = (data: string, revision: number) =>
  invoke<number | null>('save_workspace', { data, revision })
export const getProfile = () => invoke<ProfileState | null>('get_profile')
export const saveProfile = (input: ProfileInput) => invoke<ProfileState>('configure', { ...input })
export const ask = (request: AgentRequest) => invoke<AgentReply>('ask', { ...request })
export const stop = (id: string) => invoke<void>('stop', { id })
export const getSetup = () => invoke<Setup | null>('get_setup')
export const restoreConnection = () => invoke<boolean>('restore_connection')
export const saveIdentity = (person: Identity) => invoke<void>('save_identity', { person })
export const testConnection = (connection: Connection, password: string) =>
  invoke<void>('test_connection', { connection, password })
export const activateSetup = (setup: Setup, password: string) =>
  invoke<void>('activate_setup', { setup, password })
export const signOut = () => invoke<void>('sign_out')
