// Runs only when this extension is opened as a project: checks how the answers are
// understood, and then writes the time once per second.
control.assert(internetTime.__parseUsbMessage("hora:1798101720\r") == 1798101720, "usb")
control.assert(internetTime.__parseWifiAnswer("+CIPSNTPTIME:Thu Dec 24 08:42:00 2026\r") == 1798101720, "wifi")
control.assert(internetTime.__parseWifiAnswer("+CIPSNTPTIME:Thu Jan 01 00:00:00 1970") == 0, "wifi without time")
control.assert(internetTime.__parseModemAnswer("+CNTP: 1,\"2026/12/24,08:42:00\"\r") == 1798101720, "modem")
internetTime.setClockFromComputer()
basic.forever(function () {
    serial.writeLine("" + internetTime.getUnixTimestampInSeconds())
    basic.pause(1000)
})
