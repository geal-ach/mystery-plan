/** 서버(notices 컬렉션)의 공지사항. 읽기만 한다. */
import { pb } from './auth/client'

export interface Notice {
  id: string
  title: string
  body: string
  /** 공지한 날(서버 기준 ISO 문자열) */
  date: string
}

/** 홈 화면에 보이는 공지의 수 */
const LIMIT = 30

/** 최신 공지부터. 받지 못하면 빈 목록이다. */
export async function fetchNotices(): Promise<Notice[]> {
  try {
    const page = await pb
      .collection('notices')
      .getList(1, LIMIT, { sort: '-date,-created' })
    return page.items.map((item) => ({
      id: item.id,
      title: String(item.title),
      body: String(item.body ?? ''),
      date: String(item.date),
    }))
  } catch {
    return []
  }
}
