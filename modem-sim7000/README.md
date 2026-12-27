# modem-sim7000

Manda medidas a ThingSpeak por la red de móviles (LTE-M o NB-IoT), con un módem SIM7000 como el Waveshare SIM7000E NB-IoT HAT.

| Bloque | Qué hace |
|---|---|
| **conectar el módem** | Conecta el módem a internet con el APN de la SIM. Va en **al iniciar**. Dibuja una antena mientras espera y termina con un ✔ o una ✖ |
| **enviar a ThingSpeak** | Manda los campos 1 a 5 al canal. Si se ha perdido la conexión, la abre otra vez |
| **el último envío ha llegado** | Verdadero si ThingSpeak ha guardado las últimas medidas |
| **el módem está conectado** | Verdadero si hay conexión a internet |
| **señal del módem** | De 0 a 31. 99 si el módem no la sabe |

En el simulador no hay módem: los bloques contestan como si todo fuera bien, y lo que se enviaría sale en la consola.

## Cómo se añade

1. En MakeCode, abre tu proyecto y pulsa **Extensiones**.
2. Pega este enlace en el buscador y pulsa Intro:

    ```
    https://github.com/cenieto/microbit-projects-extensions/modem-sim7000
    ```

El enlace es para MakeCode. Si lo abres en el navegador, da error.

## Cables

| Módem | micro:bit |
|---|---|
| RXD | P15 |
| TXD | P14 |
| GND | GND |

El módem lleva su propia alimentación de 5 V, nunca la del pin 3V de la micro:bit. Se pueden usar otros pines: se eligen en el bloque **conectar el módem**.

## Ejemplo

Con [`hora-internet`](../hora-internet/README.md), para mandar la hora de la medida en el campo 1:

```typescript
modem.connect("APN_DE_LA_SIM", SerialPin.P15, SerialPin.P14)
basic.forever(function () {
    internetTime.setClockFromModem("APN_DE_LA_SIM")
    modem.sendToThingSpeak("TU_CLAVE_DE_ESCRITURA", internetTime.getUnixTimestampInSeconds(), input.temperature(), 0, 0, 0)
    basic.pause(900000)
})
```

Las medidas viajan sin cifrar (HTTP), también la clave de escritura, igual que con la extensión de wifi de ELECFREAKS. Si alguien la copiara, podría escribir en el canal: se puede cambiar en ThingSpeak, en la pestaña **API Keys**.

```package
modem-sim7000=github:cenieto/microbit-projects-extensions/modem-sim7000
```
