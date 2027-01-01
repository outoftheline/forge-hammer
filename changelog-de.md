# Changelog

## Version 1.16.0
### Neu
- **Menü**: Alle nicht aktiven Module werden in einem neuen Menüpunkt angezeigt. Im neuen Menüpunkt kann man nach belieben sortieren und kategorisieren. Mit dem Stern fügt man die Module ins Hauptmenü hinzu bzw entfernt sie
- **Umbaumodus**: Pseudo-Flacher Modus! Die bisherige Karte legt sich jetzt direkt über die Gebäude und bewegt sich mit
- **Shop Helfer**: Man kann hier nun Einkauflisten anlegen, um besser planen zu können

### Update
- **Gebäude Effizienz**: Güter- und FP-Boosts werden umgerechnet in die dadurch produzierten Ressourcen in der Stadt. Dieser Modus kann in den Einstellungen der Effizienzberechnung umgestellt werden, wenn man lieber die alte Bewertung nutzen möchte
- **LG Levelkosten**: Bei den Freischaltkosten gibt es einen neuen Button mit dem man fehlende Güter kopieren kann
- **Performance**: Es wurden ein paar weitere Stellen für Lags verändert, deshalb hat die Infobox jetzt Seiten
- **GG Baukosten**: Über der Bauempfehlung werden jetzt die Countdowns benachbarter Sektoren angezeigt
- **Markt**: Neuer Filter für fehlende Güter innerhalb eines Zeitalters hinzugefügt
- **Profil**: Die durchschnittlich produzierte Anzahl von Spezialproduktionen-Abschließen-Kits wird jetzt auch bei anderen Spielern angezeigt

### Bugfixes
- **Gebäude Effizienz**: Für den Markusdom wurde der Güterboost nicht berechnet

---

## Version 1.15.0
### Neu
- **Verbündete**: Neuer Tab, der die Fähigkeiten aller Verbündeten für jede Seltenheit anzeigt. Man kann nach Fähigkeit, Name und Seltenheit filtern - Danke an Arklur!
- **Produktionsübersicht**: Die Boosts haben eine neue Spalte "Passiv", die anzeigt, wie viel ein Gebäude-Boost in deiner Stadt produziert

### Update
- **Verbündete**: Neue Filter und Sortiermöglichkeiten, kleines Facelift der Anzeige
- **Produktionsübersicht**: Aktuelle und gesamte Menge haben jetzt eigene Spalten, sodass man nach beiden sortieren kann
- **Gebäude Effizienz**: Boost-Multiplikatoren werden jetzt in anhand der Werte deiner Stadt berechnet und entsprechend bewertet
- **Gebäude Effizienz**: Güter des vorherigen, aktuellen und nächsten Zeitalters richten sich jetzt nach dem Zeitalter des Gebäudes statt nach deinem eigenen
- **Gildenmitglieder**: Für GEX, GG und QI kann man in den Einstellungen zwischen der letzten Runde und dem Durchschnitt aller beendeten Runden wählen
- **LG Rechner**: Die laufende Summe der eigenen FP ist jetzt standardmäßig ausgeblendet und kann in den Einstellungen wieder eingeschaltet werden
- **Performance**: Es wurden ein paar potenzielle Stellen für Lags geändert, u.a. kann die Anpassung der Spielfarben das Spiel verlangsamen und wurde deshalb einmalig zurückgesetzt

### Bugfixes
- **LG Levelkosten**: Fehlendes Ziellevel beim Zeus ergänzt
- **Stadtübersicht**: Gebäude, die auf neuen Erweiterungen platziert wurden, wurden nicht angezeigt (jetzt wirklich)
- **Boosts**: Prozentuale Boosts für die QI wurden nicht richtig angewendet

---

## Version 1.14.0
### Neu
- **Statistiken**: Es werden neue Daten erfasst: Eigene Boosts, sowie Kämpfe und Ranglistenpunkte aus der Gilde
- **Einstellungen**: Es gibt einen neuen Punkt "Datenverwaltung", wo man einstellen kann wie lange einzelne Daten gespeichert werden sollen
- **Einstellungen**: Letzte Änderungen können jetzt direkt in der Erweiterung eingesehen werden
- **Shop-Log**: Erfasst alle Käufe in den Item-Shops
- Die **Spanische Sprachversion** ist Dank Zelda-Sky jetzt aktuell - lieben Dank!

### Update
- **LG Rechner**: Die neue Funktion Plätze mit einem Klick zu "sichern" ist jetzt nicht mehr komplett versteckt
- **LG Level Kosten**: Bei einigen LG werden jetzt Reihen mit Prozentpunkt-Erhöhungen hervorgehoben
- **Profil**: Durchschnittliche SPA Produktion hinzugefügt
- **Stadtübersicht**: Die Augen neben manchen Kategorien wurden gegen einen Button unter der Liste getauscht und das zugehörige Fenster erweitert
- **Statistiken**: Auto-Helfen und GG-Münzen werden jetzt nach Typ zusammengefasst

### Bugfixes
- **Stadtübersicht**: Gebäude, die auf neuen Erweiterungen platziert wurden, wurden nicht angezeigt
- **LG Rechner**: Kupfer-BP wurden auf Beta nicht mehr angezeigt

---

## Version 1.13.0
### Neu
- Aussehen: Happy Holidays!
- Discord Webhooks für QI: Sende aktuell verfügbare Knoten oder den Status der wichtigsten Knoten mit zwei Klicks an deinen Discord-Server

### Update
- Discord Webhooks / GG: Man kann jetzt templates für einzelne und mehrere Sektoren seperat anlegen. Außerdem kann man nun direkt das Template auswählen anstatt es in den Einstellungen zu ändern, falls man mehrere hat. Zudem gibt es eine neue Variable: #progress falls der Sektor von anderen Gilden schon Fortschritt hat
- LG Levelkosten: Man kann jetzt die Freischaltkosten bis zu einem gewünschten Level direkt anzeigen und sie direkt mit dem Inventar vergleichen lassen
- LG Rechner: Wenn man auf die Zahl eines Platzes, der mit dem aktuell eingestellten Bonus als offen markiert ist, klickt, wird, sofern mindestens der Basiswert eingezahlt wurde, der Platz nun als belegt markiert

### Bugfixes
- LG Rechner: Für die Stufe 100 bis 101 von Gold-LG haben Plätze 6 und 7 gefehlt
- Bronze-Stufen von Gold-LG haben nicht den passenden Mäzenbonus genutzt

---

## Version 1.12.0
### New
- Gebäude Effizienz: Vergleiche Gebäudewerte aus anderen Zeitlatern von allen Gebäuden, die man downgraden kann
- Stadtplaner: Man kann jetzt Erweiterungen platzieren
- Daten-Migration: Es werden nun einmalig alle Daten vom FoE Helper kopiert, wenn es möglich ist, und dann werden nur noch eigene Daten gesammelt. Alte Datensätze können dann in den Einstellungen bei Daten Import/Export gelöscht werden. Damit wurde ein Problem behoben, das durch ein Update des Helfers entstanden ist.

### Updated
- Verbündete: Filter für Fragmente und UI Update - Danke an enricomg. Außerdem wurden die Summen am Ende der Liste gruppiert
- gebäude-Effizienz: Neue Filter für Straßenanbindung, Verbündetenräume und SPA-deaktivert - außerdem: zusammengefasste Angriffsboosts sind jetzt Geschichte
- LG Levelkosten: Tooltip bei den Netto-Kosten hinzugefügt, um die Summe der FP bis zu diesem Level anzuzeigen
- Winter Event: Man kann jetzt Favoriten auf dem Brett markieren - danke an W0LFI
- LG Rechner: Eigener Mäzen-Boost ist jetzt immer fett geschrieben
- LG Liste hat jetzt eine Einstellung, mit der sie automatisch beim Schließen des Rechners zu geht, sowie eine Möglichkeit anzuzeigen ab wie vielen Einträgen sie aufploppt
- Gildenmitglieder: Gildengüter in die Mitgliederliste aufgenommen
- Man kann jetzt Benachrichtigungen für erhabene Gebäude einstellen (zu finden in der Stadtübersicht)

### Bugfixes
- LG Investitionen konnten leer sein

---

## Version 1.11.1
### Update
- Gilden-Expeditionen: In den letzten 24 Stunden erscheint nun oben in der Leiste ein Warnsymbol, wenn du noch nicht fertig bist
- Markt: Filter werden jetzt gespeichert
- Levelkosten starten wieder beim aktuellen Level des LGs

### Bugfixes
- Stadtplaner: Fehlende Übersetzungen ergänzt, Kampfboost-Zuordnung behoben
- LG Rechner: Berechnung der Belohnungen überarbeitet
- LG Liste: Konnte sich manchmal verselbstständigen
- LG Investitionen: LGs auf Level 0 zeigten kein Level an

---

## Version 1.11.0
### Neu
- LG Rechner: Markiere einen Spieler als Favoriten, um immer deinen eigenen Bonus als Berechnungsgrundlage zu nutzen
- Shop Assistent: Neuer Button, der alle Gebäude des Shops (inkl. Upgrade- und Auswahl-Kits) zur Gebäude Effizienz hinzufügt

### Update
- LG Rechner: Man kann Gold-LG beim Kopieren jetzt markieren lassen
- LG Daten: Investitionen und Infobox nutzen jetzt die neuen Daten, außerdem ist "Powerleveln" zurück mit mehr Daten und heißt jetzt "Levelkosten", Danke an Banana
- Profile von anderen Spielern werden nun anders berechnet und benötigen keine Änderungen der Effizienzeinstellungen mehr
- LG Investitionen: Symbole für Freunde und Gildenmitglieder hinzugefügt
- Markt: Kleiner Facelift

### Bugfixes
- Boosts: Einer der neuen Multiplikatoren hat noch gefehlt

---
---

## Version 1.10.5
### Update
- Produktionen: Observatorium Gold Boost wird jetzt berechnet
- Statistiken: Daten vom Nachbarschaftshelfer werden jetzt gesammelt - der Einfachheit halber werden Münzen nicht einbezogen

### Bugfixes
- Statistiken: Himeji und Frachter Daten werden wieder erfasst
- Boosts: Die Boosts der Verbündeten wurden nicht mehr erfasst
- LG Rechner: Gold-Boni in den Einstellungen konnten leer sein
- Stadtplaner: Anpassungen ans LG Update

---

## Version 1.10.4
### Bugfix
- LG Rechner: Boost-Buttons Zuordnung verbessert

---

## Version 1.10.3
### Update
- Profil: Mäzen-Boni hinzugefügt

### Bugfix
- LG Rechner eine Stufe zu früh Gold-Bonus berechnet
- LG Rechner hat, wenn man den eigenen Arche-Bonus genutzt hat, beim wechseln der Prestige-Kategorie die falschen Boni genommen
- Produktionen: Ein paar Boni korrigiert - manches fehlt noch

---

## Version 1.10.1
### Bugfix
- LG Rechner hat den Kupfer- statt Gold-Bonus angezeigt

---

## Version 1.10.0
### Neu
- Halloween Farben
- Stadtplaner: Modus zum Ändern der Zeitalter
- Stadtübersicht: Effizienz-Ansicht

### Update
- BG Helfer: Güter des nächsten Zeitalters hinzugefügt
- Tägliche Produktion: Medaillen-Boosts hinzugefügt
- LG Rechner: Kann sich jetzt auch den einstellten Bonus in der anderen Ansicht merken
 
---
 
## Version 1.9.1
### Update
- Effizienz: Einheiten des nächsten Zeitalters hinzugefügt
- Boost Multiplikatoren werden jetzt im eigenen Profil mitberechnet
- LG Rechner für das Update vorbereitet: Power-Leveln wird erstmal nicht verfügbar sein, Plätze 6+7 für Goldstufen hinzugefügt und Gold-Boosts berechnet
- LG Liste: kann jetzt nach Bedarf direkt am LG Rechner geöffnet werden
- Powerleveln: RAH Stufen hinzugefügt (Danke Filanush)

### Bug Fixes
- Die Tooltips in der Stadtübersicht waren verschwunden
- Die GG Übersicht ging nach Ende einer Saison nicht mehr auf
 
---
 
## Version 1.8.2
### Update
- LG Rechner: Auf dem Beta-Server werden jetzt nur noch Gold-BP angezeigt statt die Summe aller BP, außerdem ein paar weitere Level für das Siphon hinzugefügt
- GG Währungswarnung: In den letzten 24 Stunden einer Runde wird anhand des Platz deiner Gilde angezeigt, ob du noch Münzen ausgeben solltest

### Bug Fixes
- Ein Spiel-Update hat die Verbündeten-Boosts verändert und es wurden keine mehr angezeigt oder berechnet
- Stadtplaner: Das neuste Zeitalter war hier noch nicht hinzugefügt, weshalb manche Berechnungen falsch waren
 
---

## Version 1.8.0
### Neu
- Neue Farbe für die Fenster: Galactic Horizon
- Benachrichtigungen für Siedlungen, QI, Raumfahrt-Außenposten: Lass dich mit einem Klick über fertiggestellte Gebäude oder Produktionen benachrichtigen

### Update
- GG: Alle Timer angepasst, damit sie besser zur Zeit im Spiel passen
- Stadtübersicht, BG Helfer und Infobox können jetzt auch in einem separaten Fenster geöffnet werden
- Stadtübersicht: jetzt auch für die Stellare Kolonie

### Bug Fixes
- Ein Spiel-Update hat dafür gesorgt, dass zu viele Gebäude und Kits im Effizienzrechner angezeigt wurden
- GG Siegpunkte Statistik konnte kaputt gehen, wenn eine Gilde sich umbenannt hat
- GG: Memory Leaks gefixt
- Produktionsübersicht: Gebäude, die über eine 2x2 Straße verbunden waren, wurden nicht mehr aufgelistet

---
 
## Version 1.7.0
### Neu
- Neue Farbe für die Fenster: Oceanic
- Menü: Der GG-Eintrag zeigt nun einen Countdown für das nächste Ziel an

### Update
- Produktionsübersicht: Listen für Güter-Boosts, Gildengüter-Boosts und Spezialgüter-Boosts hinzugefügt, sowie nicht verbundene Gebäude entfernt; außerdem aktualisiert sich die Liste jetzt live
- Forschung: Häkchen zum Ausblenden von Ressourcen, von denen man genug hat, hinzugefügt
- GG Liste: Eigene Sektoren können nun sortiert werden

### Bug Fixes
- Effizienzrechner: Der Minimal-Score fürs Inventar war zu hoch
- Stadtübersicht: Man konnte die ganze Karte außerhalb des Sichtfelds verschieben
- Upgrade-Logik angepasst: Das Beta-Update am Freitag hat einige Module kaputt gemacht - wieder heile
- Forschung: Die Häkchen haben nicht mehr funktioniert, weil die Spieldaten verändert wurden
- Der Stadtplaner hatte manchmal nicht genug Daten. Das sollte nun besser funktionieren

---
 
## Version 1.6.0
### Neu
- Gebäude Effizienz: Erweiterte Filter hinzugefügt
- Stadtplaner: Vorher-Nachher-Übersicht hinzugefügt

### Update
- Die Daten für's Profil müssen nicht mehr selbst angeholt werden
- Gildenmitglieder Übersicht: Es werden nun die Ergebnisse der zuletzt abgeschlossenen Runde für GEX, GG und QI in der Übersicht angezeigt
- Produktionsübersicht: Die Tabs bleiben nun oben stehen, wenn man scrollt
- Benachrichtigungen: Beim Erstellen ist "Geöffnet bleiben" nun immer auf "Ein" eingestellt
- Gefechte: Es werden nun maximal 7 Ziele angezeigt
- GEX Übersicht: Der Mitglieder-Fortschritt kann sich nun automatisch öffnen, wenn man es entsprechend einstellt
- Menü: Die Größe der Buttons kann nun eingestellt werden
- Stadtübersicht: Anzeige für Gebäude, die nicht mit SPA abgeschlossen werden können, hinzugefügt
- Italienische Übersetzungen dank enricomg und niederländische Übersetzungen dank Jurm

### Bug Fixes
- Das Erkundungs-Fenster konnte zu lang werden
- Gebäude Effizienz: Die Export-Funktion sollte nun nur noch das exportieren, was aktuell in der Tabelle angezeigt wird

---
 
## Version 1.5.0
### Neu
- Neue Farbe für die Fenster: Titan
- Einstellungen: Datum & Uhrzeit kann für die meisten Fenster in der ganzen Erweiterung angepasst werden (Danke Arklur!)
- Einstellungen: Die Töne können nun je nach Modul eingestellt werden

### Update
- Daten für das nächste Zeitalter hinzugefügt
- Das "Pop Out"-Feature wurde generalisiert und zu zwei weiteren Fenstern hizugefügt: Produktionen und Verbündeten 
- Gebäude Effizienz: Fenster überarbeitet und Ansicht für erhabene Gebäude hinzugefügt, außerdem wird derGrößenfilter jetzt über die allgemeine Filterfunktion gesteuert
- Stadt Übersicht: Suche zeigt jetzt auch die Anzahl der gefundenen Gebäude und kann auch nach nach MetaId suchen
- Stadtübersicht: Anzahl der Erweiterungen für andere Spieler hinzugefügt
- Stadtplaner: kleine Gebäude-Info hinzugefügt
- GG Gilden Statistiken: Es kann nun eine Prognose in den Einstellungen am Fenster auf Basis der bisher gesammelten Daten erstellt werden (Danke Arklur!)
- BG Helfer: Ansicht etwas vereinfacht und die Güter-Logik umgekehrt
- Statistiken: Mit dem Auge-Symbol kann man nun auf einen Schlag alles aus- oder einblenden
- Gebäudeliste für den Umbaumodus: Filter hinzugefügt

### Bug Fixes
- LG Rechner hat manchmal nach dem leveln nicht die richtigen Daten geladen (jetzt wirklich repariert!)
- LG Förderliste: manchmal hat die Liste sich fälschlicherweise aktualisiert, manchmal ging sie nicht von alleine auf
- Stadtübersicht: Bei anderen Spielern wurden fälschlicherweise die eigenen Gebäude geladen
- Tooltips: Gildengüter waren falsch berechnet
- GG Detailansicht: Zermürbung wird ab jetzt korrekt(er) erfasst

---
 
## Version 1.4.2
### Neu
- Neue Farbe für die Fenster: Quantum
- Neues Menü an der rechten Seite, das ein bisschen anders funktioniert

### Update
- Einstellungen: Menü Länge und -Position ändern sich jetzt sofort
- Menü: das untere und rechte Menü reagieren jetzt auch auf Scrollen
- GG Übersicht: Zermürbung für die Einzelansicht hinzugefügt
- Einstellung am LG Rechner geändert: Anstatt das meiste auszublenden, werden jetzt nur die Spalten mit einzelnen Eingaben ausgeblendet
- Stadtübersicht: Die Gebäudelisten zeigen das Gebäude jetzt direkt auf der Karte anstatt auf das Auge klicken zu müssen
- GG Gebäude Empfehlungen: Optionen mit 80% werden nun hervorgehoben

### Bug Fixes
- GG Fenster konnte manchmal leer sein
- LG Rechner hat manchmal nach dem leveln nicht die richtigen Daten geladen

---
 
## Version 1.4.0
### Neu
- Spenden in eigene LGs seit letztem Login werden jetzt auch erfasst, klicke dafür auf das LG Symbol in der oberen Leiste, wenn du in deiner Stadt bist. Du kannst das Symbol in den Einstellungen des Fensters entfernen. Danke an Arklur
- Gebäude Effizienz: Score-Modifikatoren hinzugefügt. Addiere oder subtrahiere einen Wert von der eigentlichen Bewertung! Danke auch hier an Arklur
- LG Förderliste: Ein Popup mit allen Plätzen, die du austragen willst, öffnet sich sobald du den Rechner und ein LG öffnest. Du kannst LG mit einem Klick aus der Liste entfernen. Schalte es in den Einstellungen unter "Pop Ups" aus

### Update
- Stadtplaner: Verbesserungen beim Bewegen der Karte und Auswählen einzelner Gebäude, Filter für die Karte hinzugefügt
- Stadt Übersicht: Man kann jetzt auch eine Liste aller Gebäude, die aufgewertet werden könnten, öffnen
- GG Übersicht: Bei vergangenen Gefechten werden jetzt auch die Gilden-Platzierungen angezeigt
- GG Liste: Aktuelle Zermürbung wird angezeigt, wenn man mit der Maus über die Uhrzeit fährt. Außerdem wird ein Sektor in den letzten 10 Minuten bevor er verfügbar wird farblich markiert, wenn die Zermürbungschance höher als 20% ist. *Wichtig:* Bitte beachtet, dass zu jedem Zeitpunkt lediglich die aktuelle Chance angezeigt wird. Sie kann sich jederzeit ändern, wenn ein benachbarter Sektor eingenommen wird oder Gebäude fertig werden!
- GG Karte: Interagiert nun mit der Liste. Außerdem werden, wenn man mit der Maus über einem Sektor ist, benachbarte Sektoren, die vorher auf gehen, farblich markiert
- LG Rechner: Änderungen am Aussehen, um die Rechner etwas anzugleichen, sowie einige sperrige Dinge vereinfacht. Außerdem sieht man nun den Namen des LG + Spieler, wenn man das Fenster verkleinert
- Umbaumodus: Liste und Karte sind jetzt immer über Buttons oben links verfügbar
- Gebäude-Tooltips in der Produktionsübersicht hinzugefügt

### Bug Fixes
- Finale Verbesserungen an der Gebäudedatenbank
- Einheiten-Produktionen von Verbündeten hinzugefügt
- Die Forge-Punkte im Inventar wurden wegen Spieländerungen nicht mehr aktualisiert
- Einstellungen (Local Storage) können nun wieder von Welt zu Welt übertragen werden
- Mehrere Fehlerbehebungen für den wiederkehrende Quests Tracker
- Der Blaue Galaxie Helfer hat das Einsammeln im Spiel verlangsamt
- LG Rechner: Max. Stufe wurde auf 0 gesetzt beim ändern der Ansicht

---
 
## Version 1.3.4
### Update
- GG Ziele: Farbliche Markierung für den Angriffstypen hinzugefügt

### Bug Fixes
- Weitere Änderungen an dem Aufbau der Gebäudedatenbank

---
 
## Version 1.3.3
### Update
- Stadtplaner: Man kann jetzt auch mit dem Mausrad zoomen und die Schriftgröße der Gebäude verkleinern
- GG Ziele: Wenn man mit der Maus über das Symbol fährt, kann man nun auch Benachrichtigungen setzen
- Ketten & Sets: Sollten jetzt keine manuellen Updates mehr benötigen
- Effizienz: Man kann jetzt auch nach Gebäude-EntityId filtern: Unterstrich und dann (Teil-)Begriff eingeben, z.B. _Expedition für Gebäude aus der Expedition, _GR2 für Gebäude aus der QI

### Bug Fixes
- Die Gebäudedatenbank hat sich auf älteren Geräten oder bei schlechter Internetverbindung nie fertig aufgebaut, was die Erweiterung nicht mehr nutzbar gemacht hat 
- QI: Der Filter für Fortschritt war standardmäßig aktiv
- Statistiken: CSV Download hat nicht ganz zum vorherigen Format gepasst

---
 
## Version 1.3.1
### Update
- Umbaumodus: In der Karte können jetzt auch gespeicherte Stadtpläne geladen werden. Wenn ihr Gebäude in derselben Größe und mit dem gleichen Typ bzw gleichen Bedingung für Straßen übereinanderlegt, wird das Gebäude grün markiert
- Stadtübersicht: Schicke Städte anderer Spieler an den Stadtplaner
- Stadtplaner: Verbesserungen an der Steuerung, z.B. Karte bewegen mit WASD Tasten, mehrere Gebäude gleichzeitig bewegen/löschen, Straßen können durch überbauen mit der passenden Straße gelöscht werden. Man kann jetzt auch Pläne umbenennen
- Übersetzungen: PL (Danke an Kafo) und FR (Danke an Damrus le Cruel) aktualisiert
- Tooltips: Wird in den QI ein Güter- oder Militärgebäude geerntet oder eine Produktion angestoßen, wird der Vorrat für diese Produktion angezeigt
    - Die Summe enthält die aktuell angestoßene Produktion
    - Wenn das Einheitenfenster noch nicht geöffnet wurde, steht ein +? hinter der Anzahl der Einheiten, um anzugeben, dass die Anzahl der Einheiten im Vorrat unbekannt ist
    - Wenn eine Erweiterung mit Gütern gekauft werden kann, werden die Kosten dafür im Tooltip angegeben und es wird ein Fortschrittsbalken angezeigt, der angibt, welcher Anteil von den Kosten bereits produziert wurde
- Die Standard-Position für GG Ziele ist nun oben

### Bug Fixes
- LG Rechner: Eine Änderung auf Beta hat den Rechner für eigene LG kaputt gemacht
- Stadtplaner: Gütergebäude hatten die Farbe von Straßen
- Güterproduktionen wurden falsch berechnet
- Die Einstellungen an manchen Fenstern waren kaputt
- Dropdowns wurde in der Infobox und den Statistiken ein wenig gekürzt, damit sie vollständig sichtbar bleiben
- Effizienzrechner: Die Symbole für Gebäude, die man auf eine erhabene Version upgraden kann, sind wieder zurück
- Aufbau der Gebäudedatenbank verbessert
- Tooltips: Im Gebäudetooltip konnten die Spezialgüter fehlen
- Links: Gildenlinks waren kaputt
- Übersetzungen: Die Übersetzungsdaten wurden teilweise nicht korrekt gelesen

---
 
## Version 1.2
### Neu
- Gefechtslog: Der Gefechtslog wird nun ausgelesen und gespeichert, dank Arklur! Ihr findet den Button in der Gefechtsübersicht. Bitte beachtet, dass das Spiel nur die letzten 200 Einträge speichert und der Log deshalb nicht vollständig sein wird, wenn die Daten nicht regelmäßig abgerufen werden.
- GG Ziele: Die nächsten vier markierten Sektoren auf der Karte werden angezeigt. Deaktiviere sie oder ändere die Position in den Einstellungen am GG Fenster
- Stadtplaner: Eine erste Version des Stadtplaners ist da! Schickt eure Daten in der Stadtübersicht an den Planer und fangt an zu bauen. Aktuell sind alle Beschreibungen noch auf Englisch.

### Update
- Statistiken: CSV Export (wieder) hinzugefügt für: Ressourcen, Gildenkasse, Einheiten, GG Siegpunkte, GG Spielerfortschritt
- Der GG Spielerfortschritt ist nun im GG Fenster in den Statistiken zu finden und zeigt nur noch den Fortschritt der aktuellen Runde
- GG Statistiken: Siegpunkte können jetzt auf einen Blick verglichen werden
- Gefechte: Option zum automatischen Öffnen hinzugefügt
- Shops: Suchfeld hinzugefügt
- Notizen: Einstellung für automatisches Öffnen beim Spielstart hinzugefügt
- Gebäudetooltips: Es wird nun angezeigt, dass Gebäude nicht mit SPA beschleunigt werden können und ob sie sich automatisch dem Zeitaler anpassen (Danke an WOLFI) weiterhin wurde ein Hinweis ergänzt, wenn ein Gebäude keine Straße benötigt
- Übersetzungen: FR (Danke an Damrus le Cruel) und IT (Danke an Alej92415) aktualisiert

### Bug Fixes
- Gefechte: Es konnten leere Einträge in der Gefechtshistorie und manchmal leere Fenster angezeigt werden
- Übersetzungen: Wurden unter anderem nicht korrekt gespeichert

---
 
## Version 1.1
### Neu
- Warnung hinzugefügt, wenn der FoE-Helfer erkannt wurde

### Update
- Statistiken: Datumsauswahl nur noch bei den Belohnungen - in den anderen Diagrammen kann der Zoom per Mausrad benutzt werden
- GBG: Wenn in der Provinzliste auf eine Provinz gezeigt wird, wird diese nun in der Karte hervorgehoben

### Bug Fixes
- Statistiken: Tooltip konnte aus dem Diagramm herauslaufen

---

## Version 1.0
### Neu
- Notizen/To Dos: Mach dir Listen, um dich an deine wichtigsten Vorhaben zu erinnern
- Gefechte: Schau dir den Punkteverlauf einer Runde in den Statistiken an

### Update
- Statistiken: Der Code, der für die Darstellung der Statistiken benutzt wird, kommt nun von ChartJS. Man kann nun scrollen und zoomen anstatt wie bisher mit der Maus bereiche zu markieren. Daten-Export ist im Moment nicht möglich, wird aber demnächst wieder hinzugefügt

### Bug Fixes
- Forschung: Ein Spielupdate hat dafür gesorgt, dass die FP nicht mehr gezählt wurden oder das Fenster leer war
- GG Benachrichtungen: Laufen wieder wie gewollt, statt mal doppelt, mal gar nicht
- Einstellungen: Der ausgewählte Ton konnte unter Umständen wieder verschwinden
- Einstellungen: Tooltips vom Menü sind in manchen Sprachen kaputt gewesen
- Einstellungen: Der Moppelhelfer wurde nicht ins Menü geladen, wenn man die Aktivitäten nicht gespeichert hat. Das funktioniert jetzt anders

---
 
## Version 0.9
### Neu
- Themes! Schau in die Einstellungen bei "Farben", um andere Farb-Schemata für alle Fenster auszuwählen
- Spielfilter! Du kannst in den Einstellungen nun auch ein paar Spielfarben verändern
- Ändere den Ton! In den Einstellungen kann man jetzt zwischen sieben Tönen aussuchen
- Pop Ups: Teste eine erste Version des Features im Effizienz-Fenster und erfreu dich am gewonnenen Platz im Spiel. Es funktioniert leider (noch) nicht alles im Pop Up

### Update
- LG Rechner: Button in der oberen Leiste hinzugefügt, um die Ansicht mit einem Klick zu ändern
- Stadt Übersicht: Neue Filter für Gebäude, die eingesammelt werden können, und Gebäude, die noch motiviert werden müssen
- Stadt Übersicht: Man kann die Ansicht jetzt auch um 90° in die andere (manche sagen "richtige") Richtung drehen
- Stadt Übersicht: Es wird nun ein Fenster geöffnet, wenn man auf erhabene Gebäude klickt, das eine Liste von allen öffnet
- Gefechte: In den Einstellungen des Fensters kann die Zeit für Benachrichtungen angepasst werden

### Bug Fixes
- Stadtübersicht: Hervorgehobene Gebäude waren nicht immer im Blickfeld

### Entfernt
- Alle Links zur FoE Helper Website, inklusive Stadtübertragung
- Notizen: Die Daten wurden auf der Website gespeichert, weshalb das Modul entfernt werden musste. Wir werden nach anderen Möglichkeiten gucken, aber wahrscheinlich werden wir nichts anbieten, das Daten in der Cloud speichert, also wird es keine Synchronisation zwischen verschiedenen Geräten geben