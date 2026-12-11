// Dashboard holds the shell text: navigation labels, the question type switcher and the user menu.
export const dashboard = {
  nav: {
    board: 'Board',
    questionBank: 'Question Bank',
    console: 'Console',
    command: 'Command',
    help: 'Get Help',
    settings: 'Settings',
  },
  titype: {
    titypes: 'Question types',
    addTitype: 'Add question type',
    createTitle: 'Add question type',
    update: 'Update question type',
    delete: 'Delete question type',
    deleteDescription: (name: string) => `${name} will be removed from the switcher.`,
    empty: 'No question type',
    nameLabel: 'Name',
    descriptionLabel: 'Description',
    shortcutLabel: 'Shortcut',
    shortcutHint: 'Press a combination to record it',
    iconChoose: 'Choose:',
    iconLabel: 'Icon',
    iconHint: 'SVG only',
    errors: {
      nameRequired: 'Enter a name',
      nameTooLong: (max: number) => `Name is limited to ${max} characters`,
      descriptionTooLong: (max: number) => `Description is limited to ${max} characters`,
      iconFormat: 'Only SVG files are supported',
    },
  },
  user: {
    account: 'Account',
    notifications: 'Notifications',
    logout: 'Log out',
  },
}
