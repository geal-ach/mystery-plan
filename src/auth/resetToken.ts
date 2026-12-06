const PREFIX = '#/reset-password/'

/** 주소의 # 뒤에 있는 비밀번호 재설정 토큰. 없으면 null이다. */
export const resetTokenOf = (hash: string) =>
  hash.startsWith(PREFIX) && hash.length > PREFIX.length
    ? decodeURIComponent(hash.slice(PREFIX.length))
    : null

/** 토큰을 주소에서 지운다. 다시 열거나 공유해도 남지 않게 한다. */
export const clearResetToken = () =>
  history.replaceState(null, '', location.pathname + location.search)
