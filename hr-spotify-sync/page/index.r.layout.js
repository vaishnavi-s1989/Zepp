import * as hmUI from '@zos/ui'
import { px } from '@zos/utils'
import { DEVICE_WIDTH, DEVICE_HEIGHT } from '../utils/config/device'

export const STATUS_TITLE_STYLE = {
  text: 'HR → Backend',
  x: px(24),
  y: px(120),
  w: DEVICE_WIDTH - px(48),
  h: px(48),
  color: 0xffffff,
  text_size: px(32),
  align_h: hmUI.align.CENTER_H,
  align_v: hmUI.align.CENTER_V,
  text_style: hmUI.text_style.WRAP
}

export const HR_VALUE_STYLE = {
  text: '--',
  x: px(24),
  y: px(190),
  w: DEVICE_WIDTH - px(48),
  h: px(80),
  color: 0x00ffcc,
  text_size: px(56),
  align_h: hmUI.align.CENTER_H,
  align_v: hmUI.align.CENTER_V,
  text_style: hmUI.text_style.NONE
}

export const HINT_STYLE = {
  text: 'HR every 60s. Set URL in Zepp app settings.',
  x: px(24),
  y: px(300),
  w: DEVICE_WIDTH - px(48),
  h: DEVICE_HEIGHT - px(320),
  color: 0xaaaaaa,
  text_size: px(22),
  align_h: hmUI.align.CENTER_H,
  align_v: hmUI.align.TOP,
  text_style: hmUI.text_style.WRAP
}
