import { createApp } from 'vue';
import Vant from 'vant';
import 'vant/lib/index.css';
import './assets/tokens.css';
import App from './App.vue';

const app = createApp(App);
app.use(Vant);
app.mount('#app');
