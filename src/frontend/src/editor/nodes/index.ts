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
//   shared/          the pieces more than one family uses

import { keepsAnswerNode } from '@/editor/nodes/shared/answerBoundary'
import { chartExtensions } from '@/editor/nodes/chart'
import { judgementChoiceExtensions } from '@/editor/nodes/judgement'
import { imageExtensions } from '@/editor/nodes/image'
import { mathematicsExtensions } from '@/editor/nodes/mathematics'
import { multipleChoiceExtensions } from '@/editor/nodes/multiple-choice'
import { descriptiveAnswerExtensions } from '@/editor/nodes/descriptive'
import { programAnswerExtensions } from '@/editor/nodes/program'
import { singleChoiceExtensions } from '@/editor/nodes/single-choice'

export { chartExtensions, DataChart } from '@/editor/nodes/chart'
export { DescriptiveAnswer, descriptiveAnswerExtensions } from '@/editor/nodes/descriptive'
export {
  DynamicImage,
  ImageUpload,
  StaticImage,
  imageExtensions,
  type StaticImageLayout,
} from '@/editor/nodes/image'
export { JudgementChoice, judgementChoiceExtensions } from '@/editor/nodes/judgement'
export { BlockMathematics, InlineMathematics, mathematicsExtensions } from '@/editor/nodes/mathematics'
export {
  MultipleChoiceItem,
  MultipleChoiceList,
  multipleChoiceExtensions,
} from '@/editor/nodes/multiple-choice'
export { ProgramAnswer, programAnswerExtensions } from '@/editor/nodes/program'
export { ChoiceOptionRow } from '@/editor/nodes/shared/ChoiceOptionRow'
export { SingleChoiceItem, SingleChoiceList, singleChoiceExtensions } from '@/editor/nodes/single-choice'

/** AnswerGuard keeps the answer node in the document, whatever the edit was. */
export const AnswerGuard = keepsAnswerNode(['descriptiveAnswer', 'programAnswer'])

/** answerExtensions is every node the answer surface can hold. */
export const answerExtensions = [
  ...singleChoiceExtensions,
  ...multipleChoiceExtensions,
  ...judgementChoiceExtensions,
  ...descriptiveAnswerExtensions,
  ...programAnswerExtensions,
  AnswerGuard,
]

/** contentExtensions is every node the prose surfaces can hold: formulas, pictures and charts. */
export const contentExtensions = [...mathematicsExtensions, ...imageExtensions, ...chartExtensions]
