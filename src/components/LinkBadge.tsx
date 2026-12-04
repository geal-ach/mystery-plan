import { Arrow, Group, Rect, Text } from 'react-konva'
import { badgeBox, badgeFont, BADGE_ARROW, BADGE_PADDING } from '../links'
import { fontFamily, LINE_HEIGHT } from '../text'
import { COLORS } from '../theme'
import type { PlanObject, Point, Size } from '../types'

/**
 * 연결된 물건 옆의 "→ 시트 이름". 물건 위에 가리지 않게 따로 그리며, 그림
 * 내보내기에도 담긴다.
 */
export function LinkBadge({
  object,
  sheetName,
  canvas,
  offset,
  visible,
  hidden,
}: {
  object: PlanObject
  sheetName: string
  canvas: Size
  offset: Point
  visible: boolean
  /** 흐리게 보이고 그림 내보내기에서 빠진다. */
  hidden: boolean
}) {
  const box = badgeBox(object, sheetName, canvas)
  const font = badgeFont(sheetName)
  return (
    <Group
      name={hidden ? 'link-badge export-hidden' : 'link-badge'}
      linkFrom={object.id}
      opacity={hidden ? 0.3 : 1}
      visible={visible}
      x={offset.x}
      y={offset.y}
    >
      <Rect
        {...box}
        fill={COLORS.background}
        stroke={COLORS.selection}
        strokeWidth={1}
        cornerRadius={3}
      />
      <Arrow
        points={[
          box.x + BADGE_PADDING,
          box.y + box.height / 2,
          box.x + BADGE_PADDING + BADGE_ARROW,
          box.y + box.height / 2,
        ]}
        stroke={COLORS.selection}
        fill={COLORS.selection}
        strokeWidth={1.5}
        pointerLength={4}
        pointerWidth={6}
      />
      <Text
        x={box.x + BADGE_ARROW + BADGE_PADDING * 2}
        y={box.y + BADGE_PADDING / 2}
        text={font.content}
        fontFamily={fontFamily(font.font)}
        fontSize={font.fontSize}
        fontStyle="bold"
        lineHeight={LINE_HEIGHT}
        wrap="none"
        fill={COLORS.selection}
      />
    </Group>
  )
}
