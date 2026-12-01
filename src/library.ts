/** 오브젝트 라이브러리의 물건 정의. 모양은 symbols.ts에 있다. */

interface ItemFields {
  id: string
  name: string
  category: '침실' | '거실' | '주방' | '욕실' | '식생'
  /** 소속 팩. 'modern'은 현대 기본이다. */
  pack: 'modern'
  /** 방향 0일 때의 크기(도면 px) */
  width: number
  height: number
  /** 반전하면 모양이 달라지는 물건인지(F키) */
  flippable: boolean
}

const ITEMS = [
  {
    id: 'bed_double',
    name: '더블 침대',
    category: '침실',
    pack: 'modern',
    width: 160,
    height: 200,
    flippable: false,
  },
  {
    id: 'bed_single',
    name: '싱글 침대',
    category: '침실',
    pack: 'modern',
    width: 100,
    height: 200,
    flippable: false,
  },
  {
    id: 'wardrobe',
    name: '옷장',
    category: '침실',
    pack: 'modern',
    width: 120,
    height: 60,
    flippable: false,
  },
  {
    id: 'nightstand',
    name: '협탁',
    category: '침실',
    pack: 'modern',
    width: 40,
    height: 40,
    flippable: false,
  },
  {
    id: 'desk',
    name: '책상',
    category: '침실',
    pack: 'modern',
    width: 120,
    height: 60,
    flippable: true,
  },
  {
    id: 'chair',
    name: '의자',
    category: '침실',
    pack: 'modern',
    width: 40,
    height: 40,
    flippable: false,
  },
  {
    id: 'vanity',
    name: '화장대',
    category: '침실',
    pack: 'modern',
    width: 100,
    height: 40,
    flippable: false,
  },
  {
    id: 'sofa_3',
    name: '소파',
    category: '거실',
    pack: 'modern',
    width: 200,
    height: 80,
    flippable: false,
  },
  {
    id: 'table',
    name: '테이블',
    category: '거실',
    pack: 'modern',
    width: 120,
    height: 60,
    flippable: false,
  },
  {
    id: 'tv',
    name: 'TV',
    category: '거실',
    pack: 'modern',
    width: 120,
    height: 20,
    flippable: false,
  },
  {
    id: 'bookshelf',
    name: '책장',
    category: '거실',
    pack: 'modern',
    width: 120,
    height: 30,
    flippable: false,
  },
  {
    id: 'carpet',
    name: '카펫',
    category: '거실',
    pack: 'modern',
    width: 160,
    height: 120,
    flippable: false,
  },
  {
    id: 'fridge',
    name: '냉장고',
    category: '주방',
    pack: 'modern',
    width: 70,
    height: 70,
    flippable: false,
  },
  {
    id: 'kitchen_sink',
    name: '싱크대',
    category: '주방',
    pack: 'modern',
    width: 120,
    height: 60,
    flippable: false,
  },
  {
    id: 'cooktop',
    name: '조리대',
    category: '주방',
    pack: 'modern',
    width: 120,
    height: 60,
    flippable: true,
  },
  {
    id: 'dining_4',
    name: '식탁(4인용)',
    category: '주방',
    pack: 'modern',
    width: 120,
    height: 80,
    flippable: false,
  },
  {
    id: 'dining_6',
    name: '식탁(6인용)',
    category: '주방',
    pack: 'modern',
    width: 180,
    height: 90,
    flippable: false,
  },
  {
    id: 'bathtub',
    name: '욕조',
    category: '욕실',
    pack: 'modern',
    width: 160,
    height: 80,
    flippable: false,
  },
  {
    id: 'toilet',
    name: '변기',
    category: '욕실',
    pack: 'modern',
    width: 40,
    height: 70,
    flippable: false,
  },
  {
    id: 'sink',
    name: '세면대',
    category: '욕실',
    pack: 'modern',
    width: 60,
    height: 40,
    flippable: false,
  },
  {
    id: 'shower',
    name: '샤워 공간',
    category: '욕실',
    pack: 'modern',
    width: 80,
    height: 80,
    flippable: false,
  },
  {
    id: 'tree_big',
    name: '큰 나무',
    category: '식생',
    pack: 'modern',
    width: 160,
    height: 160,
    flippable: false,
  },
] as const satisfies readonly ItemFields[]

export type LibraryItemId = (typeof ITEMS)[number]['id']

export interface LibraryItem extends ItemFields {
  id: LibraryItemId
}

export const LIBRARY: readonly LibraryItem[] = ITEMS

/** 물건이 있는 카테고리만, 처음 나오는 순서대로 */
export const LIBRARY_CATEGORIES = [
  ...new Set(LIBRARY.map((item) => item.category)),
]

export const libraryItem = (id: LibraryItemId) =>
  LIBRARY.find((item) => item.id === id)!
