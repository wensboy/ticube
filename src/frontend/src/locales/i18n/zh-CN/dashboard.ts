// Dashboard holds the shell text: navigation labels, the question type switcher and the user menu.
export const dashboard = {
  nav: {
    board: '看板',
    questionBank: '题库',
    console: '控制台',
    command: '命令',
    help: '帮助',
    settings: '设置',
  },
  questionType: {
    questionTypes: '题型',
    customQuestionTypes: '自定义题型',
    internalQuestionTypes: '内置题型',
    addQuestionType: '添加题型',
    createTitle: '添加题型',
    update: '更新题型',
    delete: '删除题型',
    deleteDescription: (name: string) => `将从切换器中移除 ${name}.`,
    empty: '暂无题型',
    nameLabel: '名称',
    descriptionLabel: '描述',
    shortcutLabel: '快捷键',
    shortcutHint: '按下组合键自动填入',
    iconChoose: '选择图标',
    iconLabel: '图标',
    iconPlaceholder: '选择一个 SVG 文件',
    iconHint: '仅支持 SVG',
    keyLabel: '标识',
    errors: {
      keyRequired: '标识不能为空.',
      keyTaken: '该标识已被其他题型使用',
      nameRequired: '名称不能为空.',
      nameTooLong: (max: number) => `名称最多 ${max} 个字符`,
      descriptionTooLong: (max: number) => `描述最多 ${max} 个字符`,
      iconFormat: '仅支持 SVG 文件',
    },
    alerts: {
      createSuccess: {
        title: '题型已创建',
        content: '新题型已可以使用.',
      },
      updateSuccess: {
        title: '题型已更新',
        content: '修改已保存.',
      },
      saveFailed: {
        title: '保存失败',
        content: '题型保存失败, 请稍后重试.',
      },
      deleteSuccess: {
        title: '题型已删除',
        content: '该题型已移除.',
      },
      deleteFailed: {
        title: '删除失败',
        content: '题型删除失败, 请稍后重试.',
      },
    },
  },
  user: {
    account: '账户',
    notifications: '通知',
    logout: '退出登录',
  },
}
