import { Badge } from '@/components/ui/badge'
import { Field, FieldLabel, FieldTitle } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableRow,
} from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import type { QuestionBank } from '@/features/question-bank/models/bank'
import { useText } from '@/locales'

// extraValue renders one extra entry: strings print as written, objects and arrays as their JSON text, and scalars as
// their string form. The extra map is free-form metadata, so the table must not assume a single shape.
function extraValue(value: unknown): string {
  if (typeof value === 'string') {
    return value
  }
  if (value === null || value === undefined) {
    return ''
  }
  if (typeof value === 'object') {
    return JSON.stringify(value)
  }
  return String(value)
}

// QuestionBankMeta reads the manifest back: every field takes a row of its own, edge to edge, so the panel scans
// like the list beside it. Nothing here writes - the manifest is the source of truth, and the controls that do
// write live on the config tab.
export function QuestionBankMeta({ bank }: { bank: QuestionBank }) {
  const text = useText()
  const messages = text.questionBank

  return (
    <div className="divide-y">
      <Field className="px-3 py-2.5">
        <FieldLabel htmlFor="bank-path">{messages.metaPathLabel}</FieldLabel>
        <Input id="bank-path" value={bank.path} readOnly className="text-muted-foreground" />
      </Field>
      <Field className="px-3 py-2.5">
        <FieldLabel htmlFor="bank-name">{messages.metaNameLabel}</FieldLabel>
        <Input id="bank-name" value={bank.name} readOnly className="text-muted-foreground" />
      </Field>
      <Field className="px-3 py-2.5">
        <FieldLabel htmlFor="bank-description">{messages.metaDescriptionLabel}</FieldLabel>
        {/* No fixed height and no inner scroll: the textarea grows with the text and the panel body is what
            scrolls. */}
        <Textarea
          id="bank-description"
          value={bank.description}
          readOnly
          className="text-muted-foreground"
        />
      </Field>
      <Field className="px-3 py-2.5">
        <FieldLabel htmlFor="bank-version">{messages.metaVersionLabel}</FieldLabel>
        <Input id="bank-version" value={bank.version} readOnly className="text-muted-foreground" />
      </Field>
      <Field className="px-3 py-2.5">
        <FieldLabel htmlFor="bank-author">{messages.metaAuthorLabel}</FieldLabel>
        <Input id="bank-author" value={bank.author} readOnly className="text-muted-foreground" />
      </Field>
      <Field className="px-3 py-2.5">
        <FieldTitle>{messages.metaTagsLabel}</FieldTitle>
        <div className="flex flex-wrap gap-1">
          {bank.tags.map((tag) => (
            <Badge key={tag} variant="secondary">
              {tag}
            </Badge>
          ))}
        </div>
      </Field>
      <Field className="px-3 py-2.5">
        <FieldTitle>{messages.metaExtraLabel}</FieldTitle>
        {/* Whatever the manifest holds under extra, in the order it was written. */}
        <Table>
          <TableBody>
            {Object.entries(bank.extra).map(([key, value]) => (
              <TableRow key={key}>
                <TableCell className="w-40 align-top font-mono text-xs break-all text-muted-foreground">
                  {key}
                </TableCell>
                <TableCell className="align-top font-mono text-xs break-words whitespace-pre-wrap">
                  {extraValue(value)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Field>
    </div>
  )
}
