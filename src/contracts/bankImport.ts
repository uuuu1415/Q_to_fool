import type { BankMeta, Question } from './catalog.ts'

// 文件由宿主选择并分配 sourceId。一本教材可以生成多道题，一道题也可引用多份材料。
export interface ImportSource {
  sourceId: string
  name: string
  mimeType: string
}

type Draft<T> = T extends Question ? Omit<T, 'id'> : never

export interface BankDraft {
  name: string
  description: string
  meta: BankMeta
  items: readonly {
    sources: readonly { sourceId: string; page?: number }[]
    question: Draft<Question> | { id: number }
  }[]
}

// 后续桌面导入和 MCP 工具共用，落库时才为新题分配全局题号。
export interface BankImport {
  extract(files: readonly ImportSource[]): Promise<BankDraft>
  commit(draft: BankDraft): Promise<{ bankId: number; questionIds: number[] }>
}
