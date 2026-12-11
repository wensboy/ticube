/**
 * documentReplacement marks the one legitimate way a whole document arrives: the host handing the editor a new one.
 *
 * The answer guard refuses any edit that would take the answer node out of the document. A question switch does exactly
 * that - the next question is a different kind, often with no answer node at all - so it has to be told apart from an
 * edit. Telling them apart by the shape of the transaction does not work: typing over a select-all is also a single
 * replacement of the whole document, and that is the case the guard exists for.
 *
 * So the replacement is announced instead of inferred: the code that opens another document wraps its call in
 * `replaceDocument`, and the guard stands aside for exactly those transactions.
 */
let depth = 0

/** replaceDocument runs a document replacement, and lets the guard know it is not an edit. */
export function replaceDocument<T>(run: () => T): T {
  depth += 1
  try {
    return run()
  } finally {
    depth -= 1
  }
}

/** isReplacingDocument answers whether a replacement is in progress, i.e. whether a transaction is not an edit. */
export function isReplacingDocument(): boolean {
  return depth > 0
}
