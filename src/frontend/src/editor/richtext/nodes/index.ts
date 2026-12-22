// One directory per node family, so a node, its view and whatever it grows later live together.
//
//   single-choice/   list of options, exactly one answer
//   multiple-choice/ list of options, any number of answers
//   judgement/       atom: a statement answered true or false
//   descriptive/     writing area for short answers, calculations and explanations
//   program/         writing area for code
//   mathematics/     inline and block formulas (KaTeX)
//   image/           pictures
//   chart/           charts drawn from values, and structural diagrams later
//   i18n/            a group of variants, one per language
//   shared/          the pieces more than one family uses

import { keepsAnswerNode } from '@/editor/richtext/nodes/shared/answerBoundary'
import { chartExtensions } from '@/editor/richtext/nodes/chart'
import { judgementExtensions } from '@/editor/richtext/nodes/judgement'
import { i18nExtensions } from '@/editor/richtext/nodes/i18n'
import { imageExtensions } from '@/editor/richtext/nodes/image'
import { mathematicsExtensions } from '@/editor/richtext/nodes/mathematics'
import { multipleChoiceExtensions } from '@/editor/richtext/nodes/multiple-choice'
import { descriptiveExtensions } from '@/editor/richtext/nodes/descriptive'
import { programAnswerExtensions } from '@/editor/richtext/nodes/program'
import { singleChoiceExtensions } from '@/editor/richtext/nodes/single-choice'

export { chartExtensions, DataChart } from '@/editor/richtext/nodes/chart'
export { DescriptiveInput, descriptiveExtensions } from '@/editor/richtext/nodes/descriptive'
export {
  DynamicImage,
  ImageUpload,
  StaticImage,
  imageExtensions,
  type StaticImageLayout,
} from '@/editor/richtext/nodes/image'
export { I18nGroup, I18nParagraph, I18nText, i18nExtensions } from '@/editor/richtext/nodes/i18n'
export { JudgementItem, JudgementList, judgementExtensions } from '@/editor/richtext/nodes/judgement'
export { BlockMathematics, InlineMathematics, mathematicsExtensions } from '@/editor/richtext/nodes/mathematics'
export {
  MultipleChoiceItem,
  MultipleChoiceList,
  multipleChoiceExtensions,
} from '@/editor/richtext/nodes/multiple-choice'
export { ProgramAnswer, programAnswerExtensions } from '@/editor/richtext/nodes/program'
export { Remark, remarkExtensions } from '@/editor/richtext/nodes/remark'
export { ChoiceOptionRow } from '@/editor/richtext/nodes/shared/ChoiceOptionRow'
export { SingleChoiceItem, SingleChoiceList, singleChoiceExtensions } from '@/editor/richtext/nodes/single-choice'

/** AnswerGuard keeps the answer node in the document, whatever the edit was. */
export const AnswerGuard = keepsAnswerNode(['descriptiveInput', 'programAnswer'])

/** answerExtensions is every node the answer surface can hold. */
export const answerExtensions = [
  ...singleChoiceExtensions,
  ...multipleChoiceExtensions,
  ...judgementExtensions,
  ...descriptiveExtensions,
  ...programAnswerExtensions,
  AnswerGuard,
]

/**
 * contentExtensions is every node the prose surfaces can hold: formulas, pictures, charts, and the translated
 * paragraph, which is prose in more than one language.
 */
export const contentExtensions = [
  ...mathematicsExtensions,
  ...imageExtensions,
  ...chartExtensions,
  ...i18nExtensions,
]
