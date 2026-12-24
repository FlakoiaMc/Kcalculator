/// <reference types="vite-plugin-pwa/vanillajs" />
import { boot } from './boot/boot.tsx';
import { App } from './ui/App.tsx';
import { startUpdates } from './ui/update.tsx';

startUpdates();
void boot(App);
