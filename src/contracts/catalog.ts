export type Json =
  null | boolean | number | string | readonly Json[] | { readonly [key: string]: Json }

interface QuestionBase {
  readonly passage?: string
  readonly difficulty?: number
  readonly id: number
  readonly topic: string
  readonly tags: readonly string[]
  readonly text: string
  readonly why: string
}

export interface SingleQuestion extends QuestionBase {
  readonly format?: never
  readonly options: readonly string[]
  readonly answer: number
}

export interface TypedQuestion extends QuestionBase {
  readonly format: {
    readonly type: string
    readonly data: Json
  }
}
export type Question = SingleQuestion | TypedQuestion

export const levels = ['未标注', '简单', '中等', '困难']
export const orders = {
  sequential: '顺序练习',
  random: '随机练习',
  ascending: '从易到难',
  descending: '从难到易',
  mistakes: '错题优先',
}
export type PracticeOrder = keyof typeof orders
export type PracticeSource = number | 'all' | 'custom'

export interface BankMeta {
  readonly subject: string
  readonly category: string
  readonly tags: readonly string[]
  readonly difficulty: number
}

export interface QuestionBank {
  readonly meta?: BankMeta
  readonly id: number
  readonly name: string
  readonly description: string
  readonly questionIds: readonly number[]
}

export type BankInput = Omit<QuestionBank, 'id'> & { id?: number }
export interface Catalog {
  questions: readonly Question[]
  banks: readonly QuestionBank[]
}
