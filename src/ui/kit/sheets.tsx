import { closeSheet, useNav, type MenuAction, type Sheet as Opened } from '../nav.ts';
import { Button } from './Button.tsx';
import { Calendar } from './Calendar.tsx';
import { ActionRow, List } from './List.tsx';
import { Sheet } from './Sheet.tsx';
import styles from './sheets.module.css';

/** Les trois feuilles toutes faites : openSheet({ name: 'menu' | 'confirm' | 'calendar', … }) suffit. */
type Props<N extends Opened['name']> = Omit<Extract<Opened, { name: N }>, 'name'>;

/** Elle se ferme d'abord : l'action peut ouvrir autre chose. */
const then = (run: MenuAction['run']) => () => {
  closeSheet();
  run();
};

export function MenuSheet({ title, actions }: Props<'menu'>) {
  return (
    <Sheet title={title}>
      <List>
        {actions.map(({ label, icon, run }) => (
          <ActionRow key={label} label={label} icon={icon} onPress={then(run)} />
        ))}
      </List>
    </Sheet>
  );
}

export function ConfirmSheet({ title, text, action, run }: Props<'confirm'>) {
  return (
    <Sheet title={title}>
      {text && <p className={styles.text}>{text}</p>}
      <div className={styles.buttons}>
        <Button tone="primary" wide onPress={then(run)}>
          {action}
        </Button>
        <Button wide onPress={closeSheet}>
          Annuler
        </Button>
      </div>
    </Sheet>
  );
}

export function CalendarSheet({ day, pick }: Props<'calendar'>) {
  const today = useNav((state) => state.today);
  const choose = (picked: string) => then(() => pick(picked))();
  return (
    <Sheet title="Choisir un jour">
      <Calendar selected={[day]} today={today} onPick={choose} />
      {day !== today && (
        <Button wide onPress={() => choose(today)}>
          Aujourd'hui
        </Button>
      )}
    </Sheet>
  );
}
