// Estado del aviso de la extension de Chrome. Modulo plano (sin 'use client')
// para que lo usen tanto el hook del cliente como el layout del servidor.

// Clave y formato historicos: '1' = cerrado. No cambiarlos, o quienes ya
// cerraron el aviso lo volverian a ver.
export const AVISO_EXTENSION_STORAGE_KEY = 'pulso.aviso-extension-cerrado';

// Atributo que el script de abajo pone en <html> y que oculta el aviso por CSS
// (ver app/globals.css).
export const ATRIBUTO_AVISO_CERRADO = 'data-aviso-extension-cerrado';

// Script inline que app/layout.tsx pone al comienzo de <body>. Corre antes de
// que el navegador pinte el aviso y antes de hidratar: si el aviso esta
// cerrado, marca <html> para que el CSS lo oculte desde el primer pintado.
// Asi el servidor puede seguir enviando el aviso en el HTML (quien no lo
// cerro lo ve sin que nada se desplace) y quien lo cerro no lo ve nunca, ni
// con la red lenta. Si localStorage no esta disponible, no hace nada.
export const SCRIPT_AVISO_EXTENSION = `try{if(localStorage.getItem(${JSON.stringify(
  AVISO_EXTENSION_STORAGE_KEY,
)})==='1')document.documentElement.setAttribute(${JSON.stringify(
  ATRIBUTO_AVISO_CERRADO,
)},'')}catch(e){}`;
