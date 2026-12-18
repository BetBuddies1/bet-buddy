import { AnswerRules } from './AnswerRules';

export function RulesScreen({
  onBackHome,
  onOpenSetup,
}: {
  onBackHome: () => void;
  onOpenSetup: () => void;
}) {
  return (
    <section className="workspace rules-screen" aria-labelledby="rules-title">
      <p className="eyebrow">Kurz erklärt</p>
      <h2 id="rules-title">So läuft Bet Buddy</h2>
      <div className="rules-grid">
        <article>
          <h3>1. Einsatz hochpokern</h3>
          <p>
            In der Einsatzrunde erhöht ihr den Einsatz oder passt. Wer am höchsten pokert,
            muss gleich liefern. In den Einstellungen könnt ihr den Risikojoker ausschalten.
            Jedes Team darf ihn einmal pro Partie nach dem Erhöhen und vor dem Weitergeben einsetzen.
            Werdet ihr überboten, behaltet ihr ihn. Schafft ihr den Einsatz, bekommt ihr
            zwei Punkte statt einem. Sonst bekommen alle anderen Teams je zwei Punkte.
            Bei körperlichen Aufgaben und ohne eigenes Gebot ist der Joker gesperrt.
            Vor dem Bieten könnt ihr Fragen beliebig oft überspringen, solange eine andere
            passende Frage vorhanden ist.
          </p>
        </article>
        <article>
          <h3>2. Challenge liefern</h3>
          <p>
            Timer an, Antworten raus, alle fiebern mit. Das Team mit dem höchsten Einsatz
            muss zeigen, dass es nicht nur große Töne spuckt.
            Bei Kartenspielen verschwinden gelöste Karten; übersprungene kommen nach
            einem Durchlauf wieder. Beim Zeichnen habt ihr für die ersten vier Wechsel
            je bis zu drei Sekunden Lesepause. Ihr könnt pro Anzeige einen Begriff tauschen.
            Bei der Pantomime genügt es, die Handlung zu erkennen.
            Nur Mimik und Gesten sind erlaubt. Sinngemäße Antworten zählen.
            Beim Umschreiben schaut die ratende Person durchgehend weg. Nur Erklären ist erlaubt.
            Der Begriff, Teile davon und die drei Sperrwörter samt Wortformen sind verboten.
            Bei einem Verstoß verfällt die Karte.
            Bei Flaggen pausiert die Zeit nach einer verbindlichen Antwort
            zum Prüfen. Die 30 Sekunden zählen nur die Ratezeit; die Runde kann länger dauern.
          </p>
        </article>
        <article>
          <h3>3. Zählen und fair prüfen</h3>
          <p>
            Wer zuletzt gepasst hat, übernimmt den Zähler.
            Ihr zählt mit dem Tracker mit und prüft die Antworten gemeinsam. Korrigiert
            bei Bedarf den Zähler und bestätigt das Ergebnis. Bei Flaggen, Pantomime und Umschreiben
            könnt ihr dafür die gespielten Karten aufklappen und einzelne Treffer ändern.
            Die App vergibt die Punkte.
            Bei Gleichstand im Finale können die führenden Teams ein Stechen spielen.
            Jedes Team gibt seinen Tipp verdeckt ein. Erst wenn alle fertig sind, löst ihr gemeinsam auf.
            Wer die Anzahl grüner Punkte am besten schätzt, bekommt den entscheidenden Punkt.
          </p>
        </article>
      </div>
      <AnswerRules />
      <div className="action-row">
        <button className="secondary-action" onClick={onBackHome} type="button">
          Zur Startseite
        </button>
        <button className="primary-action" onClick={onOpenSetup} type="button">
          Spiel starten
        </button>
      </div>
    </section>
  );
}
