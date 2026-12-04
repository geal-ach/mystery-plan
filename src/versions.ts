/**
 * 독자에게 보여 줄 정보량에 따른 도면 버전. 객체는 안 보일 버전만 적어 두므로,
 * 값이 없으면 모든 버전에 보인다. 시간대와 상관없는 공통 값이다.
 */
import type { PlanObject, Version } from './types'

export const VERSIONS: { version: Version; name: string }[] = [
  { version: 'public', name: '공개용' },
  { version: 'author', name: '작가용' },
  { version: 'solution', name: '해설용' },
]

/** 새로 열었을 때의 편집 버전 */
export const DEFAULT_VERSION: Version = 'author'

export const inVersion = (object: PlanObject, version: Version) =>
  !object.hiddenIn?.includes(version)

/** 편집 버전에서 흐리게 보이고 내보내지 않는 객체인지 */
export const isDimmed = (object: PlanObject, version: Version) =>
  object.hidden === true || !inVersion(object, version)

/** 안 보일 버전 목록. 아는 값만 정해진 순서로 두고, 없으면 두지 않는다. */
export function readHiddenIn(value: unknown): Version[] | undefined {
  if (!Array.isArray(value)) return undefined
  const list = VERSIONS.map((v) => v.version).filter((v) => value.includes(v))
  return list.length ? list : undefined
}

export const showInVersion = (
  object: PlanObject,
  version: Version,
  visible: boolean,
): PlanObject =>
  inVersion(object, version) === visible
    ? object
    : {
        ...object,
        hiddenIn: readHiddenIn(
          visible
            ? object.hiddenIn?.filter((v) => v !== version)
            : [...(object.hiddenIn ?? []), version],
        ),
      }
