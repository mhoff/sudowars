import '@fontsource-variable/bricolage-grotesque/wght.css';
import '@fontsource/barlow-semi-condensed/latin-500.css';
import '@fontsource/barlow-semi-condensed/latin-600.css';
import { render } from 'preact';
import { App } from './ui/App';
import './ui/styles.css';
import './ui/theme';

render(<App />, document.getElementById('app')!);
