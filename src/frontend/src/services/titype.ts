import { createTitype, listTitypes, removeTitype, updateTitype } from '@/mocks'

/** TitypeDto is one question type the practice surface can switch to. */
export type TitypeDto = {
  /** key is the stable identifier the selection is stored under. */
  key: string
  /** name labels the row and the switcher trigger. The backend owns the wording. */
  name: string
  /** description is the one line note under the name in the trigger. */
  description: string
  /** icon is a URL loaded as-is; an empty string means the type has no mark of its own. */
  icon: string
  /** shortcut is the keyboard hint printed at the end of a row. */
  shortcut: string
}

/** TitypeInput is what the add dialog collects. Identity is the backend's to assign. */
export type TitypeInput = {
  name: string
  description: string
  shortcut: string
  /** icon is the uploaded mark as a data URL; leaving it out means the type has no mark of its own. */
  icon?: string
}

// TitypeService is the contract the shell depends on, independent of where the list comes from.
export interface TitypeService {
  list(): Promise<TitypeDto[]>
  /** create appends one question type and answers with the row as the backend stored it. */
  create(input: TitypeInput): Promise<TitypeDto>
  /** update rewrites the editable fields of one row and answers with the stored row. */
  update(key: string, input: TitypeInput): Promise<TitypeDto>
  /** remove drops one row. A key the backend does not hold is not an error. */
  remove(key: string): Promise<void>
}

// titypeService is the only place that knows whether the list is mocked. The switch lives in src/mocks, so no
// business component branches on it.
export const titypeService: TitypeService = {
  async list() {
    return listTitypes()
  },

  async create(input) {
    return createTitype(input)
  },

  async update(key, input) {
    return updateTitype(key, input)
  },

  async remove(key) {
    removeTitype(key)
  },
}
