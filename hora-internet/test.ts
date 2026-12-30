// Runs only when this extension is opened as a project: checks how the answers are
// understood, and then writes the time once per second.
control.assert(internetTime.__parseUsbMessage("hora:1798101720\r") == 1798101720, "usb")
control.assert(internetTime.__parseWifiAnswer("+CIPSNTPTIME:Thu Dec 24 08:42:00 2026\r") == 1798101720, "wifi")
control.assert(internetTime.__parseWifiAnswer("+CIPSNTPTIME:Thu Jan 01 00:00:00 1970") == 0, "wifi without time")
control.assert(internetTime.__parseIsModemClockRight("+CNTP: 0\r"), "modem clock right")
control.assert(!internetTime.__parseIsModemClockRight("+CNTP: 4\r"), "modem without network")
control.assert(!internetTime.__parseIsModemClockRight(""), "modem without answer")
control.assert(internetTime.__parseModemClock("+CCLK: \"26/12/24,08:42:00+00\"\r") == 1798101720, "modem")
control.assert(internetTime.__parseModemClock("+CCLK: \"26/12/24,09:42:00+04\"\r") == 1798101720, "modem in winter time of Spain")
control.assert(internetTime.__parseModemClock("+CCLK: \"70/01/01,00:00:12+00\"\r") == 0, "modem without time")
internetTime.setClockFromComputer()
basic.forever(function () {
    serial.writeLine("" + internetTime.getUnixTimestampInSeconds())
    basic.pause(1000)
})
