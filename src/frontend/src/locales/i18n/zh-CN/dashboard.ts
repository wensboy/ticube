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
  titype: {
    titypes: '题型',
    addTitype: '添加题型',
    createTitle: '添加题型',
    update: '更新题型',
    delete: '删除题型',
    deleteDescription: (name: string) => `将从切换器中移除 ${name}.`,
    empty: '暂无题型',
    nameLabel: '名称',
    descriptionLabel: '描述',
    shortcutLabel: '快捷键',
    shortcutHint: '按下组合键自动填入',
    iconChoose: '选择:',
    iconLabel: '图标',
    iconHint: '仅支持 SVG',
    errors: {
      nameRequired: '请填写名称',
      nameTooLong: (max: number) => `名称最多 ${max} 个字符`,
      descriptionTooLong: (max: number) => `描述最多 ${max} 个字符`,
      iconFormat: '仅支持 SVG 文件',
    },
  },
  user: {
    name: 'lightpc 用户',
    account: '账户',
    notifications: '通知',
    logout: '退出登录',
  },
}
