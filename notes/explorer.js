/* Interactive kernel map: overview diagrams per topic; click a box for its detailed architecture. */
(function () {
  'use strict';

  var W = 720, M = 20, GAP = 40;
  var COLORS = {
    anon: 'var(--x-anon)', file: 'var(--x-file)', hw: 'var(--x-hw)',
    warn: 'var(--x-warn)', none: 'var(--x-muted)'
  };

  /* ---------------- data ---------------- */

  var TOPICS = {
    memory: {
      title: 'Memory',
      link: 'notes/memory/',
      nodes: [
        { key: 'proc', row: 0, col: 0, span: 2, n: 'Processes A, B, … (each its own virtual address space)', s: 'VMAs: anonymous (heap, stack) / file-backed (mmap, program text)' },
        { key: 'pt', row: 1, col: 0, span: 2, n: 'Page tables · MMU · TLB', s: 'virtual address → physical page; no entry means a page fault', k: 'hw' },
        { key: 'anon', row: 2, col: 0, n: 'Anonymous pages', s: 'no file behind them · COW after fork', k: 'anon' },
        { key: 'pc', row: 2, col: 1, n: 'Page cache', s: 'file pages · shared by all processes', k: 'file' },
        { key: 'lru', row: 3, col: 0, n: 'LRU · reclaim', s: 'under pressure, evict the oldest pages' },
        { key: 'buddy', row: 3, col: 1, n: 'Buddy allocator', s: 'where every page comes from and returns to' },
        { key: 'swap', row: 4, col: 0, n: 'swap · zswap · zram', s: 'where anonymous pages go', k: 'anon' },
        { key: 'wb', row: 4, col: 1, n: 'Writeback · filesystem', s: 'where dirty file pages go', k: 'file' }
      ],
      edges: [
        { a: 'proc', b: 'pt', t: 'memory access' },
        { a: 'pt', b: 'anon', k: 'anon' },
        { a: 'pt', b: 'pc', k: 'file' },
        { a: 'anon', b: 'lru' },
        { a: 'pc', b: 'lru' },
        { a: 'buddy', b: 'pc', t: 'fresh pages' },
        { a: 'lru', b: 'buddy', t: 'freed' },
        { a: 'lru', b: 'swap', t: 'anon', k: 'anon' },
        { a: 'lru', b: 'wb', t: 'dirty file', k: 'file' }
      ],
      details: {
        proc: {
          title: 'Processes and VMAs',
          steps: [
            { n: 'task_struct', s: 'one process or thread (threads of a process share the mm below)' },
            { n: 'mm_struct', s: 'one address space: page-table root (pgd), the VMAs, mmap_lock' },
            { n: 'VMA tree (maple tree)', s: 'fast lookup of the VMA for an address (since Linux 6.1)' },
            { alt: [
              { n: 'Anonymous VMA', s: 'heap, stack, large malloc; no file', k: 'anon' },
              { n: 'File VMA', s: 'vm_file + offset; faults pull from the page cache', k: 'file' }
            ] },
            { n: 'Only a promise so far', s: 'physical pages arrive on first touch, via page fault' }
          ],
          note: 'Each line of /proc/<pid>/maps is one VMA.',
          anchor: '#mmap'
        },
        pt: {
          title: 'Address translation: page tables · MMU · TLB',
          steps: [
            { n: '48-bit virtual address', s: 'PGD 9 | PUD 9 | PMD 9 | PTE 9 | offset in page 12', k: 'hw' },
            { n: 'Check the TLB', s: 'cache of recent translations; a hit skips the tables', k: 'hw' },
            { n: 'Page walk: CR3 → PGD → P4D → PUD → PMD → PTE', s: 'on a TLB miss the hardware walks the tables', k: 'hw' },
            { alt: [
              { n: 'PTE present', s: 'physical frame + permissions → access proceeds' },
              { n: 'No PTE or bad permission', s: 'page fault → handle_mm_fault()', k: 'warn' }
            ] },
            { alt: [
              { n: 'Anonymous VMA', s: 'allocate a new page', k: 'anon' },
              { n: 'File VMA', s: 'find it in the page cache', k: 'file' },
              { n: 'Swap entry', s: 'read it back from swap', k: 'anon' }
            ] }
          ],
          note: '2 MB and 1 GB huge pages stop the walk at the PMD or PUD and save TLB entries.',
          anchor: '#size'
        },
        anon: {
          title: 'Anonymous pages: birth and sharing',
          steps: [
            { n: 'First touch inside an anonymous VMA', s: 'no PTE → page fault', k: 'warn' },
            { alt: [
              { n: 'Read', s: 'map the shared zero page read-only' },
              { n: 'Write', s: 'new folio from buddy, zero-filled', k: 'anon' }
            ] },
            { n: 'Install PTE + register rmap', s: 'linked to anon_vma so the kernel can find every mapper later', k: 'anon' },
            { n: 'Add to the anonymous LRU', s: 'becomes a swap candidate if left unused' },
            { n: 'fork()', s: 'parent and child share the page read-only' },
            { n: 'First write → copy-on-write', s: 'only the writer gets a private copy', k: 'anon' }
          ],
          note: 'With no file behind them, anonymous pages cannot be evicted without swap.',
          anchor: '#lazy'
        },
        pc: {
          title: 'Page cache: home of file pages',
          steps: [
            { n: 'File (inode)', s: 'one file on disk', k: 'file' },
            { n: 'address_space', s: 'inode->i_mapping: this file’s cached pages', k: 'file' },
            { n: 'XArray: file offset → folio', s: 'direct lookup by page index; dirty and writeback tags', k: 'file' },
            { alt: [
              { n: 'read() / write()', s: 'filemap_read; writes mark the page dirty', k: 'file' },
              { n: 'mmap access', s: 'filemap_fault → the PTE points at the same folio', k: 'file' }
            ] },
            { alt: [
              { n: 'Cache hit', s: 'no disk I/O' },
              { n: 'Cache miss', s: 'read from disk, plus readahead', k: 'warn' }
            ] }
          ],
          note: 'Every process that opens the same file sees the same physical page.',
          anchor: '#big-picture'
        },
        lru: {
          title: 'LRU lists and memory reclaim',
          steps: [
            { n: 'lruvec (NUMA node × cgroup)', s: 'one set of lists per combination' },
            { alt: [
              { n: 'Anonymous LRU', s: 'active_anon / inactive_anon', k: 'anon' },
              { n: 'File LRU', s: 'active_file / inactive_file', k: 'file' }
            ] },
            { n: 'Free memory drops below a watermark', s: 'below low → kswapd wakes; below min → the allocating task reclaims itself', k: 'warn' },
            { alt: [
              { n: 'Anonymous page', s: 'write to swap, then free (swappiness sets the balance)', k: 'anon' },
              { n: 'Clean file page', s: 'just drop it; the disk has the original', k: 'file' },
              { n: 'Dirty file page', s: 'write back, then free', k: 'file' }
            ] },
            { n: 'Freed pages go back to buddy', s: 'if that still is not enough, the OOM killer ends a process', k: 'warn' }
          ],
          note: 'Recent kernels can also track age in generations (MGLRU).',
          anchor: '#big-picture'
        },
        buddy: {
          title: 'Buddy allocator',
          steps: [
            { n: 'NUMA node → zone', s: 'DMA / DMA32 / NORMAL / MOVABLE' },
            { n: 'Per-CPU page lists (pcp)', s: 'small requests served here without the zone lock' },
            { n: 'free_area[order 0 … 10]', s: 'free lists of 1, 2, 4 … 1024-page blocks' },
            { alt: [
              { n: 'Split', s: 'halve a bigger block until it fits' },
              { n: 'Merge', s: 'rejoin a block with its free buddy' }
            ] },
            { n: 'Grouped by migratetype', s: 'movable vs unmovable pages kept apart to limit fragmentation' },
            { n: 'Watermarks min · low · high', s: 'falling free memory triggers reclaim and compaction', k: 'warn' }
          ],
          note: 'malloc (via page faults), kmalloc (via slab), vmalloc and the page cache all draw pages from here.',
          anchor: '#buddy'
        },
        swap: {
          title: 'Swap: evicting anonymous pages',
          steps: [
            { n: 'Anonymous folio picked by reclaim', s: 'tail of inactive_anon', k: 'anon' },
            { n: 'Allocate a swap slot + add to swap cache', s: 'so in-flight pages can still be found', k: 'anon' },
            { n: 'Replace every PTE with a swap entry', s: 'rmap finds every process that maps it' },
            { n: 'zswap (optional)', s: 'compress into RAM first; overflow goes further down', k: 'anon' },
            { alt: [
              { n: 'zram', s: 'compressed block device in RAM, no disk I/O', k: 'anon' },
              { n: 'Disk swap', s: 'block I/O to a swap partition or file', k: 'anon' }
            ] },
            { n: 'Touched again → swap-in', s: 'fault reads it back into a new page', k: 'warn' }
          ],
          note: 'zram is common on devices that avoid disk swap, such as Android and ChromeOS.',
          anchor: '#big-picture'
        },
        wb: {
          title: 'Writeback: dirty file pages to disk',
          steps: [
            { n: 'write() or a store through mmap', s: 'the folio is tagged dirty', k: 'file' },
            { n: 'Throttling (balance_dirty_pages)', s: 'too much dirty data slows the writer down', k: 'warn' },
            { alt: [
              { n: 'Periodic flush', s: 'flusher threads: old or excess dirty data', k: 'file' },
              { n: 'Reclaim', s: 'asks for writeback when it hits dirty pages', k: 'file' },
              { n: 'fsync()', s: 'write it now', k: 'file' }
            ] },
            { n: 'Filesystem ->writepages', s: 'ext4, f2fs, xfs map blocks and build I/O', k: 'file' },
            { n: 'Block layer (bio, I/O scheduler)', s: 'queued to the device' },
            { n: 'Storage (SSD, eMMC, UFS)', s: 'on completion the page turns clean', k: 'hw' }
          ],
          note: 'Once clean, a page can be dropped whenever memory runs short.',
          anchor: '#big-picture'
        }
      }
    },

    lock: {
      title: 'Locks',
      link: 'notes/lock/',
      nodes: [
        { key: 'data', row: 0, col: 0, span: 2, n: 'Shared data (critical section)', s: 'breaks if several CPUs change it at once' },
        { key: 'spin', row: 1, col: 0, n: 'spinlock', s: 'busy-wait · keep it short · never sleep' },
        { key: 'mutex', row: 1, col: 1, n: 'mutex · rwsem', s: 'sleep while waiting · may be long' },
        { key: 'irq', row: 2, col: 0, n: '_bh · _irq · _irqsave', s: 'when interrupts on this CPU share the data' },
        { key: 'rcu', row: 2, col: 1, n: 'RCU · seqlock', s: 'when reads vastly outnumber writes' },
        { key: 'qspin', row: 3, col: 0, n: 'qspinlock (MCS queue)', s: 'how waiters line up' },
        { key: 'rt', row: 3, col: 1, n: 'PREEMPT_RT', s: 'the rules change in a real-time kernel' },
        { key: 'cache', row: 4, col: 0, n: 'Cache coherency (MESI)', s: 'why locks are really expensive', k: 'hw' },
        { key: 'barrier', row: 4, col: 1, n: 'Memory ordering · barriers', s: 'CPUs reorder memory accesses', k: 'hw' }
      ],
      edges: [
        { a: 'data', b: 'spin', t: 'short' },
        { a: 'data', b: 'mutex', t: 'long or sleeps' },
        { a: 'spin', b: 'irq', t: 'shared with IRQs' },
        { a: 'mutex', b: 'rcu', t: 'read-mostly' },
        { a: 'irq', b: 'qspin', t: 'inside' },
        { a: 'irq', b: 'rt', t: 'under RT' },
        { a: 'qspin', b: 'cache', t: 'why it costs' },
        { a: 'cache', b: 'barrier', t: 'same hardware' }
      ],
      details: {
        data: {
          title: 'Why locks exist',
          steps: [
            { n: 'One line: count++', s: 'really three steps: load → add → store' },
            { alt: [
              { n: 'CPU 0', s: 'loads 5 … stores 6', k: 'anon' },
              { n: 'CPU 1', s: 'loads 5 … stores 6', k: 'file' }
            ] },
            { n: 'Result is 6, should be 7', s: 'interleaved steps lose an update', k: 'warn' },
            { alt: [
              { n: 'A single number', s: 'atomic operation' },
              { n: 'Several steps or values', s: 'protect a critical section with a lock' }
            ] }
          ],
          note: 'A lock is the key that lets only one CPU in at a time.',
          anchor: '#why'
        },
        spin: {
          title: 'How a spinlock works',
          steps: [
            { n: 'spin_lock()', s: 'disables preemption on this CPU' },
            { alt: [
              { n: 'Lock is free', s: 'take it immediately' },
              { n: 'Lock is held', s: 'spin in place, checking again and again', k: 'warn' }
            ] },
            { n: 'Critical section', s: 'keep it short; nothing that sleeps (GFP_KERNEL, mutex, copy_from_user)' },
            { n: 'spin_unlock()', s: 'next waiter gets it; preemption back on' }
          ],
          note: 'Its strength: usable where sleeping is impossible, such as interrupt handlers.',
          anchor: '#spin'
        },
        mutex: {
          title: 'How a mutex works',
          steps: [
            { n: 'mutex_lock()', s: 'only from contexts that may sleep' },
            { alt: [
              { n: 'Free', s: 'take it (one atomic op)' },
              { n: 'Owner is running', s: 'spin briefly; it will be released soon (OSQ)' },
              { n: 'Owner is asleep', s: 'join the wait queue and sleep', k: 'warn' }
            ] },
            { n: 'Critical section', s: 'may sleep (I/O, large allocations)' },
            { n: 'mutex_unlock()', s: 'wakes a waiter if there is one' }
          ],
          note: 'An rw_semaphore is a mutex that lets readers in together.',
          anchor: '#mutex'
        },
        irq: {
          title: 'Sharing data with interrupts',
          steps: [
            { n: 'Who else takes this lock?', s: 'the danger is code that interrupts the same CPU' },
            { alt: [
              { n: 'Process context only', s: 'spin_lock' },
              { n: 'Shared with softirq', s: 'spin_lock_bh' },
              { n: 'Shared with hard IRQ', s: 'spin_lock_irqsave' }
            ] },
            { n: 'Otherwise: self-deadlock', s: 'IRQ arrives while the lock is held; its handler spins on that lock forever', k: 'warn' },
            { alt: [
              { n: '_irq', s: 'unlock always re-enables interrupts' },
              { n: '_irqsave', s: 'unlock restores the previous state (use when unsure)' }
            ] }
          ],
          note: 'Handlers on other CPUs are fine: they simply spin until the lock is released.',
          anchor: '#irq'
        },
        rcu: {
          title: 'RCU: readers pay nothing',
          steps: [
            { n: 'Updater copies and edits a new version', s: 'updaters still serialize with their own lock' },
            { n: 'Publish with rcu_assign_pointer()', s: 'later readers see the new version' },
            { alt: [
              { n: 'Readers that started before', s: 'keep reading the old version' },
              { n: 'Readers that start after', s: 'see the new version; no waiting' }
            ] },
            { n: 'Grace period', s: 'ends once every CPU has passed a quiescent state (context switch, idle, user mode)', k: 'warn' },
            { n: 'Free the old version', s: 'synchronize_rcu() then kfree, or kfree_rcu()' }
          ],
          note: 'For a small group of values, seqlock: readers check a sequence number and retry if it moved.',
          anchor: '#rcu'
        },
        qspin: {
          title: 'qspinlock: everyone gets their own pager',
          steps: [
            { n: '32-bit lock word', s: 'locked | pending | queue tail', k: 'hw' },
            { alt: [
              { n: '1st CPU', s: 'one cmpxchg takes it' },
              { n: '2nd CPU', s: 'sets pending, spins on the lock word' },
              { n: '3rd and later', s: 'append their own MCS node to the queue' }
            ] },
            { n: 'Each waiter spins on its own node', s: 'separate cache lines, no interference', k: 'hw' },
            { n: 'Unlock', s: 'wakes exactly one next waiter' }
          ],
          note: 'The older ticket lock had every waiter watching the same cache line.',
          anchor: '#queue'
        },
        rt: {
          title: 'What changes under PREEMPT_RT',
          steps: [
            { n: 'Enable PREEMPT_RT', s: 'mainline since Linux 6.12' },
            { alt: [
              { n: 'spinlock_t', s: 'rt_mutex based: may sleep, priority inheritance' },
              { n: 'raw_spinlock_t', s: 'still spins (only where truly needed)' },
              { n: 'IRQ handlers', s: 'run as kernel threads' }
            ] },
            { n: 'Urgent work gets the CPU almost immediately', s: 'at some cost in throughput' }
          ],
          note: 'local_irq_disable() followed by spin_lock() breaks on RT; use spin_lock_irq().',
          anchor: '#rt'
        },
        cache: {
          title: 'Cache coherency: cache lines move house',
          steps: [
            { alt: [
              { n: 'M', s: 'mine, modified', k: 'warn' },
              { n: 'E', s: 'mine, clean' },
              { n: 'S', s: 'shared, read-only' },
              { n: 'I', s: 'invalid' }
            ] },
            { n: 'CPU 0 holds the lock line in M', s: '64-byte cache line', k: 'hw' },
            { n: 'CPU 1 wants to write → RFO request', s: '"hand that line over"', k: 'hw' },
            { n: 'CPU 0 copy invalidated, line moves to CPU 1', s: 'tens to hundreds of cycles', k: 'warn' },
            { n: 'With many CPUs it ping-pongs', s: 'cache-line bouncing; avoided with per-CPU data, RCU, qspinlock' }
          ],
          note: 'Unrelated variables in the same line fight the same way (false sharing).',
          anchor: '#cache'
        },
        barrier: {
          title: 'Memory ordering and barriers',
          steps: [
            { n: 'CPU 0: data = 42; ready = 1;', s: 'two stores to two addresses' },
            { n: 'Store buffer', s: 'stores drain later, so another CPU may see them out of order', k: 'hw' },
            { alt: [
              { n: 'x86 (TSO)', s: 'this pair is not reordered' },
              { n: 'ARM64 and others', s: 'can be → ready = 1 but data = 0', k: 'warn' }
            ] },
            { n: 'smp_store_release(&ready, 1) ↔ smp_load_acquire(&ready)', s: '"publish after the data" ↔ "read the data after the flag"' },
            { n: 'CPU 1 always sees data = 42', s: 'locks do this for you' }
          ],
          note: 'Access shared variables at least with READ_ONCE / WRITE_ONCE.',
          anchor: '#order'
        }
      }
    },

    counter: {
      title: 'Counters',
      link: 'notes/counter/',
      nodes: [
        { key: 'race', row: 0, col: 0, span: 2, n: 'Counting one number (count++)', s: 'can go wrong with more than one CPU' },
        { key: 'atomic', row: 1, col: 0, n: 'atomic_t', s: 'one indivisible op · exact · slow with many CPUs' },
        { key: 'percpu', row: 1, col: 1, n: 'Per-CPU counters', s: 'one slot per CPU · fast · totals approximate' },
        { key: 'refcount', row: 2, col: 0, n: 'refcount_t', s: 'object lifetime · no resurrection, no overflow' },
        { key: 'false', row: 2, col: 1, n: 'False sharing', s: 'slowed down by someone else’s counter', k: 'hw' },
        { key: 'time', row: 3, col: 0, n: 'Time: jiffies · clocks', s: 'the oldest monotonic counter' },
        { key: 'seq', row: 3, col: 1, n: 'seqcount', s: 'consistent read of several values' }
      ],
      edges: [
        { a: 'race', b: 'atomic', t: 'indivisible' },
        { a: 'race', b: 'percpu', t: 'split per CPU' },
        { a: 'atomic', b: 'refcount', t: 'lifetimes' },
        { a: 'percpu', b: 'false', t: 'watch the line' },
        { a: 'refcount', b: 'time', t: 'time counts too' },
        { a: 'time', b: 'seq', t: 'reading time' }
      ],
      details: {
        race: {
          title: 'How count++ goes wrong',
          steps: [
            { n: 'count = 5', s: 'value in memory' },
            { alt: [
              { n: 'CPU 0 loads 5', s: '', k: 'anon' },
              { n: 'CPU 1 loads 5', s: '', k: 'file' }
            ] },
            { alt: [
              { n: 'CPU 0 stores 6', s: '', k: 'anon' },
              { n: 'CPU 1 stores 6', s: '', k: 'file' }
            ] },
            { n: 'count = 6 (should be 7)', s: 'one increment is lost', k: 'warn' },
            { alt: [
              { n: 'Exact', s: 'atomic_inc' },
              { n: 'Fast', s: 'count per CPU' }
            ] }
          ],
          note: 'Another CPU can slip in between load, add and store.',
          anchor: '#race'
        },
        atomic: {
          title: 'The cost of an atomic op',
          steps: [
            { n: 'atomic_inc(&v)', s: 'the three steps as one indivisible operation' },
            { alt: [
              { n: 'x86', s: 'one lock-prefixed instruction', k: 'hw' },
              { n: 'ARM64', s: 'LSE atomic instruction', k: 'hw' }
            ] },
            { n: 'Take the cache line exclusively (M) and modify', s: 'other copies are invalidated', k: 'hw' },
            { alt: [
              { n: 'Upside', s: 'always exact, no lock needed' },
              { n: 'Downside', s: 'every CPU writing → the line ping-pongs', k: 'warn' }
            ] },
            { n: 'Need ordering too?', s: '_acquire / _release variants, or atomic_inc_return' }
          ],
          note: 'atomic_inc() by itself does not order the memory accesses around it.',
          anchor: '#atomic'
        },
        refcount: {
          title: 'refcount_t: when an object may die',
          steps: [
            { n: 'Object created: ref = 1', s: '' },
            { alt: [
              { n: 'refcount_inc', s: 'one more user' },
              { n: 'refcount_inc_not_zero', s: '+1 only if still alive (after an RCU lookup)' }
            ] },
            { n: 'refcount_dec_and_test', s: '−1; true for the last user' },
            { n: 'Reaches 0 → free', s: 'kfree or kfree_rcu' },
            { alt: [
              { n: 'Increment from 0', s: 'refused with a warning (stops use-after-free)', k: 'warn' },
              { n: 'Overflow', s: 'saturates: a leak, but safer than UAF', k: 'warn' }
            ] }
          ],
          note: 'Like a library loan record: the book is discarded only after every copy comes back.',
          anchor: '#refcount'
        },
        percpu: {
          title: 'Per-CPU counters',
          steps: [
            { n: 'this_cpu_inc(cnt)', s: 'bump only this CPU’s slot (one gs-relative instruction on x86)' },
            { alt: [
              { n: 'CPU 0 slot', s: '', k: 'anon' },
              { n: 'CPU 1 slot', s: '', k: 'anon' },
              { n: 'CPU 2 slot', s: '', k: 'anon' },
              { n: 'CPU 3 slot', s: '', k: 'anon' }
            ] },
            { n: 'percpu_counter', s: 'a slot past the batch size folds into the global total' },
            { alt: [
              { n: 'Fast read', s: 'global value only (approximate)' },
              { n: 'Exact read', s: 'sum every slot (slow)' }
            ] },
            { n: 'percpu_ref', s: 'per-CPU normally; after kill, switches to atomic to catch zero' }
          ],
          note: 'Use this_cpu_* ops or disable preemption so the task cannot migrate mid-update.',
          anchor: '#percpu'
        },
        false: {
          title: 'False sharing',
          steps: [
            { n: 'One 64-byte cache line = [ a | b | … ]', s: '', k: 'hw' },
            { alt: [
              { n: 'CPU 0 writes a', s: 'takes the line', k: 'anon' },
              { n: 'CPU 1 writes b', s: 'takes it back', k: 'file' }
            ] },
            { n: 'Unrelated data, constant ping-pong', s: 'correct but slow; find it with perf c2c', k: 'warn' },
            { alt: [
              { n: 'Separate the lines', s: '____cacheline_aligned_in_smp' },
              { n: 'Per-CPU data', s: 'each CPU in a different place from the start' }
            ] }
          ],
          note: 'Keeping read-mostly and write-hot fields on different lines is the same idea.',
          anchor: '#false'
        },
        time: {
          title: 'Time as a counter',
          steps: [
            { alt: [
              { n: 'Timer tick', s: 'HZ times a second (100–1000)', k: 'hw' },
              { n: 'Hardware counter', s: 'TSC and friends, every cycle', k: 'hw' }
            ] },
            { alt: [
              { n: 'jiffies', s: '+1 per tick; it wraps → compare with time_after()' },
              { n: 'clocksource → ktime', s: 'cycles × mult >> shift = nanoseconds' }
            ] },
            { alt: [
              { n: 'MONOTONIC', s: 'only forward; stops in suspend' },
              { n: 'REALTIME', s: 'wall clock; can jump back', k: 'warn' },
              { n: 'BOOTTIME', s: 'includes suspend' }
            ] }
          ],
          note: 'Measure intervals with MONOTONIC. The kernel starts jiffies so it wraps about five minutes after boot.',
          anchor: '#time'
        },
        seq: {
          title: 'seqcount: a consistent snapshot',
          steps: [
            { n: 'Writer: seq + 1', s: 'odd = update in progress' },
            { n: 'Update several values', s: 'e.g. seconds + nanoseconds' },
            { n: 'Writer: seq + 1', s: 'even = done' },
            { n: 'Reader: note seq → read values → check seq again', s: 'writes nothing' },
            { alt: [
              { n: 'Same and even', s: 'success' },
              { n: 'Changed or odd', s: 'read again', k: 'warn' }
            ] }
          ],
          note: 'Kernel timekeeping is protected this way. Writers still need their own lock.',
          anchor: '#seq'
        }
      }
    }
  };

  /* ---------------- helpers ---------------- */

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function charW(ch, fs) {
    var c = ch.charCodeAt(0);
    if (c >= 0x1100) return fs * 0.98;
    if (ch === ' ') return fs * 0.3;
    if ('ilI.,:;|!\'()[]'.indexOf(ch) >= 0) return fs * 0.34;
    if ('mwMW@'.indexOf(ch) >= 0) return fs * 0.85;
    if (ch >= 'A' && ch <= 'Z') return fs * 0.66;
    return fs * 0.56;
  }
  function textW(s, fs) {
    var w = 0;
    for (var i = 0; i < s.length; i++) w += charW(s[i], fs);
    return w;
  }
  function wrap(s, fs, maxW) {
    if (!s) return [];
    var words = s.split(' '), lines = [], cur = '';
    words.forEach(function (wd) {
      var t = cur ? cur + ' ' + wd : wd;
      if (textW(t, fs) <= maxW || !cur) { cur = t; } else { lines.push(cur); cur = wd; }
    });
    if (cur) lines.push(cur);
    // hard-break any single overlong word
    var out = [];
    lines.forEach(function (ln) {
      while (textW(ln, fs) > maxW && ln.length > 1) {
        var i = ln.length;
        while (i > 1 && textW(ln.slice(0, i), fs) > maxW) i--;
        out.push(ln.slice(0, i)); ln = ln.slice(i);
      }
      out.push(ln);
    });
    return out;
  }
  function boxLayout(item, w) {
    var nameL = wrap(item.n, 13, w - 20);
    var subL = wrap(item.s || '', 11.5, w - 20);
    var h = 14 + nameL.length * 17 + subL.length * 15 + 12;
    return { nameL: nameL, subL: subL, h: Math.max(h, 44) };
  }
  function boxSvg(x, y, w, h, item, lay, extra) {
    var col = COLORS[item.k || 'none'];
    var tinted = item.k && item.k !== 'none';
    var out = '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="8" ' +
      'fill="' + (tinted ? col : 'var(--x-card)') + '" fill-opacity="' + (tinted ? 0.13 : 1) + '" ' +
      'stroke="' + col + '" stroke-width="' + (tinted ? 1.75 : 1.25) + '"' + (extra || '') + '/>';
    var cx = x + w / 2, ty = y + 14 + 13;
    lay.nameL.forEach(function (ln) {
      out += '<text x="' + cx + '" y="' + ty + '" text-anchor="middle" font-size="13" font-weight="600" fill="var(--x-fg)">' + esc(ln) + '</text>';
      ty += 17;
    });
    ty -= 2;
    lay.subL.forEach(function (ln) {
      out += '<text x="' + cx + '" y="' + ty + '" text-anchor="middle" font-size="11.5" fill="var(--x-muted-text)">' + esc(ln) + '</text>';
      ty += 15;
    });
    return out;
  }
  function markers(id) {
    var out = '<defs>';
    Object.keys(COLORS).forEach(function (k) {
      out += '<marker id="' + id + '-' + k + '" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="' + COLORS[k] + '"/></marker>';
    });
    return out + '</defs>';
  }
  function arrow(id, x1, y1, x2, y2, k, dashed) {
    var col = COLORS[k || 'none'];
    return '<path d="M' + x1 + ' ' + y1 + 'L' + x2 + ' ' + y2 + '" fill="none" stroke="' + col + '" stroke-width="' + (k && k !== 'none' ? 1.75 : 1.25) + '"' +
      (dashed ? ' stroke-dasharray="4 4"' : '') + ' marker-end="url(#' + id + '-' + (k || 'none') + ')"/>';
  }

  /* ---------------- overview ---------------- */

  function renderOverview(topicKey) {
    var t = TOPICS[topicKey];
    var colW = (W - 2 * M - GAP) / 2;
    var rows = {};
    t.nodes.forEach(function (nd) {
      var w = nd.span === 2 ? W - 2 * M : colW;
      nd._w = w;
      nd._x = M + (nd.span === 2 ? 0 : nd.col * (colW + GAP));
      nd._lay = boxLayout(nd, w);
      rows[nd.row] = Math.max(rows[nd.row] || 0, nd._lay.h);
    });
    var y = 12, rowY = {}, ROWGAP = 46;
    Object.keys(rows).sort(function (a, b) { return a - b; }).forEach(function (r) {
      rowY[r] = y; y += rows[r] + ROWGAP;
    });
    var H = y - ROWGAP + 12;
    var byKey = {};
    t.nodes.forEach(function (nd) {
      nd._y = rowY[nd.row] + (rows[nd.row] - nd._lay.h) / 2;
      nd._h = nd._lay.h;
      byKey[nd.key] = nd;
    });
    var id = 'xo-' + topicKey;
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="group" aria-label="' + esc(t.title) + ' overview">' + markers(id);
    t.edges.forEach(function (e) {
      var a = byKey[e.a], b = byKey[e.b], x1, y1, x2, y2, lx, ly, anchor = 'start';
      if (a.row === b.row) {
        var left = a._x < b._x ? a : b, right = left === a ? b : a;
        y1 = y2 = a._y + a._h / 2;
        if (left === a) { x1 = a._x + a._w; x2 = b._x; } else { x1 = a._x; x2 = b._x + b._w; }
        lx = (left._x + left._w + right._x) / 2; ly = Math.min(a._y, b._y) - 8; anchor = 'middle';
      } else {
        var down = b.row > a.row;
        var top = down ? a : b, bot = down ? b : a;
        var ox1 = Math.max(top._x, bot._x), ox2 = Math.min(top._x + top._w, bot._x + bot._w);
        var xt, xb;
        if (ox2 - ox1 > 40) {
          var mid = (ox1 + ox2) / 2;
          if (top.span === 2 && bot.span !== 2) mid = bot._x + bot._w / 2;
          xt = xb = mid;
        } else {
          var dir = (bot._x + bot._w / 2) > (top._x + top._w / 2) ? 1 : -1;
          xt = top._x + top._w / 2 + dir * top._w / 4;
          xb = bot._x + bot._w / 2 - dir * bot._w / 4;
        }
        var yt = top._y + top._h, yb = bot._y;
        if (down) { x1 = xt; y1 = yt; x2 = xb; y2 = yb; } else { x1 = xb; y1 = yb; x2 = xt; y2 = yt; }
        lx = (xt + xb) / 2 + 8; ly = (yt + yb) / 2 + 4;
      }
      svg += arrow(id, x1, y1, x2, y2, e.k, e.d);
      if (e.t) svg += '<text x="' + lx + '" y="' + ly + '" text-anchor="' + anchor + '" font-size="11" fill="' + COLORS[e.k || 'none'] + '">' + esc(e.t) + '</text>';
    });
    t.nodes.forEach(function (nd) {
      svg += '<g class="x-node" data-key="' + nd.key + '" tabindex="0" role="button" aria-pressed="false" aria-label="' + esc(nd.n) + ': show details">' +
        boxSvg(nd._x, nd._y, nd._w, nd._h, nd, nd._lay, ' class="x-hit"') + '</g>';
    });
    return svg + '</svg>';
  }

  /* ---------------- detail ---------------- */

  function renderDetail(topicKey, key) {
    var d = TOPICS[topicKey].details[key];
    var id = 'xd-' + topicKey + '-' + key;
    var full = W - 2 * M, GAPX = 14, ROWGAP = 26;
    var y = 10, rowsOut = [];
    d.steps.forEach(function (st) {
      var items = st.alt ? st.alt : [st];
      var n = items.length, w = (full - GAPX * (n - 1)) / n;
      var lays = items.map(function (it) { return boxLayout(it, w); });
      var h = Math.max.apply(null, lays.map(function (l) { return l.h; }));
      var boxes = items.map(function (it, i) {
        return { it: it, lay: lays[i], x: M + i * (w + GAPX), y: y, w: w, h: h };
      });
      rowsOut.push(boxes);
      y += h + ROWGAP;
    });
    var H = y - ROWGAP + 10;
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(d.title) + '">' + markers(id);
    for (var r = 1; r < rowsOut.length; r++) {
      var P = rowsOut[r - 1], N = rowsOut[r];
      var pairs = [];
      if (P.length === 1) N.forEach(function (b) { pairs.push([P[0], b]); });
      else if (N.length === 1) P.forEach(function (a) { pairs.push([a, N[0]]); });
      else if (P.length === N.length) P.forEach(function (a, i) { pairs.push([a, N[i]]); });
      else N.forEach(function (b, j) { pairs.push([P[Math.round(j * (P.length - 1) / (N.length - 1))], b]); });
      pairs.forEach(function (pr) {
        var a = pr[0], b = pr[1];
        var x1 = a.x + a.w / 2, x2 = b.x + b.w / 2;
        if (P.length === 1 && N.length > 1) x1 = a.x + a.w / 2 + (x2 - (a.x + a.w / 2)) * 0.25;
        if (N.length === 1 && P.length > 1) x2 = b.x + b.w / 2 + (x1 - (b.x + b.w / 2)) * 0.25;
        var k = (b.it.k === 'anon' || b.it.k === 'file' || b.it.k === 'warn') ? b.it.k : 'none';
        svg += arrow(id, x1, a.y + a.h, x2, b.y - 1, k);
      });
    }
    rowsOut.forEach(function (boxes) {
      boxes.forEach(function (b) { svg += boxSvg(b.x, b.y, b.w, b.h, b.it, b.lay); });
    });
    return svg + '</svg>';
  }

  /* ---------------- wiring ---------------- */

  function init(root) {
    var tabs = root.querySelectorAll('[data-topic]');
    var over = root.querySelector('.x-overview');
    var det = root.querySelector('.x-detail');
    var current = null;

    function select(topicKey, key, scroll) {
      var d = TOPICS[topicKey].details[key];
      root.querySelectorAll('.x-node').forEach(function (g) {
        var on = g.getAttribute('data-key') === key;
        g.classList.toggle('active', on);
        g.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      det.innerHTML =
        '<div class="x-detail-head"><span class="x-kicker">' + esc(TOPICS[topicKey].title) + ' · detail</span>' +
        '<strong>' + esc(d.title) + '</strong></div>' +
        '<div class="x-scroll">' + renderDetail(topicKey, key) + '</div>' +
        '<p class="x-note">' + esc(d.note) + ' <a href="' + TOPICS[topicKey].link + d.anchor + '">Read the full note (Korean) →</a></p>';
      if (scroll && det.getBoundingClientRect().top > window.innerHeight - 120) {
        det.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }

    function show(topicKey) {
      current = topicKey;
      tabs.forEach(function (b) {
        var on = b.getAttribute('data-topic') === topicKey;
        b.setAttribute('aria-selected', on ? 'true' : 'false');
        b.tabIndex = on ? 0 : -1;
      });
      over.innerHTML = '<div class="x-scroll">' + renderOverview(topicKey) + '</div>';
      over.querySelectorAll('.x-node').forEach(function (g) {
        var go = function () { select(current, g.getAttribute('data-key'), true); };
        g.addEventListener('click', go);
        g.addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); go(); }
        });
      });
      select(topicKey, TOPICS[topicKey].nodes[0].key, false);
    }

    tabs.forEach(function (b) {
      b.addEventListener('click', function () { show(b.getAttribute('data-topic')); });
      b.addEventListener('keydown', function (ev) {
        var keys = ['memory', 'lock', 'counter'], i = keys.indexOf(current);
        if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
          ev.preventDefault();
          var nk = keys[(i + (ev.key === 'ArrowRight' ? 1 : keys.length - 1)) % keys.length];
          show(nk);
          root.querySelector('[data-topic="' + nk + '"]').focus();
        }
      });
    });
    show('memory');
  }

  document.querySelectorAll('.explorer').forEach(init);
})();
