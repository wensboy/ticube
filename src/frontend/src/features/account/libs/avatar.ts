/**
 * DEFAULT_AVATAR is what an account that has never uploaded one is drawn with.
 *
 * The avatar column is a string, and a new account arrives with an empty one. An empty source is not an image: the
 * avatar component would fall back to initials, which is a placeholder for a missing picture rather than the picture
 * this application gives everyone to begin with.
 */
export const DEFAULT_AVATAR = '/avatar-moty.png'

/** avatarOrDefault answers the source to draw for a stored avatar value. */
export function avatarOrDefault(avatar: string | null | undefined): string {
  return avatar && avatar.trim().length > 0 ? avatar : DEFAULT_AVATAR
}
