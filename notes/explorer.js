/* Interactive kernel map: overview diagrams per topic; click a box for its detailed architecture. */
(function () {
  'use strict';

  var W = 720, M = 20, GAP = 40;
  var LANG = (window.SITE_LANG === 'ko') ? 'ko' : 'en';
  var KO = window.KERNELMAP_KO || {};
  function tr(s) {
    if (LANG !== 'ko' || !s) return s;
    var v = KO[s];
    return v === undefined ? s : v;
  }
  var COLORS = {
    anon: 'var(--x-anon)', file: 'var(--x-file)', hw: 'var(--x-hw)',
    warn: 'var(--x-warn)', none: 'var(--x-muted)'
  };

  /* ---------------- data ---------------- */

  var TOPICS = {
    memory: {
      title: 'Memory',
      noteTitle: '메모리는 어디서 오나',
      tour: ['proc', 'r-text', 'r-lib', 'r-stack', 'r-heap', 'r-anonmap', 'r-data', 'r-bss', 'tlb', 'pt', 'fault', 'anon', 'pc', 'cow', 'buddy', 'lru-anon', 'lru-file', 'swap', 'wb', 'tlbmiss', 'frag', 'pressure', 'mmaplock'],
      link: 'notes/memory/',
      first: 'proc',
      custom: function () { return memoryOverview(); },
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
        tlbmiss: {
          title: 'TLB misses',
          issue: {
            symptom: 'Code is slow even though the data is in RAM: the CPU keeps walking page tables',
            desc: 'Each TLB miss costs a page walk; with large or scattered working sets they add up.',
            causes: [
              { n: 'Working set > TLB reach', s: 'more distinct pages than the TLB can hold' },
              { n: 'Random or scattered access', s: 'every load on another page' },
              { go: 'shootdown', n: 'Flushes', s: 'context switches, TLB shootdowns' }
            ],
            visual: function (y, id) { return tlbVisual(y, id); },
            fixes: [
              { go: 'hugepage', t: 'Huge pages (THP)', p: 'reach ×512, shorter page walks, automatic for anonymous memory', c: 'needs free 2 MB blocks (compaction stalls), can bloat memory use' },
              { t: 'hugetlbfs · 1 GB pages', p: 'guaranteed and the biggest reach; no compaction at run time', c: 'reserved up front, the app must opt in, not reclaimable' },
              { t: 'Pack hot data together', p: 'fewer distinct pages; the CPU caches benefit too', c: 'needs code and data-structure changes' },
              { t: 'Blocking · tiling loops', p: 'the working set fits inside the reach', c: 'algorithm changes; not always possible' },
              { t: 'PCID / ASID (kernel)', p: 'TLB entries survive context switches', c: 'limited tag count; processes still compete for entries' },
              { go: 'shootdown', t: 'Fewer shootdowns', p: 'reuse memory and batch unmaps: fewer IPIs and lost entries', c: 'memory is held longer (higher RSS)' }
            ]
          },
          note: 'Reach figures are rough numbers for recent x86 cores and vary by CPU. Measure with perf stat -e dTLB-load-misses,iTLB-load-misses.',
          anchor: '#size'
        },
        frag: {
          title: 'Memory fragmentation',
          issue: {
            symptom: 'A large contiguous allocation fails although plenty of memory is free',
            desc: 'Free memory exists only as scattered 4 KB pages; buddy cannot build an order-4 or order-9 block.',
            causes: [
              { n: 'Long uptime, mixed use', s: 'pages allocated and freed in random order' },
              { n: 'Unmovable pages everywhere', s: 'kernel objects pin a page inside many 2 MB blocks' },
              { go: 'buddy', n: 'Buddies cannot merge', s: 'high-order free lists stay empty' }
            ],
            fixes: [
              { t: 'Compaction', p: 'moves movable pages to rebuild contiguous blocks', c: 'CPU time and allocation stalls; cannot move pinned pages' },
              { t: 'kvmalloc / vmalloc fallback', p: 'large buffers succeed from any scattered pages', c: 'slower setup, more TLB pressure, not usable for DMA' },
              { t: 'CMA region', p: 'big contiguous buffers guaranteed for devices', c: 'region reserved at boot; allocating it may wait for migration' },
              { t: 'Migratetype grouping · ZONE_MOVABLE', p: 'keeps unmovable pages together so most blocks stay mergeable', c: 'static sizing; ZONE_MOVABLE cannot hold kernel objects' }
            ]
          },
          note: '/proc/buddyinfo shows free blocks per order; empty right-hand columns mean fragmentation.',
          anchor: '#buddy'
        },
        pressure: {
          title: 'Memory pressure and thrashing',
          issue: {
            symptom: 'Latency spikes, disk or swap I/O storms, then OOM kills',
            desc: 'The working set no longer fits in RAM, so reclaim keeps evicting pages that are needed again soon.',
            causes: [
              { n: 'Working set > RAM (or cgroup limit)', s: 'more hot pages than memory' },
              { go: 'lru-anon', n: 'Reclaim evicts soon-needed pages', s: 'swap-out and drop of hot data' },
              { n: 'Refault loop', s: 'pages come back, push others out, repeat' }
            ],
            fixes: [
              { t: 'cgroup memory.high / memory.max', p: 'throttles one workload before the whole system suffers', c: 'limits need tuning; too tight causes the very thrashing it tries to avoid' },
              { go: 'swap', t: 'zram / zswap', p: 'cheap compressed swap keeps more in RAM', c: 'CPU time for compression; compressed pages still use RAM' },
              { t: 'Tune vm.swappiness', p: 'balances evicting anonymous vs file pages for the workload', c: 'workload-specific; wrong values hurt the other side' },
              { t: 'PSI-based userspace OOM (systemd-oomd, lmkd)', p: 'acts on pressure early, before the system grinds', c: 'may kill sooner than the kernel would' },
              { t: 'MGLRU', p: 'better age tracking, fewer wrong evictions', c: 'newer; behavior differs from the classic two lists' },
              { t: 'Add RAM · shrink the working set', p: 'removes the root cause', c: 'costs money or engineering time' }
            ]
          },
          note: 'Watch /proc/pressure/memory (PSI) and the workingset_refault counters in /proc/vmstat.',
          anchor: '#big-picture'
        },
        mmaplock: {
          title: 'mmap_lock contention',
          issue: {
            symptom: 'A many-threaded process stalls on page faults and mmap calls',
            desc: 'Every thread of a process shares one address space, protected by one lock.',
            causes: [
              { n: 'One mmap_lock per process', s: 'a read-write semaphore on the mm_struct' },
              { go: 'fault', n: 'Page faults take it for reading', s: 'many threads, many faults' },
              { n: 'mmap / munmap take it for writing', s: 'one writer blocks every fault' }
            ],
            fixes: [
              { t: 'Per-VMA locks (Linux 6.4)', p: 'most faults lock only the VMA they touch', c: 'complex cases still fall back to mmap_lock' },
              { t: 'Fewer mmap / munmap calls', p: 'allocators that cache and reuse mappings need fewer write locks', c: 'memory is held longer' },
              { t: 'Prefault (MAP_POPULATE, madvise)', p: 'faults happen once, up front, not under load', c: 'start-up cost and higher RSS' },
              { t: 'Split work across processes', p: 'separate address spaces, separate locks', c: 'sharing data needs explicit shared memory' }
            ]
          },
          note: 'perf lock and off-CPU profiles show time spent waiting on mmap_lock.',
          anchor: '#mmap'
        },
        proc: {
          title: 'How a process address space is built',
          steps: [
            { go: 'cow', n: 'fork()', s: 'child copies the parent’s VMAs and page tables; pages shared read-only (COW)', k: 'anon' },
            { n: 'execve()', s: 'that address space is thrown away; a fresh mm_struct starts empty' },
            { alt: [
              { go: 'r-text', n: 'ELF loader maps the program', s: '.text, .rodata, .data from the file (MAP_PRIVATE)', k: 'file' },
              { go: 'r-stack', n: 'Stack set up', s: 'argv and env written now → first anonymous pages', k: 'anon' },
              { go: 'r-bss', n: '.bss and heap start', s: 'anonymous range reserved, still empty', k: 'anon' }
            ] },
            { go: 'r-lib', n: 'ld.so maps each library', s: 'openat + mmap; relocations write data → COW anonymous', k: 'file' },
            { go: 'fault', n: 'main() runs', s: 'code pages fault in from the page cache; stack, malloc and writes create anonymous pages' }
          ],
          note: 'Nothing is copied up front: almost every page arrives through a page fault.',
          anchor: '#map'
        },
        pt: {
          title: 'Address translation: page tables · MMU · TLB',
          steps: [
            { n: '48-bit virtual address', s: 'PGD 9 | PUD 9 | PMD 9 | PTE 9 | offset in page 12', k: 'hw' },
            { go: 'tlb', n: 'Check the TLB', s: 'cache of recent translations; a hit skips the tables', k: 'hw' },
            { n: 'Page walk: CR3 → PGD → P4D → PUD → PMD → PTE', s: 'on a TLB miss the hardware walks the tables', k: 'hw' },
            { alt: [
              { n: 'PTE present', s: 'physical frame + permissions → access proceeds' },
              { go: 'fault', n: 'No PTE or bad permission', s: 'page fault → handle_mm_fault()', k: 'warn' }
            ] },
            { alt: [
              { go: 'anon', n: 'Anonymous VMA', s: 'allocate a new page', k: 'anon' },
              { go: 'pc', n: 'File VMA', s: 'find it in the page cache', k: 'file' },
              { go: 'swap', n: 'Swap entry', s: 'read it back from swap', k: 'anon' }
            ] }
          ],
          note: '2 MB and 1 GB huge pages stop the walk at the PMD or PUD and save TLB entries.',
          anchor: '#size'
        },
        fault: {
          title: 'Page fault handling',
          steps: [
            { n: 'CPU traps: no PTE, or a permission problem', s: 'faulting address and error code passed to the kernel', k: 'warn' },
            { n: 'Find the VMA (maple tree lookup)', s: 'per-VMA lock in recent kernels, mmap_lock as fallback' },
            { alt: [
              { n: 'No VMA, or access not allowed', s: 'SIGSEGV to the process: stops here', k: 'warn', end: true },
              { n: 'Allowed', s: 'handle_mm_fault() builds missing table levels' }
            ] },
            { alt: [
              { go: 'anon', n: 'Anonymous, never touched', s: 'do_anonymous_page', k: 'anon' },
              { go: 'pc', n: 'File-backed', s: 'filemap_fault', k: 'file' },
              { go: 'swap', n: 'Swap entry', s: 'do_swap_page', k: 'anon' },
              { go: 'cow', n: 'Write to a shared page', s: 'do_wp_page (COW)', k: 'anon' }
            ] },
            { n: 'Install the PTE and return', s: 'the CPU re-runs the faulting instruction', k: 'hw' }
          ],
          note: 'Minor fault: the page was already in memory. Major fault: it had to be read from disk or swap.',
          anchor: '#lazy'
        },
        cow: {
          title: 'Copy-on-write (COW)',
          steps: [
            { alt: [
              { n: 'fork()', s: 'parent and child share every anonymous page', k: 'anon' },
              { n: 'MAP_PRIVATE file', s: '.data, library data share the page-cache page', k: 'file' }
            ] },
            { n: 'Shared pages mapped read-only', s: 'in every page table that points at them', k: 'hw' },
            { n: 'Someone writes', s: 'write-protection fault → do_wp_page', k: 'warn' },
            { alt: [
              { n: 'Still shared', s: 'allocate a new page, copy 4 KB, point this PTE at the copy', k: 'anon' },
              { n: 'Last user (anonymous)', s: 'no copy: just make the PTE writable again', k: 'anon' }
            ] },
            { go: 'shootdown', n: 'Flush the old TLB entry', s: 'other threads of this process must not keep the old mapping', k: 'hw' }
          ],
          note: 'fork() is cheap because nothing is copied until somebody writes.',
          anchor: '#big-picture'
        },
        tlb: {
          title: 'TLB: the hardware translation cache',
          steps: [
            { n: 'CPU issues a virtual address', s: 'every instruction fetch, load and store', k: 'hw' },
            { alt: [
              { n: 'TLB hit', s: 'physical page + permissions in about a cycle', k: 'hw' },
              { go: 'pt', n: 'TLB miss', s: 'hardware walks PGD → … → PTE of the table in CR3', k: 'warn' }
            ] },
            { alt: [
              { n: 'PTE valid', s: 'fill the TLB, retry the access; set accessed / dirty bits', k: 'hw' },
              { go: 'fault', n: 'No PTE or bad permission', s: 'page fault → kernel', k: 'warn' }
            ] },
            { n: 'Context switch: CR3 ← next process’s pgd', s: 'same virtual address, different translation' },
            { alt: [
              { n: 'Without PCID / ASID', s: 'user TLB entries flushed', k: 'warn' },
              { n: 'With PCID (x86) / ASID (ARM)', s: 'entries tagged per address space and kept', k: 'hw' }
            ] },
            { go: 'tlbmiss', n: 'How often does it miss?', s: 'distinct pages touched vs TLB reach, and the access pattern' }
          ],
          note: 'Levels: small L1 instruction and data TLBs, a larger shared L2 TLB, plus caches of upper page-table levels.',
          anchor: '#size'
        },
        shootdown: {
          title: 'TLB shootdown: keeping every CPU’s TLB honest',
          steps: [
            { n: 'Kernel changes or removes a PTE', s: 'stale copies may sit in TLBs', k: 'warn' },
            { alt: [
              { n: 'munmap / mprotect', s: 'range removed or permission changed' },
              { n: 'Reclaim / swap-out', s: 'page leaves memory' },
              { n: 'Migration / compaction', s: 'page moves to another frame' }
            ] },
            { n: 'Flush this CPU’s entry', s: 'x86 invlpg', k: 'hw' },
            { n: 'Which other CPUs run this mm?', s: 'mm_cpumask: threads of the same process on other cores' },
            { alt: [
              { n: 'None', s: 'done', end: true },
              { n: 'Some (x86)', s: 'IPI to each; they flush; the sender waits', k: 'warn' },
              { n: 'ARM64', s: 'broadcast TLBI instruction, no IPI', k: 'hw' }
            ] }
          ],
          note: 'Cost grows with CPUs and threads; the kernel batches flushes (e.g. during reclaim) to send fewer IPIs.',
          anchor: '#mmap'
        },
        hugepage: {
          title: 'Huge pages: more memory per TLB entry',
          steps: [
            { alt: [
              { n: '4 KB', s: 'PTE level, 4 levels walked', k: 'hw' },
              { n: '2 MB', s: 'PMD level, walk stops one level early', k: 'hw' },
              { n: '1 GB', s: 'PUD level, two levels early', k: 'hw' }
            ] },
            { n: 'One TLB entry covers 512× (or 262,144×) more memory', s: 'far fewer misses and shorter walks' },
            { alt: [
              { n: 'THP (transparent)', s: 'kernel uses 2 MB for anonymous memory on its own; khugepaged merges', k: 'anon' },
              { n: 'hugetlbfs', s: 'reserved up front, mapped explicitly (databases, VMs)' }
            ] },
            { go: 'buddy', n: 'Costs', s: 'needs 2 MB of contiguous free memory (compaction), wasted space if only part is used', k: 'warn' }
          ],
          note: 'The kernel itself maps the direct map with 2 MB and 1 GB pages where it can.',
          anchor: '#size'
        },
        anon: {
          title: 'Anonymous pages: birth and sharing',
          steps: [
            { go: 'fault', n: 'First touch inside an anonymous VMA', s: 'no PTE → page fault', k: 'warn' },
            { alt: [
              { n: 'Read', s: 'map the shared zero page read-only' },
              { n: 'Write', s: 'new folio from buddy, zero-filled', k: 'anon' }
            ] },
            { n: 'Install PTE + register rmap', s: 'linked to anon_vma so the kernel can find every mapper later', k: 'anon' },
            { go: 'lru-anon', n: 'Add to the anonymous LRU', s: 'becomes a swap candidate if left unused' },
            { n: 'fork()', s: 'parent and child share the page read-only' },
            { go: 'cow', n: 'First write → copy-on-write', s: 'only the writer gets a private copy', k: 'anon' }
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
              { go: 'wb', n: 'read() / write()', s: 'filemap_read; writes mark the page dirty', k: 'file' },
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
        'r-stack': {
          title: 'Stack (anonymous): local variables',
          steps: [
            { n: 'Top of user space, near 0x7ffd…', s: 'grows down as functions call deeper', k: 'anon' },
            { n: 'Each call pushes a frame', s: 'return address, saved registers, local variables (int x;)', k: 'anon' },
            { alt: [
              { n: 'Function returns', s: 'its locals are gone; the next call reuses the space' },
              { n: 'static locals', s: 'NOT here: they live in .data or .bss', k: 'file' }
            ] },
            { go: 'fault', n: 'A new stack page is touched', s: 'page fault → zero-filled anonymous page', k: 'warn' },
            { alt: [
              { n: 'Guard gap below', s: 'running past it → SIGSEGV (stack overflow)', k: 'warn' },
              { n: 'Thread stacks', s: 'separate anonymous mmap areas (8 MB default)', k: 'anon' }
            ] }
          ],
          note: 'Each process, and each thread, has its own stack; nothing here is shared between A and B.',
          anchor: '#map'
        },
        'r-lib': {
          title: 'Shared library: how ld.so attaches libc.so',
          steps: [
            { n: 'ld.so: openat("libc.so.6")', s: 'the dynamic linker runs before main()' },
            { alt: [
              { n: 'mmap r--', s: 'ELF headers, read-only data', k: 'file' },
              { n: 'mmap r-x', s: 'code', k: 'file' },
              { n: 'mmap rw-', s: 'data, GOT', k: 'file' }
            ] },
            { go: 'cow', n: 'Relocations write the GOT and data', s: 'those pages become private anonymous copies (COW)', k: 'anon' },
            { n: 'A and B: code PTEs → the same page-cache pages', s: 'one copy of libc code in RAM for the whole system', k: 'file' },
            { n: 'Cold code pages', s: 'just dropped; re-read from the file on the next fault', k: 'file' }
          ],
          note: 'strace -e trace=openat,mmap /bin/true shows these calls. Shared pages are why RSS overstates memory use (see PSS).',
          anchor: '#mmap'
        },
        'r-anonmap': {
          title: 'Anonymous mmap: large malloc, thread arenas',
          steps: [
            { n: 'malloc(1 MB)', s: 'at or above the threshold (128 KB by default)' },
            { n: 'mmap(MAP_PRIVATE | MAP_ANONYMOUS)', s: 'kernel creates a VMA and returns; no pages yet', k: 'anon' },
            { n: 'First touch of each 4 KB page', s: 'page fault → zero page from buddy → PTE', k: 'warn' },
            { n: 'free()', s: 'munmap: PTEs removed, pages back to buddy, TLB flushed', k: 'anon' }
          ],
          note: 'Malloc arenas for non-main threads also live in anonymous mmap areas.',
          anchor: '#malloc'
        },
        'r-filemap': {
          title: 'mmap of a data file (file-backed, shared)',
          steps: [
            { n: 'mmap(fd of data.db, MAP_SHARED)', s: 'VMA linked to the file', k: 'file' },
            { n: 'Touch → filemap_fault', s: 'page found or read into the page cache', k: 'file' },
            { n: 'Store through the mapping', s: 'page cache page marked dirty, no copy', k: 'file' },
            { alt: [
              { n: 'Other processes', s: 'see the change at once (same page)', k: 'file' },
              { n: 'Disk', s: 'gets it later via writeback, or msync()', k: 'file' }
            ] }
          ],
          note: 'With MAP_PRIVATE instead, the first write would make a private anonymous copy.',
          anchor: '#mmap'
        },
        'r-heap': {
          title: 'Heap (brk)',
          steps: [
            { n: 'Starts right after the program’s data', s: 'grows up, address randomized by ASLR', k: 'anon' },
            { n: 'Small malloc', s: 'glibc serves it from tcache and bins inside the heap' },
            { n: 'Heap runs out', s: 'brk() moves the program break up; still no pages', k: 'anon' },
            { n: 'First touch', s: 'page fault → anonymous page', k: 'warn' },
            { n: 'free()', s: 'chunk returns to glibc; the heap shrinks only from the top' }
          ],
          note: 'Threads other than main get their own arenas in anonymous mmap areas instead.',
          anchor: '#malloc'
        },
        'r-text': {
          title: '.text: program code, mapped from the file',
          steps: [
            { n: 'execve(): load_elf_binary()', s: 'reads the ELF program headers', k: 'file' },
            { n: 'mmap each loadable segment', s: 'from the executable file, MAP_PRIVATE', k: 'file' },
            { go: 'fault', n: 'CPU jumps to a code page with no PTE', s: 'page fault', k: 'warn' },
            { alt: [
              { n: 'In the page cache', s: 'map it; fault-around maps cached neighbors too', k: 'file' },
              { n: 'Not cached', s: 'read from disk, with readahead', k: 'warn' }
            ] },
            { n: 'Code is never written', s: 'stays the shared page-cache page, never becomes anonymous', k: 'file' }
          ],
          note: 'Two runs of the same program share every code page.',
          anchor: '#map'
        },
        'r-rodata': {
          title: '.rodata: constants and string literals',
          steps: [
            { n: 'static const int c = 7;   "hello"', s: 'read-only data the compiler emits' },
            { n: 'Mapped read-only from the file', s: 'part of the executable’s read-only segment', k: 'file' },
            { n: 'Never written', s: 'stays a shared page-cache page', k: 'file' },
            { n: 'Writing to it', s: 'protection fault → SIGSEGV', k: 'warn', end: true }
          ],
          note: 'That is why modifying a string literal crashes.',
          anchor: '#map'
        },
        'r-data': {
          title: '.data: initialized globals and statics',
          steps: [
            { n: 'int g = 1;   static int a = 5;', s: 'globals and statics with a non-zero initial value' },
            { n: 'Stored in the file, mapped MAP_PRIVATE rw-', s: 'the initial values come from disk', k: 'file' },
            { n: 'First read', s: 'the shared page-cache page', k: 'file' },
            { go: 'cow', n: 'First write → COW', s: 'private anonymous copy for this process', k: 'anon' },
            { n: 'From then on', s: 'anonymous LRU; swapped out when cold', k: 'anon' }
          ],
          note: 'A static inside a function lives here too: one copy per process, not per call, so threads share it.',
          anchor: '#map'
        },
        'r-bss': {
          title: '.bss: zero-initialized globals and statics',
          steps: [
            { n: 'static int b;   static int b = 0;', s: 'start at zero' },
            { n: 'Not stored in the file', s: 'the ELF records only the size', k: 'none' },
            { n: 'execve() reserves an anonymous range', s: 'right after .data', k: 'anon' },
            { n: 'First touch', s: 'zero page → anonymous page on the first write', k: 'anon' }
          ],
          note: 'A 1 MB zero array costs nothing on disk; it only takes RAM once touched.',
          anchor: '#map'
        },
        'lru-anon': {
          title: 'Anonymous pages on the LRU',
          steps: [
            { n: 'New anonymous page', s: 'added at the head of inactive_anon (since Linux 5.9)', k: 'anon' },
            { alt: [
              { n: 'Accessed again', s: 'promoted to active_anon', k: 'anon' },
              { n: 'Not accessed', s: 'slides toward the tail of inactive_anon' }
            ] },
            { n: 'Active list grows too large', s: 'aging demotes its cold pages back to inactive' },
            { go: 'swap', n: 'Reclaim takes the inactive tail', s: 'swap out: zswap, zram or disk', k: 'warn' },
            { n: 'Touched again → swap-in fault', s: 'if evicted only recently (workingset refault), it goes straight to active', k: 'anon' }
          ],
          note: 'vm.swappiness tilts reclaim between the anonymous and file lists. MGLRU replaces the two lists with generations.',
          anchor: '#big-picture'
        },
        'lru-file': {
          title: 'File pages on the LRU',
          steps: [
            { n: 'Page read into the page cache', s: 'added at the head of inactive_file', k: 'file' },
            { alt: [
              { n: 'Accessed a second time', s: 'promoted to active_file', k: 'file' },
              { n: 'Used once (streaming read)', s: 'stays inactive and leaves soon', k: 'file' }
            ] },
            { n: 'Aging', s: 'cold active pages are demoted back to inactive' },
            { alt: [
              { n: 'Clean page at the tail', s: 'dropped at once; the file has it', k: 'file' },
              { go: 'wb', n: 'Dirty page at the tail', s: 'writeback first, then dropped', k: 'warn' }
            ] },
            { n: 'Needed again → refault', s: 're-read from the file; recent evictions go straight to active', k: 'file' }
          ],
          note: 'Clean file pages are the cheapest memory to reclaim, so they usually go first.',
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
            { go: 'lru-anon', n: 'Watermarks min · low · high', s: 'falling free memory triggers reclaim and compaction', k: 'warn' }
          ],
          note: 'malloc (via page faults), kmalloc (via slab), vmalloc and the page cache all draw pages from here.',
          anchor: '#buddy'
        },
        swap: {
          title: 'Swap: evicting anonymous pages',
          steps: [
            { n: 'Anonymous folio picked by reclaim', s: 'tail of inactive_anon', k: 'anon' },
            { n: 'Allocate a swap slot + add to swap cache', s: 'so in-flight pages can still be found', k: 'anon' },
            { go: 'shootdown', n: 'Replace every PTE with a swap entry', s: 'rmap finds every process that maps it' },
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
      noteTitle: '락은 왜 이렇게 종류가 많을까',
      tour: ['data', 'spin', 'irq', 'qspin', 'cache', 'barrier', 'mutex', 'rcu', 'rt', 'contention', 'latency', 'deadlock', 'prioinv'],
      link: 'notes/lock/',
      nodes: [
        { key: 'data', row: 0, col: 0, span: 2, n: 'Shared data (critical section)', s: 'breaks if several CPUs change it at once', issues: [{ key: 'contention', label: 'contention' }] },
        { key: 'spin', row: 1, col: 0, n: 'spinlock', s: 'busy-wait · keep it short · never sleep', issues: [{ key: 'latency', label: 'latency' }] },
        { key: 'mutex', row: 1, col: 1, n: 'mutex · rwsem', s: 'sleep while waiting · may be long', issues: [{ key: 'prioinv', label: 'priority inversion' }] },
        { key: 'irq', row: 2, col: 0, n: '_bh · _irq · _irqsave', s: 'when interrupts on this CPU share the data', issues: [{ key: 'deadlock', label: 'deadlock' }] },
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
        contention: {
          title: 'Lock contention',
          issue: {
            symptom: 'Adding CPUs makes things slower: everyone waits on one lock',
            desc: 'Time goes to spinning and to moving the lock’s cache line between cores.',
            causes: [
              { n: 'Many CPUs, one lock', s: 'a single hot critical section' },
              { go: 'cache', n: 'Cache line ping-pong', s: 'every acquire moves the line' },
              { n: 'Waiters burn time', s: 'spinning or sleeping instead of working' }
            ],
            fixes: [
              { t: 'Finer-grained locks', p: 'independent data, independent locks: real parallelism', c: 'more locks to order; deadlock risk grows' },
              { go: 'rcu', t: 'RCU for read-mostly data', p: 'readers take no lock at all', c: 'writers copy and wait; frees are delayed' },
              { t: 'Per-CPU data', p: 'no sharing, no lock on the fast path', c: 'combining results costs; CPU hotplug handling' },
              { t: 'Atomics · lock-free structures', p: 'no lock holder to wait for', c: 'subtle memory ordering; the cache line still bounces' }
            ]
          },
          note: 'perf lock contention and lockstat (CONFIG_LOCK_STAT) show which locks are hot.',
          anchor: '#cache'
        },
        latency: {
          title: 'Latency from spinlocks',
          issue: {
            symptom: 'Occasional multi-millisecond stalls: interrupts or the scheduler cannot run',
            desc: 'While a spinlock is held, preemption is off; with _irqsave, local interrupts are off too.',
            causes: [
              { go: 'irq', n: 'Long irq-off or preempt-off section', s: 'too much work under the lock' },
              { n: 'Nothing else can run on that CPU', s: 'urgent tasks and interrupts wait' },
              { n: 'Tail latency', s: 'rare but long stalls' }
            ],
            fixes: [
              { t: 'Shorten the critical section', p: 'move allocation, I/O and heavy work outside the lock', c: 'restructuring code; care with what the lock really protects' },
              { t: 'Threaded IRQs · workqueues', p: 'heavy work runs in a schedulable thread', c: 'extra context switch, slightly higher average latency' },
              { go: 'rt', t: 'PREEMPT_RT', p: 'bounded latency: spinlocks become preemptible', c: 'lower throughput; locking rules change' },
              { go: 'mutex', t: 'Use a mutex for long sections', p: 'waiters sleep and the CPU stays useful', c: 'not usable in interrupt context' }
            ]
          },
          note: 'The irqsoff and preemptoff tracers (ftrace) find the longest sections.',
          anchor: '#irq'
        },
        prioinv: {
          title: 'Priority inversion',
          issue: {
            symptom: 'A high-priority task waits on a low-priority one for a long time',
            desc: 'A medium-priority task keeps the lock holder from running.',
            causes: [
              { n: 'Low-priority task holds a lock', s: '' },
              { n: 'High-priority task blocks on it', s: '' },
              { n: 'Medium-priority task preempts the holder', s: 'the lock is not released' }
            ],
            fixes: [
              { t: 'Priority inheritance (rt_mutex)', p: 'the holder temporarily runs at the waiter’s priority', c: 'extra bookkeeping on every contended lock' },
              { go: 'rt', t: 'PREEMPT_RT', p: 'spinlocks and many locks get priority inheritance', c: 'throughput cost; RT tuning needed' },
              { t: 'Do not share locks across priorities', p: 'removes the inversion entirely', c: 'design constraint; extra copies or queues' },
              { t: 'Priority ceiling', p: 'holder runs at a fixed high priority', c: 'must know every user of the lock in advance' }
            ]
          },
          note: 'The classic example is the 1997 Mars Pathfinder resets, fixed by turning on priority inheritance.',
          anchor: '#mutex'
        },
        deadlock: {
          title: 'Deadlocks',
          issue: {
            symptom: 'CPUs or tasks hang forever; soft or hard lockup warnings appear',
            desc: 'Two or more holders each wait for something the other holds.',
            causes: [
              { n: 'ABBA ordering', s: 'CPU 0: A then B · CPU 1: B then A' },
              { go: 'irq', n: 'Same-CPU interrupt', s: 'handler wants a lock its CPU already holds' },
              { n: 'Sleeping while atomic', s: 'scheduled away with a spinlock held' }
            ],
            fixes: [
              { t: 'Fixed lock order + lockdep', p: 'lockdep proves the ordering on every path it sees', c: 'debug-kernel overhead; only paths that actually run are checked' },
              { go: 'irq', t: 'Right lock variant', p: '_irqsave or _bh removes same-CPU recursion', c: 'longer irq-off time' },
              { t: 'trylock + back off', p: 'breaks the cycle without a global order', c: 'retry logic; risk of livelock' },
              { t: 'Fewer nested locks', p: 'no nesting, no ordering problem', c: 'coarser locking or restructured data' }
            ]
          },
          note: 'CONFIG_PROVE_LOCKING turns on lockdep; it reports possible deadlocks before they happen.',
          anchor: '#bugs'
        },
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
              { go: 'qspin', n: 'Lock is held', s: 'spin in place, checking again and again', k: 'warn' }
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
            { go: 'spin', n: 'Otherwise: self-deadlock', s: 'IRQ arrives while the lock is held; its handler spins on that lock forever', k: 'warn' },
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
            { go: 'cache', n: 'Each waiter spins on its own node', s: 'separate cache lines, no interference', k: 'hw' },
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
            { go: 'barrier', n: 'CPU 1 wants to write → RFO request', s: '"hand that line over"', k: 'hw' },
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
      noteTitle: '숫자 하나 세기가 왜 어려울까',
      tour: ['race', 'atomic', 'refcount', 'percpu', 'false', 'time', 'seq', 'hotcounter', 'sharingfix', 'wrap'],
      link: 'notes/counter/',
      nodes: [
        { key: 'race', row: 0, col: 0, span: 2, n: 'Counting one number (count++)', s: 'can go wrong with more than one CPU' },
        { key: 'atomic', row: 1, col: 0, n: 'atomic_t', s: 'one indivisible op · exact · slow with many CPUs', issues: [{ key: 'hotcounter', label: 'hot counter' }] },
        { key: 'percpu', row: 1, col: 1, n: 'Per-CPU counters', s: 'one slot per CPU · fast · totals approximate' },
        { key: 'refcount', row: 2, col: 0, n: 'refcount_t', s: 'object lifetime · no resurrection, no overflow' },
        { key: 'false', row: 2, col: 1, n: 'False sharing', s: 'slowed down by someone else’s counter', k: 'hw', issues: [{ key: 'sharingfix', label: 'fixes' }] },
        { key: 'time', row: 3, col: 0, n: 'Time: jiffies · clocks', s: 'the oldest monotonic counter', issues: [{ key: 'wrap', label: 'wraparound' }] },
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
        hotcounter: {
          title: 'Shared counter bottleneck',
          issue: {
            symptom: 'A statistics counter shows up at the top of the profile on a many-core machine',
            desc: 'Every increment from every CPU goes to one cache line.',
            causes: [
              { n: 'One atomic_t for everyone', s: 'incremented on every packet, I/O or call' },
              { go: 'false', n: 'The cache line ping-pongs', s: 'tens to hundreds of cycles per hand-off' },
              { n: 'Throughput flattens', s: 'more CPUs, no more work done' }
            ],
            fixes: [
              { go: 'percpu', t: 'Per-CPU counters', p: 'increments touch only a local line', c: 'reading means summing every CPU; approximate while it changes' },
              { t: 'percpu_counter', p: 'fast approximate reads, exact reads on demand', c: 'error up to batch × CPUs; exact read is slow' },
              { t: 'Batch locally, publish rarely', p: 'one shared update per N events', c: 'readers see stale values' },
              { t: 'Drop the counter', p: 'nothing is cheaper than not counting', c: 'lose the statistic, or sample instead' }
            ]
          },
          note: 'perf c2c shows contended cache lines and which code touches them.',
          anchor: '#percpu'
        },
        sharingfix: {
          title: 'False sharing',
          issue: {
            symptom: 'Two threads updating unrelated variables slow each other down',
            desc: 'The variables happen to sit in the same 64-byte cache line.',
            causes: [
              { n: 'a and b share a cache line', s: 'neighbours in a struct or array' },
              { n: 'Different CPUs write them', s: '' },
              { go: 'false', n: 'Line moves on every write', s: 'correct code, slow code' }
            ],
            fixes: [
              { t: 'Align or pad (____cacheline_aligned_in_smp)', p: 'simple; each hot field gets its own line', c: 'wastes memory; padding can grow hot structs' },
              { go: 'percpu', t: 'Per-CPU data', p: 'each CPU’s copy is elsewhere by design', c: 'needs combining logic' },
              { t: 'Regroup struct fields', p: 'read-mostly together, write-hot apart: no extra memory', c: 'requires knowing access patterns; easy to regress' },
              { t: 'Measure with perf c2c', p: 'finds the exact line and fields', c: 'only finds what the benchmark exercises' }
            ]
          },
          note: 'pahole shows where struct fields fall on cache lines.',
          anchor: '#false'
        },
        wrap: {
          title: 'Wraparound and overflow',
          issue: {
            symptom: 'Timeouts fire early or never; an object is freed while still in use',
            desc: 'Fixed-width counters eventually run out of bits.',
            causes: [
              { n: 'Fixed-width counter', s: '32-bit jiffies wraps in about 49.7 days at HZ=1000' },
              { n: 'Naive comparison', s: 'if (jiffies > timeout) flips after a wrap' },
              { go: 'refcount', n: 'Reference count overflow', s: 'wraps to 0 → use-after-free' }
            ],
            fixes: [
              { go: 'time', t: 'time_after() / time_before()', p: 'signed difference stays correct across a wrap', c: 'only valid for gaps under half the range' },
              { t: '64-bit counters (jiffies_64, atomic64_t)', p: 'wrap is centuries away', c: 'slower or locked on some 32-bit CPUs' },
              { go: 'refcount', t: 'refcount_t', p: 'saturates instead of wrapping; refuses 0 → 1', c: 'a saturated object leaks' },
              { t: 'Start near the wrap (INITIAL_JIFFIES)', p: 'bugs show up minutes after boot, not weeks later', c: 'only a test aid, not a fix' }
            ]
          },
          note: 'The kernel starts jiffies about five minutes before it wraps, on purpose.',
          anchor: '#time'
        },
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
              { go: 'atomic', n: 'Exact', s: 'atomic_inc' },
              { go: 'percpu', n: 'Fast', s: 'count per CPU' }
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
              { go: 'false', n: 'Downside', s: 'every CPU writing → the line ping-pongs', k: 'warn' }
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
            { go: 'atomic', n: 'percpu_counter', s: 'a slot past the batch size folds into the global total' },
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
              { go: 'seq', n: 'clocksource → ktime', s: 'cycles × mult >> shift = nanoseconds' }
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

  function TOPICS_ALL_TITLE(key) {
    for (var tk in TOPICS) { if (TOPICS[tk].details[key]) return TOPICS[tk].details[key].title; }
    return key;
  }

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
    var nameL = wrap(tr(item.n), 14, w - 24);
    var subL = wrap(tr(item.s || ''), 12.5, w - 24);
    var h = 15 + nameL.length * 18 + subL.length * 16.5 + 13;
    return { nameL: nameL, subL: subL, h: Math.max(h, 46) };
  }
  function boxSvg(x, y, w, h, item, lay, extra) {
    var col = COLORS[item.k || 'none'];
    var tinted = item.k && item.k !== 'none';
    var out = '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="10" fill="var(--x-card)" ' +
      'stroke="' + col + '" stroke-opacity="' + (tinted ? 0.95 : 0.7) + '" stroke-width="' + (tinted ? 1.6 : 1.2) + '"' + (extra || '') + '/>';
    if (tinted) {
      out += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="10" fill="' + col + '" fill-opacity="0.11" pointer-events="none"/>';
      out += '<rect x="' + (x + 5) + '" y="' + (y + 8) + '" width="3.5" height="' + Math.max(h - 16, 8) + '" rx="1.75" fill="' + col + '" pointer-events="none"/>';
    }
    var cx = x + w / 2, ty = y + 15 + 14;
    lay.nameL.forEach(function (ln) {
      out += '<text x="' + cx + '" y="' + ty + '" text-anchor="middle" font-size="14" font-weight="600" fill="var(--x-fg)">' + esc(ln) + '</text>';
      ty += 18;
    });
    ty -= 1;
    lay.subL.forEach(function (ln) {
      out += '<text x="' + cx + '" y="' + ty + '" text-anchor="middle" font-size="12.5" fill="var(--x-muted-text)">' + esc(ln) + '</text>';
      ty += 16.5;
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
    return '<path' + (k === 'anon' || k === 'file' ? ' class="x-flow"' : '') + ' d="M' + x1 + ' ' + y1 + 'L' + x2 + ' ' + y2 + '" fill="none" stroke="' + col + '" stroke-width="' + (k && k !== 'none' ? 1.75 : 1.25) + '"' +
      (dashed ? ' stroke-dasharray="4 4"' : '') + ' marker-end="url(#' + id + '-' + (k || 'none') + ')"/>';
  }


  /* ---------------- custom memory overview ---------------- */

  function memoryOverview() {
    var id = 'xo-memory', D = 136;
    var out = '<svg viewBox="0 0 ' + W + ' ' + (680 + D) + '" role="group" aria-label="Memory overview: two address spaces, page tables, page pools and LRU lists">' + markers(id);
    function g(key, inner, label) {
      var d = TOPICS.memory.details[key];
      return '<g class="x-node" data-key="' + key + '" tabindex="0" role="button" aria-pressed="false" aria-label="' + esc(label) + ': show details">' +
        '<title>' + esc(tr(d ? d.title : label) + tr(' · click for the picture')) + '</title>' + inner + '</g>';
    }
    function rect(x, y, w, h, k, extra) {
      var col = COLORS[k || 'none'], tinted = k && k !== 'none';
      var r = '<rect class="x-hit" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="8" fill="var(--x-card)" stroke="' + col +
        '" stroke-opacity="' + (tinted ? 0.95 : 0.7) + '" stroke-width="' + (tinted ? 1.6 : 1.25) + '"' + (extra || '') + '/>';
      if (tinted) r += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="8" fill="' + col + '" fill-opacity="0.13" pointer-events="none"/>';
      if (tinted && h >= 34) r += '<rect x="' + (x + 5) + '" y="' + (y + 7) + '" width="3.5" height="' + (h - 14) + '" rx="1.75" fill="' + col + '" pointer-events="none"/>';
      return r;
    }
    function txt(x, y, s, o) {
      o = o || {};
      return '<text x="' + x + '" y="' + y + '" text-anchor="' + (o.a || 'middle') + '" font-size="' + (o.fs || 12) + '"' +
        (o.b ? ' font-weight="600"' : '') + ' fill="' + (o.c || 'var(--x-fg)') + '">' + esc(tr(s)) + '</text>';
    }
    function box(key, x, y, w, h, k, name, sub) {
      return g(key, rect(x, y, w, h, k) + txt(x + w / 2, y + (sub ? 23 : h / 2 + 4.5), name, { b: true, fs: 13 }) +
        (sub ? txt(x + w / 2, y + 41, sub, { fs: 11.5, c: 'var(--x-muted-text)' }) : ''), name);
    }
    function process(x, name, regions) {
      var o = box('proc', x, 8, 320, 34, 'none', name === 'Process A' ? 'Process A · how it is built' : 'Process B · how it is built', '');
      var bx = x + 100, bw = 220;
      regions.forEach(function (r) {
        if (r.empty) {
          o += '<rect x="' + bx + '" y="' + r.y + '" width="' + bw + '" height="' + r.h + '" fill="none" stroke="var(--x-muted)" stroke-dasharray="3 4"/>';
          if (r.pill) {
            o += txt(bx + 10, r.y + r.h / 2 + 4, r.label, { a: 'start', fs: 11, c: 'var(--x-muted-text)' });
            o += issuePill(r.pill[0], r.pill[1], bx + bw - 8, r.y + (r.h - 22) / 2, 'end');
          } else {
            o += txt(bx + bw / 2, r.y + r.h / 2 + 4, r.label, { fs: 11, c: 'var(--x-muted-text)' });
          }
          return;
        }
        o += g(r.key, rect(bx, r.y, bw, r.h, r.k) + txt(bx + bw / 2, r.y + r.h / 2 + 4.5, r.label, { fs: 12.5 }), r.label);
        if (r.addr) o += txt(x + 92, r.y + r.h / 2 + 4, r.addr, { a: 'end', fs: 11, c: 'var(--x-muted-text)' });
      });
      return o;
    }
    function regionsFor(p) {
      return [
        { key: 'r-stack', y: 52, h: 28, k: 'anon', label: 'stack ↓ · local variables', addr: p.stack },
        { key: 'r-lib', y: 92, h: 28, k: 'file', label: 'libc.so · code shared', addr: p.lib },
        p.map,
        { empty: true, y: 156, h: 40, label: 'unused', pill: p.pill },
        { key: 'r-heap', y: 200, h: 26, k: 'anon', label: 'heap ↑ (brk) · malloc', addr: p.heap },
        { key: 'r-bss', y: 230, h: 24, k: 'anon', label: '.bss · static int b;' },
        { key: 'r-data', y: 258, h: 24, k: 'file', label: '.data · static int a = 5;' },
        { key: 'r-rodata', y: 286, h: 24, k: 'file', label: '.rodata · const, "strings"' },
        { key: 'r-text', y: 314, h: 24, k: 'file', label: '.text · program code', addr: p.text }
      ];
    }
    out += process(20, 'Process A', regionsFor({ stack: '0x7ffd…', lib: '0x7f3a…', heap: '0x5556…', text: '0x5555…',
      map: { key: 'r-anonmap', y: 124, h: 28, k: 'anon', label: 'anon mmap · big malloc', addr: '0x7f2c…' }, pill: ['mmaplock', 'mmap_lock contention'] }));
    out += process(380, 'Process B', regionsFor({ stack: '0x7ffc…', lib: '0x7f91…', heap: '0x55d2…', text: '0x55d1…',
      map: { key: 'r-filemap', y: 124, h: 28, k: 'file', label: 'data.db · MAP_SHARED', addr: '0x7f80…' } }));

    // address space -> CPU (MMU + TLB) -> page tables
    out += arrow(id, 225, 338, 225, 352) + arrow(id, 590, 338, 590, 352);
    out += g('tlb', rect(20, 352, 680, 56, 'hw') +
      txt(36, 375, 'CPU core: MMU + TLB', { a: 'start', b: true, fs: 13 }) +
      txt(36, 394, 'hit → physical page · miss → page walk via CR3', { a: 'start', fs: 11, c: 'var(--x-muted-text)' }), 'MMU and TLB');
    out += issuePill('tlbmiss', 'TLB misses', 196, 360, 'start');
    out += box('hugepage', 418, 360, 128, 40, 'hw', 'huge pages', '');
    out += box('shootdown', 558, 360, 130, 40, 'warn', 'TLB shootdown', '');
    out += arrow(id, 225, 408, 225, 296 + D) + arrow(id, 590, 408, 590, 296 + D);
    out += txt(233, 410 + (296 + D - 408) / 2, 'miss → page walk', { a: 'start', fs: 10.5, c: 'var(--x-muted-text)' });
    out += box('pt', 20, 296 + D, 310, 52, 'hw', 'Page table A', 'per process · its pgd goes into CR3');
    out += box('pt', 390, 296 + D, 310, 52, 'hw', 'Page table B', 'its own tree · kernel half shared');

    // page tables -> pools
    out += arrow(id, 110, 348 + D, 110, 384 + D, 'anon') + arrow(id, 290, 348 + D, 470, 384 + D, 'file');
    out += arrow(id, 430, 348 + D, 250, 384 + D, 'anon') + arrow(id, 620, 348 + D, 620, 384 + D, 'file');
    out += box('anon', 20, 384 + D, 270, 60, 'anon', 'Anonymous pages', 'stack · heap · bss · COW copies');
    out += box('buddy', 306, 392 + D, 108, 44, 'none', 'buddy', '');
    out += issuePill('frag', 'fragmentation', 360 - pillW('fragmentation') / 2, 446 + D, 'start');
    out += arrow(id, 306, 414 + D, 292, 414 + D) + arrow(id, 414, 414 + D, 428, 414 + D);
    out += box('pc', 430, 384 + D, 270, 60, 'file', 'Page cache', 'code · libc (A + B share) · data.db');

    // LRU loops
    function loop(x, kind, inKey, inactiveName, activeName, outKey, outName, outSub, refault) {
      var o = '';
      o += arrow(id, x + 75, 444 + D, x + 75, 510 + D, kind);
      o += box(inKey, x, 510 + D, 150, 52, kind, inactiveName, 'new pages start here');
      o += box(inKey, x + 170, 510 + D, 150, 52, kind, activeName, 'used again');
      o += '<path d="M' + (x + 130) + ' ' + (510 + D) + 'C' + (x + 130) + ' ' + (486 + D) + ' ' + (x + 190) + ' ' + (486 + D) + ' ' + (x + 190) + ' ' + (508 + D) + '" fill="none" stroke="' + COLORS[kind] + '" stroke-width="1.5" marker-end="url(#' + id + '-' + kind + ')"/>';
      o += txt(x + 160, 480 + D, 'promote', { fs: 10.5, c: COLORS[kind] });
      o += '<path d="M' + (x + 190) + ' ' + (562 + D) + 'C' + (x + 190) + ' ' + (586 + D) + ' ' + (x + 130) + ' ' + (586 + D) + ' ' + (x + 130) + ' ' + (564 + D) + '" fill="none" stroke="var(--x-muted)" stroke-width="1.25" marker-end="url(#' + id + '-none)"/>';
      o += txt(x + 160, 598 + D, 'aging', { fs: 10.5, c: 'var(--x-muted-text)' });
      o += arrow(id, x + 40, 562 + D, x + 40, 618 + D, 'warn');
      o += txt(x + 46, 600 + D, 'evict tail', { a: 'start', fs: 10.5, c: COLORS.warn });
      o += box(outKey, x, 618 + D, 210, 52, kind, outName, outSub);
      o += '<path d="M' + (x + 210) + ' ' + (644 + D) + 'H' + (x + 280) + 'V' + (564 + D) + '" fill="none" stroke="' + COLORS[kind] + '" stroke-width="1.25" stroke-dasharray="4 4" marker-end="url(#' + id + '-' + kind + ')"/>';
      o += txt(x + 286, 614 + D, refault, { a: 'start', fs: 10.5, c: COLORS[kind] });
      return o;
    }
    out += txt(20, 474 + D, 'LRU', { a: 'start', fs: 11, b: true, c: 'var(--x-muted-text)' });
    out += issuePill('pressure', 'memory pressure', 360 - pillW('memory pressure') / 2, 478 + D, 'start');
    out += loop(20, 'anon', 'lru-anon', 'inactive_anon', 'active_anon', 'swap', 'swap', 'zswap · zram · disk', 'refault');
    out += loop(380, 'file', 'lru-file', 'inactive_file', 'active_file', 'wb', 'drop / writeback', 'clean: drop · dirty: write first', 'refault');
    return out + '</svg>';
  }


  /* ---------------- issue pages: issue → why → fixes (pros / cons) ---------------- */

  function T(x, y, s, o) {
    o = o || {};
    return '<text x="' + x + '" y="' + y + '" text-anchor="' + (o.a || 'start') + '" font-size="' + (o.fs || 12) + '"' +
      (o.b ? ' font-weight="600"' : '') + ' fill="' + (o.c || 'var(--x-fg)') + '">' + esc(tr(s)) + '</text>';
  }
  function sectionHead(y, label) {
    return '<line x1="' + M + '" x2="' + (W - M) + '" y1="' + (y - 16) + '" y2="' + (y - 16) + '" stroke="var(--x-muted)" stroke-opacity="0.35"/>' +
      T(M, y, label, { b: true, fs: 12.5, c: 'var(--x-muted-text)' });
  }
  function prosCons(cards, y) {
    var G = COLORS.hw, R = COLORS.warn, o = '';
    var cw = (W - 2 * M - 16) / 2;
    for (var r = 0; r < cards.length; r += 2) {
      var pair = cards.slice(r, r + 2);
      var lays = pair.map(function (c) {
        return { t: wrap(tr(c.t), 14, cw - 50), p: wrap(tr(c.p), 12.5, cw - 54), c: wrap(tr(c.c), 12.5, cw - 54) };
      });
      var ch = Math.max.apply(null, lays.map(function (l) { return 30 + l.t.length * 18 + (l.p.length + l.c.length) * 17 + 18; }));
      pair.forEach(function (c, k) {
        var x = M + k * (cw + 16), l = lays[k], inner = '';
        inner += '<rect class="x-hit" x="' + x + '" y="' + y + '" width="' + cw + '" height="' + ch + '" rx="10" fill="var(--x-card)" stroke="var(--x-muted)" stroke-width="1.25"/>';
        var ty = y + 24;
        l.t.forEach(function (ln) { inner += T(x + 14, ty, ln, { b: true, fs: 14 }); ty += 18; });
        var ly = ty + 6;
        inner += '<circle cx="' + (x + 22) + '" cy="' + (ly - 4) + '" r="8" fill="' + G + '" fill-opacity="0.2"/>' + T(x + 22, ly, '+', { a: 'middle', b: true, fs: 13, c: G });
        l.p.forEach(function (ln) { inner += T(x + 38, ly, ln, { fs: 12.5 }); ly += 17; });
        ly += 2;
        inner += '<circle cx="' + (x + 22) + '" cy="' + (ly - 4) + '" r="8" fill="' + R + '" fill-opacity="0.2"/>' + T(x + 22, ly, '−', { a: 'middle', b: true, fs: 13, c: R });
        l.c.forEach(function (ln) { inner += T(x + 38, ly, ln, { fs: 12.5, c: 'var(--x-muted-text)' }); ly += 17; });
        if (c.go) {
          inner += T(x + cw - 14, y + 26, '›', { a: 'middle', b: true, fs: 17, c: 'var(--link)' });
          o += '<g class="x-sub" data-go="' + c.go + '" tabindex="0" role="button" aria-label="' + esc(c.t) + ': open deeper diagram">' + inner + '</g>';
        } else {
          o += inner;
        }
      });
      y += ch + 14;
    }
    return { o: o, y: y };
  }
  function renderIssue(d, id) {
    var is = d.issue, R = COLORS.warn, o = markers(id), y = 8;
    // issue card
    var sym = wrap(tr(is.symptom), 14.5, W - 2 * M - 40), desc = wrap(tr(is.desc || ''), 12, W - 2 * M - 40);
    var h = 34 + sym.length * 19 + desc.length * 16 + 10;
    o += '<rect x="' + M + '" y="' + y + '" width="' + (W - 2 * M) + '" height="' + h + '" rx="12" fill="' + R + '" fill-opacity="0.1" stroke="' + R + '" stroke-width="1.75"/>';
    o += T(M + 18, y + 22, '⚠ ISSUE', { b: true, fs: 11, c: R });
    var ty = y + 42;
    sym.forEach(function (ln) { o += T(M + 18, ty, ln, { b: true, fs: 14.5 }); ty += 19; });
    desc.forEach(function (ln) { o += T(M + 18, ty, ln, { fs: 12, c: 'var(--x-muted-text)' }); ty += 16; });
    y += h + 34;
    // why: cause chain left to right
    o += sectionHead(y, 'Why it happens');
    y += 14;
    var n = is.causes.length, gap = 30, cw = (W - 2 * M - gap * (n - 1)) / n;
    var lays = is.causes.map(function (c) { return boxLayout(c, cw); });
    var ch = Math.max.apply(null, lays.map(function (l) { return l.h; }));
    is.causes.forEach(function (c, i) {
      var x = M + i * (cw + gap);
      var it = { n: c.n, s: c.s, k: c.k || (i === n - 1 ? 'warn' : 'none'), go: c.go };
      var box = boxSvg(x, y, cw, ch, it, lays[i], c.go ? ' class="x-hit"' : '');
      if (c.go) {
        o += '<g class="x-sub" data-go="' + c.go + '" tabindex="0" role="button" aria-label="' + esc(c.n) + ': open deeper diagram">' + box +
          T(x + cw - 10, y + 18, '›', { a: 'middle', b: true, fs: 15, c: 'var(--link)' }) + '</g>';
      } else {
        o += box;
      }
      if (i < n - 1) o += arrow(id, x + cw + 2, y + ch / 2, x + cw + gap - 2, y + ch / 2, 'warn');
    });
    y += ch + 34;
    // optional visual
    if (is.visual) { var v = is.visual(y, id); o += v.o; y = v.y + 18; }
    // fixes
    o += sectionHead(y, 'Fixes · pros and cons');
    y += 14;
    var pc = prosCons(is.fixes, y);
    o += pc.o; y = pc.y;
    return '<svg viewBox="0 0 ' + W + ' ' + (y + 2) + '" role="img" aria-label="' + esc(d.title) + '">' + o + '</svg>';
  }

  /* TLB miss visual: reach chart + access patterns */
  function tlbVisual(y, id) {
    var G = COLORS.hw, R = COLORS.warn, B = COLORS.anon, o = '';
    o += sectionHead(y, 'TLB reach = entries × page size');
    var X0 = 210, X1 = 690, L0 = 16, L1 = 36;
    function px(v) { return X0 + (v - L0) / (L1 - L0) * (X1 - X0); }
    var top = y + 14;
    y = top;
    [{ name: 'L1 data TLB · 4 KB pages', v: 18, lab: '≈ 256 KB' },
     { name: 'L2 TLB · 4 KB pages', v: 23, lab: '≈ 8 MB' },
     { name: 'L2 TLB · 2 MB pages', v: 32, lab: '≈ 4 GB' }].forEach(function (b) {
      o += T(X0 - 10, y + 13, b.name, { a: 'end', fs: 11.5 });
      o += '<rect x="' + X0 + '" y="' + y + '" width="' + (px(b.v) - X0) + '" height="18" rx="4" fill="' + G + '" fill-opacity="0.22" stroke="' + G + '" stroke-width="1.25"/>';
      o += T(px(b.v) + 6, y + 13, b.lab, { fs: 11, b: true, c: G });
      y += 26;
    });
    var axisY = y + 6;
    o += '<line x1="' + X0 + '" x2="' + X1 + '" y1="' + axisY + '" y2="' + axisY + '" stroke="var(--x-muted)"/>';
    [[16, '64 KB'], [20, '1 MB'], [24, '16 MB'], [28, '256 MB'], [32, '4 GB'], [36, '64 GB']].forEach(function (tk) {
      o += '<line x1="' + px(tk[0]) + '" x2="' + px(tk[0]) + '" y1="' + axisY + '" y2="' + (axisY + 5) + '" stroke="var(--x-muted)"/>';
      o += T(px(tk[0]), axisY + 18, tk[1], { a: 'middle', fs: 10.5, c: 'var(--x-muted-text)' });
    });
    var marks = [
      { v: 16.6, n: '1', lab: '100 KB hot loop buffer', sub: 'fits everywhere: hits', c: G },
      { v: 30, n: '2', lab: '1 GB random-access table', sub: 'misses with 4 KB pages, fits with 2 MB', c: B },
      { v: 35.5, n: '3', lab: '48 GB in-memory database', sub: 'misses even with 2 MB pages', c: R }
    ];
    marks.forEach(function (m) {
      var x = px(m.v);
      o += '<line x1="' + x + '" x2="' + x + '" y1="' + (top - 4) + '" y2="' + axisY + '" stroke="' + m.c + '" stroke-width="1.5" stroke-dasharray="4 3"/>';
      o += '<circle cx="' + x + '" cy="' + (top - 12) + '" r="8" fill="' + m.c + '"/>' + T(x, top - 8, m.n, { a: 'middle', b: true, fs: 10.5, c: 'var(--x-card)' });
    });
    y = axisY + 36;
    marks.forEach(function (m, i) {
      var x = M + i * ((W - 2 * M) / 3);
      o += '<circle cx="' + (x + 8) + '" cy="' + (y - 4) + '" r="8" fill="' + m.c + '"/>' + T(x + 8, y, m.n, { a: 'middle', b: true, fs: 10.5, c: 'var(--x-card)' });
      o += T(x + 22, y, m.lab, { fs: 11.5, b: true, c: m.c });
      o += T(x + 22, y + 15, m.sub, { fs: 10.5, c: 'var(--x-muted-text)' });
    });
    y += 50;
    o += sectionHead(y, 'Same range, different patterns');
    y += 6;
    var pw = (W - 2 * M - 20) / 3;
    [{ t: 'Sequential scan', good: true, l1: '1 miss per page, then 511 hits', l2: '(8-byte loads on 4 KB pages)' },
     { t: 'Random access', good: false, l1: 'almost every load lands on', l2: 'another page: miss after miss' },
     { t: 'Scattered small objects', good: false, l1: '8 pages touched for 8 tiny', l2: 'objects: reach used up fast' }].forEach(function (p, i) {
      var x = M + i * (pw + 10), yy = y + 10, col = p.good ? G : R;
      o += '<rect x="' + x + '" y="' + yy + '" width="' + pw + '" height="164" rx="10" fill="var(--x-card)" stroke="' + col + '" stroke-width="1.5"/>';
      o += T(x + 14, yy + 24, p.t, { b: true, fs: 13 });
      var sx = x + 12, sy = yy + 38, sz = 22, sg = (pw - 24 - 8 * sz) / 7;
      for (var k = 0; k < 8; k++) {
        var bx = sx + k * (sz + sg);
        o += '<rect x="' + bx + '" y="' + sy + '" width="' + sz + '" height="' + sz + '" rx="3" fill="none" stroke="var(--x-muted)"/>';
        if (i === 0) {
          o += '<circle cx="' + (bx + 5) + '" cy="' + (sy + 11) + '" r="2.6" fill="' + R + '"/><circle cx="' + (bx + 11) + '" cy="' + (sy + 11) + '" r="2.2" fill="' + G + '"/><circle cx="' + (bx + 17) + '" cy="' + (sy + 11) + '" r="2.2" fill="' + G + '"/>';
        } else if (i === 1) {
          if (k % 2 === 0) o += '<circle cx="' + (bx + 11) + '" cy="' + (sy + 11) + '" r="2.8" fill="' + R + '"/>';
        } else {
          o += '<rect x="' + (bx + 3 + (k % 3) * 4) + '" y="' + (sy + 8) + '" width="6" height="6" rx="1" fill="' + B + '"/>';
        }
      }
      if (i === 0) {
        o += '<path d="M' + sx + ' ' + (sy + 32) + 'H' + (x + pw - 12) + '" stroke="' + G + '" stroke-width="1.5" fill="none" marker-end="url(#' + id + '-hw)"/>';
      } else if (i === 1) {
        [[6, 2], [2, 7], [7, 0], [0, 4]].forEach(function (h) {
          var a = sx + h[0] * (sz + sg) + 11, b2 = sx + h[1] * (sz + sg) + 11;
          o += '<path d="M' + a + ' ' + (sy + sz + 2) + 'Q' + ((a + b2) / 2) + ' ' + (sy + sz + 22) + ' ' + b2 + ' ' + (sy + sz + 4) + '" stroke="' + R + '" stroke-width="1.1" fill="none" marker-end="url(#' + id + '-warn)"/>';
        });
      } else {
        o += T(sx, sy + 38, 'each square = one 4 KB page', { fs: 10, c: 'var(--x-muted-text)' });
      }
      o += T(x + 14, yy + 104, p.l1, { fs: 11.5 });
      o += T(x + 14, yy + 120, p.l2, { fs: 11.5, c: 'var(--x-muted-text)' });
      var badge = tr(p.good ? '✓ TLB-friendly' : '✗ TLB-hostile');
      o += '<rect x="' + (x + 14) + '" y="' + (yy + 132) + '" width="' + (textW(badge, 11.5) + 20) + '" height="22" rx="11" fill="' + col + '" fill-opacity="0.18" stroke="' + col + '"/>';
      o += T(x + 24, yy + 147, badge, { fs: 11.5, b: true, c: col });
    });
    return { o: o, y: y + 180 };
  }

  function pillW(label) { return textW('⚠ ' + tr(label), 11) + 22; }
  function issuePill(key, label, x, y, anchor) {
    var txt = '⚠ ' + tr(label), w = pillW(label), x0 = anchor === 'end' ? x - w : x;
    return '<g class="x-node x-issue" data-key="' + key + '" tabindex="0" role="button" aria-pressed="false" aria-label="Issue: ' + esc(label) + '">' +
      '<title>' + esc(tr('Issue: ') + tr(label) + tr(' · causes, fixes, trade-offs')) + '</title>' +
      '<rect class="x-hit" x="' + x0 + '" y="' + y + '" width="' + w + '" height="22" rx="11" fill="var(--x-card)" stroke="' + COLORS.warn + '" stroke-width="1.5"/>' +
      '<rect x="' + x0 + '" y="' + y + '" width="' + w + '" height="22" rx="11" fill="' + COLORS.warn + '" fill-opacity="0.12"/>' +
      '<text x="' + (x0 + 11) + '" y="' + (y + 15) + '" font-size="11" font-weight="600" fill="' + COLORS.warn + '">' + esc(txt) + '</text></g>';
  }

  /* ---------------- overview ---------------- */

  function renderOverview(topicKey) {
    var t = TOPICS[topicKey];
    if (t.custom) return t.custom();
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
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="group" aria-label="' + esc(tr(t.title)) + '">' + markers(id);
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
      if (e.t) svg += '<text x="' + lx + '" y="' + ly + '" text-anchor="' + anchor + '" font-size="12" fill="' + (e.k ? COLORS[e.k] : 'var(--x-muted-text)') + '">' + esc(tr(e.t)) + '</text>';
    });
    t.nodes.forEach(function (nd) {
      svg += '<g class="x-node" data-key="' + nd.key + '" tabindex="0" role="button" aria-pressed="false" aria-label="' + esc(nd.n) + ': show details">' +
        '<title>' + esc(tr(t.details[nd.key].title) + tr(' · click for the picture')) + '</title>' +
        boxSvg(nd._x, nd._y, nd._w, nd._h, nd, nd._lay, ' class="x-hit"') + '</g>';
    });
    t.nodes.forEach(function (nd) {
      var rx = nd._x + nd._w - 8;
      (nd.issues || []).slice().reverse().forEach(function (is) {
        svg += issuePill(is.key, is.label, rx, nd._y - 11, 'end');
        rx -= pillW(is.label) + 8;
      });
    });
    return svg + '</svg>';
  }

  /* ---------------- detail ---------------- */

  function renderDetail(topicKey, key) {
    var d = TOPICS[topicKey].details[key];
    if (d.custom) return d.custom();
    if (d.issue) return renderIssue(d, 'xd-' + topicKey + '-' + key);
    var id = 'xd-' + topicKey + '-' + key;
    var full = W - 2 * M - 8, GAPX = 14, ROWGAP = 26;
    var y = 12, rowsOut = [];
    d.steps.forEach(function (st) {
      var items = st.alt ? st.alt : [st];
      var n = items.length, w = (full - GAPX * (n - 1)) / n;
      var lays = items.map(function (it) { return boxLayout(it, it.go ? w - 22 : w); });
      var h = Math.max.apply(null, lays.map(function (l) { return l.h; }));
      var boxes = items.map(function (it, i) {
        return { it: it, lay: lays[i], x: M + 8 + i * (w + GAPX), y: y, w: w, h: h };
      });
      rowsOut.push(boxes);
      y += h + ROWGAP;
    });
    var H = y - ROWGAP + 10;
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(tr(d.title)) + '">' + markers(id);
    for (var r = 1; r < rowsOut.length; r++) {
      var P = rowsOut[r - 1].filter(function (bx) { return !bx.it.end; }), N = rowsOut[r];
      if (!P.length) continue;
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
    rowsOut.forEach(function (boxes, ri) {
      boxes.forEach(function (b, bi) {
        if (b.it.go) {
          svg += '<g class="x-sub" data-go="' + b.it.go + '" tabindex="0" role="button" aria-label="' + esc(b.it.n) + ': open deeper diagram">' +
            '<title>' + esc(tr('Open: ') + tr(TOPICS_ALL_TITLE(b.it.go))) + '</title>' +
            boxSvg(b.x, b.y, b.w, b.h, b.it, b.lay, ' class="x-hit"') +
            '<text x="' + (b.x + b.w - 12) + '" y="' + (b.y + b.h / 2 + 6) + '" text-anchor="middle" font-size="17" font-weight="600" fill="var(--link)">›</text></g>';
        } else {
          svg += boxSvg(b.x, b.y, b.w, b.h, b.it, b.lay);
        }
        if (bi === 0 && rowsOut.length > 1) {
          svg += '<circle cx="' + (b.x + 2) + '" cy="' + (b.y + 2) + '" r="9.5" fill="var(--x-card)" stroke="var(--x-muted)" stroke-width="1"/>' +
            '<text x="' + (b.x + 2) + '" y="' + (b.y + 6) + '" text-anchor="middle" font-size="10.5" font-weight="600" fill="var(--x-muted-text)">' + (ri + 1) + '</text>';
        }
      });
    });
    return svg + '</svg>';
  }

  /* ---------------- wiring ---------------- */

  function init(root) {
    var tabs = root.querySelectorAll('[data-topic]');
    var over = root.querySelector('.x-overview');
    var det = root.querySelector('.x-detail');
    var current = null;

    function select(topicKey, key, scroll, trail) {
      trail = trail || [key];
      lastSel = { topic: topicKey, key: key, trail: trail };
      var T = TOPICS[topicKey], d = T.details[key];
      root.querySelectorAll('.x-overview .x-node').forEach(function (g) {
        var on = g.getAttribute('data-key') === trail[0];
        g.classList.toggle('active', on);
        g.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      var crumbs = '<nav class="x-crumbs" aria-label="' + tr('Detail level') + '"><span>' + esc(tr(T.title)) + '</span>';
      trail.forEach(function (k, i) {
        var t = tr(T.details[k].title);
        crumbs += ' <span aria-hidden="true">›</span> ' + (i < trail.length - 1
          ? '<button type="button" data-depth="' + i + '">' + esc(t) + '</button>'
          : '<strong aria-current="page">' + esc(t) + '</strong>');
      });
      crumbs += '</nav>';
      var tour = T.tour || [], ti = tour.indexOf(key);
      var tourBar = ti >= 0
        ? '<div class="x-tour"><button type="button" data-tour="' + (ti - 1) + '"' + (ti === 0 ? ' disabled' : '') + ' aria-label="' + tr('Previous step') + '">◀</button>' +
          '<span>' + tr('Tour') + ' ' + (ti + 1) + ' / ' + tour.length + '</span>' +
          '<button type="button" data-tour="' + (ti + 1) + '"' + (ti === tour.length - 1 ? ' disabled' : '') + ' aria-label="' + tr('Next step') + '">▶</button></div>'
        : '';
      det.innerHTML = '<div class="x-head">' + crumbs + tourBar + '</div>' +
        '<div class="x-scroll">' + renderDetail(topicKey, key) + '</div>' +
        '<p class="x-note">' + esc(tr(d.note)) + ' <a href="' + T.link + d.anchor + '">' + tr('Read the full note (Korean) →') + '</a></p>' +
        (det.dataset.hinted ? '' : '<p class="x-hint">' + tr('Boxes marked › open a deeper diagram.') + '</p>');
      det.querySelectorAll('.x-tour button').forEach(function (bt) {
        bt.addEventListener('click', function () {
          var nk = tour[+bt.getAttribute('data-tour')];
          if (nk) { var fwd = bt.textContent === '▶'; select(topicKey, nk, false, [nk]); var f = det.querySelector('.x-tour button[data-tour="' + (tour.indexOf(nk) + (fwd ? 1 : -1)) + '"]'); if (f && !f.disabled) f.focus(); }
        });
      });
      det.querySelectorAll('.x-crumbs button').forEach(function (bt) {
        bt.addEventListener('click', function () {
          var t2 = trail.slice(0, +bt.getAttribute('data-depth') + 1);
          select(topicKey, t2[t2.length - 1], false, t2);
        });
      });
      det.querySelectorAll('.x-sub').forEach(function (g) {
        var go = function () {
          var next = g.getAttribute('data-go');
          det.dataset.hinted = '1';
          select(topicKey, next, true, trail.concat(next));
        };
        g.addEventListener('click', go);
        g.addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); go(); }
        });
      });
      if (scroll && det.getBoundingClientRect().top > window.innerHeight - 120) {
        det.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }

    var legend = root.querySelector('.x-legend');
    var LEGENDS = {
      memory: [['anon', 'Anonymous memory'], ['file', 'File-backed'], ['hw', 'Hardware'], ['issue', 'Issue page'], ['go', 'Deeper diagram']],
      lock: [['hw', 'Hardware'], ['warn', 'Where it goes wrong'], ['issue', 'Issue page'], ['go', 'Deeper diagram']],
      counter: [['hw', 'Hardware'], ['warn', 'Where it goes wrong'], ['issue', 'Issue page'], ['go', 'Deeper diagram']]
    };
    function drawLegend(topicKey) {
      if (!legend) return;
      legend.innerHTML = LEGENDS[topicKey].map(function (it) {
        var sw = it[0] === 'issue' ? '<i class="sw sw-issue">⚠</i>' : it[0] === 'go' ? '<i class="sw sw-go">›</i>' : '<i class="sw" style="--sw:' + COLORS[it[0]] + '"></i>';
        return '<span>' + sw + esc(tr(it[1])) + '</span>';
      }).join('');
    }
    var tourBtn = root.querySelector('.x-tour-start');
    if (tourBtn) tourBtn.addEventListener('click', function () {
      var t = TOPICS[current].tour; select(current, t[0], true, [t[0]]);
    });

    var lastSel = null;
    var noteLink = root.querySelector('.x-notelink');
    function syncNoteLink(topicKey) {
      if (!noteLink) return;
      var T = TOPICS[topicKey];
      noteLink.setAttribute('href', T.link);
      noteLink.querySelector('.x-notelink-text').textContent = T.noteTitle;
      noteLink.setAttribute('title', tr('Long-form note (Korean)'));
    }
    function show(topicKey, restore) {
      current = topicKey;
      drawLegend(topicKey);
      syncNoteLink(topicKey);
      tabs.forEach(function (b) {
        var on = b.getAttribute('data-topic') === topicKey;
        b.setAttribute('aria-selected', on ? 'true' : 'false');
        b.tabIndex = on ? 0 : -1;
      });
      over.innerHTML = '<div class="x-scroll">' + renderOverview(topicKey) + '</div>';
      over.querySelectorAll('.x-node').forEach(function (g) {
        var go = function () { var k = g.getAttribute('data-key'); select(current, k, true, [k]); };
        g.addEventListener('click', go);
        g.addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); go(); }
        });
      });
      if (restore && restore.topic === topicKey) select(topicKey, restore.key, false, restore.trail);
      else select(topicKey, TOPICS[topicKey].first || TOPICS[topicKey].nodes[0].key, false);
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
    root._setLang = function () { delete det.dataset.hinted; show(current, lastSel); };
  }

  document.querySelectorAll('.explorer').forEach(init);
  window.KernelMap = {
    setLang: function (l) {
      LANG = l === 'ko' ? 'ko' : 'en';
      KO = window.KERNELMAP_KO || {};
      document.querySelectorAll('.explorer').forEach(function (r) { if (r._setLang) r._setLang(); });
    }
  };
})();
