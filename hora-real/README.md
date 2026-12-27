# hora-real

> Para programas nuevos usa [`hora-internet`](../hora-internet/README.md), que también funciona en la micro:bit de verdad. No pongas las dos en el mismo proyecto.

Un solo bloque, **hora real**: la hora del ordenador, en segundos desde el 1 de enero de 1970 (timestamp Unix, UTC). No hay que poner nada en hora.

> Solo funciona en el **simulador** de MakeCode. La micro:bit de verdad no tiene reloj: ahí el bloque vale `0`.

## Cómo se añade

1. En MakeCode, abre tu proyecto y pulsa **Extensiones**.
2. Pega este enlace en el buscador y elige **hora-real**:

    ```
    https://github.com/cenieto/microbit-projects-extensions/hora-real
    ```

El enlace es para MakeCode. Si lo abres en el navegador, da error.

## Ejemplo

```blocks
basic.forever(function () {
    serial.writeLine('{"field1":' + realTime.getUnixTimestampInSeconds() + '}')
    basic.pause(20000)
})
```

```package
hora-real=github:cenieto/microbit-projects-extensions/hora-real
```
