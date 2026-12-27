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

## `hora-internet`

Sustituye a `hora-real` en las instrucciones. No pueden estar juntas: las dos definen `U::now` en C++.

- **No depende de ninguna extensión de wifi**: en la etapa final (módem) no la hay. Escribe los comandos AT en el puerto serie (`AT+CIPSNTPTIME?` en el ESP8266, `AT+CNTP` en el SIM7000), siempre con zona horaria 0, y la respuesta ya es UTC.
- La extensión `ESP8266_IoT` de ELECFREAKS lee el puerto serie por su cuenta y se quedaría con las respuestas. Por eso existe `useAtCommandsFrom(ESP8266_IoT.sendRequest)`, sin bloque.
- `connectWifi` conecta el ESP8266 sin la extensión de ELECFREAKS. Es una cosa o la otra: `ESP8266_IoT.initWIFI` reinicia el módulo.
- `serial.onDataReceived` solo admite una función por programa: se registra solo en el modo USB, para no romper el wifi ni el módem.
- Por USB, la hora llega en líneas `hora:1798101720` que escribe `SerialPortReader` de `microbit-projects-tools` (desde la 0.1.3) al abrir el puerto y cada 10 segundos. El prefijo está en los dos sitios.
- Las funciones `__parse...` son públicas solo para poder probarlas (`test.ts`).
- No está probada en una micro:bit, una IoT:bit ni un módem de verdad.
