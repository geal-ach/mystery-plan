/**
 * 입력 중이던 값을 먼저 확정한다. 시간대나 시트를 바꾼 뒤에 확정되면 다른
 * 곳에 들어가거나 버려진다.
 */
export const settle = () => {
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur()
  }
}
