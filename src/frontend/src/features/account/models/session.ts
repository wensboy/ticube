/** SessionAction mirrors the action column of user_sessions. */
export type SessionAction = 'sign_in' | 'sign_out' | 'sign_up' | 'sign_down'

/** SessionRecord is one row of the sign in history. */
export type SessionRecord = {
  /** id grows with insertion order, so the newest row carries the highest id. */
  id: number
  action: SessionAction
  /**
   * time is the display form (yyyy/MM/dd HH:mm:ss). The backend formats it: the renderer only ever prints the
   * string it was handed.
   */
  time: string
}

/** OnlineDay is one cell of the online heatmap. */
export type OnlineDay = {
  /** date is yyyy-MM-dd, the form the heatmap groups days by. */
  date: string
  /** minutes is how long the account stayed online that day. */
  minutes: number
}
