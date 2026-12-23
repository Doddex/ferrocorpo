# Ferrocorpo

App di allenamento in italiano per chi ha una sbarra, un tappetino e il proprio corpo.

- 203 esercizi animati da un atleta 3D anatomico che si ruota col dito: la pelle si apre sui muscoli veri che stanno lavorando
- Vista “Muscoli” con l’anatomia completa, e atlante interattivo di 15 gruppi muscolari: funzione, attacchi, consigli, esercizi
- Stima del recupero di ogni muscolo negli ultimi tre giorni
- Programma su misura da 2 a 6 giorni, con progressione automatica verso le varianti più difficili
- Allenamento guidato: conteggio, voce, recuperi, registrazione delle ripetizioni reali
- 14 programmi guidati da 4 a 8 settimane, dalla prima trazione al muscle-up
- Generatore: scegli muscoli, minuti, attrezzi e stile (serie, circuito, Tabata, EMOM, AMRAP)
- 26 allenamenti pronti, schede personali salvate, preferiti, modalità senza sbarra
- Alberi delle skill: muscle-up, front e back lever, planche, verticale, L-sit, un braccio, pistol
- Test dei massimali, Tabata, conteggio al tocco, record in diretta, mappa 3D dei muscoli allenati
- Immagine da condividere dopo ogni allenamento
- Sfide di 30 giorni, promemoria nel calendario, note personali, peso e vita
- Record, diario, andamento per esercizio, muscoli allenati, livelli e traguardi
- Ogni esercizio si salva come GIF
- Si installa sul telefono e funziona offline

## Avvio

Sito statico, senza compilazione né dipendenze da installare.

```
python3 -m http.server 8000
```

## Netlify

Su Netlify scegli **Add new project**, poi **Import an existing project**, e seleziona questo repository. `netlify.toml` contiene già tutto.

## File

| File | Contenuto |
| --- | --- |
| `corpo.js` | Modello 3D: pelle, mani, pantaloncini, muscoli e ossa |
| `motore.js` | Atleta 3D, pose, inquadrature, GIF |
| `anatomia.js` | Schede dell’atlante muscolare |
| `esercizi.js` | Catalogo, istruzioni, percorsi di progressione |
| `app.js` | Schermate, programma, allenamento, dati |
| `stile.css` | Grafica |
| `sw.js`, `manifest.webmanifest` | Uso offline e installazione |

I dati restano nel browser del dispositivo. Da Impostazioni si esportano e si importano.

three.js r128 è incluso con licenza MIT. I font Barlow sono inclusi con licenza OFL.

## Crediti del modello anatomico

- **Muscoli e ossa**: [BodyParts3D](https://lifesciencedb.jp/bp3d/), © The Database Center for Life Science, licenza [CC Attribution-Share Alike 2.1 Japan](https://creativecommons.org/licenses/by-sa/2.1/jp/deed.en). Selezionati, adattati alla posa, semplificati e animati. I dati dei muscoli dentro `corpo.js` restano sotto la stessa licenza.
- **Corpo**: maglia di base [MakeHuman](http://www.makehumancommunity.org/), CC0 1.0.

Gli script in `strumenti/` ricostruiscono `corpo.js` da quelle due fonti (mh, umano, bp, muscoli, adatta, cuoci).
