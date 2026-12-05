
// Common holds text shared by every module.
export const common = {
  app: {
    name: 'ticube',
  },
  placeholder: {
    pending: (feature: string) => `${feature} 尚未实现.`,
  },
  // action carries the two words a confirmation dialog always shows: the dialog title already states what it does,
  // so the buttons stay generic.
  // requiredMark follows a label whose value the form insists on.
  requiredMark: '*',
  action: {
    confirm: '确认',
    cancel: '取消',
  },
}
