// The editor's public surface. Features import from here, never from the folders underneath: which file an export
// lives in is an implementation detail of this module.

export { RichTextEditor, type RichTextEditorProps } from '@/editor/RichTextEditor'
export { useRichTextEditor, type RichTextValue } from '@/editor/core/useRichTextEditor'
export { buildSlashCommands, matchesCommand, type SlashCommand } from '@/editor/commands'
export { EditorBubbleMenu } from '@/editor/menus/EditorBubbleMenu'
export { SlashMenu } from '@/editor/menus/SlashMenu'
export { createSlashMenuExtension, type SlashKeyBridge } from '@/editor/menus/slashExtension'
export { extensionsFor, menusFor, type EditorPreset, type PresetMenus } from '@/editor/presets'
export {
  BlockMathematics,
  JudgementChoice,
  ContentImage,
  DataChart,
  DescriptiveAnswer,
  InlineMathematics,
  MultipleChoiceItem,
  MultipleChoiceList,
  ProgramAnswer,
  SingleChoiceItem,
  SingleChoiceList,
  answerExtensions,
  judgementChoiceExtensions,
  chartExtensions,
  contentExtensions,
  descriptiveAnswerExtensions,
  imageExtensions,
  mathematicsExtensions,
  multipleChoiceExtensions,
  programAnswerExtensions,
  singleChoiceExtensions,
} from '@/editor/nodes'
