/// <reference types="vite-plugin-pwa/vanillajs" />
import { boot } from './boot/boot.tsx';
import { mustInstall, showInstall } from './boot/install.tsx';
import { App } from './ui/App.tsx';
import { startUpdates } from './ui/update.tsx';

if (mustInstall(window)) showInstall();
else {
  startUpdates();
  void boot(App);
}
