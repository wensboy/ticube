// Common holds text shared by every module.
export const common = {
  app: {
    name: 'ticube',
  },
  placeholder: {
    pending: (feature: string) => `${feature} is not implemented yet.`,
  },
  // action carries the two words a confirmation dialog always shows: the dialog title already states what it does,
  // so the buttons stay generic.
  // requiredMark follows a label whose value the form insists on.
  requiredMark: '*',
  action: {
    confirm: 'Confirm',
    cancel: 'Cancel',
  },
  alerts: {
    invalidForm: {
      title: 'Check the form',
      content: 'Some required fields are missing or invalid.',
    },
  },
}
