# Script delle segnalazioni

`Code.gs` riceve ciò che la pagina [`/segnala`](../segnala.html) invia e lo spedisce per email a
**klimmeckguide@gmail.com**, con gli screenshot allegati. Gira su Google Apps Script, sullo stesso account.
Questa cartella non viene pubblicata sul sito (inizia con `_`).

## Prima attivazione

1. Apri <https://script.google.com> con l'account klimmeckguide@gmail.com e scegli **Nuovo progetto**.
2. Dai un nome al progetto (per esempio «Segnalazioni Guida di Klimmeck»).
3. Cancella il contenuto di `Codice.gs`, incolla quello di `Code.gs` e salva.
4. Nel menu delle funzioni scegli `provaInvio` e premi **Esegui**: Google chiede il consenso a spedire email
   (**Rivedi autorizzazioni** → account → **Avanzate** → **Vai al progetto** → **Consenti**). Arriva una mail di prova.
5. **Esegui il deployment** → **Nuovo deployment** → tipo **Applicazione web** → «Esegui come: **Me**»,
   «Utenti autorizzati ad accedere: **Chiunque**» → **Esegui il deployment**.
6. Copia l'**URL dell'applicazione web** (finisce con `/exec`) nella costante `ENDPOINT` di `segnala.html`.

## Aggiornare lo script

Incolla il nuovo `Code.gs`, salva, poi **Esegui il deployment** → **Gestisci deployment** → matita →
«Versione: **Nuova versione**» → **Esegui il deployment**. L'indirizzo resta lo stesso.

## Limiti

- Al massimo 60 segnalazioni al giorno (`DAILY_REPORT_CAP`): oltre, la pagina propone di scrivere una mail.
- Al massimo 4 screenshot JPEG da 3 MB l'uno: la pagina li rimpicciolisce prima di inviarli.
