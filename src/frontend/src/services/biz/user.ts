import { z } from 'zod'
import { UserService as UserBinding } from '../../../bindings/github.com/wensboy/lightpc/backend/service/biz/user'
import type { AuthMeta } from '@/services/session'

// genderSchema mirrors the check constraint on user_profiles.gender, including the empty default.
const genderSchema = z.enum(['', 'male', 'female', 'other'])

// actionSchema mirrors the action column of user_sessions.
const actionSchema = z.enum(['sign_in', 'sign_out', 'sign_up', 'sign_down'])

// profileSchema validates the account rows the two profile cards render.
const profileSchema = z.object({
  uid: z.string(),
  uname: z.string(),
  account: z.string(),
  nickname: z.string().default(''),
  phone: z.string().default(''),
  email: z.string().default(''),
  avatar: z.string().default(''),
  gender: genderSchema.default(''),
  signature: z.string().default(''),
})

// recordSchema validates one entry of the history. The time is already formatted by the backend, so it stays a
// string here rather than becoming a date the renderer would have to reformat.
const recordSchema = z.object({
  id: z.number(),
  action: actionSchema,
  time: z.string(),
})

const recordsSchema = z.array(recordSchema).nullable().transform((value) => value ?? [])

// daySchema validates one heatmap cell. A day without activity arrives with a zero count, so the grid always
// covers the whole year.
const daySchema = z.object({
  date: z.string(),
  count: z.number().default(0),
})

// analysisSchema validates one year: the cells plus the total the footer prints. The total is the backend's answer,
// so the renderer never adds the cells up itself.
const analysisSchema = z.object({
  total: z.number().default(0),
  days: z.array(daySchema).nullable().transform((value) => value ?? []),
})

/** UserProfileDto is the identity and detail columns of one account. */
export type UserProfileDto = z.infer<typeof profileSchema>

/** UserSessionAction mirrors the action column of user_sessions. */
export type UserSessionAction = z.infer<typeof actionSchema>

/** UserSessionRecordDto is one entry of the session history. */
export type UserSessionRecordDto = z.infer<typeof recordSchema>

/** UserOnlineDayDto is one cell of the online heatmap. */
export type UserOnlineDayDto = z.infer<typeof daySchema>

/** UserOnlineAnalysisDto is one year of sign in activity: the cells and their total. */
export type UserOnlineAnalysisDto = z.infer<typeof analysisSchema>

/** UserProfileInput is what one save of the profile cards sends. */
export type UserProfileInput = {
  uname: string
  nickname: string
  phone: string
  email: string
  avatar: string
  gender: UserProfileDto['gender']
  signature: string
}

/** UserPasswordInput is what the password card sends. */
export type UserPasswordInput = {
  oldPassword: string
  newPassword: string
}

/** UserService is the contract the account feature depends on. */
export interface UserService {
  /** profile returns the stored account rows of the signed in pair. */
  profile(auth: AuthMeta): Promise<UserProfileDto>
  /** saveProfile writes every editable column and answers with the stored values. */
  saveProfile(auth: AuthMeta, input: UserProfileInput): Promise<UserProfileDto>
  /** changePassword replaces the password after checking the current one. */
  changePassword(auth: AuthMeta, input: UserPasswordInput): Promise<void>
  /** sessionRecords returns the newest history entries, newest first. */
  sessionRecords(auth: AuthMeta, limit: number): Promise<UserSessionRecordDto[]>
  /** onlineAnalysis returns one entry per day of the year and the total the footer prints. */
  onlineAnalysis(auth: AuthMeta, year: number): Promise<UserOnlineAnalysisDto>
}

// failure turns whatever the bridge threw into one message. A Go error crosses the boundary as text rather than as
// a rejected object, so the text is surfaced instead of being buried in a zod report that only says "expected object".
function failure(call: string, value: unknown): Error {
  return new Error(`user ${call} failed: ${typeof value === 'string' ? value : String(value)}`)
}

function parseProfile(value: unknown): UserProfileDto {
  if (typeof value === 'string') {
    throw failure('profile', value)
  }
  const parsed = profileSchema.safeParse(value)
  if (!parsed.success) {
    throw new Error(`user profile rejected: ${parsed.error.message}`)
  }
  return parsed.data
}

// userService talks to the backend. The account rows live in the database the store already opened, so nothing is
// mocked here: a mock would only hide a broken migration.
export const userService: UserService = {
  async profile(auth) {
    try {
      return parseProfile(await UserBinding.Profile(auth))
    } catch (cause: unknown) {
      throw cause instanceof Error ? cause : failure('profile', cause)
    }
  },

  async saveProfile(auth, input) {
    try {
      return parseProfile(await UserBinding.SaveProfile(auth, input))
    } catch (cause: unknown) {
      throw cause instanceof Error ? cause : failure('saveProfile', cause)
    }
  },

  async changePassword(auth, input) {
    await UserBinding.ChangePassword(auth, input)
  },

  async sessionRecords(auth, limit) {
    const parsed = recordsSchema.safeParse(await UserBinding.SessionRecords(auth, { limit }))
    if (!parsed.success) {
      throw new Error(`user session records rejected: ${parsed.error.message}`)
    }
    return parsed.data
  },

  async onlineAnalysis(auth, year) {
    const parsed = analysisSchema.safeParse(await UserBinding.OnlineAnalysis(auth, { year }))
    if (!parsed.success) {
      throw new Error(`user online analysis rejected: ${parsed.error.message}`)
    }
    return parsed.data
  },
}
