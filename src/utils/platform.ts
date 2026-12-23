/** Whether nopy runs on a Mac, whose keys and apps have names of their own. */
export function isMac(): boolean {
  return typeof navigator !== 'undefined' && navigator.platform.startsWith('Mac')
}
