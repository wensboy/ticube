import type {
  BankConfig,
  QuestionBank,
  QuestionChunk,
  QuestionSource,
} from '@/features/question-bank/models/bank'

// configWith fills the program side controls a freshly imported bank starts with, so each entry below only spells
// the fields worth showing.
function configWith(patch: Partial<BankConfig>): BankConfig {
  return {
    exportPath: '',
    verifier: 'strict',
    updateMode: 'manual',
    updateEndpoint: '',
    updateInterval: 0,
    ...patch,
  }
}

// sourceSeeds is a source before the parser has run on it: the name and the count are what an import knows.
type SourceSeed = { key: string; name: string; count: number }

// BankSeed is a shelf entry before its sources were parsed.
type BankSeed = Omit<QuestionBank, 'sources'> & { sources: SourceSeed[] }

// titypes cycles the manifest enum so the badges show more than one value.
const titypes = ['single.choice', 'multiple.choice', 'fill', 'descriptive', 'program']

// buildChunks generates the parsed blocks of one source. Ids follow the manifest's QC-001 shape, and every seventh
// prompt runs long so the row has something to truncate.
/** practisedAt spreads the practice dates over a few weeks, newest first, so the sort has something to reorder. */
function practisedAt(index: number): string {
  const base = Date.UTC(2026, 11, 9, 18, 30, 0)
  return new Date(base - index * 7_200_000 - (index % 5) * 60_000).toISOString()
}

function buildChunks(total: number): QuestionChunk[] {
  return Array.from({ length: total }, (_, index) => ({
    id: `QC-${String(index + 1).padStart(3, '0')}`,
    question:
      index % 7 === 0
        ? `Question ${index + 1}: which of the listed statements still holds once the surrounding conditions are applied, and why?`
        : `Question ${index + 1}.`,
    // Roughly a third of the shelf ends up collected, a fifth marked: enough of each to exercise both filters.
    collected: index % 3 === 0,
    marked: index % 5 === 0,
    // Every seventh question has never been answered, so the '-' state is on screen next to real timestamps.
    lastPracticed: index % 7 === 6 ? null : practisedAt(index),
    practiceCount: index % 7 === 6 ? 0 : 1 + ((index * 3) % 9),
  }))
}

function toSource(seed: SourceSeed, index: number): QuestionSource {
  return {
    ...seed,
    titype: titypes[index % titypes.length],
    description: `${seed.name} is parsed into ${seed.count} question chunks.`,
    chunks: buildChunks(seed.count),
  }
}

// questionBanksMock stands in for the shelf the backend will serve. The rows deliberately disagree in length so the
// list has something to truncate and something to scroll: long names clip, long descriptions clamp at two lines, and
// the sixth entry carries more tags than the row can show.
const bankSeeds: BankSeed[] = [
  {
    key: 'algorithms',
    name: 'Algorithms and data structures',
    description:
      'Trees, graphs and dynamic programming, grouped by difficulty. The set follows the interview track first and the contest track second.',
    tags: ['algorithms', 'interview'],
    syncStatus: 'ok',
    verifyStatus: 'ok',
    path: '/home/wens/lightpc/qbanks/algorithms',
    extra: { version: '1.2.0', author: 'wens', created_at: '2026-11-20 09:12:00+08:00', updated_at: '2026-12-03 20:26:12+08:00' },
    config: configWith({ exportPath: '/home/wens/lightpc/export/algorithms' }),
    sources: [
      { key: 'algorithms-1', name: 'CLRS · chapters 1-4', count: 128 },
      { key: 'algorithms-2', name: 'Interview notes 2024', count: 74 },
    ],
  },
  {
    key: 'databases',
    name: 'Database systems',
    description:
      'Normalisation, indexing, transaction isolation and query planning, with one practice set per topic and a mixed exam at the end.',
    tags: ['sql', 'index', 'transactions', 'normalisation', 'mvcc', 'query-plan'],
    syncStatus: 'ok',
    verifyStatus: 'partial',
    path: '/home/wens/lightpc/qbanks/databases',
    extra: { version: '1.1.0', author: 'wens', created_at: '2026-11-20 09:12:00+08:00', updated_at: '2026-12-03 20:26:12+08:00' },
    config: configWith({ exportPath: '/home/wens/lightpc/export/databases' }),
    sources: [
      { key: 'databases-1', name: 'Designing Data-Intensive Applications · ch.3', count: 96 },
      { key: 'databases-2', name: 'Course slides · weeks 2-5', count: 43 },
      { key: 'databases-3', name: 'Past exams 2021-2023', count: 61 },
    ],
  },
  {
    key: 'networking',
    name: 'Networking fundamentals',
    description: 'The layering model, addressing and routing, plus the handshake questions that show up in every screen.',
    tags: ['tcp', 'routing'],
    syncStatus: 'ok',
    verifyStatus: 'ok',
    path: '/home/wens/lightpc/qbanks/networking',
    extra: { version: '1.0.0', author: 'wens', created_at: '2026-11-20 09:12:00+08:00', updated_at: '2026-12-03 20:26:12+08:00' },
    config: configWith({ exportPath: '/home/wens/lightpc/export/networking' }),
    sources: [
      { key: 'networking-1', name: 'Computer Networking · ch.1-2', count: 58 },
      { key: 'networking-2', name: 'Lab worksheets', count: 24 },
    ],
  },
  {
    key: 'operating-systems',
    name: 'Operating systems',
    description: 'Processes, scheduling, memory and file systems, written as short answer questions with worked solutions.',
    tags: ['process', 'memory'],
    syncStatus: 'failed',
    verifyStatus: 'ok',
    path: '/home/wens/lightpc/qbanks/operating-systems',
    extra: { version: '1.0.2', author: 'wens', created_at: '2026-11-20 09:12:00+08:00', updated_at: '2026-12-03 20:26:12+08:00' },
    config: configWith({ exportPath: '/home/wens/lightpc/export/operating-systems' }),
    sources: [
      { key: 'operating-systems-1', name: 'OSTEP · part 1', count: 112 },
      { key: 'operating-systems-2', name: 'Lab worksheets', count: 37 },
      { key: 'operating-systems-3', name: 'Past exams 2022', count: 40 },
    ],
  },
  {
    key: 'distributed',
    name: 'Distributed systems and consensus protocols across unreliable networks',
    description:
      'Replication, partitioning, clocks and the consensus protocols built on top of them, from the first paper to the modern implementations.',
    tags: ['consensus', 'replication', 'faults'],
    syncStatus: 'ok',
    verifyStatus: 'partial',
    path: '/home/wens/lightpc/qbanks/distributed',
    extra: { version: '0.9.0', author: 'wens', created_at: '2026-11-20 09:12:00+08:00', updated_at: '2026-12-03 20:26:12+08:00' },
    config: configWith({ exportPath: '/home/wens/lightpc/export/distributed' }),
    sources: [
      { key: 'distributed-1', name: 'Consensus papers digest', count: 66 },
      { key: 'distributed-2', name: 'Course notes · MIT 6.824', count: 88 },
    ],
  },
  {
    key: 'security',
    name: 'Security basics',
    description: 'Authentication, authorisation and the common attack surfaces, with one worked example per failure.',
    tags: ['auth', 'crypto', 'owasp'],
    syncStatus: 'ok',
    verifyStatus: 'ok',
    path: '/home/wens/lightpc/qbanks/security',
    extra: { version: '1.0.0', author: 'wens', created_at: '2026-11-20 09:12:00+08:00', updated_at: '2026-12-03 20:26:12+08:00' },
    config: configWith({ exportPath: '/home/wens/lightpc/export/security' }),
    sources: [
      { key: 'security-1', name: 'OWASP top ten 2021', count: 50 },
      { key: 'security-2', name: 'Lab worksheets', count: 31 },
    ],
  },
  {
    key: 'compilers',
    name: 'Compilers and interpreters',
    description: 'Lexing, parsing, type checking and code generation, following one small language from source to machine.',
    tags: ['parsing', 'types'],
    syncStatus: 'failed',
    verifyStatus: 'failed',
    path: '/home/wens/lightpc/qbanks/compilers',
    extra: { version: '0.4.1', author: 'wens', created_at: '2026-11-20 09:12:00+08:00', updated_at: '2026-12-03 20:26:12+08:00' },
    config: configWith({ exportPath: '/home/wens/lightpc/export/compilers', verifier: 'none' }),
    sources: [],
  },
  {
    key: 'architecture',
    name: 'Software architecture',
    description: 'Boundaries, coupling and the trade-offs behind the layouts teams actually ship.',
    tags: ['design', 'patterns'],
    syncStatus: 'ok',
    verifyStatus: 'ok',
    path: '/home/wens/lightpc/qbanks/architecture',
    extra: { version: '1.0.0', author: 'wens', created_at: '2026-11-20 09:12:00+08:00', updated_at: '2026-12-03 20:26:12+08:00' },
    config: configWith({ exportPath: '/home/wens/lightpc/export/architecture' }),
    sources: [
      { key: 'architecture-1', name: 'Team design notes', count: 19 },
    ],
  },
  {
    key: 'graphics',
    name: 'Computer graphics',
    description:
      'Rasterisation, shading and the geometry pipeline, with the maths written out rather than assumed.',
    tags: ['rendering', 'geometry', 'shaders'],
    syncStatus: 'ok',
    verifyStatus: 'ok',
    path: '/home/wens/lightpc/qbanks/graphics',
    extra: { version: '1.3.0', author: 'wens', created_at: '2026-11-20 09:12:00+08:00', updated_at: '2026-12-03 20:26:12+08:00' },
    config: configWith({ exportPath: '/home/wens/lightpc/export/graphics' }),
    sources: [
      { key: 'graphics-1', name: 'Ray tracing in one weekend', count: 47 },
      { key: 'graphics-2', name: 'Shader exercises', count: 22 },
    ],
  },
  {
    key: 'machine-learning',
    name: 'Machine learning fundamentals',
    description:
      'Linear models, trees and the evaluation habits that decide whether a score means anything at all.',
    tags: ['models', 'evaluation'],
    syncStatus: 'ok',
    verifyStatus: 'partial',
    path: '/home/wens/lightpc/qbanks/machine-learning',
    extra: { version: '1.0.0', author: 'wens', created_at: '2026-11-20 09:12:00+08:00', updated_at: '2026-12-03 20:26:12+08:00' },
    config: configWith({ exportPath: '/home/wens/lightpc/export/machine-learning', updateMode: 'pull', updateEndpoint: 'https://lightpc.local/qbank/machine-learning', updateInterval: 60 }),
    sources: [
      { key: 'machine-learning-1', name: 'Hands-On ML · ch.2-4', count: 83 },
      { key: 'machine-learning-2', name: 'Notebook exercises', count: 35 },
    ],
  },
  {
    key: 'concurrency',
    name: 'Concurrency and parallelism',
    description:
      'Locks, atomics, actors and the memory models behind them, one failure mode per question.',
    tags: ['threads', 'atomics', 'memory-model'],
    syncStatus: 'failed',
    verifyStatus: 'failed',
    path: '/home/wens/lightpc/qbanks/concurrency',
    extra: { version: '0.7.0', author: 'wens', created_at: '2026-11-20 09:12:00+08:00', updated_at: '2026-12-03 20:26:12+08:00' },
    config: configWith({ exportPath: '/home/wens/lightpc/export/concurrency' }),
    sources: [],
  },
  {
    key: 'web-platform',
    name: 'Web platform and browser internals',
    description:
      'Parsing, layout, painting and the event loop, traced through what actually happens when a page loads.',
    tags: ['dom', 'layout', 'event-loop'],
    syncStatus: 'ok',
    verifyStatus: 'ok',
    path: '/home/wens/lightpc/qbanks/web-platform',
    extra: { version: '1.0.0', author: 'wens', created_at: '2026-11-20 09:12:00+08:00', updated_at: '2026-12-03 20:26:12+08:00' },
    config: configWith({ exportPath: '/home/wens/lightpc/export/web-platform', updateMode: 'pull', updateEndpoint: 'https://lightpc.local/qbank/web-platform', updateInterval: 60 }),
    sources: [
      { key: 'web-platform-1', name: 'Browser internals notes', count: 54 },
    ],
  },
  {
    key: 'functional-programming',
    name: 'Functional programming',
    description: 'Immutability, recursion schemes and type classes, kept close to code you would write on a Tuesday.',
    tags: ['immutability', 'types'],
    syncStatus: 'ok',
    verifyStatus: 'ok',
    path: '/home/wens/lightpc/qbanks/functional-programming',
    extra: { version: '1.0.1', author: 'wens', created_at: '2026-11-20 09:12:00+08:00', updated_at: '2026-12-03 20:26:12+08:00' },
    config: configWith({ exportPath: '/home/wens/lightpc/export/functional-programming' }),
    sources: [
      { key: 'functional-programming-1', name: 'Haskell book · part 1', count: 71 },
    ],
  },
  {
    key: 'testing',
    name: 'Testing and code quality',
    description: 'Unit, property and integration tests, plus the review habits that keep a suite worth running.',
    tags: ['unit', 'property', 'review'],
    syncStatus: 'ok',
    verifyStatus: 'partial',
    path: '/home/wens/lightpc/qbanks/testing',
    extra: { version: '1.0.0', author: 'wens', created_at: '2026-11-20 09:12:00+08:00', updated_at: '2026-12-03 20:26:12+08:00' },
    config: configWith({ exportPath: '/home/wens/lightpc/export/testing', updateMode: 'pull', updateEndpoint: 'https://lightpc.local/qbank/testing', updateInterval: 60 }),
    sources: [
      { key: 'testing-1', name: 'Property-based testing notes', count: 28 },
      { key: 'testing-2', name: 'Team review checklist', count: 12 },
    ],
  },
  {
    key: 'discrete-math',
    name: 'Discrete mathematics',
    description:
      'Sets, relations, counting and graph theory, the groundwork every later algorithms question leans on.',
    tags: ['counting', 'graphs', 'proofs'],
    syncStatus: 'ok',
    verifyStatus: 'failed',
    path: '/home/wens/lightpc/qbanks/discrete-math',
    extra: { version: '1.0.0', author: 'wens', created_at: '2026-11-20 09:12:00+08:00', updated_at: '2026-12-03 20:26:12+08:00' },
    config: configWith({ exportPath: '/home/wens/lightpc/export/discrete-math' }),
    sources: [],
  },
  {
    key: 'computer-history',
    name: 'History of computing',
    description:
      'The machines, languages and standards that outlived the teams that shipped them, with the reasoning behind each turn.',
    tags: ['history', 'standards', 'languages'],
    syncStatus: 'failed',
    verifyStatus: 'ok',
    path: '/home/wens/lightpc/qbanks/computer-history',
    extra: { version: '0.2.0', author: 'wens', created_at: '2026-11-20 09:12:00+08:00', updated_at: '2026-12-03 20:26:12+08:00' },
    config: configWith({ exportPath: '/home/wens/lightpc/export/computer-history' }),
    sources: [
      { key: 'computer-history-1', name: 'Standards timeline', count: 17 },
      { key: 'computer-history-2', name: 'Language histories', count: 25 },
    ],
  },
]

// questionBanksMock runs the parser over the seeds: what the page reads is always the parsed shape.
export const questionBanksMock: QuestionBank[] = bankSeeds.map((bank) => ({
  ...bank,
  sources: bank.sources.map(toSource),
}))
