// Board holds the labels of the practice board: its question actions, its panel controls, the source switch and the
// paging under the question.
export const board = {
  actions: {
    copy: 'Copy id',
    hint: 'Hint',
    reset: 'Reset',
    verified: 'Verified',
    verify: 'Verify',
    collection: 'Collect',
    mark: 'Mark',
  },
  panels: {
    left: 'Left panel',
    right: 'Right panel',
    up: 'Upper panel',
    bottom: 'Lower panel',
    preceding: 'Preceding',
    question: 'Question',
    answer: 'Answer',
    following: 'Following',
  },
  selectSource: 'Pick a source below to start practising.',
  remark: 'Remark',
  remarkEmpty: 'No remark for this question',

  modes: {
    arrowLeftRight: 'Wrap backwards only',
    arrowRightLeft: 'Wrap forwards only',
    rotateCcw: 'Wrap both ways',
    shuffle: 'Shuffle',
  },
  sourceSearch: 'Search sources',
  sourceEmpty: 'No sources',
  pagination: {
    list: 'Question list',
    previous: 'Previous question',
    next: 'Next question',
    position: (index: number, total: number) => `${index} / ${total}`,
  },
}
