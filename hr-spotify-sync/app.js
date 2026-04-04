import { BaseApp } from '@zeppos/zml/base-app'

App(
  BaseApp({
    globalData: {},
    onCreate() {
      console.log('[hr-spotify-sync] app onCreate')
    },
    onDestroy() {
      console.log('[hr-spotify-sync] app onDestroy')
    }
  })
)
