import type { TitypeDto, TitypeInput } from '@/services/titype'

// titypes is mutable on purpose: a created question type has to survive the next read exactly like the backend
// row it stands in for, otherwise the switcher would drop it on the first refetch.
const titypes: TitypeDto[] = [
  {
    key: 'single',
    name: 'Single choice',
    description: 'One correct answer',
    icon: '',
    shortcut: 'Mod+1',
  },
  {
    key: 'multiple',
    name: 'Multiple choice',
    description: 'Several correct answers',
    icon: '',
    shortcut: 'Mod+2',
  },
  {
    key: 'blank',
    name: 'Fill in the blank',
    description: 'Write the answer',
    icon: '',
    shortcut: 'Mod+3',
  },
  {
    key: 'judge',
    name: 'True or false',
    description: 'Judge the statement',
    icon: '',
    shortcut: 'Mod+4',
  },
]

// toKey derives the identifier a backend would assign. A name without ascii letters, which includes every
// Chinese label, leaves an empty slug, so the fallback keeps the key usable rather than blank.
function toKey(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `${slug || 'titype'}-${titypes.length + 1}`
}

// listTitypesMock hands back a copy: the caller keeps the answer as its own state, and sharing the live array
// would make the next create land in that state once through the push and once through the append.
export function listTitypesMock(): TitypeDto[] {
  return [...titypes]
}

export function createTitypeMock(input: TitypeInput): TitypeDto {
  const created: TitypeDto = {
    key: toKey(input.name),
    name: input.name,
    description: input.description,
    icon: input.icon ?? '',
    shortcut: input.shortcut,
  }
  titypes.push(created)
  return created
}

// updateTitypeMock rewrites the editable fields and keeps the identity: the key is what the selection and the
// switcher refer to, so it never changes under an edit.
export function updateTitypeMock(key: string, input: TitypeInput): TitypeDto {
  const index = titypes.findIndex((titype) => titype.key === key)
  if (index < 0) {
    throw new Error(`unknown titype: ${key}`)
  }
  const updated: TitypeDto = {
    key,
    name: input.name,
    description: input.description,
    // An edit that leaves the icon out keeps the stored one, since the form only sends a data URL when a new file
    // was picked.
    icon: input.icon || titypes[index].icon,
    shortcut: input.shortcut,
  }
  titypes[index] = updated
  return updated
}

export function removeTitypeMock(key: string): void {
  const index = titypes.findIndex((titype) => titype.key === key)
  if (index >= 0) {
    titypes.splice(index, 1)
  }
}
