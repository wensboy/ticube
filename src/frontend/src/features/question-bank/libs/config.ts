import type { JsonSchemaNode } from '@/features/settings/models/schema'
import type {
  QuestionBankConfigDocument,
  QuestionBankConfigGroup,
} from '@/features/question-bank/models/config'
import { questionBankService } from '@/services/biz/questionbank'

function documentOf(dto: {
  schema: Record<string, unknown>
  values: Record<string, QuestionBankConfigGroup>
  defaults: Record<string, QuestionBankConfigGroup>
}): QuestionBankConfigDocument {
  return {
    schema: dto.schema as JsonSchemaNode,
    values: dto.values,
    defaults: dto.defaults,
  }
}

/** loadQuestionBankConfig reads the schema and grouped values the config tab renders. */
export async function loadQuestionBankConfig(bankKey: string): Promise<QuestionBankConfigDocument> {
  return documentOf(await questionBankService.bankConfig(bankKey))
}

/** saveQuestionBankConfigGroup writes one config group and answers the stored document. */
export async function saveQuestionBankConfigGroup(
  bankKey: string,
  group: string,
  values: QuestionBankConfigGroup,
): Promise<QuestionBankConfigDocument> {
  return documentOf(await questionBankService.updateBankConfig({ bankKey, group, values }))
}
