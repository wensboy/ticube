import type { JsonSchemaNode } from '@/features/settings/models/schema'

/** QuestionBankConfigGroup is one config group's field values keyed by field name. */
export type QuestionBankConfigGroup = Record<string, unknown>

/** QuestionBankConfigDocument is the schema-driven config document the config tab renders. */
export type QuestionBankConfigDocument = {
  schema: JsonSchemaNode
  values: Record<string, QuestionBankConfigGroup>
  defaults: Record<string, QuestionBankConfigGroup>
}
