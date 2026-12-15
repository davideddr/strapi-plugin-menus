# Roadmap

Punti della roadmap del plugin originale (Localization, RBAC, Drag and drop, `url` via relazione, Restore deleted items), con i passi per implementarli nel plugin Strapi 5 attuale. Il ripristino degli item eliminati e il drag and drop sono usciti nella 1.2.0 (drag and drop dalla 1.1.0), Draft & Publish e localizzazione nella 1.3.0; RBAC è fatto in parte e resta da fare `url` tramite relazione.

## Ordine consigliato (dal più semplice al più complesso)

| #   | Punto                                                   | Stato                                     | Difficoltà | Dove si lavora                        |
| --- | ------------------------------------------------------- | ----------------------------------------- | ---------- | ------------------------------------- |
| 1   | Ripristino degli item eliminati (prima del salvataggio) | fatto in 1.2.0 (manca la notifica "Undo") | bassa      | solo admin                            |
| 1b  | Draft & Publish dei menu (estende il punto 1)           | fatto in 1.3.0 (da provare su app reale)  | medio-alta | server + admin + migrazione           |
| 2   | Drag and drop degli item                                | fatto in 1.1.0 (manca indent/outdent)     | media      | solo admin                            |
| 3   | Valorizzare `url` tramite relazione                     | da fare                                   | media      | server (+ un suggerimento nell'admin) |
| 4   | RBAC: condizioni (es. "is creator")                     | fatto in parte                            | media      | server + admin                        |
| 5   | Localizzazione (i18n)                                   | fatto in 1.3.0 (da provare su app reale)  | alta       | server + admin + migrazione           |

Convenzioni comuni: la logica pura va in `admin/src/utils/*.ts` o `server/src/utils/*.ts`, con test vitest in `__tests__/`. Le nuove stringhe vanno in `admin/src/translations/*.json` (almeno `en`, poi `it`, `es`, `fr`, `ru`). Aggiornare `README.md` e `CHANGELOG.md`. Prima di ogni PR vanno eseguiti `npm run lint`, `npm run test:ts:front`, `npm run test:ts:back`, `npm test` e `npm run build && npm run verify`.

## 1. Ripristino degli item eliminati (prima del salvataggio)

**Stato:** fatto. Sono implementati i passi 1, 2, 3 e 5; resta da fare l'opzionale 4 (notifica con "Undo"). L'elenco si svuota quando cambiano gli `initialValues` del form, cioè dopo il `resetForm` del salvataggio.

**Obiettivo:** un item eliminato nell'editor, insieme ai suoi figli, si può ripristinare finché il menu non viene salvato.

**Stato attuale:** `removeItem` (`admin/src/utils/tree.ts`) scarta l'item e i suoi discendenti. `MenuItemsManager.handleRemove` (`admin/src/components/MenuItemsManager.tsx`) aggiorna `items` e l'eliminazione diventa definitiva al submit, tramite `planItemsSync` → `toDelete` (`server/src/utils/items.ts`). Nessun intervento sul server: se un item viene ripristinato, rientra nel payload e `planItemsSync` lo tratta come un item esistente.

**Implementazione:**

1. `admin/src/utils/tree.ts`
   - Aggiungere `export interface RemovedEntry { key: string; items: MenuItemValue[]; parentKey: string | null; removedAt: number }`.
   - Aggiungere `extractSubtree(items, key): MenuItemValue[]`, che restituisce l'item con tutti i discendenti (riusa `getDescendantKeys`).
   - Aggiungere `restoreItems(items, entry): MenuItemValue[]`, che segue queste regole:
     - se `entry.parentKey` non esiste più in `items` (per esempio perché anche il padre è stato eliminato), la radice ripristinata diventa root (`parent: null`);
     - la radice ripristinata prende `order = getChildren(items, parent).length`, cioè va in coda;
     - i discendenti mantengono `parent` e `order` originali;
     - il sottoalbero si scarta se una sua chiave è già presente in `items`, per evitare duplicati.
2. `MenuItemsManager.tsx`
   - Aggiungere lo stato `const [removed, setRemoved] = React.useState<RemovedEntry[]>([])`.
   - In `handleRemove`: prima di chiamare `removeItem`, salvare `{ key, items: extractSubtree(items, key), parentKey: item.parent, removedAt: Date.now() }`.
   - Aggiungere `handleRestore(entry)`, che esegue `setItems(restoreItems(items, entry))`, toglie l'entry da `removed` e seleziona l'item ripristinato con `setActiveKey`.
   - Svuotare `removed` quando il form viene resettato. Le condizioni sono due: dopo un salvataggio `EditPage` chiama `resetForm`, e il form usa `key` per mode/documentId. Si può usare un `useEffect` su `initialValues` letto con `useForm('…', s => s.initialValues)`, oppure si può passare una prop `resetKey`.
   - Gli item eliminati si possono ripristinare solo prima del salvataggio. Se la pagina viene lasciata senza salvare, `Blocker` gestisce già l'avviso.
3. Nuovo componente `admin/src/components/RemovedItems.tsx`: un elenco compatto sotto l'albero, con titolo "Deleted items (n)". Per ogni entry mostra il titolo della radice, il numero di sotto-item e un `IconButton` con l'icona `ArrowClockwise` e la label "Restore". In alternativa si può usare `Accordion` del design system.
4. Opzionale: dopo un'eliminazione, mostrare una notifica con `toggleNotification` e un'azione "Undo" che ripristina l'ultima entry.
5. Traduzioni: `ui.removed.title`, `ui.restore.menuItem`, `ui.removed.count`.

**Test:** `admin/src/utils/__tests__/tree.test.ts`, con questi casi: ripristino in coda, ripristino di un figlio il cui padre è stato eliminato (diventa root), niente duplicati, ordine dei discendenti invariato.

## 1b. Draft & Publish dei menu

**Obiettivo:** usare il Draft & Publish di Strapi 5 per i menu.

- **Salva** scrive solo la bozza.
- **Pubblica** rende la bozza visibile alla Content API.
- **Scarta modifiche** riporta la bozza alla versione pubblicata, compresi gli item eliminati.

Estende il punto 1: finché non si pubblica, un item eliminato e salvato resta recuperabile, perché la versione pubblicata lo contiene ancora. Il punto 1 resta utile per annullare un'eliminazione prima di salvare.

**Stato:** fatto, rilasciato nella 1.3.0 (opzione `draftAndPublish`, default `false`; PR #5). Manca la prova su un'app Strapi reale (vedi **Test**). Verifiche fatte sui sorgenti di `@strapi/core` 5.55.1, scelte e differenze dal piano:

- **Schema condizionale (verificato):** i content type dei plugin sono nel registry prima di `register` (`modules.load()`), e `strapi.contentType(uid)` restituisce l'oggetto vivo; i modelli del DB vengono costruiti in `bootstrap`. Impostare `options.draftAndPublish = true` in `register` è quindi efficace, ed è salvato nello schema in `strapi_core_store_settings`.
- **Dati esistenti (verificato):** con D&P disattivato ogni riga ha `published_at` valorizzato (anche i dati migrati da Strapi 4, migrazione `5.0.0-04-published-at`). All'attivazione Strapi (hook `afterSync`, `migrations/draft-publish`) clona ogni entry pubblicata in una bozza con `discardDraft`, a blocchi con concorrenza 10. Le versioni pubblicate non vengono toccate, quindi menu e item restano visibili alla Content API. Le bozze però possono perdere `parent`/`root_menu` se un item è clonato prima dell'entry a cui punta: il plugin rileva l'attivazione con lo stesso confronto di schemi (hook `afterSync`) e in `bootstrap` ricostruisce le bozze di ogni menu con il proprio `discardDraft` (menu, poi item padri prima dei figli). Nessun flag salvato: gira solo all'avvio che attiva l'opzione; se fallisce su un menu lo logga e basta (la versione pubblicata è intatta, "Scarta modifiche" ricostruisce la bozza).
- **Relazione `parent` alla pubblicazione (verificato sul codice, da provare su DB):** `entries.publish` traduce le relazioni nella versione pubblicata del target con `allowMissingId`, quindi un target non pubblicato viene scartato in silenzio. Per questo si pubblica prima il menu (per `root_menu`) e poi gli item in ordine topologico. Dalla 5.x recente Strapi preserva anche le relazioni autoreferenziali (`self-referential-relations`), ma l'ordine resta necessario sulle versioni precedenti.
- **Eliminazione di un item dalla bozza:** il Document Service non può cancellare solo la bozza (`delete` con `status: 'draft'` lancia errore), quindi la riga bozza è cancellata con `strapi.db.query().delete` se esiste una versione pubblicata; altrimenti si usa `documents().delete`.
- **Stato:** `meta: { status, publishedAt }` invece di `hasUnpublishedChanges`. `modified` se il menu o un item ha `updatedAt` successivo alla versione pubblicata (stessa regola del content manager) o se gli item pubblicati e in bozza sono diversi.
- **Content API:** invece di `?publish=true` si usa `status=published` su `POST`/`PUT`, come nei controller core di Strapi 5.
- **Parametri comuni:** tutte le chiamate al Document Service passano per `getDocumentParams` (`server/src/utils/document-params.ts`), che non aggiunge nulla con l'opzione disattivata. Con il punto 5 (i18n) aggiunge anche `locale`.

**Stato attuale:** in entrambi gli schemi (`server/src/content-types/menu/schema.ts`, `server/src/content-types/menu-item/schema.ts`) c'è `draftAndPublish: false`. Gli item sono documenti separati collegati con `root_menu` e `parent`, quindi il `publish` standard del menu non basta: gli item vanno pubblicati e rimossi dalla pubblicazione insieme al menu.

**Configurazione:** aggiungere `draftAndPublish: boolean`, con default `false`, in `server/src/config/index.ts` (tipo, `defaultConfig`, `validateConfig`) e in `admin/src/types.ts`. È un'opzione per non cambiare il comportamento a chi aggiorna, come `i18n` nel punto 5.

**Implementazione server:**

1. **Schema condizionale.** In `server/src/register.ts`, se `config.draftAndPublish === true`, impostare `options.draftAndPublish = true` su `menu` e `menu-item` prima della registrazione. È lo stesso meccanismo del punto 5 e va verificato con la strapi-docs MCP.
2. **Migrazione dei dati esistenti.** Va verificato cosa fa Strapi 5 quando si attiva il Draft & Publish su un content type che contiene già dei dati. In teoria le righe esistenti diventano pubblicate e viene creata la bozza. Se non succede, aggiungere in `bootstrap` una migrazione una tantum che pubblichi i menu esistenti e i loro item.
3. **Bozza come unico stato modificabile.** In `server/src/services/menu.ts` e `server/src/services/menu-item.ts`:
   - `create`/`update`/`syncItems`/`findByMenu` lavorano solo sulla bozza, con `status: 'draft'` esplicito nelle chiamate `strapi.documents(...)`;
   - con il Draft & Publish attivo, `planItemsSync` non cambia, perché calcola le differenze rispetto agli item in bozza.
4. **Nuovi metodi in `server/src/services/menu.ts`**, ognuno in una sola `strapi.db.transaction`:
   - `publish(documentId)`:
     1. leggere gli item in bozza del menu con `parent` popolato;
     2. pubblicarli in ordine topologico, prima i padri. Si può estrarre la parte di ordinamento di `planItemsSync` (`server/src/utils/items.ts`) in una funzione riutilizzabile, per esempio `sortParentsFirst`;
     3. trovare gli item pubblicati del menu (`status: 'published'`) che non sono più nella bozza, togliere la loro pubblicazione e cancellarli;
     4. pubblicare il menu con `strapi.documents(UID_MENU).publish({ documentId })`;
   - `unpublish(documentId)`: toglie la pubblicazione al menu e a tutti i suoi item, che restano in bozza;
   - `discardDraft(documentId)`: esegue `discardDraft` sul menu e sugli item pubblicati, cancella gli item che esistono solo in bozza e riporta ogni bozza alla versione pubblicata;
   - `delete`: non cambia, perché `strapi.documents().delete` senza `status` cancella entrambe le versioni.
5. **Relazione `parent` alla pubblicazione (da verificare).** Bisogna controllare che l'item pubblicato punti alla versione pubblicata del padre. Strapi 5 traduce le relazioni draft→published solo se il target è già pubblicato, per questo l'ordine topologico del passo 4 è necessario. Serve un test su DB reale: pubblicare un menu a 3 livelli e controllare `parent` nella risposta `GET /api/menus/:id?nested`.
6. **RBAC.** In `server/src/bootstrap.ts` registrare la nuova azione `publish` (`{ section: 'plugins', displayName: 'Publish', uid: 'publish', pluginName: PLUGIN_ID }`), e aggiungere `ACTIONS.publish` in `server/src/constants.ts` e `PERMISSIONS.publish` in `admin/src/constants.ts`.
7. **Rotte admin** (`server/src/routes/admin/index.ts`), da dichiarare prima di `/:documentId`:
   - `POST /:documentId/publish` → `admin.publish`, permesso `can(ACTIONS.publish)`;
   - `POST /:documentId/unpublish` → `admin.unpublish`, permesso `can(ACTIONS.publish)`;
   - `POST /:documentId/discard` → `admin.discardDraft`, permesso `can(ACTIONS.update)`.
8. **Controller admin** (`server/src/controllers/admin.ts`):
   - `findOne` restituisce la bozza e in più una sezione `meta` con `publishedAt` della versione pubblicata e `hasUnpublishedChanges`. Ci sono modifiche non pubblicate se `updatedAt` della bozza è successivo a `publishedAt`, oppure se la versione pubblicata non esiste;
   - `find` aggiunge a ogni riga `status: 'draft' | 'published' | 'modified'`.
9. **Content API** (`server/src/controllers/menu.ts`): `status` è già un parametro valido e arriva a `find`/`findOne` del core tramite `sanitizeQuery`. Di default viene restituita la versione pubblicata. I menu mai pubblicati non vengono restituiti, e questo va scritto nel README. Nel `create`/`update` custom della Content API si scrive sempre sulla bozza. Opzionale: un parametro `?publish=true` per pubblicare subito.
10. **Documentazione OpenAPI:** in `server/src/services/documentation.ts`, aggiungere il parametro `status` a `GET /menus` e a `GET /menus/{id}`.

**Implementazione admin:**

1. In `admin/src/services/api.ts`, aggiungere le mutation `menusPublishMenu`, `menusUnpublishMenu` e `menusDiscardDraft`, che invalidano i tag `MenusMenu` (LIST + id).
2. `admin/src/pages/EditPage.tsx`:
   - leggere `useRBAC` anche per `PERMISSIONS.publish`;
   - accanto a **Salva** aggiungere un pulsante **Pubblica**, disabilitato se il form ha modifiche non salvate (`modified`) o se `hasUnpublishedChanges` è false;
   - aggiungere un menu secondario con **Rimuovi pubblicazione** e **Scarta modifiche**, entrambe confermate con `ConfirmDialog`. Dopo lo scarto, fare `resetForm` con i dati ricaricati;
   - nell'header mostrare un badge di stato (Bozza / Pubblicato / Modificato);
   - il clone crea sempre una bozza.
3. `admin/src/pages/ListPage.tsx`: aggiungere una colonna "Stato" con `Status`/`Badge` del design system.
4. Nascondere tutta la UI di pubblicazione se `config.draftAndPublish` è false. `/config` espone già la config.
5. Traduzioni: `ui.publish`, `ui.unpublish`, `ui.discard`, `ui.status.draft`, `ui.status.published`, `ui.status.modified`, `ui.published`, `ui.discarded`.

**Interazione con gli altri punti:**

- **Punto 1:** il ripristino locale resta per le modifiche non ancora salvate, e "Scarta modifiche" copre quelle salvate ma non pubblicate.
- **Punto 4 (RBAC con condizioni):** anche `publish` passa dal permissions manager, cioè si pubblicano solo i menu consentiti.
- **Punto 5 (i18n):** ogni lingua ha la sua bozza e la sua versione pubblicata, quindi tutte le chiamate vanno fatte con `locale` e `status`. Conviene implementare il punto 1b prima del punto 5.

**Test:**

- Unit test: estrarre `sortParentsFirst` da `planItemsSync` e testarla, con questi casi: ordine padri-figli e ciclo che deve essere rifiutato. `items.test.ts` deve restare verde.
- Unit test di `publish`/`discardDraft`, mockando `strapi.documents`, per verificare la sequenza delle chiamate e che gli item rimossi vengano tolti dalla pubblicazione.
- Verifica manuale su un'app Strapi:
  1. creare un menu a 3 livelli, salvare e controllare che `GET /api/menus?nested` non lo restituisca;
  2. pubblicarlo e controllare che l'albero sia corretto;
  3. eliminare un item e salvare: la Content API deve restituire ancora l'item, `?status=draft` no;
  4. usare "Scarta modifiche" e controllare che l'item ricompaia nell'editor;
  5. eliminare di nuovo l'item, pubblicare e controllare che sparisca anche dalla Content API;
  6. controllare che un utente senza l'azione `publish` non veda il pulsante e riceva 403 sulla rotta.

## 2. Drag and drop degli item

**Stato:** fatto. Sono implementati i passi 1, 2, 3 e 5; resta da fare l'opzionale 4 (indent/outdent da tastiera).

**Obiettivo:** trascinare un item per riordinarlo tra fratelli o spostarlo sotto un altro padre. Le frecce su/giù restano per l'accessibilità.

**Scelta della libreria:** `react-dnd` 16. L'admin di Strapi 5 monta già un `DndProvider` con `HTML5Backend` in `AuthenticatedLayout` (`node_modules/@strapi/admin/dist/admin/admin/src/layouts/AuthenticatedLayout.mjs`). Non bisogna montare un secondo provider: con due backend HTML5 compare l'errore "Cannot have two HTML5 backends". Serve la stessa istanza usata dall'admin, quindi:

- in `package.json` aggiungere `react-dnd` a `peerDependencies` (`^16.0.0`) e a `devDependencies` (`16.0.1`), la stessa versione di `@strapi/admin`;
- dopo `npm run build`, controllare che `react-dnd` resti esterno al bundle. `strapi-plugin build` esternalizza i peer.

**Implementazione:**

1. `admin/src/utils/tree.ts`, con le nuove funzioni pure:
   - `getSubtreeHeight(items, key): number`, l'altezza del sottoalbero (0 se l'item non ha figli);
   - `canMoveTo(items, key, newParentKey, maxDepth): boolean`, che restituisce false se `newParentKey` è `key` o un suo discendente, oppure se `maxDepth !== null` e `getDepth(newParent) + 1 + getSubtreeHeight(key) >= maxDepth`, considerando la root a profondità 0. Va controllato con la stessa semantica di `canAddChild` in `MenuItemsManager`;
   - `moveItemTo(items, key, newParentKey, index): MenuItemValue[]`, che cambia `parent`, inserisce l'item alla posizione `index` tra i nuovi fratelli e normalizza `order` sia per il vecchio sia per il nuovo padre (riusa `normalizeOrder`).
2. `admin/src/components/TreeMenuItem.tsx`
   - Aggiungere una maniglia di trascinamento (icona `Drag` di `@strapi/icons`), usata come `dragRef` in `useDrag({ type: 'menus.menu-item', item: { key } , canDrag: !disabled })`.
   - Usare `useDrop` sulla card: in `hover` calcolare la zona del puntatore. Nel 25% superiore l'item finisce "prima", nel 25% inferiore "dopo", al centro diventa figlio (solo se `canMoveTo`). Lo stato locale della zona serve a mostrare un indicatore: una linea sopra o sotto, oppure un bordo `primary600` quando l'item diventa figlio.
   - In `drop` chiamare `onDrop(dragKey, position)`.
   - Durante il trascinamento la card ha opacità ridotta (`collect: monitor.isDragging()`).
3. `MenuItemsManager.tsx`: aggiungere `handleDrop(dragKey, targetKey, position)`, che traduce la posizione in `(newParentKey, index)` e chiama `setItems(moveItemTo(...))` solo se `canMoveTo`. Passare la callback in `renderLevel`.
4. Opzionale: aggiungere i pulsanti "indent/outdent", che rendono l'item figlio del fratello precedente o fratello del padre usando `moveItemTo`. Servono anche per spostare gli item da tastiera.
5. Traduzioni: `ui.drag.menuItem`.

**Test:** `tree.test.ts` per `moveItemTo`, `canMoveTo` e `getSubtreeHeight`, con questi casi: drop dentro un proprio discendente, superamento di `maxDepth`, riordino con `order` contiguo. La verifica manuale in browser serve per il trascinamento vero e proprio.

## 3. Valorizzare `url` tramite relazione

**Obiettivo:** se un item è collegato a un contenuto (per esempio una relazione custom `page`), il suo `url` viene ricavato da un campo di quel contenuto (per esempio `slug`), così non si scrive a mano e non va disallineato.

**Scelta di design:** l'url si calcola in lettura, nella risposta della Content API, e non si salva nel database. Così, se lo slug della pagina cambia, il menu si aggiorna da solo. Il valore di `url` scritto a mano ha la precedenza.

**Configurazione** (`server/src/config/index.ts`):

```ts
urlRelations?: Array<{
  field: string;        // relation attribute of the menu item, e.g. 'page'
  template: string;     // e.g. '/{slug}' or '/{locale}/blog/{slug}'
}>;
```

- In `validateConfig`: `field` deve essere una stringa non vuota, `template` deve contenere almeno un segnaposto `{attr}`, e il valore deve essere un array.
- In `bootstrap.ts`, dove i modelli sono già caricati: se `field` non è un attributo relation del menu item, o è tra `MENU_ITEM_SYSTEM_RELATIONS`, stampare un warning e ignorare la voce.
- Aggiornare `admin/src/types.ts` (`PluginConfig`) e `server/src/config/__tests__/config.test.ts`.

**Implementazione server:**

1. Nuova utility pura `server/src/utils/url.ts`:
   - `getTemplateFields(template): string[]`, che estrae i nomi dei segnaposto;
   - `resolveTemplate(template, entry): string | null`, che restituisce null se manca un valore;
   - `applyRelationUrls(items, rules)`, che per ogni item con `url` vuoto usa la prima regola il cui `item[field]` è popolato (per una relazione to-many usa la prima entry) e imposta `url`. Deve gestire sia la forma piatta sia quella v4 (`attributes`/`data`), come fa `server/src/utils/nested.ts`.
2. Population: in `server/src/utils/populate.ts` aggiungere `withUrlRelations(params, rules)`, che aggiunge `items.populate[field] = { fields: getTemplateFields(template) }` unendolo alla population chiesta dal client, con la stessa logica di `withItemsParent`. `locale` è sempre disponibile se il target è localizzato. Se il client non ha chiesto quella relazione, dopo il calcolo va tolta dall'output, come avviene per `parent` con `hasParentPopulation`.
3. `server/src/controllers/menu.ts`: in `find` e `findOne`, dopo `sanitizeOutput` e prima di `serializeNested`, applicare `applyRelationUrls` a `data.items`. Attenzione: `sanitizeOutput` rispetta i permessi del ruolo Public/API token sul target. Se il ruolo non può leggere `api::page.page`, la relazione arriva vuota e `url` resta vuoto. Va scritto nel README.
4. Opzione `resolveUrl` in config (funzione `(item) => string | null`) per i casi complessi. Viene valutata solo sul server, perché le funzioni non arrivano all'admin: l'endpoint `/config` serializza in JSON.
5. Aggiornare `server/src/services/documentation.ts` se serve, perché `url` può essere calcolato.

**Implementazione admin (UX):**

- `admin/src/services/api.ts`/`/config` riceve già la config. In `TreeMenuItem.tsx`, se `url` è vuoto e l'item ha la relazione configurata, mostrare "→ {label della relazione}" al posto dell'url.
- `form.ts`: nessun cambiamento alla validazione, perché `url` è già opzionale.
- Opzionale: un hint sotto il campo URL ("Leave empty to use the linked Page").

**Test:** `server/src/utils/__tests__/url.test.ts` (template, forma v4, url manuale che ha la precedenza) e `populate.test.ts` (merge della population).

## 4. RBAC: condizioni (già fatto in parte)

**Stato attuale:** `server/src/bootstrap.ts` registra le azioni `read/create/update/delete` nella sezione `plugins`. Le rotte admin sono protette con `admin::hasPermissions` (`server/src/routes/admin/index.ts`) e la UI nasconde i pulsanti con `useRBAC` (`ListPage`, `EditPage`). Da qui in poi la roadmap riguarda solo i permessi fini.

**Obiettivo:** poter assegnare condizioni come "Is creator" (`admin::is-creator`) o condizioni custom, così un editor vede e modifica solo i propri menu.

**Implementazione:**

1. Campi creator: `createdBy`/`updatedBy` esistono nello schema, ma la Document Service non li valorizza. In `server/src/controllers/admin.ts`, in `create`, passare `data.createdBy = data.updatedBy = ctx.state.user.id`; in `update`, passare `data.updatedBy`. Verificare che `MENU_OMIT_KEYS` in `server/src/services/menu.ts` non li scarti: oggi li omette, quindi vanno passati come argomento separato.
2. `bootstrap.ts`: le azioni della sezione `plugins` accettano già le condizioni registrate (per esempio `admin::is-creator`), che compaiono nella UI Ruoli. Di solito non serve modificare la registrazione, ma va verificato con la strapi-docs MCP. Come riferimento, usare il codice di `@strapi/upload` (`plugin::upload.assets.update`), che applica le condizioni a un'azione di plugin con `subject: null`. Se serve, si può anche registrare una condizione custom con `strapi.service('admin::permission').conditionProvider.register(...)`.
3. Controlli nel controller admin, con lo stesso pattern di upload:
   ```ts
   const pm = strapi.service('admin::permission').createPermissionsManager({
     ability: ctx.state.userAbility,
     action: ACTIONS.read,
     model: UID_MENU,
   });
   ```
   - `find`: unire `pm.getQuery()` ai `filters` (sia `findMany` sia `count`);
   - `findOne`/`update`/`delete`: leggere il menu con `populate: { createdBy: true }` e, se `pm.isAllowed(entity)` è false, rispondere `ctx.forbidden()`;
   - `create`: nessun controllo sull'entità;
   - `searchRelations`, `uid/*`: invariati.
4. Admin: `ListPage` non cambia, perché riceve già solo i menu consentiti. `EditPage` deve gestire il 403 con `Page.NoPermissions` invece di `Page.Error`.
5. Opzionale: permessi a livello di campo (per esempio impedire la modifica di `slug`), più costosi da fare. Non consigliati per ora.

**Test/verifica:** aprire due utenti Editor con la condizione "Is creator". Ognuno deve vedere e modificare solo i propri menu, e una PUT diretta sul menu dell'altro deve restituire 403.

## 5. Localizzazione (i18n)

**Stato:** fatto, rilasciato nella 1.3.0 (opzione `i18n`, default `false`; PR #6). Le due opzioni si possono attivare insieme: il Draft & Publish lavora per lingua. Manca la prova su un'app Strapi reale (vedi **Test**).

Verifiche fatte sui sorgenti di Strapi 5.55 (`@strapi/core`, `@strapi/i18n`):

- I content type vengono registrati prima del lifecycle `register` e sincronizzati con il DB dopo: `register.ts` li modifica con `strapi.get('content-types').extend(...)`. Il plugin i18n (interno, registrato prima) ha già aggiunto `locale`/`localizations` come `private`: vanno resi pubblici (`server/src/utils/localize-schema.ts`).
- Un content type localizzato sincronizza su tutte le lingue gli attributi scalari senza `pluginOptions.i18n.localized: true` (relazioni e `uid` sono sempre localizzati): per questo tutti gli attributi vengono marcati come localizzati, salvo opt-out esplicito.
- Righe con `locale` null: la migrazione core `enableI18n` (hook `strapi::content-types.afterSync`) assegna la lingua di default quando lo schema salvato non era localizzato e il nuovo sì. Le relazioni restano, perché gli id non cambiano. In `bootstrap` c'è comunque una rete di sicurezza idempotente (`server/src/migrations/assign-default-locale.ts`). Disattivando l'opzione, la migrazione core `disableI18n` cancella le lingue diverse da quella di default.
- Unicità: il validatore core limita già alla lingua le verifiche di unicità; il plugin verifica lo slug con `count` + `locale`, e `generateUIDField` accetta `locale`.
- Relazioni: tra tipi localizzati la Document Service usa la lingua della sorgente (`getRelationTargetLocale`), quindi `root_menu` e `parent` collegano gli item del menu nella stessa lingua.
- `update` con una lingua non esistente crea quella lingua; `delete` senza `locale` cancella solo la lingua di default, con `*` tutte.

**Obiettivo:** avere menu diversi per lingua (`?locale=it`) con lo stesso `documentId`, gestiti dall'admin con un selettore di lingua.

**Scelta di design:** si localizzano sia `menu` sia `menu-item` (`pluginOptions.i18n.localized = true`). Ogni lingua del menu ha il suo albero di item. La Document Service di Strapi 5 collega le relazioni tra tipi localizzati nella stessa lingua. La funzione è attivabile da config (`i18n: boolean`, default `false`) per non cambiare il comportamento a chi aggiorna. Se è attivo anche il Draft & Publish (punto 1b), ogni lingua ha la sua bozza e la sua versione pubblicata.

**Implementazione server:**

1. Schema condizionale: in `server/src/register.ts`, se `strapi.plugin('i18n')` esiste e `config.i18n === true`, impostare `pluginOptions.i18n = { localized: true }` sui content type `menu` e `menu-item` (`strapi.plugin('menus').contentTypes`) **prima** che vengano registrati. Verificare con la strapi-docs MCP che mutare lo schema in `register` sia supportato. L'alternativa è tenere lo schema sempre localizzato: più semplice, ma cambia il comportamento a tutti.
2. Migrazione dei dati esistenti: quando si attiva la localizzazione su un content type già esistente, il plugin i18n di Strapi 5 assegna la lingua di default alle righe che hanno `locale` null (hook afterSync del plugin i18n). Va verificato su un DB con dei dati. Se non basta, aggiungere una migrazione in `bootstrap` che imposta `locale = defaultLocale` dove è null.
3. Propagazione di `locale`: passare `locale` in tutte le chiamate `strapi.documents(...)`:
   - `server/src/services/menu.ts`: `create`/`update`/`delete`/`findOne`, e `assertSlugAvailable(slug, excludeId, locale)`;
   - `server/src/services/menu-item.ts`: `findByMenu(menuDocumentId, locale)` (filtro + `locale`), `syncItems(..., locale)` (create/update/delete con `locale`), `deleteByMenu`. Cancellare una sola lingua (`delete` con `locale`) deve togliere solo gli item di quella lingua; con `locale: '*'` si cancellano tutte;
   - `server/src/services/uid.ts`: `checkAvailability` con filtro `locale`, perché lo slug è unico per lingua. Anche `generateUIDField` va chiamato con `locale`.
4. Controller admin (`server/src/controllers/admin.ts`): leggere `ctx.query.locale` in tutte le azioni e passarlo ai servizi. `find` restituisce i menu della lingua scelta. Aggiungere un campo `localizations` (`[{ locale, documentId }]`) per sapere quali lingue esistono già.
5. Content API (`server/src/controllers/menu.ts`): `locale` è già un parametro valido della query e passa da `sanitizeQuery` alla Document Service del core. Serve solo passarlo a `create`/`update`/`delete` custom del service. `planItemsSync` ignora già `locale`/`localizations` (`TIMESTAMP_KEYS` in `server/src/utils/items.ts`).
6. `server/src/services/documentation.ts`: aggiungere il parametro `locale` a tutte le rotte.

**Implementazione admin:**

1. `admin/src/services/api.ts`: aggiungere `locale` come parametro in tutte le query e mutation, e un endpoint per le lingue (`GET /i18n/locales`, già esposto dal plugin i18n).
2. `ListPage.tsx`: aggiungere un selettore di lingua in `Layouts.Action` (`SingleSelect`) che scrive `?locale=` con `useQueryParams`. La lista mostra i menu di quella lingua, con una colonna/badge che indica le lingue disponibili.
3. `EditPage.tsx`:
   - leggere `locale` dalla query, usarlo nel caricamento e nel salvataggio, e metterlo nella `key` del `Form`;
   - aggiungere un selettore di lingua nell'header. Se la lingua scelta non esiste ancora, mostrare lo stato "crea questa lingua" (mode `create` con lo stesso `documentId`: `PUT /:documentId?locale=xx` crea la nuova lingua);
   - aggiungere l'azione "Fill in from another locale", che carica il menu dall'altra lingua e usa `toCloneValues` (`admin/src/utils/form.ts`) per trasformare gli item in item nuovi, tenendo l'albero.
4. `RelationInput`/`/relations/:field`: passare `locale`, così le relazioni verso contenuti localizzati propongono le voci nella lingua corretta (filtro `locale` in `server/src/services/relations.ts`).
5. Nascondere tutta la UI di lingua se `config.i18n` è false o il plugin i18n non c'è: `/config` deve esporre `i18nEnabled`.
6. Traduzioni: `ui.locale`, `ui.locale.fill`, `ui.locale.missing`.

**Test:**

- `items.test.ts`: `planItemsSync` non cambia.
- Aggiungere test del servizio `uid` con `locale`, mockando `strapi.documents`.
- Verifica manuale su un'app Strapi con 2 lingue: creare un menu in `en`, creare la versione `it` con "fill from", controllare che `GET /api/menus/:id?locale=it&nested` restituisca l'albero `it`, cancellare solo `it` e controllare che `en` resti intatto.

## Verifica generale (per ogni punto)

1. Collegare il plugin a un'app Strapi 5 di test con `npm run watch:link` e ricostruire l'admin.
2. Eseguire in sequenza `npm run lint`, `npm run format`, `npm run test:ts:front`, `npm run test:ts:back`, `npm test` e `npm run build && npm run verify`.
3. Provare a mano nell'admin: creare, modificare e clonare un menu e controllare il salvataggio. Poi verificare `GET /api/menus?nested` e `?populate=*`.
4. Aggiornare `README.md` (sezioni Features, Configuration, API usage) e `CHANGELOG.md`.
