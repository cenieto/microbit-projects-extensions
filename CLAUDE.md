# microbit-projects-extensions

Extensiones de MakeCode (micro:bit) para las instrucciones de [microbit-projects](https://github.com/cenieto/microbit-projects). Las usan niños de unos 11 años.

- **Una carpeta por extensión**, cada una con su `pxt.json`. La raíz también es una extensión, vacía: MakeCode la necesita para encontrar las de las carpetas. Una extensión nueva va también en la tabla de `README.md`.
- El nombre de la carpeta es parte del enlace que pega el niño: si cambia, cambian las páginas de microbit-projects.
- Los textos de los bloques y su ayuda van en español. Nombres y comentarios del código, en inglés, verbosos.
- MakeCode solo descarga los ficheros que están en `files` de `pxt.json`.
- `shims.d.ts` y `enums.d.ts` los genera MakeCode a partir del `.cpp`: no se cambian a mano, pero tienen que estar.
- Las versiones (etiquetas `v0.1.0`) son de todo el repositorio.

## `hora-real`

`realTime.getUnixTimestampInSeconds()` lee `U::now`, que en el simulador es `pxsim.U.now` (`Date.now()` del navegador, ya en UTC). Es una función interna de MakeCode: si un día cambia de nombre, el bloque deja de funcionar. `hora-real.cpp` da 0 en la placa, solo para que el programa se pueda descargar. No está probado en una micro:bit de verdad.
