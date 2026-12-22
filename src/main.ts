import './app.css';
import App from './App.svelte';
import { mount } from 'svelte';

const target = document.getElementById('app');
if (!target) throw new Error('#app not found');

mount(App, { target });

// Solo en desarrollo: expone los stores para preview.html (mock de Tauri en el navegador)
if (import.meta.env.DEV) {
  import('./lib/stores.js').then((m) => ((window as unknown as { __stores: unknown }).__stores = m));
}
