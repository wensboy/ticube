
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
  alerts: {
    invalidForm: {
      title: '请检查表单',
      content: '部分必填项缺失或格式不正确.',
    },
  },
}
