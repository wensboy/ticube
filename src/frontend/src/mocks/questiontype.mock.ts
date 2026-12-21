import type { QuestionTypeDto, QuestionTypeInput } from '@/services/biz/questiontype'

// questionTypes is mutable on purpose: a created question type has to survive the next read exactly like the backend
// row it stands in for, otherwise the switcher would drop it on the first refetch.
const questionTypes: QuestionTypeDto[] = [
  {
    key: 'single.choice',
    name: '单选题',
    description: '每题一个正确选项',
    icon: '',
    shortcut: 'Mod+1',
    internal: false,
  },
  {
    key: 'multiple.choice',
    name: '多选题',
    description: '每题可有多个正确选项',
    icon: '',
    shortcut: 'Mod+2',
    internal: false,
  },
  {
    key: 'descriptive',
    name: '简答题',
    description: '用文字作答',
    icon: '',
    shortcut: 'Mod+3',
    internal: false,
  },
  {
    key: 'judgement.choice',
    name: '判断题',
    description: '对给出的陈述判断真假',
    icon: '',
    shortcut: 'Mod+4',
    internal: false,
  },
  {
    key: 'program',
    name: '编程题',
    description: '写一段代码作答',
    icon: '',
    shortcut: 'Mod+5',
    internal: false,
  },
]

// listQuestionTypesMock hands back a copy: the caller keeps the answer as its own state, and sharing the live array
// would make the next create land in that state once through the push and once through the append.
export function listQuestionTypesMock(): QuestionTypeDto[] {
  return [...questionTypes]
}

export function createQuestionTypeMock(input: QuestionTypeInput): QuestionTypeDto {
  const key = input.key.trim()
  if (!key) {
    throw new Error('questionType key is required')
  }
  if (questionTypes.some((questionType) => questionType.key === key)) {
    throw new Error(`questionType key is already in use: ${key}`)
  }
  const created: QuestionTypeDto = {
    key,
    name: input.name,
    description: input.description,
    icon: input.icon ?? '',
    shortcut: input.shortcut,
    internal: false,
  }
  questionTypes.push(created)
  return created
}

// updateQuestionTypeMock rewrites the editable fields. The key is editable too, because it is the name a bank's source
// questionType is matched against and a row may have been created with the wrong one; renaming is refused when another row
// already holds the target key.
export function updateQuestionTypeMock(key: string, input: QuestionTypeInput): QuestionTypeDto {
  const index = questionTypes.findIndex((questionType) => questionType.key === key)
  if (index < 0) {
    throw new Error(`unknown questionType: ${key}`)
  }
  const nextKey = input.key.trim()
  if (!nextKey) {
    throw new Error('questionType key is required')
  }
  if (nextKey !== key && questionTypes.some((questionType) => questionType.key === nextKey)) {
    throw new Error(`questionType key is already in use: ${nextKey}`)
  }
  const updated: QuestionTypeDto = {
    key: nextKey,
    name: input.name,
    description: input.description,
    // An edit that leaves the icon out keeps the stored one, since the form only sends a data URL when a new file
    // was picked.
    icon: input.icon || questionTypes[index].icon,
    shortcut: input.shortcut,
    internal: false,
  }
  questionTypes[index] = updated
  return updated
}

export function removeQuestionTypeMock(key: string): void {
  const index = questionTypes.findIndex((questionType) => questionType.key === key)
  if (index >= 0) {
    questionTypes.splice(index, 1)
  }
}
