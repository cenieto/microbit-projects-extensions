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
- **Módem: `modem-a7670` conecta y esta extensión pregunta la hora**, con un único bloque sin APN. `AT+CNTP` (zona 0) pone en hora el reloj del A7670 y solo dice si ha salido bien; la hora se lee después con `AT+CCLK?`, y se le resta la zona que lleva al final. Antes repite `AT+CGACT=1,1`: si no había red al arrancar, el programa no pasa de aquí y nadie más abriría la conexión.
- `serial.onDataReceived` solo admite una función por programa: se registra solo en el modo USB, para no romper el wifi ni el módem.
- Por USB, la hora llega en líneas `hora:1798101720` que escribe `SerialPortReader` de `microbit-projects-tools` (desde la 0.1.3) al abrir el puerto y cada 10 segundos. El prefijo está en los dos sitios.
- Las funciones `__parse...` son públicas solo para poder probarlas (`test.ts`).
- No está probada en una micro:bit, una IoT:bit ni un módem de verdad.

## `modem-a7670`

Bloques para mandar medidas a ThingSpeak con el módem A7670E de Waveshare (etapas 4 y 5). Se usa junto con `hora-internet`, sin dependencia entre ellas: las dos escriben en el mismo puerto serie, una detrás de otra. Sustituye a `modem-sim7000`, que no se llegó a usar: los comandos del SIM7000 (`AT+SAPBR`) no existen en el A7670.

- **Manual**: «A76XX Series AT Command Manual» de SIMCom.
- **Conexión**: APN con `AT+CGDCONT`, que el módem guarda. Si cambia, hay que apagar y encender la radio (`AT+CFUN=0` y `1`) para que lo use. Después se espera al registro (`AT+CEREG?` en 4G, `AT+CGREG?` en 2G: 1 o 5) y se abre con `AT+CGACT=1,1`.
- **Envío**: `AT+HTTPINIT`, `HTTPPARA`, `HTTPACTION=0`, `HTTPREAD=0,<longitud>`. `HTTPREAD` contesta `OK` **antes** que los datos y termina con `+HTTPREAD: 0`. Sin la cabecera `CONTENT`, ThingSpeak puede contestar 406. Un envío es correcto si el estado es 200 y ThingSpeak devuelve un número de entrada mayor que 0.
- **Si no llega al servidor** (sin respuesta o estado de 700 en adelante, que son errores del módem), reinicia la radio. Si es ThingSpeak quien lo rechaza, no.
- No registra `serial.onDataReceived`. Quita el eco (`ATE0`) y agranda el buffer a 250 bytes, porque la dirección con las medidas pasa de 128.
- **Simulador**: `isRealMicrobit()` tiene un `shim` a C++ (da `true` en la placa) y un cuerpo en TypeScript (da `false` en el simulador, que no tiene C++).
- Los bloques se esperan unos a otros (`waitForMyTurn`): se pueden usar en un botón y en "para siempre" a la vez. `hora-internet` no participa en ese turno.
- No está probada con un módem de verdad, solo con uno simulado.
