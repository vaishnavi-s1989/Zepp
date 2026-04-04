import * as hmUI from '@zos/ui'
import { log as Logger } from '@zos/utils'
import { HeartRate } from '@zos/sensor'
import { BasePage } from '@zeppos/zml/base-page'
import {
  STATUS_TITLE_STYLE,
  HR_VALUE_STYLE,
  HINT_STYLE
} from 'zosLoader:./index.[pf].layout.js'
import { HR_REPORT_INTERVAL_MS } from '../utils/config/constants'

const logger = Logger.getLogger('hr_spotify_page')

Page(
  BasePage({
    state: {
      latestHr: null,
      heartRate: null,
      hrCallback: null,
      reportTimerId: null,
      titleWidget: null,
      hrWidget: null,
      hintWidget: null
    },
    onInit() {
      logger.log('onInit')
      const heartRate = new HeartRate()
      this.state.heartRate = heartRate

      const hrCallback = () => {
        try {
          const v = heartRate.getCurrent()
          if (typeof v === 'number' && v > 0) {
            this.state.latestHr = v
            if (this.state.hrWidget) {
              this.state.hrWidget.setProperty(hmUI.prop.TEXT, String(v))
            }
          }
        } catch (e) {
          logger.error('getCurrent err', e)
        }
      }
      this.state.hrCallback = hrCallback
      heartRate.onCurrentChange(hrCallback)
    },
    build() {
      this.state.titleWidget = hmUI.createWidget(hmUI.widget.TEXT, {
        ...STATUS_TITLE_STYLE
      })
      this.state.hrWidget = hmUI.createWidget(hmUI.widget.TEXT, {
        ...HR_VALUE_STYLE,
        text: '--'
      })
      this.state.hintWidget = hmUI.createWidget(hmUI.widget.TEXT, {
        ...HINT_STYLE
      })

      const tick = () => {
        const hr = this.state.latestHr
        if (hr == null || hr <= 0) {
          hmUI.showToast({ text: 'No HR yet; wait for sensor' })
          return
        }
        this.request({
          method: 'POST_HR',
          params: {
            hr,
            timestamp: Date.now()
          }
        })
          .then(({ result }) => {
            logger.log('POST_HR ok', result)
            hmUI.showToast({ text: result.message || 'Sent' })
          })
          .catch((err) => {
            logger.error('POST_HR fail', err)
            hmUI.showToast({ text: 'Send failed' })
          })
      }

      // Global timers per Zepp OS Frame API (setInterval / clearInterval)
      this.state.reportTimerId = setInterval(tick, HR_REPORT_INTERVAL_MS)
      tick()
    },
    onDestroy() {
      logger.log('onDestroy')
      if (this.state.reportTimerId != null) {
        clearInterval(this.state.reportTimerId)
        this.state.reportTimerId = null
      }
      const { heartRate, hrCallback } = this.state
      if (heartRate && hrCallback) {
        heartRate.offCurrentChange(hrCallback)
      }
    }
  })
)
