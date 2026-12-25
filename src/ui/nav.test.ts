import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';
import { back, closeSheet, goTab, openSheet, push, setDay, startNav, useNav, moment } from './nav.ts';

/** L'histoire d'un navigateur : `go` répond plus tard, `pushState` efface ce qui suit. */
class FakeWindow extends EventTarget {
  entries: unknown[] = [null];
  index = 0;
  document = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  history = (() => {
    const self = this;
    return {
      get state() {
        return self.entries[self.index];
      },
      pushState: (state: unknown) => {
        self.entries.splice(++self.index, Infinity, state);
      },
      go: (n: number) => setTimeout(() => self.travel(n), 1),
    };
  })();

  /** Ce que fait le geste retour d'iOS : l'histoire bouge d'abord, la page l'apprend ensuite. */
  travel(n: number) {
    if (this.entries[this.index + n] === undefined) return;
    this.index += n;
    this.dispatchEvent(Object.assign(new Event('popstate'), { state: this.entries[this.index] }));
  }
}

/** Plusieurs tours d'horloge, l'un après l'autre : chaque `go` a répondu, même sur une machine chargée. */
const rest = async () => {
  for (let turn = 0; turn < 8; turn++) await new Promise((resolve) => setTimeout(resolve, 2));
};
const names = () => useNav.getState().layers.map((layer) => (layer.kind === 'screen' ? layer.screen.name : layer.sheet.name));

let page: FakeWindow;
let stop = () => {};
beforeEach(() => {
  stop();
  useNav.setState(useNav.getInitialState(), true);
  page = new FakeWindow();
  stop = startNav(page as unknown as Window);
});

test('nav : chaque écran ou feuille ajoute une page à l’histoire, le geste retour la retire', async () => {
  push({ name: 'entry', entryId: 5 });
  await rest();
  openSheet({ name: 'add', entryId: 5 });
  await rest();
  assert.deepEqual(names(), ['entry', 'add']);
  assert.equal(page.index, 2);

  page.travel(-1);
  assert.deepEqual(names(), ['entry'], 'la feuille se ferme, l’écran reste');
  page.travel(-1);
  assert.deepEqual(names(), []);
  await rest();
  assert.equal(page.index, 0);
});

test('nav : « Retour » deux fois de suite retire deux écrans, et l’histoire suit', async () => {
  push({ name: 'entry', entryId: 5 });
  push({ name: 'targets' });
  await rest();
  assert.equal(page.index, 2);
  back();
  back();
  assert.deepEqual(names(), [], 'l’écran répond sans attendre le navigateur');
  await rest();
  assert.equal(page.index, 0);
});

test('nav : deux gestes retour coup sur coup retirent deux écrans', async () => {
  push({ name: 'entry', entryId: 5 });
  openSheet({ name: 'add', entryId: 5 });
  await rest();
  assert.equal(page.index, 2);
  page.travel(-1);
  page.travel(-1);
  assert.deepEqual(names(), []);
  await rest();
  assert.equal(page.index, 0);
});

test('nav : des retours rapprochés ne font pas sortir de l’appli', async () => {
  page.entries = ['le site d’avant', null];
  page.index = 1;
  push({ name: 'entry', entryId: 5 });
  push({ name: 'targets' });
  await rest();
  assert.equal(page.index, 3);
  back();
  await Promise.resolve(); // le premier retour est parti, sans réponse encore
  back();
  await rest();
  assert.deepEqual(names(), []);
  assert.equal(page.index, 1);
});

test('nav : remonter de deux pages d’un coup ferme les deux écrans', async () => {
  push({ name: 'entry', entryId: 5 });
  openSheet({ name: 'add', entryId: 5 });
  await rest();
  page.travel(-2);
  assert.deepEqual(names(), []);
});

test('nav : ouvrir pendant qu’un retour est en route ne perd rien', async () => {
  push({ name: 'entry', entryId: 5 });
  await rest();
  back();
  await Promise.resolve(); // le navigateur a reçu l’ordre, pas encore répondu
  push({ name: 'targets' });
  await rest();
  assert.deepEqual(names(), ['targets']);
  assert.equal(page.index, 1);
  page.travel(-1);
  assert.deepEqual(names(), []);
});

test('nav : fermer la feuille puis pousser un écran dans le même geste n’ajoute qu’une page', async () => {
  openSheet({ name: 'add' });
  await rest();
  closeSheet();
  push({ name: 'entry', entryId: 9 });
  await rest();
  assert.deepEqual(names(), ['entry']);
  assert.equal(page.index, 1);
});

test('nav : le geste « page suivante » d’iOS ne rouvre pas un écran fermé', async () => {
  push({ name: 'targets' });
  await rest();
  back();
  await rest();
  assert.equal(page.entries.length, 2, 'le navigateur garde la page quittée');
  page.travel(1);
  await rest();
  assert.deepEqual(names(), []);
  assert.equal(page.index, 0);
});

test('nav : closeSheet ferme la feuille du dessus et ce qui la couvre, jamais l’écran du dessous', () => {
  push({ name: 'entry', entryId: 5 });
  openSheet({ name: 'add', entryId: 5 });
  push({ name: 'food', seedName: 'quinoua' });
  closeSheet();
  assert.deepEqual(names(), ['entry']);
  closeSheet();
  assert.deepEqual(names(), ['entry'], 'sans feuille, rien ne se ferme');
});

test('nav : un double toucher n’empile pas deux fois le même écran, il le met à jour', () => {
  push({ name: 'entry', entryId: 5 });
  const [first] = useNav.getState().layers;
  push({ name: 'entry', entryId: 5, lineId: 3 });
  assert.equal(useNav.getState().layers.length, 1);
  assert.deepEqual(useNav.getState().layers[0], { ...first, screen: { name: 'entry', entryId: 5, lineId: 3 } });
  push({ name: 'entry', entryId: 6 });
  assert.equal(useNav.getState().layers.length, 2, 'une autre entrée est un autre écran');
});

test('J5 la feuille d’ajout ouverte apprend l’entrée née du premier aliment, sans se rouvrir', () => {
  openSheet({ name: 'add' });
  const [sheet] = useNav.getState().layers;
  openSheet({ name: 'add', entryId: 12 });
  assert.deepEqual(useNav.getState().layers, [{ ...sheet, sheet: { name: 'add', entryId: 12 } }]);
});

test('nav : changer d’onglet ferme tout ce qui le couvre', async () => {
  openSheet({ name: 'add' });
  await rest();
  goTab('settings');
  await rest();
  assert.deepEqual(names(), []);
  assert.equal(useNav.getState().tab, 'settings');
  assert.equal(page.index, 0);
});

test('nav : seul le geste retour, déjà animé par iOS, se passe d’animation', async () => {
  push({ name: 'targets' });
  await rest();
  back();
  assert.equal(useNav.getState().instant, false);
  await rest();
  push({ name: 'targets' });
  await rest();
  page.travel(-1);
  assert.equal(useNav.getState().instant, true);
});

test('nav : une page rechargée au milieu d’une feuille repart d’une histoire propre', async () => {
  openSheet({ name: 'add' });
  await rest();
  stop();
  useNav.setState(useNav.getInitialState(), true); // l’appli redémarre, l’histoire du navigateur reste
  stop = startNav(page as unknown as Window);
  push({ name: 'targets' });
  await rest();
  page.travel(-1);
  await rest();
  assert.deepEqual(names(), []);
  push({ name: 'targets' });
  await rest();
  assert.deepEqual(names(), ['targets']);
});

test('J5 un nouveau jour : la feuille d’ajout restée ouverte ne complète plus l’entrée d’hier', (t) => {
  t.after(() => mock.timers.reset());
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-24T22:00:00') });
  stop();
  stop = startNav(page as unknown as Window);
  openSheet({ name: 'add', section: 'dinner', entryId: 12 });
  at('2026-12-25T08:00:00');
  show();
  const sheets = useNav.getState().layers.map((layer) => layer.kind === 'sheet' && layer.sheet);
  assert.deepEqual(sheets, [{ name: 'add', section: 'breakfast' }]); // la section du matin qui vient (J31)

  push({ name: 'entry', entryId: 12 });
  openSheet({ name: 'add', entryId: 12 });
  at('2026-12-26T08:00:00');
  show();
  const top = useNav.getState().layers.at(-1);
  assert.deepEqual(top?.kind === 'sheet' && top.sheet, { name: 'add', entryId: 12 }, 'ouverte depuis l’entrée, elle la complète');
});

const at = (iso: string) => mock.timers.setTime(Date.parse(iso));
const show = () => page.document.dispatchEvent(new Event('visibilitychange'));

test('D5 au retour au premier plan, un nouveau jour ramène à aujourd’hui ; le même jour ne bouge pas', (t) => {
  t.after(() => mock.timers.reset());
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-31T20:00:00') });
  stop();
  stop = startNav(page as unknown as Window);
  assert.equal(useNav.getState().today, '2026-12-31');
  setDay('2026-12-20');
  at('2026-12-31T23:59:00');
  show();
  assert.equal(useNav.getState().day, '2026-12-20');
  at('2027-01-01T00:01:00');
  show();
  assert.deepEqual([useNav.getState().day, useNav.getState().today], ['2027-01-01', '2027-01-01']);
});

test('D5 passer minuit sans quitter l’appli : « aujourd’hui » suit au geste suivant, le jour affiché reste', (t) => {
  t.after(() => mock.timers.reset());
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-24T23:58:00') });
  stop();
  stop = startNav(page as unknown as Window);
  at('2026-12-25T00:02:00');
  openSheet({ name: 'add' });
  assert.deepEqual([useNav.getState().day, useNav.getState().today], ['2026-12-24', '2026-12-25']);
  show();
  assert.equal(useNav.getState().day, '2026-12-25', 'le retour au premier plan, lui, change de jour');
});

test('J15 un double toucher ne traverse pas la feuille qui se ferme : au même endroit, pendant 400 ms, pas au clavier', async () => {
  const reached: number[] = [];
  // Le toucher passe d'abord par la fenêtre, en capture ; avalé, il n'arrive pas plus loin.
  const tap = (x: number, detail = 1) => {
    const event = Object.assign(new Event('click', { cancelable: true }), { clientX: x, clientY: 300, detail });
    page.dispatchEvent(event);
    if (!event.defaultPrevented) reached.push(x);
  };
  tap(100);
  closeSheet();
  tap(110);
  tap(100);
  assert.deepEqual(reached, [100], 'même un triple toucher');
  tap(100, 0);
  tap(200);
  assert.deepEqual(reached, [100, 100, 200], 'le clavier et un autre bouton passent');
  closeSheet();
  await new Promise((resolve) => setTimeout(resolve, 420));
  tap(200);
  assert.deepEqual(reached, [100, 100, 200, 200]);
});

test('J15 le doigt se reconnaît quand il se pose, même si son clic se dit de souris, comme dans WebKit ; la souris, elle, clique deux fois', () => {
  const reached: string[] = [];
  const tap = (pointerType: string) => {
    page.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerType }));
    const event = Object.assign(new Event('click', { cancelable: true }), { clientX: 100, clientY: 300, detail: 1, pointerType: 'mouse' });
    page.dispatchEvent(event);
    if (!event.defaultPrevented) reached.push(pointerType);
  };
  tap('touch');
  closeSheet();
  tap('touch');
  assert.deepEqual(reached, ['touch']);
  tap('mouse');
  assert.deepEqual(reached, ['touch', 'mouse']);
});

test('J31 où et quand naît une entrée : le jour affiché, la section de la feuille, à son heure', (t) => {
  t.after(() => mock.timers.reset());
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-24T14:32:00') });
  useNav.setState({ layers: [], day: '2026-12-23' });
  assert.deepEqual(moment(), { day: '2026-12-23', time: '14:32' });
  openSheet({ name: 'add', section: 'breakfast' });
  assert.deepEqual(moment(), { day: '2026-12-23', time: '08:00' });
  push({ name: 'scanner' }); // il couvre la feuille : ce qu'il ajoute lui appartient
  assert.deepEqual(moment(), { day: '2026-12-23', time: '08:00' });
  openSheet({ name: 'add', section: 'lunch' });
  assert.deepEqual(moment(), { day: '2026-12-23', time: '14:32' });
});
