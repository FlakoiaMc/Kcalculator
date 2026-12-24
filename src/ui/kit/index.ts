/**
 * Le kit d'écran. Pour le voir : `npm run dev`, puis /kcalculator/src/ui/gallery/ (`?tab=progress` : chaque composant,
 * `?text=200` : en grand texte). Les modèles à suivre, dans src/ui/gallery/ : DemoHome (onglet), DemoAdd (feuille),
 * DemoEntry (écran poussé, champs, lignes à balayer et éditeur), DemoForms (fiche et cibles).
 *
 * Un onglet est un Page, un écran poussé un Screen, une feuille un Sheet. Leurs blocs s'espacent tout seuls : aucune
 * marge à poser. Un groupe a son titre dans Section ; Row, ActionRow et les champs vont dans List.
 *
 *   <Screen title="Cibles">
 *     <List>
 *       <NumberField label="Calories" unit="kcal" integer {...TARGET_LIMITS.kcal} value={kcal} onChange={setKcal} />
 *     </List>
 *     <Button tone="primary" wide disabled={!!help} onPress={save}>Enregistrer</Button>
 *   </Screen>
 *
 * Les nombres du jour : Hero, StatRow et StatCard, Gauge, Pages. Modèle : src/ui/screens/Home.tsx ; langage : doc/plans/visuel.md.
 *
 * - Un seul bouton `primary` par écran : l'orange dit « c'est ici ».
 * - Row : `menu` donne le bouton ⋯ et l'appui long ; `onDelete`, le balayage, et « Supprimer » à la fin du menu.
 * - Un champ montre aussitôt ce qui est tapé. Son `onChange` peut rendre la promesse de write() : si l'écriture échoue,
 *   l'ancienne valeur revient. `optional` : vidé, il devient null et montre « ? ».
 * - Menu, confirmation et calendrier sont déjà faits : openSheet({ name: 'menu' | 'confirm' | 'calendar', … }).
 *
 * Autour : useLive, write (live.ts) ; push, back, openSheet, closeSheet, setDay, useNav (nav.ts) ; toast (toast.ts) ;
 * useFoods, foodsNow, useFoodsNote, writeFoods (foods.ts) ; useDraft (drafts.ts), qui garde une saisie interrompue (D4).
 *
 * Dans les essais : ⋯ s'appelle « Plus : {titre} » ; pour le + d'un compteur, cherche « Plus » avec `exact: true`.
 */
export { Badge, dayStatusLabel, StateTag, StatusDot, type DayStatus } from './Badge.tsx';
export { Button, FloatingButton, IconButton } from './Button.tsx';
export { Calendar } from './Calendar.tsx';
export { Choice } from './Choice.tsx';
export { cx } from './cx.ts';
export { EmptyState } from './EmptyState.tsx';
export { DayField, FieldRow, NumberField, NumberInput, SearchField, SelectField, TextField, TimeField, TitleField, useEcho } from './Field.tsx';
export { Gauge, type Tone } from './Gauge.tsx';
export { Icon, type IconName } from './Icon.tsx';
export { ActionRow, Card, List, Medallion, Row, Section } from './List.tsx';
export { MacroBar, MacroDot, MacroDots, MacroIcons, MacroRow, MACROS, type Macro } from './Macros.tsx';
export { BigNumber, Ring } from './Ring.tsx';
export { Pages } from './Pages.tsx';
export { Page, Screen } from './Screen.tsx';
export { Segments } from './Segments.tsx';
export { Sheet } from './Sheet.tsx';
export { Hero, Panel, StatCard, StatRow } from './Stats.tsx';
export { Stepper, StepperField } from './Stepper.tsx';
export { WeekStrip, type DayRing } from './WeekStrip.tsx';
