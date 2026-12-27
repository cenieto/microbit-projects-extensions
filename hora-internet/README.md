# hora-internet

La hora real en UTC, en segundos desde el 1 de enero de 1970 (timestamp Unix). Se la pregunta a quien esté al otro lado:

| La micro:bit está... | A quién le pregunta | Bloque para ponerla en hora |
|---|---|---|
| En el **simulador** de MakeCode | Al reloj del ordenador | Ninguno |
| Conectada por **cable USB** | Al ordenador, con el programa `estacion-thingspeak` | **poner en hora por el cable USB** |
| Conectada al **wifi** (ESP8266, como la IoT:bit) | A un servicio de hora de internet (NTP) | **poner en hora con la respuesta del wifi** |
| Conectada al **módem** (SIM7000) | A un servicio de hora de internet (NTP), con comandos AT | **poner en hora por el módem** |

Después, **hora real** da la hora y **está en hora** dice si ya la sabe. La micro:bit la olvida al apagarse.

Por wifi necesita la extensión `ESP8266_IoT` de ELECFREAKS, que se conecta y pregunta. Por cable USB y por el módem no necesita ninguna.

## Cómo se añade

1. En MakeCode, abre tu proyecto y pulsa **Extensiones**.
2. Pega este enlace en el buscador y elige **hora-internet**:

    ```
    https://github.com/cenieto/microbit-projects-extensions/hora-internet
    ```

El enlace es para MakeCode. Si lo abres en el navegador, da error. Si tenías la extensión `hora-real`, quítala antes: las dos juntas no funcionan.

## Por cable USB

Un ordenador no contesta por el cable si no hay un programa escuchando. Ese programa es [`estacion-thingspeak`](https://github.com/cenieto/microbit-projects-tools), versión 0.1.3 o más nueva: pestaña **USB**, botón **Empezar a enviar**. La micro:bit dibuja un reloj mientras espera y un ✔ cuando le llega.

```blocks
internetTime.setClockFromComputer()
basic.forever(function () {
    serial.writeLine('{"field1":' + internetTime.getUnixTimestampInSeconds() + '}')
    basic.pause(20000)
})
```

Sin ese programa se queda esperando. Si no lo puedes usar, pon la micro:bit en hora por wifi o por el módem.

## Por wifi

La extensión de ELECFREAKS ([`ESP8266_IoT`](https://github.com/elecfreaks/pxt-esp8266iot)) conecta el wifi y activa el servicio de hora, pero no tiene ningún bloque que dé la hora, y la deja en horario de China (UTC+8). Por eso se hace en JavaScript, con su función `sendRequest`:

```typescript
ESP8266_IoT.initWIFI(SerialPin.P8, SerialPin.P12, BaudRate.BaudRate115200)
ESP8266_IoT.connectWifi("NOMBRE_WIFI", "CLAVE_WIFI")
// El primer 0 después del 1 es la zona horaria: UTC
ESP8266_IoT.sendRequest("AT+CIPSNTPCFG=1,0,\"pool.ntp.org\",\"time.google.com\"", "OK", 3000)

basic.forever(function () {
    let timeAnswer: string = ESP8266_IoT.sendRequest("AT+CIPSNTPTIME?", "+CIPSNTPTIME:", 3000)
    internetTime.setClockFromWifiAnswer(timeAnswer)
    basic.pause(2000)
})
```

La hora tarda unos segundos en llegar. Mientras tanto, la micro:bit dibuja un reloj; cuando llega, enseña un ✔.

## Por el módem

Hace falta el APN de la tarjeta SIM. Puede tardar un par de minutos si hay poca señal.

```typescript
serial.redirect(SerialPin.P15, SerialPin.P14, BaudRate.BaudRate115200)
internetTime.setClockFromModem("APN_DE_LA_SIM")
```

Si no consigue la hora enseña una ✖ y sigue con la que tenía. Llama al bloque antes de cada envío: así vuelve a intentarlo y corrige lo que se haya adelantado o atrasado.

```package
hora-internet=github:cenieto/microbit-projects-extensions/hora-internet
```
