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

- **Wifi: lo hace ELECFREAKS.** `ESP8266_IoT` conecta y manda los comandos (`initWIFI`, `connectWifi`, `sendRequest`). No tiene ninguna función que dé la hora y configura el servicio NTP en UTC+8, así que el programa lo vuelve a configurar con zona 0 y nos pasa la respuesta de `AT+CIPSNTPTIME?`. Aquí solo se convierte en timestamp. No se repite aquí nada que ya haga su extensión, ni se pone como dependencia: la etapa final (módem) no la lleva.
- **Módem: lo hace esta extensión**, con `AT+CNTP` del SIM7000 y zona 0, sin ninguna otra.
- `serial.onDataReceived` solo admite una función por programa: se registra solo en el modo USB, para no romper el wifi ni el módem.
- Por USB, la hora llega en líneas `hora:1798101720` que escribe `SerialPortReader` de `microbit-projects-tools` (desde la 0.1.3) al abrir el puerto y cada 10 segundos. El prefijo está en los dos sitios.
- Las funciones `__parse...` son públicas solo para poder probarlas (`test.ts`).
- No está probada en una micro:bit, una IoT:bit ni un módem de verdad.
