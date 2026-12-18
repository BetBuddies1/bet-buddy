export function AnswerRules({ specialRule }: { specialRule?: string }) {
  return (
    <details className="answer-rules">
      <summary>{specialRule ? 'Was zählt bei dieser Frage?' : 'Was zählt als Antwort?'}</summary>
      <div className="answer-rules__content">
        {specialRule && <p><strong>{specialRule}</strong></p>}
        <p>So wertet ihr Aufzählungs- und Wortfragen.</p>
        <ol>
          <li>
            <strong>Jede unterschiedliche, passende Antwort zählt einmal.</strong>{' '}
            Bei Werkzeugen zählen Hammer und Zange als zwei Antworten. Eine angezeigte
            Sonderwertung, etwa bei Flughäfen, gilt für diese Aufgabe.
          </li>
          <li>
            <strong>Andere Bezeichnungen für dieselbe Sache zählen gemeinsam einmal.</strong>{' '}
            „Kuli“ und „Kugelschreiber“ ergeben bei Bürobedarf eine Antwort.
          </li>
          <li>
            <strong>Bei Wortaufgaben zählen die gesuchten unterschiedlichen Wörter.</strong>{' '}
            Bei „Synonyme für Chef“ dürfen „Boss“ und „Vorgesetzter“ jeweils zählen.
          </li>
          <li>
            <strong>Der genaue Fragetext bestimmt, was gezählt wird.</strong>{' '}
            Bei einzelnen Videospieltiteln können mehrere unterschiedliche Mario-Spiele
            zählen. Dasselbe Spiel auf mehreren Plattformen zählt einmal.
          </li>
          <li>
            <strong>Die Beispielantwort zeigt, was zur Frage passt.</strong>{' '}
            Fragt die App nach Bands und nennt „Queen“ als Beispiel, ist „Queen“ richtig,
            aber schon vorgegeben. Zählt nur weitere Bands. Auch ein anderer Name für
            dieselbe Band bringt keinen Treffer.
          </li>
          <li>
            <strong>Prüft unklare oder doppelt gezählte Antworten gemeinsam.</strong>{' '}
            Korrigiert den Zähler vor dem Bestätigen mit +1 / −1. Ist von acht gezählten
            Antworten eine doppelt, korrigiert ihr auf sieben.
          </li>
        </ol>
      </div>
    </details>
  );
}
