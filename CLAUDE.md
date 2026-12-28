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

- **Wifi: ELECFREAKS conecta y esta extensión pregunta la hora.** `ESP8266_IoT` solo se usa para `initWIFI` y `connectWifi` (y para enviar a ThingSpeak); el niño pone un único bloque, `setClockFromWifi`. No es una dependencia: la etapa final (módem) no la lleva. Al arrancar, ELECFREAKS deja el servicio NTP en UTC+8, por eso se vuelve a poner la zona 0 en cada consulta.
- **Las dos leen el mismo puerto serie.** ELECFREAKS lo lee en su `serial.onDataReceived`. Para que no se quede con la respuesta, `sendCommandToSharedSerialPort` espera con `control.waitMicros`, nunca con `basic.pause`: sin pausas no se ejecuta ninguna otra tarea. Como máximo, medio segundo.
- **Wifi lento:** `connectWifi` de ELECFREAKS espera 3,5 segundos por intento. Por eso `waitForTheWifi` pregunta con `AT+CWJAP?` hasta 20 veces antes de pedir la hora, y `AT+CIPSNTPCFG` se repite hasta que el módulo contesta OK (si no, la hora saldría en UTC+8). Si falla, enseña un número: 0, 1 o 2 (ver el README).
- **Módem: lo hace esta extensión**, sin ninguna otra: `AT+CNTPCID=1`, `AT+CNTP` con zona 0 y, si la respuesta es solo `+CNTP: 1`, `AT+CCLK?`. Según la versión del módem, la hora viene en la respuesta de `CNTP` o hay que leerla con `CCLK`. Después de `CNTP`, el reloj del módem está en UTC y se ignora la zona que escribe `CCLK`; si la hora viene de la red (`CLTS`), la zona sí se resta. Si falla, enseña el código de `CNTP` (0 si no hay respuesta).
- `serial.onDataReceived` solo admite una función por programa: se registra solo en el modo USB, para no romper el wifi ni el módem.
- Por USB, la hora llega en líneas `hora:1798101720` que escribe `SerialPortReader` de `microbit-projects-tools` (desde la 0.1.3) al abrir el puerto y cada 10 segundos. El prefijo está en los dos sitios.
- Las funciones `__parse...` son públicas solo para poder probarlas (`test.ts`).
- No está probada en una micro:bit, una IoT:bit ni un módem de verdad.

## `modem-sim7000`

Bloques para mandar medidas a ThingSpeak con el módem SIM7000 (etapas 4 y 5). Se usa junto con `hora-internet`, sin depender de ella: las dos escriben en el mismo puerto serie, una detrás de otra.

- **Conexión**: `AT+SAPBR` (la misma que abre `hora-internet`, por eso primero se pregunta si ya está abierta). **Envío**: `AT+HTTPINIT`, `HTTPPARA`, `HTTPACTION=0`, `HTTPREAD`. Sin la cabecera `CONTENT`, ThingSpeak puede contestar 406. Un envío es correcto si el estado es 200 y ThingSpeak devuelve un número de entrada mayor que 0.
- No registra `serial.onDataReceived`. Quita el eco (`ATE0`) y agranda el buffer a 250 bytes, porque la dirección con las medidas pasa de 128.
- **Simulador**: `isRealMicrobit()` tiene un `shim` a C++ (da `true` en la placa) y un cuerpo en TypeScript (da `false` en el simulador, que no tiene C++).
- Los bloques se esperan unos a otros (`waitForMyTurn`): se pueden usar en un botón y en "para siempre" a la vez. `hora-internet` no participa en ese turno.
- No está probada con un módem de verdad.
