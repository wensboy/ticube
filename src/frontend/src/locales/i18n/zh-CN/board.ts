// Board holds the labels of the practice board: its question actions, its panel controls, the source switch and the
// paging under the question.
export const board = {
  actions: {
    copy: '复制 ID',
    hint: '提示',
    reset: '重置',
    verified: '已校验',
    verify: '校验',
    collection: '收藏',
    mark: '标记',
  },
  panels: {
    left: '左侧面板',
    right: '右侧面板',
    up: '上方面板',
    bottom: '下方面板',
    preceding: '上文',
    question: '题目',
    answer: '答案',
    following: '下文',
  },
  selectSource: '先在下方选择一个题源开始练习.',
  remark: '备注',
  remarkEmpty: '本题暂无备注',
  modes: {
    arrowLeftRight: '仅逆向循环',
    arrowRightLeft: '仅正向循环',
    rotateCcw: '双向循环',
    shuffle: '随机切换',
  },
  sourceSearch: '搜索题源',
  sourceEmpty: '暂无题源',
  pagination: {
    list: '题目列表',
    previous: '上一题',
    next: '下一题',
    position: (index: number, total: number) => `${index} / ${total}`,
  },
}
