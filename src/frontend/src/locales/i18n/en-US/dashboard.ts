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
  questionType: {
    questionTypes: 'Question types',
    customQuestionTypes: 'Custom question types',
    internalQuestionTypes: 'Built-in question types',
    addQuestionType: 'Add question type',
    createTitle: 'Add question type',
    update: 'Update question type',
    delete: 'Delete question type',
    deleteDescription: (name: string) => `${name} will be removed from the switcher.`,
    empty: 'No question type',
    nameLabel: 'Name',
    descriptionLabel: 'Description',
    shortcutLabel: 'Shortcut',
    shortcutHint: 'Press a combination to record it',
    iconChoose: 'Choose icon',
    iconLabel: 'Icon',
    iconPlaceholder: 'Choose an SVG file',
    iconHint: 'SVG only',
    keyLabel: 'Key',
    errors: {
      keyRequired: 'Key is required.',
      keyTaken: 'That key is already used by another question type',
      nameRequired: 'Name is required.',
      nameTooLong: (max: number) => `Name is limited to ${max} characters`,
      descriptionTooLong: (max: number) => `Description is limited to ${max} characters`,
      iconFormat: 'Only SVG files are supported',
    },
    alerts: {
      createSuccess: {
        title: 'Question type created',
        content: 'The new question type is ready to use.',
      },
      updateSuccess: {
        title: 'Question type updated',
        content: 'The changes have been saved.',
      },
      saveFailed: {
        title: 'Save failed',
        content: 'The question type could not be saved. Please try again.',
      },
      deleteSuccess: {
        title: 'Question type deleted',
        content: 'The question type has been removed.',
      },
      deleteFailed: {
        title: 'Delete failed',
        content: 'The question type could not be removed. Please try again.',
      },
    },
  },
  user: {
    account: 'Account',
    notifications: 'Notifications',
    logout: 'Log out',
  },
}
