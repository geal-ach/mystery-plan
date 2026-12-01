/** 오브젝트 라이브러리의 물건 정의. 모양은 symbols.ts에 있다. */

interface ItemFields {
  id: string
  name: string
  category:
    | '침실'
    | '거실'
    | '주방'
    | '욕실'
    | '사무실'
    | '건물 및 시설'
    | '경계'
    | '식생'
  /** 소속 팩. 'modern'은 현대 기본이다. */
  pack: 'modern'
  /** 방향 0일 때의 크기(도면 px) */
  width: number
  height: number
  /** 반전하면 모양이 달라지는 물건인지(F키) */
  flippable: boolean
  /** 카펫·건물처럼 바닥을 차지하는 영역형인지. 다른 물건보다 아래에 그린다. */
  area: boolean
  /**
   * 눌러서 고를 수 있는 영역의 높이. 정하면 기호의 빈틈까지 너비 전체가
   * 판정 영역이 되고, 물건의 세로 가운데에 맞춘다.
   */
  hitHeight?: number
}

/**
 * 경계 물건의 상자 높이. 0.5격자와 같아 모서리에서 이어진다.
 * 그림이 더 얇으면 가운데에 그려 가운데 선이 서로 맞는다.
 */
const BOUNDARY_HEIGHT = 20

/** 얇은 경계 물건의 판정 높이. 본체 위아래로 조금 벗어나도 선택된다. */
const BOUNDARY_HIT_HEIGHT = 24

const ITEMS = [
  {
    id: 'bed_double',
    name: '더블 침대',
    category: '침실',
    pack: 'modern',
    width: 160,
    height: 200,
    flippable: false,
    area: false,
  },
  {
    id: 'bed_single',
    name: '싱글 침대',
    category: '침실',
    pack: 'modern',
    width: 100,
    height: 200,
    flippable: false,
    area: false,
  },
  {
    id: 'wardrobe',
    name: '옷장',
    category: '침실',
    pack: 'modern',
    width: 120,
    height: 60,
    flippable: false,
    area: false,
  },
  {
    id: 'nightstand',
    name: '협탁',
    category: '침실',
    pack: 'modern',
    width: 40,
    height: 40,
    flippable: false,
    area: false,
  },
  {
    id: 'desk',
    name: '책상',
    category: '침실',
    pack: 'modern',
    width: 120,
    height: 60,
    flippable: true,
    area: false,
  },
  {
    id: 'chair',
    name: '의자',
    category: '침실',
    pack: 'modern',
    width: 40,
    height: 40,
    flippable: false,
    area: false,
  },
  {
    id: 'vanity',
    name: '화장대',
    category: '침실',
    pack: 'modern',
    width: 100,
    height: 40,
    flippable: false,
    area: false,
  },
  {
    id: 'sofa_3',
    name: '소파',
    category: '거실',
    pack: 'modern',
    width: 200,
    height: 80,
    flippable: false,
    area: false,
  },
  {
    id: 'table',
    name: '테이블',
    category: '거실',
    pack: 'modern',
    width: 120,
    height: 60,
    flippable: false,
    area: false,
  },
  {
    id: 'stool',
    name: '원형 의자',
    category: '거실',
    pack: 'modern',
    width: 40,
    height: 40,
    flippable: false,
    area: false,
  },
  {
    id: 'tv',
    name: 'TV',
    category: '거실',
    pack: 'modern',
    width: 120,
    height: 20,
    flippable: false,
    area: false,
  },
  {
    id: 'bookshelf',
    name: '책장',
    category: '거실',
    pack: 'modern',
    width: 120,
    height: 30,
    flippable: false,
    area: false,
  },
  {
    id: 'carpet_s',
    name: '카펫(소)',
    category: '거실',
    pack: 'modern',
    width: 120,
    height: 80,
    flippable: false,
    area: true,
  },
  {
    id: 'carpet',
    name: '카펫(중)',
    category: '거실',
    pack: 'modern',
    width: 160,
    height: 120,
    flippable: false,
    area: true,
  },
  {
    id: 'carpet_l',
    name: '카펫(대)',
    category: '거실',
    pack: 'modern',
    width: 240,
    height: 160,
    flippable: false,
    area: true,
  },
  {
    id: 'fridge',
    name: '냉장고',
    category: '주방',
    pack: 'modern',
    width: 70,
    height: 70,
    flippable: false,
    area: false,
  },
  {
    id: 'kitchen_sink',
    name: '싱크대',
    category: '주방',
    pack: 'modern',
    width: 120,
    height: 60,
    flippable: false,
    area: false,
  },
  {
    id: 'cooktop',
    name: '조리대',
    category: '주방',
    pack: 'modern',
    width: 120,
    height: 60,
    flippable: true,
    area: false,
  },
  {
    id: 'dining_4',
    name: '식탁(4인용)',
    category: '주방',
    pack: 'modern',
    width: 120,
    height: 80,
    flippable: false,
    area: false,
  },
  {
    id: 'dining_6',
    name: '식탁(6인용)',
    category: '주방',
    pack: 'modern',
    width: 180,
    height: 90,
    flippable: false,
    area: false,
  },
  {
    id: 'bathtub',
    name: '욕조',
    category: '욕실',
    pack: 'modern',
    width: 160,
    height: 80,
    flippable: false,
    area: false,
  },
  {
    id: 'toilet',
    name: '변기',
    category: '욕실',
    pack: 'modern',
    width: 40,
    height: 70,
    flippable: false,
    area: false,
  },
  {
    id: 'sink',
    name: '세면대',
    category: '욕실',
    pack: 'modern',
    width: 60,
    height: 40,
    flippable: false,
    area: false,
  },
  {
    id: 'shower',
    name: '샤워 공간',
    category: '욕실',
    pack: 'modern',
    width: 80,
    height: 80,
    flippable: false,
    area: false,
  },
  {
    id: 'office_desk',
    name: '사무용 책상',
    category: '사무실',
    pack: 'modern',
    width: 140,
    height: 70,
    flippable: true,
    area: false,
  },
  {
    id: 'meeting_table',
    name: '회의 테이블',
    category: '사무실',
    pack: 'modern',
    width: 240,
    height: 120,
    flippable: false,
    area: false,
  },
  {
    id: 'cabinet',
    name: '캐비닛',
    category: '사무실',
    pack: 'modern',
    width: 120,
    height: 45,
    flippable: false,
    area: false,
  },
  {
    id: 'office_chair',
    name: '사무용 의자',
    category: '사무실',
    pack: 'modern',
    width: 40,
    height: 40,
    flippable: false,
    area: false,
    hitHeight: 40,
  },
  {
    id: 'house',
    name: '주택',
    category: '건물 및 시설',
    pack: 'modern',
    width: 320,
    height: 240,
    flippable: false,
    area: true,
  },
  {
    id: 'warehouse',
    name: '창고',
    category: '건물 및 시설',
    pack: 'modern',
    width: 240,
    height: 160,
    flippable: false,
    area: true,
  },
  {
    id: 'garage',
    name: '차고',
    category: '건물 및 시설',
    pack: 'modern',
    width: 240,
    height: 200,
    flippable: false,
    area: true,
  },
  {
    id: 'annex',
    name: '별채',
    category: '건물 및 시설',
    pack: 'modern',
    width: 200,
    height: 160,
    flippable: false,
    area: true,
  },
  {
    id: 'gazebo',
    name: '정자',
    category: '건물 및 시설',
    pack: 'modern',
    width: 160,
    height: 160,
    flippable: false,
    area: true,
  },
  {
    id: 'stone_wall',
    name: '담장',
    category: '경계',
    pack: 'modern',
    width: 200,
    height: BOUNDARY_HEIGHT,
    flippable: false,
    area: false,
    hitHeight: BOUNDARY_HIT_HEIGHT,
  },
  {
    id: 'wood_fence',
    name: '울타리',
    category: '경계',
    pack: 'modern',
    width: 200,
    height: BOUNDARY_HEIGHT,
    flippable: false,
    area: false,
    hitHeight: BOUNDARY_HIT_HEIGHT,
  },
  {
    id: 'main_gate',
    name: '대문',
    category: '경계',
    pack: 'modern',
    width: 160,
    height: BOUNDARY_HEIGHT,
    flippable: false,
    area: false,
    hitHeight: BOUNDARY_HIT_HEIGHT,
  },
  {
    id: 'iron_gate',
    name: '철문',
    category: '경계',
    pack: 'modern',
    width: 120,
    height: BOUNDARY_HEIGHT,
    flippable: false,
    area: false,
    hitHeight: BOUNDARY_HIT_HEIGHT,
  },
  {
    id: 'tree_big',
    name: '큰 나무',
    category: '식생',
    pack: 'modern',
    width: 160,
    height: 160,
    flippable: false,
    area: false,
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
