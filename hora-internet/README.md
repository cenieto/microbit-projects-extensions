# hora-internet

La hora real en UTC, en segundos desde el 1 de enero de 1970 (timestamp Unix). Se la pregunta a quien esté al otro lado:

| La micro:bit está... | A quién le pregunta | Bloque para ponerla en hora |
|---|---|---|
| En el **simulador** de MakeCode | Al reloj del ordenador | Ninguno |
| Conectada por **cable USB** | Al ordenador, con el programa `estacion-thingspeak` | **poner en hora por el cable USB** |
| Conectada al **wifi** (ESP8266, como la IoT:bit) | A un servicio de hora de internet (NTP) | **poner en hora por wifi** |
| Conectada al **módem** (SIM7000) | A un servicio de hora de internet (NTP), con comandos AT | **poner en hora por el módem** |

Después, **hora real** da la hora y **está en hora** dice si ya la sabe. La micro:bit la olvida al apagarse.

No necesita ninguna otra extensión: escribe los comandos AT en el puerto serie.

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

La micro:bit sola no tiene wifi: tiene que ir en una placa con ESP8266, como la **IoT:bit**. En **al iniciar** van dos bloques:

```blocks
internetTime.connectWifi("NOMBRE_WIFI", "CLAVE_WIFI")
internetTime.setClockFromWifi()
```

- **Red** y **clave**: iguales que en el móvil, con las mismas mayúsculas. Tiene que ser una red de **2,4 GHz**: el ESP8266 no ve las de 5 GHz.
- **Pines**: con la IoT:bit no hay que tocarlos (TX P8 y RX P12). Con otra placa, pulsa el **+** del bloque.
- La clave se queda escrita en el programa: no lo compartas ni hagas capturas con ella puesta.

Si ya conectas el wifi con la extensión de ELECFREAKS (`ESP8266_IoT`), no uses **conectar al wifi**. Añade en JavaScript la línea `useAtCommandsFrom`: las dos extensiones leen el mismo puerto serie, y así no se quitan las respuestas.

```typescript
ESP8266_IoT.initWIFI(SerialPin.P8, SerialPin.P12, BaudRate.BaudRate115200)
ESP8266_IoT.connectWifi("NOMBRE_WIFI", "CLAVE_WIFI")
internetTime.useAtCommandsFrom(ESP8266_IoT.sendRequest)
internetTime.setClockFromWifi()
```

## Por el módem

Hace falta el APN de la tarjeta SIM. Puede tardar un par de minutos si hay poca señal.

```typescript
serial.redirect(SerialPin.P15, SerialPin.P14, BaudRate.BaudRate115200)
internetTime.setClockFromModem("APN_DE_LA_SIM")
```

Por wifi y por el módem, si no consigue la hora enseña una ✖ y sigue con la que tenía. Llama al bloque antes de cada envío: así vuelve a intentarlo y corrige lo que se haya adelantado o atrasado.

```package
hora-internet=github:cenieto/microbit-projects-extensions/hora-internet
```
