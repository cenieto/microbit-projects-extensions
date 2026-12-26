// Runs only when this extension is opened as a project: writes the time once per second.
basic.forever(function () {
    serial.writeLine("" + realTime.getUnixTimestampInSeconds())
    basic.pause(1000)
})
