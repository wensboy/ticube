import type { BoardQuestion } from '@/features/board/models/question'

// boardQuestionsMock stands in for the queue the board will page through. The first id is deliberately long, so the
// header has something to truncate before a real backend supplies one; every entry carries the three blocks the
// board lays out - reference material, the stem, and the options under it.
export const boardQuestionsMock: BoardQuestion[] = [
  {
    id: 'QC-distributed-systems-consensus-000231',
    answer: [0],
    remark:
      'Raft commits a write only when a majority acknowledges it, so a five node cluster needs three. Losing two followers leaves exactly three, which is still a majority.',
    titype: 'single.choice',
    preceding:
      'Raft keeps a member list of five nodes. A write is committed once a majority acknowledges it, and the leader steps down when it cannot reach a majority within an election timeout.',
    prompt:
      'A five node cluster loses two followers at the same moment. Which of the statements about the next leader election still holds?',
    following: [
      'A. The remaining three nodes can still elect a leader and accept writes.',
      'B. No leader can be elected until one follower returns.',
      'C. The leader keeps accepting writes but cannot commit them.',
      'D. The cluster splits into two independent leaders.',
    ],
  },
  {
    id: 'QC-databases-000118',
    answer: [0, 2],
    remark:
      'Read committed forbids dirty reads but allows a row to change between two reads in the same transaction. Repeatable read fixes that by holding the snapshot for the whole transaction.',
    titype: 'multiple.choice',
    preceding:
      'A composite index is ordered by its leading column first; the second column is only sorted inside one value of the first.',
    prompt:
      'Explain why an index on (a, b) can serve a query filtered on a but not one filtered on b alone.',
    following: [
      'A. The index stores only the leading column.',
      'B. The index is ordered by a first, so b is unordered across different a values.',
      'C. The planner refuses to use an index without a primary key.',
      'D. Both queries use the index; the second one is simply slower.',
    ],
  },
  {
    id: 'QC-algorithms-000042',
    answer: [1],
    remark:
      'The recurrence T(n) = 2T(n/2) + n is the merge sort case: each level costs n, and there are log n levels.',
    titype: 'single.choice',
    preceding: 'The graph is acyclic and every node declares what it depends on.',
    prompt:
      'Which traversal reports every node of a directed acyclic graph exactly once in dependency order?',
    following: [
      'A. Breadth first search from any node.',
      'B. Depth first search with a post order reverse.',
      'C. Dijkstra with unit weights.',
      'D. Union find over all edges.',
    ],
  },
  {
    id: 'QC-operating-systems-000377',
    answer: [1],
    remark:
      'A page fault while a page is already in memory but not mapped is a minor fault; it does not require disk access.',
    titype: 'judgement',
    preceding: 'The machine has no swap configured and the requested block is larger than free memory.',
    prompt:
      'A process asks for more memory than the machine physically holds. Describe what the kernel does next.',
    following: [],
  },
  {
    id: 'QC-networking-000063',
    answer: [1, 3],
    remark:
      'TCP congestion control halves the window on a timeout and on three duplicate acknowledgements, but the two recover at different speeds.',
    titype: 'multiple.choice',
    preceding: 'The path between the two hosts crosses a router whose link MTU is smaller than the sender local one.',
    prompt:
      'Two hosts share a link with different MTUs. Where does fragmentation happen and who reassembles?',
    following: [
      'A. The sender fragments, the router reassembles.',
      'B. The router fragments, the receiver reassembles.',
      'C. Only the sender ever fragments and reassembles.',
      'D. Fragmentation is forbidden in IPv6 and the packet is dropped silently.',
    ],
  },
  {
    id: 'QC-web-platform-000205',
    answer: [],
    remark:
      'A zero millisecond timer is queued as a task. Rendering happens after the current task and before the next one, so the callback still runs after the paint that was already scheduled.',
    titype: 'descriptive',
    preceding:
      'The task queue drains after the current script finishes, before the next frame is painted and before input is delivered.',
    prompt:
      'A script defers a task with a zero millisecond timer. Why does it still run after the current paint?',
    following: [],
  },
  {
    id: 'QC-security-000091',
    answer: [0],
    remark:
      'A nonce is only safe if it is never reused with the same key; a random 96 bit nonce is standard for AES-GCM.',
    titype: 'judgement',
    preceding: 'The attacker holds a copy of the table and knows the algorithm, but not the per row salt.',
    prompt:
      'Which property of a password hash makes an offline attack on a stolen table expensive?',
    following: [],
  },
  {
    id: 'QC-testing-000014',
    answer: [],
    remark:
      'A property based test shrinks the failing input to the smallest case that still fails, which is what makes the counterexample readable.',
    titype: 'program',
    preceding: 'A property based test generates inputs from a stated property instead of listing examples.',
    prompt:
      'Give a property a property based test could assert about a sort, and say what makes it falsifiable.',
    following: [],
  },
]
