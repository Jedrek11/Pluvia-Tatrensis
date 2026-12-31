// Biblioteka Open-Meteo szuka swojego pliku WASM przez fetch, czego Cloudflare Workers nie potrafi.
// Podajemy jej więc gotowy, dołączony przy budowaniu moduł (podmiana w vite.config.js).
import OmFileFormat from '../node_modules/@openmeteo/file-format-wasm/dist/om_file_format.web.js';
import modul from '../node_modules/@openmeteo/file-format-wasm/dist/om_file_format.web.wasm';

export default () => OmFileFormat({
  instantiateWasm(importy, gotowe) {
    const instancja = new WebAssembly.Instance(modul, importy);
    gotowe(instancja, modul);
    return instancja.exports;
  },
});
