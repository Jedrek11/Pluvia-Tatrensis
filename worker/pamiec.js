// Zapamiętane odpowiedzi, wspólne dla wszystkich gości. Zwykła pamięć podręczna Cloudflare nie działa pewnie
// pod darmowym adresem workers.dev, dlatego trzymamy je w bazie SQLite zaplecza (worker/zaplecze.js).
export class Pamiec {
  constructor(sql) {
    this.sql = sql;
    sql.exec('CREATE TABLE IF NOT EXISTS pamiec (klucz TEXT PRIMARY KEY, do_kiedy INTEGER NOT NULL, typ TEXT NOT NULL, waznosc TEXT NOT NULL, tresc BLOB NOT NULL) WITHOUT ROWID');
  }

  /** Zapisana odpowiedź albo undefined, gdy jej nie ma lub jest za stara. */
  wez(klucz) {
    const [w] = this.sql.exec('SELECT typ, waznosc, tresc FROM pamiec WHERE klucz = ? AND do_kiedy > ?', klucz, Date.now()).toArray();
    return w && new Response(w.tresc, { headers: { 'content-type': w.typ, 'cache-control': w.waznosc } });
  }

  /** Zapisuje na tyle, ile mówi max-age. Oddaje tę samą odpowiedź, gotową do wysłania. */
  async zapisz(klucz, odpowiedz) {
    const tresc = await odpowiedz.arrayBuffer();
    const typ = odpowiedz.headers.get('content-type') ?? '', waznosc = odpowiedz.headers.get('cache-control') ?? '';
    const sekundy = +(waznosc.match(/max-age=(\d+)/)?.[1] ?? 0);
    if (sekundy) this.sql.exec('INSERT OR REPLACE INTO pamiec VALUES (?, ?, ?, ?, ?)', klucz, Date.now() + sekundy * 1000, typ, waznosc, tresc);
    if (Math.random() < 0.05) this.sql.exec('DELETE FROM pamiec WHERE do_kiedy <= ?', Date.now());
    return new Response(tresc, { status: odpowiedz.status, headers: odpowiedz.headers });
  }
}
