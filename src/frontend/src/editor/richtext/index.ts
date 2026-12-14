// The editor's public surface. Features import from here, never from the folders underneath: which file an export
// lives in is an implementation detail of this module.

export { AnswerToolbar, I18nSwitcher } from '@/editor/richtext/bars'
export { RichTextEditor, type RichTextEditorProps } from '@/editor/richtext/RichTextEditor'
export { useRichTextEditor, type RichTextValue } from '@/editor/richtext/core/useRichTextEditor'
export { buildSlashCommands, matchesCommand, type SlashCommand } from '@/editor/richtext/commands'
export { EditorBubbleMenu } from '@/editor/richtext/menus/EditorBubbleMenu'
export { SlashMenu } from '@/editor/richtext/menus/SlashMenu'
export { createSlashMenuExtension, type SlashKeyBridge } from '@/editor/richtext/menus/slashExtension'
export { extensionsFor, menusFor, type EditorPreset, type PresetMenus } from '@/editor/richtext/presets'
export {
  BlockMathematics,
  JudgementItem,
  JudgementList,
  DataChart,
  DynamicImage,
  DescriptiveInput,
  ImageUpload,
  InlineMathematics,
  MultipleChoiceItem,
  MultipleChoiceList,
  ProgramAnswer,
  SingleChoiceItem,
  SingleChoiceList,
  StaticImage,
  answerExtensions,
  judgementExtensions,
  chartExtensions,
  contentExtensions,
  descriptiveExtensions,
  imageExtensions,
  mathematicsExtensions,
  multipleChoiceExtensions,
  programAnswerExtensions,
  singleChoiceExtensions,
} from '@/editor/richtext/nodes'
