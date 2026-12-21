// Estado del aviso de la extension de Chrome. Modulo plano (sin 'use client')
// para que lo usen tanto el hook del cliente como el layout del servidor.

// Clave y formato historicos: '1' = cerrado. No cambiarlos, o quienes ya
// cerraron el aviso lo volverian a ver.
export const AVISO_EXTENSION_STORAGE_KEY = 'pulso.aviso-extension-cerrado';

// Atributo que el script de abajo pone en <html> y que oculta el aviso por CSS
// (ver app/globals.css).
export const ATRIBUTO_AVISO_CERRADO = 'data-aviso-extension-cerrado';

// Atributo que el script de abajo pone en <html> cuando el navegador no puede
// instalar la extension (movil, o un navegador que no es Chromium de
// escritorio). Tambien oculta el aviso por CSS, y useAvisoExtension lo lee
// para no renderizarlo al hidratar: la deteccion vive en un solo lugar.
export const ATRIBUTO_AVISO_INCOMPATIBLE = 'data-aviso-extension-incompatible';

// Deteccion de Chromium de escritorio, en JS plano para el script inline:
// - Chromium: navigator.userAgentData lista la marca "Chromium" (Chrome, Edge,
//   Brave, Opera...); sin userAgentData, el respaldo es "Chrome/" en el
//   userAgent. Firefox y Safari no tienen ninguno de los dos.
// - Movil: userAgentData.mobile, o Android/Mobi/iPhone/iPad/iPod/CriOS en el
//   userAgent. Se miran los dos porque la emulacion de dispositivos (DevTools,
//   Playwright) cambia el userAgent pero no siempre userAgentData.
// Va dentro de una funcion para no dejar variables globales en la pagina.
const DETECCION_COMPATIBLE = `(function(){var n=navigator,u=n.userAgent||'',d=n.userAgentData,c=!!(d&&d.brands&&d.brands.some(function(b){return b.brand==='Chromium'}))||/Chrome\\//.test(u),m=!!(d&&d.mobile)||/Android|Mobi|iPhone|iPad|iPod|CriOS/i.test(u);if(!c||m)document.documentElement.setAttribute(${JSON.stringify(
  ATRIBUTO_AVISO_INCOMPATIBLE,
)},'')})()`;

// Script inline que app/layout.tsx pone al comienzo de <body>. Corre antes de
// que el navegador pinte el aviso y antes de hidratar, y marca <html> para que
// el CSS oculte el aviso desde el primer pintado:
// - si el aviso esta cerrado (localStorage), con ATRIBUTO_AVISO_CERRADO;
// - si el navegador no puede instalar la extension, con
//   ATRIBUTO_AVISO_INCOMPATIBLE.
// Asi el servidor puede seguir enviando el aviso en el HTML (quien puede
// instalarla lo ve sin que nada se desplace) y nadie mas lo ve nunca, ni con
// la red lenta. Cada parte va en su propio try: si localStorage no esta
// disponible, la deteccion igual corre.
export const SCRIPT_AVISO_EXTENSION = `try{if(localStorage.getItem(${JSON.stringify(
  AVISO_EXTENSION_STORAGE_KEY,
)})==='1')document.documentElement.setAttribute(${JSON.stringify(
  ATRIBUTO_AVISO_CERRADO,
)},'')}catch(e){}try{${DETECCION_COMPATIBLE}}catch(e){}`;
