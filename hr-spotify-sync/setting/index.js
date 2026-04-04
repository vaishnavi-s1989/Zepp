import { gettext } from 'i18n'
import { STORAGE_KEYS } from '../utils/config/constants'

AppSettingsPage({
  state: {
    props: {},
    backendUrl: '',
    appApiKey: '',
    userId: ''
  },
  loadFromStorage(props) {
    this.state.backendUrl =
      props.settingsStorage.getItem(STORAGE_KEYS.BACKEND_URL) || ''
    this.state.appApiKey =
      props.settingsStorage.getItem(STORAGE_KEYS.APP_API_KEY) || ''
    this.state.userId =
      props.settingsStorage.getItem(STORAGE_KEYS.USER_ID) || 'mvp-user'
  },
  build(props) {
    this.state.props = props
    this.loadFromStorage(props)

    return View(
      {
        style: {
          padding: '12px 20px'
        }
      },
      [
        TextInput({
          label: gettext('backendUrl'),
          value: this.state.backendUrl,
          subStyle: { fontSize: '14px' },
          onChange: (val) => {
            props.settingsStorage.setItem(STORAGE_KEYS.BACKEND_URL, val || '')
            this.state.backendUrl = val
          }
        }),
        View({ style: { height: '12px' } }, []),
        TextInput({
          label: gettext('appApiKey'),
          value: this.state.appApiKey,
          subStyle: { fontSize: '14px' },
          onChange: (val) => {
            props.settingsStorage.setItem(STORAGE_KEYS.APP_API_KEY, val || '')
            this.state.appApiKey = val
          }
        }),
        View({ style: { height: '12px' } }, []),
        TextInput({
          label: gettext('userId'),
          value: this.state.userId,
          subStyle: { fontSize: '14px' },
          onChange: (val) => {
            props.settingsStorage.setItem(STORAGE_KEYS.USER_ID, val || 'mvp-user')
            this.state.userId = val
          }
        })
      ]
    )
  }
})
