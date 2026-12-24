/// <reference types="vite-plugin-pwa/vanillajs" />
import { registerSW } from 'virtual:pwa-register';
import { boot } from './boot/boot.tsx';
import { App } from './ui/App.tsx';

// Hors ligne. Une nouvelle version s'installe derrière et attend que l'appli soit fermée (D11).
registerSW();
void boot(App);
