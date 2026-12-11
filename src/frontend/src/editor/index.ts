// The editor's public surface. Features import from here, never from the folders underneath: which file an export
// lives in is an implementation detail of this module.

export { AnswerToolbar } from '@/editor/bars'
export { RichTextEditor, type RichTextEditorProps } from '@/editor/RichTextEditor'
export { useRichTextEditor, type RichTextValue } from '@/editor/core/useRichTextEditor'
export { buildSlashCommands, matchesCommand, type SlashCommand } from '@/editor/commands'
export { EditorBubbleMenu } from '@/editor/menus/EditorBubbleMenu'
export { SlashMenu } from '@/editor/menus/SlashMenu'
export { createSlashMenuExtension, type SlashKeyBridge } from '@/editor/menus/slashExtension'
export { extensionsFor, menusFor, type EditorPreset, type PresetMenus } from '@/editor/presets'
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
} from '@/editor/nodes'
