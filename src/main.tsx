import { render } from 'preact'
import { App } from './ui/App'
import { applyLocale, initialLocale } from './ui/util'
import '@fontsource-variable/instrument-sans'
import './styles.css'

applyLocale(initialLocale())
render(<App />, document.getElementById('app')!)
