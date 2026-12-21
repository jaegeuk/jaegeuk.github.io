/* F2FS tab: an interactive map of the on-disk layout,
   the index tree and the write / reclaim path. Content follows fs/f2fs on the g-dev-test branch
   (github.com/Sys-AI-Foundation/f2fs, Linux 7.4 + f2fs patches up to 2026-12-17). */
(function () {
  'use strict';

  var root = document.getElementById('f2fs');
  if (!root) return;

  var SRC = 'https://github.com/Sys-AI-Foundation/f2fs/blob/g-dev-test/';
  var lang = 'en';

  /* ---------------- language ---------------- */

  function L(v) { return v && typeof v === 'object' && !Array.isArray(v) ? (v[lang] || v.en) : v; }

  /* ---------------- content ---------------- */
  /* Each detail: t = title, b = paragraphs, f = key facts, src = files under the f2fs tree. */

  var D = {
    /* ---- layout view ---- */
    sb: {
      t: { en: 'Superblock', ko: '슈퍼블록 (Superblock)' },
      b: [
        { en: 'The fixed starting point. Two copies sit at the very start of the partition (byte offset 1024 of the first two blocks), so one torn write cannot make the filesystem unmountable.',
          ko: '모든 것의 출발점입니다. 파티션 맨 앞 두 블록(각 블록의 1024바이트 위치)에 사본이 두 개 있어서, 한쪽 쓰기가 깨져도 마운트할 수 있습니다.' },
        { en: 'It holds the geometry — block size, blocks per segment, segments per section, sections per zone, where every area starts — plus feature flags, the cold/hot file-extension lists, the device list for multi-device volumes, and a checksum (sb_checksum).',
          ko: '블록 크기, 세그먼트당 블록 수, 섹션당 세그먼트 수, 존당 섹션 수, 각 영역의 시작 주소 같은 기하 정보와 기능 플래그, 핫/콜드 확장자 목록, 멀티 디바이스 목록, 체크섬(sb_checksum)이 들어 있습니다.' },
        { en: 'It is rewritten only for rare events such as resize or feature changes; day-to-day state lives in the checkpoint.',
          ko: '리사이즈나 기능 변경처럼 드문 일에만 다시 쓰고, 평소 상태는 체크포인트에 기록합니다.' }
      ],
      f: [{ en: 'struct f2fs_super_block', ko: 'struct f2fs_super_block' }, { en: '17 feature bits (encrypt … packed_ssa)', ko: '기능 비트 17개 (encrypt … packed_ssa)' }],
      src: ['include/linux/f2fs_fs.h', 'fs/f2fs/super.c']
    },
    cp: {
      t: { en: 'Checkpoint (CP)', ko: '체크포인트 (CP)' },
      b: [
        { en: 'A checkpoint is a consistent snapshot of the whole filesystem. There are two CP packs and F2FS writes them alternately, so the previous one is always intact while the next is being written. On mount, the pack with the newer, valid version wins.',
          ko: '체크포인트는 파일시스템 전체의 일관된 스냅샷입니다. CP 팩이 두 개 있고 번갈아 기록하므로, 새 팩을 쓰는 동안에도 이전 팩은 항상 온전합니다. 마운트할 때는 버전이 더 새롭고 유효한 팩을 고릅니다.' },
        { en: 'A pack carries the checkpoint block (version, free counts, where each active log stopped, flags), the orphan-inode list, summaries of the active segments, and small NAT/SIT journals: recent changes to a few NAT or SIT entries ride along here instead of rewriting whole NAT/SIT blocks.',
          ko: '팩 안에는 체크포인트 블록(버전, 남은 공간, 각 활성 로그가 멈춘 위치, 플래그), 고아 inode 목록, 활성 세그먼트의 요약, 그리고 작은 NAT/SIT 저널이 들어갑니다. NAT/SIT 엔트리 몇 개만 바뀌었다면 NAT/SIT 블록 전체를 다시 쓰지 않고 이 저널에 같이 실어 보냅니다.' },
        { en: 'It also records which of the two copies of each SIT and NAT block is current (the version bitmaps), and optional nat_bits for fast mounting.',
          ko: 'SIT·NAT 블록마다 두 사본 중 어느 쪽이 최신인지(버전 비트맵), 그리고 빠른 마운트를 위한 nat_bits(선택)도 기록합니다.' }
      ],
      f: [{ en: '2 packs (F2FS_CP_PACKS)', ko: '팩 2개 (F2FS_CP_PACKS)' }, { en: 'flags: UMOUNT, COMPACT_SUM, ORPHAN_PRESENT, NAT_BITS, DISABLED …', ko: '플래그: UMOUNT, COMPACT_SUM, ORPHAN_PRESENT, NAT_BITS, DISABLED …' }],
      src: ['fs/f2fs/checkpoint.c']
    },
    sit: {
      t: { en: 'SIT — Segment Information Table', ko: 'SIT — 세그먼트 정보 테이블' },
      b: [
        { en: 'One entry per segment: how many of its blocks are still valid, a 64-byte bitmap saying which ones (512 bits, one per block), the log type that last wrote it, and a modification time.',
          ko: '세그먼트마다 엔트리 하나: 아직 유효한 블록 수, 어느 블록이 유효한지 표시하는 64바이트 비트맵(블록당 1비트, 512비트), 마지막으로 쓴 로그 종류, 수정 시각.' },
        { en: 'The allocator uses it to find free and dirty segments, and the cleaner uses the valid counts and ages to pick victims. Changes are kept in memory and written at checkpoint time, alternating between two copies of each SIT block.',
          ko: '할당기는 이걸 보고 빈 세그먼트와 더러운 세그먼트를 찾고, 클리너는 유효 블록 수와 나이를 보고 희생 세그먼트를 고릅니다. 변경은 메모리에 모아 두었다가 체크포인트 때 SIT 블록의 두 사본에 번갈아 기록합니다.' }
      ],
      f: [{ en: 'SIT_VBLOCK_MAP_SIZE = 64 bytes', ko: 'SIT_VBLOCK_MAP_SIZE = 64바이트' }, { en: 'vblocks[15:10] = log type, [9:0] = valid count', ko: 'vblocks[15:10] = 로그 종류, [9:0] = 유효 블록 수' }],
      src: ['fs/f2fs/segment.c', 'fs/f2fs/segment.h']
    },
    nat: {
      t: { en: 'NAT — Node Address Table', ko: 'NAT — 노드 주소 테이블' },
      b: [
        { en: 'The heart of F2FS. Every node block (inodes, direct and indirect nodes) has a node ID. Pointers between nodes store node IDs, not disk addresses; the NAT maps node ID → current block address.',
          ko: 'F2FS의 핵심입니다. 모든 노드 블록(inode, direct/indirect 노드)에는 노드 ID가 있습니다. 노드 사이의 포인터에는 디스크 주소가 아니라 노드 ID가 들어가고, NAT가 노드 ID → 현재 블록 주소를 알려 줍니다.' },
        { en: 'So when a node block is rewritten to a new place, only its NAT entry changes; its parent does not need to be rewritten. That stops the "wandering tree" problem of classic log-structured filesystems.',
          ko: '그래서 노드 블록이 새 위치에 다시 쓰여도 NAT 엔트리 하나만 바뀌고, 부모는 다시 쓸 필요가 없습니다. 전통적인 로그 구조 파일시스템의 "wandering tree" 문제가 여기서 끊깁니다.' },
        { en: 'NAT entries are cached in memory, along with a list of free node IDs. Like SIT, each NAT block has two copies, and small updates go to the NAT journal in the checkpoint.',
          ko: 'NAT 엔트리는 메모리에 캐시되고, 비어 있는 노드 ID 목록도 함께 관리합니다. SIT처럼 NAT 블록도 사본이 두 개이고, 작은 변경은 체크포인트의 NAT 저널로 갑니다.' }
      ],
      f: [{ en: 'entry = { version, ino, block_addr }', ko: '엔트리 = { version, ino, block_addr }' }],
      src: ['fs/f2fs/node.c', 'fs/f2fs/node.h']
    },
    ssa: {
      t: { en: 'SSA — Segment Summary Area', ko: 'SSA — 세그먼트 요약 영역' },
      b: [
        { en: 'One summary per segment, with one entry per block saying who owns it: the parent node ID, the offset inside that node, and a version.',
          ko: '세그먼트마다 요약이 하나 있고, 블록마다 "누가 이 블록의 주인인지"를 적습니다: 부모 노드 ID, 그 노드 안에서의 위치, 버전.' },
        { en: 'The cleaner needs this: to move a valid block it must find and update the pointer that refers to it. Without SSA it would have to search the whole tree.',
          ko: '클리너에게 꼭 필요합니다. 유효한 블록을 옮기려면 그 블록을 가리키는 포인터를 찾아 고쳐야 하는데, SSA가 없으면 트리 전체를 뒤져야 합니다.' },
        { en: 'With the packed_ssa feature, filesystems with blocks larger than 4 KB pack several 4 KB summaries into one block instead of wasting a large block per segment.',
          ko: 'packed_ssa 기능을 켜면, 블록이 4 KB보다 큰 파일시스템에서 세그먼트마다 큰 블록을 하나씩 쓰지 않고 4 KB 요약 여러 개를 한 블록에 묶어 저장합니다.' }
      ],
      f: [{ en: '7-byte entry: nid, ofs_in_node, version', ko: '7바이트 엔트리: nid, ofs_in_node, version' }],
      src: ['fs/f2fs/segment.c', 'fs/f2fs/gc.c']
    },
    main: {
      t: { en: 'Main area', ko: '메인 영역 (Main area)' },
      b: [
        { en: 'Everything else: all node blocks and data blocks. It is written as logs — each active log appends into its own current segment — so most writes reach the device sequentially, which flash translation layers handle best.',
          ko: '나머지 전부, 즉 모든 노드 블록과 데이터 블록이 여기 있습니다. 로그 방식으로 쓰기 때문에(활성 로그마다 자기 현재 세그먼트에 이어 씀) 대부분의 쓰기가 순차적으로 장치에 도달하고, 플래시 FTL이 가장 잘 처리하는 패턴이 됩니다.' },
        { en: 'The areas before it are metadata at fixed locations. Only when free space runs short does F2FS write into holes of old segments (SSR) or overwrite in place (IPU); mode=lfs forbids that.',
          ko: '앞쪽 영역들은 고정 위치 메타데이터입니다. 빈 공간이 부족할 때만 오래된 세그먼트의 빈 칸에 쓰거나(SSR) 제자리에 덮어씁니다(IPU). mode=lfs는 이를 금지합니다.' }
      ],
      src: ['fs/f2fs/segment.c']
    },
    geom: {
      t: { en: 'Block → segment → section → zone', ko: '블록 → 세그먼트 → 섹션 → 존' },
      b: [
        { en: 'Block: the I/O unit, from 4 KB up to the kernel page size. On g-dev-test a block may also be smaller than a page (subpage blocks), e.g. 4 KB blocks on a 16 KB-page kernel; /sys/fs/f2fs/features/subpage_block says whether the running kernel can mount that.',
          ko: '블록: I/O 단위로, 4 KB부터 커널 페이지 크기까지입니다. g-dev-test에서는 블록이 페이지보다 작을 수도 있습니다(subpage block). 예: 16 KB 페이지 커널에서 4 KB 블록. 실행 중인 커널이 이를 마운트할 수 있는지는 /sys/fs/f2fs/features/subpage_block으로 알 수 있습니다.' },
        { en: 'Segment: 512 blocks (2 MB with 4 KB blocks, 8 MB with 16 KB blocks). The unit SIT and SSA track, and the unit a log fills before moving on.',
          ko: '세그먼트: 블록 512개(4 KB 블록이면 2 MB, 16 KB 블록이면 8 MB). SIT와 SSA가 추적하는 단위이고, 로그가 하나를 다 채우면 다음으로 넘어갑니다.' },
        { en: 'Section: N segments (mkfs -s). The unit of garbage collection — a whole section is cleaned and freed together. On zoned devices a section matches a device zone.',
          ko: '섹션: 세그먼트 N개(mkfs -s). 가비지 컬렉션 단위로, 섹션 전체를 한 번에 정리하고 비웁니다. 존 장치에서는 섹션이 장치의 존과 같은 크기입니다.' },
        { en: 'Zone: N sections (mkfs -z). F2FS tries to keep the active logs in different zones so hot and cold data do not mix inside one FTL region.',
          ko: '존: 섹션 N개(mkfs -z). F2FS는 활성 로그들을 서로 다른 존에 두어, 한 FTL 영역 안에서 핫/콜드 데이터가 섞이지 않게 합니다.' }
      ],
      f: [{ en: 'Block addresses are 32 bits: up to 16 TB (4 KB blocks) or 64 TB (16 KB)', ko: '블록 주소 32비트: 최대 16 TB (4 KB 블록) / 64 TB (16 KB)' }],
      src: ['include/linux/f2fs_fs.h', 'fs/f2fs/segment.h']
    },
    logs: {
      t: { en: 'Six active logs (multi-head logging)', ko: '활성 로그 여섯 개 (multi-head logging)' },
      b: [
        { en: 'Instead of one log, F2FS keeps six: hot, warm and cold for node blocks and for data blocks. Blocks with similar lifetimes land in the same segment, so segments tend to become either fully valid or fully invalid — cheap to clean.',
          ko: '로그를 하나만 두지 않고 노드/데이터 각각 핫·웜·콜드로 여섯 개를 둡니다. 수명이 비슷한 블록이 같은 세그먼트에 모이므로, 세그먼트가 "전부 유효" 아니면 "전부 무효"가 되기 쉬워서 정리 비용이 싸집니다.' },
        { en: 'Node: hot = direct nodes of directories, warm = direct nodes of regular files, cold = indirect nodes.',
          ko: '노드: 핫 = 디렉터리의 direct 노드, 웜 = 일반 파일의 direct 노드, 콜드 = indirect 노드.' },
        { en: 'Data (as the 7.4 code decides it): cold = blocks moved by GC, files marked cold (cold extension list) and compressed data; hot = files with few dirty blocks (≤ 16 by default — the per-inode counter now counts blocks, not pages — which covers most directory blocks), hot-extension files, atomic-write COW data and in-place-update candidates; otherwise the age extent cache or the write-lifetime hint decides, defaulting to warm.',
          ko: '데이터(7.4 코드 기준): 콜드 = GC가 옮기는 블록, 콜드로 표시된 파일(콜드 확장자 목록), 압축 데이터. 핫 = 더티 블록이 적은 파일(기본 16개 이하 — inode별 카운터는 이제 페이지가 아니라 블록을 셈 — 디렉터리 블록 대부분이 여기 해당), 핫 확장자 파일, atomic write의 COW 데이터, 제자리 갱신 대상. 그 밖에는 age extent cache나 write-lifetime 힌트가 정하고, 기본값은 웜입니다.' },
        { en: 'Two more logs live only in memory: one for pinned files (consecutive addresses) and one for ATGC, which recycles space across all data temperatures. active_logs=2 or 4 folds the six into fewer.',
          ko: '메모리에만 있는 로그가 두 개 더 있습니다: 연속 주소가 필요한 pinned 파일용, 그리고 모든 온도의 데이터 영역에서 공간을 재활용하는 ATGC용. active_logs=2 또는 4로 여섯 개를 줄일 수도 있습니다.' }
      ],
      f: [{ en: 'enum log_type: CURSEG_HOT_DATA … CURSEG_COLD_NODE, + COLD_DATA_PINNED, ALL_DATA_ATGC', ko: 'enum log_type: CURSEG_HOT_DATA … CURSEG_COLD_NODE, + COLD_DATA_PINNED, ALL_DATA_ATGC' }],
      src: ['fs/f2fs/f2fs.h', 'fs/f2fs/segment.c']
    },

    /* ---- index view ---- */
    inode: {
      t: { en: 'Inode — one node block', ko: 'Inode — 노드 블록 하나' },
      b: [
        { en: 'An inode is a whole node block. After the usual attributes it holds data block addresses directly, then five node IDs: two direct, two indirect and one double-indirect.',
          ko: 'inode는 노드 블록 하나를 통째로 씁니다. 일반 속성 뒤에 데이터 블록 주소를 직접 담고, 그 뒤에 노드 ID 다섯 개(direct 2, indirect 2, double-indirect 1)가 옵니다.' },
        { en: 'Every node block ends with a footer: its own node ID, owner inode number, cold/fsync/dentry marks, the checkpoint version and the address of the next node block in the log — the chain roll-forward recovery follows.',
          ko: '모든 노드 블록 끝에는 footer가 있습니다: 자기 노드 ID, 주인 inode 번호, cold/fsync/dentry 표시, 체크포인트 버전, 그리고 로그상 다음 노드 블록의 주소. roll-forward 복구가 따라가는 사슬이 이것입니다.' },
        { en: 'With 4 KB blocks the maximum file size is about 3.94 TB: (923 + 2·1018 + 2·1018² + 1018³) blocks.',
          ko: '4 KB 블록 기준 최대 파일 크기는 약 3.94 TB입니다: (923 + 2·1018 + 2·1018² + 1018³) 블록.' }
      ],
      f: [{ en: '923 addresses (4 KB, no inline xattr)', ko: '주소 923개 (4 KB, inline xattr 없을 때)' }, { en: 'DEF_NIDS_PER_INODE = 5', ko: 'DEF_NIDS_PER_INODE = 5' }],
      src: ['include/linux/f2fs_fs.h', 'fs/f2fs/inode.c']
    },
    inline: {
      t: { en: 'Inline data, dentries and xattrs', ko: 'inline 데이터 · dentry · xattr' },
      b: [
        { en: 'Small things live inside the inode itself instead of in separate blocks: file data up to about 3.4 KB (inline_data), small directories (inline_dentry) and extended attributes (inline_xattr, 50 address slots by default; flexible_inline_xattr lets the size vary).',
          ko: '작은 것은 별도 블록 없이 inode 안에 넣습니다: 약 3.4 KB 이하의 파일 데이터(inline_data), 작은 디렉터리(inline_dentry), 확장 속성(inline_xattr, 기본 주소 칸 50개 분량; flexible_inline_xattr이면 크기 조절 가능).' },
        { en: 'One block write then updates both metadata and content. When the file grows, F2FS converts it to normal blocks. extra_attr adds a variable-size area for fields like project ID, checksum, creation time and compression options.',
          ko: '그러면 블록 한 번 쓰기로 메타데이터와 내용이 함께 갱신됩니다. 파일이 커지면 일반 블록으로 변환합니다. extra_attr은 프로젝트 ID, 체크섬, 생성 시각, 압축 옵션 같은 필드를 위한 가변 영역을 추가합니다.' }
      ],
      src: ['fs/f2fs/inline.c', 'fs/f2fs/xattr.c']
    },
    addrs: {
      t: { en: 'Direct addresses in the inode', ko: 'inode 안의 직접 주소' },
      b: [
        { en: 'The first data blocks are reached straight from the inode by block address — no NAT lookup. Inline xattrs and extra attributes take room from this array, so the count varies per inode.',
          ko: '처음 데이터 블록들은 inode에서 블록 주소로 바로 찾아갑니다(NAT 조회 없음). inline xattr과 extra 속성이 이 배열의 공간을 쓰므로 개수는 inode마다 다릅니다.' },
        { en: 'Special values: NULL_ADDR (hole), NEW_ADDR (reserved but not yet written), COMPRESS_ADDR (first slot of a compressed cluster).',
          ko: '특수 값: NULL_ADDR(구멍), NEW_ADDR(예약했지만 아직 안 씀), COMPRESS_ADDR(압축 클러스터의 첫 칸).' }
      ],
      src: ['include/linux/f2fs_fs.h', 'fs/f2fs/data.c']
    },
    direct: {
      t: { en: 'Direct node', ko: 'Direct 노드' },
      b: [
        { en: 'A node block full of data block addresses — 1018 with 4 KB blocks. The inode points to it by node ID; the NAT says where it is.',
          ko: '데이터 블록 주소로 가득 찬 노드 블록입니다(4 KB 블록 기준 1018개). inode는 노드 ID로 가리키고, 위치는 NAT가 알려 줍니다.' },
        { en: 'Rewriting a data block means rewriting this direct node (its address changed) and updating one NAT entry. The inode and indirect nodes above it stay untouched.',
          ko: '데이터 블록을 다시 쓰면 이 direct 노드(주소가 바뀌었으니)를 다시 쓰고 NAT 엔트리 하나를 고칩니다. 위쪽의 inode와 indirect 노드는 건드리지 않습니다.' }
      ],
      src: ['fs/f2fs/node.c']
    },
    indirect: {
      t: { en: 'Indirect and double-indirect nodes', ko: 'Indirect · double-indirect 노드' },
      b: [
        { en: 'An indirect node holds 1018 node IDs of direct nodes; a double-indirect node holds 1018 node IDs of indirect nodes. They go to the cold node log because they change rarely.',
          ko: 'indirect 노드에는 direct 노드의 노드 ID 1018개가, double-indirect 노드에는 indirect 노드의 노드 ID 1018개가 들어 있습니다. 거의 바뀌지 않으므로 콜드 노드 로그로 갑니다.' },
        { en: 'Because they store IDs, not addresses, moving a child never forces them to be rewritten.',
          ko: '주소가 아니라 ID를 저장하기 때문에, 자식이 이동해도 이들을 다시 쓸 필요가 없습니다.' }
      ],
      src: ['fs/f2fs/node.c']
    },
    datablk: {
      t: { en: 'Data blocks', ko: '데이터 블록' },
      b: [
        { en: 'File contents and directory entry blocks in the main area, written out-of-place to whichever data log their temperature selects.',
          ko: '메인 영역에 있는 파일 내용과 디렉터리 엔트리 블록입니다. 온도에 따라 고른 데이터 로그로, 제자리가 아닌 새 위치에 기록됩니다.' },
        { en: 'Lookups are sped up by the read extent cache (EX_READ: logical → physical ranges in an rb-tree per inode); the age extent cache (EX_BLOCK_AGE) remembers how often ranges are rewritten to choose a temperature.',
          ko: '조회는 read extent cache(EX_READ: inode마다 rb-tree로 논리 → 물리 범위)로 빨라지고, age extent cache(EX_BLOCK_AGE)는 범위별 재기록 빈도를 기억해 온도를 정하는 데 씁니다.' }
      ],
      src: ['fs/f2fs/data.c', 'fs/f2fs/extent_cache.c']
    },
    wander: {
      t: { en: 'The wandering-tree problem — and the fix', ko: 'Wandering tree 문제와 해결' },
      b: [
        { en: 'In a classic log-structured filesystem, rewriting one data block moves it, so its pointer block must be rewritten, which moves that block, so its parent must be rewritten … all the way up to the inode, the inode map and the checkpoint.',
          ko: '전통적인 로그 구조 파일시스템에서는 데이터 블록 하나를 다시 쓰면 위치가 바뀌니 포인터 블록을 다시 써야 하고, 그러면 그 블록도 이동하니 부모를 다시 써야 하고… inode, inode map, 체크포인트까지 위로 연쇄됩니다.' },
        { en: 'F2FS cuts the chain after one level: parents point to children by node ID, and only the NAT knows the address. A data update costs the data block, its direct node, and one in-memory NAT entry.',
          ko: 'F2FS는 이 사슬을 한 단계에서 끊습니다. 부모는 자식을 노드 ID로 가리키고 주소는 NAT만 압니다. 데이터 갱신 비용은 데이터 블록, 그 direct 노드, 그리고 메모리의 NAT 엔트리 하나입니다.' }
      ],
      src: ['fs/f2fs/node.c']
    },
    dir: {
      t: { en: 'Directories: multi-level hash table', ko: '디렉터리: 다단계 해시 테이블' },
      b: [
        { en: 'A directory is a hash table with levels. Level n has more buckets than the level before, and each bucket is a few dentry blocks. A lookup hashes the name and checks one bucket per level, so the cost grows with log(number of files).',
          ko: '디렉터리는 여러 단계로 된 해시 테이블입니다. 단계가 깊을수록 버킷이 많아지고, 각 버킷은 dentry 블록 몇 개로 이루어집니다. 이름을 해시해서 단계마다 버킷 하나만 확인하므로 비용은 log(파일 수)에 비례합니다.' },
        { en: 'A dentry block has a bitmap, 214 slots of 11-byte entries (hash, ino, name length, type) and 8-byte name slots. Small directories stay inline in the inode. Casefolded directories can be looked up exactly or case-insensitively (lookup_mode).',
          ko: 'dentry 블록에는 비트맵, 11바이트 엔트리(해시, ino, 이름 길이, 타입) 214칸, 8바이트 이름 칸이 있습니다. 작은 디렉터리는 inode 안에 inline으로 둡니다. casefold 디렉터리는 정확히 또는 대소문자 무시로 찾을 수 있습니다(lookup_mode).' }
      ],
      f: [{ en: 'MAX_DIR_HASH_DEPTH = 63', ko: 'MAX_DIR_HASH_DEPTH = 63' }],
      src: ['fs/f2fs/dir.c', 'fs/f2fs/hash.c', 'fs/f2fs/namei.c']
    },
    natlk: null, /* filled below: same as nat */

    /* ---- write & reclaim view ---- */
    write: {
      t: { en: 'write(): into memory first', ko: 'write(): 먼저 메모리로' },
      b: [
        { en: 'File data goes into the page cache as dirty folios; nothing reaches the disk yet. Block addresses are reserved (NEW_ADDR) so space is accounted for.',
          ko: '파일 데이터는 page cache에 dirty folio로 들어가고, 아직 디스크에는 아무것도 가지 않습니다. 블록 주소를 예약(NEW_ADDR)해서 공간은 미리 계산해 둡니다.' },
        { en: 'Large folios: the read and write paths (buffered writes, writeback, mmap faults, truncate, GC, atomic files) now handle folios bigger than a page, with dirty state tracked per block. Immutable files use them today; writable files are still held at order 0 as a transitional step while the write path is audited. A file uses either large folios or compression, never both at once.',
          ko: 'Large folio: 읽기·쓰기 경로(buffered write, writeback, mmap fault, truncate, GC, atomic 파일)가 이제 페이지보다 큰 folio를 다루고, dirty 상태는 블록 단위로 추적합니다. 지금은 immutable 파일이 쓰고, 쓰기 가능한 파일은 write 경로를 검토하는 동안 과도기로 order 0에 머물러 있습니다. 한 파일은 large folio와 압축 중 하나만 씁니다.' },
        { en: 'Writes with IOCB_NOWAIT no longer block on timestamp updates or suid/sgid removal; they return -EAGAIN instead. A hardware-poisoned dirty folio is now dropped from the page cache instead of being written back.',
          ko: 'IOCB_NOWAIT 쓰기는 이제 타임스탬프 갱신이나 suid/sgid 제거에서 막히지 않고 -EAGAIN을 돌려줍니다. 하드웨어 오류(poison)가 난 dirty folio는 다시 쓰지 않고 page cache에서 버립니다.' }
      ],
      src: ['fs/f2fs/file.c', 'fs/f2fs/data.c']
    },
    cache: {
      t: { en: 'F2FS block cache (node · meta · compressed)', ko: 'F2FS 블록 캐시 (노드 · 메타 · 압축)' },
      b: [
        { en: 'New in the 7.4 code: node blocks, metadata blocks (CP, SIT, NAT, SSA) and compressed blocks are no longer kept in the page cache of hidden meta/node inodes. F2FS has its own block cache: a radix tree (keyed by node ID for nodes, block address for meta and compressed data) plus an LRU list and a shrinker.',
          ko: '7.4 코드의 새 구조입니다. 노드 블록, 메타 블록(CP, SIT, NAT, SSA), 압축 블록을 더 이상 숨겨진 meta/node inode의 page cache에 두지 않습니다. F2FS 전용 블록 캐시를 씁니다: radix tree(노드는 노드 ID, 메타·압축 데이터는 블록 주소가 키)와 LRU 목록, shrinker.' },
        { en: 'Entries carry their own refcount, dirty and writeback state, and writeback of node/meta blocks is driven from this cache. Its memory is allocated as reclaimable. Compressed-cache entries record their owner inode themselves, so folio.private no longer carries it.',
          ko: '엔트리마다 참조 카운트와 dirty·writeback 상태를 따로 가지고, 노드/메타 블록의 writeback도 이 캐시에서 진행됩니다. 메모리는 회수 가능(reclaimable)으로 할당합니다. 압축 캐시 엔트리는 주인 inode를 직접 기록하므로 folio.private에 더 이상 넣지 않습니다.' }
      ],
      f: [{ en: 'F2FS_META_CACHE, F2FS_NODE_CACHE, F2FS_COMPRESS_CACHE', ko: 'F2FS_META_CACHE, F2FS_NODE_CACHE, F2FS_COMPRESS_CACHE' }],
      src: ['fs/f2fs/cache.c', 'fs/f2fs/cache.h']
    },
    temp: {
      t: { en: 'Writeback picks a log', ko: 'Writeback이 로그를 고른다' },
      b: [
        { en: 'When dirty blocks are written back (flusher threads, fsync, checkpoint, GC), each block is assigned to one of the logs by type and temperature — see "Six active logs" in the layout view.',
          ko: 'dirty 블록이 기록될 때(flusher 스레드, fsync, 체크포인트, GC) 블록마다 종류와 온도에 따라 로그를 하나 정합니다. 레이아웃 그림의 "활성 로그 여섯 개"를 보세요.' },
        { en: 'Hints that feed the choice: extension lists, file hot/cold flags, the age extent cache, the write-lifetime hint (i_write_hint), atomic-write state, and pinned files. A per-file I/O priority hint (F2FS_IOC_IO_PRIO) can mark a file\'s data writes REQ_PRIO.',
          ko: '선택에 쓰이는 힌트: 확장자 목록, 파일의 hot/cold 플래그, age extent cache, write-lifetime 힌트(i_write_hint), atomic write 상태, pinned 파일. 파일별 I/O 우선순위 힌트(F2FS_IOC_IO_PRIO)로 그 파일의 데이터 쓰기를 REQ_PRIO로 표시할 수도 있습니다.' }
      ],
      src: ['fs/f2fs/segment.c', 'fs/f2fs/data.c']
    },
    append: {
      t: { en: 'Normal logging: append', ko: '일반 로깅: 이어 쓰기' },
      b: [
        { en: 'The block goes to the next free slot of that log\'s current segment. When the segment is full, the log moves to a free segment (preferably in a different zone from other logs). Writes to the device are merged into large sequential bios.',
          ko: '블록은 그 로그의 현재 세그먼트에서 다음 빈 칸으로 갑니다. 세그먼트가 차면 빈 세그먼트로 옮겨 가고(가능하면 다른 로그와 다른 존으로), 장치로 가는 쓰기는 큰 순차 bio로 묶입니다.' },
        { en: 'The old copy of the block, if any, is marked invalid in the SIT. Nothing is overwritten.',
          ko: '이전 사본이 있었다면 SIT에서 무효로 표시만 합니다. 아무것도 덮어쓰지 않습니다.' }
      ],
      src: ['fs/f2fs/segment.c']
    },
    ssr: {
      t: { en: 'Low on space: SSR and IPU', ko: '공간이 부족할 때: SSR과 IPU' },
      b: [
        { en: 'Adaptive logging. When free segments run low, instead of cleaning first, F2FS can write new blocks into the invalid holes of dirty segments (Slack Space Recycling, also called threaded logging). Writes become more random but no cleaning stall is needed. AT_SSR is the age-threshold variant used with ATGC.',
          ko: '적응형 로깅입니다. 빈 세그먼트가 부족해지면 먼저 정리하는 대신, 더러운 세그먼트의 무효 칸에 새 블록을 씁니다(Slack Space Recycling, threaded logging이라고도 함). 쓰기가 덜 순차적이 되지만 정리로 인한 멈춤이 없습니다. AT_SSR은 ATGC와 함께 쓰는 나이 기준 버전입니다.' },
        { en: 'In-place update (IPU) overwrites a data block where it is, under conditions set by the sysfs ipu_policy (for example high utilization or fsync-heavy small updates). mode=lfs turns both off for strictly sequential writes, as required on zoned devices.',
          ko: '제자리 갱신(IPU)은 sysfs ipu_policy 조건(예: 사용률이 높거나 fsync가 잦은 작은 갱신)일 때 데이터 블록을 그 자리에 덮어씁니다. mode=lfs는 둘 다 꺼서 완전히 순차적으로 씁니다. 존 장치에서는 필수입니다.' }
      ],
      src: ['fs/f2fs/segment.c', 'fs/f2fs/data.c']
    },
    meta: {
      t: { en: 'Bookkeeping in memory', ko: '메모리에서 장부 정리' },
      b: [
        { en: 'For each written block: the new location becomes valid and the old one invalid in the SIT; the SSA summary of the new segment records the owner; for node blocks the NAT entry gets the new address.',
          ko: '블록을 쓸 때마다: SIT에서 새 위치는 유효, 이전 위치는 무효로 바뀌고, 새 세그먼트의 SSA 요약에 주인을 기록하고, 노드 블록이면 NAT 엔트리에 새 주소를 적습니다.' },
        { en: 'All of this stays in memory (dirty SIT entries, dirty NAT entries, the current segments\' summaries) until the next checkpoint makes it durable.',
          ko: '이 모든 것은 다음 체크포인트가 영구화할 때까지 메모리(dirty SIT 엔트리, dirty NAT 엔트리, 현재 세그먼트 요약)에 머뭅니다.' }
      ],
      src: ['fs/f2fs/segment.c', 'fs/f2fs/node.c']
    },
    cpw: {
      t: { en: 'Checkpoint', ko: '체크포인트' },
      b: [
        { en: 'Writing a checkpoint: block new operations briefly, flush dirty node and meta blocks, write dirty NAT and SIT entries (or put them in the journals), then write the CP pack to the other slot with a cache flush. After that the on-disk state is consistent.',
          ko: '체크포인트 쓰기: 잠깐 새 작업을 막고, dirty 노드·메타 블록을 내보내고, dirty NAT·SIT 엔트리를 쓰고(또는 저널에 넣고), 반대쪽 슬롯에 CP 팩을 캐시 플러시와 함께 씁니다. 그러면 디스크 상태가 일관됩니다.' },
        { en: 'Triggers include sync/syncfs, unmount, a periodic timer, GC and space pressure, and fsync cases that cannot use roll-forward. Segments emptied by GC become "prefree" and are reusable only after the next checkpoint, so a crash never loses blocks the last checkpoint still references. checkpoint_merge runs checkpoints in one kernel thread; checkpoint=disable suspends them entirely.',
          ko: '계기는 sync/syncfs, 언마운트, 주기 타이머, GC와 공간 압박, roll-forward를 못 쓰는 fsync 등입니다. GC가 비운 세그먼트는 "prefree" 상태가 되어 다음 체크포인트 뒤에야 재사용되므로, 충돌이 나도 마지막 체크포인트가 가리키는 블록은 잃지 않습니다. checkpoint_merge는 체크포인트를 커널 스레드 하나로 모으고, checkpoint=disable은 아예 멈춥니다.' },
        { en: 'Foreground GC that finds no victim because free sections are held by uncheckpointed metadata now writes a checkpoint to release them. debugfs (/sys/kernel/debug/f2fs/status) shows the longest time spent in each checkpoint step: locking, block ops, flushing data/node/meta, NAT/SIT, syncing metadata, waiting, device flush.',
          ko: '체크포인트 안 된 메타데이터가 빈 섹션을 잡고 있어서 포그라운드 GC가 희생 섹션을 못 찾으면, 이제 체크포인트를 써서 풀어 줍니다. debugfs(/sys/kernel/debug/f2fs/status)는 체크포인트 단계별 최장 시간을 보여 줍니다: 락, block ops, 데이터/노드/메타 플러시, NAT/SIT, 메타데이터 sync, 대기, 장치 flush.' }
      ],
      src: ['fs/f2fs/checkpoint.c', 'fs/f2fs/debug.c']
    },
    fsync: {
      t: { en: 'fsync and roll-forward recovery', ko: 'fsync와 roll-forward 복구' },
      b: [
        { en: 'fsync does not need a full checkpoint. It writes the file\'s data and its direct node blocks with an fsync mark (plus a dentry mark when the name must be recovered). After a crash, mount reads forward from the last checkpoint along the node-footer chain, finds those marked nodes and replays them.',
          ko: 'fsync에는 전체 체크포인트가 필요 없습니다. 파일의 데이터와 direct 노드 블록을 fsync 표시와 함께 씁니다(이름도 복구해야 하면 dentry 표시도). 충돌 후 마운트할 때 마지막 체크포인트부터 노드 footer 사슬을 따라 앞으로 읽으며 표시된 노드를 찾아 재적용합니다.' },
        { en: 'F2FS falls back to a checkpoint when roll-forward is not safe: non-regular files, compressed files, hard links, an unknown parent, no space for roll-forward, active_logs other than 6, fastboot, a warm node log that online resize moved mid-segment (the recovery chain would break), and a few more (need_do_checkpoint()). fsync_mode=strict makes fsync heavier, like ext4/xfs.',
          ko: 'roll-forward가 안전하지 않으면 체크포인트로 대신합니다: 일반 파일이 아닐 때, 압축 파일, 하드 링크, 부모를 모를 때, roll-forward 공간이 없을 때, active_logs가 6이 아닐 때, fastboot, 온라인 리사이즈가 warm 노드 로그를 세그먼트 중간에서 옮겼을 때(복구 사슬이 끊기므로) 등(need_do_checkpoint()). fsync_mode=strict는 ext4/xfs처럼 더 무겁게 동작합니다.' }
      ],
      src: ['fs/f2fs/file.c', 'fs/f2fs/recovery.c']
    },
    gc: {
      t: { en: 'Cleaning (garbage collection)', ko: '정리 (가비지 컬렉션)' },
      b: [
        { en: 'Out-of-place writes leave invalid blocks behind. The cleaner picks a victim section, reads its valid blocks, finds each owner through the SSA, and rewrites them (data to the cold log, or the ATGC log when atgc is on); the section then becomes free after the next checkpoint.',
          ko: '제자리가 아닌 쓰기는 무효 블록을 남깁니다. 클리너는 희생 섹션을 고르고, 유효 블록을 읽어 SSA로 주인을 찾고, 다시 씁니다(데이터는 콜드 로그로, atgc를 켜면 ATGC 로그로). 그 섹션은 다음 체크포인트 뒤에 비게 됩니다.' },
        { en: 'Foreground GC runs when an allocation finds too few free sections and uses greedy selection (fewest valid blocks). Background GC runs from a kernel thread when the device is idle and uses cost-benefit (valid blocks and age) or, with atgc, age-threshold selection. gc_merge lets the background thread do foreground requests. sysfs gc_urgent (low / mid / high) forces aggressive GC; ioctls can request GC of a range.',
          ko: '포그라운드 GC는 할당할 때 빈 섹션이 너무 적으면 실행되고, 탐욕(greedy, 유효 블록이 가장 적은 것) 방식을 씁니다. 백그라운드 GC는 장치가 한가할 때 커널 스레드에서 돌고 cost-benefit(유효 블록 수와 나이) 또는 atgc를 켜면 age-threshold 방식을 씁니다. gc_merge는 포그라운드 요청을 백그라운드 스레드가 처리하게 합니다. sysfs gc_urgent(low / mid / high)로 공격적으로 돌리거나, ioctl로 특정 범위를 정리할 수도 있습니다.' }
      ],
      f: [{ en: 'GC_CB · GC_GREEDY · GC_AT', ko: 'GC_CB · GC_GREEDY · GC_AT' }],
      src: ['fs/f2fs/gc.c', 'fs/f2fs/gc.h']
    },
    discard: {
      t: { en: 'Discard', ko: 'Discard (TRIM)' },
      b: [
        { en: 'Once a segment is free and checkpointed, F2FS tells the device its blocks are unused, so the FTL can erase them in the background. Discards are queued and issued asynchronously by a discard thread, in units of block, segment or section (discard_unit; section on zoned devices, where a zone reset happens instead).',
          ko: '세그먼트가 비고 체크포인트까지 끝나면, 그 블록들을 장치에 "안 쓴다"고 알려 FTL이 백그라운드에서 지울 수 있게 합니다. discard는 큐에 쌓였다가 discard 스레드가 비동기로 보내고, 단위는 블록·세그먼트·섹션 중 하나입니다(discard_unit; 존 장치에서는 섹션 단위이고 대신 zone reset을 합니다).' }
      ],
      src: ['fs/f2fs/segment.c']
    }
  };
  D.natlk = {
    t: { en: 'Node ID → address, through the NAT', ko: 'NAT를 거쳐 노드 ID → 주소' },
    b: D.nat.b.slice(0, 2),
    f: D.nat.f,
    src: D.nat.src
  };

  /* ---------------- views ---------------- */

  var VIEWS = [
    { key: 'layout', t: { en: 'On-disk layout', ko: '디스크 레이아웃' },
      tour: ['sb', 'cp', 'sit', 'nat', 'ssa', 'main', 'geom', 'logs'] },
    { key: 'index', t: { en: 'Finding a block', ko: '블록 찾아가기' },
      tour: ['inode', 'inline', 'addrs', 'natlk', 'direct', 'indirect', 'datablk', 'wander', 'dir'] },
    { key: 'life', t: { en: 'Write & reclaim', ko: '쓰기와 회수' },
      tour: ['write', 'cache', 'temp', 'append', 'ssr', 'meta', 'cpw', 'fsync', 'gc', 'discard'] }
  ];

  var K = { meta: 'var(--f-meta)', node: 'var(--f-node)', data: 'var(--f-data)', main: 'var(--f-main)', warn: 'var(--f-warn)', mute: 'var(--f-muted)' };

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function txt(x, y, s, o) {
    o = o || {};
    var fs = o.fs || 13, lines = String(L(s)).split('\n'), out = '';
    var y0 = y - (lines.length - 1) * (fs + 3) / 2 * (o.center ? 1 : 0);
    lines.forEach(function (ln, i) {
      out += '<text x="' + x + '" y="' + (y0 + i * (fs + 3)) + '" font-size="' + fs + '"' +
        (o.b ? ' font-weight="600"' : '') + ' text-anchor="' + (o.a || 'middle') + '" fill="' + (o.c || 'var(--fg)') + '">' + esc(ln) + '</text>';
    });
    return out;
  }
  function rect(x, y, w, h, k, o) {
    o = o || {};
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + (o.rx == null ? 7 : o.rx) + '" fill="color-mix(in srgb, ' + k + ' ' + (o.tint == null ? 13 : o.tint) + '%, var(--bg))" stroke="' + k + '" stroke-width="' + (o.sw || 1.5) + '"' + (o.dash ? ' stroke-dasharray="5 4"' : '') + (o.cls ? ' class="' + o.cls + '"' : '') + '/>';
  }
  function hit(key, inner, label) {
    var d = D[key];
    return '<g class="f-hit" data-key="' + key + '" tabindex="0" role="button" aria-label="' + esc(L(label || d.t)) + '"><title>' + esc(L(d.t)) + '</title>' + inner + '</g>';
  }
  function arrow(x1, y1, x2, y2, k, o) {
    o = o || {};
    return '<path d="M' + x1 + ' ' + y1 + (o.curve ? ' Q' + o.curve[0] + ' ' + o.curve[1] + ' ' : ' L') + x2 + ' ' + y2 + '" fill="none" stroke="' + (k || K.mute) + '" stroke-width="1.6"' + (o.dash ? ' stroke-dasharray="5 4"' : '') + ' marker-end="url(#fa-' + (o.m || 'mute') + ')"/>';
  }
  function defs() {
    return '<defs>' + Object.keys(K).map(function (k) {
      return '<marker id="fa-' + k + '" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="' + K[k] + '"/></marker>';
    }).join('') + '</defs>';
  }
  function box(key, x, y, w, h, k, name, sub, o) {
    o = o || {};
    var inner = rect(x, y, w, h, k, { cls: 'f-box', tint: o.tint });
    var cy = y + h / 2 + (sub ? -6 : 5);
    inner += txt(x + w / 2, cy, name, { b: true, fs: o.fs || 14, center: true });
    if (sub) inner += txt(x + w / 2, y + h / 2 + 13 + (String(L(name)).split('\n').length - 1) * 8, sub, { fs: o.sfs || 11.5, c: 'var(--muted)', center: true });
    return hit(key, inner);
  }

  function viewLayout() {
    var o = defs(), Y = 46, H = 66;
    var parts = [
      ['sb', 20, 64, K.meta, 'SB', { en: '×2', ko: '×2' }],
      ['cp', 84, 104, K.meta, 'CP', { en: '2 packs', ko: '팩 2개' }],
      ['sit', 188, 76, K.meta, 'SIT', { en: 'segment\nusage', ko: '세그먼트\n사용량' }],
      ['nat', 264, 76, K.node, 'NAT', { en: 'node ID\n→ address', ko: '노드 ID\n→ 주소' }],
      ['ssa', 340, 76, K.meta, 'SSA', { en: 'block\nowners', ko: '블록\n주인' }],
      ['main', 416, 284, K.main, { en: 'Main area', ko: '메인 영역' }, { en: 'node + data blocks, written as logs', ko: '노드 + 데이터 블록, 로그로 기록' }]
    ];
    o += txt(218, 22, { en: 'Metadata · fixed locations', ko: '메타데이터 · 고정 위치' }, { fs: 12, c: 'var(--muted)' });
    o += '<path d="M20 34 V30 H416 V34" fill="none" stroke="var(--muted)"/>';
    o += txt(558, 22, { en: 'Log-structured · mostly sequential', ko: '로그 구조 · 대부분 순차 쓰기' }, { fs: 12, c: 'var(--muted)' });
    o += '<path d="M418 34 V30 H700 V34" fill="none" stroke="var(--muted)"/>';
    parts.forEach(function (p) {
      var inner = rect(p[1], Y, p[2], H, p[3], { rx: 0, cls: 'f-box' });
      var sub = String(L(p[5])).split('\n');
      inner += txt(p[1] + p[2] / 2, Y + 25 - (sub.length > 1 ? 4 : 0), p[4], { b: true, fs: 15 });
      inner += txt(p[1] + p[2] / 2, Y + 45 - (sub.length > 1 ? 4 : 0), p[5], { fs: 11, c: 'var(--muted)' });
      o += hit(p[0], inner);
    });
    /* zoom from Main into the geometry row */
    o += '<path d="M416 ' + (Y + H) + ' L20 150 M700 ' + (Y + H) + ' L700 150" fill="none" stroke="var(--f-main)" stroke-dasharray="4 4" opacity="0.7"/>';
    var g = rect(20, 150, 680, 112, K.main, { tint: 5, cls: 'f-box' });
    g += txt(30, 168, { en: 'Zone = N sections (mkfs -z)', ko: '존 = 섹션 N개 (mkfs -z)' }, { a: 'start', fs: 12, b: true });
    [[32, 362], [370, 690]].forEach(function (s, si) {
      g += rect(s[0], 178, s[1] - s[0], 74, K.main, { tint: 10, rx: 5 });
      if (si === 0) {
        g += txt(s[0] + 8, 193, { en: 'Section = N segments · GC unit (mkfs -s)', ko: '섹션 = 세그먼트 N개 · GC 단위 (mkfs -s)' }, { a: 'start', fs: 11.5 });
        for (var i = 0; i < 4; i++) {
          var sx = s[0] + 8 + i * 79;
          g += rect(sx, 202, 72, 42, K.main, { tint: 22, rx: 3, sw: 1 });
          for (var b = 1; b < 8; b++) g += '<line x1="' + (sx + b * 9) + '" y1="232" x2="' + (sx + b * 9) + '" y2="244" stroke="var(--f-main)" stroke-width="0.8" opacity="0.6"/>';
          g += txt(sx + 36, 220, i === 0 ? { en: 'segment', ko: '세그먼트' } : '…', { fs: 11 });
        }
      } else {
        g += txt((s[0] + s[1]) / 2, 210, { en: 'segment = 512 blocks', ko: '세그먼트 = 블록 512개' }, { fs: 12.5, b: true });
        g += txt((s[0] + s[1]) / 2, 230, { en: '2 MB with 4 KB blocks · 8 MB with 16 KB', ko: '4 KB 블록이면 2 MB · 16 KB면 8 MB' }, { fs: 11.5, c: 'var(--muted)' });
      }
    });
    o += hit('geom', g);
    /* six logs */
    o += txt(20, 292, { en: 'Six active logs — each appends into its own current segment', ko: '활성 로그 여섯 개 — 각자 자기 현재 세그먼트에 이어 씀' }, { a: 'start', fs: 12.5, b: true });
    var logs = [
      [K.node, { en: 'Hot node', ko: '핫 노드' }, { en: 'dir direct\nnodes', ko: '디렉터리\ndirect 노드' }],
      [K.node, { en: 'Warm node', ko: '웜 노드' }, { en: 'file direct\nnodes', ko: '파일\ndirect 노드' }],
      [K.node, { en: 'Cold node', ko: '콜드 노드' }, { en: 'indirect\nnodes', ko: 'indirect\n노드' }],
      [K.data, { en: 'Hot data', ko: '핫 데이터' }, { en: 'dentries,\nsmall writes', ko: 'dentry,\n작은 쓰기' }],
      [K.data, { en: 'Warm data', ko: '웜 데이터' }, { en: 'normal\nfile data', ko: '일반\n파일 데이터' }],
      [K.data, { en: 'Cold data', ko: '콜드 데이터' }, { en: 'GC-moved,\ncold, compressed', ko: 'GC 이동,\n콜드, 압축' }]
    ];
    var lw = (680 - 5 * 10) / 6, lg = '';
    logs.forEach(function (l, i) {
      var x = 20 + i * (lw + 10);
      lg += rect(x, 302, lw, 72, l[0], { cls: 'f-box' });
      lg += txt(x + lw / 2, 322, l[1], { b: true, fs: 13 });
      lg += txt(x + lw / 2, 342, l[2], { fs: 11, c: 'var(--muted)' });
    });
    o += hit('logs', lg);
    return { h: 386, svg: o };
  }

  function viewIndex() {
    var o = defs();
    /* inode */
    o += hit('inode', rect(20, 14, 680, 92, K.node, { tint: 7, cls: 'f-box' }) + txt(32, 34, { en: 'Inode — one node block (identified by node ID = inode number)', ko: 'Inode — 노드 블록 하나 (노드 ID = inode 번호)' }, { a: 'start', b: true, fs: 13 }));
    var slots = [
      ['inline', 30, 140, K.meta, { en: 'attributes ·\ninline data/xattr', ko: '속성 ·\ninline 데이터/xattr' }],
      ['addrs', 178, 200, K.data, { en: '923 data block\naddresses', ko: '데이터 블록 주소\n923개' }],
      ['direct', 386, 92, K.node, { en: '2 direct\nnode IDs', ko: 'direct\n노드 ID 2개' }],
      ['indirect', 486, 92, K.node, { en: '2 indirect\nnode IDs', ko: 'indirect\n노드 ID 2개' }],
      ['indirect', 586, 104, K.node, { en: '1 double-ind.\nnode ID', ko: 'double-ind.\n노드 ID 1개' }]
    ];
    slots.forEach(function (s) {
      o += hit(s[0], rect(s[1], 46, s[2], 50, s[3], { cls: 'f-box', rx: 5 }) + txt(s[1] + s[2] / 2, 66, s[4], { fs: 11.5 }));
    });
    /* addrs → data straight down */
    o += arrow(278, 96, 278, 318, K.data, { m: 'data' });
    o += txt(286, 210, { en: 'block address', ko: '블록 주소' }, { a: 'start', fs: 11.5, c: K.data });
    /* node IDs → NAT */
    [432, 532, 638].forEach(function (x) { o += arrow(x, 96, x, 136, K.node, { m: 'node', dash: true }); });
    o += txt(704, 124, { en: 'node ID', ko: '노드 ID' }, { a: 'end', fs: 11, c: K.node });
    o += hit('natlk', rect(380, 138, 320, 40, K.node, { tint: 22, cls: 'f-box' }) + txt(540, 163, { en: 'NAT: node ID → block address', ko: 'NAT: 노드 ID → 블록 주소' }, { b: true, fs: 13 }));
    /* NAT → node blocks */
    o += arrow(432, 178, 432, 208, K.node, { m: 'node' });
    o += arrow(584, 178, 584, 208, K.node, { m: 'node' });
    o += hit('direct', rect(370, 210, 124, 62, K.node, { cls: 'f-box' }) + txt(432, 233, { en: 'Direct node', ko: 'Direct 노드' }, { b: true, fs: 13 }) + txt(432, 252, { en: '1018 addresses', ko: '주소 1018개' }, { fs: 11, c: 'var(--muted)' }));
    o += hit('indirect', rect(510, 210, 190, 62, K.node, { cls: 'f-box' }) + txt(605, 233, { en: '(Double-)indirect node', ko: '(Double-)indirect 노드' }, { b: true, fs: 13 }) + txt(605, 252, { en: '1018 node IDs → NAT again', ko: '노드 ID 1018개 → 다시 NAT' }, { fs: 11, c: 'var(--muted)' }));
    o += arrow(560, 210, 640, 180, K.node, { m: 'node', dash: true, curve: [610, 186] });
    o += arrow(432, 272, 432, 318, K.data, { m: 'data' });
    o += txt(440, 300, { en: 'block address', ko: '블록 주소' }, { a: 'start', fs: 11.5, c: K.data });
    /* data */
    var dg = rect(20, 320, 680, 44, K.data, { cls: 'f-box' });
    for (var i = 0; i < 26; i++) dg += '<rect x="' + (150 + i * 21) + '" y="330" width="16" height="24" rx="2" fill="color-mix(in srgb, var(--f-data) ' + (i % 5 === 2 ? 8 : 30) + '%, var(--bg))" stroke="var(--f-data)" stroke-width="0.8"/>';
    dg += txt(30, 347, { en: 'Data blocks', ko: '데이터 블록' }, { a: 'start', b: true, fs: 13 });
    o += hit('datablk', dg);
    /* side panels */
    o += hit('wander', rect(20, 384, 335, 58, K.warn, { cls: 'f-box', tint: 9 }) + txt(187, 406, { en: 'Why NAT? The wandering tree', ko: '왜 NAT인가? wandering tree' }, { b: true, fs: 13 }) + txt(187, 426, { en: 'one update no longer climbs to the root', ko: '갱신 하나가 루트까지 올라가지 않음' }, { fs: 11.5, c: 'var(--muted)' }));
    o += hit('dir', rect(365, 384, 335, 58, K.data, { cls: 'f-box', tint: 9 }) + txt(532, 406, { en: 'Directories: hash levels', ko: '디렉터리: 해시 단계' }, { b: true, fs: 13 }) + txt(532, 426, { en: 'one bucket per level → O(log n)', ko: '단계마다 버킷 하나 → O(log n)' }, { fs: 11.5, c: 'var(--muted)' }));
    return { h: 454, svg: o };
  }

  function viewLife() {
    var o = defs();
    o += box('write', 20, 14, 205, 58, K.data, { en: 'write()', ko: 'write()' }, { en: 'dirty folios in page cache', ko: 'page cache의 dirty folio' });
    o += box('cache', 235, 14, 205, 58, K.node, { en: 'F2FS block cache', ko: 'F2FS 블록 캐시' }, { en: 'node · meta · compressed', ko: '노드 · 메타 · 압축' });
    o += arrow(122, 72, 200, 104, K.mute, { m: 'mute' });
    o += arrow(338, 72, 260, 104, K.mute, { m: 'mute' });
    o += box('temp', 20, 106, 420, 54, K.main, { en: 'Writeback picks a log by type and temperature', ko: 'Writeback: 종류와 온도로 로그 선택' }, { en: 'hot / warm / cold × node / data, pinned, ATGC', ko: '핫 / 웜 / 콜드 × 노드 / 데이터, pinned, ATGC' });
    o += arrow(122, 160, 122, 190, K.main, { m: 'main' });
    o += arrow(338, 160, 338, 190, K.warn, { m: 'warn', dash: true });
    o += txt(346, 180, { en: 'low on free segments', ko: '빈 세그먼트 부족' }, { a: 'start', fs: 11, c: K.warn });
    o += box('append', 20, 192, 205, 58, K.main, { en: 'Append to log', ko: '로그에 이어 쓰기' }, { en: 'normal logging', ko: '일반 로깅' });
    o += box('ssr', 235, 192, 205, 58, K.warn, { en: 'SSR · IPU', ko: 'SSR · IPU' }, { en: 'reuse holes / overwrite', ko: '빈 칸 재사용 / 덮어쓰기' });
    o += arrow(122, 250, 200, 280, K.mute);
    o += arrow(338, 250, 260, 280, K.mute);
    o += box('meta', 20, 282, 420, 54, K.meta, { en: 'Update SIT · SSA · NAT in memory', ko: '메모리에서 SIT · SSA · NAT 갱신' }, { en: 'old block invalid, new block valid, owner recorded', ko: '이전 블록 무효, 새 블록 유효, 주인 기록' });
    o += arrow(122, 336, 122, 366, K.meta, { m: 'meta' });
    o += arrow(338, 336, 338, 366, K.node, { m: 'node' });
    o += box('cpw', 20, 368, 205, 62, K.meta, { en: 'Checkpoint', ko: '체크포인트' }, { en: 'sync · umount · timer · GC', ko: 'sync · umount · 타이머 · GC' });
    o += box('fsync', 235, 368, 205, 62, K.node, { en: 'fsync', ko: 'fsync' }, { en: 'fsync-marked nodes →\nroll-forward', ko: 'fsync 표시 노드 →\nroll-forward' }, { sfs: 11 });
    /* cleaning column */
    var gx = 476, gw = 224;
    var gg = rect(gx, 106, gw, 230, K.warn, { cls: 'f-box', tint: 7 });
    gg += txt(gx + gw / 2, 130, { en: 'Cleaning (GC)', ko: '정리 (GC)' }, { b: true, fs: 14 });
    var rows = [
      [{ en: 'pick a victim section', ko: '희생 섹션 고르기' }, ''],
      [{ en: 'foreground: greedy', ko: '포그라운드: greedy' }, K.warn],
      [{ en: 'background: cost-benefit', ko: '백그라운드: cost-benefit' }, K.main],
      [{ en: '…or age-threshold (atgc)', ko: '…또는 age-threshold (atgc)' }, K.main],
      [{ en: 'find owners via SSA', ko: 'SSA로 주인 찾기' }, ''],
      [{ en: 'rewrite valid blocks', ko: '유효 블록 다시 쓰기' }, ''],
      [{ en: 'section → prefree', ko: '섹션 → prefree' }, '']
    ];
    rows.forEach(function (r, i) {
      var y = 156 + i * 25;
      gg += '<circle cx="' + (gx + 18) + '" cy="' + (y - 4) + '" r="3.5" fill="' + (r[1] || 'var(--muted)') + '"/>';
      gg += txt(gx + 30, y, r[0], { a: 'start', fs: 12 });
    });
    o += hit('gc', gg);
    o += arrow(gx, 150, 442, 136, K.warn, { m: 'warn', curve: [458, 138] });
    o += txt(458, 98, { en: 'valid blocks → cold log', ko: '유효 블록 → 콜드 로그' }, { a: 'start', fs: 11, c: K.warn });
    o += box('discard', gx, 368, gw, 62, K.main, { en: 'Free + discard', ko: '해제 + discard' }, { en: 'after the next checkpoint', ko: '다음 체크포인트 뒤' });
    o += arrow(gx + gw / 2, 336, gx + gw / 2, 366, K.main, { m: 'main' });
    o += '<path d="M122 430 V448 H' + (gx + gw / 2) + ' V434" fill="none" stroke="' + K.meta + '" stroke-width="1.6" stroke-dasharray="5 4" marker-end="url(#fa-meta)"/>';
    o += txt(300, 462, { en: 'checkpoint makes prefree sections free', ko: '체크포인트가 prefree 섹션을 해제' }, { fs: 11, c: K.meta });
    return { h: 470, svg: o };
  }

  var RENDER = { layout: viewLayout, index: viewIndex, life: viewLife };

  /* ---------------- wiring ---------------- */

  var map = root.querySelector('.fmap');
  var view = 'layout', sel = 'sb';

  function detailHtml(key) {
    var d = D[key], v = VIEWS.filter(function (x) { return x.key === view; })[0];
    var ti = v.tour.indexOf(key);
    var h = '<div class="f-dhead"><h4>' + esc(L(d.t)) + '</h4>' +
      '<div class="f-step"><button type="button" data-step="-1"' + (ti <= 0 ? ' disabled' : '') + ' aria-label="' + (lang === 'ko' ? '이전' : 'Previous') + '">◀</button>' +
      '<span>' + (ti + 1) + ' / ' + v.tour.length + '</span>' +
      '<button type="button" data-step="1"' + (ti >= v.tour.length - 1 ? ' disabled' : '') + ' aria-label="' + (lang === 'ko' ? '다음' : 'Next') + '">▶</button></div></div>';
    d.b.forEach(function (p) { h += '<p>' + esc(L(p)) + '</p>'; });
    if (d.f && d.f.length) h += '<ul class="f-facts">' + d.f.map(function (f) { return '<li><code>' + esc(L(f)) + '</code></li>'; }).join('') + '</ul>';
    if (d.src) h += '<p class="f-src">' + (lang === 'ko' ? '소스: ' : 'Source: ') + d.src.map(function (s) {
      return '<a href="' + SRC + s + '"><code>' + esc(s.replace('fs/f2fs/', '').replace('include/linux/', '')) + '</code></a>';
    }).join(' · ') + '</p>';
    return h;
  }

  function drawMap() {
    if (!map) return;
    var v = VIEWS.filter(function (x) { return x.key === view; })[0];
    var r = RENDER[view]();
    map.querySelector('.f-vtabs').innerHTML = VIEWS.map(function (x) {
      return '<button type="button" role="tab" data-view="' + x.key + '" aria-selected="' + (x.key === view) + '"' + (x.key === view ? '' : ' tabindex="-1"') + '>' + esc(L(x.t)) + '</button>';
    }).join('');
    map.querySelector('.f-legend').innerHTML = [
      [K.meta, { en: 'Metadata', ko: '메타데이터' }], [K.node, { en: 'Node blocks', ko: '노드 블록' }],
      [K.data, { en: 'Data blocks', ko: '데이터 블록' }], [K.main, { en: 'Main area / logs', ko: '메인 영역 / 로그' }],
      [K.warn, { en: 'Space pressure', ko: '공간 압박' }]
    ].map(function (l) { return '<span><i style="--sw:' + l[0] + '"></i>' + esc(L(l[1])) + '</span>'; }).join('') +
      '<span class="f-legend-hint">' + (lang === 'ko' ? '상자를 누르면 설명이 나옵니다' : 'Click any box for details') + '</span>';
    map.querySelector('.f-svg').innerHTML = '<svg viewBox="0 0 720 ' + r.h + '" role="group" aria-label="' + esc(L(v.t)) + '">' + r.svg + '</svg>';
    if (v.tour.indexOf(sel) < 0) sel = v.tour[0];
    select(sel, false);
  }

  function select(key, focus) {
    sel = key;
    map.querySelectorAll('.f-hit').forEach(function (g) {
      var on = g.getAttribute('data-key') === key;
      g.classList.toggle('active', on);
      g.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var det = map.querySelector('.f-detail');
    det.innerHTML = detailHtml(key);
    det.querySelectorAll('[data-step]').forEach(function (b) {
      b.addEventListener('click', function () {
        var t = VIEWS.filter(function (x) { return x.key === view; })[0].tour;
        var nk = t[t.indexOf(sel) + +b.getAttribute('data-step')];
        if (nk) { select(nk, false); var nb = det.querySelector('[data-step="' + b.getAttribute('data-step') + '"]'); if (nb && !nb.disabled) nb.focus(); }
      });
    });
    if (focus && det.getBoundingClientRect().top > window.innerHeight - 100) det.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  if (map) {
    map.addEventListener('click', function (ev) {
      var t = ev.target.closest('[data-view]');
      if (t) { view = t.getAttribute('data-view'); drawMap(); return; }
      var g = ev.target.closest('.f-hit');
      if (g) select(g.getAttribute('data-key'), true);
    });
    map.addEventListener('keydown', function (ev) {
      var g = ev.target.closest && ev.target.closest('.f-hit');
      if (g && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); select(g.getAttribute('data-key'), true); }
      var t = ev.target.closest && ev.target.closest('[data-view]');
      if (t && (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft')) {
        ev.preventDefault();
        var i = VIEWS.map(function (x) { return x.key; }).indexOf(view);
        view = VIEWS[(i + (ev.key === 'ArrowRight' ? 1 : VIEWS.length - 1)) % VIEWS.length].key;
        drawMap();
        map.querySelector('[data-view="' + view + '"]').focus();
      }
    });
  }

  /* ---------------- feature comparison table ---------------- */
  var ft = root.querySelector('.ft');
  if (ft) {
    var group = 'all', onlyDiff = false, q = '';
    var tbody = ft.querySelector('tbody');
    var rows = Array.prototype.slice.call(tbody.querySelectorAll('tr'));
    var order = rows.slice(), asc = 0;
    function apply() {
      var shown = 0;
      rows.forEach(function (tr) {
        var ok = (group === 'all' || tr.getAttribute('data-g') === group) &&
          (!onlyDiff || tr.hasAttribute('data-diff')) &&
          (!q || tr.textContent.toLowerCase().indexOf(q) >= 0);
        tr.hidden = !ok; if (ok) shown++;
      });
      ft.querySelector('.ft-empty').hidden = shown > 0;
    }
    ft.querySelectorAll('.ft-chips button').forEach(function (b) {
      b.addEventListener('click', function () {
        group = b.getAttribute('data-g');
        ft.querySelectorAll('.ft-chips button').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        apply();
      });
    });
    ft.querySelector('.ft-diff input').addEventListener('change', function (e) { onlyDiff = e.target.checked; apply(); });
    ft.querySelector('.ft-q').addEventListener('input', function (e) { q = e.target.value.trim().toLowerCase(); apply(); });
    var sortTh = ft.querySelector('th[data-sort]');
    function nameOf(tr) { var el = tr.querySelector('th .l-' + lang) || tr.querySelector('th'); return el.textContent.trim(); }
    sortTh.addEventListener('click', function () {
      asc = asc === 1 ? -1 : asc === -1 ? 0 : 1;
      var list = asc ? rows.slice().sort(function (a, b) { return asc * nameOf(a).localeCompare(nameOf(b), lang); }) : order;
      list.forEach(function (tr) { tbody.appendChild(tr); });
      sortTh.setAttribute('aria-sort', asc === 1 ? 'ascending' : asc === -1 ? 'descending' : 'none');
    });
  }

  /* The sidebar EN / 한국어 switch (site.js) owns the language; it calls F2fsMap.setLang. */
  window.F2fsMap = { setLang: function (l) { if (l !== lang) { lang = l; drawMap(); } } };
  lang = window.SITE_LANG === 'ko' ? 'ko' : 'en';
  drawMap();
})();
